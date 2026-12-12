import { afterEach, describe, expect, it, vi } from "vitest";

describe("RAG & Groq config", () => {
  afterEach(() => {
    delete process.env.GROQ_MODEL;
    vi.resetModules();
  });

  it("defaults GROQ_MODEL to openai/gpt-oss-20b and configures reasoning settings", async () => {
    delete process.env.GROQ_MODEL;
    vi.resetModules();

    const config = await import("@/lib/rag/config");
    expect(config.DEFAULT_GROQ_MODEL).toBe("openai/gpt-oss-20b");
    expect(config.GROQ_MODEL).toBe("openai/gpt-oss-20b");
    expect(config.getGroqModel()).toBe("openai/gpt-oss-20b");
    expect(config.GROQ_MAX_TOKENS).toBe(2000);
    expect(config.GROQ_REASONING_EFFORT).toBe("low");
  });

  it("reads GROQ_MODEL from process.env.GROQ_MODEL when set", async () => {
    process.env.GROQ_MODEL = "openai/gpt-oss-120b";
    vi.resetModules();

    const config = await import("@/lib/rag/config");
    expect(config.GROQ_MODEL).toBe("openai/gpt-oss-120b");
    expect(config.getGroqModel()).toBe("openai/gpt-oss-120b");
  });
});
