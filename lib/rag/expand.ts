export function expandQuery(query: string): string {
  const lower = query.toLowerCase();

  const relatedTerms = new Set<string>();

  // E-commerce / customer support
  if (lower.includes("refund") || lower.includes("reimbursement")) {
    relatedTerms.add("return");
    relatedTerms.add("refund");
    relatedTerms.add("reimbursement");
    relatedTerms.add("return policy");
  }

  if (lower.includes("return")) {
    relatedTerms.add("refund");
    relatedTerms.add("return");
    relatedTerms.add("return policy");
  }

  if (lower.includes("shipping") || lower.includes("ship")) {
    relatedTerms.add("delivery");
    relatedTerms.add("shipping");
    relatedTerms.add("delivery policy");
  }

  if (lower.includes("delivery")) {
    relatedTerms.add("shipping");
    relatedTerms.add("delivery");
  }

  if (lower.includes("cancel") || lower.includes("cancellation")) {
    relatedTerms.add("cancellation");
    relatedTerms.add("cancel");
    relatedTerms.add("order cancellation");
  }

  if (lower.includes("price") || lower.includes("cost")) {
    relatedTerms.add("price");
    relatedTerms.add("cost");
    relatedTerms.add("pricing");
  }

  if (lower.includes("payment") || lower.includes("pay")) {
    relatedTerms.add("payment");
    relatedTerms.add("billing");
    relatedTerms.add("payment methods");
  }

  // Healthcare / medical
  if (lower.includes("doctor") || lower.includes("physician")) {
    relatedTerms.add("doctor");
    relatedTerms.add("physician");
    relatedTerms.add("medical professional");
  }

  if (
    lower.includes("medicine") ||
    lower.includes("medication") ||
    lower.includes("drug")
  ) {
    relatedTerms.add("medicine");
    relatedTerms.add("medication");
    relatedTerms.add("drug");
  }

  if (lower.includes("appointment") || lower.includes("booking")) {
    relatedTerms.add("appointment");
    relatedTerms.add("booking");
    relatedTerms.add("schedule");
  }

  if (lower.includes("symptom") || lower.includes("sign")) {
    relatedTerms.add("symptoms");
    relatedTerms.add("signs");
    relatedTerms.add("clinical symptoms");
  }

  if (lower.includes("treatment") || lower.includes("therapy")) {
    relatedTerms.add("treatment");
    relatedTerms.add("therapy");
    relatedTerms.add("management");
  }

  // General support terminology
  if (lower.includes("contact") || lower.includes("reach")) {
    relatedTerms.add("contact");
    relatedTerms.add("support");
    relatedTerms.add("customer service");
  }

  if (lower.includes("support") || lower.includes("help")) {
    relatedTerms.add("support");
    relatedTerms.add("customer service");
    relatedTerms.add("assistance");
  }

  if (relatedTerms.size === 0) {
    return query;
  }

  return `${query}. Related terminology: ${Array.from(relatedTerms).join(", ")}`;
}
