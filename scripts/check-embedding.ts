import {
  generateEmbedding,
  getEffectiveSessionOptions,
  preloadEmbeddingModel,
} from "../lib/embeddings";

function vectorNorm(vec: number[]): number {
  return Math.sqrt(vec.reduce((sum, val) => sum + val * val, 0));
}

function cosineSimilarity(a: number[], b: number[]): number {
  const dot = a.reduce((sum, val, i) => sum + val * b[i], 0);
  return dot / (vectorNorm(a) * vectorNorm(b));
}

function rssMb(): string {
  return (process.memoryUsage().rss / (1024 * 1024)).toFixed(2);
}

async function main() {
  process.env.EMBEDDING_PROVIDER = "local";

  const effectiveOptions = getEffectiveSessionOptions();
  console.log("Effective session options:", JSON.stringify(effectiveOptions));
  console.log("RSS before loading (MB):", rssMb());

  const loadStart = Date.now();
  await preloadEmbeddingModel();
  const loadMs = Date.now() - loadStart;
  console.log("Model load time (ms):", loadMs);
  console.log("RSS after loading (MB):", rssMb());

  const relatedA = "Our store accepts returns within 14 days of delivery.";
  const relatedB = "What is your refund and return policy for recent orders?";
  const unrelated = "Photosynthesis converts sunlight into chemical energy in plants.";

  const embeddingA = await generateEmbedding(relatedA);
  const embeddingB = await generateEmbedding(relatedB);
  const embeddingUnrelated = await generateEmbedding(unrelated);

  for (let i = 0; i < 20; i++) {
    await generateEmbedding(`Sequential embedding memory check sample #${i + 1}.`);
  }

  const normA = vectorNorm(embeddingA);
  const relatedSim = cosineSimilarity(embeddingA, embeddingB);
  const unrelatedSim = cosineSimilarity(embeddingA, embeddingUnrelated);

  console.log("Embedding length:", embeddingA.length);
  console.log("Vector norm:", normA.toFixed(6));
  console.log("Cosine similarity (related):", relatedSim.toFixed(6));
  console.log("Cosine similarity (unrelated):", unrelatedSim.toFixed(6));
  console.log("RSS after 20 sequential embeddings (MB):", rssMb());
}

main().catch((error) => {
  console.error("Embedding check failed:", error);
  process.exit(1);
});
