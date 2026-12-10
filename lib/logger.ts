const isProduction = process.env.NODE_ENV === "production";

const SENSITIVE_KEYS = new Set([
  "body",
  "content",
  "document",
  "documenttext",
  "key",
  "apikey",
  "password",
  "prompt",
  "query",
  "secret",
  "token",
  "authorization",
  "cookie",
]);

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) {
    return undefined;
  }

  const sanitized: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(meta)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      sanitized[key] = "[REDACTED]";
    } else if (typeof value === "string" && value.length > 200) {
      sanitized[key] = `${value.slice(0, 200)}…`;
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized;
}

function formatError(error: unknown): Record<string, unknown> | undefined {
  if (error === undefined || error === null) {
    return undefined;
  }

  if (error instanceof Error) {
    const info: Record<string, unknown> = {
      name: error.name,
      message: error.message,
    };

    if ("code" in error && typeof (error as { code?: unknown }).code === "string") {
      info.code = (error as { code: string }).code;
    }

    return info;
  }

  if (typeof error === "object") {
    const record = error as Record<string, unknown>;
    const info: Record<string, unknown> = {};

    if (typeof record.message === "string") {
      info.message = record.message;
    }
    if (typeof record.code === "string") {
      info.code = record.code;
    }
    if (typeof record.status === "number") {
      info.status = record.status;
    }

    return Object.keys(info).length > 0 ? info : { message: "Unknown error object" };
  }

  return { message: String(error) };
}

export const logger = {
  debug(message: string, meta?: Record<string, unknown>): void {
    if (isProduction) {
      return;
    }

    const safeMeta = sanitizeMeta(meta);
    if (safeMeta && Object.keys(safeMeta).length > 0) {
      console.debug(message, safeMeta);
    } else {
      console.debug(message);
    }
  },

  warn(message: string, meta?: Record<string, unknown>): void {
    if (isProduction) {
      return;
    }

    const safeMeta = sanitizeMeta(meta);
    if (safeMeta && Object.keys(safeMeta).length > 0) {
      console.warn(message, safeMeta);
    } else {
      console.warn(message);
    }
  },

  error(message: string, error?: unknown, meta?: Record<string, unknown>): void {
    const errorInfo = formatError(error);
    const safeMeta = sanitizeMeta(meta);
    const payload: Record<string, unknown> = {};

    if (errorInfo) {
      payload.error = errorInfo;
    }
    if (safeMeta && Object.keys(safeMeta).length > 0) {
      payload.meta = safeMeta;
    }

    if (Object.keys(payload).length > 0) {
      console.error(message, payload);
    } else {
      console.error(message);
    }
  },
};
