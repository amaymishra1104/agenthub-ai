import { describe, expect, it } from "vitest";
import { expandQuery } from "@/lib/rag/expand";

describe("expandQuery", () => {
  it("expands known e-commerce, medical, and support terms", () => {
    const refund = expandQuery("What is your refund policy?");
    expect(refund).toContain("Related terminology:");
    expect(refund).toContain("return");
    expect(refund).toContain("return policy");

    const shipping = expandQuery("How fast is shipping?");
    expect(shipping).toContain("delivery");

    const doctor = expandQuery("Can I speak to a doctor?");
    expect(doctor).toContain("physician");
    expect(doctor).toContain("medical professional");

    const contact = expandQuery("How can I contact you?");
    expect(contact).toContain("customer service");
  });

  it("returns the original query unchanged when no dictionary term matches", () => {
    const query = "What is the CEO favorite color?";
    expect(expandQuery(query)).toBe(query);
  });
});
