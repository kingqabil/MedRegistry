import { randomUUID } from "node:crypto";
import { access, mkdir, readFile, rm, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { S3Client } from "@aws-sdk/client-s3";

/**
 * Secure file storage with three interchangeable drivers selected by environment:
 *
 * - `local`       (default) — private directory on disk (`UPLOAD_DIR`, outside
 *                 `public/`). Files can only be read through authenticated
 *                 routes such as /api/documents/[id].
 * - `vercel-blob` — Vercel Blob with `access: "private"`. Reads go through the
 *                 SDK with the store token, so blobs are never publicly
 *                 reachable by URL.
 * - `s3`          — any S3-compatible object store (Cloudflare R2, Backblaze B2,
 *                 AWS S3, MinIO, Supabase Storage, ...). Buckets stay private;
 *                 no public ACLs or presigned URLs are ever created.
 *
 * Every driver uses the same storage-key contract: server-generated keys
 * (`<prefix>/<uuid>.<ext>`) validated against `KEY_PATTERN`, with no paths,
 * URLs or user-controlled segments. Callers only ever see the storage key;
 * the driver is an implementation detail of this module.
 */

export type StorageDriverName = "local" | "vercel-blob" | "s3";

type S3Settings = {
  bucket: string;
  region: string;
  endpoint?: string;
  forcePathStyle: boolean;
  accessKeyId: string;
  secretAccessKey: string;
};

const DRIVER_ALIASES: Record<string, StorageDriverName> = {
  local: "local",
  disk: "local",
  filesystem: "local",
  "vercel-blob": "vercel-blob",
  vercel: "vercel-blob",
  blob: "vercel-blob",
  "vercel_blob": "vercel-blob",
  s3: "s3",
  r2: "s3",
  "s3-compatible": "s3",
};

/**
 * Resolve the active storage driver.
 *
 * `STORAGE_DRIVER` wins when set. When it is unset and the Vercel Blob
 * integration has injected its store variables (`BLOB_READ_WRITE_TOKEN` or
 * `BLOB_STORE_ID`), `vercel-blob` is selected automatically so a connected
 * Blob store works on Vercel without extra configuration. Otherwise `local`.
 */
export function storageDriver(): StorageDriverName {
  const raw = process.env.STORAGE_DRIVER?.trim().toLowerCase();
  let driver: StorageDriverName;
  if (!raw) {
    driver = process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID ? "vercel-blob" : "local";
  } else {
    const resolved = DRIVER_ALIASES[raw];
    if (!resolved) {
      throw new Error(`Unsupported STORAGE_DRIVER "${raw}". Use "local", "vercel-blob" or "s3".`);
    }
    driver = resolved;
  }
  if (driver === "local" && process.env.VERCEL) {
    throw new Error(
      "Local disk storage is not persistent on Vercel. Connect a Vercel Blob store (which enables the vercel-blob driver automatically) " +
        'or set STORAGE_DRIVER="s3" with the S3_* variables. See docs/DEPLOYMENT.md.',
    );
  }
  return driver;
}

// ─── Keys and content types ──────────────────────────────────────────────────

const KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9/_.-]*$/;
const PREFIX_PATTERN = /^[A-Za-z0-9][A-Za-z0-9/_-]*$/;

function assertStorageKey(storageKey: string) {
  if (!KEY_PATTERN.test(storageKey) || storageKey.includes("..") || storageKey.includes("//")) {
    throw new Error("Invalid storage key.");
  }
}

const CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function contentTypeForKey(storageKey: string) {
  const ext = storageKey.split(".").pop()?.toLowerCase() ?? "";
  return CONTENT_TYPES[ext] ?? "application/octet-stream";
}

function buildStorageKey(ext: string, keyPrefix?: string) {
  const now = new Date();
  const folder = (
    keyPrefix ?? `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`
  ).replace(/\/+$/, "");
  const storageKey = `${folder}/${randomUUID()}.${ext}`;
  assertStorageKey(storageKey);
  return storageKey;
}

function notFoundError() {
  return Object.assign(new Error("Stored file not found."), { code: "ENOENT" });
}

// ─── Local disk driver ───────────────────────────────────────────────────────

export function uploadRoot() {
  return path.resolve(process.cwd(), process.env.UPLOAD_DIR || "storage/uploads");
}

export function resolveStoragePath(storageKey: string) {
  assertStorageKey(storageKey);
  const root = uploadRoot();
  const full = path.resolve(root, storageKey);
  if (!full.startsWith(root + path.sep)) {
    throw new Error("Storage key escapes the upload directory.");
  }
  return full;
}

// ─── S3-compatible driver ────────────────────────────────────────────────────

let s3Cache: { signature: string; client: S3Client; bucket: string } | null = null;

function requiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable ${name} (required when STORAGE_DRIVER="s3").`);
  }
  return value;
}

function envFlag(value: string | undefined, fallback: boolean) {
  if (value === undefined || value.trim() === "") return fallback;
  return /^(1|true|yes|on)$/i.test(value.trim());
}

function readS3Settings(): S3Settings {
  const endpoint = process.env.S3_ENDPOINT?.trim().replace(/\/+$/, "") || undefined;
  return {
    bucket: requiredEnv("S3_BUCKET"),
    region: process.env.S3_REGION?.trim() || "auto",
    endpoint,
    forcePathStyle: envFlag(process.env.S3_FORCE_PATH_STYLE, Boolean(endpoint)),
    accessKeyId: requiredEnv("S3_ACCESS_KEY_ID"),
    secretAccessKey: requiredEnv("S3_SECRET_ACCESS_KEY"),
  };
}

/** Lazily create (and cache) the S3 client so the SDK is only loaded when used. */
async function getS3(): Promise<{ client: S3Client; bucket: string }> {
  const settings = readS3Settings();
  const signature = JSON.stringify([settings.region, settings.endpoint, settings.forcePathStyle, settings.accessKeyId, settings.secretAccessKey, settings.bucket]);
  if (s3Cache?.signature !== signature) {
    s3Cache?.client.destroy();
    const { S3Client: S3ClientImpl } = await import("@aws-sdk/client-s3");
    s3Cache = {
      signature,
      bucket: settings.bucket,
      client: new S3ClientImpl({
        region: settings.region,
        endpoint: settings.endpoint,
        forcePathStyle: settings.forcePathStyle,
        credentials: { accessKeyId: settings.accessKeyId, secretAccessKey: settings.secretAccessKey },
      }),
    };
  }
  return { client: s3Cache.client, bucket: s3Cache.bucket };
}

// ─── Public interface (driver-agnostic) ──────────────────────────────────────

export async function persistBuffer(
  buffer: Buffer,
  ext: string,
  keyPrefix?: string,
): Promise<string> {
  const driver = storageDriver();
  const storageKey = buildStorageKey(ext, keyPrefix);

  if (driver === "local") {
    const fullPath = resolveStoragePath(storageKey);
    await mkdir(path.dirname(fullPath), { recursive: true });
    await writeFile(fullPath, buffer, { flag: "wx" });
    return storageKey;
  }

  const contentType = contentTypeForKey(storageKey);

  if (driver === "vercel-blob") {
    const { put } = await import("@vercel/blob");
    await put(storageKey, buffer, {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: false,
      contentType,
    });
    return storageKey;
  }

  const { client, bucket } = await getS3();
  const { PutObjectCommand } = await import("@aws-sdk/client-s3");
  await client.send(
    new PutObjectCommand({ Bucket: bucket, Key: storageKey, Body: buffer, ContentType: contentType }),
  );
  return storageKey;
}

export async function readStoredFile(storageKey: string): Promise<Buffer> {
  assertStorageKey(storageKey);
  const driver = storageDriver();

  if (driver === "local") {
    return readFile(resolveStoragePath(storageKey));
  }

  if (driver === "vercel-blob") {
    const { get } = await import("@vercel/blob");
    const result = await get(storageKey, { access: "private" });
    if (!result || result.statusCode !== 200) throw notFoundError();
    return Buffer.from(await new Response(result.stream).arrayBuffer());
  }

  const { client, bucket } = await getS3();
  const { GetObjectCommand } = await import("@aws-sdk/client-s3");
  const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: storageKey }));
  if (!response.Body) throw notFoundError();
  return Buffer.from(await response.Body.transformToByteArray());
}

export async function deleteStoredFile(storageKey: string): Promise<void> {
  assertStorageKey(storageKey);
  const driver = storageDriver();

  if (driver === "local") {
    try {
      await unlink(resolveStoragePath(storageKey));
    } catch (error) {
      const code = (error as NodeJS.ErrnoException)?.code;
      if (code !== "ENOENT") throw error;
    }
    return;
  }

  if (driver === "vercel-blob") {
    const { del, BlobNotFoundError } = await import("@vercel/blob");
    try {
      await del(storageKey);
    } catch (error) {
      if (!(error instanceof BlobNotFoundError)) throw error;
    }
    return;
  }

  const { client, bucket } = await getS3();
  const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: storageKey }));
}

export async function storedFileExists(storageKey: string): Promise<boolean> {
  try {
    assertStorageKey(storageKey);
    const driver = storageDriver();

    if (driver === "local") {
      await access(resolveStoragePath(storageKey));
      return true;
    }

    if (driver === "vercel-blob") {
      const { list } = await import("@vercel/blob");
      const page = await list({ prefix: storageKey, limit: 1 });
      return page.blobs.some((blob) => blob.pathname === storageKey);
    }

    const { client, bucket } = await getS3();
    const { HeadObjectCommand } = await import("@aws-sdk/client-s3");
    await client.send(new HeadObjectCommand({ Bucket: bucket, Key: storageKey }));
    return true;
  } catch {
    return false;
  }
}

export async function deleteStoredFiles(storageKeys: string[]): Promise<void> {
  await Promise.allSettled(storageKeys.map((key) => deleteStoredFile(key)));
}

/**
 * Delete every stored object under a key prefix (for example `seed` when the
 * demo dataset is rebuilt). Used by the seed reset only; request handlers
 * delete individual keys.
 */
export async function deleteStoragePrefix(prefix: string): Promise<void> {
  const clean = prefix.replace(/^\/+|\/+$/g, "");
  if (!PREFIX_PATTERN.test(clean) || !clean) throw new Error("Invalid storage prefix.");
  const driver = storageDriver();

  if (driver === "local") {
    await rm(path.join(uploadRoot(), clean), { recursive: true, force: true });
    return;
  }

  const storePrefix = `${clean}/`;

  if (driver === "vercel-blob") {
    const { list, del } = await import("@vercel/blob");
    const urls: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: storePrefix, cursor, limit: 1000 });
      urls.push(...page.blobs.map((blob) => blob.url));
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    for (let i = 0; i < urls.length; i += 100) {
      await del(urls.slice(i, i + 100));
    }
    return;
  }

  const { client, bucket } = await getS3();
  const { ListObjectsV2Command, DeleteObjectsCommand } = await import("@aws-sdk/client-s3");
  let continuationToken: string | undefined;
  do {
    const page = await client.send(
      new ListObjectsV2Command({ Bucket: bucket, Prefix: storePrefix, ContinuationToken: continuationToken }),
    );
    const objects = (page.Contents ?? []).flatMap((item) => (item.Key ? [{ Key: item.Key }] : []));
    if (objects.length > 0) {
      await client.send(
        new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: objects, Quiet: true } }),
      );
    }
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (continuationToken);
}
