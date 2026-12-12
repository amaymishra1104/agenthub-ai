const SMALL_TALK_PHRASES = new Set([
  "hi",
  "hello",
  "hey",
  "heyy",
  "heyyy",
  "hi there",
  "hello there",
  "hey there",
  "thanks",
  "thank you",
  "thx",
  "ok",
  "okay",
  "bye",
  "goodbye",
  "who are you",
  "what can you do",
]);

export function isSmallTalk(message: string): boolean {
  const normalized = message
    .toLowerCase()
    .replace(/[!?.,'"]+/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!normalized) {
    return false;
  }

  return SMALL_TALK_PHRASES.has(normalized);
}
