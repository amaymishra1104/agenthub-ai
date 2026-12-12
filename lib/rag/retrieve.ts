import { logger } from "@/lib/logger";
import {
  EMBEDDING_DIM,
  FALLBACK_SIMILARITY,
  MAX_MATCHES,
  MIN_SIMILARITY,
} from "./config";
import { expandQuery } from "./expand";

export type KnowledgeMatch = {
  id?: string;
  document_id?: string;
  project_id?: string;
  content?: string;
  chunk_index?: number;
  similarity?: number;
};

export type StoredKnowledgeMatch = KnowledgeMatch & {
  similarity: number;
};

export type RpcClient = {
  rpc: (
    fn: string,
    params: {
      query_embedding: number[];
      match_project_id: string;
      match_count: number;
    }
  ) => PromiseLike<{
    data: unknown;
    error: { message: string } | null;
  }>;
};

export type RetrievalResult = {
  knowledgeContext: string;
  hasRelevantKnowledge: boolean;
  topSimilarity: number;
  relevantMatches: StoredKnowledgeMatch[];
};

export function getTopSimilarity(matches: KnowledgeMatch[]): number {
  return matches.reduce((best, match) => {
    if (typeof match.similarity !== "number") {
      return best;
    }

    return Math.max(best, match.similarity);
  }, 0);
}

export function mergeKnowledgeMatches(
  matchGroups: KnowledgeMatch[][]
): StoredKnowledgeMatch[] {
  const merged = new Map<string, StoredKnowledgeMatch>();

  for (const group of matchGroups) {
    for (const match of group) {
      if (typeof match.content !== "string" || !match.content.trim()) {
        continue;
      }

      if (typeof match.similarity !== "number") {
        continue;
      }

      // Prefer database ID when available; fall back to normalized content.
      const key = match.id || match.content.trim().toLowerCase();
      const existing = merged.get(key);

      if (!existing || match.similarity > existing.similarity) {
        merged.set(key, {
          ...match,
          similarity: match.similarity,
        });
      }
    }
  }

  return Array.from(merged.values()).sort(
    (a, b) => b.similarity - a.similarity
  );
}

export function filterRelevantMatches(
  matches: StoredKnowledgeMatch[],
  minSimilarity = MIN_SIMILARITY,
  maxMatches = MAX_MATCHES
): StoredKnowledgeMatch[] {
  return matches
    .filter(
      (match) =>
        match.similarity >= minSimilarity &&
        typeof match.content === "string" &&
        match.content.trim().length > 0
    )
    .slice(0, maxMatches);
}

export function formatKnowledgeContext(
  relevantMatches: StoredKnowledgeMatch[]
): string {
  return relevantMatches
    .map((match, index) =>
      [`[Knowledge Source ${index + 1}]`, match.content?.trim()].join("\n")
    )
    .join("\n\n--------------------\n\n");
}

export const EMBEDDING_RETRY_DELAY_MS = 200;

export async function embedWithRetry(
  embed: (text: string) => Promise<number[]>,
  text: string,
  delayMs = EMBEDDING_RETRY_DELAY_MS
): Promise<number[]> {
  try {
    return await embed(text);
  } catch (firstError) {
    logger.warn("[RAG] Embedding failed, retrying once", {
      message: firstError instanceof Error ? firstError.message : "Unknown error",
    });

    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }

    return embed(text);
  }
}

export async function retrieveKnowledgeForProject(params: {
  supabase: RpcClient;
  projectId: string;
  query: string;
  embed: (text: string) => Promise<number[]>;
  retryDelayMs?: number;
}): Promise<RetrievalResult> {
  const { supabase, projectId, query, embed, retryDelayMs } = params;

  logger.debug("[RAG] Starting knowledge retrieval", {
    agentId: projectId,
    queryLength: query.length,
  });

  const primaryEmbedding = await embedWithRetry(embed, query, retryDelayMs);

  if (primaryEmbedding.length !== EMBEDDING_DIM) {
    throw new Error(
      `Expected ${EMBEDDING_DIM} dimensions but received ${primaryEmbedding.length}.`
    );
  }

  logger.debug("[RAG] Primary embedding generated");

  const { data: primaryMatches, error: primarySearchError } =
    await supabase.rpc("match_knowledge_chunks", {
      query_embedding: primaryEmbedding,
      match_project_id: projectId,
      match_count: MAX_MATCHES,
    });

  if (primarySearchError) {
    throw new Error(primarySearchError.message);
  }

  const firstMatches = Array.isArray(primaryMatches)
    ? (primaryMatches as KnowledgeMatch[])
    : [];

  logger.debug("[RAG] Primary matches", { count: firstMatches.length });

  const primaryBest = getTopSimilarity(firstMatches);
  let topSimilarity = primaryBest;

  logger.debug("[RAG] Primary top similarity", { similarity: primaryBest });

  let secondMatches: KnowledgeMatch[] = [];

  if (primaryBest < FALLBACK_SIMILARITY) {
    const expandedQuery = expandQuery(query);

    if (expandedQuery !== query) {
      logger.debug("[RAG] Primary result is weak; running expanded query");

      const expandedEmbedding = await embedWithRetry(
        embed,
        expandedQuery,
        retryDelayMs
      );

      if (expandedEmbedding.length !== EMBEDDING_DIM) {
        throw new Error(
          `Expected ${EMBEDDING_DIM} dimensions but received ${expandedEmbedding.length}.`
        );
      }

      const { data: expandedMatches, error: expandedSearchError } =
        await supabase.rpc("match_knowledge_chunks", {
          query_embedding: expandedEmbedding,
          match_project_id: projectId,
          match_count: MAX_MATCHES,
        });

      if (expandedSearchError) {
        logger.error("[RAG] Expanded search failed", expandedSearchError);
      } else {
        secondMatches = Array.isArray(expandedMatches)
          ? (expandedMatches as KnowledgeMatch[])
          : [];
      }

      logger.debug("[RAG] Expanded matches", { count: secondMatches.length });
    }
  }

  const mergedMatches = mergeKnowledgeMatches([firstMatches, secondMatches]);

  logger.debug("[RAG] Merged unique matches", {
    count: mergedMatches.length,
    topSimilarities: mergedMatches
      .slice(0, MAX_MATCHES)
      .map((m) => m.similarity),
  });

  const relevantMatches = filterRelevantMatches(mergedMatches);

  logger.debug("[RAG] Relevant matches", { count: relevantMatches.length });

  if (relevantMatches.length > 0) {
    topSimilarity = relevantMatches[0].similarity;
    const knowledgeContext = formatKnowledgeContext(relevantMatches);
    logger.debug("[RAG] Knowledge context created", { topSimilarity });

    return {
      knowledgeContext,
      hasRelevantKnowledge: true,
      topSimilarity,
      relevantMatches,
    };
  }

  logger.debug("[RAG] No sufficiently relevant knowledge found");

  return {
    knowledgeContext: "",
    hasRelevantKnowledge: false,
    topSimilarity,
    relevantMatches: [],
  };
}
