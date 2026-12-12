export const CHUNK_SIZE = 1200;
export const OVERLAP = 200;
export const EMBEDDING_DIM = 384;
export const MIN_SIMILARITY = 0.45;
export const FALLBACK_SIMILARITY = 0.6;
export const MAX_MATCHES = 5;

export const EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2";
export const LOCAL_EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";
export const DEFAULT_EMBEDDING_DTYPE = "q8";

export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b";

export function getGroqModel(): string {
  return process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;
}

export const GROQ_MODEL = getGroqModel();
export const GROQ_TEMPERATURE = 0.2;
export const GROQ_MAX_TOKENS = 2000;
export const GROQ_REASONING_EFFORT = "low" as const;
