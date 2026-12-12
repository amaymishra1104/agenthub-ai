import { ArrowUpRight } from "lucide-react";
import { AgentAvatar } from "@/components/agent-avatar";

type ChatEmptyStateProps = {
  agentId: string;
  agentName: string;
  documentNames: string[];
  disabled?: boolean;
  onSelectSuggestion: (prompt: string) => void;
};

export function ChatEmptyState({
  agentId,
  agentName,
  documentNames,
  disabled = false,
  onSelectSuggestion,
}: ChatEmptyStateProps) {
  const uniqueDocNames = Array.from(
    new Set(documentNames.map((name) => name.trim()).filter(Boolean))
  ).slice(0, 3);

  const suggestions =
    uniqueDocNames.length > 0
      ? uniqueDocNames.map((docName) => `Ask about ${docName}`)
      : ["What can you help me with?"];

  return (
    <div className="flex min-h-[380px] flex-col items-center justify-center px-4 py-10 text-center">
      <AgentAvatar id={agentId} name={agentName} size="lg" />

      <h3 className="mt-4 font-heading text-xl font-semibold text-foreground">
        {agentName}
      </h3>

      <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
        {uniqueDocNames.length > 0
          ? "Ask a question grounded in your uploaded documents, or start with a suggestion below."
          : "Ask a question below to test this agent's instructions."}
      </p>

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            disabled={disabled}
            onClick={() => onSelectSuggestion(suggestion)}
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border bg-card px-4 py-2 text-left text-sm font-medium text-foreground transition hover:border-ring hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span className="max-w-[260px] truncate">{suggestion}</span>
            <ArrowUpRight
              size={14}
              strokeWidth={1.75}
              className="shrink-0 text-muted-foreground"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
