import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BookOpen, MessageSquare, SlidersHorizontal } from "lucide-react";

import KnowledgeBase from "@/components/knowledge-base";
import AgentConfiguration from "@/components/agent-configuration";
import { AgentAvatar } from "@/components/agent-avatar";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/server";

type AgentPageProps = {
  params: Promise<{
    id: string;
  }>;
};

export const metadata: Metadata = {
  title: "Agent Workspace",
};

export default async function AgentPage({ params }: AgentPageProps) {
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
    .select("*")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (error || !project) {
    notFound();
  }

  const { data: prompt, error: promptError } = await supabase
    .from("prompts")
    .select("content")
    .eq("project_id", project.id)
    .order("updated_at", {
      ascending: false,
    })
    .limit(1)
    .maybeSingle();

  if (promptError) {
    logger.error("Error fetching agent prompt", promptError, {
      projectId: project.id,
    });
  }

  const defaultPrompt = `You are a helpful AI assistant.

Your job is to assist users with their questions and provide accurate, useful responses.

Use the provided knowledge base when answering questions about information specific to this agent or organization.

If the required information is not available in the knowledge base, clearly say that you do not have that information. Do not invent company-specific facts.

Be professional, clear, and helpful.`;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <header className="flex flex-col gap-5 border-b border-border pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <AgentAvatar id={project.id} name={project.name} size="lg" />

          <div className="min-w-0">
            <h1 className="truncate font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {project.name}
            </h1>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              {project.description ||
                "Upload knowledge documents and configure instructions for this agent."}
            </p>
          </div>
        </div>

        <Button asChild className="min-h-11 shrink-0 gap-2 px-4 text-sm">
          <Link href={`/dashboard/agents/${project.id}/chat`}>
            <MessageSquare size={16} strokeWidth={1.75} />
            <span>Open chat</span>
          </Link>
        </Button>
      </header>

      {/* Tabs: Knowledge & Instructions */}
      <Tabs defaultValue="knowledge" className="space-y-6">
        <TabsList className="h-auto w-full justify-start p-1 sm:w-fit">
          <TabsTrigger
            value="knowledge"
            className="min-h-11 gap-2 px-4 text-sm"
          >
            <BookOpen size={15} strokeWidth={1.75} />
            <span>Knowledge</span>
          </TabsTrigger>
          <TabsTrigger
            value="instructions"
            className="min-h-11 gap-2 px-4 text-sm"
          >
            <SlidersHorizontal size={15} strokeWidth={1.75} />
            <span>Instructions</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="knowledge" className="mt-0">
          <KnowledgeBase agentId={project.id} />
        </TabsContent>

        <TabsContent value="instructions" className="mt-0">
          <AgentConfiguration
            agentId={project.id}
            initialName={project.name}
            initialDescription={project.description || ""}
            initialPrompt={prompt?.content || defaultPrompt}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
