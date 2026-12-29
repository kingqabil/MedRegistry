# Security

This document describes the controls implemented in MedRegistry and the operational steps needed to run it safely. The design follows OWASP ASVS themes: authentication, session management, access control, input validation, cryptography, file uploads, logging and privacy.

## 1. Threat model (summary)

| Asset | Threat | Primary controls |
|---|---|---|
| Doctor PII (national ID, DOB, contact details) | Unauthorised reading, leakage in logs or public pages | AES-256-GCM encryption at rest, masked display, admin-only reveal, `PII_ACCESSED` audit, public projections exclude PII |
| Uploaded identity / licence documents | Unauthorised download, malicious file upload, path traversal | Private storage only (local disk outside `public/`, or private Vercel Blob / S3-compatible objects with no public URL), randomised server-generated storage keys, access-checked streaming route, magic-byte validation, size limit, `nosniff` |
| Verification integrity | Officer self-approval, forged status changes, replay | Server-side RBAC on every handler, state machine in the service layer, DB-backed checks (not just JWT claims), audit trail |
| Audit trail | Tampering or deletion by a privileged user or bug | Append-only PostgreSQL triggers on `UPDATE`, `DELETE`, `TRUNCATE`; no API to modify it |
| Accounts | Credential stuffing, brute force, session hijacking, stale sessions after password change | bcrypt, rate limiting, generic login errors, HttpOnly/SameSite/Secure cookie, 8 h expiry, `tokenVersion` revocation, account deactivation |
| Registry data | CSRF from another site, XSS, SQL injection | Same-origin check on API mutations, React escaping + no `dangerouslySetInnerHTML`, Prisma parameterised queries |
| Exports | Bulk exfiltration | Staff-only, row caps, audited with actor and filters |
| Cron endpoint | Unauthorised triggering | Shared secret, constant-time comparison, 503 when unset |
| Expiry alerts | Duplicate spam | Unique `dedupeKey` per record and expiry date |

## 2. Authentication and sessions

- **Passwords** — hashed with `bcryptjs` (cost factor 10), never stored or logged in plaintext. Password policy: 8–72 characters, at least one uppercase, one lowercase and one digit. Change-password verifies the current password and refuses reuse of the same password.
- **Session token** — JWT signed with HS256 (`jose`) using `AUTH_SECRET` (≥ 32 characters enforced at signing time). Claims: `sub` (user id), `email`, `name`, `role`, `tv` (`tokenVersion`), `iat`, `exp` (8 hours). The role claim is only used by middleware for fast redirects; every page and route handler reloads the user from the database with `getCurrentUser()` and compares `tv` to the stored `tokenVersion`.
- **Cookie** — `medreg_session`, `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure` in production, `maxAge` 8 h. Not readable by JavaScript; `SameSite=Lax` prevents cross-site POSTs from carrying it (and the origin check adds defence in depth).
- **Revocation** - changing a password increments `tokenVersion`, invalidating every other JWT immediately. Deactivating a user (`isActive = false`) blocks both login and existing sessions. Super admins can also reset any account's password (`POST /api/admin/users/{id}/password`), which increments that account's `tokenVersion` and revokes all of its sessions; passwords are one-way bcrypt hashes and are never viewable or recoverable.
- **Rate limiting** — fixed-window counters in `src/lib/rate-limit.ts`: login 40 requests / 15 min per IP and 8 / 15 min per IP+email (reset on success); public doctor registration 8 / hour per IP. Exceeding returns `429` with `Retry-After`. The default backend is in-memory (per process — fine for local development and a single server instance, approximate on serverless). When `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` are set, counters live in Upstash Redis and are shared by every instance via an atomic Lua script (`INCR` + `PEXPIRE`); only SHA-256 hashes of limiter keys are stored (`medreg:ratelimit:<hash>`), so IPs and emails never enter the Redis keyspace. If Upstash is unreachable the limiter logs (at most once per minute) and fails open to the in-memory backend so an outage cannot block sign-ins. For high-assurance production also consider an edge/WAF limiter.
- **Login responses** — wrong email and wrong password produce the same `401 INVALID_CREDENTIALS` message and timing profile is dominated by the bcrypt compare.

## 3. Authorization

Three layers, all server-side:

1. **Middleware** (`src/middleware.ts`) — verifies the JWT signature/expiry and blocks workspace paths whose role does not match (`/admin` → `SUPER_ADMIN`, `/officer` → `REGISTRATION_OFFICER`, `/portal` → `DOCTOR`), redirects signed-in users away from `/login` and `/register`, requires a session for protected API prefixes (except the public doctor photo), blocks `/api/admin/*` for non-admins and `/api/export/*` for doctors.
2. **Handlers** (`requireUser`, `requireRole(...)` from `src/lib/rbac.ts`) — database-backed user loading with role checks for every privileged endpoint and page (`requirePageUser([...])`).
3. **Record-level checks** (`src/lib/access.ts` and the services) — ownership for doctor records, ownership/affiliation for clinics, `OWNER` protection, document access derived from the parent record, and status-based locks (`RECORD_SUSPENDED` for non-admin edits to suspended records; `REJECTED` records locked until reopened).

Explicit non-admin restrictions:

- Registration officers cannot approve, reject, suspend or reopen records, toggle verification checks, review qualifications, reveal national IDs, manage districts, view the audit trail or call any `/api/admin/*` endpoint.
- Doctors cannot list the registers, export data, access other doctors' or clinics' records/documents, or choose another owner when creating a clinic (server forces `ownerDoctorId` to the caller's own doctor record).
- Public endpoints only return `VERIFIED` records with unexpired licences and never include PII, internal notes, status reasons for non-public states, or document storage keys.

## 4. Protection of personal data

- **Encryption at rest (application level)** — national ID / passport numbers are encrypted with **AES-256-GCM** (`src/lib/crypto.ts`, key from `PII_ENCRYPTION_KEY`, 32 bytes as 64 hex chars or base64). Stored format: `v1.<iv>.<authTag>.<ciphertext>` (base64url parts) with a random 96-bit IV per value. The plaintext is never stored in the database, logs or audit metadata.
- **Searchable index** — `nationalIdHash` = HMAC-SHA256 of the normalised number (`trim`, uppercase, strip spaces and hyphens) using `PII_ENCRYPTION_KEY` with the context prefix `national-id:`, giving uniqueness without exposing the value. `nationalIdLast4` supports masked display (`•••• •••• •••• 1234`).
- **Reveal workflow** — only `SUPER_ADMIN` can call `GET /api/admin/doctors/{id}/national-id`. The handler decrypts in memory, writes the `PII_ACCESSED` audit entry first, returns the value with `Cache-Control: no-store`, and never logs it. The UI shows the masked value by default.
- **Key management** — `AUTH_SECRET` and `PII_ENCRYPTION_KEY` come from the environment only; `.env` is git-ignored and `.env.example` contains placeholders. Rotating the PII key requires re-encrypting existing rows (not automated).
- **Public data minimisation** — public doctor projections include name, specialty, qualifications, biography, languages, experience, licensure status and clinic associations; never national ID, date of birth, personal phone/email, or uploaded documents. Doctor contact details are reachable only through the clinic's public phone.
- **Logging hygiene** — `console.error` calls log error objects, not request bodies; audit metadata is structured and excludes passwords, tokens and plaintext national IDs.

## 5. Input validation

- Every JSON body, multipart payload and query parameter is parsed with Zod schemas in `src/lib/validations.ts` (strict objects on updates, enum checks, length limits, date formats, regexes for names, phone, licence numbers and slugs, cross-field refinements such as fee min ≤ max, licence issue ≤ expiry, schedule end > start, graduation year bounds).
- Validation errors are returned as `422 VALIDATION_ERROR` with per-field messages. Database-level constraints (unique emails, national ID hash, licence numbers, registration numbers, unique affiliations) are mapped to `409 DUPLICATE_RECORD` with friendly field errors.
- Prisma is used exclusively with parameterised queries; there is no raw SQL built from user input.
- Output encoding is React's default escaping. The codebase does not use `dangerouslySetInnerHTML`.

## 6. CSRF and browser security

- **CSRF** — for every non-GET `/api/*` request that carries an `Origin` header, middleware requires `Origin` host == `Host`/`X-Forwarded-Host`; otherwise `403 CSRF_BLOCKED`. Combined with `SameSite=Lax` cookies this prevents cross-site state changes. Cron requests are server-to-server and excluded (authenticated by secret instead).
- **Response headers** (`next.config.ts`): `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()`, `poweredByHeader` disabled.
- **Recommended additions at the edge / proxy** (not enforced by the app so that local development and Leaflet tiles keep working): a strict `Content-Security-Policy` (script/style `'self'`; `img-src 'self' data: blob: https://*.tile.openstreetmap.org`; `connect-src 'self'`), HSTS, and TLS termination. When behind a proxy, make sure it overwrites `X-Forwarded-For`/`X-Forwarded-Host` so audit IPs and the origin check cannot be spoofed.
- **Dependency hygiene** — `npm audit` is not part of the build; run it in CI. Keep Next.js and Prisma on patched releases.

## 7. File uploads and downloads

| Control | Implementation (`src/lib/uploads.ts`, `src/lib/storage.ts`) |
|---|---|
| Storage location | Driver selected by `STORAGE_DRIVER` (or auto-detected Vercel Blob on Vercel): **local** — `UPLOAD_DIR` (default `storage/uploads`), outside `public/`, never served statically by Next.js; **vercel-blob** — objects written with `access: "private"`; **s3** — private bucket on any S3-compatible store (R2, B2, AWS S3, MinIO). No public URLs, public ACLs or presigned links are ever created or returned. Calling storage on Vercel with the local driver fails closed with a configuration error |
| File naming | Server-generated random `storageKey` (`<folder>/<uuid>.<ext>`), validated against a strict pattern and checked to stay under the upload root in the local driver; the client filename is metadata only — no path traversal, key injection or overwrite possible |
| Key hygiene | Remote objects are read only through the app using the store credentials; the browser only ever sees `/api/documents/[id]` or `/api/doctors/[id]/photo`. Remote driver config is server-only (no `NEXT_PUBLIC_` storage variables) |
| Size limit | `MAX_UPLOAD_BYTES` (default 5,242,880 bytes) enforced before reading the full buffer, plus Next's `serverActions.bodySizeLimit` and multipart parsing limits |
| Type validation | Magic-byte sniffing: `%PDF-`, `FF D8 FF` (JPEG), `89 50 4E 47` (PNG), `RIFF….WEBP`. The declared MIME type is not trusted. Images-only restriction for profile photos. Allowed sets per endpoint (e.g. clinic documents only `CLINIC_LICENSE` / `OTHER`) |
| Access control | `GET /api/documents/[id]` requires a session and `canAccessDocument` (staff, owning doctor, or actively affiliated doctor for clinic docs); every view is audited (`DOCUMENT_VIEWED`) |
| Response hardening | `X-Content-Type-Options: nosniff`, `Content-Disposition: inline` (or `attachment` with `?download=1`), `Cache-Control: private, no-store, max-age=0`; stored MIME type is one of the validated safe types |
| Public photos | `GET /api/doctors/[id]/photo` serves only the `PROFILE_PHOTO` of a `VERIFIED` doctor, with a short public cache lifetime. With remote drivers the private object is proxied through the route (never redirected to a public blob URL) |
| Orphan cleanup | Storage files are written before the database transaction; on transaction failure the written file is deleted via `deleteStoredFiles`; deleting a doctor/clinic cascades document rows; the seed reset clears its `seed/` prefix through `deleteStoragePrefix` |

Deployment note: local disk storage is only appropriate for a single server with a private persistent volume. Serverless or multi-instance deployments must use `vercel-blob` or `s3` (see [`DEPLOYMENT.md`](DEPLOYMENT.md)); both keep objects private and keep access checks in the application. Switching drivers does not migrate existing objects, so configure the driver before seeding/uploading and move old objects explicitly if you change later.

Platform note: Vercel Functions accept request bodies up to about 4.5 MB, so the default 5 MB per-file limit cannot be reached there with a single-file request; lower `MAX_UPLOAD_BYTES` (e.g. 2–3 MB) for Vercel deployments.

## 8. Audit trail integrity

- `AuditLog` rows are written inside the same transaction as the change they describe (where Prisma interactive transactions are used) via `writeAudit`.
- PostgreSQL triggers installed by the initial migration (`prevent_audit_log_mutation()` with `AuditLog_no_update_delete` and `AuditLog_no_truncate`) raise an exception on every `UPDATE`, `DELETE` and `TRUNCATE` attempt, regardless of role or application path.
- `AuditLog.actorId` references `User` with `onDelete: NoAction`, so an actor who has history cannot be deleted, and the denormalised `actorName`/`actorRole` snapshot remains readable even if the user is later renamed.
- What is recorded: successful logins, logouts, password changes, registrations, profile/clinic edits, qualification and document additions, affiliation changes, verification check toggles, every status transition with the reason, qualification reviews, PII reveals, document views, exports (format, filters, row count), district changes, user create/update/password-reset, expiry scans and expiry-driven status changes, with client IP and user agent.
- The seed script's temporary `DISABLE TRIGGER USER` is strictly a demo-reset convenience and is never compiled into the application.

## 9. Verification integrity rules

- Approval is impossible without the required evidence: doctor approval requires identity verified, licence verified, licence unexpired and ≥ 1 verified qualification; clinic approval requires a verified, unexpired licence. The checks are evaluated inside the transaction against the database, so concurrent changes cannot bypass them.
- Non-admin edits always invalidate a verified/pending state by returning the record to `PENDING`, which removes it from the public directory until an admin re-approves. Profile photos and the availability toggle are the only exceptions, and neither affects verification evidence.
- Suspended records are frozen for non-admin edits; rejected records must be reopened before checks or qualification reviews can continue.
- Only admin-audience notifications exist for admins; officers have no inbox. Doctor notifications are scoped by `recipientId = user.id`.

## 10. Operational checklist for production

- [ ] Set strong unique `AUTH_SECRET`, `PII_ENCRYPTION_KEY` and `CRON_SECRET`; store them in a secret manager, never in git.
- [ ] Run PostgreSQL with TLS and least-privilege credentials (the app role needs DML on application tables; triggers still apply).
- [ ] Serve behind HTTPS with HSTS and a CSP as described above; ensure `X-Forwarded-For` is overwritten by the proxy.
- [ ] Keep uploads private: on a single server, put `storage/uploads` on a private persistent volume with filesystem permissions limited to the app user; on serverless/multi-instance hosts use `STORAGE_DRIVER=vercel-blob` (connected Blob store, private access) or `STORAGE_DRIVER=s3` with a private bucket and write-only/read-write keys scoped to that bucket. Back up files together with the database.
- [ ] Run `npm run db:migrate` on deploy; never `db:push`.
- [ ] Run more than one instance or use serverless? Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` so rate limits are shared, or put an edge/WAF limiter in front of the app.
- [ ] Schedule the expiry job (Vercel Cron in `vercel.json` or an external scheduler calling `/api/cron/expiry-alerts` with the bearer secret).
- [ ] Configure Resend/Twilio only if email/SMS delivery is required; rotate their keys independently.
- [ ] Remove or change the demo seed accounts before going live (`npm run db:seed` is destructive and intended for demos only).
- [ ] Run `npm audit` and dependency updates in CI; monitor logs for spikes in `403`, `409 RECORD_SUSPENDED`, `PII_ACCESSED` and exported row counts.
