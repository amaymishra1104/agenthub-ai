import { generateEmbedding } from "../lib/embeddings";

function vectorNorm(vec: number[]): number {
  return Math.sqrt(vec.reduce((sum, val) => sum + val * val, 0));
}

function cosineSimilarity(a: number[], b: number[]): number {
  const dot = a.reduce((sum, val, i) => sum + val * b[i], 0);
  return dot / (vectorNorm(a) * vectorNorm(b));
}

async function main() {
  process.env.EMBEDDING_PROVIDER = "local";

  const sentenceA = "Our store accepts returns within 14 days of delivery.";
  const sentenceB = "What is your refund and return policy for recent orders?";

  const embeddingA = await generateEmbedding(sentenceA);
  const embeddingB = await generateEmbedding(sentenceB);

  const normA = vectorNorm(embeddingA);
  const similarity = cosineSimilarity(embeddingA, embeddingB);
  const rssMb = process.memoryUsage().rss / (1024 * 1024);

  console.log("Embedding length:", embeddingA.length);
  console.log("Vector norm:", normA.toFixed(6));
  console.log("Cosine similarity:", similarity.toFixed(6));
  console.log("Process RSS (MB):", rssMb.toFixed(2));
}

main().catch((error) => {
  console.error("Embedding check failed:", error);
  process.exit(1);
});
