import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from "node:crypto";

/**
 * Field-level encryption for sensitive PII (national ID / passport numbers).
 * AES-256-GCM provides confidentiality and integrity. The key never leaves the
 * server environment. HMAC-SHA256 (with a separate derivation context) is used
 * for equality lookups / duplicate detection without decrypting every row.
 */

const CIPHER_VERSION = "v1";

function getKey(): Buffer {
  const raw = process.env.PII_ENCRYPTION_KEY;
  if (!raw) throw new Error("PII_ENCRYPTION_KEY is not configured.");
  let key: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    key = Buffer.from(raw, "hex");
  } else {
    key = Buffer.from(raw, "base64");
  }
  if (key.length !== 32) {
    throw new Error("PII_ENCRYPTION_KEY must decode to exactly 32 bytes (64 hex chars or base64).");
  }
  return key;
}

export function normalizeNationalId(value: string) {
  return value.trim().toUpperCase().replace(/[\s-]/g, "");
}

export function encryptPII(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    CIPHER_VERSION,
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(".");
}

export function decryptPII(payload: string): string {
  const parts = payload.split(".");
  if (parts.length !== 4 || parts[0] !== CIPHER_VERSION) {
    throw new Error("Unsupported PII ciphertext format.");
  }
  const [, ivB64, tagB64, dataB64] = parts;
  const decipher = createDecipheriv("aes-256-gcm", getKey(), Buffer.from(ivB64, "base64url"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function hashPII(normalizedValue: string): string {
  return createHmac("sha256", getKey())
    .update(`national-id:${normalizedValue}`)
    .digest("hex");
}

/** Returns masked value + encrypted value + lookup hash + last 4 for storage. */
export function protectNationalId(raw: string) {
  const normalized = normalizeNationalId(raw);
  return {
    normalized,
    encrypted: encryptPII(normalized),
    hash: hashPII(normalized),
    last4: normalized.slice(-4),
  };
}
