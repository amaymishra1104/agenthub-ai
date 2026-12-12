import { describe, expect, it } from "vitest";
import {
  MAX_UPLOAD_BYTES,
  validateFileContent,
  validateUploadMetadata,
} from "@/lib/upload-validation";

describe("upload validators", () => {
  it("validates allowed extensions and size bounds", () => {
    expect(validateUploadMetadata("policy.pdf", 1024)).toEqual({
      valid: true,
      extension: ".pdf",
    });
    expect(validateUploadMetadata("notes.TXT", 500)).toEqual({
      valid: true,
      extension: ".txt",
    });
    expect(validateUploadMetadata("guide.md", 500)).toEqual({
      valid: true,
      extension: ".md",
    });

    expect(validateUploadMetadata("malware.exe", 500).valid).toBe(false);
    expect(validateUploadMetadata("empty.txt", 0).valid).toBe(false);
    expect(
      validateUploadMetadata("huge.pdf", MAX_UPLOAD_BYTES + 1).valid
    ).toBe(false);
  });

  it("verifies %PDF- magic bytes for PDF uploads", () => {
    const validPdf = Buffer.from("%PDF-1.7\n1 0 obj\n", "ascii");
    expect(validateFileContent(".pdf", validPdf)).toEqual({ valid: true });

    const spoofedPdf = Buffer.from("<html><script>alert(1)</script></html>", "utf8");
    const result = validateFileContent(".pdf", spoofedPdf);
    expect(result.valid).toBe(false);
  });

  it("rejects binary content in TXT and Markdown uploads", () => {
    const validTxt = Buffer.from("Return policy: 14 days.\n", "utf8");
    expect(validateFileContent(".txt", validTxt)).toEqual({ valid: true });

    const nulBinary = Buffer.from([0x48, 0x65, 0x00, 0x6c, 0x6f]);
    expect(validateFileContent(".txt", nulBinary).valid).toBe(false);

    const invalidUtf8 = Buffer.from([0xff, 0xfe, 0xfd]);
    expect(validateFileContent(".md", invalidUtf8).valid).toBe(false);
  });
});
