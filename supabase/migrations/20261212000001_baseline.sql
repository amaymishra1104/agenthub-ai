-- Baseline migration reproducing the live Supabase schema as dumped on 2026-12-12.
-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

-- ============================================================================
-- Tables
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid NOT NULL,
  email text,
  full_name text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT profiles_pkey PRIMARY KEY (id),
  CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.projects (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  description text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT projects_pkey PRIMARY KEY (id),
  CONSTRAINT projects_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.prompts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL,
  content text NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT prompts_pkey PRIMARY KEY (id),
  CONSTRAINT prompts_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.conversations (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL,
  title text DEFAULT 'New Conversation'::text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT conversations_pkey PRIMARY KEY (id),
  CONSTRAINT conversations_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.messages (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL,
  role text NOT NULL,
  content text NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT messages_pkey PRIMARY KEY (id),
  CONSTRAINT messages_conversation_id_fkey FOREIGN KEY (conversation_id) REFERENCES public.conversations(id) ON DELETE CASCADE,
  CONSTRAINT messages_role_check CHECK ((role = ANY (ARRAY['user'::text, 'assistant'::text])))
);

CREATE TABLE IF NOT EXISTS public.knowledge_documents (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL,
  file_name text NOT NULL,
  file_type text,
  file_path text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT knowledge_documents_pkey PRIMARY KEY (id),
  CONSTRAINT knowledge_documents_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.knowledge_chunks (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  document_id uuid NOT NULL,
  project_id uuid NOT NULL,
  content text NOT NULL,
  chunk_index integer NOT NULL,
  embedding vector(384),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT knowledge_chunks_pkey PRIMARY KEY (id),
  CONSTRAINT knowledge_chunks_document_id_fkey FOREIGN KEY (document_id) REFERENCES public.knowledge_documents(id) ON DELETE CASCADE,
  CONSTRAINT knowledge_chunks_project_id_fkey FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE
);

-- ============================================================================
-- Indexes (non-PK indexes from live database)
-- ============================================================================

CREATE INDEX IF NOT EXISTS knowledge_documents_project_id_idx
  ON public.knowledge_documents USING btree (project_id);

CREATE INDEX IF NOT EXISTS knowledge_chunks_document_id_idx
  ON public.knowledge_chunks USING btree (document_id);

CREATE INDEX IF NOT EXISTS knowledge_chunks_project_id_idx
  ON public.knowledge_chunks USING btree (project_id);

CREATE INDEX IF NOT EXISTS knowledge_chunks_embedding_idx
  ON public.knowledge_chunks USING ivfflat (embedding vector_cosine_ops) WITH (lists = '100');

-- ============================================================================
-- Functions & Auth Profile Trigger
-- ============================================================================

-- Note: Live auth.users has trigger on_auth_user_created calling handle_new_user().
-- The function body was not in the schema dump; this implementation matches the
-- profiles columns (id, email, full_name) for fresh-database bootstrap.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data ->> 'full_name'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.match_knowledge_chunks(
  query_embedding vector,
  match_project_id uuid,
  match_count integer DEFAULT 5
)
RETURNS TABLE(
  id uuid,
  document_id uuid,
  project_id uuid,
  content text,
  chunk_index integer,
  similarity double precision
)
LANGUAGE sql
STABLE
AS $function$
  select
    kc.id,
    kc.document_id,
    kc.project_id,
    kc.content,
    kc.chunk_index,
    1 - (kc.embedding <=> query_embedding) as similarity
  from public.knowledge_chunks kc
  where kc.project_id = match_project_id
    and kc.embedding is not null
  order by kc.embedding <=> query_embedding
  limit match_count;
$function$;

-- ============================================================================
-- Live Row Level Security & Existing Policies
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prompts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_chunks ENABLE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Users can update their own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- projects
CREATE POLICY "Users can view their own projects"
  ON public.projects FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create their own projects"
  ON public.projects FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own projects"
  ON public.projects FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete their own projects"
  ON public.projects FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- prompts
CREATE POLICY "Users can view prompts for their projects"
  ON public.prompts FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = prompts.project_id
      AND projects.user_id = auth.uid()
  ));

CREATE POLICY "Users can create prompts for their projects"
  ON public.prompts FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = prompts.project_id
      AND projects.user_id = auth.uid()
  ));

CREATE POLICY "Users can update prompts for their projects"
  ON public.prompts FOR UPDATE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = prompts.project_id
      AND projects.user_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = prompts.project_id
      AND projects.user_id = auth.uid()
  ));

CREATE POLICY "Users can delete prompts for their projects"
  ON public.prompts FOR DELETE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = prompts.project_id
      AND projects.user_id = auth.uid()
  ));

-- conversations
CREATE POLICY "Users can view their project conversations"
  ON public.conversations FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = conversations.project_id
      AND projects.user_id = auth.uid()
  ));

CREATE POLICY "Users can create conversations for their projects"
  ON public.conversations FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = conversations.project_id
      AND projects.user_id = auth.uid()
  ));

CREATE POLICY "Users can update their project conversations"
  ON public.conversations FOR UPDATE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = conversations.project_id
      AND projects.user_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = conversations.project_id
      AND projects.user_id = auth.uid()
  ));

CREATE POLICY "Users can delete their project conversations"
  ON public.conversations FOR DELETE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = conversations.project_id
      AND projects.user_id = auth.uid()
  ));

-- messages
CREATE POLICY "Users can view messages from their conversations"
  ON public.messages FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1
    FROM public.conversations
    JOIN public.projects ON projects.id = conversations.project_id
    WHERE conversations.id = messages.conversation_id
      AND projects.user_id = auth.uid()
  ));

CREATE POLICY "Users can create messages in their conversations"
  ON public.messages FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1
    FROM public.conversations
    JOIN public.projects ON projects.id = conversations.project_id
    WHERE conversations.id = messages.conversation_id
      AND projects.user_id = auth.uid()
  ));

-- knowledge_documents
CREATE POLICY "Users can view their own knowledge documents"
  ON public.knowledge_documents FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = knowledge_documents.project_id
      AND projects.user_id = auth.uid()
  ));

CREATE POLICY "Users can insert their own knowledge documents"
  ON public.knowledge_documents FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = knowledge_documents.project_id
      AND projects.user_id = auth.uid()
  ));

CREATE POLICY "Users can delete their own knowledge documents"
  ON public.knowledge_documents FOR DELETE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = knowledge_documents.project_id
      AND projects.user_id = auth.uid()
  ));

-- knowledge_chunks
CREATE POLICY "Users can view their own knowledge chunks"
  ON public.knowledge_chunks FOR SELECT
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = knowledge_chunks.project_id
      AND projects.user_id = auth.uid()
  ));

CREATE POLICY "Users can insert their own knowledge chunks"
  ON public.knowledge_chunks FOR INSERT
  TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = knowledge_chunks.project_id
      AND projects.user_id = auth.uid()
  ));

CREATE POLICY "Users can update their own knowledge chunks"
  ON public.knowledge_chunks FOR UPDATE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = knowledge_chunks.project_id
      AND projects.user_id = auth.uid()
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = knowledge_chunks.project_id
      AND projects.user_id = auth.uid()
  ));

CREATE POLICY "Users can delete their own knowledge chunks"
  ON public.knowledge_chunks FOR DELETE
  TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.projects
    WHERE projects.id = knowledge_chunks.project_id
      AND projects.user_id = auth.uid()
  ));
