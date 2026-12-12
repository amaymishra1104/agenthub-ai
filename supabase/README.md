# Supabase Migrations

This directory contains SQL migrations reconstructed from the live Supabase schema dump.

## Files

- `migrations/20261212000001_baseline.sql`: Reproduces the live schema (`vector` extension, all 7 `public` tables, foreign keys, `ivfflat` and `btree` indexes, `match_knowledge_chunks`, `on_auth_user_created` trigger, and the RLS policies already active in production). Note: the body of `public.handle_new_user()` was inferred from the `profiles` columns and `on_auth_user_created` trigger because function bodies outside `match_knowledge_chunks` were not in the dump.
- `migrations/20261212000002_proposed_rls.sql`: **Proposed (not yet applied)** RLS additions filling policy gaps found in the dump (`DELETE` on `messages`, `INSERT` on `profiles`, and `UPDATE` on `knowledge_documents`).

> **Warning:** Review `migrations/20261212000002_proposed_rls.sql` carefully before applying it to your live database, and back up your database first.

## Applying Migrations

### Existing live project (only apply `proposed_rls` after review)

Because `20261212000001_baseline.sql` represents the schema already running in production, do not re-run it blindly against the live database without checking for existing objects. To apply only the proposed RLS additions:

1. Open your Supabase Dashboard -> **SQL Editor** (or use `supabase db push` if your CLI migration history is synced).
2. Review `supabase/migrations/20261212000002_proposed_rls.sql`.
3. Run it in a staging project first, then in production.

### Fresh Supabase project

Using the Supabase CLI:

```bash
supabase link --project-ref <your-project-ref>
supabase db push
```

Or paste `20261212000001_baseline.sql` (and optionally `20261212000002_proposed_rls.sql` after review) into the Supabase SQL Editor. You must also create a private Supabase Storage bucket named `knowledge-base` with authenticated access policies scoped to `${auth.uid()}/...` paths.
