export const runtime = "nodejs";
export const maxDuration = 60;

import Groq from "groq-sdk";
import { randomUUID } from "crypto";
import { NextResponse } from "next/server";

import { logger } from "@/lib/logger";
import { CHAT_RATE_LIMIT, checkRateLimit } from "@/lib/rate-limit";
import {
  getGroqModel,
  GROQ_MAX_TOKENS,
  GROQ_REASONING_EFFORT,
  GROQ_TEMPERATURE,
} from "@/lib/rag/config";
import { buildRagSystemPrompt, buildSmallTalkSystemPrompt } from "@/lib/rag/prompt";
import { retrieveKnowledgeForProject } from "@/lib/rag/retrieve";
import { isSmallTalk } from "@/lib/rag/smalltalk";
import { createClient } from "@/lib/supabase/server";
import { generateEmbedding } from "@/lib/embeddings";
import { chatRequestSchema } from "@/lib/validation";

// ============================================================
// ERROR HELPERS
// ============================================================

function isModelNotFoundError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const record = error as {
    status?: unknown;
    code?: unknown;
    message?: unknown;
    error?: { code?: unknown; error?: { code?: unknown } };
  };

  if (record.status === 404) {
    return true;
  }

  if (
    record.code === "model_not_found" ||
    record.error?.code === "model_not_found" ||
    record.error?.error?.code === "model_not_found"
  ) {
    return true;
  }

  if (
    typeof record.message === "string" &&
    record.message.toLowerCase().includes("model_not_found")
  ) {
    return true;
  }

  return false;
}

// ============================================================
// POST /api/chat
// ============================================================

export async function POST(
  request: Request
) {
  try {
    // ========================================================
    // 1. GROQ API KEY
    // ========================================================

    const apiKey =
      process.env.GROQ_API_KEY;

    if (!apiKey) {
      logger.error("[CHAT] GROQ_API_KEY is missing");

      return NextResponse.json(
        {
          error:
            "AI service is not configured on the server.",
        },
        { status: 500 }
      );
    }

    const groq =
      new Groq({
        apiKey,
      });

    // ========================================================
    // 2. SUPABASE
    // ========================================================

    const supabase =
      await createClient();

    // ========================================================
    // 3. AUTHENTICATION
    // ========================================================

    const {
      data: { user },
      error: authError,
    } =
      await supabase.auth.getUser();

    if (authError) {
      logger.error("[CHAT] Authentication error", authError);

      return NextResponse.json(
        {
          error:
            "Authentication failed.",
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

    // ========================================================
    // 3b. RATE LIMITING
    // ========================================================

    const rateLimitResult = checkRateLimit(
      `chat:${user.id}`,
      CHAT_RATE_LIMIT
    );

    if (!rateLimitResult.allowed) {
      return NextResponse.json(
        {
          error: "Too many chat requests. Please wait before trying again.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimitResult.retryAfterSeconds),
          },
        }
      );
    }

    // ========================================================
    // 4. REQUEST BODY VALIDATION
    // ========================================================

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON request body." },
        { status: 400 }
      );
    }

    const parsedBody = chatRequestSchema.safeParse(rawBody);

    if (!parsedBody.success) {
      return NextResponse.json(
        {
          error:
            parsedBody.error.issues[0]?.message || "Invalid chat request.",
        },
        { status: 400 }
      );
    }

    const {
      agentId,
      message: trimmedMessage,
      conversationId: requestedConversationId,
    } = parsedBody.data;

    // ========================================================
    // 5. VERIFY AGENT OWNERSHIP
    // ========================================================

    const {
      data: project,
      error: projectError,
    } =
      await supabase
        .from("projects")
        .select("id, name")
        .eq("id", agentId)
        .eq(
          "user_id",
          user.id
        )
        .single();

    if (
      projectError ||
      !project
    ) {
      logger.error("[CHAT] Agent ownership error", projectError, { agentId });

      return NextResponse.json(
        {
          error:
            "Agent not found or you do not have access to it.",
        },
        { status: 404 }
      );
    }

    // ========================================================
    // 6. LOAD SYSTEM PROMPT
    // ========================================================

    const {
      data: prompt,
      error: promptError,
    } =
      await supabase
        .from("prompts")
        .select("content")
        .eq(
          "project_id",
          project.id
        )
        .order(
          "created_at",
          {
            ascending: false,
          }
        )
        .limit(1)
        .maybeSingle();

    if (promptError) {
      logger.error("[CHAT] Prompt loading error", promptError, { agentId: project.id });

      return NextResponse.json(
        {
          error:
            "Unable to load the agent instructions.",
        },
        { status: 500 }
      );
    }

    const configuredPrompt = prompt?.content;

    // ========================================================
    // 7. VERIFY CONVERSATION
    // ========================================================

    const {
      data: conversation,
      error:
        conversationError,
    } =
      await supabase
        .from("conversations")
        .select(
          "id, project_id, title, created_at, updated_at"
        )
        .eq(
          "id",
          requestedConversationId
        )
        .eq(
          "project_id",
          project.id
        )
        .single();

    if (
      conversationError ||
      !conversation
    ) {
      logger.error("[CHAT] Conversation error", conversationError, { conversationId: requestedConversationId });

      return NextResponse.json(
        {
          error:
            "Conversation not found or you do not have access to it.",
        },
        { status: 404 }
      );
    }

    const conversationId =
      conversation.id;

    // ========================================================
    // 8. LOAD CONVERSATION HISTORY
    // ========================================================

    const {
      data: previousMessages,
      error: historyError,
    } =
      await supabase
        .from("messages")
        .select(
          "role, content"
        )
        .eq(
          "conversation_id",
          conversationId
        )
        .order(
          "created_at",
          {
            ascending: true,
          }
        );

    if (historyError) {
      logger.error("[CHAT] History error", historyError, { conversationId });

      return NextResponse.json(
        {
          error:
            "Unable to load conversation history.",
        },
        { status: 500 }
      );
    }

    // ========================================================
    // 9. SAVE USER MESSAGE
    // ========================================================

    const userMessageId =
      randomUUID();

    const userMessage = {
      id:
        userMessageId,

      conversation_id:
        conversationId,

      role:
        "user" as const,

      content:
        trimmedMessage,

      created_at:
        new Date().toISOString(),
    };

    const {
      error:
        userMessageInsertError,
    } =
      await supabase
        .from("messages")
        .insert({
          id:
            userMessage.id,

          conversation_id:
            userMessage.conversation_id,

          role:
            userMessage.role,

          content:
            userMessage.content,

          created_at:
            userMessage.created_at,
        });

    if (
      userMessageInsertError
    ) {
      logger.error("[CHAT] User message insert error", userMessageInsertError, { conversationId });

      return NextResponse.json(
        {
          error:
            "Unable to save your message.",
        },
        { status: 500 }
      );
    }

    // ========================================================
    // 10. RAG RETRIEVAL (SKIPPED FOR PURE SMALL TALK)
    // ========================================================

    const smallTalk = isSmallTalk(trimmedMessage);
    let knowledgeContext = "";
    let hasRelevantKnowledge = false;
    let topSimilarity = 0;
    let sourceTitles: string[] = [];

    if (smallTalk) {
      logger.debug("[RAG] Skipping retrieval for small talk", {
        agentId: project.id,
      });
    } else {
      try {
        const retrieval = await retrieveKnowledgeForProject({
          supabase,
          projectId: project.id,
          query: trimmedMessage,
          embed: generateEmbedding,
        });

        knowledgeContext = retrieval.knowledgeContext;
        hasRelevantKnowledge = retrieval.hasRelevantKnowledge;
        topSimilarity = retrieval.topSimilarity;

        if (retrieval.hasRelevantKnowledge && retrieval.relevantMatches.length > 0) {
          const orderedDocumentIds = Array.from(
            new Set(
              retrieval.relevantMatches
                .filter(
                  (match) =>
                    typeof match.document_id === "string" &&
                    (!match.project_id || match.project_id === project.id)
                )
                .map((match) => match.document_id as string)
            )
          ).slice(0, 5);

          if (orderedDocumentIds.length > 0) {
            const { data: sourceDocs, error: sourceDocsError } = await supabase
              .from("knowledge_documents")
              .select("id, file_name")
              .in("id", orderedDocumentIds)
              .eq("project_id", project.id);

            if (sourceDocsError) {
              logger.warn("[RAG] Could not resolve source document titles", {
                agentId: project.id,
              });
            } else if (Array.isArray(sourceDocs)) {
              const titleById = new Map<string, string>();
              for (const doc of sourceDocs) {
                if (
                  typeof doc.id === "string" &&
                  typeof doc.file_name === "string" &&
                  doc.file_name.trim()
                ) {
                  titleById.set(doc.id, doc.file_name.trim());
                }
              }

              const uniqueTitles = new Set<string>();
              for (const docId of orderedDocumentIds) {
                const title = titleById.get(docId);
                if (title) {
                  uniqueTitles.add(title);
                }
                if (uniqueTitles.size >= 5) {
                  break;
                }
              }
              sourceTitles = Array.from(uniqueTitles);
            }
          }
        }
      } catch (knowledgeError) {
        logger.error("[RAG] Knowledge retrieval failed", knowledgeError);

        return NextResponse.json(
          {
            error:
              "The knowledge search is temporarily unavailable. Please try again in a moment.",
          },
          { status: 503 }
        );
      }
    }

    // ========================================================
    // 11. BUILD GROQ HISTORY
    // ========================================================

    const historyForGroq =
      (previousMessages || [])
        .filter(
          (msg) =>
            msg.role ===
              "user" ||
            msg.role ===
              "assistant"
        )
        .map(
          (msg) => ({
            role:
              msg.role ===
              "assistant"
                ? ("assistant" as const)
                : ("user" as const),

            content:
              msg.content,
          })
        );

    // ========================================================
    // 12. RAG SYSTEM PROMPT
    // ========================================================

    const ragSystemPrompt = smallTalk
      ? buildSmallTalkSystemPrompt(configuredPrompt)
      : buildRagSystemPrompt({
          configuredPrompt,
          knowledgeContext,
          hasRelevantKnowledge,
        });

    // ========================================================
    // 13. ADD CURRENT MESSAGE
    // ========================================================

    historyForGroq.push({
      role: "user",
      content:
        trimmedMessage,
    });

    // ========================================================
    // 14. GROQ STREAM
    // ========================================================

    const groqModel = getGroqModel();

    logger.debug("[AI] Starting Groq response generation", {
      model: groqModel,
      hasRelevantKnowledge,
      topSimilarity,
    });

    let stream;
    try {
      stream = await groq.chat.completions.create({
        model: groqModel,
        messages: [
          {
            role: "system",
            content: ragSystemPrompt,
          },
          ...historyForGroq,
        ],
        temperature: GROQ_TEMPERATURE,
        max_tokens: GROQ_MAX_TOKENS,
        reasoning_effort: GROQ_REASONING_EFFORT,
        stream: true,
      });
    } catch (groqError) {
      if (isModelNotFoundError(groqError)) {
        logger.error("[AI] Groq model not found", undefined, {
          model: groqModel,
        });

        return NextResponse.json(
          { error: "The AI model is temporarily unavailable." },
          { status: 503 }
        );
      }

      throw groqError;
    }

    // ========================================================
    // 15. CREATE READABLE STREAM
    // ========================================================

    const encoder =
      new TextEncoder();

    let fullResponse =
      "";

    const readableStream =
      new ReadableStream({
        async start(
          controller
        ) {
          try {
            // --------------------------------------
            // Send user message
            // --------------------------------------

            controller.enqueue(
              encoder.encode(
                JSON.stringify({
                  type:
                    "user_message",

                  message:
                    userMessage,
                }) + "\n"
              )
            );

            // --------------------------------------
            // Stream AI response
            // --------------------------------------

            for await (
              const chunk of stream
            ) {
              const content =
                chunk.choices[0]
                  ?.delta
                  ?.content;

              if (typeof content !== "string" || !content) {
                continue;
              }

              fullResponse +=
                content;

              controller.enqueue(
                encoder.encode(
                  JSON.stringify({
                    type:
                      "chunk",

                    content:
                      content,
                  }) + "\n"
                )
              );
            }

            // --------------------------------------
            // Validate response
            // --------------------------------------

            if (
              !fullResponse.trim()
            ) {
              throw new Error(
                "The AI returned an empty response."
              );
            }

            // --------------------------------------
            // Save assistant message
            // --------------------------------------

            const assistantMessageId =
              randomUUID();

            const assistantMessage =
              {
                id:
                  assistantMessageId,

                conversation_id:
                  conversationId,

                role:
                  "assistant" as const,

                content:
                  fullResponse,

                created_at:
                  new Date().toISOString(),
              };

            const {
              error:
                assistantMessageInsertError,
            } =
              await supabase
                .from("messages")
                .insert({
                  id:
                    assistantMessage.id,

                  conversation_id:
                    assistantMessage.conversation_id,

                  role:
                    assistantMessage.role,

                  content:
                    assistantMessage.content,

                  created_at:
                    assistantMessage.created_at,
                });

            if (
              assistantMessageInsertError
            ) {
              logger.error(
                "[CHAT] Failed to save assistant message",
                assistantMessageInsertError,
                { conversationId }
              );
              throw new Error(
                "Unable to save the generated response."
              );
            }

            // --------------------------------------
            // Update conversation
            // --------------------------------------

            await supabase
              .from("conversations")
              .update({
                updated_at:
                  new Date().toISOString(),
              })
              .eq(
                "id",
                conversationId
              );

            // --------------------------------------
            // Complete event
            // --------------------------------------

            controller.enqueue(
              encoder.encode(
                JSON.stringify({
                  type:
                    "complete",

                  assistantMessage,

                  conversation: {
                    id:
                      conversationId,

                    project_id:
                      project.id,

                    title:
                      conversation.title,
                  },
                }) + "\n"
              )
            );

            controller.close();
          } catch (error) {
            logger.error("[AI] Streaming error", error);

            controller.enqueue(
              encoder.encode(
                JSON.stringify({
                  type:
                    "error",

                  error: "Streaming failed. Please try again.",
                }) + "\n"
              )
            );

            controller.close();
          }
        },
      });

    // ========================================================
    // 16. RETURN STREAM
    // ========================================================

    const responseHeaders: Record<string, string> = {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    };

    if (!smallTalk && hasRelevantKnowledge && sourceTitles.length > 0) {
      responseHeaders["X-Sources"] = encodeURIComponent(
        JSON.stringify(sourceTitles)
      );
    }

    return new Response(readableStream, {
      status: 200,
      headers: responseHeaders,
    });
  } catch (error) {
    logger.error("[CHAT] Unhandled error", error);

    return NextResponse.json(
      {
        error: "Something went wrong while generating the response.",
      },
      { status: 500 }
    );
  }
}