"use client";

import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { cn } from "@/lib/utils";

const EXAMPLE_QUESTION = "What is your refund policy?";
const EXAMPLE_ANSWER =
  "Full refunds are available within 30 days of purchase for unused items in their original packaging. Return shipping is covered for defective items, and refunds are processed back to the original payment method.";

type ExampleChatPreviewProps = {
  animated?: boolean;
  className?: string;
};

export function ExampleChatPreview({
  animated = false,
  className,
}: ExampleChatPreviewProps) {
  const [showQuestion, setShowQuestion] = useState(!animated);
  const [charCount, setCharCount] = useState(
    animated ? 0 : EXAMPLE_ANSWER.length
  );
  const [showSource, setShowSource] = useState(!animated);

  useEffect(() => {
    if (!animated) {
      return;
    }

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (prefersReducedMotion) {
      const doneTimer = window.setTimeout(() => {
        setShowQuestion(true);
        setCharCount(EXAMPLE_ANSWER.length);
        setShowSource(true);
      }, 0);

      return () => window.clearTimeout(doneTimer);
    }

    const questionTimer = window.setTimeout(() => {
      setShowQuestion(true);
    }, 150);

    let streamInterval: number | undefined;
    const streamStartTimer = window.setTimeout(() => {
      const startTime = performance.now();
      const streamDurationMs = 1250;

      streamInterval = window.setInterval(() => {
        const elapsed = performance.now() - startTime;
        const progress = Math.min(1, elapsed / streamDurationMs);
        const nextCount = Math.floor(progress * EXAMPLE_ANSWER.length);
        setCharCount(nextCount);

        if (progress >= 1 && streamInterval !== undefined) {
          window.clearInterval(streamInterval);
        }
      }, 24);
    }, 450);

    const sourceTimer = window.setTimeout(() => {
      setCharCount(EXAMPLE_ANSWER.length);
      setShowSource(true);
    }, 1820);

    return () => {
      window.clearTimeout(questionTimer);
      window.clearTimeout(streamStartTimer);
      window.clearTimeout(sourceTimer);
      if (streamInterval !== undefined) {
        window.clearInterval(streamInterval);
      }
    };
  }, [animated]);

  const visibleAnswer = EXAMPLE_ANSWER.slice(0, charCount);

  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-card shadow-sm",
        className
      )}
    >
      {/* Window chrome */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-primary font-heading text-xs font-semibold text-primary-foreground"
          >
            CS
          </span>
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground">
              Support Desk Agent
            </p>
          </div>
        </div>

        <span className="rounded-md border border-border bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
          Example
        </span>
      </div>

      {/* Conversation body */}
      <div className="min-h-[248px] space-y-5 p-5">
        {/* User message */}
        <div
          className={cn(
            "flex justify-end transition-opacity duration-300",
            showQuestion ? "opacity-100" : "opacity-0"
          )}
        >
          <div className="max-w-[82%] rounded-xl bg-primary px-4 py-2.5 text-sm text-primary-foreground">
            {EXAMPLE_QUESTION}
          </div>
        </div>

        {/* Assistant response (unboxed, aligned with avatar) */}
        <div
          className={cn(
            "flex items-start gap-3 transition-opacity duration-200",
            charCount > 0 ? "opacity-100" : "opacity-0"
          )}
        >
          <span
            aria-hidden="true"
            className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] bg-primary font-heading text-xs font-semibold text-primary-foreground"
          >
            CS
          </span>

          <div className="min-w-0 flex-1 space-y-3">
            <p className="text-sm leading-relaxed text-foreground">
              {visibleAnswer || "\u00A0"}
            </p>

            {/* Citation receipt chip */}
            <div
              className={cn(
                "transition-all duration-300",
                showSource
                  ? "translate-y-0 opacity-100"
                  : "pointer-events-none translate-y-1 opacity-0"
              )}
            >
              <span className="inline-flex items-center gap-1.5 rounded-md border border-citation-border bg-citation px-2.5 py-1 text-xs font-medium text-citation-foreground">
                <FileText size={13} strokeWidth={1.75} />
                <span>Returns policy.pdf</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Footer input bar mock */}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground">
        <span>Answers grounded in uploaded knowledge</span>
        <span className="shrink-0 whitespace-nowrap font-mono">
          Top 5 · &ge; 0.45
        </span>
      </div>
    </div>
  );
}
