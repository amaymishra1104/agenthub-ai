import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation";

const STORAGE_BUCKET = "knowledge-base";

export async function GET(request: Request) {
  try {
    logger.debug("[KNOWLEDGE] Documents GET called");

    const supabase = await createClient();

    // ========================================
    // GET CURRENT USER
    // ========================================

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) {
      logger.error("[KNOWLEDGE] Authentication error", authError);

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
          error: "You must be logged in.",
        },
        {
          status: 401,
        }
      );
    }

    // ========================================
    // GET AGENT ID
    // ========================================

    const url = new URL(request.url);

    const parsedAgentId = uuidSchema.safeParse(url.searchParams.get("agentId"));

    if (!parsedAgentId.success) {
      return NextResponse.json(
        {
          error: "A valid agentId is required.",
        },
        {
          status: 400,
        }
      );
    }

    const agentId = parsedAgentId.data;

    logger.debug("[KNOWLEDGE] Listing documents", { agentId });

    // ========================================
    // VERIFY AGENT OWNERSHIP
    // ========================================

    const {
      data: project,
      error: projectError,
    } = await supabase
      .from("projects")
      .select("id")
      .eq("id", agentId)
      .eq("user_id", user.id)
      .single();

    if (projectError || !project) {
      logger.error("[KNOWLEDGE] Project ownership error", projectError, { agentId });

      return NextResponse.json(
        {
          error:
            "Agent not found or you do not have access to it.",
        },
        {
          status: 404,
        }
      );
    }

    // ========================================
    // GET DOCUMENTS
    // ========================================

    const {
      data: documents,
      error: documentsError,
    } = await supabase
      .from("knowledge_documents")
      .select(
        "id, file_name, file_type, file_path, created_at"
      )
      .eq("project_id", agentId)
      .order("created_at", {
        ascending: false,
      });

    if (documentsError) {
      logger.error("[KNOWLEDGE] Documents query error", documentsError, { agentId });

      return NextResponse.json(
        {
          error: "Unable to load knowledge documents.",
        },
        {
          status: 500,
        }
      );
    }

    // ========================================
    // GET CHUNK / EMBEDDING STATUS
    // ========================================

    const documentIds =
      (documents ?? []).map(
        (document) => document.id
      );

    let chunkStatus: {
      id: string;
      document_id: string;
      embedding: unknown;
    }[] = [];

    if (documentIds.length > 0) {
      const {
        data: chunks,
        error: chunksError,
      } = await supabase
        .from("knowledge_chunks")
        .select(
          "id, document_id, embedding"
        )
        .in(
          "document_id",
          documentIds
        );

      if (chunksError) {
        logger.error("[KNOWLEDGE] Knowledge chunks query error", chunksError, { agentId });

        return NextResponse.json(
          {
            error: "Unable to load knowledge chunk status.",
          },
          {
            status: 500,
          }
        );
      }

      chunkStatus = chunks ?? [];
    }

    // ========================================
    // BUILD DOCUMENT STATUS
    // ========================================

    const enrichedDocuments =
      (documents ?? []).map(
        (document) => {
          const chunks =
            chunkStatus.filter(
              (chunk) =>
                chunk.document_id ===
                document.id
            );

          const chunkCount =
            chunks.length;

          const embeddedChunkCount =
            chunks.filter(
              (chunk) =>
                chunk.embedding !== null
            ).length;

          return {
            id: document.id,
            file_name:
              document.file_name,
            file_type:
              document.file_type,
            created_at:
              document.created_at,

            chunk_count:
              chunkCount,

            embedded_chunk_count:
              embeddedChunkCount,

            embedded:
              chunkCount > 0 &&
              embeddedChunkCount ===
                chunkCount,
          };
        }
      );

    // ========================================
    // SUCCESS
    // ========================================

    logger.debug("[KNOWLEDGE] Documents loaded", {
      agentId,
      count: enrichedDocuments.length,
    });

    return NextResponse.json(
      {
        documents:
          enrichedDocuments,
      },
      {
        status: 200,
      }
    );
  } catch (error) {
    logger.error("[KNOWLEDGE] Documents GET error", error);

    return NextResponse.json(
      {
        error: "Unexpected error while loading documents.",
      },
      {
        status: 500,
      }
    );
  }
}

// ======================================================
// DELETE DOCUMENT
// ======================================================

export async function DELETE(
  request: Request
) {
  try {
    logger.debug("[KNOWLEDGE] Document DELETE called");

    const supabase =
      await createClient();

    // ========================================
    // GET CURRENT USER
    // ========================================

    const {
      data: { user },
      error: authError,
    } =
      await supabase.auth.getUser();

    if (authError) {
      logger.error("[KNOWLEDGE] Authentication error", authError);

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
    // GET DOCUMENT ID
    // ========================================

    const url =
      new URL(request.url);

    const parsedDocId = uuidSchema.safeParse(
      url.searchParams.get("documentId")
    );

    if (!parsedDocId.success) {
      return NextResponse.json(
        {
          error: "A valid documentId is required.",
        },
        {
          status: 400,
        }
      );
    }

    const documentId = parsedDocId.data;

    logger.debug("[KNOWLEDGE] Deleting document", { documentId });

    // ========================================
    // GET DOCUMENT
    // ========================================

    const {
      data: document,
      error: documentError,
    } =
      await supabase
        .from("knowledge_documents")
        .select(
          "id, project_id, file_path, file_name"
        )
        .eq(
          "id",
          documentId
        )
        .single();

    if (
      documentError ||
      !document
    ) {
      logger.error("[KNOWLEDGE] Document lookup error", documentError, { documentId });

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
    // VERIFY AGENT OWNERSHIP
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
      logger.error("[KNOWLEDGE] Project ownership error", projectError, { documentId });

      return NextResponse.json(
        {
          error:
            "You do not have permission to delete this document.",
        },
        {
          status: 403,
        }
      );
    }

    logger.debug("[KNOWLEDGE] Ownership verified", { documentId });

    // ========================================
    // DELETE KNOWLEDGE CHUNKS
    // ========================================

    const {
      error: chunksDeleteError,
    } =
      await supabase
        .from("knowledge_chunks")
        .delete()
        .eq(
          "document_id",
          documentId
        );

    if (chunksDeleteError) {
      logger.error("[KNOWLEDGE] Knowledge chunks deletion error", chunksDeleteError, { documentId });

      return NextResponse.json(
        {
          error: "Unable to delete knowledge chunks.",
        },
        {
          status: 500,
        }
      );
    }

    logger.debug("[KNOWLEDGE] Knowledge chunks deleted", { documentId });

    // ========================================
    // DELETE FILE FROM SUPABASE STORAGE
    // ========================================

    if (document.file_path) {
      const {
        error: storageError,
      } =
        await supabase.storage
          .from(
            STORAGE_BUCKET
          )
          .remove([
            document.file_path,
          ]);

      if (storageError) {
        logger.error("[KNOWLEDGE] Storage deletion error", storageError, { documentId });

        return NextResponse.json(
          {
            error: "Unable to delete the stored file.",
          },
          {
            status: 500,
          }
        );
      }

      logger.debug("[KNOWLEDGE] Storage file deleted", { documentId });
    }

    // ========================================
    // DELETE DOCUMENT RECORD
    // ========================================

    const {
      error: deleteDocumentError,
    } =
      await supabase
        .from(
          "knowledge_documents"
        )
        .delete()
        .eq(
          "id",
          documentId
        )
        .eq("project_id", document.project_id);

    if (deleteDocumentError) {
      logger.error("[KNOWLEDGE] Document record deletion error", deleteDocumentError, { documentId });

      return NextResponse.json(
        {
          error:
            "File was removed from storage, but the document record could not be deleted.",
        },
        {
          status: 500,
        }
      );
    }

    // ========================================
    // SUCCESS
    // ========================================

    logger.debug("[KNOWLEDGE] Document deleted successfully", { documentId });

    return NextResponse.json(
      {
        success: true,
        message:
          "Document deleted successfully.",
        documentId,
      },
      {
        status: 200,
      }
    );
  } catch (error) {
    logger.error("[KNOWLEDGE] Document DELETE error", error);

    return NextResponse.json(
      {
        error: "Unexpected error while deleting document.",
      },
      {
        status: 500,
      }
    );
  }
}