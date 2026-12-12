-- Storage bucket and folder-scoped RLS policies matching the live Supabase project.

insert into storage.buckets (id, name, public)
values ('knowledge-base', 'knowledge-base', false)
on conflict (id) do nothing;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Users can upload knowledge base files'
  ) THEN
    CREATE POLICY "Users can upload knowledge base files"
      ON storage.objects FOR INSERT
      TO authenticated
      WITH CHECK (
        bucket_id = 'knowledge-base'
        AND (storage.foldername(name))[1] = (select auth.uid()::text)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Users can view their knowledge base files'
  ) THEN
    CREATE POLICY "Users can view their knowledge base files"
      ON storage.objects FOR SELECT
      TO authenticated
      USING (
        bucket_id = 'knowledge-base'
        AND (storage.foldername(name))[1] = (select auth.uid()::text)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
      AND policyname = 'Users can delete their knowledge base files'
  ) THEN
    CREATE POLICY "Users can delete their knowledge base files"
      ON storage.objects FOR DELETE
      TO authenticated
      USING (
        bucket_id = 'knowledge-base'
        AND (storage.foldername(name))[1] = (select auth.uid()::text)
      );
  END IF;
END
$$;
