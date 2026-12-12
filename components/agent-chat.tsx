"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ArrowDown,
  PanelLeftOpen,
  SendHorizontal,
} from "lucide-react";
import { logger } from "@/lib/logger";
import { AgentAvatar } from "@/components/agent-avatar";
import {
  ChatConversationList,
  type ChatConversationItem,
} from "@/components/chat-conversation-sidebar";
import { ChatEmptyState } from "@/components/chat-empty-state";
import {
  ChatMessageItem,
  type ChatMessageData,
} from "@/components/chat-message-item";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";

type Conversation = ChatConversationItem;
type ChatMessage = ChatMessageData;

type AgentChatProps = {
  agentId: string;
  agentName?: string;
  documentNames?: string[];
};

function isValidMessage(message: unknown): message is ChatMessage {
  if (!message || typeof message !== "object") {
    return false;
  }

  const item = message as Record<string, unknown>;

  return (
    (item.role === "user" || item.role === "assistant") &&
    typeof item.content === "string"
  );
}

export default function AgentChat({
  agentId,
  agentName = "Assistant",
  documentNames = [],
}: AgentChatProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<
    string | null
  >(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [creatingConversation, setCreatingConversation] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [autoScrollEnabled, setAutoScrollEnabled] = useState(true);

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const scrollToLatest = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    container.scrollTo({
      top: container.scrollHeight,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
    setAutoScrollEnabled(true);
  }, []);

  useEffect(() => {
    if (!autoScrollEnabled) return;
    const container = scrollContainerRef.current;
    if (!container) return;
    container.scrollTop = container.scrollHeight;
  }, [messages, loading, autoScrollEnabled]);

  function handleMessagesScroll() {
    const container = scrollContainerRef.current;
    if (!container) return;
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    setAutoScrollEnabled(distanceFromBottom < 72);
  }

  // ==========================================
  // LOAD CONVERSATIONS
  // ==========================================

  const loadConversations = useCallback(async () => {
    try {
      setLoadingConversations(true);

      const response = await fetch(
        `/api/chat/history?agentId=${encodeURIComponent(agentId)}`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const text = await response.text();

      if (!response.ok) {
        logger.error("History API error", undefined, {
          status: response.status,
        });

        let error = `Failed to load conversations (${response.status}).`;

        try {
          const data = JSON.parse(text);

          if (typeof data.error === "string") {
            error = data.error;
          }
        } catch {
          // Response was not JSON.
        }

        throw new Error(error);
      }

      if (!text.trim()) {
        throw new Error("The history API returned an empty response.");
      }

      let data;

      try {
        data = JSON.parse(text);
      } catch {
        throw new Error("The history API returned invalid JSON.");
      }

      const loadedConversations = Array.isArray(data.conversations)
        ? data.conversations
        : [];

      setConversations(loadedConversations);

      return loadedConversations;
    } catch (error) {
      logger.error("Conversation loading error", error);

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to load conversations."
      );

      return [];
    } finally {
      setLoadingConversations(false);
    }
  }, [agentId]);

  // ==========================================
  // LOAD MESSAGES
  // ==========================================

  const loadMessages = useCallback(async (conversationId: string) => {
    try {
      setLoadingMessages(true);
      setErrorMessage("");

      const response = await fetch(
        `/api/chat/messages?conversationId=${encodeURIComponent(
          conversationId
        )}`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const text = await response.text();

      if (!response.ok) {
        logger.error("Messages API error", undefined, {
          status: response.status,
        });

        let error = `Failed to load messages (${response.status}).`;

        try {
          const data = JSON.parse(text);

          if (typeof data.error === "string") {
            error = data.error;
          }
        } catch {
          // Response was not JSON.
        }

        throw new Error(error);
      }

      if (!text.trim()) {
        throw new Error("The messages API returned an empty response.");
      }

      let data;

      try {
        data = JSON.parse(text);
      } catch {
        throw new Error("The messages API returned invalid JSON.");
      }

      const loadedMessages = Array.isArray(data.messages)
        ? data.messages.filter(isValidMessage)
        : [];

      setMessages(loadedMessages);
    } catch (error) {
      logger.error("Message loading error", error);

      setMessages([]);

      setErrorMessage(
        error instanceof Error ? error.message : "Unable to load messages."
      );
    } finally {
      setLoadingMessages(false);
    }
  }, []);

  // ==========================================
  // INITIAL LOAD
  // ==========================================

  useEffect(() => {
    async function initialize() {
      const loaded = await loadConversations();

      if (loaded.length > 0) {
        setSelectedConversationId(loaded[0].id);
      } else {
        setSelectedConversationId(null);
        setMessages([]);
      }
    }

    initialize();
  }, [agentId, loadConversations]);

  // ==========================================
  // LOAD SELECTED CONVERSATION
  // ==========================================

  useEffect(() => {
    if (!selectedConversationId) {
      return;
    }

    const activeConversationId = selectedConversationId;

    async function fetchMessages() {
      await loadMessages(activeConversationId);
    }

    fetchMessages();
  }, [selectedConversationId, loadMessages]);

  // ==========================================
  // CREATE NEW CHAT
  // ==========================================

  async function createConversationRequest(): Promise<Conversation> {
    const response = await fetch("/api/chat/conversations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        agentId,
      }),
    });

    const text = await response.text();

    if (!response.ok) {
      let serverError = "";

      try {
        const data = JSON.parse(text);

        if (typeof data.error === "string") {
          serverError = data.error;
        }
      } catch {
        // Server returned non-JSON.
      }

      throw new Error(
        serverError || `New conversation API failed with status ${response.status}.`
      );
    }

    if (!text.trim()) {
      throw new Error("The conversation API returned an empty response.");
    }

    let data;

    try {
      data = JSON.parse(text);
    } catch {
      logger.error("Invalid conversation API response");

      throw new Error("The conversation API returned invalid JSON.");
    }

    const newConversation = data.conversation;

    if (!newConversation || typeof newConversation.id !== "string") {
      throw new Error(
        data.error || "The API did not return a valid conversation."
      );
    }

    return newConversation;
  }

  async function handleNewChat() {
    if (creatingConversation) {
      return;
    }

    try {
      setCreatingConversation(true);
      setErrorMessage("");

      const newConversation = await createConversationRequest();

      setConversations((current) => [
        newConversation,
        ...current.filter(
          (conversation) => conversation.id !== newConversation.id
        ),
      ]);

      setSelectedConversationId(newConversation.id);
      setMessages([]);
      setInput("");
      setAutoScrollEnabled(true);
    } catch (error) {
      logger.error("New conversation error", error);

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Unable to create a new conversation."
      );
    } finally {
      setCreatingConversation(false);
    }
  }

  // ==========================================
  // SEND MESSAGE WITH STREAMING
  // ==========================================

  async function sendMessageText(rawText: string) {
    const trimmedInput = rawText.trim();

    if (!trimmedInput || loading) {
      return;
    }

    setErrorMessage("");
    setInput("");
    setLoading(true);
    setAutoScrollEnabled(true);

    let activeConversationId = selectedConversationId;

    if (!activeConversationId) {
      try {
        const newConversation = await createConversationRequest();
        activeConversationId = newConversation.id;
        setConversations((current) => [
          newConversation,
          ...current.filter((item) => item.id !== newConversation.id),
        ]);
        setSelectedConversationId(newConversation.id);
      } catch (error) {
        logger.error("Auto conversation creation error", error);
        setLoading(false);
        setInput(rawText);
        setErrorMessage(
          error instanceof Error
            ? error.message
            : "Please create or select a conversation first."
        );
        return;
      }
    }

    const temporaryUserMessage: ChatMessage = {
      id: `temporary-user-${Date.now()}`,
      role: "user",
      content: trimmedInput,
    };

    setMessages((current) => [
      ...current.filter(isValidMessage),
      temporaryUserMessage,
    ]);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          agentId,
          message: trimmedInput,
          conversationId: activeConversationId,
        }),
      });

      if (!response.ok) {
        const text = await response.text();
        let error = `Chat request failed (${response.status}).`;

        try {
          const data = JSON.parse(text);
          if (typeof data.error === "string") {
            error = data.error;
          }
        } catch {
          // Response was not JSON.
        }

        throw new Error(error);
      }

      if (!response.body) {
        throw new Error("The browser does not support response streaming.");
      }

      let responseSources: string[] = [];
      const rawSourcesHeader = response.headers.get("X-Sources");
      if (rawSourcesHeader) {
        try {
          const parsedSources = JSON.parse(
            decodeURIComponent(rawSourcesHeader)
          );
          if (Array.isArray(parsedSources)) {
            responseSources = parsedSources
              .filter(
                (item): item is string =>
                  typeof item === "string" && item.trim().length > 0
              )
              .slice(0, 5);
          }
        } catch {
          // Ignore malformed X-Sources header.
        }
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      let buffer = "";
      let assistantText = "";
      let streamingAssistantMessage: ChatMessage | null = null;
      let userMessageFromServer: ChatMessage | null = null;

      while (true) {
        const { value, done } = await reader.read();

        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) {
            continue;
          }

          let event;

          try {
            event = JSON.parse(line);
          } catch {
            logger.warn("Could not parse stream line");
            continue;
          }

          if (event.type === "user_message") {
            if (isValidMessage(event.message)) {
              userMessageFromServer = event.message;

              setMessages((current) => {
                const withoutTemporary = current.filter(
                  (message) => message.id !== temporaryUserMessage.id
                );

                const withoutDuplicate = withoutTemporary.filter(
                  (message) => message.id !== event.message.id
                );

                return [...withoutDuplicate, event.message];
              });
            }
          }

          if (event.type === "chunk") {
            if (typeof event.content !== "string") {
              continue;
            }

            assistantText += event.content;

            streamingAssistantMessage = {
              id: "streaming-assistant",
              role: "assistant",
              content: assistantText,
              sources:
                responseSources.length > 0 ? responseSources : undefined,
            };

            setMessages((current) => {
              const withoutStreaming = current.filter(
                (message) => message.id !== "streaming-assistant"
              );

              return [...withoutStreaming, streamingAssistantMessage!];
            });
          }

          if (event.type === "complete") {
            if (isValidMessage(event.assistantMessage)) {
              const finalAssistantMessage: ChatMessage = {
                ...event.assistantMessage,
                sources:
                  responseSources.length > 0 ? responseSources : undefined,
              };

              setMessages((current) => {
                let cleaned = current.filter(
                  (message) => message.id !== "streaming-assistant"
                );

                cleaned = cleaned.filter(
                  (message) => message.id !== finalAssistantMessage.id
                );

                const finalUserMessage =
                  userMessageFromServer || temporaryUserMessage;

                cleaned = cleaned.filter(
                  (message) => message.id !== finalUserMessage.id
                );

                return [...cleaned, finalUserMessage, finalAssistantMessage];
              });
            }

            const refreshed = await loadConversations();

            if (
              refreshed.some(
                (conversation: Conversation) =>
                  conversation.id === activeConversationId
              )
            ) {
              setSelectedConversationId(activeConversationId);
            }
          }

          if (event.type === "error") {
            throw new Error(event.error || "Streaming failed.");
          }
        }
      }

      if (buffer.trim()) {
        try {
          const event = JSON.parse(buffer);

          if (event.type === "complete" && isValidMessage(event.assistantMessage)) {
            setMessages((current) => {
              let cleaned = current.filter(
                (message) =>
                  message.id !== "streaming-assistant" &&
                  message.id !== event.assistantMessage.id
              );

              const finalUserMessage =
                userMessageFromServer || temporaryUserMessage;

              cleaned = cleaned.filter(
                (message) => message.id !== finalUserMessage.id
              );

              return [
                ...cleaned,
                finalUserMessage,
                {
                  ...event.assistantMessage,
                  sources:
                    responseSources.length > 0 ? responseSources : undefined,
                },
              ];
            });
          }
        } catch {
          logger.warn("Could not parse final stream buffer");
        }
      }
    } catch (error) {
      logger.error("Streaming chat error", error);

      setMessages((current) =>
        current.filter(
          (message) =>
            message.id !== temporaryUserMessage.id &&
            message.id !== "streaming-assistant"
        )
      );

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong while generating the response."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await sendMessageText(input);
  }

  const validMessages = messages.filter(isValidMessage);
  const waitingForFirstToken =
    loading &&
    !validMessages.some((message) => message.id === "streaming-assistant");

  const activeConversation = conversations.find(
    (conversation) => conversation.id === selectedConversationId
  );

  // ==========================================
  // UI
  // ==========================================

  return (
    <div className="flex h-[calc(100vh-11rem)] min-h-[560px] overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      {/* Collapsible desktop conversation sidebar */}
      {desktopSidebarOpen && (
        <aside className="hidden w-[272px] shrink-0 border-r border-border md:flex md:flex-col">
          <ChatConversationList
            conversations={conversations}
            selectedConversationId={selectedConversationId}
            loadingConversations={loadingConversations}
            creatingConversation={creatingConversation}
            onNewChat={handleNewChat}
            onSelectConversation={(id) => {
              setSelectedConversationId(id);
              setAutoScrollEnabled(true);
            }}
            onCollapseDesktop={() => setDesktopSidebarOpen(false)}
          />
        </aside>
      )}

      {/* Main chat canvas */}
      <div className="relative flex min-w-0 flex-1 flex-col bg-background/40">
        {/* Top bar */}
        <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4">
          <div className="flex min-w-0 items-center gap-2">
            {/* Mobile Sheet trigger */}
            <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
              <SheetTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Open conversations"
                  className="min-h-11 min-w-11 md:hidden"
                >
                  <PanelLeftOpen size={17} strokeWidth={1.75} />
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0">
                <SheetTitle className="sr-only">Conversations</SheetTitle>
                <ChatConversationList
                  conversations={conversations}
                  selectedConversationId={selectedConversationId}
                  loadingConversations={loadingConversations}
                  creatingConversation={creatingConversation}
                  onNewChat={() => {
                    void handleNewChat();
                    setMobileSidebarOpen(false);
                  }}
                  onSelectConversation={(id) => {
                    setSelectedConversationId(id);
                    setAutoScrollEnabled(true);
                    setMobileSidebarOpen(false);
                  }}
                />
              </SheetContent>
            </Sheet>

            {/* Desktop expand sidebar button */}
            {!desktopSidebarOpen && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setDesktopSidebarOpen(true)}
                aria-label="Open conversations sidebar"
                className="hidden min-h-11 min-w-11 md:inline-flex"
              >
                <PanelLeftOpen size={17} strokeWidth={1.75} />
              </Button>
            )}

            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">
                {activeConversation?.title || agentName}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={creatingConversation}
            onClick={handleNewChat}
            className="min-h-11 px-3 text-xs md:hidden"
          >
            New chat
          </Button>
        </div>

        {/* Scrollable centered conversation column */}
        <div
          ref={scrollContainerRef}
          onScroll={handleMessagesScroll}
          className="flex-1 overflow-y-auto px-4 py-6 sm:px-6"
        >
          <div
            aria-live="polite"
            className="mx-auto max-w-[760px] space-y-6"
          >
            {loadingMessages ? (
              <div className="space-y-5 py-4">
                <div className="flex justify-end">
                  <Skeleton className="h-12 w-56 rounded-xl" />
                </div>
                <div className="flex items-start gap-3">
                  <Skeleton className="h-8 w-8 rounded-md" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-3/4" />
                    <Skeleton className="h-4 w-2/3" />
                  </div>
                </div>
              </div>
            ) : validMessages.length === 0 ? (
              <ChatEmptyState
                agentId={agentId}
                agentName={agentName}
                documentNames={documentNames}
                disabled={loading || creatingConversation}
                onSelectSuggestion={(prompt) => {
                  void sendMessageText(prompt);
                }}
              />
            ) : (
              validMessages.map((message, index) => (
                <ChatMessageItem
                  key={message.id || `${message.role}-${index}`}
                  message={message}
                  agentId={agentId}
                  agentName={agentName}
                  isStreaming={message.id === "streaming-assistant"}
                />
              ))
            )}

            {waitingForFirstToken && (
              <div
                aria-label="Assistant is typing"
                className="flex items-start gap-3"
              >
                <AgentAvatar
                  id={agentId}
                  name={agentName}
                  size="sm"
                  className="mt-0.5 shrink-0"
                />
                <div className="space-y-1.5 pt-1">
                  <span className="block text-xs font-medium text-muted-foreground">
                    {agentName}
                  </span>
                  <div className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-2">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary" />
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary [animation-delay:150ms]" />
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary [animation-delay:300ms]" />
                    <span className="sr-only">Assistant is typing</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Jump to latest button */}
        {!autoScrollEnabled && validMessages.length > 0 && (
          <div className="pointer-events-none absolute inset-x-0 bottom-36 z-10 flex justify-center">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={scrollToLatest}
              className="pointer-events-auto min-h-11 gap-1.5 rounded-full border-border bg-card px-4 text-xs shadow-md"
            >
              <ArrowDown size={14} strokeWidth={1.75} />
              <span>Jump to latest</span>
            </Button>
          </div>
        )}

        {/* Error banner */}
        {errorMessage && (
          <div
            role="alert"
            aria-live="assertive"
            className="border-t border-border bg-card px-4 py-2.5 sm:px-6"
          >
            <div className="mx-auto max-w-[760px] rounded-md border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
              {errorMessage}
            </div>
          </div>
        )}

        {/* Composer */}
        <div className="border-t border-border bg-card px-4 py-3.5 sm:px-6">
          <div className="mx-auto max-w-[760px]">
            <form onSubmit={handleSubmit} className="flex items-end gap-2.5">
              <textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();

                    const form = event.currentTarget.form;
                    if (form) {
                      form.requestSubmit();
                    }
                  }
                }}
                placeholder={
                  loading
                    ? "Waiting for response..."
                    : "Ask a question about your documents..."
                }
                aria-label="Message input"
                rows={2}
                disabled={loading}
                className="min-h-[52px] flex-1 resize-none rounded-md border border-input bg-background px-3.5 py-2.5 text-sm leading-relaxed text-foreground outline-none placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/20 disabled:cursor-not-allowed disabled:bg-muted"
              />

              <Button
                type="submit"
                disabled={loading || !input.trim()}
                aria-label={loading ? "Sending message" : "Send message"}
                className="min-h-[52px] min-w-[52px] gap-2 px-4 text-sm"
              >
                <SendHorizontal size={16} strokeWidth={1.75} />
                <span className="hidden sm:inline">
                  {loading ? "Sending" : "Send"}
                </span>
              </Button>
            </form>

            <p className="mt-2 text-xs text-muted-foreground">
              Press Enter to send · Shift + Enter for a new line
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
