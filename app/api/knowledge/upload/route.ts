import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { checkRateLimit, KNOWLEDGE_RATE_LIMIT } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import {
  validateFileContent,
  validateUploadMetadata,
} from "@/lib/upload-validation";
import { uuidSchema } from "@/lib/validation";

export async function POST(
  request: Request
) {
  try {
    logger.debug("[UPLOAD] Knowledge upload API called");

    // ----------------------------------------
    // Supabase server client
    // ----------------------------------------

    const supabase =
      await createClient();

    // ----------------------------------------
    // Check authenticated user
    // ----------------------------------------

    const {
      data: { user },
      error: authError,
    } =
      await supabase.auth.getUser();

    if (authError) {
      logger.error("[UPLOAD] Authentication error", authError);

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
          error:
            "You must be logged in.",
        },
        { status: 401 }
      );
    }

    // ----------------------------------------
    // Rate limit
    // ----------------------------------------

    const rateLimitResult = checkRateLimit(
      `knowledge:upload:${user.id}`,
      KNOWLEDGE_RATE_LIMIT
    );

    if (!rateLimitResult.allowed) {
      return NextResponse.json(
        {
          error: "Too many upload requests. Please try again later.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimitResult.retryAfterSeconds),
          },
        }
      );
    }

    // ----------------------------------------
    // Read multipart form data
    // ----------------------------------------

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "Invalid multipart form data." },
        { status: 400 }
      );
    }

    const file =
      formData.get("file");

    const rawAgentId =
      formData.get("agentId");

    // ----------------------------------------
    // Validate file
    // ----------------------------------------

    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          error:
            "No file was provided.",
        },
        { status: 400 }
      );
    }

    // ----------------------------------------
    // Validate agent ID
    // ----------------------------------------

    const parsedAgentId = uuidSchema.safeParse(rawAgentId);
    if (!parsedAgentId.success) {
      return NextResponse.json(
        {
          error:
            "A valid Agent ID is required.",
        },
        { status: 400 }
      );
    }

    const agentId = parsedAgentId.data;

    logger.debug("[UPLOAD] File upload requested", { agentId, size: file.size });

    // ----------------------------------------
    // Validate file metadata (extension & size)
    // ----------------------------------------

    const metadataCheck = validateUploadMetadata(file.name, file.size);
    if (!metadataCheck.valid) {
      return NextResponse.json(
        {
          error: metadataCheck.error,
        },
        { status: 400 }
      );
    }

    // ----------------------------------------
    // Verify agent ownership
    // ----------------------------------------

    const {
      data: project,
      error: projectError,
    } =
      await supabase
        .from("projects")
        .select("id, name")
        .eq("id", agentId)
        .eq("user_id", user.id)
        .single();

    if (projectError) {
      logger.error("[UPLOAD] Project lookup error", projectError, { agentId });

      return NextResponse.json(
        {
          error:
            "Unable to find this agent.",
        },
        { status: 404 }
      );
    }

    if (!project) {
      return NextResponse.json(
        {
          error:
            "Agent not found or you do not have access to it.",
        },
        { status: 404 }
      );
    }

    // ----------------------------------------
    // Convert file to buffer & verify contents
    // ----------------------------------------

    const fileBuffer =
      Buffer.from(
        await file.arrayBuffer()
      );

    const contentCheck = validateFileContent(
      metadataCheck.extension,
      fileBuffer
    );

    if (!contentCheck.valid) {
      return NextResponse.json(
        {
          error: contentCheck.error,
        },
        { status: 400 }
      );
    }

    // ----------------------------------------
    // Create unique storage path
    // ----------------------------------------

    const safeFileName =
      file.name
        .replace(
          /[^a-zA-Z0-9._-]/g,
          "_"
        );

    const filePath =
      `${user.id}/${agentId}/${crypto.randomUUID()}-${safeFileName}`;

    // ----------------------------------------
    // Upload to Supabase Storage
    // ----------------------------------------

    const {
      error: uploadError,
    } =
      await supabase.storage
        .from("knowledge-base")
        .upload(
          filePath,
          fileBuffer,
          {
            contentType:
              file.type ||
              "application/octet-stream",

            upsert: false,
          }
        );

    if (uploadError) {
      logger.error("[UPLOAD] Storage upload error", uploadError, { agentId });

      return NextResponse.json(
        {
          error: "Failed to upload file.",
        },
        { status: 500 }
      );
    }

    logger.debug("[UPLOAD] File uploaded to storage", { agentId });

    // ----------------------------------------
    // Create database document record
    // ----------------------------------------

    const {
      data: document,
      error: documentError,
    } =
      await supabase
        .from(
          "knowledge_documents"
        )
        .insert({
          project_id:
            project.id,

          file_name:
            file.name,

          file_type:
            file.type ||
            null,

          file_path:
            filePath,
        })
        .select(
          "id, file_name, file_type, created_at"
        )
        .single();

    // ----------------------------------------
    // Roll back storage upload
    // if database insert fails
    // ----------------------------------------

    if (documentError) {
      logger.error("[UPLOAD] Document database error", documentError, { agentId });

      await supabase.storage
        .from("knowledge-base")
        .remove([
          filePath,
        ]);

      return NextResponse.json(
        {
          error:
            "File uploaded but database record could not be created.",
        },
        { status: 500 }
      );
    }

    logger.debug("[UPLOAD] Document record created", { documentId: document.id });

    // ----------------------------------------
    // Return successful response
    // ----------------------------------------

    return NextResponse.json(
      {
        success: true,

        document,
      },
      {
        status: 201,
      }
    );
  } catch (error) {
    logger.error("[UPLOAD] Knowledge upload error", error);

    return NextResponse.json(
      {
        error: "Unexpected upload error.",
      },
      {
        status: 500,
      }
    );
  }
}