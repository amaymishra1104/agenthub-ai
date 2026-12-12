import os from "os";
import path from "path";
import type { InferenceClient } from "@huggingface/inference";
import type {
  DataType,
  FeatureExtractionPipeline,
} from "@huggingface/transformers";
import { logger } from "@/lib/logger";
import {
  DEFAULT_EMBEDDING_DTYPE,
  EMBEDDING_DIM,
  EMBEDDING_MODEL,
  LOCAL_EMBEDDING_MODEL,
} from "@/lib/rag/config";

export type LocalSessionOptions = {
  intraOpNumThreads: number;
  enableCpuMemArena: boolean;
  enableMemPattern: boolean;
};

export const LOCAL_SESSION_OPTIONS: Readonly<LocalSessionOptions> = {
  intraOpNumThreads: 1,
  enableCpuMemArena: false,
  enableMemPattern: false,
};

type EmbeddingSingletonState = {
  hfClient: InferenceClient | null;
  localPipelinePromise: Promise<FeatureExtractionPipeline> | null;
  embeddingQueue: Promise<void>;
};

const globalForEmbeddings = globalThis as typeof globalThis & {
  __agenthubEmbeddingState?: EmbeddingSingletonState;
};

function getEmbeddingState(): EmbeddingSingletonState {
  if (!globalForEmbeddings.__agenthubEmbeddingState) {
    globalForEmbeddings.__agenthubEmbeddingState = {
      hfClient: null,
      localPipelinePromise: null,
      embeddingQueue: Promise.resolve(),
    };
  }
  return globalForEmbeddings.__agenthubEmbeddingState;
}

function getCacheDirectory(): string {
  if (process.platform === "win32") {
    return path.join(os.tmpdir(), "agenthub-hf-cache");
  }
  return "/tmp/agenthub-hf-cache";
}

const ALLOWED_DTYPES = new Set<DataType>([
  "auto",
  "fp32",
  "fp16",
  "q8",
  "int8",
  "uint8",
  "q4",
  "bnb4",
  "q4f16",
  "q2",
  "q2f16",
  "q1",
  "q1f16",
]);

function resolveEmbeddingDtype(): DataType {
  const configured = process.env.EMBEDDING_DTYPE?.trim() as DataType | undefined;
  if (configured && ALLOWED_DTYPES.has(configured)) {
    return configured;
  }
  return DEFAULT_EMBEDDING_DTYPE;
}

export function getEffectiveSessionOptions(): {
  dtype: DataType;
  cacheDir: string;
  sessionOptions: LocalSessionOptions;
} {
  return {
    dtype: resolveEmbeddingDtype(),
    cacheDir: getCacheDirectory(),
    sessionOptions: { ...LOCAL_SESSION_OPTIONS },
  };
}

function getEmbeddingProvider(): "local" | "hf" {
  const provider = (process.env.EMBEDDING_PROVIDER || "local")
    .trim()
    .toLowerCase();
  return provider === "hf" ? "hf" : "local";
}

function runSerialized<T>(task: () => Promise<T>): Promise<T> {
  const state = getEmbeddingState();
  const result = state.embeddingQueue.then(task, task);
  state.embeddingQueue = result.then(
    () => undefined,
    () => undefined
  );
  return result;
}

async function getHuggingFaceClient(): Promise<InferenceClient> {
  const state = getEmbeddingState();
  if (state.hfClient) {
    return state.hfClient;
  }

  const token = process.env.HUGGINGFACE_API_KEY;
  if (!token) {
    throw new Error("HUGGINGFACE_API_KEY is not configured.");
  }

  const { InferenceClient } = await import("@huggingface/inference");
  state.hfClient = new InferenceClient(token);
  return state.hfClient;
}

async function getLocalPipeline(): Promise<FeatureExtractionPipeline> {
  const state = getEmbeddingState();

  if (!state.localPipelinePromise) {
    const { cacheDir, dtype, sessionOptions } = getEffectiveSessionOptions();

    logger.debug("[Embeddings] Loading local embedding pipeline", {
      model: LOCAL_EMBEDDING_MODEL,
      dtype,
      cacheDir,
      sessionOptions,
    });

    state.localPipelinePromise = import("@huggingface/transformers")
      .then(({ env, pipeline }) => {
        env.cacheDir = cacheDir;
        return pipeline("feature-extraction", LOCAL_EMBEDDING_MODEL, {
          dtype,
          cache_dir: cacheDir,
          session_options: sessionOptions,
        });
      })
      .catch((error) => {
        state.localPipelinePromise = null;
        throw error;
      });
  }

  return state.localPipelinePromise;
}

function extractVectorFromTensor(output: unknown): number[] {
  if (output && typeof output === "object" && "data" in output) {
    const data = (output as { data?: ArrayLike<number> }).data;
    if (data && typeof data.length === "number") {
      return Array.from(data);
    }
  }

  if (
    output &&
    typeof output === "object" &&
    "tolist" in output &&
    typeof (output as { tolist: () => unknown }).tolist === "function"
  ) {
    const listed = (output as { tolist: () => unknown }).tolist();
    if (Array.isArray(listed) && Array.isArray(listed[0])) {
      return listed[0] as number[];
    }
    if (Array.isArray(listed)) {
      return listed as number[];
    }
  }

  if (Array.isArray(output) && Array.isArray(output[0])) {
    return output[0] as number[];
  }

  if (Array.isArray(output)) {
    return output as number[];
  }

  throw new Error("Unexpected embedding output format.");
}

async function generateLocalEmbedding(text: string): Promise<number[]> {
  const extractor = await getLocalPipeline();
  const output = await extractor(text, {
    pooling: "mean",
    normalize: true,
  });

  const embedding = extractVectorFromTensor(output);

  if (embedding.length !== EMBEDDING_DIM) {
    throw new Error(
      `Invalid embedding dimension. Expected ${EMBEDDING_DIM}, received ${embedding.length}.`
    );
  }

  return embedding;
}

async function generateHuggingFaceApiEmbedding(text: string): Promise<number[]> {
  const hf = await getHuggingFaceClient();

  logger.debug("[Embeddings] Generating embedding using Hugging Face API");

  const output = await hf.featureExtraction({
    model: EMBEDDING_MODEL,
    inputs: text,
  });

  const embedding = extractVectorFromTensor(output);

  if (embedding.length !== EMBEDDING_DIM) {
    throw new Error(
      `Invalid embedding dimension. Expected ${EMBEDDING_DIM}, received ${embedding.length}.`
    );
  }

  return embedding;
}

export async function preloadEmbeddingModel(): Promise<void> {
  if (getEmbeddingProvider() !== "local") {
    return;
  }

  await runSerialized(async () => {
    await getLocalPipeline();
  });
}

export function resetEmbeddingsStateForTests(): void {
  globalForEmbeddings.__agenthubEmbeddingState = {
    hfClient: null,
    localPipelinePromise: null,
    embeddingQueue: Promise.resolve(),
  };
}

export async function generateEmbedding(text: string): Promise<number[]> {
  if (!text || !text.trim()) {
    throw new Error("Cannot generate an embedding for empty text.");
  }

  const trimmed = text.trim();
  const provider = getEmbeddingProvider();

  return runSerialized(async () => {
    const embedding =
      provider === "hf"
        ? await generateHuggingFaceApiEmbedding(trimmed)
        : await generateLocalEmbedding(trimmed);

    logger.debug("[Embeddings] Generated dimensions", {
      provider,
      dimensions: embedding.length,
    });

    return embedding;
  });
}
