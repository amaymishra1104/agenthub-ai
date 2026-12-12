"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { logger } from "@/lib/logger";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type CreateAgentDialogProps = {
  label?: string;
  onCreated?: (agentId: string) => void;
};

export default function CreateAgentDialog({
  label = "New agent",
  onCreated,
}: CreateAgentDialogProps) {
  const router = useRouter();
  const supabase = createClient();

  const [open, setOpen] = useState(false);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleCreateAgent() {
    setErrorMessage("");

    if (!name.trim()) {
      setErrorMessage("Please enter an agent name.");
      return;
    }

    setLoading(true);

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) {
        throw new Error(userError.message);
      }

      if (!user) {
        throw new Error("You must be logged in to create an agent.");
      }

      const { data: project, error: projectError } = await supabase
        .from("projects")
        .insert({
          user_id: user.id,
          name: name.trim(),
          description: description.trim() || null,
        })
        .select()
        .single();

      if (projectError) {
        throw new Error(projectError.message);
      }

      if (!project) {
        throw new Error("Failed to create the agent.");
      }

      const { error: promptError } = await supabase.from("prompts").insert({
        project_id: project.id,
        content:
          systemPrompt.trim() || "You are a helpful AI assistant.",
      });

      if (promptError) {
        await supabase.from("projects").delete().eq("id", project.id);
        throw new Error(promptError.message);
      }

      setName("");
      setDescription("");
      setSystemPrompt("");
      setOpen(false);
      toast.success(`Created "${project.name}".`);

      if (onCreated) {
        onCreated(project.id);
      }

      router.refresh();
    } catch (error) {
      logger.error("Error creating agent", error);

      if (error instanceof Error) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("Something went wrong while creating the agent.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (loading) return;
        setOpen(nextOpen);
        if (!nextOpen) {
          setErrorMessage("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" className="min-h-11 gap-2 px-4 text-sm">
          <Plus size={16} strokeWidth={1.75} />
          <span>{label}</span>
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-heading text-lg font-semibold">
            Create agent
          </DialogTitle>
          <DialogDescription>
            Give your agent a name, a short summary, and optional system instructions.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-1">
          <div className="space-y-1.5">
            <Label htmlFor="create-agent-name" className="text-sm">
              Agent name
            </Label>
            <Input
              id="create-agent-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Policy Handbook Assistant"
              disabled={loading}
              className="h-11 bg-background text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="create-agent-description" className="text-sm">
              Description
            </Label>
            <Input
              id="create-agent-description"
              type="text"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Helps me look up answers from uploaded policy and handbook files"
              disabled={loading}
              className="h-11 bg-background text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="create-agent-prompt" className="text-sm">
              System prompt
            </Label>
            <Textarea
              id="create-agent-prompt"
              value={systemPrompt}
              onChange={(event) => setSystemPrompt(event.target.value)}
              placeholder="You are a helpful assistant that answers from uploaded documents..."
              rows={5}
              disabled={loading}
              className="bg-background text-sm leading-relaxed"
            />
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive"
            >
              {errorMessage}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={loading}
            className="min-h-11 px-4 text-sm"
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleCreateAgent}
            disabled={loading}
            className="min-h-11 px-4 text-sm"
          >
            {loading ? "Creating..." : "Create agent"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
