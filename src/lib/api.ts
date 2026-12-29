import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { ZodError, type ZodTypeAny, type z } from "zod";

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function jsonOk<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function jsonError(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json(
      { error: error.message, code: error.code, details: error.details },
      { status: error.status },
    );
  }
  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        error: "Please check the highlighted fields and try again.",
        code: "VALIDATION_ERROR",
        fieldErrors: error.flatten().fieldErrors,
        formErrors: error.flatten().formErrors,
      },
      { status: 422 },
    );
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      const target = Array.isArray(error.meta?.target) ? (error.meta?.target as string[]).join(", ") : "record";
      return NextResponse.json(
        {
          error: `A record with this ${target} already exists. Please check for duplicates.`,
          code: "DUPLICATE_RECORD",
        },
        { status: 409 },
      );
    }
    if (error.code === "P2025") {
      return NextResponse.json({ error: "The requested record was not found.", code: "NOT_FOUND" }, { status: 404 });
    }
  }
  if (error instanceof SyntaxError) {
    return NextResponse.json({ error: "Invalid request body.", code: "BAD_REQUEST" }, { status: 400 });
  }
  console.error("[api] Unhandled error:", error);
  return NextResponse.json(
    { error: "Something went wrong on our side. Please try again.", code: "INTERNAL_ERROR" },
    { status: 500 },
  );
}

export async function parseJson<T extends ZodTypeAny>(
  request: Request,
  schema: T,
): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new ApiError(400, "Request body must be valid JSON.", "INVALID_JSON");
  }
  return schema.parse(raw);
}

export function flattenFieldErrors(error: unknown): Record<string, string[]> {
  if (error instanceof ApiError && error.details && typeof error.details === "object") {
    const flat = (error.details as { fieldErrors?: Record<string, string[]> }).fieldErrors;
    if (flat) return flat;
  }
  if (error instanceof ZodError) return error.flatten().fieldErrors as Record<string, string[]>;
  return {};
}

/** Extracts a clean client error message from an API response payload. */
export function apiErrorMessage(payload: unknown, fallback = "Request failed. Please try again.") {
  if (payload && typeof payload === "object" && "error" in payload) {
    const err = (payload as { error?: unknown }).error;
    if (typeof err === "string") return err;
  }
  return fallback;
}
