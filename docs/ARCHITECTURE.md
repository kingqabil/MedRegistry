# Architecture

## 1. Goals

MedRegistry is a single Next.js 15 application (App Router) backed by PostgreSQL through Prisma. It serves four audiences from one codebase:

| Audience | Surface | Trust level |
|---|---|---|
| Public | `/`, `/doctors`, `/doctors/[id]`, `/clinics`, `/clinics/[id]`, `/map`, `/register` | Anonymous, read-only, verified records only |
| Doctor | `/portal/*` | Authenticated, owns one `Doctor` record |
| Registration officer | `/officer/*` | Authenticated staff, can create and edit but never approve |
| Super admin | `/admin/*` | Authenticated staff, approves, reveals PII, manages districts, manages users & access, reads audit trail |

The architectural principle throughout: **the server is the only authority**. Middleware performs fast, cheap redirects using the signed cookie, while every page and every route handler re-validates the session against the database (user active, token version, role) and enforces record-level access in `src/lib/access.ts` and `src/lib/services/*`.

## 2. Runtime topology

```
Browser ── HTTPS ──► Next.js (App Router)
                      ├── middleware.ts        edge-style gate: same-origin mutations, cookie presence, role workspace
                      ├── Server Components    pages read via src/lib/queries/* (Prisma)
                      ├── Client Components    forms, dialogs, map, review controls → fetch /api/*
                      └── Route Handlers       src/app/api/** → src/lib/services/* → Prisma
                                                     │
                                                     ├── PostgreSQL (doctor_registry; local or Neon)
                                                     └── private file storage (src/lib/storage.ts):
                                                         local disk · Vercel Blob · any S3-compatible store (R2, …)
                      External (optional): Resend (email), Twilio (SMS), OpenStreetMap tiles,
                      Upstash Redis (shared rate-limit counters), Vercel Cron (expiry scan)
```

The same code runs locally (`STORAGE_DRIVER=local`, local PostgreSQL) and on Vercel (Vercel Blob or S3-compatible storage, pooled Neon Postgres, optional Upstash rate limiting) — only environment variables change. See [`docs/DEPLOYMENT.md`](DEPLOYMENT.md).

- **Server Components** render all data-driven pages (`export const dynamic = "force-dynamic"`). They call `requirePageUser(roles?)` first and then query through the read layer in `src/lib/queries/` (`public.ts`, `portal.ts`, `admin.ts`).
- **Client Components** are used only where interactivity is needed: the registration wizard, forms, dialogs, review controls, notification list, district manager, export menu and the Leaflet map. They talk to the REST API through `apiRequest` in `src/lib/client.ts` and refresh server data with `router.refresh()`.
- **Route Handlers** follow one shape: authenticate (`requireUser`) → validate (`Zod` schema) → authorize (`access.ts` / service) → run a service in a Prisma transaction that also writes the audit entry → return JSON or a binary attachment. Errors are thrown as `ApiError(status, message, code, fieldErrors?)` and normalised by `jsonError`.

## 3. Directory map

```
src/
  middleware.ts
  app/
    layout.tsx, globals.css
    (public)/            layout with PublicHeader/Footer
      page.tsx, doctors/, clinics/, map/, login/, register/
    (app)/               layout requires a session and wraps in WorkspaceShell
      portal/…           doctor self-service
      officer/…          registration desk
      admin/…            super admin console
    api/…                REST endpoints (see docs/API.md)
  components/
    ui/                  primitives: Button, Input/Select/Textarea/Field/FormAlert, Dialog, Badge/StatusBadge, Checkbox, FileInput, misc (Avatar, Notice, EmptyState, Spinner)
    layout/              public header/footer, logo
    public/              doctor/clinic cards, filters, pagination, maps, directory views
    registration/        DoctorRegistrationWizard + step components
    forms/               shared field groups (clinic fields, schedule fields)
    clinic/              ClinicForm (create/edit)
    portal/              doctor portal widgets (profile form, qualification/affiliation/document managers, own-clinic form)
    review/              admin review controls (doctor/clinic status, checks, qualification review, national ID reveal, action dialog)
    workspace/           shell/nav, StatCard/Panel, charts, registers, filter form, export menu, notification list, expiry scan button, district manager, doctor/clinic detail views
  lib/
    constants.ts         enums, labels, provinces/countries/specialties/days
    validations.ts       Zod schemas shared by API and forms
    auth.ts              getCurrentUser, requireUser, requirePageUser, homePathForRole
    session.ts           JWT sign/verify (jose), cookie constants (edge-safe)
    access.ts            isAdmin, isStaff, canAccessDoctor/Clinic, canManageClinic, canAccessDocument
    crypto.ts            AES-256-GCM encrypt/decrypt, HMAC index hash, national ID helpers
    prisma.ts, db-env.ts Prisma singleton and .env DATABASE_URL enforcement
    uploads.ts, storage.ts   validation (MIME + magic bytes); private storage drivers: local disk, Vercel Blob, S3-compatible
    rate-limit.ts        login/registration limiter: in-memory or Upstash Redis REST (per-instance or shared)
    services/            records, verification, clinics, notifications, expiry, exports, audit, users/registration
    queries/             public, portal, admin read models
    format.ts, client.ts, file-response.ts, search-params.ts
storage/uploads/         private documents for the local storage driver (ignored by git)
prisma/                  schema, migration, seed
scripts/prisma-env.mjs   Prisma CLI wrapper using the .env DATABASE_URL
vercel.json              daily Vercel Cron entry for /api/cron/expiry-alerts
```

Deployment notes (Vercel Hobby + Neon + Vercel Blob/R2) live in [`docs/DEPLOYMENT.md`](DEPLOYMENT.md).

## 4. Data model

Defined in `prisma/schema.prisma`; the initial migration `prisma/migrations/20261227000000_init/migration.sql` also installs the audit-immutability triggers.

### Enumerations

| Enum | Values |
|---|---|
| `Role` | `SUPER_ADMIN`, `REGISTRATION_OFFICER`, `DOCTOR` |
| `VerificationStatus` | `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`, `EXPIRED` |
| `QualificationStatus` | `PENDING`, `VERIFIED`, `REJECTED` |
| `Gender` | `MALE`, `FEMALE`, `OTHER` |
| `FacilityType` | `PRIVATE_CLINIC`, `POLYCLINIC`, `HOSPITAL`, `DIAGNOSTIC_CENTER` |
| `AffiliationRole` | `OWNER`, `VISITING_CONSULTANT`, `FULL_TIME_PRACTITIONER` |
| `DocumentType` | `PROFILE_PHOTO`, `NATIONAL_ID`, `MEDICAL_LICENSE`, `DEGREE_CERTIFICATE`, `CLINIC_LICENSE`, `OTHER` |
| `NotificationAudience` | `ADMINS`, `DOCTOR` |
| `NotificationType` | `APPLICATION_SUBMITTED`, `APPLICATION_APPROVED`, `APPLICATION_REJECTED`, `DOCUMENT_VERIFIED`, `DOCUMENT_REJECTED`, `LICENSE_EXPIRING`, `LICENSE_EXPIRED`, `RECORD_SUSPENDED`, `RECORD_REINSTATED`, `SYSTEM` |

### Entities

**`User`** — `id`, `email` (unique), `passwordHash` (bcrypt), `name`, `role`, `phone?`, `isActive`, `tokenVersion` (incremented on password change / disable to revoke issued JWTs), `lastLoginAt?`, timestamps. One-to-one optional `doctor` profile.

**`District`** — `name` (unique), `slug` (unique), `city`, `region`, `description?`, `latitude?`, `longitude?`, `isActive`. Referenced by clinics (`onDelete: Restrict`) so a district with clinics cannot be deleted; deactivate instead.

**`Doctor`** — `registrationNumber` (unique, `DOC-YYYY-NNNN`), optional `userId` (portal login, unique, `SetNull` on delete), `fullName`, identity fields (`nationalIdType`, `nationalIdEncrypted` (AES-256-GCM payload), `nationalIdHash` (unique HMAC index), `nationalIdLast4`), `gender`, `dateOfBirth`, `phone`, `email?`, `photoDocumentId?`, professional fields (`primarySpecialization`, `subSpecialties[]`, `biography?`, `languages[]`, `yearsOfExperience?`), licence fields (`licenseNumber` unique, `licenseIssueDate`, `licenseExpiryDate`), `isAcceptingPatients`, workflow fields (`verificationStatus`, `statusReason?`, `submittedAt`, `licenseVerifiedAt?/ById?`, `identityVerifiedAt?/ById?`, `reviewedAt?/ById?`, `createdById?`), timestamps. Indexed on status, specialty, expiry, name and creation date.

**`Qualification`** (many per doctor) — `title`, `institution`, `country`, `graduationYear`, `status` (`PENDING/VERIFIED/REJECTED`), `reviewNote?`, `verifiedAt?`, `verifiedById?`. Cascades when the doctor is deleted; certificate documents are attached via `Document.qualificationId`.

**`Clinic`** — `registrationNumber` (unique, `CLN-YYYY-NNNN`), `name`, `licenseNumber` (unique), `facilityType`, `districtId`, `address`, `latitude`, `longitude`, `phone`, `email?`, `description?`, `operatingHours` (JSON `{openTime, closeTime, days[], notes?}`), `consultationFeeMin`, `consultationFeeMax`, licence dates, workflow fields (`verificationStatus`, `statusReason?`, `submittedAt`, `licenseVerifiedAt?/ById?`, `reviewedAt?/ById?`, `createdById?`), timestamps.

**`DoctorClinic`** (many-to-many with attributes) — `doctorId`, `clinicId` (unique pair), `role`, `schedule` (JSON `{days[], start, end, notes?}`), `isActive`. Both relations cascade. A doctor may have **zero** affiliations (independent practitioner).

**`Document`** — `type`, `title`, `storageKey` (unique random key, never the client file name), `originalName`, `mimeType`, `sizeBytes`, optional `doctorId`, `clinicId`, `qualificationId`, `uploadedById`, `createdAt`. The file is stored under the random `storageKey` by the active storage driver (local disk `storage/uploads/<key>`, Vercel Blob or S3-compatible object storage); the database row is the only pointer.

**`Notification`** — `audience` (`ADMINS` | `DOCTOR`), `userId?` (doctor portal user), optional `doctorId`, optional `clinicId`, `type`, `severity`, `title`, `message`, `actionUrl?`, `dedupeKey?` (unique — prevents duplicate expiry alerts), `readAt?`, `createdAt`. Admin notifications have `userId = null` and `audience = ADMINS`.

**`AuditLog`** — append-only: `actorId?` (`onDelete: NoAction`), `actorName`, `actorRole`, `action`, `entityType`, `entityId?`, `summary`, `metadata` (JSON), `ipAddress?`, `userAgent?`, `createdAt`. PostgreSQL triggers `AuditLog_no_update_delete` and `AuditLog_no_truncate` (function `prevent_audit_log_mutation()`) raise exceptions on `UPDATE`, `DELETE` and `TRUNCATE`, so even the table owner cannot rewrite history. The seed script temporarily disables user triggers (`ALTER TABLE "AuditLog" DISABLE TRIGGER USER`) solely to reset the demo database.

**`Counter`** — atomic sequence rows (`doctor:2026`, `clinic:2026`) incremented with `UPDATE … RETURNING` inside the registration transaction to produce gap-free yearly registration numbers.

### Entity relationships

```
District 1───* Clinic *───* Doctor (through DoctorClinic)
User 1───0..1 Doctor 1───* Qualification
Doctor 1───* Document        Clinic 1───* Document        Qualification 1───* Document
User 1───* Notification      Doctor/Clinic 1───* Notification (optional links)
User 1───* AuditLog (actor, NoAction)
```

## 5. Authentication & session flow

1. `POST /api/auth/login` is rate-limited per IP (40 attempts / 15 min) and per IP+email (8 attempts / 15 min, fixed window in `src/lib/rate-limit.ts` — in-memory by default, or shared across instances through Upstash Redis when configured), verifies the bcrypt hash, refuses inactive accounts, signs a JWT with `jose` (HS256, `sub`, `role`, `tv` = `tokenVersion`, 8 h expiry) and sets it as the `medreg_session` cookie: `HttpOnly`, `SameSite=Lax`, `Secure` in production, `Path=/`. `lastLoginAt` is updated and `LOGIN_SUCCEEDED` is audited with the client IP and user agent. Invalid credentials return the same generic `401 INVALID_CREDENTIALS` whether or not the email exists.
2. `middleware.ts` (edge) verifies signature and expiry only. It redirects unauthenticated workspace requests to `/login?next=…`, redirects a signed-in user away from a workspace that does not match their role, sends signed-in users away from `/login` and `/register`, blocks unauthenticated access to protected API prefixes (except the public doctor photo route `/api/doctors/[id]/photo`) and blocks `/api/admin/*` for non-admins and `/api/export/*` for doctors. It also enforces a same-origin `Origin`/`Host` match on every non-GET `/api/*` mutation (cron excluded because it is server-to-server).
3. Server-side `getCurrentUser()` loads the user from the database, rejects missing/inactive users and tokens whose `tv` no longer equals `tokenVersion`, and returns a `SafeUser` (`id`, `email`, `name`, `role`, `phone`, `isActive`, `tokenVersion`). `requireUser()` throws `401` in route handlers; `requirePageUser(roles?)` redirects to `/login` or the user's home workspace in pages.
4. `POST /api/auth/logout` clears the cookie. `POST /api/auth/change-password` verifies the current password, hashes the new one and increments `tokenVersion`, invalidating every other session.

The role → home mapping is `SUPER_ADMIN → /admin`, `REGISTRATION_OFFICER → /officer`, `DOCTOR → /portal`.

## 6. Authorization model

`src/lib/access.ts` centralises record-level decisions:

| Helper | Rule |
|---|---|
| `isAdmin(user)` | `role === SUPER_ADMIN` |
| `isStaff(user)` | `SUPER_ADMIN` or `REGISTRATION_OFFICER` |
| `canAccessDoctor(user, doctor)` | staff, or the doctor whose `doctor.userId === user.id` |
| `canAccessClinic(user, clinic)` | staff; a doctor with an active affiliation; or a doctor who is `OWNER` of the clinic |
| `canManageClinic(user, clinic)` | staff, or the owning doctor |
| `canAccessDocument(user, doc)` | derived from the parent doctor / clinic / qualification (staff or owner doctor) |

Service-level rules layered on top:

- Only admins can change verification status, set verification checks, review qualifications, reveal national IDs, manage districts, manage users & access (create/edit staff accounts, reset passwords, activate/deactivate) and read the audit trail. `/api/admin/*` returns 403 for everyone else.
- Non-admin edits to **suspended** records are rejected with `403 RECORD_SUSPENDED` (doctor profile, qualifications, documents, clinic updates/documents, non-staff affiliations).
- Any non-admin mutation of a doctor or clinic (profile edit, qualification added, document uploaded to the record, clinic edit, affiliation change) sets the record back to `PENDING`, clears nothing else and is audited. Exceptions that preserve status: profile **photo** upload and the doctor's **availability** toggle.
- New clinics created by a doctor through `POST /api/clinics` are forced to `ownerDoctorId = doctor.id`, `role = OWNER`, `schedule = null` and start as `PENDING`; the client cannot pick another owner.
- Qualification review and check toggles are refused on `REJECTED` applications (`409`), which must be reopened first.
- Public queries (`src/lib/queries/public.ts`) filter `verificationStatus = VERIFIED` and additionally require an unexpired licence before exposing a profile as verified. Non-verified records are `notFound()` to the public.

## 7. Verification workflow

State machine implemented in `src/lib/services/verification.ts`:

```
                 ┌──────────── approve ────────────┐
                 │                                  ▼
  (new) ──► PENDING ──reject──► REJECTED        VERIFIED ──suspend──► SUSPENDED
                 ▲                 │                  │                    │
                 │                 │                  │ suspend            │
                 ├──── reopen ─────┴──────────────────┴────────────────────┤
                 │                                                         │
                 └────────────────────────── reopen ────────────────────────┘
  PENDING/VERIFIED ── expiry scan (licence date passed) ──► EXPIRED ──reopen──► PENDING
```

| Action | Allowed from | Preconditions |
|---|---|---|
| Doctor `APPROVE` | `PENDING`, `SUSPENDED`, `EXPIRED` | `identityVerifiedAt` set, `licenseVerifiedAt` set, ≥ 1 `VERIFIED` qualification, licence expiry ≥ today; otherwise `409 CHECKLIST_INCOMPLETE` |
| Doctor `REJECT` | `PENDING` | note ≥ 5 characters |
| Doctor `SUSPEND` | `VERIFIED` | note ≥ 5 characters |
| Doctor `REOPEN` | `REJECTED`, `SUSPENDED`, `EXPIRED` | sets `PENDING`, clears the reason |
| Clinic `APPROVE` | `PENDING`, `SUSPENDED`, `EXPIRED` | `licenseVerifiedAt` set and licence expiry ≥ today |
| Clinic `REJECT` | `PENDING` | note ≥ 5 characters |
| Clinic `SUSPEND` | `VERIFIED` | note ≥ 5 characters |
| Clinic `REOPEN` | `REJECTED`, `SUSPENDED`, `EXPIRED` | sets `PENDING` |

Illegal transitions (e.g. approving an already rejected record) return `409 INVALID_STATE`. Every transition updates `reviewedAt/By`, records a reason where applicable, creates a doctor notification (for decisions that affect the doctor's own account) and writes an audit entry, all in one transaction.

Verification checks (`POST /api/admin/doctors/[id]/verify` with `{check: "IDENTITY" | "LICENSE", verified}`; clinics use only `LICENSE`) stamp or clear the corresponding timestamp and verifying admin.

## 8. Public directory, search and map

- `GET /api/public/doctors` and the `/doctors` page share the same filter semantics: free-text `q` (name, registration number, licence number, specialty, sub-specialties, biography, clinic name), `specialty`, `district`, `clinic`, `language`, `gender`, `available` (`true` = accepting patients), `minFee`/`maxFee` (via linked clinics), `sort` (`name`, `newest`, `experience`, `relevance`) and pagination. Only `VERIFIED`, unexpired doctors are returned.
- `/clinics` filters by `q`, `type`, `district`, `doctor`, `openDay` and sorts by name/newest; only `VERIFIED`, unexpired clinics are listed.
- `/map` (Leaflet, client-side) loads verified clinics from `getMapClinics()` (also exposed as `GET /api/public/map`): every verified clinic is a facility marker at its GPS coordinates, and its popup lists the verified doctors practising there with links to their profiles and the facility page. A district filter and facility-type toggles refine the markers and the side panel. Doctors without a clinic (independent practitioners) have no facility coordinates and are therefore reached through the directory rather than the map. Map tiles come from OpenStreetMap and no API key is required.
- The public API is cache-friendly (`Cache-Control: no-store` is not required; responses are small JSON) and never exposes PII, pending records, internal notes or document keys.

## 9. Expiry alerts

`src/lib/services/expiry.ts`:

1. **Mark expired** — doctors and clinics in `PENDING`/`VERIFIED` whose `licenseExpiryDate` is before today become `EXPIRED`; a `LICENSE_EXPIRED` notification is created for the doctor (and for admins), with audit actions `DOCTOR_LICENSE_EXPIRED` / `CLINIC_LICENSE_EXPIRED`.
2. **Warn expiring** — records expiring within the next 30 days get a `LICENSE_EXPIRING` notification with a `dedupeKey` like `LICENSE_EXPIRING:doctor:<id>:<YYYY-MM-DD of expiry>` so repeat scans never spam.
3. **Dispatch** — for each new notification, email (Resend) and SMS (Twilio) are attempted when configured; failures are logged, never thrown. Dashboard notifications are always stored.

Triggers: `POST /api/admin/expiry-scan` (admin button on the dashboard) and `GET|POST /api/cron/expiry-alerts` authenticated by `Authorization: Bearer <CRON_SECRET>` or `?secret=<CRON_SECRET>` (constant-time compared). `vercel.json` schedules a daily cron at 06:00 UTC.

## 10. Exports

`GET /api/export/doctors` and `GET /api/export/clinics` accept the same filter parameters as the registers plus `format=csv|xlsx|pdf` (default `csv`). Staff only (doctors get `403`). Rows are capped at 5,000 for CSV/XLSX and 400 for PDF. CSV is generated with RFC 4180 escaping and a UTF-8 BOM so Excel renders non-ASCII names correctly; XLSX uses `exceljs` with styled header rows; PDF uses `pdf-lib` with the bundled Manrope font, a header, generated timestamp, active filters and a paginated table. Responses use `Content-Disposition: attachment` and `Cache-Control: no-store`, and each export writes an `EXPORT_GENERATED` audit entry with the resource, format, filters, row count and truncation flag.

## 11. File storage

`src/lib/uploads.ts` (validation) and `src/lib/storage.ts` (persistence) are the only modules that touch uploaded files:

- `prepareUpload` enforces size (`MAX_UPLOAD_BYTES`, default 5 MB) and content type by sniffing **magic bytes** (`%PDF`, JPEG `FF D8 FF`, PNG signature, RIFF/WEBP) rather than trusting the browser-provided MIME type, and returns a normalised `PreparedUpload` (buffer, mime, extension, sanitised original name).
- `storeUpload` → `persistBuffer` writes the validated buffer under a server-generated storage key (`<folder>/<uuid>.<ext>`, where `<folder>` defaults to `YYYY/MM`) through the active **storage driver** (`src/lib/storage.ts`):
  - `local` (default) — `UPLOAD_DIR` (default `storage/uploads`, outside `public/`). Keys are checked against a strict pattern and resolved beneath the upload root so path traversal is structurally impossible.
  - `vercel-blob` — Vercel Blob objects written with `access: "private"`, no random suffix and no overwrite. Selected automatically when `STORAGE_DRIVER` is unset and a connected Blob store has injected `BLOB_READ_WRITE_TOKEN` / `BLOB_STORE_ID`.
  - `s3` — any S3-compatible store (Cloudflare R2, Backblaze B2, AWS S3, MinIO, Supabase Storage) using `@aws-sdk/client-s3` with `S3_BUCKET`, `S3_REGION`, optional `S3_ENDPOINT` (path-style by default for custom endpoints), `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`. The bucket stays private; no public ACLs or presigned URLs are created.
  - The SDK for each remote driver is imported lazily (`await import(...)`) and both packages are listed in `serverExternalPackages`, so local mode never loads them and the unused driver stays out of the hot path. Calling any storage function with the local driver on Vercel (`VERCEL=1`) raises an explicit configuration error.
- `readStoredFile` / `deleteStoredFile(s)` / `storedFileExists` are the driver-agnostic operations used by the download route, public photo route and upload-rollback paths. `deleteStoragePrefix` removes every object under a key prefix and is used only by the seed reset. All failures to locate a file surface as `404 FILE_MISSING` (document route) or `404` (photo route).
- Original filenames are stored only as metadata; the client never influences the storage key.

Downloads go through `GET /api/documents/[id]`: session required, `canAccessDocument` checked, `X-Content-Type-Options: nosniff`, `Content-Disposition: inline` (or `attachment` with `?download=1`), `Cache-Control: private, no-store`. Documents are never reachable by URL guess: the storage directory is not served by Next.js, and remote objects are private and streamed back only after the authorization check. Public doctor photos use `GET /api/doctors/[id]/photo`, which only serves the `PROFILE_PHOTO` of a `VERIFIED` doctor (the remote blob is proxied through the app, never exposed as a public URL).

The seed (`prisma/seed.ts`) stores its sample PDFs through `persistBuffer` as well, so `npm run db:seed` works against whichever driver is configured (local, Vercel Blob or S3) and clears the previous `seed/` prefix first.

## 12. Notifications

`NotificationList` (portal and admin) renders rows with severity styling, type icons, relative/absolute timestamps and optional action links. Unread counts are computed per user/audience. Marking read is `PATCH /api/notifications/[id]/read` and `POST /api/notifications/read-all`; a user can only touch their own notifications (doctors) or admin-audience notifications (admins). Registration officers do not receive inbox notifications.

## 13. Error handling and validation

- All request bodies are parsed with Zod schemas in `src/lib/validations.ts` (trimming, length limits, enum checks, cross-field refinements such as fee ranges, licence issue ≤ expiry, password rules). Validation failures return `422` with `{error, code: "VALIDATION_ERROR", fieldErrors}`.
- `ApiError` carries `status`, `code`, optional `fieldErrors` and `details`; `jsonError` maps it to a consistent JSON envelope and hides unexpected error internals with `500 INTERNAL_ERROR` while logging server-side.
- The client `apiRequest` converts error envelopes into `ApiClientError`, and forms use `errorFor(error, field)` to surface field-level messages and `FormAlert` for the form-level message.
- Database uniqueness conflicts (for example a duplicate national ID hash or licence number) are translated into friendly `409` messages by the services.

## 14. Design trade-offs

- **Custom JWT sessions instead of NextAuth**: fewer dependencies, full control of cookie flags, `tokenVersion` revocation and edge-compatible verification (`jose` works in middleware while `bcrypt`/Prisma stay in Node).
- **Route handlers + client `fetch` rather than Server Actions**: the brief requires a documented REST API; pages and API share the same service layer, so there is a single implementation of every rule.
- **Private-by-default storage with pluggable drivers**: the brief asks for a secure local upload handler, and Option A hosting needs object storage. `uploads.ts` depends only on a small key-based interface in `storage.ts` (local disk, Vercel Blob, S3-compatible), so documents are never public in any mode, callers are unchanged when the driver changes, and the SDKs load lazily only for the active driver.
- **Optional Upstash instead of a mandatory Redis**: local development and single-server installs keep working with zero extra services (in-memory limiter); serverless deployments can opt into shared counters with two environment variables, and Upstash outages degrade to the in-memory limiter rather than locking users out.
- **Append-only audit through database triggers**: application code alone could be bypassed by a bug or a migration; triggers make the log immutable at the storage layer.
- **No charting library**: the dashboards use small hand-written SVG/CSS chart components to match the visual language and keep the bundle small.
