"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, LayoutGrid, Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/brand-mark";
import { AgentAvatar } from "@/components/agent-avatar";
import { ThemeToggle } from "@/components/theme-toggle";
import UserMenu from "@/components/user-menu";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export type ShellAgent = {
  id: string;
  name: string;
};

type DashboardShellProps = {
  userEmail: string;
  agents: ShellAgent[];
  children: React.ReactNode;
};

function SidebarContent({
  userEmail,
  agents,
  pathname,
  onNavigate,
}: {
  userEmail: string;
  agents: ShellAgent[];
  pathname: string;
  onNavigate?: () => void;
}) {
  const isAgentsIndex = pathname === "/dashboard";

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-14 items-center border-b border-sidebar-border px-4">
        <BrandMark href="/dashboard" />
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <nav aria-label="Workspace navigation" className="space-y-1">
          <Link
            href="/dashboard"
            onClick={onNavigate}
            className={cn(
              "flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm font-medium transition",
              isAgentsIndex
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-foreground"
            )}
          >
            <LayoutGrid size={16} strokeWidth={1.75} />
            <span>Agents</span>
          </Link>
        </nav>

        <div className="mt-6">
          <div className="flex items-center justify-between px-3 pb-2">
            <span className="text-xs font-medium text-muted-foreground">
              Workspace agents
            </span>
            <span className="font-mono text-xs text-muted-foreground">
              {agents.length}
            </span>
          </div>

          {agents.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">
              No agents created yet.
            </p>
          ) : (
            <ul className="space-y-1">
              {agents.slice(0, 8).map((agent) => {
                const agentHref = `/dashboard/agents/${agent.id}`;
                const active = pathname.startsWith(agentHref);

                return (
                  <li key={agent.id}>
                    <Link
                      href={agentHref}
                      onClick={onNavigate}
                      className={cn(
                        "flex min-h-11 items-center gap-2.5 rounded-md px-3 py-1.5 text-sm transition",
                        active
                          ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                          : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-foreground"
                      )}
                    >
                      <AgentAvatar id={agent.id} name={agent.name} size="xs" />
                      <span className="truncate">{agent.name}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="mt-auto space-y-2 border-t border-sidebar-border p-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs text-muted-foreground">Appearance</span>
          <ThemeToggle className="min-h-11 min-w-11" />
        </div>
        <UserMenu email={userEmail} />
      </div>
    </div>
  );
}

export function DashboardShell({
  userEmail,
  agents,
  children,
}: DashboardShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const segments = pathname.split("/").filter(Boolean);
  const agentId =
    segments[0] === "dashboard" && segments[1] === "agents" ? segments[2] : null;
  const activeAgent = agentId
    ? agents.find((agent) => agent.id === agentId)
    : undefined;
  const isChatRoute = segments[3] === "chat";

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-sidebar-border">
        <SidebarContent
          userEmail={userEmail}
          agents={agents}
          pathname={pathname}
        />
      </aside>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-border bg-card px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2">
            {/* Mobile Sheet menu */}
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Open navigation menu"
                  className="min-h-11 min-w-11 lg:hidden"
                >
                  <Menu size={18} strokeWidth={1.75} />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0">
                <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
                <SidebarContent
                  userEmail={userEmail}
                  agents={agents}
                  pathname={pathname}
                  onNavigate={() => setMobileOpen(false)}
                />
              </SheetContent>
            </Sheet>

            {/* Breadcrumbs */}
            <nav
              aria-label="Breadcrumb"
              className="flex min-w-0 items-center gap-1.5 text-sm"
            >
              <Link
                href="/dashboard"
                className={cn(
                  "inline-flex min-h-11 items-center rounded-md px-1.5 font-medium transition",
                  activeAgent
                    ? "text-muted-foreground hover:text-foreground"
                    : "text-foreground"
                )}
              >
                Agents
              </Link>

              {activeAgent && (
                <>
                  <ChevronRight
                    size={14}
                    strokeWidth={1.75}
                    className="shrink-0 text-muted-foreground"
                  />
                  {isChatRoute ? (
                    <Link
                      href={`/dashboard/agents/${activeAgent.id}`}
                      className="inline-flex min-h-11 max-w-[160px] items-center truncate rounded-md px-1.5 text-muted-foreground transition hover:text-foreground sm:max-w-[240px]"
                    >
                      {activeAgent.name}
                    </Link>
                  ) : (
                    <span className="max-w-[180px] truncate font-medium text-foreground sm:max-w-[260px]">
                      {activeAgent.name}
                    </span>
                  )}
                </>
              )}

              {activeAgent && isChatRoute && (
                <>
                  <ChevronRight
                    size={14}
                    strokeWidth={1.75}
                    className="shrink-0 text-muted-foreground"
                  />
                  <span className="font-medium text-foreground">Chat</span>
                </>
              )}
            </nav>
          </div>
        </header>

        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
