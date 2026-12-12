"use client";

import { useState } from "react";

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
  const [name, setName] = useState(initialName);
  const [description, setDescription] =
    useState(initialDescription);
  const [prompt, setPrompt] = useState(initialPrompt);

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSave() {
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const response = await fetch(
        `/api/agents/${agentId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name,
            description,
            prompt,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            "Failed to save agent configuration."
        );
      }

      setMessage("Agent configuration saved successfully.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to save agent configuration."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-6 shadow-sm">
      <div>
        <h2 className="text-lg font-semibold text-foreground">
          Agent Configuration
        </h2>

        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Configure your agent&apos;s identity and behavior.
          These instructions are used when generating
          responses.
        </p>
      </div>

      <div className="mt-6 space-y-6">
        {/* Agent Name */}

        <div>
          <label
            htmlFor="agent-name"
            className="block text-sm font-medium text-foreground"
          >
            Agent Name
          </label>

          <input
            id="agent-name"
            type="text"
            value={name}
            onChange={(event) =>
              setName(event.target.value)
            }
            placeholder="e.g. Customer Support Agent"
            className="mt-2 w-full rounded-md border border-input bg-background px-4 py-3 text-sm text-foreground outline-none transition placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/20"
          />
        </div>

        {/* Description */}

        <div>
          <label
            htmlFor="agent-description"
            className="block text-sm font-medium text-foreground"
          >
            Description
          </label>

          <textarea
            id="agent-description"
            value={description}
            onChange={(event) =>
              setDescription(event.target.value)
            }
            placeholder="Describe what this agent does."
            rows={3}
            className="mt-2 w-full resize-y rounded-md border border-input bg-background px-4 py-3 text-sm leading-6 text-foreground outline-none transition placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/20"
          />
        </div>

        {/* System Instructions */}

        <div>
          <div className="flex items-center justify-between gap-4">
            <label
              htmlFor="agent-prompt"
              className="block text-sm font-medium text-foreground"
            >
              System Instructions
            </label>

            <span className="text-xs text-muted-foreground">
              {prompt.length} characters
            </span>
          </div>

          <textarea
            id="agent-prompt"
            value={prompt}
            onChange={(event) =>
              setPrompt(event.target.value)
            }
            placeholder={`Example:

You are a helpful customer support agent.

Use the provided knowledge base when answering
company-specific questions.

If the required information is not available,
clearly say that you do not have the information.
Do not invent company-specific facts.`}
            rows={10}
            className="mt-2 w-full resize-y rounded-md border border-input bg-background px-4 py-3 font-mono text-sm leading-6 text-foreground outline-none transition placeholder:font-sans placeholder:text-muted-foreground focus:border-ring focus:ring-2 focus:ring-ring/20"
          />

          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            These instructions define the role, behavior,
            tone, and rules of your AI agent.
          </p>
        </div>
      </div>

      {/* Status */}

      {(message || error) && (
        <div
          className={`mt-5 rounded-md border px-4 py-3 text-sm ${
            error
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : "border-primary/30 bg-primary/10 text-primary"
          }`}
        >
          {error || message}
        </div>
      )}

      {/* Save */}

      <div className="mt-6 flex justify-end border-t border-border pt-5">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? "Saving..." : "Save Changes"}
        </button>
      </div>
    </section>
  );
}