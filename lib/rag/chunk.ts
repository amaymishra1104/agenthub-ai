import { CHUNK_SIZE, OVERLAP } from "./config";

export function splitTextIntoChunks(
  text: string,
  chunkSize = CHUNK_SIZE,
  overlap = OVERLAP
): string[] {
  const cleanedText = text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!cleanedText) {
    return [];
  }

  const chunks: string[] = [];

  let start = 0;

  while (start < cleanedText.length) {
    let end = Math.min(start + chunkSize, cleanedText.length);

    if (end < cleanedText.length) {
      const paragraphBreak = cleanedText.lastIndexOf("\n\n", end);
      const sentenceBreak = cleanedText.lastIndexOf(". ", end);
      const spaceBreak = cleanedText.lastIndexOf(" ", end);

      if (paragraphBreak > start + chunkSize * 0.6) {
        end = paragraphBreak;
      } else if (sentenceBreak > start + chunkSize * 0.6) {
        end = sentenceBreak + 1;
      } else if (spaceBreak > start + chunkSize * 0.6) {
        end = spaceBreak;
      }
    }

    const chunk = cleanedText.slice(start, end).trim();

    if (chunk) {
      chunks.push(chunk);
    }

    if (end >= cleanedText.length) {
      break;
    }

    start = Math.max(end - overlap, start + 1);
  }

  return chunks;
}
