import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SlidersHorizontal } from "lucide-react";

import AgentChat from "@/components/agent-chat";
import { AgentAvatar } from "@/components/agent-avatar";
import { Button } from "@/components/ui/button";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";

type ChatPageProps = {
  params: Promise<{
    id: string;
  }>;
};

export const metadata: Metadata = {
  title: "Chat",
};

export default async function AgentChatPage({ params }: ChatPageProps) {
  const { id } = await params;

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: project, error } = await supabase
    .from("projects")
    .select("id, name, description")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !project) {
    redirect("/dashboard");
  }

  const { data: documents, error: documentsError } = await supabase
    .from("knowledge_documents")
    .select("file_name")
    .eq("project_id", project.id)
    .order("created_at", { ascending: false })
    .limit(5);

  if (documentsError) {
    logger.error("Error fetching documents for chat suggestions", documentsError, {
      projectId: project.id,
    });
  }

  const documentNames = (documents ?? []).map((doc) => doc.file_name);

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <AgentAvatar id={project.id} name={project.name} size="md" />
          <div className="min-w-0">
            <h1 className="truncate font-heading text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              {project.name}
            </h1>
            <p className="truncate text-xs text-muted-foreground sm:text-sm">
              {project.description || "Chat grounded in this agent's documents."}
            </p>
          </div>
        </div>

        <Button asChild variant="outline" className="min-h-11 gap-2 px-3.5 text-sm">
          <Link href={`/dashboard/agents/${project.id}`}>
            <SlidersHorizontal size={15} strokeWidth={1.75} />
            <span>Configure</span>
          </Link>
        </Button>
      </header>

      <AgentChat
        agentId={project.id}
        agentName={project.name}
        documentNames={documentNames}
      />
    </div>
  );
}
