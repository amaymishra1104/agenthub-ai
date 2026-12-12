# AgentHub Architecture

This document describes the implemented architecture of `agenthub-ai` based on the codebase and database migrations.

## 1. Overview & Tenancy Model

AgentHub is a multi-user Next.js 16 App Router application using Supabase (Auth, PostgreSQL, `pgvector`, Storage), HuggingFace Inference, and Groq.

- **Tenancy model:** Isolation is **per user** (`projects.user_id` referencing `profiles.id` -> `auth.users.id`). There are no organizations, teams, or RBAC roles.
- **Chat access model:** Only the authenticated owner of an agent can create conversations and send chat messages via `/dashboard/agents/[id]` or `/dashboard/agents/[id]/chat`. There is no public widget or anonymous chat API.

## 2. System Diagram

```mermaid
flowchart LR
    User([Authenticated Owner]) -->|HTTPS + Cookies| NextApp[Next.js App Router]
    NextApp -->|Session Refresh| Proxy[proxy.ts]
    NextApp -->|Auth & Queries| Supabase[(Supabase Auth + Postgres/pgvector)]
    NextApp -->|File Blobs| Storage[(Supabase Storage: knowledge-base)]
    NextApp -->|384-dim Embeddings| HF[HuggingFace Inference API]
    NextApp -->|Streaming Completions| Groq[Groq API]
```

## 3. Code Structure

- `app/`: App Router pages (`/`, `/login`, `/signup`, `/dashboard`, `/dashboard/agents/[id]`, `/dashboard/agents/[id]/chat`), auth callback (`/auth/confirm`), and API routes (`app/api/**`).
- `components/`: Client UI components (`AgentChat`, `AgentConfiguration`, `CreateAgentDialog`, `DeleteAgentButton`, `KnowledgeBase`, `UserMenu`).
- `lib/rag/`: Pure, unit-tested RAG modules:
  - `config.ts`: `CHUNK_SIZE = 1200`, `OVERLAP = 200`, `EMBEDDING_DIM = 384`, `MIN_SIMILARITY = 0.45`, `FALLBACK_SIMILARITY = 0.6`, `MAX_MATCHES = 5`, model names.
  - `chunk.ts`: `splitTextIntoChunks` with paragraph/sentence/space boundary awareness.
  - `expand.ts`: `expandQuery` rule-based synonym dictionary.
  - `retrieve.ts`: `getTopSimilarity`, `mergeKnowledgeMatches`, `filterRelevantMatches`, `formatKnowledgeContext`, `retrieveKnowledgeForProject`.
  - `prompt.ts`: `buildBaseSystemPrompt` and `buildRagSystemPrompt` with `<retrieved_context>` delimiter wrapping and anti-injection rules.
- `lib/embeddings.ts`: HuggingFace `InferenceClient` wrapper enforcing 384 dimensions.
- `lib/rate-limit.ts`: Per-process in-memory sliding-window rate limiter keyed by user ID.
- `lib/upload-validation.ts`: Extension, size (`10 MB`), `%PDF-` magic-byte, and UTF-8 non-binary content validators, plus text (`500,000` chars) and chunk (`500`) caps.
- `lib/validation.ts`: Zod schemas for UUIDs, chat payloads (`message` <= `4,000` chars), agent settings, document IDs, and search queries.
- `lib/logger.ts`: Structured logger suppressing `debug` and `warn` in production and redacting sensitive metadata keys.
- `proxy.ts`: Supabase SSR session cookie helper (`updateSession`).
- `supabase/migrations/`: Baseline schema (`20261212000001_baseline.sql`) and proposed RLS additions (`20261212000002_proposed_rls.sql`).

## 4. Chat Request Lifecycle (`POST /api/chat`)

```mermaid
sequenceDiagram
    participant Client as Dashboard UI
    participant API as POST /api/chat
    participant RL as In-Memory Rate Limiter
    participant DB as Supabase Postgres
    participant HF as HuggingFace API
    participant Groq as Groq API

    Client->>API: POST {agentId, conversationId, message}
    API->>DB: auth.getUser()
    API->>RL: checkRateLimit(chat:userId, 30/10m)
    API->>API: Zod validate UUIDs & message (<= 4000 chars)
    API->>DB: Verify project ownership & conversation
    API->>DB: Load prompt & message history; insert user message
    API->>HF: Embed query (384-dim)
    API->>DB: RPC match_knowledge_chunks (top 5)
    alt topSimilarity < 0.60 and expandQuery changes query
        API->>HF: Embed rule-expanded query
        API->>DB: RPC match_knowledge_chunks (top 5)
    end
    API->>API: Merge, filter >= 0.45, top 5, wrap in <retrieved_context>
    API->>Groq: chat.completions.create (stream: true)
    Groq-->>API: Token deltas
    API-->>Client: NDJSON stream (user_message, chunk*, complete)
    API->>DB: Insert assistant message & update conversation timestamp
```

## 5. Database Schema & Migrations

The live schema defined in [`supabase/migrations/20261212000001_baseline.sql`](../supabase/migrations/20261212000001_baseline.sql) contains:

- **Tables:** `profiles`, `projects`, `prompts`, `conversations`, `messages`, `knowledge_documents`, `knowledge_chunks` (`embedding vector(384)`).
- **Indexes:** Primary keys on all tables, `btree` indexes on foreign keys (`knowledge_documents.project_id`, `knowledge_chunks.document_id`, `knowledge_chunks.project_id`), and `ivfflat (embedding vector_cosine_ops) WITH (lists = '100')`.
- **RPC:** `public.match_knowledge_chunks(query_embedding vector, match_project_id uuid, match_count integer DEFAULT 5)` (`LANGUAGE sql STABLE`, invoker rights).
- **RLS:** Enabled on all 7 tables with `authenticated` owner-only policies.
- **Proposed additions (not yet applied):** [`supabase/migrations/20261212000002_proposed_rls.sql`](../supabase/migrations/20261212000002_proposed_rls.sql) adds `DELETE` on `messages`, `INSERT` on `profiles`, and `UPDATE` on `knowledge_documents`.

## 6. Security Controls & Trade-Offs

- **Defense-in-depth authorization:** Route handlers verify `auth.getUser()` and `projects.user_id = user.id` using the user's SSR cookie session client, so PostgreSQL RLS policies also apply.
- **Client-side agent creation:** `CreateAgentDialog` inserts directly into `projects` and `prompts` from the browser using the Supabase anon client under RLS rather than through a server API route.
- **In-memory rate limiting:** Chosen for zero external dependencies; trade-off is per-instance state that resets on restart and is not shared across horizontal replicas.
- **Sequential embedding & no streaming on upload:** `/api/knowledge/embed` processes chunks sequentially (`maxDuration = 60`), whereas `POST /api/chat` streams NDJSON chunks to reduce time-to-first-token on Groq responses.
