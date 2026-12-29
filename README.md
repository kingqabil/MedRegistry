# MedRegistry — Togdheer, Sool, Sanaag Regions Doctor & Clinic Registry

A production-ready registry for a regional health authority: a public directory of verified doctors and licensed facilities (with search, filters and an interactive map), a multi-step doctor registration wizard, a staff workspace for registration officers, an administrator verification console with licence-expiry alerts, analytics, exports and a tamper-evident audit trail, and a self-service doctor portal.

The registry is configured for the **Togdheer, Sool, Sanaag Regions** of Somaliland (8 districts — Burco, Oodweyne, Buuhoodle, Laascaanood, Taleex, Xudun, Ceerigaabo and Ceel Afweyn — with consultation fees shown in USD). All demo data is sample/demo content.

| | |
|---|---|
| Stack | Next.js 15 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 3 · Prisma 6 · PostgreSQL 17 |
| Auth | JWT (HS256, `jose`) in an HttpOnly cookie; DB-backed role checks on every page and API route |
| Files | Stored privately via a pluggable driver — local disk (`storage/uploads`, default), Vercel Blob or any S3-compatible store (R2, B2, AWS S3, MinIO); served only through access-checked routes |
| Exports | CSV, XLSX (`exceljs`) and PDF (`pdf-lib`) |
| Maps | Leaflet + OpenStreetMap tiles, rendered client-side from clinic GPS coordinates |

---

## 1. Quick start

Prerequisites: Node.js 20+, PostgreSQL 14+ running locally on port 5432.

```bash
# 1. Install dependencies
npm install

# 2. Create the database and configure the environment
#    (copy .env.example to .env and edit the values)
createdb doctor_registry          # or: CREATE DATABASE doctor_registry;
cp .env.example .env              # Windows: copy .env.example .env

# 3. Apply the migration and seed demo data
npm run db:migrate
npm run db:seed

# 4. Run
npm run dev                       # http://localhost:3000
# or: npm run build && npm start
```

To deploy free online (Vercel Hobby + Neon Postgres + Vercel Blob/R2 object storage + optional Upstash rate limiting), follow [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

`.env` is authoritative for `DATABASE_URL`. The npm Prisma scripts run through `scripts/prisma-env.mjs`, which loads the project `.env` and passes its `DATABASE_URL` to the Prisma CLI so a shell-level `DATABASE_URL` for another project cannot be picked up by accident. The application itself also reads the project `.env` explicitly in `src/lib/db-env.ts` before creating the Prisma client.

### Demo accounts

Seeded by `prisma/seed.ts` (all passwords are hashed with bcrypt):

| Role | Email | Password | Lands on |
|---|---|---|---|
| Super admin | `admin@medreg.health` | `Admin@12345` | `/admin` |
| Registration officer | `officer@medreg.health` | `Officer@12345` | `/officer` |
| Doctor (verified, owns a clinic) | `doctor@medreg.health` | `Doctor@12345` | `/portal` |
| Doctor (pending application) | `dr.hassan@medreg.health` | `Doctor@12345` | `/portal` |

Seed contents: 8 districts, 28 doctors across every verification state (including pending, rejected, suspended and expired-licence records), 12 clinics (verified, pending, suspended), 55 qualifications, 31 doctor–clinic affiliations, 123 stored documents, 10 notifications and 125 audit entries. Several licences expire within 30 days and a few are already expired so the expiry workflow and alerts can be demonstrated immediately.

---

## 2. Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string for the `doctor_registry` database (local: direct URL; Vercel + Neon: pooled `-pooler` URL with `sslmode=require&pgbouncer=true`) |
| `AUTH_SECRET` | yes | HMAC key for signing session JWTs (≥ 32 random characters) |
| `PII_ENCRYPTION_KEY` | yes | 32-byte key (64 hex chars) for AES-256-GCM encryption of national ID numbers |
| `NEXT_PUBLIC_APP_URL` | no | Public base URL of the app (inlined at build time) |
| `NEXT_PUBLIC_APP_NAME` | no | Full application name used in titles, metadata and footer (default `MedRegistry Togdheer Sool Sanaag Regions`) |
| `NEXT_PUBLIC_REGION_LABEL` | no | Region label shown in the brand lockup and copy (default `Togdheer, Sool, Sanaag Regions`) |
| `NEXT_PUBLIC_REGION_LAT` / `NEXT_PUBLIC_REGION_LNG` | no | Default map centre (default `9.2` / `46.6`) |
| `NEXT_PUBLIC_CURRENCY_CODE` | no | Currency code for consultation fee ranges (default `USD`) |
| `STORAGE_DRIVER` | no | `local` (default), `vercel-blob` or `s3`. Unset + Vercel Blob store connected → `vercel-blob` automatically |
| `UPLOAD_DIR` | no | Local driver only: upload directory (default `./storage/uploads`) |
| `BLOB_READ_WRITE_TOKEN` | no | Vercel Blob driver — injected automatically when a Blob store is connected to the Vercel project |
| `S3_BUCKET`, `S3_REGION`, `S3_ENDPOINT`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | no | S3-compatible driver (`STORAGE_DRIVER=s3`); `S3_ENDPOINT` is omitted for AWS S3 and `S3_REGION=auto` for R2. Optional `S3_FORCE_PATH_STYLE` |
| `MAX_UPLOAD_BYTES` | no | Maximum upload size per file (default 5 MB; lower it on Vercel, whose request body cap is ~4.5 MB) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | no | Shared rate-limit counters for multi-instance/serverless deployments; in-memory limiter is used when unset |
| `CRON_SECRET` | no | Bearer secret protecting `/api/cron/expiry-alerts` (Vercel Cron sends it automatically when set) |
| `RESEND_API_KEY`, `MAIL_FROM`, `ADMIN_ALERT_EMAILS` | no | Email delivery for expiry alerts via Resend (skipped gracefully when unset) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | no | SMS delivery via Twilio (skipped gracefully when unset) |
| `ALERT_BASE_URL` | no | Base URL placed in alert messages |

Storage, rate-limiter and deployment details (free-tier caveats included) are in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

Email and SMS are optional: dashboard notifications and the `Notification` table always work. When the providers are not configured, the dispatcher records the alert and logs that the channel was skipped.

Generate secrets:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64'))"   # AUTH_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"      # PII_ENCRYPTION_KEY
```

> **Warning:** changing `PII_ENCRYPTION_KEY` after records exist makes previously encrypted national ID numbers unreadable.

---

## 3. npm scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | `prisma generate` (via the env wrapper) then `next build` |
| `npm start` | Start the production server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:generate` | Regenerate the Prisma client from the `.env` database URL |
| `npm run db:migrate` | Apply migrations (`prisma migrate deploy`) |
| `npm run db:push` | Push the schema without a migration (development only) |
| `npm run db:seed` | Reset and seed demo data (`tsx prisma/seed.ts`) - destructive |
| `npm run create:staff -- --email <email> --password <password> --name "<Full Name>" --role SUPER_ADMIN` | Create (or with `--update`, reset) a staff account on an unseeded database |
| `npm run db:reset` | Drop, re-migrate and re-seed the database — destructive |
| `npm run db:studio` | Open Prisma Studio |

ESLint is not configured in this project (`next lint` is deprecated in Next 15 and was removed from the scripts); static verification is done with `npm run typecheck` and `npm run build`.

---

## 4. What is in the box

### Public site (no login)
- **Home** — hero search, region statistics, featured verified doctors and clinics, how verification works.
- **Find a doctor** (`/doctors`) — text search, specialty, district, clinic, language, availability, fee range, sorting and pagination over **verified** doctors only.
- **Clinics** (`/clinics`) — browse verified facilities with type, district, hours, fees and linked doctors.
- **Map** (`/map`) — Leaflet map with markers for every verified clinic and independent doctor, district filter and side panel.
- **Doctor and clinic profiles** — verified credentials, qualifications, clinic schedules and locations.
- **Register as a doctor** (`/register`) — public multi-step wizard. Submissions enter the admin verification queue as `PENDING` and are never publicly visible until approved.
- **Staff sign-in** (`/login`).

### Registration wizard
`/register` (public) and the staff variants `/officer/doctors/new`, `/admin/doctors/new` share one component. Steps: personal details → licence → qualifications (repeatable, each with an optional certificate upload) → clinics (optional, pick existing verified clinics or enter a private clinic to be created with the doctor as owner) → review and submit. The whole application is posted as `multipart/form-data` to `POST /api/registrations/doctor`, which creates the doctor, qualifications, documents, optional clinic and affiliations in a single transaction and returns a tracking reference.

### Doctor portal (`/portal`, role `DOCTOR`)
- Overview with verification status, checklist, licence expiry countdown, qualifications summary, clinics and notifications.
- Profile editing (any saved change returns the record to `PENDING` review).
- Qualifications list and self-service upload of new qualifications with certificate documents.
- Clinics: view linked facilities and schedules, register a private clinic (created as `PENDING` with the doctor as `OWNER`), manage affiliations.
- Notifications (licence expiry warnings etc.), account and password change.

### Registration officer workspace (`/officer`, role `REGISTRATION_OFFICER`)
- Overview with register totals, pending queues and licences nearing expiry.
- Doctor register and clinic register with search/filter; create doctors (wizard) and clinics; edit any non-suspended record, add qualifications, upload documents, link/unlink doctors and facilities.
- Every change made by an officer is saved immediately and sends the record back to `PENDING` for administrator verification (profile photo uploads and the doctor availability toggle do not reset). Suspended records are locked for non-admin edits (`403 RECORD_SUSPENDED`).
- Officers can view (read-only) the verification checklist state on each record but cannot approve, reject, suspend, reopen, reveal national IDs or view the audit trail.

### Super admin workspace (`/admin`, role `SUPER_ADMIN`)
- **Dashboard** — KPI cards, registry growth trend, status donut, doctors by specialty and district, pending previews, renewals due, recent activity, run expiry scan.
- **Verification queue** — pending doctors and clinics, oldest first, with readiness pills.
- **Doctor review** — verification checklist (identity, licence), qualification review with certificates, national ID reveal (audited), approve / reject / suspend / reopen with mandatory reasons where required, blocker explanations.
- **Clinic review** — licence verification, documents, linked doctors, approve / reject / suspend / reopen.
- **Registers** — full doctor and clinic registers with filters; admin edits keep the record's status.
- **Users & access** (`/admin/users`) — view every account's login details (email, role, phone, active status, last sign-in, linked doctor record), add Regional Health Authority or Registration Officer accounts, edit profiles/roles, activate or deactivate accounts, and set a new password for any user including other admins. Passwords are stored as one-way bcrypt hashes and cannot be viewed; a password reset immediately signs that user out of all sessions. Self-demotion, self-deactivation and removal of the last active Regional Health Authority account are blocked, and every change is audited (`USER_CREATED`, `USER_UPDATED`, `USER_PASSWORD_RESET`).
- **Districts** — create and edit districts and activate/deactivate them (the database prevents deleting a district that still has clinics); used for filtering, map centring and analytics.
- **Notifications** — expiry warnings, submissions, decisions; mark read / mark all read.
- **Audit trail** — searchable, filterable, paginated append-only log.
- **Exports** — CSV / Excel / PDF of the filtered doctor or clinic register (audited).

### Verification rules
A doctor can be approved when: identity documents are verified, the medical licence is verified, the licence expiry date is in the future and at least one qualification is `VERIFIED`. A clinic can be approved when its facility licence is verified and unexpired. Rejection requires a note; suspension requires a note; rejected, suspended and expired records can be reopened to `PENDING`. Illegal transitions return `409 INVALID_STATE`.

### Licence expiry alerts
- `GET /api/admin/expiry-scan` equivalent: the admin dashboard button calls `POST /api/admin/expiry-scan` (also `POST /api/cron/expiry-alerts` with the cron secret). The scan marks records whose licence has passed as `EXPIRED` and creates deduplicated alerts for records expiring within 30 days.
- Alerts are written to the `Notification` table (shown in the portal / admin notification centre) and optionally emailed/SMSed.
- Schedule the cron (Vercel Cron in `vercel.json`, or any scheduler):

```
GET /api/cron/expiry-alerts
Authorization: Bearer <CRON_SECRET>
```

or `GET /api/cron/expiry-alerts?secret=<CRON_SECRET>`.

---

## 5. Project layout

```
prisma/
  schema.prisma                 Data model (users, doctors, qualifications, clinics, affiliations, documents, notifications, audit, counters)
  migrations/                   SQL migrations (includes append-only triggers on AuditLog)
  seed.ts                       Deterministic demo data
scripts/prisma-env.mjs          Runs the Prisma CLI with the .env DATABASE_URL
src/
  middleware.ts                 Session gate, role-based workspace routing, same-origin checks for mutations
  app/
    (public)/                   Home, doctors, clinics, map, login, register, public profiles
    (app)/                      Authenticated workspaces: portal/, officer/, admin/
    api/                        REST API route handlers
  components/                   UI primitives, layout, public components, registration wizard, workspace widgets, portal widgets, review controls
  lib/
    auth.ts, access.ts          Session handling, RBAC helpers
    crypto.ts, pii.ts           JWT signing, AES-256-GCM PII encryption, HMAC hashing
    services/                   Business logic (records, verification, clinics, notifications, expiry, exports, audit, users)
    queries/                    Read queries for public, portal and staff/admin pages
    validations.ts              Zod schemas
    constants.ts, format.ts, client.ts, ...
storage/uploads/                Private uploaded files for the local storage driver (git-ignored)
vercel.json                     Daily cron schedule for licence-expiry alerts
docs/                           Architecture, API, UI/UX, security and deployment documentation
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/API.md`](docs/API.md), [`docs/UI_UX.md`](docs/UI_UX.md), [`docs/SECURITY.md`](docs/SECURITY.md) and [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

---

## 6. Production notes

- Serve over HTTPS and set a strong `AUTH_SECRET` and `PII_ENCRYPTION_KEY`; rotate the cron secret.
- Uploaded files never live under `public/`. On a single server, `storage/uploads` must be a persistent, private volume (`STORAGE_DRIVER=local`). On serverless platforms use private object storage instead: `STORAGE_DRIVER=vercel-blob` (auto-selected when a Blob store is connected on Vercel) or `STORAGE_DRIVER=s3` with an S3-compatible bucket (R2, B2, AWS S3, MinIO). Access always goes through `/api/documents/[id]` (session + RBAC) and `/api/doctors/[id]/photo` (verified doctors only); see [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).
- Rate limiting is in-memory per instance by default. For serverless or multi-instance deployments set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to share counters (falls back to in-memory if Upstash is unavailable).
- Behind a reverse proxy make sure `X-Forwarded-For` is set so audit entries record the real client IP.
- Run `npm run db:migrate` on deploy (never `db:push` in production). Back up the database — the audit table is append-only by trigger, including for the table owner.
- The build does not need a database connection: every database-backed page is rendered dynamically at request time.
- To use a different region, change `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_REGION_LABEL`, `NEXT_PUBLIC_REGION_LAT` / `_LNG` and `NEXT_PUBLIC_CURRENCY_CODE`, then update or seed the `District` rows with that region's districts and coordinates.
