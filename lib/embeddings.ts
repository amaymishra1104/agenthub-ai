import { InferenceClient } from "@huggingface/inference";
import { logger } from "@/lib/logger";
import { EMBEDDING_DIM, EMBEDDING_MODEL } from "@/lib/rag/config";

let client: InferenceClient | null = null;

function getHuggingFaceClient() {
  if (client) {
    return client;
  }

  const token = process.env.HUGGINGFACE_API_KEY;

  if (!token) {
    throw new Error(
      "HUGGINGFACE_API_KEY is not configured."
    );
  }

  client = new InferenceClient(token);

  return client;
}

export async function generateEmbedding(
  text: string
): Promise<number[]> {
  if (!text || !text.trim()) {
    throw new Error(
      "Cannot generate an embedding for empty text."
    );
  }

  const hf = getHuggingFaceClient();

  logger.debug("[Embeddings] Generating embedding using Hugging Face");

  const output = await hf.featureExtraction({
    model: EMBEDDING_MODEL,
    inputs: text.trim(),
  });

  /*
   * Hugging Face can return different nesting depending
   * on the provider/model response.
   *
   * We normalize it into number[].
   */

  let embedding: number[];

  if (
    Array.isArray(output) &&
    Array.isArray(output[0])
  ) {
    embedding = output[0] as number[];
  } else {
    embedding = output as number[];
  }

  logger.debug("[Embeddings] Generated dimensions", { dimensions: embedding.length });

  if (embedding.length !== EMBEDDING_DIM) {
    throw new Error(
      `Invalid embedding dimension. Expected ${EMBEDDING_DIM}, received ${embedding.length}.`
    );
  }

  return embedding;
}