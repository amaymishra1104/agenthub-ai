import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { createConversationSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    logger.debug("[CHAT] Create conversation API called");

    // ------------------------------------------
    // Create Supabase server client
    // ------------------------------------------

    const supabase = await createClient();

    // ------------------------------------------
    // Get logged-in user
    // ------------------------------------------

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) {
      logger.error("[CHAT] Auth error", authError);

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

    // ------------------------------------------
    // Read and validate request body
    // ------------------------------------------

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const parsedBody = createConversationSchema.safeParse(rawBody);

    if (!parsedBody.success) {
      return NextResponse.json(
        {
          error:
            parsedBody.error.issues[0]?.message || "Agent ID is required.",
        },
        { status: 400 }
      );
    }

    const { agentId } = parsedBody.data;

    logger.debug("[CHAT] Create conversation requested", { agentId });

    // ------------------------------------------
    // Verify agent ownership
    // ------------------------------------------

    const {
      data: project,
      error: projectError,
    } = await supabase
      .from("projects")
      .select("id, name")
      .eq("id", agentId)
      .eq("user_id", user.id)
      .single();

    if (projectError) {
      logger.error("Project lookup error", projectError, { agentId });

      return NextResponse.json(
        {
          error: "Agent not found or you do not have access to it.",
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

    // ------------------------------------------
    // Create conversation
    // ------------------------------------------

    const conversationId =
      randomUUID();

    const now =
      new Date().toISOString();

    const conversation = {
      id: conversationId,
      project_id: project.id,
      title: "New Conversation",
      created_at: now,
      updated_at: now,
    };

    logger.debug("[CHAT] Creating conversation", { conversationId, projectId: project.id });

    const {
      error: insertError,
    } = await supabase
      .from("conversations")
      .insert(conversation);

    if (insertError) {
      logger.error("Conversation insert error", insertError, { projectId: project.id });

      return NextResponse.json(
        {
          error: "Unable to create conversation.",
        },
        { status: 500 }
      );
    }

    logger.debug("[CHAT] Conversation created successfully", { conversationId });

    // ------------------------------------------
    // Return conversation
    // ------------------------------------------

    return NextResponse.json(
      {
        success: true,
        conversation,
      },
      {
        status: 201,
      }
    );
  } catch (error) {
    logger.error("[CHAT] Create conversation error", error);

    return NextResponse.json(
      {
        error: "Unable to create conversation.",
      },
      { status: 500 }
    );
  }
}