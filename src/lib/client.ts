"use client";

/**
 * Browser-side API helper. Normalises the server's error envelope
 * ({ error, code, details: { fieldErrors, formErrors } }) into a typed error
 * that forms can render inline.
 */

export class ApiClientError extends Error {
  status: number;
  code?: string;
  fieldErrors: Record<string, string[]>;
  formErrors: string[];

  constructor(
    message: string,
    options: {
      status?: number;
      code?: string;
      fieldErrors?: Record<string, string[]>;
      formErrors?: string[];
    } = {},
  ) {
    super(message);
    this.name = "ApiClientError";
    this.status = options.status ?? 0;
    this.code = options.code;
    this.fieldErrors = options.fieldErrors ?? {};
    this.formErrors = options.formErrors ?? [];
  }

  /** All messages, flattened, for a summary alert. */
  get allMessages(): string[] {
    const out: string[] = [...this.formErrors];
    for (const messages of Object.values(this.fieldErrors)) {
      for (const m of messages) if (m && !out.includes(m)) out.push(m);
    }
    if (out.length === 0) out.push(this.message);
    return out;
  }
}

export function errorFor(error: unknown, field: string): string | undefined {
  if (error instanceof ApiClientError) return error.fieldErrors[field]?.[0];
  return undefined;
}

interface RequestOptions {
  method?: string;
  json?: unknown;
  formData?: FormData;
  signal?: AbortSignal;
}

export async function apiRequest<T = unknown>(url: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", json, formData, signal } = options;
  const init: RequestInit = { method, signal, credentials: "same-origin", headers: { Accept: "application/json" } };
  if (json !== undefined) {
    init.headers = { ...init.headers, "Content-Type": "application/json" };
    init.body = JSON.stringify(json);
  } else if (formData) {
    init.body = formData;
  }

  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    if ((error as Error)?.name === "AbortError") throw error;
    throw new ApiClientError("Network error. Check your connection and try again.", { status: 0 });
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    if (response.ok) return undefined as T;
    throw new ApiClientError(`Unexpected response from the server (${response.status}).`, { status: response.status });
  }

  const body = (await response.json().catch(() => null)) as
    | (Record<string, unknown> & {
        error?: string;
        code?: string;
        fieldErrors?: Record<string, string[]>;
        formErrors?: string[];
        details?: { fieldErrors?: Record<string, string[]>; formErrors?: string[] };
      })
    | null;

  if (!response.ok) {
    const details = body?.details ?? {};
    throw new ApiClientError(body?.error ?? `Request failed (${response.status}).`, {
      status: response.status,
      code: body?.code,
      fieldErrors: body?.fieldErrors ?? details.fieldErrors ?? {},
      formErrors: body?.formErrors ?? details.formErrors ?? [],
    });
  }
  return body as T;
}

/** Split a comma / newline separated string into a clean list. */
export function splitList(value: string): string[] {
  return value
    .split(/[,\n]/)
    .map((part) => part.trim())
    .filter(Boolean);
}
