import { NextResponse } from "next/server";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation";

export async function GET(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      if (authError) {
        logger.error("History auth error", authError);
      }
      return NextResponse.json(
        {
          error: "You must be logged in.",
        },
        { status: 401 }
      );
    }

    const url = new URL(request.url);

    const parsedAgentId = uuidSchema.safeParse(url.searchParams.get("agentId"));

    if (!parsedAgentId.success) {
      return NextResponse.json(
        {
          error: "A valid Agent ID is required.",
        },
        { status: 400 }
      );
    }

    const agentId = parsedAgentId.data;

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

    if (projectError || !project) {
      return NextResponse.json(
        {
          error:
            "Agent not found or you do not have access to it.",
        },
        { status: 404 }
      );
    }

    // ------------------------------------------
    // Get ALL conversations for this agent
    // ------------------------------------------

    const {
      data: conversations,
      error: conversationsError,
    } = await supabase
      .from("conversations")
      .select(
        "id, project_id, title, created_at, updated_at"
      )
      .eq("project_id", project.id)
      .order("updated_at", {
        ascending: false,
      });

    if (conversationsError) {
      logger.error("Conversations error", conversationsError, { agentId: project.id });

      return NextResponse.json(
        {
          error: "Unable to load conversations.",
        },
        { status: 500 }
      );
    }

    // ------------------------------------------
    // Return conversations
    // ------------------------------------------

    return NextResponse.json({
      conversations: conversations || [],
    });
  } catch (error) {
    logger.error("History API error", error);

    return NextResponse.json(
      {
        error: "Unable to load conversations.",
      },
      { status: 500 }
    );
  }
}