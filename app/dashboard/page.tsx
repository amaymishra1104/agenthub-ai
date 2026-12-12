import Link from "next/link";
import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";
import CreateAgentDialog from "@/components/create-agent-dialog";
import DeleteAgentButton from "@/components/delete-agent-button";
import UserMenu from "@/components/user-menu";

export default async function DashboardPage() {
  const supabase = await createClient();

  // ========================================
  // AUTHENTICATION
  // ========================================

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // ========================================
  // FETCH CURRENT USER'S AGENTS
  // ========================================

  const {
    data: projects,
    error,
  } = await supabase
    .from("projects")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", {
      ascending: false,
    });

  if (error) {
    logger.error("Error fetching projects", error);
  }

  const agents = projects ?? [];
  const agentCount = agents.length;

  // ========================================
  // USER INFORMATION
  // ========================================

  const userEmail =
    user.email || "User";

  // ========================================
  // PAGE
  // ========================================

  return (
    <main className="min-h-screen bg-background">
      <div className="mx-auto max-w-7xl px-6 py-10 lg:px-8">

        {/* ========================================
            HEADER
        ======================================== */}

        <header className="mb-10">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">

            {/* ==================================
                TITLE
            ================================== */}

            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />

                AgentHub
              </div>

              <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                My Agents
              </h1>

              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground sm:text-base">
                Create, configure, and test AI agents with their own
                instructions and knowledge bases.
              </p>
            </div>

            {/* ==================================
                HEADER ACTIONS
            ================================== */}

            <div className="flex shrink-0 items-center gap-3">

              {/* Create Agent */}

              <CreateAgentDialog />

              {/* Profile / Logout */}

              <UserMenu
                email={userEmail}
              />

            </div>

          </div>
        </header>

        {/* ========================================
            SUMMARY CARDS
        ======================================== */}

        <section className="mb-10 grid gap-4 sm:grid-cols-2">

          {/* ==================================
              TOTAL AGENTS
          ================================== */}

          <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Total Agents
                </p>

                <p className="mt-2 text-3xl font-bold tracking-tight text-foreground">
                  {agentCount}
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                  {agentCount === 1
                    ? "AI agent in your workspace"
                    : "AI agents in your workspace"}
                </p>
              </div>

              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-xl text-primary-foreground">
                ✦
              </div>

            </div>
          </div>

          {/* ==================================
              WORKSPACE
          ================================== */}

          <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
            <div className="flex items-center justify-between">

              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Workspace
                </p>

                <p className="mt-2 text-lg font-semibold text-foreground">
                  AI Agent Workspace
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                  Configure, ground, and test your agents
                </p>
              </div>

              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted text-lg text-foreground">
                ◎
              </div>

            </div>
          </div>

        </section>

        {/* ========================================
            AGENTS SECTION
        ======================================== */}

        <section>

          {/* ======================================
              SECTION HEADER
          ====================================== */}

          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">

            <div>
              <h2 className="text-xl font-semibold tracking-tight text-foreground">
                Your Agents
              </h2>

              <p className="mt-1 text-sm text-muted-foreground">
                Open an agent to configure its instructions, knowledge
                base, and chat.
              </p>
            </div>

            {agentCount > 0 && (
              <div className="inline-flex w-fit rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">
                {agentCount}{" "}
                {agentCount === 1
                  ? "agent"
                  : "agents"}
              </div>
            )}

          </div>

          {/* ========================================
              EMPTY STATE
          ======================================== */}

          {agentCount === 0 ? (

            <div className="rounded-xl border border-dashed border-border bg-card px-6 py-16 text-center shadow-sm">

              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-xl bg-primary text-2xl text-primary-foreground">
                ✦
              </div>

              <h2 className="mt-5 text-xl font-semibold text-foreground">
                Create your first agent
              </h2>

              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                Build an AI agent with a specific purpose, custom
                instructions, and its own knowledge base.
              </p>

              <div className="mt-7">
                <CreateAgentDialog />
              </div>

            </div>

          ) : (

            /* ========================================
               AGENT GRID
            ======================================== */

            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">

              {agents.map((project) => (

                <article
                  key={project.id}
                  className="group flex min-h-[280px] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-ring/50 hover:shadow-lg"
                >

                  {/* ==================================
                      CARD CONTENT
                  ================================== */}

                  <div className="p-6">

                    <div className="flex items-start justify-between gap-4">

                      {/* Agent identity */}

                      <div className="flex min-w-0 items-center gap-3">

                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-lg text-primary-foreground">
                          ✦
                        </div>

                        <div className="min-w-0">

                          <h3 className="truncate text-base font-semibold text-foreground">
                            {project.name}
                          </h3>

                          <div className="mt-1 flex items-center gap-1.5">

                            <span className="h-1.5 w-1.5 rounded-full bg-primary" />

                            <span className="text-xs font-medium text-muted-foreground">
                              Active
                            </span>

                          </div>

                        </div>

                      </div>

                      {/* Agent badge */}

                      <span className="shrink-0 rounded-full border border-border bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                        AI Agent
                      </span>

                    </div>

                    {/* ==================================
                        DESCRIPTION
                    ================================== */}

                    <p className="mt-6 line-clamp-3 min-h-[72px] text-sm leading-6 text-muted-foreground">
                      {project.description ||
                        "No description provided for this agent."}
                    </p>

                    {/* ==================================
                        AGENT FEATURES
                    ================================== */}

                    <div className="mt-6 flex flex-wrap gap-2">

                      <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                        Custom Instructions
                      </span>

                      <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                        Knowledge Base
                      </span>

                      <span className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                        RAG
                      </span>

                    </div>

                  </div>

                  {/* ==================================
                      CARD ACTIONS
                  ================================== */}

                  <div className="mt-auto border-t border-border bg-muted/40 p-4">

                    <div className="flex gap-2">

                      {/* Open Agent */}

                      <Link
                        href={`/dashboard/agents/${project.id}`}
                        className="flex flex-1 items-center justify-between rounded-md bg-primary px-4 py-3 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
                      >
                        <span>
                          Open Agent
                        </span>

                        <span className="transition-transform duration-200 group-hover:translate-x-0.5">
                          →
                        </span>
                      </Link>

                      {/* Delete Agent */}

                      <DeleteAgentButton
                        agentId={project.id}
                        agentName={project.name}
                      />

                    </div>

                  </div>

                </article>

              ))}

            </div>

          )}

        </section>

        {/* ========================================
            FOOTER
        ======================================== */}

        {agentCount > 0 && (
          <footer className="mt-12 border-t border-border pt-6">
            <p className="text-center text-xs leading-5 text-muted-foreground">
              Each agent has its own instructions, conversations, and
              knowledge base.
            </p>
          </footer>
        )}

      </div>
    </main>
  );
}