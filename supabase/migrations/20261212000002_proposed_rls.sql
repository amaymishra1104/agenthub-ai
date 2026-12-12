-- Proposed RLS additions NOT yet applied to the live database.
-- Review carefully before applying.
--
-- Live status from schema_dump:
--   All 7 public tables already have RLS enabled and owner-only policies for
--   most operations. However, three tables lack policies for specific actions:
--     1. public.messages lacks a DELETE policy (DELETE /api/agents/[id] calls
--        supabase.from("messages").delete().in("conversation_id", ...)).
--     2. public.profiles lacks an INSERT policy (if ever inserted outside the
--        SECURITY DEFINER auth trigger).
--     3. public.knowledge_documents lacks an UPDATE policy.

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prompts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_chunks ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'messages'
      AND policyname = 'Users can delete messages from their conversations'
  ) THEN
    CREATE POLICY "Users can delete messages from their conversations"
      ON public.messages FOR DELETE
      TO authenticated
      USING (EXISTS (
        SELECT 1
        FROM public.conversations
        JOIN public.projects ON projects.id = conversations.project_id
        WHERE conversations.id = messages.conversation_id
          AND projects.user_id = auth.uid()
      ));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'profiles'
      AND policyname = 'Users can insert their own profile'
  ) THEN
    CREATE POLICY "Users can insert their own profile"
      ON public.profiles FOR INSERT
      TO authenticated
      WITH CHECK (auth.uid() = id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'knowledge_documents'
      AND policyname = 'Users can update their own knowledge documents'
  ) THEN
    CREATE POLICY "Users can update their own knowledge documents"
      ON public.knowledge_documents FOR UPDATE
      TO authenticated
      USING (EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = knowledge_documents.project_id
          AND projects.user_id = auth.uid()
      ))
      WITH CHECK (EXISTS (
        SELECT 1 FROM public.projects
        WHERE projects.id = knowledge_documents.project_id
          AND projects.user_id = auth.uid()
      ));
  END IF;
END
$$;
