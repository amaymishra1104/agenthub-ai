import { NextResponse } from "next/server";
import { PDFParse } from "pdf-parse";
import { logger } from "@/lib/logger";
import { splitTextIntoChunks } from "@/lib/rag/chunk";
import { checkRateLimit, KNOWLEDGE_RATE_LIMIT } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import {
  MAX_CHUNKS_PER_DOCUMENT,
  MAX_EXTRACTED_CHARS,
  validateFileContent,
} from "@/lib/upload-validation";
import { documentIdBodySchema } from "@/lib/validation";

export async function POST(
  request: Request
) {
  try {
    logger.debug("[PROCESS] Knowledge process API called");

    // ========================================
    // CREATE SUPABASE CLIENT
    // ========================================

    const supabase =
      await createClient();

    // ========================================
    // GET AUTHENTICATED USER
    // ========================================

    const {
      data: { user },
      error: authError,
    } =
      await supabase.auth.getUser();

    if (authError) {
      logger.error("[PROCESS] Authentication error", authError);

      return NextResponse.json(
        {
          error: "Authentication failed.",
        },
        {
          status: 401,
        }
      );
    }

    if (!user) {
      return NextResponse.json(
        {
          error:
            "You must be logged in.",
        },
        {
          status: 401,
        }
      );
    }

    // ========================================
    // RATE LIMIT
    // ========================================

    const rateLimitResult = checkRateLimit(
      `knowledge:process:${user.id}`,
      KNOWLEDGE_RATE_LIMIT
    );

    if (!rateLimitResult.allowed) {
      return NextResponse.json(
        {
          error: "Too many document processing requests. Please try again later.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimitResult.retryAfterSeconds),
          },
        }
      );
    }

    // ========================================
    // READ & VALIDATE REQUEST BODY
    // ========================================

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const parsedBody = documentIdBodySchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return NextResponse.json(
        {
          error:
            parsedBody.error.issues[0]?.message ||
            "A valid documentId is required.",
        },
        {
          status: 400,
        }
      );
    }

    const { documentId } = parsedBody.data;

    logger.debug("[PROCESS] Document requested", { documentId });

    // ========================================
    // GET DOCUMENT
    // ========================================

    const {
      data: document,
      error: documentError,
    } =
      await supabase
        .from(
          "knowledge_documents"
        )
        .select(
          "id, project_id, file_name, file_type, file_path"
        )
        .eq(
          "id",
          documentId
        )
        .single();

    if (documentError) {
      logger.error("[PROCESS] Document lookup error", documentError, { documentId });

      return NextResponse.json(
        {
          error: "Unable to find the document.",
        },
        {
          status: 404,
        }
      );
    }

    if (!document) {
      return NextResponse.json(
        {
          error:
            "Document not found.",
        },
        {
          status: 404,
        }
      );
    }

    // ========================================
    // VERIFY PROJECT OWNERSHIP
    // ========================================

    const {
      data: project,
      error: projectError,
    } =
      await supabase
        .from("projects")
        .select("id")
        .eq(
          "id",
          document.project_id
        )
        .eq(
          "user_id",
          user.id
        )
        .single();

    if (
      projectError ||
      !project
    ) {
      logger.error("[PROCESS] Project ownership error", projectError, { documentId });

      return NextResponse.json(
        {
          error:
            "You do not have access to this document.",
        },
        {
          status: 403,
        }
      );
    }

    // ========================================
    // DOWNLOAD FILE FROM STORAGE
    // ========================================

    const {
      data: fileData,
      error: downloadError,
    } =
      await supabase.storage
        .from(
          "knowledge-base"
        )
        .download(
          document.file_path
        );

    if (downloadError) {
      logger.error("[PROCESS] Storage download error", downloadError, { documentId });

      return NextResponse.json(
        {
          error: "Unable to download the document.",
        },
        {
          status: 500,
        }
      );
    }

    if (!fileData) {
      return NextResponse.json(
        {
          error:
            "The document file is empty.",
        },
        {
          status: 400,
        }
      );
    }

    // ========================================
    // CONVERT FILE TO BUFFER
    // ========================================

    const buffer =
      Buffer.from(
        await fileData.arrayBuffer()
      );

    logger.debug("[PROCESS] File downloaded", { documentId, bytes: buffer.length });

    // ========================================
    // EXTRACT TEXT
    // ========================================

    let extractedText = "";

    const fileName =
      document.file_name.toLowerCase();

    if (
      fileName.endsWith(".pdf")
    ) {
      const pdfCheck = validateFileContent(".pdf", buffer);
      if (!pdfCheck.valid) {
        return NextResponse.json(
          { error: pdfCheck.error },
          { status: 400 }
        );
      }

      logger.debug("[PROCESS] Extracting PDF text", { documentId });

      const parser =
        new PDFParse({
          data: buffer,
        });

      try {
        const result =
          await parser.getText();

        extractedText =
          result.text || "";
      } finally {
        await parser.destroy();
      }
    } else if (
      fileName.endsWith(".txt") ||
      fileName.endsWith(".md")
    ) {
      const textExt = fileName.endsWith(".md") ? ".md" : ".txt";
      const textCheck = validateFileContent(textExt, buffer);
      if (!textCheck.valid) {
        return NextResponse.json(
          { error: textCheck.error },
          { status: 400 }
        );
      }

      logger.debug("[PROCESS] Reading text/markdown file", { documentId });

      extractedText =
        buffer.toString(
          "utf-8"
        );
    } else {
      return NextResponse.json(
        {
          error:
            "Unsupported file type. Only PDF, TXT, and Markdown files are supported.",
        },
        {
          status: 400,
        }
      );
    }

    extractedText =
      extractedText.trim();

    logger.debug("[PROCESS] Text extracted", { documentId, chars: extractedText.length });

    // ========================================
    // CHECK EXTRACTED TEXT & BOUNDS
    // ========================================

    if (!extractedText) {
      return NextResponse.json(
        {
          error:
            "No readable text was found in the document.",
        },
        {
          status: 400,
        }
      );
    }

    if (extractedText.length > MAX_EXTRACTED_CHARS) {
      return NextResponse.json(
        {
          error: `Document text exceeds the maximum allowed length (${MAX_EXTRACTED_CHARS.toLocaleString()} characters).`,
        },
        {
          status: 400,
        }
      );
    }

    // ========================================
    // SPLIT TEXT INTO CHUNKS
    // ========================================

    const chunks =
      splitTextIntoChunks(
        extractedText
      );

    logger.debug("[PROCESS] Chunks created", { documentId, count: chunks.length });

    if (chunks.length === 0) {
      return NextResponse.json(
        {
          error:
            "The document could not be divided into text chunks.",
        },
        {
          status: 400,
        }
      );
    }

    if (chunks.length > MAX_CHUNKS_PER_DOCUMENT) {
      return NextResponse.json(
        {
          error: `Document exceeds the maximum allowed chunk count (${MAX_CHUNKS_PER_DOCUMENT}).`,
        },
        {
          status: 400,
        }
      );
    }

    // ========================================
    // DELETE EXISTING CHUNKS
    // ========================================

    const {
      error: deleteError,
    } =
      await supabase
        .from(
          "knowledge_chunks"
        )
        .delete()
        .eq(
          "document_id",
          document.id
        );

    if (deleteError) {
      logger.error("[PROCESS] Old chunks delete error", deleteError, { documentId });

      return NextResponse.json(
        {
          error: "Unable to clear previous document chunks.",
        },
        {
          status: 500,
        }
      );
    }

    // ========================================
    // PREPARE CHUNK ROWS
    // ========================================

    const rows =
      chunks.map(
        (
          content,
          index
        ) => ({
          document_id:
            document.id,

          project_id:
            document.project_id,

          content,

          chunk_index:
            index,

          // Embeddings will be added
          // in the next RAG step.
          embedding: null,
        })
      );

    // ========================================
    // SAVE CHUNKS
    // ========================================

    const {
      error: insertError,
    } =
      await supabase
        .from(
          "knowledge_chunks"
        )
        .insert(rows);

    if (insertError) {
      logger.error("[PROCESS] Chunk insert error", insertError, { documentId });

      return NextResponse.json(
        {
          error: "Unable to save document chunks.",
        },
        {
          status: 500,
        }
      );
    }

    logger.debug("[PROCESS] Chunks saved successfully", { documentId, count: chunks.length });

    // ========================================
    // SUCCESS
    // ========================================

    return NextResponse.json(
      {
        success: true,

        documentId:
          document.id,

        fileName:
          document.file_name,

        extractedCharacters:
          extractedText.length,

        chunkCount:
          chunks.length,
      },
      {
        status: 200,
      }
    );
  } catch (error) {
    logger.error("[PROCESS] Knowledge processing error", error);

    return NextResponse.json(
      {
        error: "Unexpected document processing error.",
      },
      {
        status: 500,
      }
    );
  }
}