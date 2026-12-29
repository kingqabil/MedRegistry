import fs from "node:fs";
import path from "node:path";

/**
 * `.env` in the project root is authoritative for DATABASE_URL.
 *
 * Developer shells sometimes export DATABASE_URL for a completely different
 * application; without this override `next dev` (which never overrides an
 * existing env var) would silently talk to that other database. When no `.env`
 * file exists — e.g. a hosted deployment configured through platform secrets —
 * the ambient environment is used as-is.
 */
export function applyProjectDatabaseUrl() {
  try {
    const envPath = path.join(process.cwd(), ".env");
    const text = fs.readFileSync(envPath, "utf8");
    const match = text.match(/^\s*DATABASE_URL\s*=\s*"?([^"\r\n]+)"?\s*$/m);
    const url = match?.[1]?.trim();
    if (url) process.env.DATABASE_URL = url;
  } catch {
    /* no readable .env — rely on the ambient environment */
  }
}

applyProjectDatabaseUrl();
