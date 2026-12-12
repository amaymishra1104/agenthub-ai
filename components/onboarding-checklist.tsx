import Link from "next/link";
import { CheckCircle2, Circle, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import CreateAgentDialog from "@/components/create-agent-dialog";

type OnboardingChecklistProps = {
  agentsExist: boolean;
  documentsExist: boolean;
  conversationsExist: boolean;
  firstAgentId?: string | null;
  compact?: boolean;
};

export function OnboardingIllustration() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 124"
      width="200"
      height="124"
      fill="none"
      aria-hidden="true"
      className="mx-auto"
    >
      {/* Back document sheet */}
      <rect
        x="18"
        y="16"
        width="74"
        height="92"
        rx="10"
        fill="var(--card)"
        stroke="var(--border)"
        strokeWidth="1.5"
      />
      <rect x="30" y="30" width="32" height="6" rx="3" fill="var(--primary)" />
      <rect x="30" y="44" width="50" height="4" rx="2" fill="var(--muted)" />
      <rect x="30" y="54" width="42" height="4" rx="2" fill="var(--muted)" />
      <rect x="30" y="64" width="46" height="4" rx="2" fill="var(--muted)" />
      <rect x="30" y="80" width="36" height="14" rx="5" fill="var(--citation)" stroke="var(--citation-border)" strokeWidth="1" />

      {/* Connection line */}
      <path
        d="M92 62H112"
        stroke="var(--border)"
        strokeWidth="2"
        strokeDasharray="4 4"
      />

      {/* Front answer receipt card */}
      <rect
        x="112"
        y="24"
        width="72"
        height="76"
        rx="10"
        fill="var(--card)"
        stroke="var(--primary)"
        strokeWidth="1.5"
      />
      <circle cx="128" cy="40" r="6" fill="var(--primary)" />
      <rect x="139" y="37" width="31" height="6" rx="3" fill="var(--foreground)" opacity="0.18" />
      <rect x="124" y="54" width="48" height="4" rx="2" fill="var(--muted-foreground)" opacity="0.35" />
      <rect x="124" y="63" width="38" height="4" rx="2" fill="var(--muted-foreground)" opacity="0.35" />
      <rect
        x="124"
        y="76"
        width="44"
        height="12"
        rx="6"
        fill="var(--citation)"
        stroke="var(--citation-border)"
        strokeWidth="1"
      />
    </svg>
  );
}

export function OnboardingChecklist({
  agentsExist,
  documentsExist,
  conversationsExist,
  firstAgentId,
  compact = false,
}: OnboardingChecklistProps) {
  const steps = [
    {
      label: "Create an agent",
      detail: "Name your agent and set its system instructions.",
      done: agentsExist,
      href: null,
    },
    {
      label: "Upload a document",
      detail: "Add a PDF, TXT, or Markdown file to index chunks.",
      done: documentsExist,
      href: firstAgentId ? `/dashboard/agents/${firstAgentId}` : null,
    },
    {
      label: "Ask a question",
      detail: "Start a chat and inspect answers grounded in your files.",
      done: conversationsExist,
      href: firstAgentId ? `/dashboard/agents/${firstAgentId}/chat` : null,
    },
  ];

  const completedCount = steps.filter((step) => step.done).length;

  if (compact) {
    return (
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-heading text-base font-semibold text-foreground">
              Finish setting up your workspace
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {completedCount} of {steps.length} setup steps complete.
            </p>
          </div>
          {firstAgentId && !documentsExist && (
            <Link
              href={`/dashboard/agents/${firstAgentId}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border bg-card px-4 text-sm font-medium text-foreground transition hover:bg-muted"
            >
              <span>Upload document</span>
              <ArrowRight size={15} strokeWidth={1.75} />
            </Link>
          )}
        </div>

        <ol className="mt-4 grid gap-3 sm:grid-cols-3">
          {steps.map((step) => (
            <li
              key={step.label}
              className={cn(
                "flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm",
                step.done
                  ? "border-primary/25 bg-primary/5 text-foreground"
                  : "border-border bg-background text-muted-foreground"
              )}
            >
              {step.done ? (
                <CheckCircle2
                  size={18}
                  strokeWidth={1.75}
                  className="mt-0.5 shrink-0 text-primary"
                />
              ) : (
                <Circle
                  size={18}
                  strokeWidth={1.75}
                  className="mt-0.5 shrink-0 text-muted-foreground"
                />
              )}
              <div className="min-w-0">
                <p
                  className={cn(
                    "font-medium",
                    step.done ? "text-foreground" : "text-foreground"
                  )}
                >
                  {step.label}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {step.detail}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </section>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card px-6 py-10">
      <div className="mx-auto max-w-xl">
        <OnboardingIllustration />

        <div className="mt-5 text-center">
          <h2 className="font-heading text-xl font-semibold text-foreground">
            Create your first agent
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Each agent answers questions from the documents you upload. Complete
            these three steps to get started.
          </p>
        </div>

        <ol className="mt-6 space-y-3">
          {steps.map((step, index) => (
            <li
              key={step.label}
              className={cn(
                "flex items-start gap-3 rounded-lg border px-4 py-3.5",
                step.done
                  ? "border-primary/25 bg-primary/5"
                  : "border-border bg-background"
              )}
            >
              {step.done ? (
                <CheckCircle2
                  size={18}
                  strokeWidth={1.75}
                  className="mt-0.5 shrink-0 text-primary"
                />
              ) : (
                <Circle
                  size={18}
                  strokeWidth={1.75}
                  className="mt-0.5 shrink-0 text-muted-foreground"
                />
              )}

              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">
                  <span className="font-mono text-xs text-muted-foreground">
                    0{index + 1}
                  </span>{" "}
                  {step.label}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {step.detail}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-7 flex justify-center">
          <CreateAgentDialog label="Create your first agent" />
        </div>
      </div>
    </div>
  );
}
