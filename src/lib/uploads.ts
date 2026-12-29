import path from "node:path";
import { ApiError } from "./api";
import { MAX_UPLOAD_BYTES } from "./constants";
import { persistBuffer } from "./storage";

export type PreparedUpload = {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  ext: "pdf" | "jpg" | "png" | "webp";
  sizeBytes: number;
};

export type StoredDocumentInput = {
  storageKey: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
};

function makeFieldError(field: string, message: string) {
  return new ApiError(422, message, "VALIDATION_ERROR", { fieldErrors: { [field]: [message] } });
}

/** Detect the real file type from magic bytes — never trust client MIME headers or extensions. */
export function sniffFileType(buffer: Uint8Array): { mimeType: string; ext: PreparedUpload["ext"] } | null {
  const startsWith = (bytes: number[], offset = 0) =>
    bytes.every((byte, i) => buffer[offset + i] === byte);

  if (startsWith([0x25, 0x50, 0x44, 0x46, 0x2d])) {
    return { mimeType: "application/pdf", ext: "pdf" };
  }
  if (startsWith([0xff, 0xd8, 0xff])) {
    return { mimeType: "image/jpeg", ext: "jpg" };
  }
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { mimeType: "image/png", ext: "png" };
  }
  if (
    startsWith([0x52, 0x49, 0x46, 0x46]) &&
    buffer.length > 12 &&
    startsWith([0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return { mimeType: "image/webp", ext: "webp" };
  }
  return null;
}

export function sanitizeOriginalName(name: string, ext: string) {
  const base = path.basename(name || "").replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "").trim();
  const limited = base.slice(0, 160);
  return limited || `document.${ext}`;
}

export async function prepareUpload(
  input: unknown,
  options: { field?: string; label?: string; imagesOnly?: boolean } = {},
): Promise<PreparedUpload> {
  const field = options.field ?? "file";
  const label = options.label ?? "File";
  if (!(input instanceof File)) {
    throw makeFieldError(field, `${label} is required.`);
  }
  if (input.size === 0) {
    throw makeFieldError(field, `${label} is empty. Please choose another file.`);
  }
  if (input.size > MAX_UPLOAD_BYTES) {
    const mb = Math.round((MAX_UPLOAD_BYTES / (1024 * 1024)) * 10) / 10;
    throw makeFieldError(field, `${label} must be ${mb} MB or smaller.`);
  }
  const buffer = Buffer.from(await input.arrayBuffer());
  const detected = sniffFileType(buffer);
  if (!detected) {
    throw makeFieldError(field, `${label} must be a valid PDF, JPG, PNG or WEBP file.`);
  }
  if (options.imagesOnly && detected.mimeType === "application/pdf") {
    throw makeFieldError(field, `${label} must be an image (JPG, PNG or WEBP).`);
  }
  return {
    buffer,
    originalName: sanitizeOriginalName(input.name, detected.ext),
    mimeType: detected.mimeType,
    ext: detected.ext,
    sizeBytes: buffer.length,
  };
}

export async function storeUpload(prepared: PreparedUpload, keyPrefix?: string): Promise<StoredDocumentInput> {
  const storageKey = await persistBuffer(prepared.buffer, prepared.ext, keyPrefix);
  return {
    storageKey,
    originalName: prepared.originalName,
    mimeType: prepared.mimeType,
    sizeBytes: prepared.sizeBytes,
  };
}
