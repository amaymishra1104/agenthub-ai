"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { logger } from "@/lib/logger";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type DeleteAgentDialogProps = {
  agentId: string;
  agentName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
};

export function DeleteAgentDialog({
  agentId,
  agentName,
  open,
  onOpenChange,
  onDeleted,
}: DeleteAgentDialogProps) {
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState("");

  async function handleDelete() {
    if (isDeleting) {
      return;
    }

    setIsDeleting(true);
    setError("");

    try {
      const response = await fetch(`/api/agents/${agentId}`, {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error || "Unable to delete agent.");
      }

      onOpenChange(false);
      toast.success(`Deleted "${agentName}".`);

      if (onDeleted) {
        onDeleted();
      }

      router.refresh();
    } catch (err) {
      logger.error("Delete agent error", err);
      setError(
        err instanceof Error ? err.message : "Unable to delete agent."
      );
      setIsDeleting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (isDeleting) return;
        onOpenChange(nextOpen);
        if (!nextOpen) {
          setError("");
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-destructive/10 text-destructive">
              <Trash2 size={18} strokeWidth={1.75} />
            </div>
            <div>
              <DialogTitle className="font-heading text-base font-semibold">
                Delete agent?
              </DialogTitle>
              <DialogDescription className="mt-1 text-sm leading-relaxed">
                This will permanently delete{" "}
                <span className="font-medium text-foreground">
                  {agentName}
                </span>
                , including its conversations, instructions, and uploaded
                documents.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="rounded-md border border-destructive/20 bg-destructive/10 px-3.5 py-2.5 text-xs text-destructive">
          This action cannot be undone.
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
          >
            {error}
          </div>
        )}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={isDeleting}
            onClick={() => onOpenChange(false)}
            className="min-h-11 px-4 text-sm"
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={isDeleting}
            onClick={handleDelete}
            className="min-h-11 gap-2 bg-destructive px-4 text-sm text-destructive-foreground hover:bg-destructive/90"
          >
            {isDeleting ? (
              <>
                <Loader2 size={16} strokeWidth={1.75} className="animate-spin" />
                <span>Deleting...</span>
              </>
            ) : (
              <>
                <Trash2 size={16} strokeWidth={1.75} />
                <span>Delete agent</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type DeleteAgentButtonProps = {
  agentId: string;
  agentName: string;
  onDeleted?: () => void;
};

export default function DeleteAgentButton({
  agentId,
  agentName,
  onDeleted,
}: DeleteAgentButtonProps) {
  const [showConfirmation, setShowConfirmation] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => setShowConfirmation(true)}
        className="min-h-11 gap-2 border-destructive/30 text-sm text-destructive hover:border-destructive/50 hover:bg-destructive/10"
      >
        <Trash2 size={16} strokeWidth={1.75} />
        <span>Delete</span>
      </Button>

      <DeleteAgentDialog
        agentId={agentId}
        agentName={agentName}
        open={showConfirmation}
        onOpenChange={setShowConfirmation}
        onDeleted={onDeleted}
      />
    </>
  );
}
