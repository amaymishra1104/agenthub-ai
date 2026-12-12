"use client";

import {
  useState,
} from "react";

import {
  Trash2,
  Loader2,
} from "lucide-react";
import { logger } from "@/lib/logger";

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
  const [
    isDeleting,
    setIsDeleting,
  ] = useState(false);

  const [
    showConfirmation,
    setShowConfirmation,
  ] = useState(false);

  const [
    error,
    setError,
  ] = useState("");

  async function handleDelete() {
    if (isDeleting) {
      return;
    }

    setIsDeleting(true);
    setError("");

    try {
      const response =
        await fetch(
          `/api/agents/${agentId}`,
          {
            method: "DELETE",
            headers: {
              "Content-Type":
                "application/json",
            },
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data?.error ||
            "Unable to delete agent."
        );
      }

      setShowConfirmation(
        false
      );

      if (onDeleted) {
        onDeleted();
      }

      // Refresh the server component
      // so the deleted agent disappears
      // from the dashboard.
      window.location.reload();
    } catch (error) {
      logger.error("Delete agent error", error);

      setError(
        error instanceof Error
          ? error.message
          : "Unable to delete agent."
      );

      setIsDeleting(false);
    }
  }

  return (
    <>
      {/* ====================================================
          DELETE BUTTON
      ==================================================== */}

      <button
        type="button"
        onClick={() => {
          setError("");
          setShowConfirmation(
            true
          );
        }}
        className="inline-flex items-center gap-2 rounded-md border border-destructive/30 bg-card px-4 py-2.5 text-sm font-medium text-destructive transition hover:border-destructive/50 hover:bg-destructive/10"
      >
        <Trash2
          size={16}
          strokeWidth={1.75}
        />

        Delete
      </button>

      {/* ====================================================
          CONFIRMATION MODAL
      ==================================================== */}

      {showConfirmation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/45 p-4 dark:bg-background/80">
          <div
            className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-2xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-agent-title"
          >
            {/* Header */}

            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-destructive/10 text-destructive">
                <Trash2
                  size={20}
                  strokeWidth={1.75}
                />
              </div>

              <div>
                <h2
                  id="delete-agent-title"
                  className="text-lg font-semibold text-foreground"
                >
                  Delete agent?
                </h2>

                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  This will permanently
                  delete{" "}
                  <span className="font-medium text-foreground">
                    {agentName}
                  </span>
                  , including its
                  conversations,
                  instructions,
                  and knowledge base.
                </p>
              </div>
            </div>

            {/* Warning */}

            <div className="mt-5 rounded-xl border border-destructive/20 bg-destructive/10 px-4 py-3">
              <p className="text-xs leading-5 text-destructive">
                This action cannot be
                undone.
              </p>
            </div>

            {/* Error */}

            {error && (
              <div className="mt-4 rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3">
                <p className="text-sm text-destructive">
                  {error}
                </p>
              </div>
            )}

            {/* Actions */}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={
                  isDeleting
                }
                onClick={() => {
                  setShowConfirmation(
                    false
                  );
                  setError("");
                }}
                className="rounded-md border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground transition hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={
                  isDeleting
                }
                onClick={
                  handleDelete
                }
                className="inline-flex items-center gap-2 rounded-md bg-destructive px-4 py-2.5 text-sm font-medium text-destructive-foreground transition hover:bg-destructive/90 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isDeleting ? (
                  <>
                    <Loader2
                      size={16}
                      strokeWidth={1.75}
                      className="animate-spin"
                    />

                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2
                      size={16}
                      strokeWidth={1.75}
                    />

                    Delete Agent
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}