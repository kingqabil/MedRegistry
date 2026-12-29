# UI / UX — sitemap, wireframes, design system

## 1. Design direction

MedRegistry is a public-health register, so the interface borrows from paper registers, certificates and signage rather than from generic SaaS dashboards.

| Token | Value | Where it is used |
|---|---|---|
| Brand emerald | `brand-600 #176B56`, `brand-700 #125646`, `brand-800 #0F4438`, `brand-950 #06201A` | Primary buttons, links, verified states, footer, dark headings |
| Paper / cream | `sand-50 #FAF8F2`, `sand-100 #F4F0E6`, `sand-200 #E9E2D2`, `sand-300 #D9CEB6` | Page background, panel borders, table dividers, form fields on paper cards |
| Amber | `amber-500 #D99A2B` (plus 50/100/700/800 tints) | Pending review, expiring ≤ 30 days, replay warnings |
| Coral | `coral-600 #BC482F` (plus 50/100/700 tints) | Expired / suspended / rejected, destructive confirmations, licences due |
| Sky / slate | tailwind `sky-*`, `slate-*` | Clinic secondary accent, body copy, metadata |
| Type | **Manrope Variable** (UI, body, numbers) + **Newsreader Variable** (display headings, KPI numerals, section titles) | Loaded via `@fontsource-variable/*` in the root layout |
| Radius & shadow | `rounded-xl`/`rounded-2xl`, `shadow-soft` (warm, low-contrast) | Cards, panels, dialogs |
| Motion | Short fades/slides (`animate-fade-in`, `animate-slide-up`), hover colour transitions only | Dialogs, dropdowns, cards |

Status colour language (used consistently by `StatusBadge`, `QualificationBadge`, `ExpiryWarning`):

| State | Tone |
|---|---|
| Verified | emerald on brand-50 |
| Pending | amber on amber-50 |
| Rejected | coral on coral-50 |
| Suspended | deep coral / white |
| Expired / expired licence | slate or coral with calendar icon |
| Expiring ≤ 30 days | amber pill `Nd left` |

Accessibility baseline: semantic landmarks (`header/nav/main/footer`), one `h1` per page (via `PageHeader`), labelled form controls (`Field` + `htmlFor`), `aria-hidden` on decorative icons, visible `focus-visible` rings, keyboard-operable Radix dialogs/dropdowns, text contrast ≥ 4.5:1 on paper and white surfaces, meaningful empty states, no information conveyed by colour alone (status badges include text).

## 2. Sitemap

```
PUBLIC (no session)
/                               Home — hero search, stats, featured doctors & clinics, how verification works
/doctors                        Directory search + filters + pagination
/doctors/[id]                   Verified doctor profile (qualifications, clinics, schedule, map link)
/clinics                        Facility directory with type/district filters
/clinics/[id]                   Verified facility profile (details, hours, fees, doctors)
/map                            Interactive map (Leaflet) with markers + side panel + filters
/register                       Public multi-step doctor registration wizard
/login                          Staff and doctor sign-in
  ↳ signed-in users are redirected to their role home

DOCTOR  (/portal)
/portal                         Overview: status card, checklist, licence expiry, quals, clinics, notifications
/portal/profile                 Edit personal & professional profile + profile photo + docs
/portal/qualifications          List + add qualification (with certificate)
/portal/clinics                 Linked clinics + register own private clinic + affiliation management
/portal/notifications           Notification inbox
/portal/account                 Account details + change password

REGISTRATION OFFICER  (/officer)
/officer                        Overview: register totals, pending counts, expiring licences, latest records
/officer/doctors                Doctor register (search/filter/paginate)
/officer/doctors/new            Registration wizard (staff mode)
/officer/doctors/[id]           Doctor record: read-only checks, quals, documents, affiliations
/officer/doctors/[id]/edit      Edit doctor profile (resets to PENDING)
/officer/clinics                Clinic register
/officer/clinics/new            Register clinic (licence upload)
/officer/clinics/[id]           Facility record: details, licence, docs, doctors, add doctor
/officer/clinics/[id]/edit      Edit facility (resets to PENDING)

SUPER ADMIN  (/admin)
/admin                          Dashboard: KPIs, growth trend, status donut, specialty/district bars, pending, renewals, activity
/admin/verifications            Verification queue (doctors + clinics, oldest first, readiness pills)
/admin/notifications            Admin alerts & notices
/admin/doctors                  Doctor register (with exports)
/admin/doctors/new              Register doctor (wizard, admin mode)
/admin/doctors/[id]             Doctor review + edit link + PII reveal + status actions + docs
/admin/doctors/[id]/edit        Edit doctor (keeps status)
/admin/clinics                  Clinic register (with exports)
/admin/clinics/new              Register clinic
/admin/clinics/[id]             Facility review + status actions + docs + doctor links
/admin/clinics/[id]/edit        Edit facility (keeps status)
/admin/districts                District manager (create/edit, activate/deactivate)
/admin/audit                    Audit trail with filters + pagination
```

Workspace navigation (`WorkspaceShell`) adapts to role:

- Admin sidebar: Dashboard, Verification queue, Notifications, Doctors, Clinics, Districts, Users & access, Audit trail.
- Officer sidebar: Overview, Doctors, Register doctor, Clinics, Register clinic.
- Doctor sidebar: Overview, Profile, Qualifications, Clinics, Notifications, Account.

The top bar shows the role-aware workspace name, a public-site link, the user chip and sign-out. On mobile the sidebar collapses behind a menu button.

**Collapsible desktop sidebar** — a circular toggle sits on the sidebar's right border (at the logo's height), labelled `Hide sidebar` / `Show sidebar` with `aria-controls="workspace-sidebar"` and `aria-expanded`. It collapses the 264 px sidebar into a 76 px icon rail: nav labels, group headings and the user's name/role are visually hidden (links keep their names via `aria-label` + hover `title`), group dividers keep the sections readable, and the user chip, "Public site" and "Sign out" controls shrink to icons. The main column padding animates in step. The choice is saved in `localStorage` (`medreg.workspace.sidebar-collapsed`) and restored on load; the mobile drawer always opens fully expanded.

## 3. Key wireframes

### 3.1 Home (`/`)
```
┌──────────────────────────────────────────────────────────────────────┐
│ Logo MedRegistry      Doctors  Clinics  Map        Staff sign in ▸   │
├──────────────────────────────────────────────────────────────────────┤
│  [eyebrow] Togdheer, Sool, Sanaag Regions · Official register        │
│  Find a verified doctor or licensed clinic near you.   (display)    │
│  Every profile on this register has had its licence and identity     │
│  documents checked by the Regional Health Authority.                 │
│  ┌──────────────────────────────────────────────┐  ┌──────────────┐  │
│  │ 🔍 Search doctor, specialty or clinic…       │  │  Find care   │  │
│  └──────────────────────────────────────────────┘  └──────────────┘  │
│  Verified doctors  Clinics  Districts  Specialties   (stat pills)    │
├──────────────────────────────────────────────────────────────────────┤
│  Featured verified doctors (3 cards)        │  How verification works│
│  [photo] Dr Name — Specialty                 │  1 Apply  2 Documents  │
│  Qualification chips · Clinic · Accepting    │  3 Authority review    │
│  Featured licensed clinics (3 cards)         │  4 Published           │
├──────────────────────────────────────────────────────────────────────┤
│  Footer: public links · register your practice · staff sign in       │
└──────────────────────────────────────────────────────────────────────┘
```

### 3.2 Doctor directory (`/doctors`)
```
 PageHeader: "Find a doctor" + result count
┌── Filters (left, sticky on desktop) ──┐ ┌── Results (grid/list toggle) ───────────────┐
│ Search q                              │ │ [Doctor card] [Doctor card] [Doctor card]   │
│ Specialty (select)                    │ │  photo, name, specialty, qualifications,    │
│ District (select)                     │ │  clinics, fee range, "Accepting" pill        │
│ Clinic (select)                       │ │                                             │
│ Accepting new patients (checkbox)     │ │ … pagination                                │
│ [Apply] [Reset]                       │ │ Empty state: "No doctors match…"            │
└───────────────────────────────────────┘ └─────────────────────────────────────────────┘
```
Filters submit GET parameters (shareable URLs, back/forward safe). On mobile filters sit in a collapsible panel.

### 3.3 Map (`/map`)
```
 PageHeader: "Care map"
┌──────────────────────────────┬───────────────────────────────────────────────┐
│ District select · Type chips │  Leaflet map (OpenStreetMap tiles)            │
│ [Clinic markers + popups]    │   ● clinic markers (custom divIcon with count) │
│                              │   popup: name, type, address, doctors, links  │
│ Side panel: list of clinics  │                                               │
│ in current filter, each with │                                               │
│ "Show on map"                 │                                               │
└──────────────────────────────┴───────────────────────────────────────────────┘
```
The map is dynamically imported client-side only (no SSR window access). Selecting a clinic in the list pans/zooms to it; clicking a marker highlights its list item.

### 3.4 Registration wizard (`/register`, `/officer/doctors/new`, `/admin/doctors/new`)
```
 PageHeader + step progress: ① Personal ② Licence ③ Qualifications ④ Clinics ⑤ Review
┌───────────────────────────────────────────────┬────────────────────────────┐
│ Step form card                                 │ Summary rail               │
│  Personal: name, gender, DOB, ID type/number,  │  • completion checklist    │
│  phone, email, specialty, sub-specialties,     │  • "Your data is encrypted │
│  experience, languages, biography              │    and only visible to     │
│  Photo & ID uploads (drag/drop)                │    registry staff"         │
│  Licence: number, issue date, expiry, licence  │                            │
│  document*                                     │                            │
│  Qualifications: repeatable rows (title,       │                            │
│  institution, country, year, certificate*)     │                            │
│  Clinics (optional): existing verified clinics │                            │
│  with role + schedule, or "Register my own     │                            │
│  private clinic" (name, licence, address, GPS, │                            │
│  hours, fees, licence doc*)                    │                            │
│  Account (public only): email + password       │                            │
│  Review: read-only recap of all steps          │                            │
│  [Back]                                [Next]  │                            │
└───────────────────────────────────────────────┴────────────────────────────┘
```
- Required fields marked with `*`; per-field errors shown inline after server validation (step jumps back to the first invalid step).
- The whole payload is submitted once at the Review step as multipart form-data; success redirects to the role home (public → `/portal?welcome=1`).
- Clinics step can be skipped entirely (zero-clinic doctors are valid).

### 3.5 Doctor portal overview (`/portal`)
```
 Greeting "Good morning, Dr …"  ·  StatusBadge  ·  "View public profile" (if verified)
┌─ Verification status card ──────────────┐ ┌─ Licence expiry ───────────────────────┐
│ PENDING: what's missing checklist       │ │ Expires 12 Mar 2027 · 214 days left    │
│ VERIFIED: live since …                  │ │ ≤30 days → amber warning + renewal CTA │
│ REJECTED/SUSPENDED: reason + guidance   │ │ expired → coral alert                  │
└─────────────────────────────────────────┘ └────────────────────────────────────────┘
┌─ Qualifications summary ─┐ ┌─ Clinics summary ─┐ ┌─ Notifications (recent 4) ─────────┐
└──────────────────────────┘ └───────────────────┘ └────────────────────────────────────┘
```
Every portal sub-page has its own `PageHeader` with a back link to `/portal` where useful, and destructive / state-changing actions use `ActionDialog` confirmation with reasons.

### 3.6 Doctor review (`/admin/doctors/[id]`)
```
 PageHeader: name + StatusBadge · reg no · specialty · licence · [Public profile] [Edit record]
 ┌─ Verification decision bar: guidance text + [Approve] [Reject] [Suspend] [Reopen] ─┐
 ├─ Notices: rejected reason / suspended reason / licence expired / ready-to-approve ─┤
 ┌── Main column ────────────────────────────────────┐ ┌── Rail ──────────────────────┐
 │ Verification checks: [✓ Identity] [ Identity ]    │ │ Approval checklist (4 rows) │
 │ Qualifications: each with badge, doc chips,       │ │ Missing-before-approval box │
 │   [Verify] [Reject] (admin) + Add qualification     │ │ Medical licence card        │
 │ Clinic affiliations: link + schedule + unlink      │ │ Record & account card       │
 │ Supporting documents: upload + list (views audited)│ │ "View public profile" CTA   │
 │ Personal & professional details + [Reveal ID]      │ │                             │
 └────────────────────────────────────────────────────┘ └─────────────────────────────┘
```
Decision dialogs: Reject and Suspend require a note (min 5 chars); Approve is disabled with a visible blocker list until the checklist passes; Reopen confirms. After each action the page calls `router.refresh()` and shows a sonner toast.

Clinic review mirrors this layout with one licence check, a facility checklist, the doctors list with "Link a doctor", docs, and facility/ownership cards.

### 3.7 Dashboard (`/admin`)
```
 PageHeader: "Registry dashboard"   [Run expiry scan] [Verification queue (n)]
 [Verified doctors] [Awaiting verification] [Published clinics] [Licences expiring ≤30d]
 ┌── Registry growth (TrendChart, 6 months, 2 cols) ──┐ ┌── Doctor status (Donut) ──┐
 ┌── Doctors by specialty (BarList) ─┐ ┌── Doctors by district (BarList) ──────────┐
 ┌── Pending doctors list ─┐ ┌── Pending clinics list ─┐
 ┌── Licence renewals due (doctors | clinics) ─┐ ┌── Recent activity (audit) ─┐
 [Alerts & notices] [Suspended records] [Expired licences] [Verification history]
```
Charts are dependency-free SVG/div components in `src/components/workspace/charts.tsx`.

### 3.8 Registers (`/admin/doctors`, `/officer/clinics`, …)
```
 PageHeader with primary action "Register a doctor / clinic"
 Panel: FilterForm (search, status select, specialty/district/type selects, Apply / Reset) + Export menu (CSV, XLSX, PDF — staff only)
 Panel table: Name/ID (link) · Specialty/Type · District · Licence expiry · Status · Counts · Actions
 Pagination (numbered pages preserving filters)
```
The same `StaffDoctorRegister` / `StaffClinicRegister` server components power both admin and officer views (`basePath` decides the detail links and the export visibility).

## 4. Component inventory

| Layer | Components |
|---|---|
| Primitives (`components/ui`) | `Button` (variants default/secondary/outline/ghost/danger/destructive/link, sizes), `Input`, `Select`, `Textarea`, `Field`, `FormAlert`, `Checkbox`, `FileInput`, `Dialog`, `DropdownMenu`, `Tabs`, `Badge` + `StatusBadge`, `QualificationBadge`, `ExpiryWarning`, `Avatar`, `Notice`, `EmptyState`, `Spinner`, `Pagination` |
| Public | `PublicHeader`, `PublicFooter`, `DoctorCard`, `ClinicCard`, `DirectoryFilters`, `MapView` (dynamic Leaflet), home sections |
| Registration | `DoctorRegistrationWizard` + personal / licence / qualifications / clinics / review steps, `ClinicFields`, `ScheduleFields` |
| Portal | `DoctorProfileForm`, `AvailabilityToggle`, `DocumentManager`, `AddQualificationForm`, `AffiliationsManager`, `NewOwnClinic` |
| Review | `DoctorCheckToggles`, `NationalIdReveal`, `DoctorStatusActions`, `QualificationReviewActions`, `ClinicLicenseToggle`, `ClinicStatusActions`, `AddClinicDoctor`, `UnlinkAffiliationButton`, `ActionDialog` |
| Workspace | `WorkspaceShell`, `PageHeader`, `StatCard`, `Panel`, `DetailRow`, `MetaItem`, `DonutChart`, `BarList`, `TrendChart`, `FilterForm`, `ExportMenu`, `NotificationList`, `ExpiryScanButton`, `DistrictManager`, `StaffDoctorRegister`, `StaffClinicRegister`, `DoctorDetailView`, `ClinicDetailView` |

## 5. Interaction patterns

- **Optimistic feel, server truth**: review toggles show a spinner on the affected control, then toast + `router.refresh()`; failures show the server's `error` message and revert.
- **Destructive/state changes** (reject, suspend, reopen, unlink a doctor from a facility) pass through `ActionDialog` with a clear consequence sentence and, where the API requires it, a reason field.
- **Form errors**: server `fieldErrors` map to the matching `Field`; a `FormAlert` at the top summarises. Client-side checks only for obvious missing required inputs (e.g. required licence file on create).
- **Loading**: buttons disable and show `Loader2`; navigation uses Next.js route transitions; skeleton-free by design (pages are dynamic and fast).
- **Empty states** always explain why the area is empty and what to do next (e.g. "No qualifications yet — add the primary medical degree with its certificate").
- **Security-relevant UX**: the national ID is masked by default and only an admin can reveal it, with a note that the reveal is audited; suspended/rejected reasons are shown verbatim; non-admin edit pages explain the re-verification consequence before saving.
- **Sidebar collapse**: toggling the rail updates `aria-expanded`, the button label and the stored preference; the collapsed state survives navigation and reloads.
- **Responsive**: single-column stack on mobile, 2-column forms from `sm`, rail layouts (`xl:grid-cols-[minmax(0,1fr)_360px]`) on wide screens; tables scroll horizontally inside panels.
