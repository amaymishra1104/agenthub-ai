# AgentHub Architecture

This document describes the implemented architecture of `agenthub-ai` based on the codebase and database migrations.

## 1. Overview & Tenancy Model

AgentHub is a multi-user Next.js 16 App Router application using Supabase (Auth, PostgreSQL, `pgvector`, Storage), local ONNX embeddings (`@huggingface/transformers`), and Groq.

- **Tenancy model:** Isolation is **per user** (`projects.user_id` referencing `profiles.id` -> `auth.users.id`). There are no organizations, teams, or RBAC roles.
- **Chat access model:** Only the authenticated owner of an agent can create conversations and send chat messages via `/dashboard/agents/[id]` or `/dashboard/agents/[id]/chat`. There is no public widget or anonymous chat API.

## 2. System Diagram

```mermaid
flowchart LR
    User([Authenticated Owner]) -->|HTTPS + Cookies| NextApp[Next.js App Router]
    NextApp -->|Session Refresh| Proxy[proxy.ts]
    NextApp -->|Auth & Queries| Supabase[(Supabase Auth + Postgres/pgvector)]
    NextApp -->|File Blobs| Storage[(Supabase Storage: knowledge-base)]
    NextApp -->|384-dim Embeddings| ONNX[Local ONNX: Xenova/all-MiniLM-L6-v2]
    NextApp -->|Streaming Completions| Groq[Groq API]
```

## 3. Code Structure

- `app/`: App Router pages (`/`, `/login`, `/signup`, `/dashboard`, `/dashboard/agents/[id]`, `/dashboard/agents/[id]/chat`), auth callback (`/auth/confirm`), and API routes (`app/api/**`).
- `components/`: Client UI components (`AgentChat`, `AgentConfiguration`, `CreateAgentDialog`, `DeleteAgentButton`, `KnowledgeBase`, `UserMenu`).
- `lib/rag/`: Pure, unit-tested RAG modules:
  - `config.ts`: `CHUNK_SIZE = 1200`, `OVERLAP = 200`, `EMBEDDING_DIM = 384`, `MIN_SIMILARITY = 0.45`, `FALLBACK_SIMILARITY = 0.6`, `MAX_MATCHES = 5`, `DEFAULT_GROQ_MODEL = "openai/gpt-oss-20b"` (configurable via `GROQ_MODEL`), `GROQ_MAX_TOKENS = 2000`, `GROQ_REASONING_EFFORT = "low"`, default `q8` dtype.
  - `chunk.ts`: `splitTextIntoChunks` with paragraph/sentence/space boundary awareness.
  - `expand.ts`: `expandQuery` rule-based synonym dictionary.
  - `smalltalk.ts`: `isSmallTalk` rule-based matcher skipping retrieval for greetings/small talk.
  - `retrieve.ts`: `embedWithRetry`, `getTopSimilarity`, `mergeKnowledgeMatches`, `filterRelevantMatches`, `formatKnowledgeContext`, `retrieveKnowledgeForProject`.
  - `prompt.ts`: `buildBaseSystemPrompt` and `buildRagSystemPrompt` with `<retrieved_context>` delimiter wrapping and anti-injection rules.
- `lib/embeddings.ts`: Singleton local `@huggingface/transformers` ONNX pipeline (`Xenova/all-MiniLM-L6-v2`, `pooling: "mean"`, `normalize: true`, quantized `q8` by default, cached under `/tmp`, serialized one text at a time) with optional `EMBEDDING_PROVIDER=hf` API mode.
- `instrumentation.ts`: Starts background `preloadEmbeddingModel()` on Node server startup without blocking or throwing.
- `lib/rate-limit.ts`: Per-process in-memory sliding-window rate limiter keyed by user ID.
- `lib/upload-validation.ts`: Extension, size (`10 MB`), `%PDF-` magic-byte, and UTF-8 non-binary content validators, plus text (`500,000` chars) and chunk (`500`) caps.
- `lib/validation.ts`: Zod schemas for UUIDs, chat payloads (`message` <= `4,000` chars), agent settings, document IDs, and search queries.
- `lib/logger.ts`: Structured logger suppressing `debug` and `warn` in production and redacting sensitive metadata keys.
- `proxy.ts`: Supabase SSR session cookie helper (`updateSession`).
- `supabase/migrations/`: Baseline schema (`20261212000001_baseline.sql`), storage bucket and folder-scoped policies (`20261212000002_storage_bucket_and_policies.sql`), and live `messages` DELETE policy + foreign-key indexes (`20261212000003_messages_delete_policy_and_indexes.sql`).

## 4. Chat Request Lifecycle (`POST /api/chat`)

```mermaid
sequenceDiagram
    participant Client as Dashboard UI
    participant API as POST /api/chat
    participant RL as In-Memory Rate Limiter
    participant DB as Supabase Postgres
    participant ONNX as Local ONNX Embeddings
    participant Groq as Groq API

    Client->>API: POST {agentId, conversationId, message}
    API->>DB: auth.getUser()
    API->>RL: checkRateLimit(chat:userId, 30/10m)
    API->>API: Zod validate UUIDs & message (<= 4000 chars)
    API->>DB: Verify project ownership & conversation
    API->>DB: Load prompt & message history; insert user message
    alt isSmallTalk(message)
        API->>API: Skip retrieval, use buildBaseSystemPrompt
    else Knowledge query
        API->>ONNX: Embed query (384-dim, 1 retry on failure)
        API->>DB: RPC match_knowledge_chunks (top 5)
        alt topSimilarity < 0.60 and expandQuery changes query
            API->>ONNX: Embed rule-expanded query
            API->>DB: RPC match_knowledge_chunks (top 5)
        end
        API->>API: Merge, filter >= 0.45, top 5, wrap in <retrieved_context>
    end
    API->>Groq: chat.completions.create (stream: true)
    Groq-->>API: Token deltas
    API-->>Client: NDJSON stream (user_message, chunk*, complete)
    API->>DB: Insert assistant message & update conversation timestamp
```

## 5. Database Schema & Migrations

The live database schema is captured across three migrations in `supabase/migrations/`:

- [`20261212000001_baseline.sql`](../supabase/migrations/20261212000001_baseline.sql):
  - **Tables:** `profiles`, `projects`, `prompts`, `conversations`, `messages`, `knowledge_documents`, `knowledge_chunks` (`embedding vector(384)`).
  - **Triggers & RPC:** `on_auth_user_created` calling `public.handle_new_user()`, and `public.match_knowledge_chunks(query_embedding vector, match_project_id uuid, match_count integer DEFAULT 5)` (`LANGUAGE sql STABLE`, invoker rights).
  - **Indexes:** Primary keys on all tables, `btree` indexes on `knowledge_documents(project_id)`, `knowledge_chunks(document_id)`, and `knowledge_chunks(project_id)`, plus `ivfflat (embedding vector_cosine_ops) WITH (lists = '100')`.
  - **RLS:** Enabled on all 7 tables with `authenticated` owner-only policies.
- [`20261212000002_storage_bucket_and_policies.sql`](../supabase/migrations/20261212000002_storage_bucket_and_policies.sql):
  - **Storage:** Private `knowledge-base` bucket (`public = false`) with folder-scoped `INSERT`, `SELECT`, and `DELETE` policies on `storage.objects` checking `bucket_id = 'knowledge-base'` and `(storage.foldername(name))[1] = (select auth.uid()::text)`.
- [`20261212000003_messages_delete_policy_and_indexes.sql`](../supabase/migrations/20261212000003_messages_delete_policy_and_indexes.sql) *(applied to live database)*:
  - **RLS:** Owner-only `DELETE` policy on `public.messages` scoped through `conversations` and `projects`.
  - **Indexes:** `btree` indexes on `projects(user_id)`, `prompts(project_id)`, `conversations(project_id)`, and `messages(conversation_id)`.

## 6. Security Controls & Trade-Offs

- **Defense-in-depth authorization:** Route handlers verify `auth.getUser()` and `projects.user_id = user.id` using the user's SSR cookie session client, so PostgreSQL RLS policies also apply.
- **Least-privilege RLS:** `profiles` `INSERT` and `knowledge_documents` `UPDATE` policies were intentionally omitted because application code does not perform those operations.
- **Client-side agent creation:** `CreateAgentDialog` inserts directly into `projects` and `prompts` from the browser using the Supabase anon client under RLS rather than through a server API route.
- **In-memory rate limiting:** Chosen for zero external dependencies; trade-off is per-instance state that resets on restart and is not shared across horizontal replicas.
- **Sequential embedding & no streaming on upload:** `/api/knowledge/embed` processes chunks sequentially (`maxDuration = 60`), whereas `POST /api/chat` streams NDJSON chunks to reduce time-to-first-token on Groq responses.

## 7. Limitations

- **IVFFlat index recall with `project_id` filtering:** `knowledge_chunks_embedding_idx` uses `ivfflat (embedding vector_cosine_ops) WITH (lists = '100')`, while `match_knowledge_chunks` filters `WHERE kc.project_id = match_project_id AND kc.embedding IS NOT NULL`. Under default `ivfflat.probes = 1`, PostgreSQL scans only the closest inverted list(s) globally before applying the `project_id` filter, which can return fewer than `match_count` rows or miss relevant chunks when a project's vectors reside in other lists. Increasing `ivfflat.probes` or migrating to HNSW / per-tenant partitioning would mitigate this if recall degrades at scale.
- **Owner-only chat:** Only the signed-in agent owner can chat via the dashboard; no public widget or unauthenticated chat endpoint exists.
- **Per-instance rate limiting:** In-memory sliding windows in `lib/rate-limit.ts` reset on restart and are not shared across multiple instances.
- **Rule-based query expansion & sequential embeddings:** Query expansion uses a fixed keyword dictionary (`lib/rag/expand.ts`), and `/api/knowledge/embed` embeds chunks sequentially inside a 60s route timeout.
- **Cold-start model load & instance memory:** After a cold start, the first request before `instrumentation.ts` preloading completes waits for `Xenova/all-MiniLM-L6-v2` to load into `/tmp`, and `onnxruntime-node` adds resident memory overhead on small instances.
