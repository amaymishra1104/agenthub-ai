"use client";

import { MessageSquarePlus, PanelLeftClose } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatRelativeTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export type ChatConversationItem = {
  id: string;
  project_id: string;
  title: string | null;
  created_at?: string;
  updated_at?: string;
};

type ChatConversationListProps = {
  conversations: ChatConversationItem[];
  selectedConversationId: string | null;
  loadingConversations: boolean;
  creatingConversation: boolean;
  onNewChat: () => void;
  onSelectConversation: (conversationId: string) => void;
  onCollapseDesktop?: () => void;
};

export function ChatConversationList({
  conversations,
  selectedConversationId,
  loadingConversations,
  creatingConversation,
  onNewChat,
  onSelectConversation,
  onCollapseDesktop,
}: ChatConversationListProps) {
  return (
    <div className="flex h-full flex-col bg-muted/40">
      <div className="flex items-center gap-2 border-b border-border p-3">
        <Button
          type="button"
          onClick={onNewChat}
          disabled={creatingConversation}
          className="min-h-11 flex-1 gap-2 px-3 text-sm"
        >
          <MessageSquarePlus size={16} strokeWidth={1.75} />
          <span>{creatingConversation ? "Creating..." : "New chat"}</span>
        </Button>

        {onCollapseDesktop && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onCollapseDesktop}
            aria-label="Collapse conversations sidebar"
            className="min-h-11 min-w-11 shrink-0 text-muted-foreground hover:text-foreground"
          >
            <PanelLeftClose size={17} strokeWidth={1.75} />
          </Button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-2.5">
        {loadingConversations ? (
          <div className="space-y-2 p-1">
            <Skeleton className="h-14 w-full rounded-md" />
            <Skeleton className="h-14 w-full rounded-md" />
            <Skeleton className="h-14 w-full rounded-md" />
          </div>
        ) : conversations.length === 0 ? (
          <div className="px-3 py-6 text-center">
            <p className="text-sm font-medium text-foreground">
              No conversations yet
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Start a new chat or pick a prompt suggestion.
            </p>
          </div>
        ) : (
          <ul className="space-y-1">
            {conversations.map((conversation) => {
              const selected = selectedConversationId === conversation.id;
              const timestamp =
                conversation.updated_at || conversation.created_at;

              return (
                <li key={conversation.id}>
                  <button
                    type="button"
                    onClick={() => onSelectConversation(conversation.id)}
                    aria-current={selected ? "true" : undefined}
                    className={cn(
                      "min-h-11 w-full rounded-md px-3 py-2.5 text-left transition",
                      selected
                        ? "border border-border bg-card shadow-xs"
                        : "border border-transparent hover:bg-card/80"
                    )}
                  >
                    <p className="truncate text-sm font-medium text-foreground">
                      {conversation.title || "New Conversation"}
                    </p>
                    {timestamp && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {formatRelativeTime(timestamp)}
                      </p>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
