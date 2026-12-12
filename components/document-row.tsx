import { File, FileCode2, FileText, RefreshCw, Trash2 } from "lucide-react";
import { formatFileSize } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { DocumentStatusStepper } from "@/components/document-status-stepper";

export type KnowledgeDocumentItem = {
  id: string;
  file_name: string;
  file_type: string | null;
  created_at: string;
  embedded?: boolean;
  chunk_count?: number;
  embedded_chunk_count?: number;
};

type DocumentRowProps = {
  document: KnowledgeDocumentItem;
  sizeBytes?: number;
  rowError?: string;
  isProcessing: boolean;
  isEmbedding: boolean;
  isDeleting: boolean;
  isBusy: boolean;
  fileTypeLabel: string;
  onProcess: (documentId: string) => void;
  onEmbed: (documentId: string) => void;
  onDeleteRequest: (document: KnowledgeDocumentItem) => void;
};

function FileTypeIcon({
  fileType,
  fileName,
}: {
  fileType: string | null;
  fileName: string;
}) {
  const normalizedName = fileName.toLowerCase();
  const normalizedType = (fileType || "").toLowerCase();

  if (normalizedType.includes("markdown") || normalizedName.endsWith(".md")) {
    return <FileCode2 size={18} strokeWidth={1.75} />;
  }

  if (
    normalizedType.includes("pdf") ||
    normalizedName.endsWith(".pdf") ||
    normalizedType.includes("text") ||
    normalizedName.endsWith(".txt")
  ) {
    return <FileText size={18} strokeWidth={1.75} />;
  }

  return <File size={18} strokeWidth={1.75} />;
}

export function DocumentRow({
  document,
  sizeBytes,
  rowError,
  isProcessing,
  isEmbedding,
  isDeleting,
  isBusy,
  fileTypeLabel,
  onProcess,
  onEmbed,
  onDeleteRequest,
}: DocumentRowProps) {
  const isEmbedded = document.embedded === true;
  const chunkCount = document.chunk_count ?? 0;
  const hasChunks = typeof document.chunk_count === "number" && chunkCount > 0;
  const embeddedChunkCount = document.embedded_chunk_count ?? chunkCount;

  const sizeOrChunkMetric =
    sizeBytes !== undefined ? formatFileSize(sizeBytes) : "—";

  return (
    <div className="rounded-xl border border-border bg-card p-4 transition hover:border-ring/40">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-muted text-foreground">
            <FileTypeIcon
              fileType={document.file_type}
              fileName={document.file_name}
            />
          </div>

          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">
              {document.file_name}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
              <span>{fileTypeLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono" title="File size">
                {sizeOrChunkMetric}
              </span>
              {hasChunks && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    <span className="font-mono">{embeddedChunkCount}</span>/
                    <span className="font-mono">{chunkCount}</span> chunks
                    embedded
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {!isEmbedded && !hasChunks && (
            <Button
              type="button"
              size="sm"
              disabled={isBusy}
              onClick={() => onProcess(document.id)}
              className="min-h-11 gap-1.5 px-3 text-xs"
            >
              {rowError && !isProcessing && (
                <RefreshCw size={13} strokeWidth={1.75} />
              )}
              <span>
                {isProcessing
                  ? "Processing..."
                  : rowError
                    ? "Retry processing"
                    : "Process document"}
              </span>
            </Button>
          )}

          {!isEmbedded && hasChunks && (
            <Button
              type="button"
              size="sm"
              disabled={isBusy}
              onClick={() => onEmbed(document.id)}
              className="min-h-11 gap-1.5 px-3 text-xs"
            >
              {rowError && !isEmbedding && (
                <RefreshCw size={13} strokeWidth={1.75} />
              )}
              <span>
                {isEmbedding
                  ? "Embedding..."
                  : rowError
                    ? "Retry embedding"
                    : "Generate embeddings"}
              </span>
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => onDeleteRequest(document)}
            aria-label={`Delete ${document.file_name}`}
            className="min-h-11 gap-1.5 border-destructive/30 px-3 text-xs text-destructive hover:border-destructive/50 hover:bg-destructive/10"
          >
            <Trash2 size={14} strokeWidth={1.75} />
            <span>{isDeleting ? "Deleting..." : "Delete"}</span>
          </Button>
        </div>
      </div>

      <div className="mt-4">
        <DocumentStatusStepper
          isProcessing={isProcessing}
          isEmbedding={isEmbedding}
          hasChunks={hasChunks}
          isEmbedded={isEmbedded}
          hasError={Boolean(rowError)}
        />
      </div>

      {rowError && (
        <div
          role="alert"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          <span>{rowError}</span>
        </div>
      )}
    </div>
  );
}
