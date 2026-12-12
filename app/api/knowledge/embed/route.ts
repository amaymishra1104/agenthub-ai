export const runtime = "nodejs";
export const maxDuration = 60;

import { NextResponse } from "next/server";

import { logger } from "@/lib/logger";
import { EMBEDDING_DIM } from "@/lib/rag/config";
import { checkRateLimit, KNOWLEDGE_RATE_LIMIT } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { generateEmbedding } from "@/lib/embeddings";
import { documentIdBodySchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    logger.debug("[EMBED] Knowledge embedding API called");

    const supabase = await createClient();

    // ========================================
    // AUTHENTICATION
    // ========================================

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) {
      logger.error("[EMBED] Authentication error", authError);

      return NextResponse.json(
        {
          error: "Authentication failed.",
        },
        { status: 401 }
      );
    }

    if (!user) {
      return NextResponse.json(
        {
          error: "You must be logged in.",
        },
        { status: 401 }
      );
    }

    // ========================================
    // RATE LIMIT
    // ========================================

    const rateLimitResult = checkRateLimit(
      `knowledge:embed:${user.id}`,
      KNOWLEDGE_RATE_LIMIT
    );

    if (!rateLimitResult.allowed) {
      return NextResponse.json(
        {
          error: "Too many embedding requests. Please try again later.",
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
    // REQUEST BODY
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
        { status: 400 }
      );
    }

    const { documentId } = parsedBody.data;

    logger.debug("[EMBED] Processing document", { documentId });

    // ========================================
    // GET DOCUMENT
    // ========================================

    const {
      data: document,
      error: documentError,
    } = await supabase
      .from("knowledge_documents")
      .select(
        "id, project_id, file_name"
      )
      .eq("id", documentId)
      .single();

    if (documentError) {
      logger.error("[EMBED] Document lookup error", documentError, { documentId });

      return NextResponse.json(
        {
          error: "Unable to find document.",
        },
        { status: 404 }
      );
    }

    if (!document) {
      return NextResponse.json(
        {
          error: "Document not found.",
        },
        { status: 404 }
      );
    }

    // ========================================
    // VERIFY PROJECT OWNERSHIP
    // ========================================

    const {
      data: project,
      error: projectError,
    } = await supabase
      .from("projects")
      .select("id")
      .eq("id", document.project_id)
      .eq("user_id", user.id)
      .single();

    if (projectError || !project) {
      logger.error("[EMBED] Project ownership error", projectError, { documentId });

      return NextResponse.json(
        {
          error:
            "You do not have access to this document.",
        },
        { status: 403 }
      );
    }

    // ========================================
    // GET CHUNKS
    // ========================================

    const {
      data: chunks,
      error: chunksError,
    } = await supabase
      .from("knowledge_chunks")
      .select(
        "id, content, chunk_index"
      )
      .eq(
        "document_id",
        document.id
      )
      .order("chunk_index", {
        ascending: true,
      });

    if (chunksError) {
      logger.error("[EMBED] Chunk lookup error", chunksError, { documentId });

      return NextResponse.json(
        {
          error: "Unable to load chunks.",
        },
        { status: 500 }
      );
    }

    if (
      !chunks ||
      chunks.length === 0
    ) {
      return NextResponse.json(
        {
          error:
            "No chunks were found for this document.",
        },
        { status: 400 }
      );
    }

    logger.debug("[EMBED] Chunks found", { documentId, count: chunks.length });

    // ========================================
    // GENERATE AND SAVE EMBEDDINGS
    // ========================================

    let processed = 0;

    for (const chunk of chunks) {
      logger.debug("[EMBED] Generating chunk embedding", {
        documentId,
        chunkIndex: chunk.chunk_index + 1,
        total: chunks.length,
      });

      // --------------------------------------
      // Generate embedding
      // --------------------------------------

      const embedding =
        await generateEmbedding(
          chunk.content
        );

      // --------------------------------------
      // Validate dimension
      // --------------------------------------

      if (embedding.length !== EMBEDDING_DIM) {
        throw new Error(
          `Expected ${EMBEDDING_DIM} dimensions but received ${embedding.length}.`
        );
      }

      // --------------------------------------
      // Save embedding
      // --------------------------------------

      const {
        error: updateError,
      } = await supabase
        .from("knowledge_chunks")
        .update({
          embedding: embedding,
        })
        .eq("id", chunk.id);

      if (updateError) {
        logger.error("[EMBED] Database update error", updateError, { chunkId: chunk.id });

        throw new Error("Failed to save embedding.");
      }

      // --------------------------------------
      // Verify separately
      // --------------------------------------

      const {
        data: verification,
        error: verificationError,
      } = await supabase
        .from("knowledge_chunks")
        .select("embedding")
        .eq("id", chunk.id)
        .limit(1);

      if (verificationError) {
        logger.error("[EMBED] Embedding verification error", verificationError, { chunkId: chunk.id });

        throw new Error("Embedding could not be verified.");
      }

      if (
        !verification ||
        verification.length === 0
      ) {
        throw new Error(
          "Embedding update succeeded, but the chunk could not be found during verification."
        );
      }

      if (
        verification[0].embedding === null
      ) {
        throw new Error(
          "Embedding update returned successfully, but the embedding is still NULL in the database."
        );
      }

      processed++;
    }

    // ========================================
    // SUCCESS
    // ========================================

    logger.debug("[EMBED] Embedding process complete", { documentId, processed });

    return NextResponse.json(
      {
        success: true,
        documentId: document.id,
        fileName: document.file_name,
        chunkCount: chunks.length,
        embeddedCount: processed,
      },
      { status: 200 }
    );
  } catch (error) {
    logger.error("[EMBED] Knowledge embedding error", error);

    return NextResponse.json(
      {
        error: "Unexpected embedding error.",
      },
      { status: 500 }
    );
  }
}