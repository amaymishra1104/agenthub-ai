import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { ExampleChatPreview } from "@/components/example-chat-preview";

type AuthSplitShellProps = {
  children: React.ReactNode;
};

export function AuthSplitShell({ children }: AuthSplitShellProps) {
  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-2">
      {/* Left: Auth form */}
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <header className="flex items-center justify-between">
          <BrandMark href="/" />
          <ThemeToggle className="min-h-11 min-w-11" />
        </header>

        <main className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-md">{children}</div>
        </main>
      </div>

      {/* Right: Quiet product preview */}
      <aside className="hidden border-l border-border bg-muted/50 px-10 py-12 lg:flex lg:flex-col lg:justify-center">
        <div className="mx-auto w-full max-w-lg space-y-6">
          <div className="space-y-2">
            <h2 className="font-heading text-2xl font-semibold tracking-tight text-foreground">
              Answers tied to your own files.
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Upload PDF, TXT, or Markdown documentation, set instructions for
              your agent, and inspect which documents informed each reply.
            </p>
          </div>

          <ExampleChatPreview animated={false} />
        </div>
      </aside>
    </div>
  );
}
