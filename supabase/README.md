# Supabase Migrations

This directory contains SQL migrations matching the live Supabase database schema, storage configuration, RLS policies, and indexes.

## Files

- `migrations/20261212000001_baseline.sql`: Baseline schema (`pgcrypto` and `vector` extensions, all 7 `public` tables, foreign keys, initial `btree` and `ivfflat` indexes, `public.handle_new_user()`, `on_auth_user_created` trigger, `match_knowledge_chunks`, and RLS policies on all 7 tables).
- `migrations/20261212000002_storage_bucket_and_policies.sql`: Creates the private `knowledge-base` storage bucket (`public = false`) and idempotent folder-scoped RLS policies on `storage.objects` (`INSERT`, `SELECT`, `DELETE` restricted to `(storage.foldername(name))[1] = (select auth.uid()::text)`).
- `migrations/20261212000003_messages_delete_policy_and_indexes.sql`: Adds the idempotent owner-only `DELETE` policy on `public.messages` (via `conversations` and `projects`) and `btree` indexes on `projects(user_id)`, `prompts(project_id)`, `conversations(project_id)`, and `messages(conversation_id)`. **Already applied to the live database.**

## Policy Decisions

- **`profiles` `INSERT` and `knowledge_documents` `UPDATE` policies intentionally skipped:** Reviewed under the principle of least privilege and omitted because application code never inserts into `public.profiles` directly (handled by the `SECURITY DEFINER` `handle_new_user()` trigger) and never updates `public.knowledge_documents` rows.

## Applying Migrations (Fresh Project)

Using the Supabase CLI:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

Or run the migration files in numerical order (`000001` -> `000002` -> `000003`) in the Supabase Dashboard **SQL Editor**.
