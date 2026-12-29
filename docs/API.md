# REST API

Base URL: `/api`. All endpoints exchange JSON unless noted. Requests may include the session cookie `medreg_session`; browsers send it automatically on same-origin requests.

## Conventions

### Authentication & roles

| Requirement | Behaviour when missing / wrong role |
|---|---|
| Public | No session needed |
| Authenticated (`requireUser`) | `401 UNAUTHORIZED` |
| Staff (`SUPER_ADMIN` or `REGISTRATION_OFFICER`) | `403 FORBIDDEN` for doctors |
| Admin (`SUPER_ADMIN`) | `403 FORBIDDEN` for everyone else |

Middleware additionally blocks unauthenticated calls to the protected prefixes (`/api/doctors`, `/api/clinics`, `/api/affiliations`, `/api/documents`, `/api/notifications`, `/api/admin`, `/api/export`) except the public photo route, and rejects cross-origin non-GET `/api/*` requests (`403 CSRF_BLOCKED`) unless the `Origin` host matches the request host. Server-side role checks are repeated in every handler.

### Response envelopes

Success responses vary per endpoint (documented below); mutation endpoints typically return the created/updated object or `{ success: true }`. Errors always use:

```json
{ "error": "Human readable message", "code": "MACHINE_CODE", "fieldErrors": { "field": ["message"] } }
```

`code` is one of `VALIDATION_ERROR` (422), `INVALID_CREDENTIALS` (401), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `ACCOUNT_DISABLED` (403), `RECORD_SUSPENDED` (403), `CSRF_BLOCKED` (403), `NOT_FOUND` (404), `INVALID_STATE` (409), `CHECKLIST_INCOMPLETE` (409), `DUPLICATE_RECORD` (409), `LAST_SUPER_ADMIN` (409), `INVALID_FORM_DATA` (400), `INVALID_FORMAT` (400), `SELF_ROLE_CHANGE` (422), `SELF_DEACTIVATION` (422), `ROLE_TRANSITION_NOT_ALLOWED` (422), `RATE_LIMITED` (429), `INTERNAL_ERROR` (500). `fieldErrors` is present on validation failures only.

### Status codes used

`200 OK`, `201 Created`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `422 Unprocessable Entity`, `429 Too Many Requests`, `500 Internal Server Error`.

### Key enums

- `role`: `SUPER_ADMIN`, `REGISTRATION_OFFICER`, `DOCTOR`
- `verificationStatus`: `PENDING`, `VERIFIED`, `REJECTED`, `SUSPENDED`, `EXPIRED`
- `qualificationStatus`: `PENDING`, `VERIFIED`, `REJECTED`
- `facilityType`: `PRIVATE_CLINIC`, `POLYCLINIC`, `HOSPITAL`, `DIAGNOSTIC_CENTER`
- `affiliationRole`: `OWNER`, `VISITING_CONSULTANT`, `FULL_TIME_PRACTITIONER`
- `documentType`: `PROFILE_PHOTO`, `NATIONAL_ID`, `MEDICAL_LICENSE`, `DEGREE_CERTIFICATE`, `CLINIC_LICENSE`, `OTHER`
- `gender`: `MALE`, `FEMALE`, `OTHER`
- `schedule`: `{ "days": ["Mon","Wed"], "start": "16:00", "end": "20:00", "notes": "optional" }`
- `operatingHours`: `{ "openTime": "09:00", "closeTime": "17:00", "days": ["Mon", …], "notes": "optional" }`

### Dates, uploads, pagination

- Dates in JSON payloads are `YYYY-MM-DD` strings; timestamps in responses are ISO-8601 UTC.
- Multipart endpoints accept `multipart/form-data`. Files are validated by magic bytes (`application/pdf`, `image/jpeg`, `image/png`, `image/webp`) and a 5 MB limit. Oversized or unsupported files return `422` with `fieldErrors.file`.
- List endpoints accept `page` (default 1) and `pageSize` (default 12 in the app, max 100 in the schema) and return `{ items, total, page, pageSize, totalPages }` unless stated otherwise.

---

## 1. Authentication

### `POST /api/auth/login` — public
Body: `{ "email": "admin@medreg.health", "password": "…" }`.
Sets the `medreg_session` cookie (HttpOnly, SameSite=Lax, 8 h). Rate-limited per IP (40 / 15 min) and per IP+email (8 / 15 min) → `429` with `Retry-After`.

```json
{ "user": { "id": "…", "email": "admin@medreg.health", "name": "…", "role": "SUPER_ADMIN" }, "redirectTo": "/admin" }
```

Errors: `401 INVALID_CREDENTIALS`, `403 ACCOUNT_DISABLED`, `422 VALIDATION_ERROR`, `429`.

### `POST /api/auth/logout` — authenticated
Clears the cookie. `{ "success": true }`. Audited as `LOGOUT`.

### `GET /api/auth/me` — authenticated
Returns `{ user: { id, email, name, role, phone }, doctorId }` where `doctorId` is the caller's doctor record id for `DOCTOR` accounts and `null` otherwise. `401` if no valid session.

### `POST /api/auth/change-password` — authenticated
Body: `{ "currentPassword": "…", "newPassword": "…" }`. `newPassword` needs 8–72 characters with upper, lower and a digit. Increments `tokenVersion` (other sessions are invalidated) and re-issues the cookie for the current session. Errors: `400 INVALID_PASSWORD`, `400 SAME_PASSWORD`, `422`.

---

## 2. Public directory (no session)

Only `VERIFIED` doctors and clinics with an unexpired licence are visible. Pending, rejected, suspended and expired records return `404`.

### `GET /api/public/doctors`
Query: `q` (name, registration/licence number, specialty, clinic name), `specialty`, `district` (district id or slug), `clinic` (clinic id), `license` (licence number fragment), `accepting` (`1`/`true`), `page`, `pageSize` (default 9).
Response: `{ items, total, page, pageSize, totalPages }` of public doctor cards (registration number, full name, primary and sub-specialties, years of experience, languages, accepting-patients flag, photo flag, active verified affiliations with clinic name/district/schedule).

### `GET /api/public/doctors/{id}`
Response: `{ doctor }` — public profile with verified qualifications, verified affiliations/clinics (address, district, GPS, hours, fees) and no PII.

### `GET /api/public/clinics`
Query: `q`, `type` (facility type), `district`, `specialty` (clinics with a verified doctor in that specialty), `page`, `pageSize` (default 9).
Response: paginated clinic cards.

### `GET /api/public/clinics/{id}`
Response: `{ clinic }` — facility details, hours, fees, district, and the verified doctors practising there.

### `GET /api/public/map`
Response: `{ clinics: [...] }` — every verified clinic with coordinates, facility type, district, operating hours, fee range, and its active verified doctors (for popups and the side panel).

### `GET /api/public/districts`
Response: `{ districts: [{ id, name, slug, city, region, latitude, longitude }] }` (active districts only).

### `GET /api/public/stats`
Response: `{ doctorCount, clinicCount, districtCount, specialtyCount, pendingDoctors, asOf }`.

### `GET /api/doctors/{id}/photo` — public
Streams the `PROFILE_PHOTO` of a `VERIFIED` doctor (`image/*`), with `Cache-Control: public, max-age=300`. `404` otherwise. This is the only `/api/doctors/*` route exempt from authentication.

---

## 3. Registration

### `POST /api/registrations/doctor` — public
Multipart form data. Rate-limited per IP (8 per hour). Fields:

| Field | Content |
|---|---|
| `data` | JSON string matching `doctorRegistrationSchema` (see below) |
| `nationalIdDoc` | National ID / passport scan (PDF/JPG/PNG/WEBP) — required |
| `licenseDoc` | Medical licence certificate (PDF/JPG/PNG/WEBP) — required |
| `photo` | Optional profile photo (JPEG/PNG/WEBP) |
| `qualificationDoc_<i>` | Certificate file for `data.qualifications[i]` (0-based index) — required for each qualification |
| `clinicLicenseDoc_<i>` | Facility licence file for `data.newClinics[i]` (0-based index) — required for each new clinic |

`data` shape:

```jsonc
{
  "fullName": "Dr Ayaan Warsame", "gender": "MALE", "dateOfBirth": "1988-04-12",
  "nationalIdType": "NATIONAL_ID", "nationalId": "TGD-4183056-2",
  "phone": "+252 63 555 1000", "email": "ayaan.warsame@example.com",
  "primarySpecialization": "Cardiology", "subSpecialties": ["Interventional Cardiology"],
  "biography": "…", "languages": ["English", "Somali"], "yearsOfExperience": 9,
  "licenseNumber": "SMC-12345", "licenseIssueDate": "2020-01-01", "licenseExpiryDate": "2027-01-01",
  "isAcceptingPatients": true,
  "qualifications": [{ "title": "MBBS", "institution": "…", "country": "Somaliland", "graduationYear": 2011 }],   // 1–8
  "existingClinics": [{ "clinicId": "…", "role": "VISITING_CONSULTANT", "schedule": { "days": ["Mon"], "start": "16:00", "end": "19:00" } }],
  "newClinics": [{ /* clinicCreateSchema fields */ }],                                         // 0–5, optional
  "account": { "email": "ayaan.warsame@example.com", "password": "…" },  // required for /registrations/doctor, optional for staff POST /doctors
  "consent": true                                                 // required
}
```

Everything is created in one transaction: `User` (DOCTOR), `Doctor` (`PENDING`, `DOC-YYYY-NNNN`), qualifications (`PENDING`), documents, optional `Clinic` (`PENDING`, `CLN-YYYY-NNNN`, doctor linked as `OWNER`) and affiliations. Response `201`:

```json
{ "doctor": { "id": "…", "registrationNumber": "DOC-2026-0042", "fullName": "…", "verificationStatus": "PENDING" }, "redirectTo": "/portal?welcome=1" }
```

The new doctor is signed in automatically. Errors: `409 DUPLICATE_RECORD` (email, national ID hash or licence number already registered), `422 VALIDATION_ERROR`, `429 RATE_LIMITED`.

### `POST /api/doctors` — staff (`SUPER_ADMIN`, `REGISTRATION_OFFICER`)
Same multipart structure and `data` schema as above but `account` is optional (used to create a portal login for the doctor). Response `201`:

```json
{ "doctor": { "id": "…", "registrationNumber": "DOC-2026-0043", "fullName": "…", "verificationStatus": "PENDING" }, "redirectTo": "/admin/doctors/{id}" }
```

(`redirectTo` uses `/officer/doctors/{id}` for officers.) Audited as `DOCTOR_REGISTERED` with the actor.

---

## 4. Doctors (authenticated)

### `GET /api/doctors` — staff
Query: `q`, `status`, `specialty`, `district`, `clinic`, `page`, `pageSize` (default 12). Response `{ items, total, page, pageSize, totalPages }` — staff doctor rows including status, licence expiry, qualification counts and affiliations.

### `GET /api/doctors/{id}` — owner doctor or staff
Response: `{ doctor: { …profile fields, nationalIdMasked, user, qualifications (with certificate documents), affiliations (with clinic), documents } }` (internal view; the encrypted national ID is never returned — only `nationalIdMasked`).

### `PATCH /api/doctors/{id}` — owner doctor or staff
Body: any subset of `fullName, gender, dateOfBirth, phone, email, primarySpecialization, subSpecialties, biography, languages, yearsOfExperience, licenseNumber, licenseIssueDate, licenseExpiryDate, isAcceptingPatients` (strict schema, at least one field).
Rules: non-admin edits move the record to `PENDING` (unless only `isAcceptingPatients` changed) and are refused on `REJECTED` (409) and `SUSPENDED` (403 `RECORD_SUSPENDED`). Admin edits keep the status. Audited as `DOCTOR_UPDATED`.
Response: `{ doctor: { id, fullName, registrationNumber, verificationStatus, statusReason, licenseNumber, licenseExpiryDate, isAcceptingPatients } }`.

### `PATCH /api/doctors/{id}/availability` — owner doctor or staff
Body: `{ "isAcceptingPatients": true | false }`. Never resets verification status. Response: `{ isAcceptingPatients }`.

### `POST /api/doctors/{id}/qualifications` — owner doctor or staff
Multipart: `title`, `institution`, `country`, `graduationYear`, `file` (certificate document, required). Creates a `PENDING` qualification and returns `201` `{ qualification }`; non-admin adds reset the doctor to `PENDING` unless already `PENDING`. Refused on suspended records (`403 RECORD_SUSPENDED`) and rejected applications (`409`).

### `POST /api/doctors/{id}/documents` — owner doctor or staff
Multipart: `type` (`NATIONAL_ID`, `MEDICAL_LICENSE`, `PROFILE_PHOTO`, `OTHER`), `file`, optional `title`. `PROFILE_PHOTO` replaces the doctor's photo pointer and does not reset verification; other types reset non-admin records to `PENDING`. Response `201` `{ document }`.

### `POST /api/doctors/{id}/affiliations` — owner doctor or staff
Body: `{ "clinicId": "…", "role": "FULL_TIME_PRACTITIONER", "schedule": { … }?, "isActive": true? }`. Links the doctor to a verified clinic (the clinic must exist and be visible). Response `201` `{ affiliation }`. `409 DUPLICATE_RECORD` if already linked.

### `PATCH /api/affiliations/{id}` — owner doctor or staff
Body: subset of `{ role, schedule (or null), isActive }`. Response `{ affiliation }`.

### `DELETE /api/affiliations/{id}` — staff, or the doctor who owns the affiliation (not for `OWNER` links)
Response `{ success: true }`. Clinic owners cannot unlink their own facility; staff can. Audited as `AFFILIATION_REMOVED`.

---

## 5. Clinics (authenticated)

### `GET /api/clinics` — staff
Query: `q`, `status`, `type`, `district`, `page`, `pageSize` (default 12). Response `{ items, total, page, pageSize, totalPages }`.

### `POST /api/clinics` — authenticated; staff or doctor (self-registration)
Multipart: `data` (JSON string per `clinicCreateSchema`: `name, licenseNumber, facilityType, districtId, address, latitude, longitude, phone, email?, description?, openTime, closeTime, openDays[], operatingNotes?, consultationFeeMin, consultationFeeMax, licenseIssueDate, licenseExpiryDate, doctorId?, linkRole?, linkSchedule?`) and `licenseDoc` (required facility licence).
- **Staff**: may pass `doctorId` + `linkRole` + optional `linkSchedule` to link a doctor; `redirectTo` is `/admin/clinics/{id}` or `/officer/clinics/{id}`.
- **Doctor**: registers their own private clinic. The server loads the doctor by `userId` (`403 FORBIDDEN` if the account has no doctor profile, `403 RECORD_SUSPENDED` if suspended), ignores any supplied `doctorId`/`linkRole`, forces the link to `OWNER` with no schedule, and returns `redirectTo: "/portal/clinics"`. The clinic starts as `PENDING` (clinic licence `CLINIC_LICENSE` document stored).

The clinic is always created as `PENDING` with a `CLN-YYYY-NNNN` registration number. Response `201`: `{ clinic: { id, registrationNumber, name }, redirectTo }`.

### `GET /api/clinics/{id}` — staff, owning doctor, or any doctor linked to the clinic
Response: `{ clinic: { …fields, district, documents }, affiliations: [{ role, isActive, doctor: { userId } }] }` (internal view).

### `PATCH /api/clinics/{id}` — staff or owning doctor
Body: subset of `clinicBaseSchema` fields (strict). Non-admin edits reset `PENDING`, refused when suspended (`403 RECORD_SUSPENDED`) or rejected (`409 INVALID_STATE`). Response: `{ clinic: { id, name, registrationNumber, verificationStatus, statusReason, licenseNumber, licenseExpiryDate } }`.

### `POST /api/clinics/{id}/affiliations` — staff only
Body: `{ doctorId, role?, schedule? }`. Response `201`.

### `POST /api/clinics/{id}/documents` — staff or owning doctor
Multipart: `type` (`CLINIC_LICENSE` or `OTHER`), `file`, optional `title`. Non-admin uploads reset the clinic to `PENDING`; refused when suspended (`403 RECORD_SUSPENDED`). Response `201` `{ document }`.

---

## 6. Documents

### `GET /api/documents/{id}` — authenticated with access
`canAccessDocument`: staff, the doctor owning the parent doctor/qualification, or a doctor who owns / is actively affiliated with the parent clinic. Streams the stored file with `Content-Disposition: inline` (`?download=1` forces `attachment`), `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`. Each view writes a `DOCUMENT_VIEWED` audit entry. Errors: `401`, `403`, `404 NOT_FOUND` / `FILE_MISSING`.

Documents are stored by the active private storage driver (`STORAGE_DRIVER`: local disk under `storage/uploads`, Vercel Blob private objects, or an S3-compatible bucket) and are not reachable by any static or public URL — only this access-checked route streams them. There is no delete endpoint.

---

## 7. Notifications (authenticated)

| Endpoint | Description |
|---|---|
| `GET /api/notifications?limit=30` | Role-aware feed. `SUPER_ADMIN` receives `ADMINS` notifications; `DOCTOR` receives their own (`recipientId = user.id`); `REGISTRATION_OFFICER` receives `{ notifications: [], unreadCount: 0 }`. Response `{ notifications: Notification[], unreadCount }` (limit clamped 1–100). |
| `POST /api/notifications/{id}/read` | Marks one notification read if it belongs to the caller's scope. Response `{ success: true, updated }`. |
| `POST /api/notifications/read-all` | Marks all visible unread notifications read. Response `{ success: true, updated }`. |

`Notification`: `{ id, audience, type, severity, title, message, actionUrl, readAt, createdAt, … }`.

---

## 8. Admin — verification, PII and governance (`SUPER_ADMIN` only)

All `/api/admin/*` endpoints require `SUPER_ADMIN`; other roles receive `403 FORBIDDEN` (middleware and handler).

### `POST /api/admin/doctors/{id}/verify`
Body: `{ "check": "IDENTITY" | "LICENSE", "verified": true | false }`. Stamps/clears the check and the verifying admin. Refused on `REJECTED` doctors (409). Response `{ doctor: { id, verificationStatus, identityVerifiedAt, licenseVerifiedAt } }`.

### `POST /api/admin/doctors/{id}/status`
Body: `{ "action": "APPROVE" | "REJECT" | "SUSPEND" | "REOPEN", "note"?: "…" }` (`note` ≥ 5 chars required for `REJECT` and `SUSPEND`). Rules as in the verification table (see Architecture §7). Response `{ doctor: { id, verificationStatus, statusReason, reviewedAt } }`. Errors: `409 INVALID_STATE`, `409 CHECKLIST_INCOMPLETE` (approval blockers), `422`.

### `POST /api/admin/qualifications/{id}/verify`
Body: `{ "status": "VERIFIED" | "REJECTED", "note"?: "…" }` (`note` ≥ 3 chars for rejection). Refused if the parent doctor is `REJECTED` (409). Response `{ qualification: { id, status, reviewNote, verifiedAt } }`.

### `POST /api/admin/clinics/{id}/verify`
Body: `{ "verified": true | false }` — facility licence check. Response `{ clinic: { id, verificationStatus, licenseVerifiedAt } }`.

### `POST /api/admin/clinics/{id}/status`
Body: `{ "action": "APPROVE" | "REJECT" | "SUSPEND" | "REOPEN", "note"?: "…" }`. Response `{ clinic: { id, verificationStatus, statusReason, reviewedAt } }`.

### `GET /api/admin/doctors/{id}/national-id`
Decrypts the AES-256-GCM ciphertext in memory, writes a `PII_ACCESSED` audit entry first, then returns `{ nationalId, nationalIdType, last4 }` with `Cache-Control: no-store`. `500 DECRYPTION_FAILED` if the key no longer matches.

### `GET /api/admin/metrics`
Response `{ metrics }` — the dashboard read model: `totals`, `doctorCounts`, `clinicCounts`, `bySpecialty`, `byDistrict`, `monthly`, `expiring`, `pending`, `recentAudit`, `unaffiliatedDoctors`, `generatedAt`.

### `GET /api/admin/audit`
Query: `q`, `action`, `entityType`, `actorId`, `from` (`YYYY-MM-DD`), `to`, `page`, `pageSize` (default 25). Response `{ items, total, page, pageSize, totalPages, actions, entityTypes }`. Read-only: there are no create, update or delete endpoints, and database triggers reject any modification of the table.

### `POST /api/admin/expiry-scan`
Runs the licence expiry job immediately. Response `{ result }`:

```json
{ "expiringSoonDoctors": 3, "expiringSoonClinics": 1, "markedExpiredDoctors": 2, "markedExpiredClinics": 1, "alertsCreated": 5, "notificationsCreated": 4 }
```

### Districts
| Endpoint | Body | Response |
|---|---|---|
| `GET /api/admin/districts` | — | `{ districts }` (all districts including inactive) |
| `POST /api/admin/districts` | `districtCreateSchema` (`name, slug, city, region, description?, latitude?, longitude?, isActive` default true) | `201 { district }`; `409 DUPLICATE_RECORD` on name/slug clash |
| `PATCH /api/admin/districts/{id}` | subset of the above (strict) | `{ district }`; `409` on clash; `404` if missing |

There is no district delete endpoint; active clinics reference districts (`onDelete: Restrict`). Deactivate a district with `isActive: false` instead.

### Users & access
All endpoints require `SUPER_ADMIN`. Responses never include `passwordHash` or `tokenVersion`; passwords are one-way bcrypt hashes and cannot be read back. The `User` row shape returned is `{ id, name, email, phone, role, isActive, lastLoginAt, createdAt, updatedAt, linkedDoctor }`, where `linkedDoctor` is `{ id, registrationNumber, verificationStatus }` for doctor accounts or `null`.

| Endpoint | Body | Response / behaviour |
|---|---|---|
| `GET /api/admin/users` | — | `{ users }` — every account (staff and doctors), staff roles first, then by name, with login metadata |
| `POST /api/admin/users` | `{ name, email, phone?, role: "SUPER_ADMIN" \| "REGISTRATION_OFFICER", password, isActive? }` (strict) | `201 { user }`; password hashed with bcrypt (cost 10) and must meet the password policy; `409 DUPLICATE_RECORD` if the email exists; audited `USER_CREATED` |
| `PATCH /api/admin/users/{id}` | any subset of `{ name, email, phone (string or null), role: "SUPER_ADMIN" \| "REGISTRATION_OFFICER" \| "DOCTOR", isActive }` (strict; at least one field) | `{ user }`; audited `USER_UPDATED` with the changed fields. Changing `email`, `role` or `isActive` increments `tokenVersion` and revokes all of that user's sessions (if it is your own email, a fresh cookie is issued). Phone-only/name-only edits keep sessions. `409 DUPLICATE_RECORD` on email clash |
| `POST /api/admin/users/{id}/password` | `{ newPassword }` (strict) | `{ success: true }`; replaces the password hash, increments `tokenVersion` (all sessions revoked; if resetting your own password a fresh cookie is issued) and writes `USER_PASSWORD_RESET` (metadata records `role` and `self`, never the password) |

Guards on `PATCH`: a super admin cannot change their own role (`422 SELF_ROLE_CHANGE`) or deactivate their own account (`422 SELF_DEACTIVATION`); doctor accounts and staff accounts cannot be converted between each other here (`422 ROLE_TRANSITION_NOT_ALLOWED`) because doctor logins are linked to practitioner records; and the last active `SUPER_ADMIN` cannot be demoted or deactivated (`409 LAST_SUPER_ADMIN`). There is no delete-account endpoint — deactivate with `isActive: false` so audit history and doctor links stay intact.

---

## 9. Exports — staff (`SUPER_ADMIN`, `REGISTRATION_OFFICER`)

### `GET /api/export/doctors`
Query: `format=csv|xlsx|pdf` (default `csv`), `q`, `status`, `specialty`, `district`, `clinic`.
### `GET /api/export/clinics`
Query: `format=csv|xlsx|pdf`, `q`, `status`, `type`, `district`.

Returns a file attachment (`Content-Disposition: attachment; filename="medregistry-doctors-YYYY-MM-DD.csv"` etc., `Cache-Control: no-store`). Row caps: 5,000 for CSV/XLSX, 400 for PDF (the PDF notes when results were truncated). Each export writes an `EXPORT_GENERATED` audit entry recording the resource, format, filters, row count and whether results were truncated. Doctors receive `403 FORBIDDEN`; unsupported formats return `400 INVALID_FORMAT`.

---

## 10. Scheduled job

### `GET|POST /api/cron/expiry-alerts`
Requires `Authorization: Bearer <CRON_SECRET>` or `?secret=<CRON_SECRET>` (constant-time comparison). Returns `{ ok: true, result }` with the same `result` shape as the admin scan. `503 CRON_NOT_CONFIGURED` when `CRON_SECRET` is unset, `401 UNAUTHORIZED` for a missing/wrong secret. Excluded from the CSRF origin check because it is called server-to-server.

---

## 11. Audit action reference

| Area | Actions |
|---|---|
| Auth | `LOGIN_SUCCEEDED`, `LOGOUT`, `PASSWORD_CHANGED` |
| Registration & records | `DOCTOR_REGISTERED`, `DOCTOR_UPDATED`, `DOCTOR_AVAILABILITY_UPDATED`, `QUALIFICATION_ADDED`, `CLINIC_CREATED`, `CLINIC_UPDATED`, `CLINIC_DOCUMENT_UPLOADED`, `AFFILIATION_CREATED`, `AFFILIATION_UPDATED`, `AFFILIATION_REMOVED` |
| Verification — doctors | `DOCTOR_IDENTITY_VERIFIED`, `DOCTOR_IDENTITY_UNVERIFIED`, `DOCTOR_LICENSE_VERIFIED`, `DOCTOR_LICENSE_UNVERIFIED`, `DOCTOR_APPROVED`, `DOCTOR_REJECTED`, `DOCTOR_SUSPENDED`, `DOCTOR_REOPENED`, `QUALIFICATION_VERIFIED`, `QUALIFICATION_REJECTED` |
| Verification — clinics | `CLINIC_LICENSE_VERIFIED`, `CLINIC_LICENSE_UNVERIFIED`, `CLINIC_APPROVED`, `CLINIC_REJECTED`, `CLINIC_SUSPENDED`, `CLINIC_REOPENED` |
| Privacy & exports | `PII_ACCESSED`, `DOCUMENT_VIEWED`, `EXPORT_GENERATED` (entity type `Export`, metadata `{resource, format, filters, rowCount, truncated}`) |
| Districts & expiry | `DISTRICT_CREATED`, `DISTRICT_UPDATED`, `EXPIRY_SCAN_RUN`, `LICENSE_EXPIRY_ALERTED`, `DOCTOR_LICENSE_EXPIRED`, `CLINIC_LICENSE_EXPIRED` |
| Users & access | `USER_CREATED`, `USER_UPDATED`, `USER_PASSWORD_RESET` (entity type `User`) |

Every entry stores actor id/name/role (or `System` for cron), entity type/id, human summary, JSON metadata, client IP and user agent.
