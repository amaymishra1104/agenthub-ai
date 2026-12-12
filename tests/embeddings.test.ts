import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIM } from "@/lib/rag/config";

const mockExtractor = vi.fn();
const mockPipeline = vi.fn(async () => mockExtractor);
const mockHfFeatureExtraction = vi.fn();

vi.mock("@huggingface/transformers", () => ({
  env: {
    cacheDir: null as string | null,
  },
  pipeline: mockPipeline,
}));

vi.mock("@huggingface/inference", () => ({
  InferenceClient: class MockInferenceClient {
    featureExtraction = mockHfFeatureExtraction;
  },
}));

function makeUnitVector(dim = EMBEDDING_DIM): Float32Array {
  const vec = new Float32Array(dim);
  const val = 1 / Math.sqrt(dim);
  vec.fill(val);
  return vec;
}

describe("generateEmbedding (local ONNX pipeline)", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    delete process.env.EMBEDDING_PROVIDER;
    delete process.env.EMBEDDING_DTYPE;
    delete process.env.HUGGINGFACE_API_KEY;
    const { resetEmbeddingsStateForTests } = await import("@/lib/embeddings");
    resetEmbeddingsStateForTests();
  });

  afterEach(() => {
    delete process.env.EMBEDDING_PROVIDER;
    delete process.env.EMBEDDING_DTYPE;
    delete process.env.HUGGINGFACE_API_KEY;
  });

  it("loads Xenova/all-MiniLM-L6-v2 with q8 dtype by default and returns normalized 384-dim vector", async () => {
    mockExtractor.mockResolvedValueOnce({
      data: makeUnitVector(EMBEDDING_DIM),
    });

    const { generateEmbedding } = await import("@/lib/embeddings");
    const result = await generateEmbedding("Hello world");

    expect(mockPipeline).toHaveBeenCalledTimes(1);
    expect(mockPipeline).toHaveBeenCalledWith(
      "feature-extraction",
      "Xenova/all-MiniLM-L6-v2",
      expect.objectContaining({
        dtype: "q8",
        session_options: {
          intraOpNumThreads: 1,
          enableCpuMemArena: false,
          enableMemPattern: false,
        },
      })
    );
    expect(mockExtractor).toHaveBeenCalledWith("Hello world", {
      pooling: "mean",
      normalize: true,
    });
    expect(result).toHaveLength(EMBEDDING_DIM);

    const norm = Math.sqrt(result.reduce((s, v) => s + v * v, 0));
    expect(norm).toBeCloseTo(1, 4);
  });

  it("throws when embedding dimensions do not match 384", async () => {
    mockExtractor.mockResolvedValueOnce({
      data: new Float32Array(128).fill(0.1),
    });

    const { generateEmbedding } = await import("@/lib/embeddings");
    await expect(generateEmbedding("Wrong dim")).rejects.toThrow("Expected 384");
  });

  it("respects EMBEDDING_DTYPE and serializes concurrent calls", async () => {
    process.env.EMBEDDING_DTYPE = "fp32";

    let activeCalls = 0;
    let maxConcurrentCalls = 0;

    mockExtractor.mockImplementation(async () => {
      activeCalls++;
      maxConcurrentCalls = Math.max(maxConcurrentCalls, activeCalls);
      await new Promise((resolve) => setTimeout(resolve, 15));
      activeCalls--;
      return { data: makeUnitVector(EMBEDDING_DIM) };
    });

    const { generateEmbedding } = await import("@/lib/embeddings");
    const [a, b, c] = await Promise.all([
      generateEmbedding("First"),
      generateEmbedding("Second"),
      generateEmbedding("Third"),
    ]);

    expect(a).toHaveLength(EMBEDDING_DIM);
    expect(b).toHaveLength(EMBEDDING_DIM);
    expect(c).toHaveLength(EMBEDDING_DIM);
    expect(mockPipeline).toHaveBeenCalledTimes(1);
    expect(mockPipeline).toHaveBeenCalledWith(
      "feature-extraction",
      "Xenova/all-MiniLM-L6-v2",
      expect.objectContaining({ dtype: "fp32" })
    );
    expect(maxConcurrentCalls).toBe(1);
  });

  it("shares the singleton pipeline between preloadEmbeddingModel and generateEmbedding", async () => {
    mockExtractor.mockResolvedValue({
      data: makeUnitVector(EMBEDDING_DIM),
    });

    const { preloadEmbeddingModel, generateEmbedding } = await import(
      "@/lib/embeddings"
    );
    await preloadEmbeddingModel();
    const vec = await generateEmbedding("Preloaded request");

    expect(mockPipeline).toHaveBeenCalledTimes(1);
    expect(vec).toHaveLength(EMBEDDING_DIM);
  });

  it("supports optional EMBEDDING_PROVIDER=hf mode", async () => {
    process.env.EMBEDDING_PROVIDER = "hf";
    process.env.HUGGINGFACE_API_KEY = "dummy-hf-key";
    mockHfFeatureExtraction.mockResolvedValueOnce(
      Array.from(makeUnitVector(EMBEDDING_DIM))
    );

    const { generateEmbedding } = await import("@/lib/embeddings");
    const vec = await generateEmbedding("Via HF API");

    expect(mockPipeline).not.toHaveBeenCalled();
    expect(mockHfFeatureExtraction).toHaveBeenCalledWith({
      model: "sentence-transformers/all-MiniLM-L6-v2",
      inputs: "Via HF API",
    });
    expect(vec).toHaveLength(EMBEDDING_DIM);
  });
});
