import { describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIM, MAX_MATCHES, MIN_SIMILARITY } from "@/lib/rag/config";
import {
  filterRelevantMatches,
  mergeKnowledgeMatches,
  retrieveKnowledgeForProject,
} from "@/lib/rag/retrieve";

describe("RAG retrieval helpers", () => {
  it("filters out matches below 0.45 and keeps top 5 sorted descending", () => {
    expect(MIN_SIMILARITY).toBe(0.45);
    expect(MAX_MATCHES).toBe(5);

    const merged = mergeKnowledgeMatches([
      [
        { id: "c1", content: "Chunk 1", similarity: 0.44 },
        { id: "c2", content: "Chunk 2", similarity: 0.45 },
        { id: "c3", content: "Chunk 3", similarity: 0.88 },
        { id: "c4", content: "Chunk 4", similarity: 0.62 },
      ],
      [
        { id: "c3", content: "Chunk 3", similarity: 0.91 },
        { id: "c5", content: "Chunk 5", similarity: 0.77 },
        { id: "c6", content: "Chunk 6", similarity: 0.55 },
        { id: "c7", content: "Chunk 7", similarity: 0.51 },
      ],
    ]);

    const relevant = filterRelevantMatches(merged);
    expect(relevant).toHaveLength(5);
    expect(relevant.map((m) => m.id)).toEqual(["c3", "c5", "c4", "c6", "c7"]);
    expect(relevant[0].similarity).toBe(0.91);
    expect(relevant.some((m) => m.id === "c1")).toBe(false);
  });

  it("runs expanded query fallback when primary similarity is below 0.60", async () => {
    const vector = new Array(EMBEDDING_DIM).fill(0.1);
    const embed = vi.fn(async () => vector);
    const rpc = vi
      .fn()
      .mockResolvedValueOnce({
        data: [{ id: "p1", content: "Low primary match", similarity: 0.42 }],
        error: null,
      })
      .mockResolvedValueOnce({
        data: [{ id: "p2", content: "Return policy: 14 days.", similarity: 0.79 }],
        error: null,
      });

    const result = await retrieveKnowledgeForProject({
      supabase: { rpc },
      projectId: "00000000-0000-4000-8000-000000000001",
      query: "What is your refund policy?",
      embed,
      retryDelayMs: 0,
    });

    expect(embed).toHaveBeenCalledTimes(2);
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(result.hasRelevantKnowledge).toBe(true);
    expect(result.topSimilarity).toBe(0.79);
    expect(result.knowledgeContext).toContain("Return policy: 14 days.");
  });

  it("retries embedding once on transient failure and throws if retry also fails", async () => {
    const vector = new Array(EMBEDDING_DIM).fill(0.1);
    const transientEmbed = vi
      .fn()
      .mockRejectedValueOnce(new Error("Transient error"))
      .mockResolvedValueOnce(vector);
    const rpc = vi.fn().mockResolvedValue({
      data: [{ id: "p1", content: "Policy text", similarity: 0.85 }],
      error: null,
    });

    const recovered = await retrieveKnowledgeForProject({
      supabase: { rpc },
      projectId: "00000000-0000-4000-8000-000000000001",
      query: "What is your policy?",
      embed: transientEmbed,
      retryDelayMs: 0,
    });

    expect(transientEmbed).toHaveBeenCalledTimes(2);
    expect(recovered.hasRelevantKnowledge).toBe(true);

    const failingEmbed = vi.fn().mockRejectedValue(new Error("Persistent failure"));
    await expect(
      retrieveKnowledgeForProject({
        supabase: { rpc },
        projectId: "00000000-0000-4000-8000-000000000001",
        query: "What is your policy?",
        embed: failingEmbed,
        retryDelayMs: 0,
      })
    ).rejects.toThrow("Persistent failure");
    expect(failingEmbed).toHaveBeenCalledTimes(2);
  });
});
