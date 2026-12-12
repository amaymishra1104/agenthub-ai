"use client";

import { useState } from "react";
import Link from "next/link";
import {
  FileText,
  MessageSquare,
  MoreHorizontal,
  Search,
  Settings,
  Trash2,
} from "lucide-react";
import { formatRelativeTime } from "@/lib/format";
import { AgentAvatar } from "@/components/agent-avatar";
import { DeleteAgentDialog } from "@/components/delete-agent-button";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";

export type DashboardAgentItem = {
  id: string;
  name: string;
  description: string | null;
  documentCount: number;
  updatedAt: string | null;
};

type DashboardAgentsViewProps = {
  agents: DashboardAgentItem[];
};

export function DashboardAgentsView({ agents }: DashboardAgentsViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<DashboardAgentItem | null>(
    null
  );

  const showSearch = agents.length > 6;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredAgents =
    showSearch && normalizedQuery
      ? agents.filter((agent) => {
          const matchesName = agent.name
            .toLowerCase()
            .includes(normalizedQuery);
          const matchesDescription = (agent.description ?? "")
            .toLowerCase()
            .includes(normalizedQuery);
          return matchesName || matchesDescription;
        })
      : agents;

  return (
    <div className="space-y-4">
      {showSearch && (
        <div className="relative max-w-sm">
          <Search
            size={16}
            strokeWidth={1.75}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search agents..."
            aria-label="Search agents"
            className="h-11 bg-card pl-9 text-sm"
          />
        </div>
      )}

      {filteredAgents.length === 0 ? (
        <div className="rounded-xl border border-border bg-card p-8 text-center">
          <p className="text-sm font-medium text-foreground">
            No matching agents
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Try another search term or clear the filter.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filteredAgents.map((agent) => (
            <article
              key={agent.id}
              className="flex flex-col rounded-xl border border-border bg-card p-5 transition hover:border-ring/50"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <AgentAvatar id={agent.id} name={agent.name} size="md" />
                  <div className="min-w-0">
                    <h3 className="truncate font-heading text-base font-semibold text-foreground">
                      {agent.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Updated {formatRelativeTime(agent.updatedAt)}
                    </p>
                  </div>
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`More actions for ${agent.name}`}
                      className="min-h-11 min-w-11 shrink-0 text-muted-foreground hover:text-foreground"
                    >
                      <MoreHorizontal size={16} strokeWidth={1.75} />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-44">
                    <DropdownMenuItem asChild className="min-h-10 cursor-pointer">
                      <Link href={`/dashboard/agents/${agent.id}`}>
                        <Settings size={15} strokeWidth={1.75} />
                        <span>Configure</span>
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() => setDeleteTarget(agent)}
                      className="min-h-10 cursor-pointer"
                    >
                      <Trash2 size={15} strokeWidth={1.75} />
                      <span>Delete</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              <p className="mt-4 line-clamp-2 min-h-[2.75rem] text-sm leading-relaxed text-muted-foreground">
                {agent.description || "No description provided."}
              </p>

              <div className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
                <FileText size={14} strokeWidth={1.75} />
                <span className="font-mono">{agent.documentCount}</span>
                <span>
                  {agent.documentCount === 1 ? "document" : "documents"}
                </span>
              </div>

              <div className="mt-5 flex items-center gap-2 border-t border-border pt-4">
                <Button asChild className="min-h-11 flex-1 gap-2 text-sm">
                  <Link href={`/dashboard/agents/${agent.id}/chat`}>
                    <MessageSquare size={15} strokeWidth={1.75} />
                    <span>Open chat</span>
                  </Link>
                </Button>
                <Button
                  asChild
                  variant="outline"
                  className="min-h-11 px-3 text-sm"
                >
                  <Link href={`/dashboard/agents/${agent.id}`}>
                    Configure
                  </Link>
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}

      {deleteTarget && (
        <DeleteAgentDialog
          agentId={deleteTarget.id}
          agentName={deleteTarget.name}
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => {
            if (!open) {
              setDeleteTarget(null);
            }
          }}
        />
      )}
    </div>
  );
}
