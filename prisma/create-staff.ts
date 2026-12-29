/**
 * Create (or reset) a staff account without loading the demo dataset.
 *
 * Run:
 *   npm run create:staff -- --email admin@example.org --password "..." --name "Dr. Ayesha Khan" --role SUPER_ADMIN
 *
 * Roles: SUPER_ADMIN | REGISTRATION_OFFICER. Doctor accounts are created through
 * public registration or the registration officer workspace.
 *
 * Uses the same DATABASE_URL resolution as the rest of the project: `.env` is
 * authoritative when present (so point it at Neon's direct URL to bootstrap a
 * hosted database), otherwise the ambient environment is used.
 *
 * Pass --update to reset the password, name, role and phone of an existing
 * staff account (sessions are revoked by bumping tokenVersion).
 */
import "../src/lib/db-env";
import { PrismaClient, type Role } from "@prisma/client";
import bcrypt from "bcryptjs";

// Load .env when run directly through tsx (Prisma CLI already does this).
try {
  process.loadEnvFile?.();
} catch {
  /* .env is optional when variables are exported by the shell */
}

const STAFF_ROLES = ["SUPER_ADMIN", "REGISTRATION_OFFICER"] as const;
const USAGE = [
  'Usage: npm run create:staff -- --email <email> --password <password> --name "<Full Name>" --role SUPER_ADMIN',
  '       optional: --phone "+252 ..."  --update (reset an existing staff account)',
].join("\n");

function parseArgs(argv: string[]) {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const key = arg.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) {
      out[key] = true;
    } else {
      out[key] = next;
      i += 1;
    }
  }
  return out;
}

function fail(message: string): never {
  console.error(`\nError: ${message}\n\n${USAGE}\n`);
  process.exit(1);
}

const args = parseArgs(process.argv.slice(2));
if (args.help === true || args.h === true) {
  console.log(USAGE);
  process.exit(0);
}

const email = typeof args.email === "string" ? args.email.trim().toLowerCase() : "";
const password = typeof args.password === "string" ? args.password : "";
const name = typeof args.name === "string" ? args.name.trim() : "";
const roleRaw = typeof args.role === "string" ? args.role.trim().toUpperCase() : "SUPER_ADMIN";
const phone = typeof args.phone === "string" && args.phone.trim() ? args.phone.trim() : null;
const update = args.update === true || args.update === "true";

if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail("--email must be a valid email address.");
if (password.length < 10) fail("--password must be at least 10 characters.");
if (name.length < 2) fail('--name is required (e.g. --name "Dr. Ayesha Khan").');
if (!(STAFF_ROLES as readonly string[]).includes(roleRaw)) {
  fail(`--role must be one of: ${STAFF_ROLES.join(", ")}.`);
}

const prisma = new PrismaClient();

async function main() {
  const role = roleRaw as Role;
  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing) {
    if (!update) {
      fail(`A user with email ${email} already exists. Re-run with --update to reset its password, name and role.`);
    }
    if (existing.role === "DOCTOR") {
      fail(`${email} is a doctor account; this script only manages staff accounts.`);
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const user = await prisma.user.update({
      where: { id: existing.id },
      data: {
        passwordHash,
        name,
        role,
        phone: phone ?? existing.phone,
        isActive: true,
        tokenVersion: { increment: 1 },
      },
    });
    await prisma.auditLog.create({
      data: {
        actorId: null,
        actorRole: "SYSTEM",
        actorName: "create-staff script",
        action: "STAFF_UPDATED",
        entityType: "User",
        entityId: user.id,
        summary: `Staff account ${user.email} reset by the bootstrap script (role ${role}).`,
        metadata: { role, source: "create-staff" },
      },
    });
    console.log(`Updated ${role} account ${user.email} (${user.name}). Existing sessions were revoked.`);
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: { email, passwordHash, name, role, phone },
  });
  await prisma.auditLog.create({
    data: {
      actorId: null,
      actorRole: "SYSTEM",
      actorName: "create-staff script",
      action: "STAFF_CREATED",
      entityType: "User",
      entityId: user.id,
      summary: `Staff account ${user.email} (${role}) created by the bootstrap script.`,
      metadata: { role, source: "create-staff" },
    },
  });
  console.log(`Created ${role} account ${user.email} (${user.name}). Sign in at /login.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
