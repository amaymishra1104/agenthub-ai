import { logger } from "@/lib/logger";

export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  void import("@/lib/embeddings")
    .then(({ preloadEmbeddingModel }) => preloadEmbeddingModel())
    .catch((error) => {
      logger.error("[Startup] Background embedding model preload failed", error);
    });
}
