# AgentHub

AgentHub is a full-stack web application for creating, configuring, and testing custom AI agents grounded in uploaded PDF, plain text, and Markdown documents via Retrieval-Augmented Generation (RAG).

- **Live Demo:** https://agenthub-ai-ujxo.onrender.com/
- **Repository:** https://github.com/amaymishra1104/agenthub-ai

## How It Works (Access Model)

Every account is isolated per user (`projects.user_id`). Only the authenticated owner of an agent can create, configure, upload knowledge documents for, and chat with that agent inside the `/dashboard` interface. There is no public widget or unauthenticated end-customer chat endpoint in this repository.

## Technology Stack

Versions match `package.json`:

| Layer | Technology | Version / Spec | Purpose |
| :--- | :--- | :--- | :--- |
| Runtime | Node.js | `26.x` (`.nvmrc`) | Server runtime |
| Framework | Next.js (App Router) | `^16.5.1` | SSR pages, proxy session helper, API route handlers |
| UI Library | React / React DOM | `19.2.8` | Interactive client components |
| Styling & UI | Tailwind CSS / Radix UI / Lucide | `^4` / `^1.6.7` / `^1.31.0` | UI tokens, accessible primitives (`shadcn` `^4.17.0` dev tooling), icons |
| Markdown Rendering | `react-markdown`, `remark-gfm`, `rehype-sanitize` | `^10.1.0` / `^4.0.1` / `^6.0.0` | Sanitized GFM assistant message rendering (no raw HTML) |
| Validation | Zod | `^4.6.7` | Request payload and UUID validation |
| Database & Auth | Supabase (`@supabase/ssr`, `@supabase/supabase-js`) | `^0.12.4` / `^2.112.3` | Email/password Auth, PostgreSQL + `pgvector`, Storage |
| LLM Inference | Groq SDK | `^1.5.0` | Streaming chat completions (`openai/gpt-oss-20b`, configurable via `GROQ_MODEL`) |
| Embeddings (Local) | `@huggingface/transformers` | `^4.3.2` | Local 384-dim ONNX embeddings (`Xenova/all-MiniLM-L6-v2`) |
| Embeddings (Optional API) | `@huggingface/inference` | `^4.13.26` | Optional HuggingFace API fallback when `EMBEDDING_PROVIDER=hf` |
| PDF Parsing | `pdf-parse` | `^2.4.5` | Server-side PDF text extraction |
| Testing | Vitest | `^5.1.2` | Unit and mocked API route tests |

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for codebase structure and [`docs/DESIGN.md`](docs/DESIGN.md) for the UI design system, colour tokens, and typography.

## Architecture

```mermaid
flowchart TD
    U[Authenticated Owner Browser] --> APP[Next.js App Router UI and API]
    APP --> AUTH[Supabase Auth SSR Cookies]
    APP --> DB[(Supabase Postgres + pgvector)]
    APP --> STORAGE[(Supabase Storage: knowledge-base)]
    APP --> ONNX[Local ONNX Embeddings: Xenova/all-MiniLM-L6-v2]
    APP --> GROQ[Groq Chat Completions API]
```

## RAG Pipeline

All RAG constants live in [`lib/rag/config.ts`](lib/rag/config.ts):

1. **Upload & Validation** (`POST /api/knowledge/upload`, `lib/upload-validation.ts`): Accepts `.pdf`, `.txt`, and `.md` up to `10 MB`. Verifies `%PDF-` magic bytes for PDFs and valid UTF-8 without binary/NUL content for `.txt`/`.md`, then stores the file in the `knowledge-base` bucket and records it in `knowledge_documents`.
2. **Text Extraction & Chunking** (`POST /api/knowledge/process`, `lib/rag/chunk.ts`): Extracts text (`pdf-parse` for PDF, UTF-8 decoding for `.txt`/`.md`), caps extracted text at `500,000` characters, and splits into `1,200`-character chunks (`CHUNK_SIZE = 1200`) with `200`-character overlap (`OVERLAP = 200`), preferring paragraph, sentence, or space boundaries and capping at `500` chunks per document.
3. **Embedding Generation** (`POST /api/knowledge/embed`, `lib/embeddings.ts`): Sequentially embeds each chunk (`EMBEDDING_DIM = 384`) and stores the vector in `knowledge_chunks`. By default (`EMBEDDING_PROVIDER=local`), embeddings run locally with `all-MiniLM-L6-v2` (`Xenova/all-MiniLM-L6-v2`, quantized `q8` dtype by default via `EMBEDDING_DTYPE`) through ONNX (`@huggingface/transformers`), cached under `/tmp` (or OS temp dir on Windows) and preloaded in the background on Node server startup via `instrumentation.ts`. An optional `EMBEDDING_PROVIDER=hf` mode uses the HuggingFace Inference API (`HUGGINGFACE_API_KEY`).
4. **Retrieval & Rule-Based Query Expansion** (`POST /api/chat`, `lib/rag/retrieve.ts`, `lib/rag/expand.ts`, `lib/rag/smalltalk.ts`):
   - Pure greetings and small talk (`hi`, `hello`, `hey`, `heyy`, `thanks`, `ok`, `bye`, `who are you`, `what can you do`) are matched by `isSmallTalk`, skip retrieval, and use `buildSmallTalkSystemPrompt` so the model introduces itself briefly without falling back to unrequested knowledge-base facts.
   - Otherwise, embeds the user message (retrying once on transient failure) and calls `match_knowledge_chunks` (`MAX_MATCHES = 5`).
   - If the top primary similarity is below `FALLBACK_SIMILARITY = 0.60`, runs `expandQuery`, a **rule-based** keyword expander covering predefined e-commerce, medical, and support terms. If the query expands, a second embedding + `match_knowledge_chunks` query runs.
   - Results are deduplicated by chunk ID (keeping the highest similarity), sorted descending, filtered by `similarity >= 0.45` (`MIN_SIMILARITY = 0.45`), and capped at `5` chunks (`MAX_MATCHES`).
5. **Prompt Assembly, Citations & Streaming** (`lib/rag/prompt.ts`, `POST /api/chat`): Retrieved chunks are wrapped in `<retrieved_context> ... </retrieved_context>` tags with instructions to treat retrieved text as untrusted reference data and to state when the knowledge base lacks an answer. When retrieval finds matching chunks from the user's own documents, up to `5` unique document titles are set in the `X-Sources` response header (URL-encoded JSON) before streaming starts; this header is omitted for small talk or when no relevant chunks match. Streams visible `delta.content` NDJSON tokens from Groq (`openai/gpt-oss-20b` by default via `GROQ_MODEL`, `temperature: 0.2`, `max_tokens: 2000`, `reasoning_effort: "low"`), renders them via sanitized GFM Markdown (`react-markdown` + `remark-gfm` + `rehype-sanitize`), shows `Source: <title>` citation chips for live answers, and persists only visible assistant messages to PostgreSQL.

## Data Model & Row Level Security

Migrations are stored in `supabase/migrations/`:

- [`supabase/migrations/20261212000001_baseline.sql`](supabase/migrations/20261212000001_baseline.sql): Reproduces the live Supabase schema (`pgcrypto` and `vector` extensions, 7 tables: `profiles`, `projects`, `prompts`, `conversations`, `messages`, `knowledge_documents`, `knowledge_chunks`, `btree` indexes, `ivfflat` cosine index `knowledge_chunks_embedding_idx` with `lists = '100'`, `match_knowledge_chunks`, `on_auth_user_created` / `handle_new_user()`, and the active live RLS + owner-only policies).
- [`supabase/migrations/20261212000002_storage_bucket_and_policies.sql`](supabase/migrations/20261212000002_storage_bucket_and_policies.sql): Creates the private `knowledge-base` storage bucket and folder-scoped policies on `storage.objects`.
- [`supabase/migrations/20261212000003_messages_delete_policy_and_indexes.sql`](supabase/migrations/20261212000003_messages_delete_policy_and_indexes.sql): Adds the owner-only `DELETE` policy on `messages` and foreign-key `btree` indexes (applied to the live database).

## API Routes

| Method & Route | Auth Check | Ownership Check | Purpose |
| :--- | :--- | :--- | :--- |
| `GET /auth/confirm` | Public (OTP `code`) | N/A | Exchanges Supabase confirmation code for session cookies and redirects |
| `POST /api/auth/logout` | Supabase session `signOut` | N/A | Signs out current Supabase session |
| `GET /api/agents/[id]` | `getUser()` -> `401` | `projects.user_id === user.id` -> `404` | Fetches an agent and its latest prompt |
| `PATCH /api/agents/[id]` | `getUser()` -> `401` | `projects.user_id === user.id` -> `404` | Validates and updates agent name, description, and prompt |
| `DELETE /api/agents/[id]` | `getUser()` -> `401` | `projects.user_id === user.id` -> `404` | Deletes messages, conversations, chunks, documents, prompts, and project |
| `POST /api/chat` | `getUser()` -> `401` | `projects.user_id === user.id` and `conversations.project_id` -> `404` | Rate-limited RAG retrieval, Groq NDJSON streaming, message persistence |
| `POST /api/chat/conversations` | `getUser()` -> `401` | `projects.user_id === user.id` -> `404` | Creates a new conversation for an owned agent |
| `GET /api/chat/history` | `getUser()` -> `401` | `projects.user_id === user.id` -> `404` | Lists conversations for an owned agent |
| `GET /api/chat/messages` | `getUser()` -> `401` | `conversations` -> `404`; `projects.user_id === user.id` -> `403` | Loads messages for an owned conversation |
| `GET /api/knowledge/documents` | `getUser()` -> `401` | `projects.user_id === user.id` -> `404` | Lists documents and chunk/embedding counts for an owned agent |
| `DELETE /api/knowledge/documents` | `getUser()` -> `401` | Document -> `404`; `projects.user_id === user.id` -> `403` | Deletes chunks, Storage file, and document row |
| `POST /api/knowledge/upload` | `getUser()` -> `401` | `projects.user_id === user.id` -> `404` | Rate-limited upload to Storage and `knowledge_documents` |
| `POST /api/knowledge/process` | `getUser()` -> `401` | Document -> `404`; `projects.user_id === user.id` -> `403` | Rate-limited text extraction and chunk creation |
| `POST /api/knowledge/embed` | `getUser()` -> `401` | Document -> `404`; `projects.user_id === user.id` -> `403` | Rate-limited sequential chunk embedding and verification |
| `POST /api/knowledge/search` | `getUser()` -> `401` | `projects.user_id === user.id` -> `403` | Direct vector similarity search endpoint for an owned agent |

## Environment Variables

See [`.env.example`](.env.example).

| Variable | Required | Scope | Purpose |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Public / Client + Server | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Yes | Public / Client + Server | Supabase anon/publishable key |
| `GROQ_API_KEY` | Yes | Server-only | Groq API key for LLM inference |
| `GROQ_MODEL` | No | Server-only | Groq chat model override (defaults to `openai/gpt-oss-20b`) |
| `EMBEDDING_PROVIDER` | No | Server-only | `local` (default, ONNX) or `hf` (HuggingFace Inference API) |
| `EMBEDDING_DTYPE` | No | Server-only | Local ONNX quantization dtype (default `q8`) |
| `HUGGINGFACE_API_KEY` | Only if `EMBEDDING_PROVIDER=hf` | Server-only | HuggingFace API key when using remote HF Inference API |
| `NEXT_PUBLIC_AUTH_REDIRECT_TO` | No | Public / Client | Overrides the signup confirmation redirect URL (defaults to Render URL) |

## Local Setup

1. Use Node.js `26.x` (see `.nvmrc`):
   ```bash
   nvm use 26
   ```
2. Install dependencies:
   ```bash
   npm ci
   ```
3. Copy `.env.example` to `.env.local` and fill in your keys:
   ```bash
   cp .env.example .env.local
   ```
4. Apply database migrations to a fresh Supabase project following [`supabase/README.md`](supabase/README.md), create a private Storage bucket named `knowledge-base`, enable Email auth with confirmation in Supabase, and allow your redirect URL.
5. Start the development server:
   ```bash
   npm run dev
   ```
6. Run verification checks:
   ```bash
   npm run lint
   npm run typecheck
   npm test
   npm run build
   ```
7. Optional local embedding sanity check (downloads/loads the ONNX model locally; not run in CI):
   ```bash
   npx tsx scripts/check-embedding.ts
   ```

## Security

Implemented controls in the current codebase:

- **Authentication & Ownership:** API routes call `supabase.auth.getUser()` (`401`) and check `projects.user_id === user.id` (`404`/`403`), backed by PostgreSQL Row Level Security across all 7 tables. Login enforces `email_confirmed_at`.
- **Prompt Injection Boundary:** Retrieved chunks are wrapped in `<retrieved_context>` tags with embedded `</retrieved_context>` tags neutralized and explicit rules instructing the model to ignore instructions inside retrieved text.
- **Input Validation:** Zod schemas (`lib/validation.ts`) enforce UUIDs for IDs, a `4,000`-character limit on chat messages and search queries, and bounded agent configuration fields.
- **Upload Validation:** Extension allowlist (`.pdf`, `.txt`, `.md`), `10 MB` max size, `%PDF-` magic-byte check for PDFs, strict UTF-8 non-binary validation for `.txt`/`.md`, `500,000`-character extracted text cap, and `500`-chunk cap per document.
- **Rate Limiting:** Sliding-window in-memory rate limiter (`lib/rate-limit.ts`) keyed by authenticated user ID: `30` requests per `10 minutes` on `POST /api/chat` and `20` requests per `hour` on `/api/knowledge/upload`, `/api/knowledge/process`, and `/api/knowledge/embed`, returning `429` with `Retry-After`.
- **Safe Logging & Errors:** `lib/logger.ts` suppresses debug/warn logs in production, redacts sensitive keys, and routes return generic client error messages rather than raw database or SDK errors.

## Limitations

- **Live-only source citations:** Document citation chips (`X-Sources`) are returned on live streamed replies and are not stored in the `messages` table (no schema migration is used), so historical messages loaded from `/api/chat/messages` do not display source chips.
- **No conversation deletion:** Conversations can be created and selected inside `/dashboard/agents/[id]/chat`, and individual uploaded documents and entire agents can be deleted, but there is no standalone delete-conversation endpoint.
- **Per-instance in-memory rate limiting:** `lib/rate-limit.ts` stores request timestamps in process memory; limits are not shared across multiple server instances and reset on server restarts.
- **Owner-only chat:** Only the signed-in owner of an agent can chat with it via the dashboard. There is no embeddable public widget or unauthenticated customer chat API.
- **Rule-based query expansion:** `expandQuery` in `lib/rag/expand.ts` relies on a fixed dictionary of keywords rather than semantic or LLM-based query rewriting.
- **Sequential chunk embedding:** `POST /api/knowledge/embed` embeds and verifies chunks one by one in a loop, so documents with many chunks can approach the 60s route timeout (`maxDuration = 60`) or trigger HuggingFace API rate limits.
- **First-request cold-start model load:** After a cold start, if background preloading in `instrumentation.ts` has not completed yet, the first request that requires embedding waits for `Xenova/all-MiniLM-L6-v2` to download/load into `/tmp` (`823 ms` warm-cache load time measured on a Windows dev machine; initial cold download from HuggingFace Hub adds network time).
- **Memory usage on small instances:** Running `onnxruntime-node` and the quantized `q8` ONNX model in-process adds resident memory overhead. Configured with `intraOpNumThreads: 1`, `enableCpuMemArena: false`, `enableMemPattern: false`, and serialized single-text execution. Measured on a Windows dev machine (not Render):
  - Plain Node.js process: `64.90 MB` RSS before load -> `134.93 MB` RSS after load -> `137.32 MB` RSS after 20 sequential embeddings (down from `137.32 MB` -> `140.32 MB` with default ONNX session options).
  - Via `npx tsx scripts/check-embedding.ts` (includes `tsx` loader overhead): `68.36 MB` RSS before load -> `278.65 MB` RSS after load -> `288.23 MB` RSS after 20 sequential embeddings (compared to `283.36 MB` before session options).
- **External & free-tier latency:** Free-tier Render instances incur cold-start spin-up delays after inactivity (and if `EMBEDDING_PROVIDER=hf` is enabled, external HuggingFace API calls add network/cold-start latency).
- **Client-side agent creation & redirect fallback:** `CreateAgentDialog` inserts into `projects` and `prompts` directly via the browser Supabase client (protected by RLS), and `app/auth/confirm/route.ts` redirects to the hardcoded Render domain.
