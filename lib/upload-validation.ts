export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_EXTRACTED_CHARS = 500_000;
export const MAX_CHUNKS_PER_DOCUMENT = 500;
export const ALLOWED_EXTENSIONS = [".pdf", ".txt", ".md"] as const;

export type AllowedExtension = (typeof ALLOWED_EXTENSIONS)[number];

export type ValidationOutcome =
  | { valid: true; extension: AllowedExtension }
  | { valid: false; error: string };

export function getAllowedExtension(fileName: string): AllowedExtension | null {
  const normalized = fileName.trim().toLowerCase();
  for (const ext of ALLOWED_EXTENSIONS) {
    if (normalized.endsWith(ext)) {
      return ext;
    }
  }
  return null;
}

export function validateUploadMetadata(
  fileName: string,
  fileSize: number
): ValidationOutcome {
  if (!fileName || !fileName.trim()) {
    return { valid: false, error: "File name is required." };
  }

  const extension = getAllowedExtension(fileName);
  if (!extension) {
    return {
      valid: false,
      error: "Only PDF, TXT, and Markdown files are supported.",
    };
  }

  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    return { valid: false, error: "Uploaded file is empty." };
  }

  if (fileSize > MAX_UPLOAD_BYTES) {
    return { valid: false, error: "File size must be 10 MB or smaller." };
  }

  return { valid: true, extension };
}

export function hasPdfMagicBytes(buffer: Uint8Array): boolean {
  if (buffer.length < 5) {
    return false;
  }
  // "%PDF-"
  return (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  );
}

export function isLikelyBinaryContent(buffer: Uint8Array): boolean {
  if (buffer.length === 0) {
    return false;
  }

  const sampleLength = Math.min(buffer.length, 8192);
  let suspiciousControlCount = 0;

  for (let i = 0; i < sampleLength; i++) {
    const byte = buffer[i];
    if (byte === 0x00) {
      return true;
    }
    // Control chars other than tab (0x09), LF (0x0A), FF (0x0C), CR (0x0D)
    if (byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0c && byte !== 0x0d) {
      suspiciousControlCount++;
    }
  }

  if (suspiciousControlCount / sampleLength > 0.05) {
    return true;
  }

  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    decoder.decode(buffer);
  } catch {
    return true;
  }

  return false;
}

export function validateFileContent(
  extension: AllowedExtension,
  buffer: Uint8Array
): { valid: true } | { valid: false; error: string } {
  if (buffer.length === 0) {
    return { valid: false, error: "Uploaded file is empty." };
  }

  if (extension === ".pdf") {
    if (!hasPdfMagicBytes(buffer)) {
      return {
        valid: false,
        error: "Invalid PDF file. File header does not match %PDF-.",
      };
    }
    return { valid: true };
  }

  if (isLikelyBinaryContent(buffer)) {
    return {
      valid: false,
      error: "Text and Markdown files must contain valid UTF-8 text without binary content.",
    };
  }

  return { valid: true };
}
