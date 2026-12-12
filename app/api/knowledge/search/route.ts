import { NextResponse } from "next/server";

import { logger } from "@/lib/logger";
import { EMBEDDING_DIM, MAX_MATCHES } from "@/lib/rag/config";
import { createClient } from "@/lib/supabase/server";
import { generateEmbedding } from "@/lib/embeddings";
import { knowledgeSearchSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    logger.debug("[SEARCH] Knowledge search API called");

    // ========================================
    // SUPABASE CLIENT
    // ========================================

    const supabase = await createClient();

    // ========================================
    // AUTHENTICATION
    // ========================================

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) {
      logger.error("[SEARCH] Authentication error", authError);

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

    const parsedBody = knowledgeSearchSchema.safeParse(rawBody);
    if (!parsedBody.success) {
      return NextResponse.json(
        {
          error:
            parsedBody.error.issues[0]?.message || "Invalid search request.",
        },
        { status: 400 }
      );
    }

    const { projectId, query } = parsedBody.data;

    logger.debug("[SEARCH] Query received", { projectId, queryLength: query.length });

    // ========================================
    // VERIFY PROJECT OWNERSHIP
    // ========================================

    const {
      data: project,
      error: projectError,
    } = await supabase
      .from("projects")
      .select("id")
      .eq("id", projectId)
      .eq("user_id", user.id)
      .single();

    if (projectError || !project) {
      logger.error("[SEARCH] Project ownership error", projectError, { projectId });

      return NextResponse.json(
        {
          error:
            "You do not have access to this agent.",
        },
        { status: 403 }
      );
    }

    // ========================================
    // GENERATE QUERY EMBEDDING
    // ========================================

    const queryEmbedding =
      await generateEmbedding(
        query.trim()
      );

    if (
      queryEmbedding.length !== EMBEDDING_DIM
    ) {
      throw new Error(
        `Expected ${EMBEDDING_DIM} dimensions but received ${queryEmbedding.length}.`
      );
    }

    // ========================================
    // VECTOR SEARCH
    // ========================================

    const {
      data: matches,
      error: searchError,
    } = await supabase.rpc(
      "match_knowledge_chunks",
      {
        query_embedding:
          queryEmbedding,

        match_project_id:
          projectId,

        match_count: MAX_MATCHES,
      }
    );

    if (searchError) {
      logger.error("[SEARCH] Vector search error", searchError, { projectId });

      throw new Error("Vector search failed.");
    }

    // ========================================
    // NORMALIZE RESULTS
    // ========================================

    const results =
      Array.isArray(matches)
        ? matches
        : [];

    logger.debug("[SEARCH] Knowledge matches found", {
      projectId,
      count: results.length,
    });

    // ========================================
    // RETURN RESULTS
    // ========================================

    return NextResponse.json(
      {
        success: true,

        query,

        matches: results,
      },
      { status: 200 }
    );
  } catch (error) {
    logger.error("[SEARCH] Knowledge search error", error);

    return NextResponse.json(
      {
        error: "Unexpected knowledge search error.",
      },
      { status: 500 }
    );
  }
}