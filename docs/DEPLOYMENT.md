# Deployment — Option A: Vercel Hobby + Neon + object storage

This guide deploys MedRegistry to a free, publicly reachable URL with no server to manage:

| Concern | Service | Why |
|---|---|---|
| App hosting | **Vercel Hobby** | Runs Next.js 15 (app + API + cron) with HTTPS and a `*.vercel.app` domain |
| Database | **Neon** (free Postgres) | Serverless PostgreSQL with a pooled connection string for Vercel Functions |
| Uploaded files | **Vercel Blob (private)** or any **S3-compatible** store (e.g. Cloudflare R2) | Serverless filesystems are ephemeral; private object storage replaces local disk |
| Shared rate limiting (optional) | **Upstash Redis** (free) | Keeps login/registration limits consistent across serverless instances |
| Email / SMS alerts (optional) | Resend / Twilio | Only needed if expiry alerts must leave the dashboard |

The application needs **no code changes** between local and hosted operation — the storage driver, Prisma URL and rate limiter backend are all selected by environment variables.

> **Plan caveats — read before relying on this for real data**
> - **Vercel Hobby is for personal, non-commercial use.** The free tier's cron, function and bandwidth limits are meant for demos and prototypes. Running this as an official regional registry should move to a Vercel Pro/Team plan or a self-hosted server (`npm run build && npm start` behind a reverse proxy with a persistent volume for `storage/uploads`).
> - Provider free-tier allowances (Vercel, Neon, Upstash, Vercel Blob, Cloudflare R2) change over time. The figures mentioned below were true when this guide was written but could not be re-verified live; confirm on each provider's pricing page before you depend on them.
> - The seed dataset contains **fictional demo accounts with public passwords**. Do not put real doctors' or patients' data into a deployment that still has the demo seed and its accounts.

---

## 1. How the pieces fit

```
Browser ──HTTPS──▶ Vercel (Next.js 15: pages, API routes, cron)
                      │
                      ├─▶ Neon Postgres        DATABASE_URL (pooled, TLS)
                      ├─▶ Vercel Blob / R2     uploads via src/lib/storage.ts (private objects)
                      └─▶ Upstash Redis        optional shared rate-limit counters
```

- **Database** — `src/lib/prisma.ts` connects with `DATABASE_URL`. On Vercel there is no `.env` file, so the platform environment variables are used directly (`src/lib/db-env.ts` only overrides when a local `.env` exists).
- **Files** — every upload goes through `storeUpload → persistBuffer` and every read through `readStoredFile` in `src/lib/storage.ts`. The driver is chosen by `STORAGE_DRIVER` (or auto-detected for Vercel Blob). Objects are **private** in every remote driver; documents are streamed only through the access-checked `GET /api/documents/[id]`, and profile photos only through `GET /api/doctors/[id]/photo` for `VERIFIED` doctors. No public URLs or presigned links are ever returned to browsers.
- **Rate limiting** — `src/lib/rate-limit.ts` uses in-memory counters by default and switches to Upstash Redis automatically when `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are present. If Upstash is unreachable it falls back to in-memory rather than blocking sign-ins.
- **Cron** — `vercel.json` schedules a daily call to `/api/cron/expiry-alerts` at 06:00 UTC. Vercel sends `Authorization: Bearer <CRON_SECRET>` automatically when a `CRON_SECRET` environment variable exists.
- **Build** — `npm run build` runs `prisma generate` and then `next build`. The build needs no database connection; every database-backed page is rendered dynamically at request time.

---

## 2. Before you start

- A GitHub account (Vercel deploys from a Git repository).
- A Vercel account on the Hobby plan.
- A Neon account.
- Node.js 20+ locally (only to run migrations and optionally the seed against Neon).
- This repository on your machine, with a local `.env` that currently points at your local PostgreSQL.

Create the three secrets now and keep them somewhere safe (a password manager):

```bash
node -e "console.log('AUTH_SECRET=' + require('crypto').randomBytes(48).toString('base64'))"
node -e "console.log('PII_ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
node -e "console.log('CRON_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
```

> `PII_ENCRYPTION_KEY` encrypts national ID numbers (AES-256-GCM). If you change it after records exist, their national IDs become unreadable. Generate it once and back it up.

---

## 3. Step 1 — Create the Neon database and apply the schema

1. In the Neon console, create a project (choose the region closest to your Vercel Functions region — Vercel's default is `iad1`, Washington, D.C.; Neon's AWS `us-east-1` pairs well). Create or reuse a database named `doctor_registry`.
2. Open **Connection Details** and copy **both** connection strings:
   - **Pooled** — host contains `-pooler` (e.g. `ep-cool-name-123456-pooler.us-east-1.aws.neon.tech`). This is what Vercel Functions use.
   - **Direct** — host has no `-pooler` suffix. This is what migrations and the seed use.
3. Add the Prisma-friendly parameters to the pooled URL:

   ```
   postgresql://<user>:<password>@<host>-pooler.<region>.aws.neon.tech/doctor_registry?sslmode=require&pgbouncer=true&connect_timeout=15
   ```

   `pgbouncer=true` tells Prisma to avoid prepared statements through Neon's pooler. Optionally add `connection_limit=1` if you want each function instance to hold a single pooled connection.
4. Point your **local `.env`** at the **direct** URL for the duration of the migration/seed and run:

   ```bash
   # .env (local) — direct, non-pooler host
   DATABASE_URL="postgresql://<user>:<password>@<host>.<region>.aws.neon.tech/doctor_registry?sslmode=require"
   ```

   ```bash
   npm run db:migrate     # applies prisma/migrations to Neon (uses the .env URL)
   npm run db:seed        # OPTIONAL: demo dataset — DESTRUCTIVE, see below
   ```

   The npm Prisma scripts run through `scripts/prisma-env.mjs`, which always prefers the `.env` `DATABASE_URL` over any shell variable — so make sure `.env` holds the Neon direct URL while you run these. Restore your local PostgreSQL URL in `.env` afterwards if you want to keep developing locally.

   > **`npm run db:seed` wipes every registry table and rebuilds the demo dataset.** It is meant for demos only. Never run it against a database with real records, and do not add it to the deploy/build step. If you also want the sample PDFs to live in remote object storage, configure the storage variables from Step 2 in the same `.env` before seeding (otherwise the database rows point at files that only exist on the local disk).

   **Starting without demo data?** An unseeded database has no users, so nobody can sign in. Create the first staff account(s) with the bootstrap script (with `.env` still on the Neon direct URL):

   ```bash
   npm run create:staff -- --email admin@your-org.org --password "<at least 10 characters>" --name "Dr. Ayesha Khan" --role SUPER_ADMIN
   npm run create:staff -- --email officer@your-org.org --password "<at least 10 characters>" --name "Registration Officer" --role REGISTRATION_OFFICER
   ```

   `--role` is `SUPER_ADMIN` or `REGISTRATION_OFFICER`. Re-run with `--update` to reset the password/name/role of an existing staff account (bumps `tokenVersion`, revoking old sessions). Doctor accounts are created through the public registration form or the officer workspace, never by this script.

5. Schema changes later: run `npx prisma migrate dev --name <change>` locally, commit the new migration, then run `npm run db:migrate` with the Neon direct URL before pushing. The Vercel build only runs `prisma generate`, never migrations.

---

## 4. Step 2 — Choose object storage for uploads

Local disk storage (`UPLOAD_DIR`) **cannot be used on Vercel**: the deployment filesystem is read-only/ephemeral. The app detects `VERCEL=1` with the local driver and fails with a descriptive error instead of silently losing files.

Pick **one** of the two options below.

### Option 2A — Vercel Blob (simplest on Vercel)

1. In the Vercel dashboard, open your project (or create it in Step 5 first) → **Storage** → **Create** → **Blob**.
2. Connect the Blob store to the project. Vercel injects `BLOB_READ_WRITE_TOKEN` into the project's environments; with OIDC-enabled stores it injects `BLOB_STORE_ID` instead and the SDK authenticates automatically.
3. Nothing else is required: when `STORAGE_DRIVER` is unset and a Blob store variable is present, the app selects the **`vercel-blob`** driver automatically. You can also set `STORAGE_DRIVER="vercel-blob"` explicitly.

How it is used: objects are written with `access: "private"`, no random suffix and no overwrite. Reads go through the Blob SDK with the store token, so blobs are not publicly reachable by URL. The seed's sample PDFs are stored under the `seed/` prefix and cleaned up on re-seed.

> Local development: if you run `vercel env pull` (which writes the Blob token into `.env.local`), `next dev` would auto-select the remote Blob store for uploads. Add `STORAGE_DRIVER="local"` to `.env.local` if you want local development to keep writing to `storage/uploads`.

### Option 2B — S3-compatible storage (Cloudflare R2, Backblaze B2, AWS S3, MinIO, Supabase Storage, …)

Cloudflare R2 is a common fit with Vercel: at the time of writing its free tier includes 10 GB-month of storage, 1 million Class A operations and 10 million Class B operations per month, with no egress fees — confirm current terms.

1. Create a **private** bucket (e.g. `medreg-documents`) with **no public access / no custom public domain**.
2. Create an API token (R2: *Object Read & Write* scoped to that bucket) and note the Access Key ID, Secret Access Key and your account ID.
3. Set these environment variables on Vercel (and in your local `.env` if you want to run the seed against remote storage):

   ```
   STORAGE_DRIVER="s3"
   S3_BUCKET="medreg-documents"
   S3_ENDPOINT="https://<account-id>.r2.cloudflarestorage.com"   # omit for AWS S3
   S3_REGION="auto"                                              # R2: "auto"; AWS: e.g. "eu-central-1"
   S3_ACCESS_KEY_ID="..."
   S3_SECRET_ACCESS_KEY="..."
   # S3_FORCE_PATH_STYLE="true"   # default: true when S3_ENDPOINT is set, false otherwise
   ```

The same variables work for any S3-compatible provider — only the endpoint and region differ. The bucket never needs a public policy or CORS rules: all reads and writes happen server-side. For AWS S3 without a custom endpoint, leave `S3_ENDPOINT` unset.

> Switching storage driver later (for example local disk → Blob/R2) does not move existing files. Re-seed the demo or re-upload the affected documents.

---

## 5. Step 3 — Optional shared rate limiter (Upstash Redis)

Without configuration, login and registration limits use the in-memory limiter. On Vercel each warm function instance keeps its own counters, so limits are approximate under load. To share counters across all instances:

1. Create a free Upstash Redis database (choose a region near your functions).
2. Copy the **REST URL** and **REST token** from the database's REST API section.
3. Add to Vercel (Production and Preview):

   ```
   UPSTASH_REDIS_REST_URL="https://<name>-<id>.upstash.io"
   UPSTASH_REDIS_REST_TOKEN="..."
   ```

No other setting is needed; the app detects the variables. Redis keys are SHA-256 hashes of the limiter key (`medreg:ratelimit:<hash>`), so IP addresses and email addresses never appear in the Redis keyspace. If Upstash errors or times out (2 s), the limiter logs once per minute and falls back to in-memory.

Limits enforced (`src/lib/rate-limit.ts` callers): sign-in 40 requests / 15 min per IP and 8 / 15 min per IP+email (reset on success); public doctor registration 8 / hour per IP.

---

## 6. Step 4 — (Optional) verify the production build locally

```bash
npm run typecheck
npm run build
```

Stop any running `npm run dev` first: on Windows the dev server locks `.next` and the generated Prisma engine, which makes `npm run build` fail with `EPERM: operation not permitted, rename …query_engine-windows.dll.node`. If you want to build while a dev server is running, use a separate output directory: `NEXT_DIST_DIR=.next-verify npm run build` (PowerShell: `$env:NEXT_DIST_DIR=".next-verify"; npm run build`). `next.config.ts` reads that optional variable and defaults to `.next`. You can also run `npx next start` against the same `NEXT_DIST_DIR` to smoke-test the production server.

---

## 7. Step 5 — Push the code to GitHub

There is no Git repository yet. From the project root:

```bash
git init -b main
git add .
git commit -m "MedRegistry: regional doctor and clinic registry"
git remote add origin https://github.com/<you>/<repo>.git
git push -u origin main
```

`.gitignore` already excludes `.env`, `.next`, `node_modules` and everything under `storage/uploads/` except `.gitkeep`. Double-check with `git status` that no secrets or uploaded documents are staged.

---

## 8. Step 6 — Create the Vercel project and set environment variables

1. In Vercel: **Add New → Project → Import** your GitHub repository.
2. Framework preset: **Next.js** (auto-detected). Leave build and install commands at their defaults: `npm install`, `npm run build` (which runs `prisma generate` then `next build`). `vercel.json` is picked up automatically for the cron job.
3. Before the first deploy (or right after, then redeploy), open **Settings → Environment Variables** and add the following for **Production** (and **Preview** if you use preview deployments):

| Variable | Value | Notes |
|---|---|---|
| `DATABASE_URL` | Neon **pooled** URL with `?sslmode=require&pgbouncer=true&connect_timeout=15` | Serverless runtime |
| `AUTH_SECRET` | generated secret (≥ 32 chars) | Signs session JWT cookies |
| `PII_ENCRYPTION_KEY` | generated 64-hex-char key | Must match the key used when seeding; never rotate casually |
| `CRON_SECRET` | generated secret | Vercel Cron sends it automatically as `Authorization: Bearer …` |
| `NEXT_PUBLIC_APP_URL` | `https://<project>.vercel.app` (or your custom domain) | Build-time |
| `ALERT_BASE_URL` | same public URL | Links inside alert emails/SMS |
| `NEXT_PUBLIC_APP_NAME` | optional; default `MedRegistry Togdheer Sool Sanaag Regions` | Build-time; full app name in titles/metadata |
| `NEXT_PUBLIC_REGION_LABEL` | optional; default `Togdheer, Sool, Sanaag Regions` | Build-time; region label in brand and copy |
| `NEXT_PUBLIC_REGION_LAT` / `NEXT_PUBLIC_REGION_LNG` | optional; default `9.2` / `46.6` | Build-time; map centre |
| `NEXT_PUBLIC_CURRENCY_CODE` | optional; default `USD` | Build-time; consultation fee currency |
| `MAX_UPLOAD_BYTES` | e.g. `3145728` (3 MB) | Recommended on Vercel — see limits below |
| Storage | `BLOB_READ_WRITE_TOKEN` (auto-injected by the Blob integration) **or** `STORAGE_DRIVER=s3` + `S3_*` variables | Step 2 |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | optional | Step 3 |
| `RESEND_API_KEY`, `MAIL_FROM`, `ADMIN_ALERT_EMAILS` | optional | Email alerts; dashboard notifications work without it |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | optional | SMS alerts |

4. Deploy. `NEXT_PUBLIC_*` values are baked into the client bundle at build time — if you change one, trigger a redeploy (env changes in Vercel usually trigger one automatically).

> **Rebrand note:** the app now reads `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_REGION_LABEL`, `NEXT_PUBLIC_REGION_LAT` / `NEXT_PUBLIC_REGION_LNG` and `NEXT_PUBLIC_CURRENCY_CODE`. The old `NEXT_PUBLIC_REGION_NAME`, `NEXT_PUBLIC_REGION_CENTER_*` and `NEXT_PUBLIC_CURRENCY` variables are no longer used and can be removed from the Vercel project. If none of the new variables are set, the defaults above apply automatically.

> **PII key + seed alignment:** the national-ID ciphertext and the HMAC search index in the database are produced with `PII_ENCRYPTION_KEY`. If you seeded Neon from your machine, your local `.env` must have used the **same** key as the Vercel environment variable. If you seeded with a placeholder key and later change it, national IDs can no longer be decrypted or matched by hash — re-seed the demo or keep the original key.

---

## 9. Step 7 — Verify the deployment

Open `https://<project>.vercel.app` and check, in order:

1. **Public site** loads: `/`, `/doctors`, `/clinics`, `/map` (map tiles come from OpenStreetMap in the browser).
2. **Sign in** with a seeded account (e.g. `admin@medreg.health` / `Admin@12345`) — you should land on `/admin`. Session cookies are `Secure` in production, so use the HTTPS URL.
   Then open **Governance → Users & access** (`/admin/users`) and confirm you can see every account's login details; use **Reset password** to set a new password for a test account and confirm signing in with it works (the old session and old password stop working immediately).
3. **Upload + download**: as officer/admin upload a document on any doctor or clinic (or use the registration wizard), then open it in the review screen. The request goes to `/api/documents/[id]` and the file should come from Blob/R2, not the local disk. Check Vercel → Logs if it fails (missing storage variables produce an explicit message).
4. **Public photo**: a verified doctor's photo is served through `/api/doctors/[id]/photo`.
5. **Export**: generate CSV/XLSX/PDF from a register (audited).
6. **Cron endpoint** manually:

   ```bash
   curl -i "https://<project>.vercel.app/api/cron/expiry-alerts" \
     -H "Authorization: Bearer <CRON_SECRET>"
   ```

   Expect `200 {"ok":true,"result":{…}}`; `401` means the secret does not match, `503` means `CRON_SECRET` is not set in the deployed environment.
7. **Cron schedule**: Vercel → Project → Settings → Cron Jobs shows `/api/cron/expiry-alerts` at `0 6 * * *` (daily). Vercel Cron runs against **production** deployments only. On Hobby, jobs run at most once per day and may start within roughly the scheduled hour. Changing `CRON_SECRET` requires a redeploy (or a new deployment) before Vercel sends the new value.
8. **Rate limiting**: repeated wrong passwords from the same IP/account return `429` with `Retry-After`. With Upstash configured, counters persist across instances and are shared; without it, the limiter still works per warm instance.

If you seeded Neon locally **without** the remote storage variables set, documents will return `404 FILE_MISSING`: configure the storage variables in `.env` and run `npm run db:seed` again (demo only) or upload documents through the app.

---

## 10. Vercel limits that shape how you use this app

These are platform constraints rather than app bugs; keep them in mind for the demo:

- **Request body size ≈ 4.5 MB per Function request.** Uploads are validated at `MAX_UPLOAD_BYTES` per file (5 MB default), but a registration submission can contain several files in one multipart request. On Vercel set `MAX_UPLOAD_BYTES` lower (e.g. 2–3 MB) and keep each submission modest; for large documents, run the app on a self-hosted server instead.
- **Function duration.** Exports are capped at 400 rows for PDF and 5,000 rows for CSV/XLSX partly to stay well inside serverless limits. A cold start also includes Prisma connecting to Neon; the first request after idle can take a second or two.
- **Cron.** Hobby cron jobs are once-per-day; the daily `0 6 * * *` schedule fits. For more frequent scans use an external scheduler with the `Authorization: Bearer <CRON_SECRET>` header, or the admin dashboard button.
- **Ephemeral filesystem.** Never write uploads to local disk in production; use Vercel Blob or S3-compatible storage (Step 2). Local disk remains the default for `npm run dev` and single-server hosting.
- **No streaming uploads to storage from the browser.** All files pass through the app so magic-byte validation, RBAC and audit logging stay enforced.
- **Build-time generation.** The Vercel build installs dependencies and runs `prisma generate`; Prisma Client and the engine are traced into the serverless bundles. Both `@aws-sdk/client-s3` and `@vercel/blob` are in `serverExternalPackages` and loaded lazily only when their driver is active.

---

## 11. Operating the deployment

- **Backups.** Take periodic `pg_dump` backups using the Neon direct URL (Neon's free plan also offers limited point-in-time restore). Object storage holds uploaded documents — enable versioning/lifecycle rules if your provider offers them.
- **Rotating secrets.** Rotate `AUTH_SECRET` (logs everyone out), `CRON_SECRET` (redeploy after changing) and storage keys freely. Do not rotate `PII_ENCRYPTION_KEY` without a re-encryption plan; only demo data can simply be re-seeded.
- **Env changes** apply to new deployments — redeploy after editing variables, especially `NEXT_PUBLIC_*`.
- **Logs.** Vercel → Project → Logs (Functions) shows `[rate-limit]` fallback warnings, storage configuration errors and unexpected 500s. Audit entries (including PII reveals and document views) live in the database's `AuditLog`, not in logs.
- **Demo accounts.** Remove or change the seeded demo accounts (`admin@medreg.health`, `officer@medreg.health`, `doctor@medreg.health`, `dr.hassan@medreg.health`) before any real use; the seed is destructive and should only be run against demo databases.
- **Self-hosting instead.** On any Node host: `npm ci && npm run build && npm start`, a persistent private volume mounted at `UPLOAD_DIR=./storage/uploads` (default `local` driver), and a scheduler for the cron endpoint. Everything in this guide about env variables still applies.

---

## 12. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Pages fail with a database connection error / build logs mention `DATABASE_URL` | `DATABASE_URL` not set for the environment being deployed | Add the pooled Neon URL to Production (and Preview), redeploy |
| `Timed out fetching a new connection` / too many connections | Serverless functions connecting through the direct (non-pooler) host | Use the `-pooler` Neon URL with `pgbouncer=true`; optionally `connection_limit=1` |
| `P1000` / password authentication failed | Wrong password or placeholder URL | Recopy the connection string from Neon |
| Upload fails and logs say *“Local disk storage is not persistent on Vercel”* | No remote storage configured | Connect a Vercel Blob store to the project or set `STORAGE_DRIVER=s3` with the `S3_*` variables; redeploy |
| Blob driver error *“No blob credentials found”* | Blob store connected only to some environments, or no redeploy after connecting | Ensure the Blob store is connected to Production, then redeploy |
| S3 error `SignatureDoesNotMatch` / `403` / `NoSuchBucket` | Wrong key, secret, endpoint/account ID or bucket name; token lacks write access | Recheck the `S3_*` values; the token needs Object Read & Write (or equivalent) on that bucket |
| Document view returns `404 FILE_MISSING` | Database rows were seeded before remote storage was configured, or objects were deleted | Re-seed with storage variables set (demo) or re-upload |
| Cron returns `401` | `CRON_SECRET` in the request does not match the deployment's env (or the env was changed without redeploying) | Update the secret and redeploy; for manual calls send the same value |
| Cron returns `503 CRON_NOT_CONFIGURED` | `CRON_SECRET` is not set in the Vercel environment | Add it, redeploy |
| Login succeeds but you are bounced back to `/login` | Accessing over plain HTTP (cookie is `Secure` in production) or `AUTH_SECRET` changed between requests | Always use the HTTPS Vercel URL / custom domain; keep `AUTH_SECRET` stable |
| `429` responses for everyone behind one network | Shared egress IP hitting the per-IP limit | Expected behaviour; wait for the window to reset or configure Upstash for consistent shared counters |
| `npm run build` on Windows fails with `EPERM … query_engine-windows.dll.node` | A `next dev` server is running from the same project | Stop the dev server, or build with `NEXT_DIST_DIR=.next-verify` |

---

## 13. Checklist

- [ ] Neon project created; pooled URL (with `pgbouncer=true`) saved for Vercel, direct URL used locally for `npm run db:migrate` and `db:seed`.
- [ ] Vercel Blob store connected **or** `STORAGE_DRIVER=s3` + private bucket + `S3_*` variables set.
- [ ] `AUTH_SECRET`, `PII_ENCRYPTION_KEY`, `CRON_SECRET` generated and stored securely; same `PII_ENCRYPTION_KEY` used for seeding and runtime.
- [ ] `NEXT_PUBLIC_APP_URL` / `ALERT_BASE_URL` set to the public HTTPS URL.
- [ ] `MAX_UPLOAD_BYTES` lowered if registrations with multiple uploads are expected.
- [ ] Optional: Upstash REST URL/token set; Resend/Twilio configured only if external alerts are needed.
- [ ] Code pushed to GitHub; `.env` and uploads not committed.
- [ ] Deployment verified: public pages, sign-in, document upload/download, photo, export, cron (manual and scheduled).
- [ ] Demo accounts removed or passwords changed before any non-demo use; on a clean (unseeded) database the first `SUPER_ADMIN` was created with `npm run create:staff`. Hobby's non-commercial terms acknowledged.
