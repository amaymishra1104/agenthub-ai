"use client";

import {
  ChangeEvent,
  DragEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { FileUp, FolderOpen, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { logger } from "@/lib/logger";
import {
  DocumentRow,
  type KnowledgeDocumentItem,
} from "@/components/document-row";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type KnowledgeBaseProps = {
  agentId: string;
};

type UploadedDocument = KnowledgeDocumentItem;

export default function KnowledgeBase({ agentId }: KnowledgeBaseProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [processingDocumentId, setProcessingDocumentId] = useState<
    string | null
  >(null);

  const [embeddingDocumentId, setEmbeddingDocumentId] = useState<string | null>(
    null
  );

  const [deletingDocumentId, setDeletingDocumentId] = useState<string | null>(
    null
  );

  const [deleteConfirmTarget, setDeleteConfirmTarget] =
    useState<UploadedDocument | null>(null);

  const [documents, setDocuments] = useState<UploadedDocument[]>([]);
  const [fileSizesById, setFileSizesById] = useState<Record<string, number>>(
    {}
  );
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // =========================================================
  // LOAD DOCUMENTS
  // =========================================================

  const loadDocuments = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/knowledge/documents?agentId=${encodeURIComponent(agentId)}`,
        {
          method: "GET",
          cache: "no-store",
        }
      );

      const text = await response.text();

      if (!response.ok) {
        logger.error("Documents API error", undefined, {
          status: response.status,
        });

        throw new Error(
          `Unable to load documents. Status ${response.status}.`
        );
      }

      setError("");

      if (!text.trim()) {
        setDocuments([]);
        return;
      }

      let data: {
        documents?: UploadedDocument[];
        error?: string;
      };

      try {
        data = JSON.parse(text);
      } catch {
        logger.error("Documents API returned invalid JSON");

        throw new Error("The documents API returned an invalid response.");
      }

      if (!Array.isArray(data.documents)) {
        setDocuments([]);
        return;
      }

      setDocuments(data.documents);
    } catch (error) {
      logger.error("Failed to load documents", error);

      setError(
        error instanceof Error
          ? error.message
          : "Unable to load knowledge documents."
      );
    }
  }, [agentId]);

  // =========================================================
  // LOAD DOCUMENTS WHEN AGENT CHANGES
  // =========================================================

  useEffect(() => {
    async function fetchDocuments() {
      await loadDocuments();
    }

    fetchDocuments();
  }, [loadDocuments]);

  // =========================================================
  // UPLOAD DOCUMENT
  // =========================================================

  async function uploadAndProcessFile(file: File) {
    setError("");
    setMessage("");

    const allowedTypes = [
      "application/pdf",
      "text/plain",
      "text/markdown",
    ];

    const allowedExtensions = [".pdf", ".txt", ".md"];
    const fileName = file.name.toLowerCase();

    const validType = allowedTypes.includes(file.type);
    const validExtension = allowedExtensions.some((extension) =>
      fileName.endsWith(extension)
    );

    if (!validType && !validExtension) {
      const msg = "Please upload a PDF, TXT, or Markdown file.";
      setError(msg);
      toast.error(msg);
      return;
    }

    const maxSize = 10 * 1024 * 1024;

    if (file.size > maxSize) {
      const msg = "File size must be 10 MB or smaller.";
      setError(msg);
      toast.error(msg);
      return;
    }

    try {
      setUploading(true);
      setMessage("Uploading document...");

      // =====================================================
      // STEP 1 — UPLOAD
      // =====================================================

      const formData = new FormData();
      formData.append("file", file);
      formData.append("agentId", agentId);

      const uploadResponse = await fetch("/api/knowledge/upload", {
        method: "POST",
        body: formData,
      });

      const uploadText = await uploadResponse.text();

      let uploadData: {
        document?: UploadedDocument;
        error?: string;
      };

      try {
        uploadData = JSON.parse(uploadText);
      } catch {
        logger.error("Upload API returned invalid JSON");

        throw new Error("The upload API returned an invalid response.");
      }

      if (!uploadResponse.ok) {
        throw new Error(
          uploadData.error ||
            `Upload failed with status ${uploadResponse.status}.`
        );
      }

      if (
        !uploadData.document ||
        typeof uploadData.document.id !== "string"
      ) {
        throw new Error(
          "Upload succeeded, but the API did not return a valid document."
        );
      }

      const uploadedDocument = uploadData.document;

      setFileSizesById((current) => ({
        ...current,
        [uploadedDocument.id]: file.size,
      }));

      setDocuments((current) => [
        {
          ...uploadedDocument,
          embedded: false,
          chunk_count: 0,
          embedded_chunk_count: 0,
        },
        ...current.filter((document) => document.id !== uploadedDocument.id),
      ]);

      // =====================================================
      // STEP 2 — PROCESS DOCUMENT
      // =====================================================

      setMessage("Upload complete. Processing document...");

      const processResponse = await fetch("/api/knowledge/process", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          documentId: uploadedDocument.id,
        }),
      });

      const processText = await processResponse.text();

      let processData: {
        chunkCount?: number;
        error?: string;
      };

      try {
        processData = JSON.parse(processText);
      } catch {
        logger.error("Process API returned invalid JSON");

        throw new Error(
          "The document processing API returned an invalid response."
        );
      }

      if (!processResponse.ok) {
        throw new Error(
          processData.error ||
            `Document processing failed with status ${processResponse.status}.`
        );
      }

      const chunkCount =
        typeof processData.chunkCount === "number" ? processData.chunkCount : 0;

      if (chunkCount === 0) {
        throw new Error(
          "Document processing completed but no knowledge chunks were created."
        );
      }

      setDocuments((current) =>
        current.map((document) =>
          document.id === uploadedDocument.id
            ? {
                ...document,
                embedded: false,
                chunk_count: chunkCount,
                embedded_chunk_count: 0,
              }
            : document
        )
      );

      const successMsg = `Document processed (${chunkCount} ${
        chunkCount === 1 ? "chunk" : "chunks"
      }). Generate embeddings to make it searchable.`;
      setMessage(successMsg);
      toast.success("Document uploaded and chunked.");

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (error) {
      logger.error("Knowledge upload/process error", error);

      const errMsg =
        error instanceof Error
          ? error.message
          : "Something went wrong while uploading the document.";
      setError(errMsg);
      setMessage("");
      toast.error(errMsg);
    } finally {
      setUploading(false);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    await uploadAndProcessFile(file);
    event.target.value = "";
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsDragging(false);

    if (isBusy) {
      return;
    }

    const file = event.dataTransfer.files?.[0];
    if (!file) {
      return;
    }

    await uploadAndProcessFile(file);
  }

  // =========================================================
  // PROCESS EXISTING DOCUMENT
  // =========================================================

  async function handleProcessDocument(documentId: string) {
    try {
      setError("");
      setMessage("");
      setRowErrors((current) => {
        const next = { ...current };
        delete next[documentId];
        return next;
      });

      setProcessingDocumentId(documentId);
      setMessage("Processing document and creating knowledge chunks...");

      const response = await fetch("/api/knowledge/process", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          documentId,
        }),
      });

      const text = await response.text();

      let data: {
        chunkCount?: number;
        error?: string;
      };

      try {
        data = JSON.parse(text);
      } catch {
        logger.error("Process API returned invalid response");

        throw new Error(
          "The document processing API returned an invalid response."
        );
      }

      if (!response.ok) {
        throw new Error(
          data.error ||
            `Document processing failed with status ${response.status}.`
        );
      }

      const chunkCount =
        typeof data.chunkCount === "number" ? data.chunkCount : 0;

      if (chunkCount === 0) {
        throw new Error(
          "Document was processed but no knowledge chunks were created."
        );
      }

      setDocuments((current) =>
        current.map((document) =>
          document.id === documentId
            ? {
                ...document,
                embedded: false,
                chunk_count: chunkCount,
                embedded_chunk_count: 0,
              }
            : document
        )
      );

      setMessage(
        `Document processed successfully. Created ${chunkCount} ${
          chunkCount === 1 ? "knowledge chunk" : "knowledge chunks"
        }. You can now generate embeddings.`
      );
      toast.success("Document chunked.");
    } catch (error) {
      logger.error("Document processing error", error);

      const errMsg =
        error instanceof Error
          ? error.message
          : "Something went wrong while processing the document.";
      setRowErrors((current) => ({ ...current, [documentId]: errMsg }));
      setError(errMsg);
      setMessage("");
      toast.error(errMsg);
    } finally {
      setProcessingDocumentId(null);
    }
  }

  // =========================================================
  // GENERATE EMBEDDINGS
  // =========================================================

  async function handleGenerateEmbeddings(documentId: string) {
    try {
      setError("");
      setMessage("");
      setRowErrors((current) => {
        const next = { ...current };
        delete next[documentId];
        return next;
      });

      setEmbeddingDocumentId(documentId);
      setMessage(
        "Generating embeddings... The first run may take a moment while the local model loads."
      );

      const response = await fetch("/api/knowledge/embed", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          documentId,
        }),
      });

      const text = await response.text();

      let data: {
        embeddedCount?: number;
        error?: string;
      };

      try {
        data = JSON.parse(text);
      } catch {
        logger.error("Embedding API returned invalid JSON");

        throw new Error("The embedding API returned an invalid response.");
      }

      if (!response.ok) {
        throw new Error(
          data.error ||
            `Embedding generation failed with status ${response.status}.`
        );
      }

      const embeddedCount =
        typeof data.embeddedCount === "number" ? data.embeddedCount : 0;

      if (embeddedCount === 0) {
        throw new Error(
          "Embedding generation completed but no embeddings were created."
        );
      }

      setDocuments((current) =>
        current.map((document) =>
          document.id === documentId
            ? {
                ...document,
                embedded: true,
                embedded_chunk_count: embeddedCount,
              }
            : document
        )
      );

      setMessage(
        `Embeddings ready for ${embeddedCount} ${
          embeddedCount === 1 ? "chunk" : "chunks"
        }. This document is searchable in chat.`
      );
      toast.success("Document ready for chat.");
    } catch (error) {
      logger.error("Embedding generation error", error);

      const errMsg =
        error instanceof Error
          ? error.message
          : "Something went wrong while generating embeddings.";
      setRowErrors((current) => ({ ...current, [documentId]: errMsg }));
      setError(errMsg);
      setMessage("");
      toast.error(errMsg);
    } finally {
      setEmbeddingDocumentId(null);
    }
  }

  // =========================================================
  // DELETE DOCUMENT
  // =========================================================

  async function handleDeleteDocument(document: UploadedDocument) {
    try {
      setError("");
      setMessage("");
      setDeletingDocumentId(document.id);

      const response = await fetch(
        `/api/knowledge/documents?documentId=${encodeURIComponent(document.id)}`,
        {
          method: "DELETE",
        }
      );

      const text = await response.text();

      let data: {
        error?: string;
        message?: string;
      } = {};

      if (text.trim()) {
        try {
          data = JSON.parse(text);
        } catch {
          logger.error("Delete API returned invalid JSON");
        }
      }

      if (!response.ok) {
        throw new Error(
          data.error ||
            `Document deletion failed with status ${response.status}.`
        );
      }

      setDocuments((current) =>
        current.filter((item) => item.id !== document.id)
      );

      setDeleteConfirmTarget(null);
      setMessage(`"${document.file_name}" was deleted.`);
      toast.success(`Deleted "${document.file_name}".`);
    } catch (error) {
      logger.error("Document deletion error", error);

      const errMsg =
        error instanceof Error
          ? error.message
          : "Something went wrong while deleting the document.";
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setDeletingDocumentId(null);
    }
  }

  // =========================================================
  // HELPERS
  // =========================================================

  const isBusy =
    uploading ||
    processingDocumentId !== null ||
    embeddingDocumentId !== null ||
    deletingDocumentId !== null;

  function openFilePicker() {
    if (isBusy) {
      return;
    }

    fileInputRef.current?.click();
  }

  function getFileTypeLabel(fileType: string | null) {
    if (!fileType) {
      return "Document";
    }

    if (fileType.includes("pdf")) {
      return "PDF";
    }

    if (fileType.includes("markdown")) {
      return "Markdown";
    }

    if (fileType.includes("text")) {
      return "Plain text";
    }

    return fileType;
  }

  // =========================================================
  // UI
  // =========================================================

  return (
    <section className="space-y-6 rounded-xl border border-border bg-card p-6 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-heading text-lg font-semibold text-foreground">
            Knowledge documents
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Upload files this agent will search when answering questions.
          </p>
        </div>

        {documents.length > 0 && (
          <span className="rounded-md border border-border bg-muted px-2.5 py-1 font-mono text-xs text-muted-foreground">
            {documents.length}{" "}
            {documents.length === 1 ? "file" : "files"}
          </span>
        )}
      </div>

      {/* Drag and drop upload zone */}
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!isBusy) {
            setIsDragging(true);
          }
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
      >
        <button
          type="button"
          onClick={openFilePicker}
          disabled={isBusy}
          className={cn(
            "flex min-h-[156px] w-full flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition disabled:cursor-not-allowed disabled:opacity-50",
            isDragging
              ? "border-primary bg-primary/5"
              : "border-input bg-background/60 hover:border-ring hover:bg-muted/40"
          )}
        >
          <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-muted text-foreground">
            {uploading ? (
              <Loader2 size={20} strokeWidth={1.75} className="animate-spin" />
            ) : (
              <FileUp size={20} strokeWidth={1.75} />
            )}
          </span>

          <p className="mt-3 text-sm font-medium text-foreground">
            {uploading
              ? "Uploading and chunking document..."
              : "Drop a file here or click to upload"}
          </p>

          <p className="mt-1 text-xs text-muted-foreground">
            Accepted formats: <span className="font-mono">.pdf</span>,{" "}
            <span className="font-mono">.txt</span>,{" "}
            <span className="font-mono">.md</span> · Max{" "}
            <span className="font-mono">10 MB</span>
          </p>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
          onChange={handleFileChange}
          disabled={isBusy}
          className="sr-only"
          aria-label="Choose document to upload"
        />
      </div>

      {/* Status messages */}
      <div aria-live="polite" className="space-y-2">
        {message && (
          <div
            role="status"
            className="rounded-md border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary"
          >
            {message}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
          >
            {error}
          </div>
        )}
      </div>

      {/* Document list */}
      <div className="space-y-3">
        <h3 className="text-sm font-medium text-foreground">Uploaded files</h3>

        {documents.length === 0 ? (
          <div className="rounded-xl border border-border bg-muted/30 px-6 py-10 text-center">
            <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <FolderOpen size={18} strokeWidth={1.75} />
            </span>
            <p className="mt-3 text-sm font-medium text-foreground">
              No documents uploaded yet
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
              Upload a PDF handbook, TXT notes, or Markdown documentation file
              above so your agent can retrieve facts from it.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {documents.map((document) => (
              <DocumentRow
                key={document.id}
                document={document}
                sizeBytes={fileSizesById[document.id]}
                rowError={rowErrors[document.id]}
                isProcessing={processingDocumentId === document.id}
                isEmbedding={embeddingDocumentId === document.id}
                isDeleting={deletingDocumentId === document.id}
                isBusy={isBusy}
                fileTypeLabel={getFileTypeLabel(document.file_type)}
                onProcess={handleProcessDocument}
                onEmbed={handleGenerateEmbeddings}
                onDeleteRequest={setDeleteConfirmTarget}
              />
            ))}
          </div>
        )}
      </div>

      {/* Delete confirmation dialog */}
      <Dialog
        open={Boolean(deleteConfirmTarget)}
        onOpenChange={(open) => {
          if (deletingDocumentId) return;
          if (!open) setDeleteConfirmTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-destructive/10 text-destructive">
                <Trash2 size={18} strokeWidth={1.75} />
              </span>
              <div>
                <DialogTitle className="font-heading text-base font-semibold">
                  Delete document?
                </DialogTitle>
                <DialogDescription className="mt-1 text-sm leading-relaxed">
                  This permanently removes{" "}
                  <span className="font-medium text-foreground">
                    {deleteConfirmTarget?.file_name}
                  </span>
                  , its stored file, knowledge chunks, and vector embeddings.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={Boolean(deletingDocumentId)}
              onClick={() => setDeleteConfirmTarget(null)}
              className="min-h-11 px-4 text-sm"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={Boolean(deletingDocumentId)}
              onClick={() => {
                if (deleteConfirmTarget) {
                  void handleDeleteDocument(deleteConfirmTarget);
                }
              }}
              className="min-h-11 gap-2 bg-destructive px-4 text-sm text-destructive-foreground hover:bg-destructive/90"
            >
              {deletingDocumentId ? (
                <>
                  <Loader2
                    size={15}
                    strokeWidth={1.75}
                    className="animate-spin"
                  />
                  <span>Deleting...</span>
                </>
              ) : (
                <>
                  <Trash2 size={15} strokeWidth={1.75} />
                  <span>Delete file</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
