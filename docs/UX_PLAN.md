# UX plan — professional interface redesign

Date: 2026-11-26. Restart point tag: `ux-plan-2026-11-26` (local, tip `bc1b43d`).
Read `AGENTS.md` first. Private working notes and full review reports live in
the gitignored `.hermes/ux-review-2026-11-26/` (see §7 for evidence paths).

## 1. How this plan was produced

Three independent passes, then orchestrator verification:

1. **Claude (medium effort, cross-layer)** — end-to-end application map,
   page-by-page UX gap review, design-system assessment,
   architecture-level gaps, 58 numbered findings.
2. **Codex (medium effort, frontend design audit)** — token-discipline census
   with reproducible greps, component consistency audit, typography audit,
   dark-mode/mobile/static-a11y review, 55 numbered findings, and a concrete
   restyle spec.
3. **Orchestrator live walkthrough** — the app was booted (SQLite, fictional
   demo seed, production-like single origin) and every screen was driven in a
   real browser (desktop + 390px mobile + dark mode). Findings marked
   `[live]` were reproduced in the browser; `[code]` were confirmed by
   reading the source; `[static]` are reasoned from code only.

Both delegated reports flagged the same structural issues independently
(emoji iconography, no type scale, divergent button/tab/dialog systems,
portal/focus defects, dead global views), which raises confidence in them.
The orchestrator confirmed or refuted each material P0 claim; see §6.

## 2. What is already good

- **Token foundation exists.** One brand ramp, one neutral ramp, one
  canonical value per status, score bands bound to status tokens, a
  colorblind-safe categorical palette, a complete dark token set,
  `forced-colors` support, and a global focus fallback (`theme.css`).
- **Dark mode works.** Token swap is real (verified live: h1 ink flips to
  `#eceef6`, zero hardcoded white surfaces on the dashboard).
- **Several primitives are production-grade and under-used**: `ActionButton`
  (variants, busy state, coarse-pointer sizes), `SegmentedNav` (real tablist
  semantics with arrow keys), `EmptyState`, `SummaryCard`, `ActionMenu`/
  `RowActions`, `useDialogFocus` (used by Admin).
- **URL-deep-linkable state** for views, customers, use cases, areas,
  filters, and saved views; a 404 view with the unmatched path.
- **Strong test bases**: backend 2699 passed (1 env-gated live-model test
  skipped with `SAIL_SKIP_REAL_INFERENCE=1`), frontend 840 passed,
  lint + typecheck clean (verified at this restart point).
- **The Intelligence constellation** is a genuine differentiator.
- **Null-honest money display** in most new surfaces ("Not recorded"
  instead of fabricated $0).

## 3. Professional interface — design direction

The redesign is a **restyling on the existing architecture**, not a rebuild.
The token file, the shared primitives, and the view model all stay. The
direction, in priority order:

1. **Replace emoji iconography with a line-icon set.** Emoji (`🏠🏢🧭⚙️🛡️`,
   `🔔🏢📄🌐💰📈🔄`, `✏️🗑️📊🔍💬`, `🔮`, `🚀🚪`, `☀️🌙`) render differently
   per OS and read as informal in every professional SaaS reference. One
   20px stroke-icon set (e.g. a MIT-licensed
   SVG set or hand-rolled 20px paths) for nav, quick actions, buttons, and
   the brand mark; icons always paired with text.
2. **Adopt a six-step type scale and enforce it.** 12/14/16/20/24/32px as
   `--text-*` tokens (weights 400/600/700 only). Today: 36 distinct rem sizes
   across ~1,200 declarations; `<h1>` appears in 7 sizes. This is the single
   biggest "assembled, not designed" signal.
3. **One spacing rhythm (8px grid) via the existing `--space-*` tokens**,
   currently used 11 times against 2,661 inline style blocks. Compact mode
   switches token values under `[data-compact]` instead of `zoom: 0.85`
   (which shrinks 10.4px labels to ~8.8px and 44px targets to 37px).
4. **Restrained color with semantic discipline.** Brand teal = primary
   action + selection + focus only. Status colors = status only (no red
   "Export PDF", no amber money — money is ink). One scrim token
   (`rgba(10,37,64,.48)` light / `.64` dark) replacing the three ad-hoc
   values; one z-index scale (shell 100 / drawer 200 / popovers 400 /
   modals 1000 / nested confirm 1100) replacing 40/100/199/200/1000/1001/1200.
5. **A small mandatory component kit** adopted over the existing primitives:
   Button (ActionButton), Field (persistent label + id + help/error),
   Card, Tabs (SegmentedNav semantics only), Dialog/ConfirmDialog
   (useDialogFocus + Escape + scrim token), Banner, Toast, Skeleton,
   EmptyState, PageHeader (single h1, sets `document.title`). Kill the
   19 `window.confirm` calls and the local button/input/table redefinitions.
6. **Designed states everywhere.** Loading: region keeps its geometry,
   `aria-busy`, one status line, table skeletons (header + 5 placeholder
   rows). Empty: `EmptyState` with exactly one primary next action (or a
   reset-filters action when filtered). Error: inline retry in place, never
   "refresh the page". Success/failure of mutations: toasts.
7. **Predictable information architecture.** One page title per surface;
   customer workspace regrouped by job (see §4 UX-11); global configuration
   out of per-customer surfaces; orphaned views either surfaced in nav or
   removed; one published glossary (Customer/Account/Prospect,
   Assessment/Discovery, Attention/Opportunities — pick one of each pair).
8. **Sidebar decision (owner).** The brand direction is a "navy sidebar"
   but the shipped sidebar is light with white-alpha borders (invisible on
   light, leftover of a dark-sidebar design) plus purple residue. Either ship
   the navy sidebar properly (Codex spec values in §8 of the audit) or make
   the light sidebar intentional with `--sidebar-border`/`--sidebar-hover`
   tokens. Do not leave the current hybrid.
9. **Minimal, tokenized motion.** 120ms ease on hover/disclosure only,
   `prefers-reduced-motion` respected, no JS style-mutation hovers.
10. **Brand name consistency.** Title bar says "Sales Analytics and
    Intelligence Launchpad"; the mission/README say "OpenSource Sales and
    Intelligence Launchpad". Owner picks one; it must match in `index.html`,
    logo alt, README, and pyproject.

Full concrete restyle spec (exact px/rem values for buttons, inputs, cards,
tables, chips, headers, empty/loading/overlay contracts) is in the Codex
audit, section 8 — `.hermes/ux-review-2026-11-26/codex-design-audit.md`.
It is implementation-ready: no further design decisions are needed for
W1–W3.

## 4. Gaps and plan (prioritized)

Status legend: `[live]` reproduced in the running app · `[code]` confirmed
in source · `[static]` inferred from code only (needs browser verification
when implemented). Effort: S < 1 day, M 1–3 days, L > 3 days.

### P0 — blocks professional use (fix before any restyle)

**W0 status: ALL TEN COMPLETE — 2026-11-26, committed (see §6 W0
validation). Two parallel medium-effort workers (Codex: UX-01/03/04/05/06,
Claude: UX-02/07/08/09/10), orchestrator diff review + full primary
validation (ruff, 2707 backend tests, 856+ frontend tests, live-browser
acceptance of every fix).**

| ID | Evidence | Problem → Fix | Effort |
|---|---|---|---|
| UX-01 | `pages/Login.tsx:452-454` `[live]` | Developer copy "Auth is optional — set SAIL_API_KEYS…" shown to every user → remove (or dev-build only) | S |
| UX-02 | `lib/storedScoring.ts:6` + `pages/Home.tsx:704` `[live]` | Scoring Breakdown shows "Scoring results are unavailable" for every seeded/flat-score use case — the core assessment workflow is broken on the out-of-box demo (DB stores flat `{data_readiness: …}`; the breakdown only accepts the `dimension_scores` envelope). Analytics elsewhere already normalizes both shapes (`lib/dimensions.ts`), and the backend's `extract_dimension_scores` accepts both → normalize flat scores with the canonical weights in `storedScoring`/detail loader; add a regression test with the seeded shape | M |
| UX-03 | `pages/Home.tsx:593-600` `[code]` | Failed use-case save leaves the full-screen "Saving changes…" overlay stuck (`startLoading` without try/finally) → wrap like `handleCreate` | S |
| UX-04 | `components/NotificationBell.tsx:48,108,150` `[live]` | The panel is portaled to `<body>` outside `panelRef`, so a real mousedown inside the panel dismisses it — mouse users cannot use "Mark all read" or item actions (synthetic-click tests don't catch it) → test containment against the portal container too; add a real-event test | S |
| UX-05 | `pages/Login.tsx:110` `[code]` | Registration success is pushed through `setError` and renders as a red warning → separate success banner + switch to login with username prefilled | S |
| UX-06 | `AssessmentForm.tsx:586` (+7 fields; `BulkScore`, `CustomerTeam`, `PDFReport`, `TemplatesPage`) `[code]` | 13 form fields share generic `aria-label`s ("Assessment Form field") and visible labels are unassociated → real ids + `htmlFor`, drop the generic labels | S |
| UX-07 | `pages/Settings.tsx:125-127` `[code]` | Notification preferences are saved to localStorage and drive nothing (the WebSocket always connects) → hide the tab or wire it to real behavior | S–M |
| UX-08 | `lib/auth.ts:19-25` vs `routes/auth.py:181` `[code]` | Roles/admin flags cached at login and never refreshed (`/auth/me/` has no frontend consumer) — a revoked admin keeps the admin UI until re-login → call `/auth/me/` on boot and window focus | M |
| UX-09 | `backend/routes/auth.py` `[code]` | No password-change or forgot-password path anywhere → `POST /auth/me/password` + Settings › Account tab | M |
| UX-10 | `backend/seed.py:2571` `[live]` | `python -m backend.seed` (the README quick-start) creates **no** demo users or ownership — those only exist under `--reset` (destructive). Out-of-box demo: 1 user, all owners "—", empty Team tabs, empty ownership queue with meta-copy "the seed named admin as owner" → run `seed_users_and_junctions` non-destructively in the default path (or make `--reset` unrequired for the full demo); demo must look like a real multi-user CRM | M |

### P1 — visible quality gaps

**Design-system foundation** (enables the restyle)

- UX-11 `[code]` — 7+ button systems; `.crm-workspace button` specificity
  outranks the shared variants, so workspace defaults strip primary
  treatment (`theme.css:293`, Codex audit §2). → `ActionButton` becomes the
  only button; demote workspace rules with `:where()`; delete the
  dashboard-local redefinition. (L)
- UX-12 `[code]` — No type scale / spacing adoption (see direction §2.2, §2.3).
  → `--text-*` tokens + codemod to nearest step + lint ban on raw `fontSize`;
  `--space-*` mandatory for padding/gap/margin in the component kit. (L)
- UX-13 `[code]` — Compact mode `zoom: 0.85` (`theme.css:225`) →
  density tokens under `[data-compact]` that shrink paddings/row heights,
  never text or touch targets. (M)
- UX-14 `[code]` — 19 `window.confirm` + 1 `alert()` → one `ConfirmDialog`
  (danger variant, consequence list) + inline validation. (M)
- UX-15 `[code]` — Four custom modals without initial focus/Escape/trap
  (`Home.tsx:886`, `CustomerDashboard.tsx:1304`, `AssessmentForm.tsx:776`,
  `Settings.tsx:534`) and z-index/scrim chaos → one `Dialog` on
  `useDialogFocus` with the overlay contract (§3.4). (M)
- UX-16 `[code]` — Three non-standard tab implementations (Settings
  `aria-pressed` buttons, Admin plain buttons, App-Settings hash links) →
  `SegmentedNav` only. (S)
- UX-17 `[code]` — Undefined `--danger` token; three components fall back to
  literal `#b91c1c` → use `--status-negative`. (S)
- UX-18 `[code]` — No toast or skeleton system; 18 ad-hoc "Loading…"
  strings → `Toast` + `Skeleton` contracts. (M)
- UX-19 `[code]` — Stale "purple brand" comments in `theme.css:3-5,59` and
  purple residue (`Sidebar.tsx:295`, `TemplatesPage.tsx:217`) → clean up
  with the palette. (S)

**Navigation, IA, wayfinding**

- UX-20 `[code]` — 8 global views render only via URL with no in-app path:
  `analytics-matrix/dept/correlation/trends`, global `business-impact`,
  `assessment-bulk`, `assessment-templates`, `scoring-history`,
  `export-excel` (`Home.tsx:663-753`) → owner decision: surface as a
  "Portfolio Analytics" nav group (recommended) or remove. (M)
- UX-21 `[code]` — Customer workspace IA: Contacts/Activities/Tasks live
  under "Intelligence"; 10 secondary tabs; core records unpredictable for a
  new user → regroup: Overview · Relationships (Contacts/Activities/Tasks/
  Timeline) · Pipeline (Deals/Attention/Partner/Vendor/Strategy) ·
  Intelligence (Tech/Knowledge/Notes/Third-party) · Value (Assessments,
  Scoring, Analytics, Impact, Forecasting, Export) · Team. (M)
- UX-22 `[live]` — Terminology drift: Attention vs Opportunities, Discovery
  & Value vs Assessments, Customer vs Account vs Prospect, Partner Pipeline
  vs Vendor Intelligence → publish a one-page glossary, rename to match. (S)
- UX-23 `[code]` — Every view has a duplicated title: shell `<h2>` before
  the page `<h1>`, same text; `document.title` never changes (still the
  branded default) → `PageHeader` owns the single h1 + `document.title`;
  shell shows breadcrumb. (M)
- UX-24 `[live]` — Settings nav shows only "Appearance" while the page has
  Appearance/Notifications/About tabs → list the real tabs. (S)
- UX-25 `[live]` — Global "Comments" auto-opens the first accessible use
  case's thread with no picker and no customer context (`Home.tsx:455-477`)
  → make it a cross-account comment inbox, or remove from global nav. (M)
- UX-26 `[code]` — Global pipeline-stage settings buried in one customer's
  Deals panel (`DealsPanel.tsx:309`) → Admin › Application Settings. (S)
- UX-27 `[code]` — Customer deep links are by name
  (`?customer=Acme+Manufacturing`) → by id, with name as fallback. (M)
- UX-28 `[code]` — Broken history: App-Settings pushes `#settings-*`
  alongside `?view=`; `TemplatesPage` `setSearchParams({view})` wipes
  customer/filter params → `?settings_section=` with replace; functional
  param updates. (S)
- UX-29 `[live]` — `CustomerDashboard` is a 963 kB chunk (244 kB gzip) →
  code-split the workspace panels; lazy-load heavy areas. (M–L)
- UX-30 `[live]` — "Loading appearance…" bare `<p>` while the shell mounts
  (`App.tsx:27`) → branded boot screen or skeleton shell. (S)

**Data display & honesty**

- UX-31 `[live]` — Dashboard table repeats "(currency not recorded)" in
  every row and the KPI shows "29,100,000 (currency not recorded)"; My
  Customers cards show the same money as "$5,450,000" → one money formatter
  (`formatImpact`) everywhere; currency note once per screen, not per row. (S)
- UX-32 `[code]` — Portfolio impact fallback says "refresh the page" with no
  retry control; dashboard error recovery is `window.location.reload()` →
  in-place refetch (pattern already exists in `CustomerDashboard.tsx:952`). (S)
- UX-33 `[code]` — Decorative status colors: red "Export PDF" button, amber
  impact values, gradient KPI cards competing with primary actions →
  neutral/brand for actions, ink for money, neutral metric cards. (S)
- UX-34 `[code]` — Score bands hard-coded at 35/70 in the UI while
  `admin_config.py:513-534` makes thresholds server-configurable → serve
  thresholds to the client (or remove the config). (M)
- UX-35 `[live]` — 340px fixed customer list + nested `100vh` scroll,
  unusable on tablet/phone → responsive master-detail (list collapses to a
  route/drawer ≤900px). (M–L)

**Forms & accessibility**

- UX-36 `[code]` — Login: placeholders as labels, no `autocomplete`,
  register not in a `<form>`, equal-weight green Register button, fixed
  380/450px cards → real labels + `autocomplete`, one primary action,
  fluid widths. (S)
- UX-37 `[code]` — Registration fabricates `username@local` emails →
  collect a real email (or make email optional at the schema level). (S)
- UX-38 `[code]` — "No Access" / "Access Check Failed" are dead ends →
  "Back to customers" + "Request access". (S)
- UX-39 `[code]` — Edit-customer dialog fields unassociated (no `htmlFor`/id)
  → fix with the Field contract. (S)
- UX-40 `[code]` — Skip link is off-screen even when focused
  (`index.html:14`) → focus-reveal rule. (S)
- UX-41 `[code]` — Contrast failures: white on `neutral-400` Cancel button
  (`DepartmentManager.tsx:150`), `#1f2937` on warning amber (~2.9:1),
  white on dark-theme `--status-positive` (~2.2:1), `neutral-400` body
  text (~2.5:1), small 0.6–0.7rem labels → status-text-on-status-soft
  badges; floor body text at 12px; no `neutral-400` text. (S–M)
- UX-42 `[code]` — Knowledge upload hides the file input (`display:none`)
  with a non-keyboard-operable visible label; knowledge modals lack Escape/
  focus trap → accessible button-invoked input + `useDialogFocus` on both. (S–M)
- UX-43 `[code]` — Sidebar nav rows are `div role=button` with a nested
  `span role=button` chevron (nested interactive), no `aria-expanded`/
  `aria-current` → real `<button>` rows + sibling disclosure. (M)
- UX-44 `[code]` — Notification dialog: no Escape/focus movement/return;
  `aria-live` on the bell button itself; fixed 380px panel overflows narrow
  screens → popover keyboard contract + `min(380px, 100vw - 32px)`. (S–M)
- UX-45 `[code]` — 231 redundant `role="button"` attributes (many on real
  `<button>`) → codemod. (S)
- UX-46 `[code]` — Mobile tab bar (customer workspace) scrolls with no
  affordance at 390px (`[live]`); several surfaces ignore the 700px drawer
  (login cards, notification panel, 1130px admin tables) → scroll affordance
  + responsive rules per the mobile risk table in the Codex audit §5. (M)

**Architecture ↔ UI parity (owner decides: surface or deprecate)**

- UX-47 `[code]` — Score governance API (manual scoring, validation,
  dimension config, score history approve/reject — `routes/scoring.py:114-264`)
  has no UI → "Review scores" in use-case detail + dimension config in
  Admin, or deprecate the routes. (L)
- UX-48 `[code]` — Admin config `project` (app name, maintenance mode),
  category CRUD, and Jira ticket creation (`integrations.py:85`) have no
  UI; Jira is configurable but unusable → surface in Application Settings /
  task actions, or hide the Jira config. (M)
- UX-49 `[code]` — Membership grants, transfer-ownership, technology
  dependency CRUD, predictive/correlation analytics, bulk templates: API
  only → surface in Team tab / technology detail / Portfolio Analytics /
  assessment flows, or deprecate. (M–L)
- UX-50 `[code]` — Vendor-specific names (Red Hat, VMware RVTools, NetSuite)
  hard-wired into a generic open-source product's IA → generic source
  labels with the vendor as a format subtitle. (M)

### P2 — polish (batched; details in the two reports)

Dead `mobile.css` classes + second font stack; runtime `<style>` injection;
literal "X" dismiss buttons; three divergent empty-state layouts;
impact-matrix empty data announced as `role=alert`; high-DPI radius
overrides; admin 4-action rows → one visible + `RowActions`; org-specific
department options in admin; "Admin Dashboard" heading for user management;
unreachable logged-in panel on Login; admin console embedded in the user
dashboard; sidebar expanded sections not persisted; import warning instead
of draft retention; "the seed named admin as owner" meta-copy; badge/table/
card divergence items (Codex audit findings 19–55); graph palette divergence
documentation.

## 5. Implementation waves

Suggested order (each wave ends green: pytest + frontend lint/typecheck/
test + a live-browser pass on the touched surfaces):

- **W0 — P0 fixes (UX-01…UX-10).** Small, independent, no design work.
  **COMPLETE 2026-11-26** (two parallel medium-effort workers; acceptance
  verified live). The two open threads it left: login labels/autocomplete
  and the weak bootstrap admin password move to W3 with the login overhaul.
- **W1 — Design-system foundation.** Token additions (`--text-*`, `--scrim`,
  `--z-*`, density tokens, sidebar decision), the component kit (Button,
  Field, Card, Tabs, Dialog/Confirm, Banner, Toast, Skeleton, EmptyState,
  PageHeader), `:where()` fix for the workspace cascade, lint bans on raw
  `fontSize`/literal colors. No layout changes yet.
  **COMPLETE 2026-11-26** (two parallel workers; navy sidebar and PageHeader
  landed here, so W2's remaining scope is listed in its row). Icon work
  deferred to W4 per owner ruling. Density note: compact mode keeps
  `zoom: 0.85` for this wave — removing it requires tokenized paddings
  app-wide and lands with the W2/W3 migration. Delivered: semantic token
  layer (surfaces/text/borders/actions/scrim/z-index/6-step type scale),
  navy sidebar (light; dark keeps its existing shell), the `:where()`
  cascade fix (shared button contracts now win inside the workspace —
  verified live), the ratchet CI gate
  (`scripts/ci/check_design_tokens.py` + 1059-entry baseline: new raw
  colors / off-scale type fail, fixed debt must regenerate the baseline),
  and the component kit (`kit.tsx` + `kit.css`: Field, Card, Dialog,
  ConfirmDialog, Banner, toast, Skeleton/TableSkeleton, PageHeader with
  `document.title` handling — 12 new tests; screens adopt it in W2/W3).
- **W2 — Shell, navigation, IA.** (Navy sidebar and the PageHeader kit
  already landed in W1; icons are deferred to W4 per owner ruling.)
  Adopt PageHeader + `document.title` per screen, real `<button>` sidebar
  rows with `aria-expanded`/`aria-current` + persisted expansion, workspace
  regrouping (UX-21), glossary renames (UX-22), orphan-view decision
  (UX-20), deep links by id (UX-27), history fixes (UX-28), responsive
  master-detail (UX-35).
  **COMPLETE 2026-11-27** (four concurrent LOW-effort workers with disjoint
  file ownership; orchestrator reviewed all diffs and ran primary
  validation). Delivered: PageHeader + `document.title` ("<Label> ·
  S-A-I-L") on all eight page roots — BusinessImpact defers the header in
  the workspace via `inWorkspace` (the existing `embedded` prop); the
  shell's duplicate `<h2>` view label is gone (the bar keeps
  `data-view-label` for tests) and every Home fallback branch carries its
  own PageHeader; sidebar rows/chevrons/rail handle are native
  `<button>`s with `aria-expanded`/`aria-current="page"` and expansion
  persisted in localStorage (`lib/sidebarState.ts`, known-sections-only,
  never throws); the customer workspace is regrouped into six job-based
  groups — Overview · Relationships · Pipeline · Intelligence · Value ·
  Team — from the pure model in `lib/workspaceGroups.ts` (area ids are a
  URL contract and all 27 stayed unchanged; `LEGACY_AREA_ALIASES` empty);
  glossary published (`docs/GLOSSARY.md`) and applied (Sales → Pipeline,
  Discovery & Value → Value, Summary → Assessments, Attention →
  Opportunities — including the panel heading, constellation deep links
  and quick actions outside the workers' ownership); customer deep links
  by `?customer_id=` with the legacy `?customer=` name fallback and
  canonicalization on write (`lib/customerDeepLink.ts`; orchestrator fix:
  an own name write is consumed by raw-name comparison so a just-created
  customer is not cleared — pinned by CustomerCreateSelection.test.tsx);
  settings sections live in `?settings_section=` with REPLACE writes
  (Back exits the view in one step); TemplatesPage preserves the other
  params; the ≤900px master list collapses to a "Customers" drawer
  (dialog semantics, focus in/out, Escape/scrim/pick all close). UX-20
  (orphaned views) was deliberately NOT started — owner ruling §8 item 4
  still open; the eight URL-only views still render.
- **W3 — States & a11y.** Loading/empty/error/success contracts applied
  screen by screen, contrast fixes, dialog keyboard lifecycle, login
  overhaul, mobile overflow table items.
  **COMPLETE 2026-11-27** (three concurrent LOW-effort workers partitioned
  by component area; orchestrator reviewed, repaired 8 worker-corrupted
  files — see MIGRATION_STATUS "Validation at W3 restart point" — and ran
  primary validation). Delivered: skeleton/empty/inline-retry/toast
  contracts across the dashboard, admin, workspace and import surfaces;
  the boot phase is a branded screen; all custom modals/overlays are kit
  Dialog/ConfirmDialog on `useDialogFocus` (edit-customer + Fields,
  assessment discard, knowledge upload + dialog, every native
  confirm/alert app-wide — semantics preserved); login rework (real
  labels + autocomplete, register in a `<form>` with a real email, one
  primary action, fluid card); `SAIL_ADMIN_BOOTSTRAP_PASSWORD` with the
  password policy enforced; skip-link focus reveal; NotificationBell
  keyboard contract + clamped width; contrast tokens
  (`--status-*-on-soft`, `--on-positive`, `--on-warning`, per theme) and
  the sub-12px / neutral-400 floor; Settings + Admin tabs on
  SegmentedNav; admin tables in a contained scroll frame; mobile tab-bar
  scroll affordance; UX-45 redundant `role="button"` codemod (0 left on
  real buttons).
- **W4 — Architecture parity + polish.** Ruled scope (owner 2026-11-27):
  surface score governance (review/approve-reject scores + dimension
  config); hide/deprecate Jira ticket creation + its config section,
  team-ops actions (membership grants, ownership transfer), admin project
  config (app name, maintenance mode, category CRUD) and tech dependency
  CRUD (UX-47…UX-50 per the §8 ruling); bundle split (UX-29), the
  icon-set replacement of the emoji (deferred from W2 per owner ruling
  2026-11-26), compact-mode zoom removal once paddings are tokenized, P2
  batch.

Waves W0–W1 are prerequisites for the visual redesign; W2/W3 can interleave
per-screen once the kit exists. Delegation per `AGENTS.md` (Claude
cross-layer, Codex focused defects; owner directive 2026-11-26: LOW effort
only for all Claude/Codex delegations — W0/W1 ran medium before the
directive, W2 onward run low), orchestrator reviews diffs and runs
primary validation.

## 6. Verification log (orchestrator, this session)

| Claim | Source | Result |
|---|---|---|
| Dev copy on login | Claude P0-1 | `[live]` confirmed |
| Scoring breakdown "unavailable" on scored demo data | orchestrator | `[live]` root-caused: `storedScoring.ts:6` rejects flat shape; `use_cases.scores` in DB is flat; `dimensions.ts` + backend `extract_dimension_scores` accept both |
| Stuck overlay on failed edit | Claude P0-2 | `[code]` confirmed (`Home.tsx:593-600`) |
| Bell panel dismisses on inside mouse use | Claude P0-3 | `[live]` confirmed with a real `mousedown` dispatch (synthetic `.click()` does **not** reproduce it — tests must use real events) |
| 8 orphaned global views | Claude §1.1 | `[code]` confirmed (`Home.tsx:712-722`; only references are the render branches + `nav.ts` labels) |
| Demo seed users/ownership only under `--reset` | orchestrator | `[live]`+`[code]` confirmed (`seed.py:2571`; DB: 1 user, 0 memberships) |
| Settings nav shows only Appearance | Claude P1-24 | `[live]` confirmed |
| Global Comments auto-opens arbitrary thread | Claude P1-25 | `[live]` confirmed (thread titled "Retail Waste Reduction", no customer context) |
| Sidebar role chip binary | Claude P1-10 | `[code]` confirmed post-commit 8782fde (`Sidebar.tsx:329`: `is_admin ? 'Administrator' : 'Member'` — commit fixed the hardcoded "AI Consultant" but not the role model) |
| Dark mode token swap | orchestrator | `[live]` verified working; 0 hardcoded white surfaces on dashboard |
| Mobile overflow | orchestrator | `[live]` document stays 390px wide; customer tab bar scrolls without affordance; dashboard table inside contained scroll region |
| "(currency not recorded)" per row | orchestrator | `[live]` confirmed on dashboard + admin global tables |
| `recharts_measurement_span` "$0" | orchestrator | non-issue: off-screen aria-hidden measurement node |
| Baseline tests | orchestrator | backend 2699 passed / 1 skipped (`SAIL_SKIP_REAL_INFERENCE=1`) / 1 live-model test fails only without a configured endpoint; frontend test+lint+typecheck clean |

## 7. Evidence

- Full reports: `.hermes/ux-review-2026-11-26/claude-ux-review.md`,
  `.hermes/ux-review-2026-11-26/codex-design-audit.md` (gitignored; scratch
  copies in `~/.hermes/cache/scratch/sail-ux/`).
- Screenshots: `.hermes/ux-review-2026-11-26/shots/00–28` (desktop, dark,
  mobile).
- **W0 (2026-11-26, post-plan session)** — full primary validation:
  `ruff check backend tests` clean; backend pytest 2707 passed / 2 skipped
  (`SAIL_SKIP_REAL_INFERENCE=1`; +8 new tests: 5 password-change, 2 seed
  users + main-path); frontend `npm test` 856 passed (one
  ImpactMatrixLegend failure under concurrent CPU load reproduced green in
  isolation — load flake, component untouched), lint + typecheck + build
  clean. Live-browser acceptance on 127.0.0.1:8097 (fresh dist, re-seeded
  demo DB): login page free of dev copy; register → green status banner +
  login prefill; scoring breakdown renders 6 canonical dimensions
  (weights 20/20/15/20/15/10) for a flat-scored seeded use case; bell panel
  survives a real inside mousedown and closes on outside; Settings tabs are
  Appearance/Account/About (placebo Notifications tab gone); Account tab
  shows server-fresh profile via /auth/me/; password change round-trip
  (change → old rejected → new logs in → 12-char policy blocks a weak
  revert); Team tab shows 8 seeded users with roles; customer header shows
  "Primary rep: acme_ops_admin"; seed idempotency verified on a DB copy
  (32 users + 32 junctions, re-run creates 0).
- Live instance used: local uvicorn on 127.0.0.1:8097 (SQLite, `sail.db`,
  demo seed, `SERVE_FRONTEND=1`), admin/admin.

## 8. Restart point — decisions needed from owner

1. **Brand name** — RESOLVED 2026-11-26 (owner): the mission name.
   "S-A-I-L — OpenSource Sales and Intelligence Launchpad" applied across
   document title, README, pyproject, UI copy, and backend defaults
   (email/app-name defaults follow the same rename). Note: the `🐴`
   previously observed in the browser tab title is a browser-environment
   artifact — the served `<title>` was verified clean on the server side.
2. **Sidebar** — RESOLVED 2026-11-26 (owner): navy sidebar, using the Codex
   spec values in `codex-design-audit.md` §8 (`--sidebar-surface: #0a2540`
   and the navy token set); the white-alpha border/hover residue and purple
   leftovers are removed with it (UX-19, Codex #19).
3. **Icons** — RESOLVED 2026-11-26 (owner): keep the current emoji
   iconography for now; revisit later (deferred to W4 polish; the emoji
   census in §3 item 1 stays on the record for that pass).
4. **Orphaned views (UX-20)** — RESOLVED 2026-11-27 (owner): surface the
   four portfolio-grade ones (Impact Matrix, Department Comparison,
   Trends/Readiness Insights, Business Impact) as a "Portfolio Analytics"
   nav group; remove the four that duplicate in-customer features (Bulk
   Scoring, Templates, Score History, Export Excel). Legacy `?view=`
   aliases redirect the removed four to their in-customer equivalents.
5. **API-only features (UX-47…UX-49)** — RESOLVED 2026-11-27 (owner):
   surface SCORE GOVERNANCE only (review/approve-reject scores +
   dimension config — use-case detail + Admin). NOT surfaced (hide/
   deprecate in W4): Jira ticket creation (drop the Jira config section
   with it), team-ops actions (membership grants, ownership transfer),
   admin project config (app name, maintenance mode, category CRUD) and
   tech dependency CRUD.
6. **Wave selection**: which wave to start (recommendation: W0 — all P0,
   ~1–2 weeks of worker time).

Status: **W0 + W1 + W2 + W3 + W4 complete (2026-11-26/28); the UX
phase is done.** All §8 owner rulings resolved and applied (2026-11-27);
W4 delivered the score-governance surface, the hide/deprecate work
(Jira, team-ops, admin project config, tech dependency CRUD), the
bundle split (UX-29), the icon-set replacement (lucide-react), the
compact-mode zoom removal (token-driven density), UX-50 generic source
labels, and the P2 batch. See `docs/MIGRATION_STATUS.md` for the W4
validation record. Remaining: the owner's one-time force-push and
final human review pass.

## 9. Open items — 2026-11-30 end-to-end review (RESOLVED 2026-11-30)

End-to-end dogfood pass (scratch server :8099, text-first browser). Full
report: `.hermes/scratch/ux-review-2026-11-30/report.md`. Three items to fix:

1. **Export PDF view is a dead end** — `?view=export-pdf` mounts
   `<PDFReport>` with no `useCases` prop (`Home.tsx:798`) → always renders
   "No use cases available for export" with no customer selector.
   Fix: mount `<ExportPage initialFormat="pdf" />` (supports `initialFormat`
   natively), drop the dead `PDFReport` lazy import and (now unused)
   `components/PDFReport.tsx`.
2. **Missing per-page titles** on `admin`, `admin-pending`, `admin-users`,
   `admin-ownership`, `admin-global`, `admin-integrations`, `collab-comments`,
   `export-pdf` — tab falls back to the SPA default title instead of
   `<Label> · S-A-I-L`. Fix: PageHeader/pageTitle on those pages (or in Home
   routing), same pattern as Dashboard/Customers.
3. **`analytics-trends` duplicate route** — `?view=analytics-trends` and
   `?view=analytics-correlation` mount the same `AnalyticsDashboard` with no
   section prop (`Home.tsx:793`), showing identical "Readiness Insights"
   content while the nav labels read "Trends" and "Readiness Insights".
   Fix: pass `section="trends"` for the Trends alias (or remove the alias).

All three items are FIXED, validated, and COMMITTED in 5d400f1 (owner authorized). Export-pdf → `<ExportPage initialFormat="pdf" />`,
`components/PDFReport.tsx` deleted; per-page titles via `usePageTitle`
(kit.tsx) on AdminPage/GlobalAdminDashboard/CustomerOwnership/IntegrationSettings/
CommentThread; `analytics-trends` → `section="trends"`, `analytics-correlation` →
`section="correlation"`, PageHeader title derives from section. Frontend 997/997 +
tsc + build; design gate PASS (933 entries, 72 files). Full validation:
`docs/MIGRATION_STATUS.md` restart block (2026-11-30).

Also recorded (not defects): the "OpenSource Sales and Intelligence
Launchpad" tagline is INTENTIONAL (§8 item 1, brand = mission name) — the
stale-looking brand text is a resolved item, not a bug; a leftover
`w0_acceptance_user` in the demo DB Pending Approvals is a seed artifact.

## 10. Open items — 2026-12-08 user-perspective navigation pass

Full report: `.hermes/scratch/ux-review-2026-12-08/report.md` (scratch
server :8099 from 9ca4060; admin + member + new-user journeys; text-first
browser). The pass verified healthy: the full 17-route sweep and all 26
workspace areas render with per-page titles and zero console errors;
deep links/history canonicalize and survive reload; the registration →
pending → approve → login journey works end to end; member RBAC hides the
Admin group and scopes the portfolio; mobile 390px has no overflow and the
customer drawer works; bell, Settings tabs, customer create, account
search, sidebar collapse, breadcrumbs, quick actions, and the assessment
journey (round → use cases → detail with Edit/Re-Score/Breakdown) all
behave. Knowledge Browser import-type labels (PR #2/#3) and the generic
Intelligence Import source labels are confirmed live.

Findings, prioritized (effort: S < 1 day, M 1–3 days, L > 3 days):

| ID | Priority | Finding | Fix | Effort |
|---|---|---|---|---|
| UX-51 | **P1** | Global "Comments" (`?view=collab-comments`) still auto-opens one arbitrary use-case thread ("Retail Waste Reduction") with no picker, no customer context, and no H1 — UX-25 from this plan, re-confirmed 2026-11-30 (§6), never picked up by a wave; third confirmation now | Make it a cross-account comment inbox (thread picker + customer context + H1), or remove from global nav (owner ruling either way, per the original UX-20/25 pattern) | M |
| UX-52 | P2 | Standalone use-case detail (`?view=detail&uc=N`, reached via Comments "← Back to Detail") falls back to the SPA default `document.title`; the in-workspace detail is titled, only the standalone view is not | `usePageTitle()` on the detail view (kit.tsx pattern from the 2026-11-30 fix) | S |
| UX-53 | P2 | Deep Ingest out-of-box error reads "The application LLM is not configured" with no pointer to the fix location (Admin → Application Settings → AI service); the flagship feature looks broken to a fresh install with no path forward | Append the location to the banner, or add an admin-visible "Configure AI service" action linking to `?view=admin-integrations` | S |
| UX-54 | P2 | Settings sidebar group lists only "Appearance"; the page's real tabs are Appearance/Account/About — "change password" is invisible from the nav (UX-24 half-done: W3 moved the tabs to SegmentedNav but the sidebar child list was never updated) | Add Account and About to the Settings nav group | S |
| UX-55 | P2 | A member deep link to an unowned customer (`customer_id=2`) or a nonexistent id (`customer_id=999`) silently normalizes to the list with the generic "Select a Customer" state; the "No Access" state (CustomerDashboard.tsx:1008, the UX-38 fix) is unreachable via this path | When the requested id resolves to unauthorized/nonexistent, render the No Access state (or a "customer not found" banner) instead of the silent fallback | S–M |
| UX-56 | P3 | Members cannot create customers — "New Customer" is admin-only; a rep who meets a prospect has no in-app path (may be intentional) | Owner ruling: surface to members (pending-approval semantics) or document the admin-only policy in the user manual | S (ruling) |
| UX-57 | P3 | Intelligence Import still clears unsubmitted files/entries on refresh/leave — the 2026-11-26 P2 item "import warning instead of draft retention", still a warning | Draft retention (sessionStorage or server-side draft) replacing the warning | M |
| UX-58 | P3 | Assessment round rows are informational (Archive-only overflow); the way into round work is the quick links above the table — fine today, less so with multiple rounds | "Review round →" row action when rounds accumulate | S |

Suggested order: UX-51 first (it is the only P1 and the oldest carry-over);
UX-52/53/54/55 batch as one S-effort wave (all small, disjoint files);
UX-56 awaits an owner ruling; UX-57/58 when capacity allows.

**Status — P1 + P2 FIXED 2026-12-08** on branch `ux-nav-fixes-2026-12-08`
(owner directive: complete P1 and P2, commit and push). UX-51 delivered
as the cross-account thread inbox (picker + customer context + H1;
origin-aware Back); UX-52/53/54/55 as specified in the table above. One
implementation correction en route: the first UX-54 doNav variant wrote
`?settings_tab=` from any view and left a stale `?view=` for the URL→view
safety net to re-apply (the F1 oscillation class — reproduced live: the
Account click bounced back to the dashboard); the write is now guarded to
fire only when the URL view already matches, with a regression test that
is RED on the unguarded variant. Validation: backend 2802 passed /
2 skipped (`SAIL_SKIP_REAL_INFERENCE=1`); frontend 1026/1026 (126 files,
+10: `UxNavFixes.test.tsx` ×9 + the nav.test.ts settings-group case);
eslint + tsc + build clean; design-token gate PASS (933 entries / 72
files, multiset-verified re-key ×2 for the line shifts); repo hygiene
PASS; all five fixes re-verified live in the browser on a scratch server
(inbox → thread → back-to-inbox, handoff preserved, standalone detail
title, Settings tab routing incl. the oscillation path, LLM-not-
configured banner text, Customer Not Available + dismiss). UX-56/57/58
remain open (owner ruling / P3).

**Status — UX-57 + UX-58 FIXED 2026-12-08** on branch
`ux-p3-fixes-2026-12-08` (owner: "push and keep working" — the remaining
open items; UX-56 still awaits an owner ruling). UX-57: unsubmitted
import drafts (the selected file, and the VMware target customer) are
retained in sessionStorage per source for the tab's lifetime —
refreshing or coming back restores them; the 3 MB cap keeps large files
volatile; the page's Discard is a true discard (the retained draft is
cleared); the subtitle describes retention instead of the loss warning;
the leave guard keeps its Stay/Discard friction for dirty navigation.
UX-58: every round row (active and archived) carries a "Review round"
overflow action that opens the Use Cases area filtered to that round;
the Use Cases area shows a round filter once a customer has more than
one round; the active-round card scopes to the active round; the generic
link clears the filter; switching customers resets it. Validation:
backend 2802 passed / 2 skipped (local SQLite; CI's
Backend-on-PostgreSQL job green on the same tree); frontend 1040/1040
(128 files, +14: `ImportDraftRetention.test.tsx` ×6,
`UxRoundReview.test.tsx` ×8); eslint + tsc + build clean; design-token
gate PASS (933 entries / 72 files — the two new filter-control literals
were switched to `--text-14` rather than banked as debt; the remaining
re-key was multiset-verified pure line shift); repo hygiene PASS; both
fixes re-verified live in the browser (draft restore across reload,
Stay/Discard semantics, round-row Review → filtered Use Cases,
empty-round state with Show-all, quick-link clearing). UX-56 remains
open (owner ruling).

**Status — UX-56 RESOLVED 2026-12-08** (owner: "proceed with UX-56" —
the ruling to surface creation with pending-approval semantics rather
than document the limitation). Policy: any active account except
auditor/ps_admin may create a customer. An admin's creation is direct;
every other identity — member, rep, or any sales role — creates a
prospect (`ownership_status = needs_review`, creator as provisional
owner) entering the existing admin ownership-review queue: the
sales-manager flow, generalized. Resolution stays API-only per the W4
ruling that kept the ownership-transfer actions out of the UI. The
frontend gate mirrors the backend (Home `canCreateAccounts`; the create
view auto-opens for every creator identity; auditor/ps_admin keep the
denied state) and the backend re-checks the effective role at submit —
the creator re-read keys on is_active, so a stale or inactive identity
is refused. Validation: backend 2809 passed / 2 skipped (restructured
prospect tests: every creating role enters the queue with provisional
ownership + audit; auditor/ps_admin/inactive refused; the mutation
suite's non-admin create now asserts the review-queue entry); frontend
1041/1041 (the gate tests drive the effective role through the real App
path: member → prospect form with the review note, auditor → denied);
eslint + tsc + build clean; design-token gate PASS (multiset-verified
line-shift re-key, 933 entries / 72 files); repo hygiene PASS; the full
member journey live-verified in the browser (member sees "New
Prospect", creates a prospect as provisional owner, and it appears in
the admin Customer Ownership queue). Docs: USER_MANUAL (§1.2 roles
table, §4.2), ADMIN_MANUAL (§6 prospects), CHANGELOG. UX-56 was the
last open §10 item — the 2026-12-08 review is fully cleared.

## 11. Open items — 2026-12-14 full end-to-end validation

**Scope:** full application validation at 9436d76 — structure, bugs, UX,
and enhancement opportunities (owner-directed). **Method:** orchestrator
primary validation (backend 2809/2 + frontend 1041/1041 re-confirmed;
disposable live instance with fresh alembic-0031 DB: 68/68 HTTP probe
checks incl. a 115-route GET sweep with zero 5xx; browser journeys —
all 18 nav views + all 28 workspace areas, comment post, UX-56 member
prospect journey into the admin ownership queue, auditor read-only,
deep-ingest review→confirm→503 UX-53 banner, edge deep links, 390px
responsive — zero console errors) plus two independent read-only reviewers
(Claude: backend/data/structure; Codex: frontend/delivery/docs) whose
findings were verified claim-by-claim (CONFIRMED / PARTIAL / CITED /
REFUTED labels in the report).

**Status: fixes NOT started — scope ruling pending.** Full evidence:
.hermes/scratch/e2e-validation-2026-12-14/REPORT.md + reviewer logs +
http-probe.json (gitignored). Items numbered for ruling ("skip V1, do
V2-V7").

### Findings (V1-V43)

CRITICAL:
- V1 Import drafts survive auth changes / cross user accounts (sessionStorage
  keys lack identity; clearAuth never clears them). CONFIRMED.

HIGH:
- V2 Sales-evaluations item routes: frontend trailing-slash URLs 404 against
  no-slash backend routes (redirect_slashes=False). CONFIRMED LIVE.
- V3 Sales-evaluation Delete confirmation unreachable (deletingId never set).
  CONFIRMED. (Compounds V2.)
- V4 Admin "Add User" calls the public self-registration route — 403s when
  self-registration is disabled; proper admin route exists. CONFIRMED.
- V5 UX-56 gate discrepancy: frontend uses global role only, backend uses
  effective_role (sales_role precedence) — hybrid combos diverge both ways.
  CONFIRMED. Backend authoritative; UI defect.
- V6 Discarded import drafts can be resurrected by an in-flight FileReader
  (generation guard misses clearImportDraft) — breaks UX-57 true-discard.
  CONFIRMED.
- V7 Rate-limit client IP = leftmost XFF entry behind a trusted proxy
  (client-controllable). CONFIRMED (deployment-conditional).
- V8 Failed-login lockout tracker evicts oldest entries at cap — victim
  lockout resettable with ~500 random-username failures; with V7 in proxied
  deployments: effectively unlimited guessing. CONFIRMED.
- V9 Business Impact scoped totals computed from the first 100 use cases
  only (no pagination). CONFIRMED.
- V10 Comments inbox + readiness analytics silently truncate at first 100
  use cases (3 unpaginated call sites). CONFIRMED.
- V11 Notification bulk actions report success after failed/incomplete
  writes. CONFIRMED.
- V12 Hygiene gate --staged mode validates working-tree content under staged
  filenames. CONFIRMED.

MEDIUM:
- V13 RBAC write-block middleware Bearer-only — cookie/API-key writes skip
  it; per-route can() mitigates; exhaustive sweep not run (exploitability
  unproven, defence-in-depth broken). CONFIRMED mechanism.
- V14 Deactivated users pass auth via JWT-payload fallback; can change own
  password (no is_active checks on self-service routes). CONFIRMED.
- V15 No token revocation (logout/deactivation/password-change leave tokens
  valid). CONFIRMED.
- V16 Rate buckets keyed by exact path — bulk/scoring sub-routes never
  match their stricter limits. CONFIRMED.
- V17 Notification counts/Read filtering capped at 100-row windows. CONFIRMED.
- V18 Business Impact retry stuck behind previous error (error never reset).
  CONFIRMED.
- V19 Business Impact customer-switch race (no sequencing; AssessmentList
  has the correct pattern). CONFIRMED mechanism.
- V20 Notification bell retrieval failures look like empty success. CONFIRMED.
- V21 api.ts: failed body read of a 200 response becomes apparent successful
  empty response (undefined as T). CONFIRMED.
- V22 Admin dashboard silently loses user directory/stats on failure.
  CONFIRMED.
- V23 Hygiene fixtures/synthetic exception exempts ALL forbidden file types
  incl. .env/.pem/.key/.db. CONFIRMED.
- V24 Regression coverage stops short of V1/V3/V6 transitions. CONFIRMED.
- V25 Admin/eval inputs lack persistent labels; no native form submission.
  PARTIAL.
- V26 Admin Add User permits duplicate submissions while pending. CONFIRMED.
- V27 Sales-evaluation selections read stale list after async refresh.
  CONFIRMED (pattern).
- V28 Evaluation response types conceal backend nullability (any-typed).
  CONFIRMED.
- V29 Pipeline stage admin can overwrite edits during pending save. CITED.
- V30 Pipeline stage validation/retry inconsistencies. CITED.
- V31 Login 403 oracle (password-correct vs wrong distinguishable on
  disabled accounts); lockout tracker ignores these 403s. CONFIRMED (narrow).
- V32 Wrong current password on /me/password/ unrecorded (stolen-session
  guessing at general rate). CONFIRMED.
- V33 Middleware-order side effects: CORS headers missing on RBAC 403 /
  rate-limit 429; OPTIONS consumes budget; RBAC blocks untracked. CONFIRMED
  (cross-origin conditional).
- V34 Private-denylist coverage conditional (absent denylist → pass; >2MB/
  binary skipped). CONFIRMED.
- V35 Frontend class gate narrower than stated policy. CITED.
- V36 Design-token gate misses 4-digit hex + excludes graph files. CONFIRMED.
- V37 Commit-message gate narrower than policy. CITED.
- V38 CI container job never exercises runtime. CONFIRMED.
- V39 Skip link has no destination on Login/NotFound. CONFIRMED.
- V40 SQLite FK enforcement only on network filesystems (manual-cleanup
  trade-off). CONFIRMED.
- V41 Migration revision-ID hygiene (prefix collision; non-hex ids).
  CONFIRMED.
- V42 [orchestrator] CustomerResponse omits ownership_status — create
  response can't convey review-queue state. LOW.
- V43 [orchestrator] Sales-evaluation create returns 200, not 201. LOW.

REFUTED: reviewer claim that the rate-limit dispatch env re-read can diverge
from the import-time install — not realizable in this wiring (dotenv loads
before both read paths). Dropped.

### Enhancement opportunities (owner-requested)

Functional: EN1 token revocation design; EN2 cookie-aware RBAC middleware;
EN3 route-template rate buckets; EN4 customer-list pagination; EN5 Comments
inbox server-side search/filter/pagination; EN6 notification action
feedback/partial-completion reporting; EN7 expose the unused
/api/analytics/correlations/ capability; EN8 prediction candidate selection
beyond first-15; EN9 saved-views discovery guidance; EN10 pipeline stage
admin safeguards; EN11 customer-selector error recovery; EN12 evaluate
per-customer account-impact reuse; EN13 import retention visibility;
EN14 evaluation lifecycle controls (after V2/V3); EN15 structured logging
of failed logins/lockouts/RBAC blocks.

Visual: EN16 Business Impact state standardization; EN17 pipeline stage
admin into shared components; EN18 off-scale typography migration;
EN19 notification empty-state consistency; EN20 [orchestrator] Comments
inbox row composition (customer name duplication).

Delivery: EN21 CI container runtime smoke gate.

### Documentation gaps

G1 CHANGELOG admin-screenshot count stale (5 vs 6). G2 USER_MANUAL describes
superseded auto-open Comments behavior. G3 import source list inaccurate
(vs the five-source registry; Azure DI misplaced). G4 universal
preview-then-confirm claim overstated. G5 UX-57 retention undocumented in
manual (and V6 qualifies the discard guarantee). G6 UX-58 round review
undocumented. G7 workspace group descriptions disagree with the rail.
G8 manual coverage thinner than the 26-area registry. G9 pipeline stage
administration missing from ADMIN_MANUAL. G10 Docling alternative provider
undocumented. G11 glossary missing operational terms. G12 API-only
exclusions consistent (no action). G13 restart-point claims accurate for
main paths; edge cases = V1/V5/V6. G14 CHANGELOG /me//. notation misleading.
(Verification labels in the report; G1-G4, G7, G9, G12 orchestrator-verified.)

**Wave-1 status — MERGED 2026-12-15 (PR #7, rebase; main tip 0923b46).**
Owner ruling (2026-12-14): wave 1 = V1-V12 +
V24 tests + G1-G4/G7/G9/G14 + EN5/EN7/EN21; the rest deferred/recorded.
Implementation: three low-effort workers with non-overlapping file ownership
(Claude: frontend; Codex: backend auth hardening; Codex: delivery/docs),
orchestrator-reviewed. Verification: backend suite 2817/2 (exit 0, ruff
clean); frontend lint/typecheck/build clean + 1064/1064 + both policy gates
(the design-token baseline re-keyed for Home.tsx's line shift — multiset-
verified identical debt, bundled in the frontend commit); disposable live
instance: wave-1 probe 16/16 + original 70-check probe 70/70; browser-
verified V1 cross-identity draft drop, V3 delete flow, V5 hybrid-role
gates, EN5 inbox, EN7 panel (zero console errors); EN21 smoke sequence
proven locally against the image (the worker's script was missing the
SPA-serving flag — orchestrator fixed); V12 gate tests RED→GREEN.
Residual notes: V8's all-entries-locked eviction edge degrades to
oldest-last-failure (strictly better than before; a full fix needs
persistent/per-IP accounting — recorded, not scheduled). Evidence:
.hermes/scratch/e2e-wave-1-2026-12-14/ (worker logs, battery logs,
smoke log, probes).

**Merged 2026-12-15:** PR #7 (owner: "push for pre-merge, merge after
clean"), PR CI run 49544938393 green on all six jobs including the first
live container-runtime-smoke run; rebase merge → main tip 0923b46 with
linear history preserved; main CI run 49588692716 green; branch deleted
local+origin after tree-identity verification (diff = 0). Deferred
remainder (V13-V43 outside wave 1, EN1-EN4/EN6/EN8-EN20, G5/G6/G8/G10/G11)
awaits a future owner wave ruling.

**Wave 2 — MERGED 2026-12-15 (PR #8, rebase; main tip af01203).** Owner
ruling: "start wave-2" = the deferred remainder; "push for pre-merge" +
merge-after-clean. Three low-effort workers with non-overlapping file
ownership
(Claude: frontend 22 items; Codex: backend 10 items incl. migration 0032;
Codex: delivery/docs 11 items), orchestrator-reviewed. Verification:
backend suite 2846/2 (exit 0, ruff clean); frontend lint/typecheck/build
clean + 1094/1094 + both policy gates (design-token baseline re-keyed
933→916 — multiset-verified pure line-shifts plus 17 intentional
removals, zero new debt); disposable live instance (fresh DB, alembic
0032): wave-2 probe 18/18 (V42 ownership_status, V43 201, V14 deactivation
401, V15 password-change token invalidation) + original probe 70/70 (zero
regressions); browser spot-checks (V39 skip-link target, notifications,
deals/stage surfaces) zero console errors. Flagged for owner, NOT
implemented: V40 (FK-pragma trade-off — record-only recommended), V41
(migration-id rename — record-only recommended: high risk, zero benefit),
EN4 (server-side customer pagination — own cross-cutting slice), EN12
(account-impact reuse — evaluate metric equivalence first).

**Merged 2026-12-15:** PR #8 CI green on all six jobs (run 49605996376 —
Backend-on-PostgreSQL proved migration 0032 on PG; the container build
ran its runtime-smoke step); rebase merge → main tip af01203 with linear
history preserved; main CI run 49609555644 green; branch deleted
local+origin.

**Flagged-item rulings (owner, 2026-12-15):** V40 IMPLEMENTED AND MERGED
(PR #9, rebase → main tip 19ec60a; PR CI green on all six jobs incl.
Backend-on-PostgreSQL; main CI run 49629465683 green) — SQLite FK
enforcement unconditional (PG parity), RED→GREEN regression tests +
full-suite proof. V41 RECORD-ONLY, closed —
renaming deployed revision ids is high risk, zero benefit. EN4 RECORD-ONLY
— not scheduled; a well-defined slice when scale pressure arrives. EN12
CLOSED record-only — wave-2 pagination fixed the defect; unifying the two
calculations risks silent metric changes without proven equivalence.
