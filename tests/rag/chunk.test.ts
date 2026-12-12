import { describe, expect, it } from "vitest";
import { splitTextIntoChunks } from "@/lib/rag/chunk";
import { CHUNK_SIZE, OVERLAP } from "@/lib/rag/config";

describe("splitTextIntoChunks", () => {
  it("returns an empty array for empty or whitespace-only text", () => {
    expect(splitTextIntoChunks("")).toEqual([]);
    expect(splitTextIntoChunks("   \n\n\t  ")).toEqual([]);
  });

  it("keeps short text as a single trimmed chunk", () => {
    const text = "Returns are accepted within 14 days of delivery.\r\n";
    const chunks = splitTextIntoChunks(text);
    expect(chunks).toEqual(["Returns are accepted within 14 days of delivery."]);
  });

  it("uses default 1200-char chunk size and 200-char overlap", () => {
    expect(CHUNK_SIZE).toBe(1200);
    expect(OVERLAP).toBe(200);

    const repeated = Array.from(
      { length: 40 },
      (_, idx) => `Sentence number ${idx + 1} explains our standard store policy clearly.`
    ).join(" ");

    const chunks = splitTextIntoChunks(repeated);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(CHUNK_SIZE);
      expect(chunk.length).toBeGreaterThan(0);
    }

    // Verify overlap: tail of chunk 0 appears at the start of chunk 1
    const tail = chunks[0].slice(-120);
    expect(chunks[1]).toContain(tail.trim().split(" ").slice(1).join(" "));
  });

  it("prefers sentence and paragraph boundaries when splitting", () => {
    const first =
      "First section explains the warranty period in detail so customers know coverage.";
    const second =
      "Second section explains the return shipping label process and inspection times.";
    const text = `${first} ${second}`;

    // Threshold 0.6 * 100 = 60: sentence boundary after first (~80 chars) is > 60
    const chunks = splitTextIntoChunks(text, 100, 10);
    expect(chunks[0]).toBe(first);
    expect(chunks[1]).toContain("Second section");
  });
});
