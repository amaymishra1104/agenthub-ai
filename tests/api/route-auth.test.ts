import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/rate-limit";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_USER_ID = "22222222-2222-4222-8222-222222222222";
const AGENT_ID = "33333333-3333-4333-8333-333333333333";
const CONVERSATION_ID = "44444444-4444-4444-8444-444444444444";
const DOCUMENT_ID = "55555555-5555-4555-8555-555555555555";

const mockGetUser = vi.fn();
const mockFrom = vi.fn();
const mockRpc = vi.fn();
const mockGroqCreate = vi.fn();
const mockGenerateEmbedding = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(async () => ({
    auth: { getUser: mockGetUser },
    from: mockFrom,
    rpc: mockRpc,
    storage: {
      from: vi.fn(() => ({
        upload: vi.fn(),
        download: vi.fn(),
        remove: vi.fn(),
      })),
    },
  })),
}));

vi.mock("@/lib/embeddings", () => ({
  generateEmbedding: mockGenerateEmbedding,
}));

vi.mock("groq-sdk", () => ({
  default: class MockGroq {
    chat = {
      completions: {
        create: mockGroqCreate,
      },
    };
  },
}));

function makeQueryChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const returnSelf = () => chain;
  chain.select = vi.fn(returnSelf);
  chain.eq = vi.fn(returnSelf);
  chain.order = vi.fn(returnSelf);
  chain.limit = vi.fn(returnSelf);
  chain.in = vi.fn(returnSelf);
  chain.insert = vi.fn(async () => ({ error: null }));
  chain.update = vi.fn(returnSelf);
  chain.delete = vi.fn(returnSelf);
  chain.single = vi.fn(async () => result);
  chain.maybeSingle = vi.fn(async () => result);
  chain.then = (resolve: (val: unknown) => unknown) =>
    Promise.resolve(result).then(resolve);
  return chain;
}

describe("API route auth, ownership, validation, and rate limiting", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimits();
    process.env.GROQ_API_KEY = "dummy-groq-key";
    delete process.env.GROQ_MODEL;
  });

  it("returns 401 across protected routes when signed out", async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

    const { GET: getAgent, PATCH: patchAgent, DELETE: deleteAgent } = await import(
      "@/app/api/agents/[id]/route"
    );
    const { POST: postChat } = await import("@/app/api/chat/route");
    const { POST: postConversation } = await import(
      "@/app/api/chat/conversations/route"
    );
    const { GET: getHistory } = await import("@/app/api/chat/history/route");
    const { GET: getMessages } = await import("@/app/api/chat/messages/route");
    const { GET: getDocs, DELETE: deleteDoc } = await import(
      "@/app/api/knowledge/documents/route"
    );
    const { POST: postUpload } = await import(
      "@/app/api/knowledge/upload/route"
    );
    const { POST: postProcess } = await import(
      "@/app/api/knowledge/process/route"
    );
    const { POST: postEmbed } = await import("@/app/api/knowledge/embed/route");
    const { POST: postSearch } = await import(
      "@/app/api/knowledge/search/route"
    );

    const ctx = { params: Promise.resolve({ id: AGENT_ID }) };

    expect((await getAgent(new Request("http://localhost"), ctx)).status).toBe(401);
    expect(
      (
        await patchAgent(
          new Request("http://localhost", {
            method: "PATCH",
            body: JSON.stringify({ name: "A", prompt: "P" }),
          }),
          ctx
        )
      ).status
    ).toBe(401);
    expect((await deleteAgent(new Request("http://localhost"), ctx)).status).toBe(401);
    expect(
      (
        await postChat(
          new Request("http://localhost", {
            method: "POST",
            body: JSON.stringify({
              agentId: AGENT_ID,
              conversationId: CONVERSATION_ID,
              message: "Hello",
            }),
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await postConversation(
          new Request("http://localhost", {
            method: "POST",
            body: JSON.stringify({ agentId: AGENT_ID }),
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await getHistory(
          new Request(`http://localhost/api/chat/history?agentId=${AGENT_ID}`)
        )
      ).status
    ).toBe(401);
    expect(
      (
        await getMessages(
          new Request(
            `http://localhost/api/chat/messages?conversationId=${CONVERSATION_ID}`
          )
        )
      ).status
    ).toBe(401);
    expect(
      (
        await getDocs(
          new Request(
            `http://localhost/api/knowledge/documents?agentId=${AGENT_ID}`
          )
        )
      ).status
    ).toBe(401);
    expect(
      (
        await deleteDoc(
          new Request(
            `http://localhost/api/knowledge/documents?documentId=${DOCUMENT_ID}`,
            { method: "DELETE" }
          )
        )
      ).status
    ).toBe(401);
    expect(
      (
        await postUpload(
          new Request("http://localhost", { method: "POST" })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await postProcess(
          new Request("http://localhost", {
            method: "POST",
            body: JSON.stringify({ documentId: DOCUMENT_ID }),
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await postEmbed(
          new Request("http://localhost", {
            method: "POST",
            body: JSON.stringify({ documentId: DOCUMENT_ID }),
          })
        )
      ).status
    ).toBe(401);
    expect(
      (
        await postSearch(
          new Request("http://localhost", {
            method: "POST",
            body: JSON.stringify({ projectId: AGENT_ID, query: "test" }),
          })
        )
      ).status
    ).toBe(401);
  });

  it("returns 404 or 403 when accessing another user's agent or document", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_ID } },
      error: null,
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "projects") {
        return makeQueryChain({
          data: null,
          error: { message: "Row not found" },
        });
      }
      if (table === "conversations") {
        return makeQueryChain({
          data: {
            id: CONVERSATION_ID,
            project_id: AGENT_ID,
            title: "Other Chat",
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-01T00:00:00Z",
            projects: { id: AGENT_ID, user_id: OTHER_USER_ID },
          },
          error: null,
        });
      }
      if (table === "knowledge_documents") {
        return makeQueryChain({
          data: {
            id: DOCUMENT_ID,
            project_id: AGENT_ID,
            file_name: "secret.txt",
            file_type: "text/plain",
            file_path: `${OTHER_USER_ID}/${AGENT_ID}/secret.txt`,
          },
          error: null,
        });
      }
      return makeQueryChain({ data: null, error: null });
    });

    const { GET: getAgent, PATCH: patchAgent, DELETE: deleteAgent } = await import(
      "@/app/api/agents/[id]/route"
    );
    const { POST: postChat } = await import("@/app/api/chat/route");
    const { GET: getMessages } = await import("@/app/api/chat/messages/route");
    const { DELETE: deleteDoc } = await import(
      "@/app/api/knowledge/documents/route"
    );
    const { POST: postProcess } = await import(
      "@/app/api/knowledge/process/route"
    );
    const { POST: postEmbed } = await import("@/app/api/knowledge/embed/route");
    const { POST: postSearch } = await import(
      "@/app/api/knowledge/search/route"
    );

    const ctx = { params: Promise.resolve({ id: AGENT_ID }) };

    expect((await getAgent(new Request("http://localhost"), ctx)).status).toBe(404);
    expect(
      (
        await patchAgent(
          new Request("http://localhost", {
            method: "PATCH",
            body: JSON.stringify({ name: "A", prompt: "P" }),
          }),
          ctx
        )
      ).status
    ).toBe(404);
    expect((await deleteAgent(new Request("http://localhost"), ctx)).status).toBe(404);
    expect(
      (
        await postChat(
          new Request("http://localhost", {
            method: "POST",
            body: JSON.stringify({
              agentId: AGENT_ID,
              conversationId: CONVERSATION_ID,
              message: "Hello",
            }),
          })
        )
      ).status
    ).toBe(404);
    expect(
      (
        await getMessages(
          new Request(
            `http://localhost/api/chat/messages?conversationId=${CONVERSATION_ID}`
          )
        )
      ).status
    ).toBe(403);
    expect(
      (
        await deleteDoc(
          new Request(
            `http://localhost/api/knowledge/documents?documentId=${DOCUMENT_ID}`,
            { method: "DELETE" }
          )
        )
      ).status
    ).toBe(403);
    expect(
      (
        await postProcess(
          new Request("http://localhost", {
            method: "POST",
            body: JSON.stringify({ documentId: DOCUMENT_ID }),
          })
        )
      ).status
    ).toBe(403);
    expect(
      (
        await postEmbed(
          new Request("http://localhost", {
            method: "POST",
            body: JSON.stringify({ documentId: DOCUMENT_ID }),
          })
        )
      ).status
    ).toBe(403);
    expect(
      (
        await postSearch(
          new Request("http://localhost", {
            method: "POST",
            body: JSON.stringify({ projectId: AGENT_ID, query: "secret" }),
          })
        )
      ).status
    ).toBe(403);
  });

  it("validates UUIDs, message max length, and enforces 429 rate limits on POST /api/chat", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_ID } },
      error: null,
    });
    mockFrom.mockImplementation(() =>
      makeQueryChain({ data: null, error: { message: "Not found" } })
    );

    const { POST: postChat } = await import("@/app/api/chat/route");

    const invalidUuidRes = await postChat(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({
          agentId: "not-a-uuid",
          conversationId: CONVERSATION_ID,
          message: "hi",
        }),
      })
    );
    expect(invalidUuidRes.status).toBe(400);

    const longMessageRes = await postChat(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({
          agentId: AGENT_ID,
          conversationId: CONVERSATION_ID,
          message: "a".repeat(4001),
        }),
      })
    );
    expect(longMessageRes.status).toBe(400);

    // Exhaust 30 chat requests (all 30 consume rate limit before 404 ownership check)
    for (let i = 0; i < 28; i++) {
      const res = await postChat(
        new Request("http://localhost", {
          method: "POST",
          body: JSON.stringify({
            agentId: AGENT_ID,
            conversationId: CONVERSATION_ID,
            message: "hi",
          }),
        })
      );
      expect(res.status).toBe(404);
    }

    const rateLimited = await postChat(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({
          agentId: AGENT_ID,
          conversationId: CONVERSATION_ID,
          message: "hi",
        }),
      })
    );
    expect(rateLimited.status).toBe(429);
    expect(Number(rateLimited.headers.get("Retry-After"))).toBeGreaterThan(0);
  });

  it("returns 503 with friendly message when embedding fails after retry", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_ID } },
      error: null,
    });
    mockFrom.mockImplementation((table: string) => {
      if (table === "projects") {
        return makeQueryChain({ data: { id: AGENT_ID, name: "Bot" }, error: null });
      }
      if (table === "prompts") {
        return makeQueryChain({ data: { content: "Be helpful." }, error: null });
      }
      if (table === "conversations") {
        return makeQueryChain({
          data: {
            id: CONVERSATION_ID,
            project_id: AGENT_ID,
            title: "Chat",
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-01T00:00:00Z",
          },
          error: null,
        });
      }
      if (table === "messages") {
        return makeQueryChain({ data: [], error: null });
      }
      return makeQueryChain({ data: null, error: null });
    });

    mockGenerateEmbedding.mockRejectedValue(new Error("ONNX failure"));

    const { POST: postChat } = await import("@/app/api/chat/route");
    const response = await postChat(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({
          agentId: AGENT_ID,
          conversationId: CONVERSATION_ID,
          message: "What is your return policy?",
        }),
      })
    );

    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body).toEqual({
      error:
        "The knowledge search is temporarily unavailable. Please try again in a moment.",
    });
    expect(mockGenerateEmbedding).toHaveBeenCalledTimes(2);
  });

  it("skips retrieval for pure small talk and still streams response using system prompt", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_ID } },
      error: null,
    });
    mockFrom.mockImplementation((table: string) => {
      if (table === "projects") {
        return makeQueryChain({ data: { id: AGENT_ID, name: "Bot" }, error: null });
      }
      if (table === "prompts") {
        return makeQueryChain({
          data: { content: "You are Acme Assistant." },
          error: null,
        });
      }
      if (table === "conversations") {
        return makeQueryChain({
          data: {
            id: CONVERSATION_ID,
            project_id: AGENT_ID,
            title: "Chat",
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-01T00:00:00Z",
          },
          error: null,
        });
      }
      if (table === "messages") {
        return makeQueryChain({ data: [], error: null });
      }
      return makeQueryChain({ data: null, error: null });
    });

    mockGroqCreate.mockResolvedValue({
      async *[Symbol.asyncIterator]() {
        yield {
          choices: [{ delta: { reasoning: "Internal chain of thought", content: null } }],
        };
        yield { choices: [{ delta: { content: "Hello! How can I help?" } }] };
      },
    });

    const { POST: postChat } = await import("@/app/api/chat/route");
    const response = await postChat(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({
          agentId: AGENT_ID,
          conversationId: CONVERSATION_ID,
          message: "Hello!",
        }),
      })
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("X-Sources")).toBeNull();
    const text = await response.text();
    expect(text).toContain("Hello! How can I help?");
    expect(text).not.toContain("Internal chain of thought");
    expect(mockGenerateEmbedding).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
    expect(mockGroqCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "openai/gpt-oss-20b",
        max_tokens: 2000,
        reasoning_effort: "low",
        messages: expect.arrayContaining([
          expect.objectContaining({
            role: "system",
            content: expect.stringContaining("You are Acme Assistant."),
          }),
        ]),
      })
    );

    const groqCall = mockGroqCreate.mock.calls.at(-1)?.[0];
    const systemMessage = groqCall?.messages?.[0]?.content ?? "";
    expect(systemMessage).toContain("SMALL-TALK INSTRUCTIONS:");
    expect(systemMessage).toContain("ask how you can help");
    expect(systemMessage).not.toContain("strictly rely on the provided context");
  });

  it("returns 503 with safe message when Groq returns 404 model_not_found", async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_ID } },
      error: null,
    });
    mockFrom.mockImplementation((table: string) => {
      if (table === "projects") {
        return makeQueryChain({ data: { id: AGENT_ID, name: "Bot" }, error: null });
      }
      if (table === "prompts") {
        return makeQueryChain({ data: { content: "Be helpful." }, error: null });
      }
      if (table === "conversations") {
        return makeQueryChain({
          data: {
            id: CONVERSATION_ID,
            project_id: AGENT_ID,
            title: "Chat",
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-01T00:00:00Z",
          },
          error: null,
        });
      }
      if (table === "messages") {
        return makeQueryChain({ data: [], error: null });
      }
      return makeQueryChain({ data: null, error: null });
    });

    const notFoundError = Object.assign(new Error("Model not found"), {
      status: 404,
      error: { code: "model_not_found" },
    });
    mockGroqCreate.mockRejectedValueOnce(notFoundError);

    const { POST: postChat } = await import("@/app/api/chat/route");
    const response = await postChat(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({
          agentId: AGENT_ID,
          conversationId: CONVERSATION_ID,
          message: "Hello!",
        }),
      })
    );

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "The AI model is temporarily unavailable.",
    });
  });

  it("sets X-Sources for retrieval hits and excludes documents from other projects", async () => {
    const OTHER_PROJECT_ID = "66666666-6666-4666-8666-666666666666";
    const SECOND_DOC_ID = "77777777-7777-4777-8777-777777777777";
    const FOREIGN_DOC_ID = "88888888-8888-4888-8888-888888888888";

    mockGetUser.mockResolvedValue({
      data: { user: { id: USER_ID } },
      error: null,
    });

    const knowledgeDocsChain = makeQueryChain({
      data: [
        { id: DOCUMENT_ID, file_name: "returns-policy.pdf" },
        { id: SECOND_DOC_ID, file_name: "shipping-guide.md" },
      ],
      error: null,
    });

    mockFrom.mockImplementation((table: string) => {
      if (table === "projects") {
        return makeQueryChain({ data: { id: AGENT_ID, name: "Bot" }, error: null });
      }
      if (table === "prompts") {
        return makeQueryChain({ data: { content: "Be helpful." }, error: null });
      }
      if (table === "conversations") {
        return makeQueryChain({
          data: {
            id: CONVERSATION_ID,
            project_id: AGENT_ID,
            title: "Chat",
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-01T00:00:00Z",
          },
          error: null,
        });
      }
      if (table === "messages") {
        return makeQueryChain({ data: [], error: null });
      }
      if (table === "knowledge_documents") {
        return knowledgeDocsChain;
      }
      return makeQueryChain({ data: null, error: null });
    });

    mockGenerateEmbedding.mockResolvedValue(new Array(384).fill(0.05));
    mockRpc.mockResolvedValue({
      data: [
        {
          id: "chunk-1",
          document_id: DOCUMENT_ID,
          project_id: AGENT_ID,
          content: "Returns allowed within 30 days.",
          similarity: 0.89,
        },
        {
          id: "chunk-foreign",
          document_id: FOREIGN_DOC_ID,
          project_id: OTHER_PROJECT_ID,
          content: "Secret document belonging to another project.",
          similarity: 0.85,
        },
        {
          id: "chunk-2",
          document_id: SECOND_DOC_ID,
          project_id: AGENT_ID,
          content: "Shipping takes 2 business days.",
          similarity: 0.72,
        },
      ],
      error: null,
    });

    mockGroqCreate.mockResolvedValue({
      async *[Symbol.asyncIterator]() {
        yield { choices: [{ delta: { content: "30 days return policy." } }] };
      },
    });

    const { POST: postChat } = await import("@/app/api/chat/route");
    const response = await postChat(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({
          agentId: AGENT_ID,
          conversationId: CONVERSATION_ID,
          message: "What is your return and shipping policy?",
        }),
      })
    );

    expect(response.status).toBe(200);
    const rawSources = response.headers.get("X-Sources");
    expect(rawSources).not.toBeNull();
    const decoded = JSON.parse(decodeURIComponent(rawSources!));
    expect(decoded).toEqual(["returns-policy.pdf", "shipping-guide.md"]);
    expect(knowledgeDocsChain.eq).toHaveBeenCalledWith("project_id", AGENT_ID);
    expect(knowledgeDocsChain.in).toHaveBeenCalledWith("id", [
      DOCUMENT_ID,
      SECOND_DOC_ID,
    ]);
  });
});
