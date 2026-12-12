import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { ExampleChatPreview } from "@/components/example-chat-preview";
import { Button } from "@/components/ui/button";

const STEPS = [
  {
    number: "01",
    title: "Add documents",
    description:
      "Upload PDF, plain text, or Markdown files up to 10 MB each. Content is split into 1,200-character chunks and indexed locally with 384-dimension MiniLM embeddings.",
  },
  {
    number: "02",
    title: "Create an agent",
    description:
      "Define your agent's name, role, and system instructions. Each agent maintains its own isolated knowledge base and conversation history.",
  },
  {
    number: "03",
    title: "Chat and check sources",
    description:
      "Ask questions as the signed-in workspace owner. Retrieval matches the top 5 relevant chunks above a 0.45 similarity threshold and cites the source documents.",
  },
] as const;

const PRIVACY_ITEMS = [
  {
    title: "Private document storage",
    detail:
      "Uploaded files are placed in a private Supabase Storage bucket scoped to your authenticated user folder.",
  },
  {
    title: "Per-user ownership enforcement",
    detail:
      "Route handlers and Postgres Row Level Security policies restrict agents, documents, chunks, and chat conversations strictly to the signed-in owner account.",
  },
  {
    title: "Per-user sliding-window rate limits",
    detail:
      "Chat requests (30 per 10 minutes) and document upload or processing operations (20 per hour) are throttled per user ID.",
  },
] as const;

export default async function LandingPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <BrandMark href="/" />

          <nav aria-label="Primary" className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <ThemeToggle className="min-h-11 min-w-11 shrink-0" />
            <Link
              href="/login"
              className="hidden min-h-11 items-center whitespace-nowrap rounded-md px-3 text-sm font-medium text-muted-foreground transition hover:text-foreground sm:inline-flex"
            >
              Log in
            </Link>
            <Button
              asChild
              className="min-h-11 shrink-0 whitespace-nowrap px-3.5 text-sm sm:px-4"
            >
              <Link href="/signup">
                <span className="sm:hidden">Get started</span>
                <span className="hidden sm:inline">Create your first agent</span>
              </Link>
            </Button>
          </nav>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="border-b border-border bg-card">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-12 lg:items-center lg:gap-12 lg:px-8">
            <div className="space-y-6 lg:col-span-6">
              <h1 className="font-heading text-4xl font-bold tracking-tight text-foreground sm:text-5xl sm:leading-[1.08]">
                Answers that show their sources.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                Upload your documents, create an agent, and let it answer
                questions from what you gave it. Every reply shows which
                document it came from.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <Button asChild size="lg" className="min-h-11 gap-2 px-5 text-sm">
                  <Link href="/signup">
                    <span>Create your first agent</span>
                    <ArrowRight size={16} strokeWidth={1.75} />
                  </Link>
                </Button>

                <Link
                  href="/login"
                  className="inline-flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-foreground underline underline-offset-4 transition hover:text-primary"
                >
                  Log in
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <ExampleChatPreview animated />
            </div>
          </div>
        </section>

        {/* How it works */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              How it works
            </h2>
            <p className="mt-2 text-base text-muted-foreground">
              From raw documentation to verifiable responses in three steps.
            </p>
          </div>

          <ol className="mt-10 grid divide-y divide-border rounded-xl border border-border bg-card md:grid-cols-3 md:divide-x md:divide-y-0">
            {STEPS.map((step) => (
              <li key={step.number} className="p-6 sm:p-7">
                <p className="font-mono text-xs font-medium text-primary">
                  {step.number}
                </p>
                <h3 className="mt-3 font-heading text-lg font-semibold text-foreground">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {step.description}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* What stays private */}
        <section className="border-y border-border bg-card">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8">
            <div className="lg:col-span-5">
              <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                What stays private
              </h2>
              <p className="mt-2 text-base text-muted-foreground">
                Security controls enforced across database, storage, and API
                routes.
              </p>
            </div>

            <ul className="space-y-4 lg:col-span-7">
              {PRIVACY_ITEMS.map((item) => (
                <li
                  key={item.title}
                  className="flex items-start gap-3 rounded-xl border border-border bg-background p-4"
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    <Check size={14} strokeWidth={1.75} />
                  </span>
                  <div>
                    <h3 className="font-heading text-sm font-semibold text-foreground">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                      {item.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-6 rounded-xl border border-border bg-card p-6 sm:flex-row sm:items-center sm:p-10">
            <div className="max-w-xl">
              <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground">
                Ready to ground your workspace in real files?
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Create an account, upload your first document, and test
                retrieval in minutes.
              </p>
            </div>

            <Button asChild size="lg" className="min-h-11 shrink-0 gap-2 px-5 text-sm">
              <Link href="/signup">
                <span>Create your first agent</span>
                <ArrowRight size={16} strokeWidth={1.75} />
              </Link>
            </Button>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <BrandMark href="/" />
          <a
            href="https://github.com/amaymishra1104/agenthub-ai"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-sm font-medium text-muted-foreground transition hover:text-foreground"
          >
            GitHub repository
          </a>
        </div>
      </footer>
    </div>
  );
}
