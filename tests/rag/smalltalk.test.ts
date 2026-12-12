import { describe, expect, it } from "vitest";
import { isSmallTalk } from "@/lib/rag/smalltalk";

describe("isSmallTalk", () => {
  it("matches greetings and pure small talk with punctuation/casing", () => {
    const positive = [
      "hi",
      "Hello!",
      "hey",
      "Heyy!!",
      "thanks",
      "Thank you.",
      "ok",
      "Bye!",
      "Who are you?",
      "What can you do?",
    ];

    for (const msg of positive) {
      expect(isSmallTalk(msg)).toBe(true);
    }
  });

  it("does not match real product or policy questions", () => {
    const negative = [
      "hi, what is your return policy?",
      "thanks for helping, how do I get a refund?",
      "what is the price of the pro plan?",
      "who are you and what products do you sell?",
      "ok where can I track my shipping?",
      "",
    ];

    for (const msg of negative) {
      expect(isSmallTalk(msg)).toBe(false);
    }
  });
});
