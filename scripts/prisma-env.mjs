// Runs the project-local Prisma CLI with DATABASE_URL taken from `.env`, so an
// ambient DATABASE_URL exported for another application can never be targeted
// by mistake (e.g. `npm run db:reset`). Usage: node scripts/prisma-env.mjs <args>
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const envPath = path.join(root, ".env");
const env = { ...process.env };

try {
  const text = fs.readFileSync(envPath, "utf8");
  const match = text.match(/^\s*DATABASE_URL\s*=\s*"?([^"\r\n]+)"?\s*$/m);
  const url = match?.[1]?.trim();
  if (url) env.DATABASE_URL = url;
} catch {
  /* no readable .env — rely on the ambient environment */
}

const cli = path.join(root, "node_modules", "prisma", "build", "index.js");
if (!fs.existsSync(cli)) {
  console.error("Prisma CLI not found. Run `npm install` first.");
  process.exit(1);
}

const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], {
  cwd: root,
  env,
  stdio: "inherit",
});
process.exit(result.status ?? 1);
