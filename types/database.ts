export interface Profile {
  id: string;
  email: string | null;
  full_name: string | null;
  created_at: string | null;
}

export interface Project {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface Prompt {
  id: string;
  project_id: string;
  content: string;
  created_at: string | null;
  updated_at: string | null;
}

export interface Conversation {
  id: string;
  project_id: string;
  title: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface Message {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string | null;
}

export interface KnowledgeDocument {
  id: string;
  project_id: string;
  file_name: string;
  file_type: string | null;
  file_path: string | null;
  created_at: string;
}

export interface KnowledgeChunk {
  id: string;
  document_id: string;
  project_id: string;
  content: string;
  chunk_index: number;
  embedding: number[] | null;
  created_at: string;
}

export interface KnowledgeMatch {
  id: string;
  document_id: string;
  project_id: string;
  content: string;
  chunk_index: number;
  similarity: number;
}
