"use client";

import { useState } from "react";
import { Check, Copy, FileText } from "lucide-react";
import { toast } from "sonner";
import { AgentAvatar } from "@/components/agent-avatar";
import { ChatMarkdown } from "@/components/chat-markdown";
import { Button } from "@/components/ui/button";

export type ChatMessageData = {
  id?: string;
  role: "user" | "assistant";
  content: string;
  created_at?: string;
  sources?: string[];
};

type ChatMessageItemProps = {
  message: ChatMessageData;
  agentId: string;
  agentName: string;
  isStreaming?: boolean;
};

export function ChatMessageItem({
  message,
  agentId,
  agentName,
  isStreaming = false,
}: ChatMessageItemProps) {
  const [copied, setCopied] = useState(false);

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-xl bg-primary px-4 py-3 text-sm leading-relaxed text-primary-foreground sm:max-w-[75%]">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </div>
    );
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      toast.success("Copied response.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Unable to copy response.");
    }
  }

  return (
    <div className="group flex items-start gap-3">
      <AgentAvatar
        id={agentId}
        name={agentName}
        size="sm"
        className="mt-0.5 shrink-0"
      />

      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            {agentName}
          </span>

          {!isStreaming && message.content.trim() && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={handleCopy}
              aria-label="Copy response"
              className="h-11 w-11 text-muted-foreground opacity-80 transition hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
            >
              {copied ? (
                <Check size={15} strokeWidth={1.75} className="text-primary" />
              ) : (
                <Copy size={15} strokeWidth={1.75} />
              )}
            </Button>
          )}
        </div>

        <ChatMarkdown content={message.content} />

        {message.sources && message.sources.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {message.sources.map((sourceTitle) => (
              <span
                key={sourceTitle}
                className="inline-flex items-center gap-1.5 rounded-md border border-citation-border bg-citation px-2.5 py-1 text-xs font-medium text-citation-foreground"
              >
                <FileText size={13} strokeWidth={1.75} />
                <span>Source: {sourceTitle}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
