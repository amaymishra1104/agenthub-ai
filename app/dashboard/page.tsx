import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import { formatRelativeTime } from "@/lib/format";
import CreateAgentDialog from "@/components/create-agent-dialog";
import {
  DashboardAgentsView,
  type DashboardAgentItem,
} from "@/components/dashboard-agents-view";
import { OnboardingChecklist } from "@/components/onboarding-checklist";

export const metadata: Metadata = {
  title: "Agents",
};

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: projects, error: projectsError } = await supabase
    .from("projects")
    .select("id, name, description, created_at, updated_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  if (projectsError) {
    logger.error("Error fetching projects", projectsError);
  }

  const projectList = projects ?? [];
  const projectIds = projectList.map((project) => project.id);

  const documentCountsByProject = new Map<string, number>();
  let totalDocuments = 0;
  let conversationsExist = false;

  if (projectIds.length > 0) {
    const [docsResult, convResult] = await Promise.all([
      supabase
        .from("knowledge_documents")
        .select("project_id")
        .in("project_id", projectIds),
      supabase
        .from("conversations")
        .select("id", { count: "exact", head: true })
        .in("project_id", projectIds),
    ]);

    if (docsResult.error) {
      logger.error("Error fetching document counts", docsResult.error);
    } else if (docsResult.data) {
      totalDocuments = docsResult.data.length;
      for (const doc of docsResult.data) {
        documentCountsByProject.set(
          doc.project_id,
          (documentCountsByProject.get(doc.project_id) ?? 0) + 1
        );
      }
    }

    if (convResult.error) {
      logger.error("Error checking conversations count", convResult.error);
    } else {
      conversationsExist = (convResult.count ?? 0) > 0;
    }
  }

  const agents: DashboardAgentItem[] = projectList.map((project) => ({
    id: project.id,
    name: project.name,
    description: project.description,
    documentCount: documentCountsByProject.get(project.id) ?? 0,
    updatedAt: project.updated_at || project.created_at,
  }));

  const agentCount = agents.length;
  const mostRecentUpdate = agents
    .map((agent) => agent.updatedAt)
    .filter((value): value is string => Boolean(value))
    .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];

  const allOnboardingDone =
    agentCount > 0 && totalDocuments > 0 && conversationsExist;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Agents
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage agent instructions, knowledge documents, and conversations.
          </p>
        </div>

        <CreateAgentDialog />
      </div>

      {agentCount > 0 && (
        <section
          aria-label="Workspace summary"
          className="grid gap-3 sm:grid-cols-3"
        >
          <div className="rounded-xl border border-border bg-card px-4 py-3.5">
            <p className="text-xs font-medium text-muted-foreground">Agents</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-foreground">
              {agentCount}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card px-4 py-3.5">
            <p className="text-xs font-medium text-muted-foreground">
              Knowledge documents
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-foreground">
              {totalDocuments}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card px-4 py-3.5">
            <p className="text-xs font-medium text-muted-foreground">
              Last activity
            </p>
            <p className="mt-1.5 text-sm font-medium text-foreground">
              {mostRecentUpdate ? formatRelativeTime(mostRecentUpdate) : "—"}
            </p>
          </div>
        </section>
      )}

      {agentCount === 0 ? (
        <OnboardingChecklist
          agentsExist={false}
          documentsExist={false}
          conversationsExist={false}
        />
      ) : (
        <>
          {!allOnboardingDone && (
            <OnboardingChecklist
              compact
              agentsExist={agentCount > 0}
              documentsExist={totalDocuments > 0}
              conversationsExist={conversationsExist}
              firstAgentId={agents[0]?.id ?? null}
            />
          )}

          <DashboardAgentsView agents={agents} />
        </>
      )}
    </div>
  );
}
