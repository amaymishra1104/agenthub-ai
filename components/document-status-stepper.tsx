import { AlertCircle, Check, Circle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Progress } from "@/components/ui/progress";

type DocumentStatusStepperProps = {
  isProcessing: boolean;
  isEmbedding: boolean;
  hasChunks: boolean;
  isEmbedded: boolean;
  hasError?: boolean;
};

type StepState = "done" | "active" | "error" | "pending";

export function DocumentStatusStepper({
  isProcessing,
  isEmbedding,
  hasChunks,
  isEmbedded,
  hasError = false,
}: DocumentStatusStepperProps) {
  const steps: { label: string; state: StepState }[] = [
    { label: "Uploaded", state: "done" },
    {
      label: "Processing",
      state: isProcessing
        ? "active"
        : hasChunks
          ? "done"
          : hasError
            ? "error"
            : "pending",
    },
    {
      label: "Embedding",
      state: isEmbedding
        ? "active"
        : isEmbedded
          ? "done"
          : hasChunks && hasError
            ? "error"
            : "pending",
    },
    {
      label: "Ready",
      state: isEmbedded ? "done" : "pending",
    },
  ];

  const progressValue = isEmbedded
    ? 100
    : isEmbedding
      ? 75
      : hasChunks
        ? 55
        : isProcessing
          ? 35
          : 25;

  return (
    <div className="space-y-2.5">
      <Progress value={progressValue} className="h-1.5" />

      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {steps.map((step) => (
          <li
            key={step.label}
            className={cn(
              "flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium",
              step.state === "done" &&
                "border-primary/25 bg-primary/10 text-primary",
              step.state === "active" &&
                "border-border bg-muted text-foreground",
              step.state === "error" &&
                "border-destructive/30 bg-destructive/10 text-destructive",
              step.state === "pending" &&
                "border-border bg-background text-muted-foreground"
            )}
          >
            {step.state === "done" && (
              <Check size={13} strokeWidth={1.75} className="shrink-0" />
            )}
            {step.state === "active" && (
              <Loader2
                size={13}
                strokeWidth={1.75}
                className="shrink-0 animate-spin"
              />
            )}
            {step.state === "error" && (
              <AlertCircle size={13} strokeWidth={1.75} className="shrink-0" />
            )}
            {step.state === "pending" && (
              <Circle size={13} strokeWidth={1.75} className="shrink-0" />
            )}
            <span className="truncate">{step.label}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
