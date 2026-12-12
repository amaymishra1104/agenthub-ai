import { z } from "zod";

export const uuidSchema = z.string().uuid("Invalid identifier format.");

export const chatRequestSchema = z.object({
  agentId: uuidSchema,
  conversationId: uuidSchema,
  message: z
    .string()
    .trim()
    .min(1, "Message is required.")
    .max(4000, "Message must be 4,000 characters or fewer."),
});

export const agentConfigSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Agent name is required.")
    .max(120, "Agent name must be 120 characters or fewer."),
  description: z
    .string()
    .max(1000, "Description must be 1,000 characters or fewer.")
    .optional()
    .nullable()
    .transform((val) => (typeof val === "string" ? val.trim() : "")),
  prompt: z
    .string()
    .trim()
    .min(1, "System instructions are required.")
    .max(10000, "System instructions must be 10,000 characters or fewer."),
});

export const createConversationSchema = z.object({
  agentId: uuidSchema,
});

export const documentIdBodySchema = z.object({
  documentId: uuidSchema,
});

export const knowledgeSearchSchema = z.object({
  projectId: uuidSchema,
  query: z
    .string()
    .trim()
    .min(1, "Query is required.")
    .max(4000, "Query must be 4,000 characters or fewer."),
});
