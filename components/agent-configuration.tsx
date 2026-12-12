"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type AgentConfigurationProps = {
  agentId: string;
  initialName: string;
  initialDescription: string;
  initialPrompt: string;
};

export default function AgentConfiguration({
  agentId,
  initialName,
  initialDescription,
  initialPrompt,
}: AgentConfigurationProps) {
  const router = useRouter();

  const [savedValues, setSavedValues] = useState({
    name: initialName,
    description: initialDescription,
    prompt: initialPrompt,
  });

  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [prompt, setPrompt] = useState(initialPrompt);

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const hasUnsavedChanges =
    name !== savedValues.name ||
    description !== savedValues.description ||
    prompt !== savedValues.prompt;

  async function handleSave() {
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch(`/api/agents/${agentId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          description,
          prompt,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Failed to save agent configuration.");
      }

      setSavedValues({ name, description, prompt });
      setMessage("Agent configuration saved.");
      toast.success("Instructions saved.");
      router.refresh();
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? err.message
          : "Failed to save agent configuration.";
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-lg font-semibold text-foreground">
            Instructions
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Define your agent&apos;s identity, scope, and tone for generated
            replies.
          </p>
        </div>

        {hasUnsavedChanges && (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-citation-border bg-citation px-2.5 py-1 text-xs font-medium text-citation-foreground">
            Unsaved changes
          </span>
        )}
      </div>

      <div className="mt-6 space-y-5">
        <div className="space-y-1.5">
          <Label htmlFor="agent-name" className="text-sm font-medium">
            Agent name
          </Label>
          <Input
            id="agent-name"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Policy Handbook Assistant"
            className="h-11 bg-background text-sm"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="agent-description" className="text-sm font-medium">
            Description
          </Label>
          <Textarea
            id="agent-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Describe what this agent does."
            rows={3}
            className="bg-background text-sm leading-relaxed"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-4">
            <Label htmlFor="agent-prompt" className="text-sm font-medium">
              System instructions
            </Label>
            <span className="font-mono text-xs text-muted-foreground">
              {prompt.length} chars
            </span>
          </div>

          <Textarea
            id="agent-prompt"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder={`Example:\n\nYou are a helpful assistant answering from my uploaded knowledge base.\n\nCite only facts present in the retrieved documents.`}
            rows={10}
            className="bg-background font-mono text-sm leading-relaxed placeholder:font-sans"
          />

          <p className="text-xs leading-5 text-muted-foreground">
            These instructions are prepended to retrieved document context
            during chat.
          </p>
        </div>
      </div>

      <div aria-live="polite" className="mt-5">
        {(message || error) && (
          <div
            role={error ? "alert" : "status"}
            className={`rounded-md border px-4 py-3 text-sm ${
              error
                ? "border-destructive/30 bg-destructive/10 text-destructive"
                : "border-primary/30 bg-primary/10 text-primary"
            }`}
          >
            {error || message}
          </div>
        )}
      </div>

      <div className="mt-6 flex items-center justify-between gap-4 border-t border-border pt-5">
        <p className="text-xs text-muted-foreground">
          {hasUnsavedChanges
            ? "Save your changes before testing in chat."
            : "All changes saved."}
        </p>

        <Button
          type="button"
          onClick={handleSave}
          disabled={saving || !hasUnsavedChanges}
          className="min-h-11 px-5 text-sm"
        >
          {saving ? "Saving..." : "Save changes"}
        </Button>
      </div>
    </section>
  );
}
