-- Owner-only DELETE policy on messages and foreign-key indexes applied to the live database.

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
END
$$;

CREATE INDEX IF NOT EXISTS projects_user_id_idx
  ON public.projects USING btree (user_id);

CREATE INDEX IF NOT EXISTS prompts_project_id_idx
  ON public.prompts USING btree (project_id);

CREATE INDEX IF NOT EXISTS conversations_project_id_idx
  ON public.conversations USING btree (project_id);

CREATE INDEX IF NOT EXISTS messages_conversation_id_idx
  ON public.messages USING btree (conversation_id);
