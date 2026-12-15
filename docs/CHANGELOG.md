# Changelog

All notable changes to S-A-I-L are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Deep customer ingest (customer workspace → Intelligence → Deep Ingest):
  paste research evidence and the configured AI service normalizes and
  scores it into contacts, technologies, and customer profile facts.
  Application is evidence-bound — every value must be quoted verbatim from
  the submitted evidence, a vendor is kept only when the evidence names it,
  numbers must carry their unit/currency, ranges are rejected, and existing
  data always wins; *suggested* items are kept for review, never applied.
  The run is confirmation-gated and ends with a review report (applied /
  skipped / suggested, with score, rank, provenance, confidence, and
  verbatim quotes); the raw evidence is stored as a knowledge document on
  the customer. Available to admins and sales managers with edit rights on
  the customer; 503 when the AI service is not configured. Migration
  `0031_customer_profile_facts` adds the nullable profile-fact columns
  (headcount, annual revenue, revenue band, industry, headquarters) and a
  provenance map — additive and reversible.
- Comments inbox (Global Intelligence → Collaboration → Comments): server-side
  search and per-customer filtering, 50-thread pages with Load more, and a
  loaded-thread count — the inbox no longer stops at the first 100 use cases.
- Score–impact correlation panel in Readiness Insights: Pearson r, R², mean
  readiness score and mean estimated impact over the scoped scored use cases,
  with the sample size and an interpretation caveat; a clear empty state when
  nothing is scored (exposes the existing analytics capability in the UI).
- CI: a container runtime smoke step — the image boots on a fresh volume and
  health, SPA + asset delivery, and migration completion are verified before
  the job passes (`scripts/ci/container_smoke.sh` reproduces it locally).
- Wave-2 enhancements (end-to-end validation, 2026-12-15): prediction
  candidate picker with search and paging; saved-view guidance beside the
  control; import retention visibility (files that will not persist across
  refreshes are labeled); sales-evaluation rename/status controls;
  pipeline-stage administration rebuilt on the shared component system with
  active/retired status; notification busy feedback and failed-item retry;
  consistent notification empty states; Business Impact loading/failure/
  empty states standardized on the shared banner and EmptyState; Comments
  inbox row composition de-duplicated; customer-dashboard and Business
  Impact typography migrated to design tokens.
- Session security: accounts carry a `token_version` — password changes,
  admin resets, and deactivation invalidate previously issued tokens
  (migration `0032_token_version`; deployment note: tokens issued before
  the upgrade lack the version claim, so every user re-authenticates once
  after deploying). The RBAC write-block middleware also covers cookie and
  API-key sessions, rate-limit buckets are keyed by route template (bulk
  and scoring sub-routes share their stricter budgets), and failed-login,
  lockout, and RBAC-block events are logged structurally.

### Fixed
- Global Admin Dashboard renders a single visible `<h1>Global Admin Dashboard</h1>`
  in every state (loaded, loading, error, denied, services-only, stats-missing),
  matching the one-h1-per-view convention. Skeletons stay inside the
  `role="status"` container so the heading is never announced as status.
- `docs/SECURITY_PLAN.md`: removed a stray cross-project reference ("VME/session-lifetime
  governance" → "session-lifetime governance").
- Login rate limiting charged successful logins against the failures-only
  budget: the exemption compared the raw request path while the real login
  route is `/api/auth/login/` (trailing slash), so roughly ten correct
  logins from one IP locked the route for the window. The exemption now
  compares the canonical bucket.
- "New Customer" clicked from inside a customer workspace was a dead end:
  the stale `?customer_id`/`?area` teardown did not run for the create
  view, so the create form never showed.
- Settings showed "Unsaved changes" (with an enabled Save button) for
  accounts that never saved an appearance; the dirty state now reflects
  real form edits only.
- `scripts/build_test_db.py` failed at `create_engine` — it set
  `SAIL_DATABASE_URL` to a bare filesystem path instead of a `sqlite:///`
  URL (broken since the original import). It now builds and seeds the test
  database; the `scripts/` tree is ruff-clean.
- Navigation and wayfinding fixes from the 2026-12-08 UX review
  (UX_PLAN.md §10). The global Comments view shows a cross-account thread
  inbox — a picker with customer context and a page heading — instead of
  auto-opening the first accessible use case's thread; Back from an
  inbox-opened thread returns to the inbox, while threads opened from a
  customer workspace still return to the use-case detail. The standalone
  use-case detail view (`?view=detail&uc=N`) sets its own document title.
  The Settings sidebar group lists the page's real tabs (Appearance /
  Account / About) and the Account / About items route to those tabs
  (an explicit `?settings_tab=` still wins). A customer deep link to a
  customer not in the list (unowned or nonexistent) renders an explicit
  "Customer Not Available" state with a way back instead of silently
  falling back to the generic empty state. The Deep Ingest
  "LLM not configured" error names the fix location (Admin → Application
  Settings → AI service).
- Member prospect creation (UX_PLAN.md §10 UX-56, owner-directed
  2026-12-08): any active account except auditor/ps_admin may create a
  customer. An admin's creation is unchanged (direct); every other
  identity creates a prospect — `ownership_status = needs_review`, the
  creator as provisional owner — entering the existing admin
  ownership-review queue: the sales-manager flow, generalized. The sidebar
  entry is labelled "New Prospect" for non-admins and the create view
  opens for every creator identity; auditors and ps_admin keep the denied
  state, and the backend re-checks the effective role at submit.
  Resolving a prospect stays API-only, per the W4 ruling that kept the
  ownership-transfer actions out of the UI.
- Assessment round rows and Intelligence Import drafts (UX_PLAN.md §10
  P3 batch, owner-directed 2026-12-08). Every assessment round row now
  carries a "Review round" action that opens the customer's Use Cases
  area filtered to that round (the filter select appears once a customer
  has more than one round; an empty filtered round says so with a
  Show-all-rounds action; the generic "Review customer use cases" link
  clears the filter; switching customers resets it). Unsubmitted
  Intelligence Import drafts — the selected file and the VMware target
  customer — are retained in the tab's session storage: refreshing or
  coming back restores them, files over 3 MB stay volatile, and the
  Discard confirmation now clears the retained draft for real. The
  import page's subtitle describes the retention instead of the old loss
  warning.
- Intelligence Import drafts are identity-isolated: drafts record their
  author, another account in the same tab never inherits them, logout clears
  them, and a discarded draft can no longer be resurrected by a file read
  still in flight.
- Sales evaluations: item get/update/delete now target the real backend
  routes (the client's trailing-slash URLs 404'd under redirect_slashes=off),
  and the Delete button opens its confirmation and deletes the selected
  evaluation.
- Admin dashboard "Add User" creates through the admin user-creation route,
  so it works on deployments with self-registration disabled (the account is
  still created pending approval).
- The customer/prospect create gate mirrors the server's effective role:
  hybrid identities (e.g. a global `user` with sales role `auditor`) see
  exactly what the backend will accept.
- Business Impact scoped totals and Readiness Insights aggregate over the
  full use-case set (paged), not just the first 100 records.
- Notification bulk actions mark only server-confirmed rows read and report
  failures instead of a false success.
- Login hardening: behind a trusted proxy the rate limiter uses the rightmost
  untrusted X-Forwarded-For address, and the failed-login tracker no longer
  lets a flood of random usernames evict an active lockout.
- The repository hygiene gate's `--staged` mode inspects staged (index)
  content instead of the working tree.
- SQLite foreign-key enforcement is now unconditional (V40): the local
  default engine previously left FKs off (network-fs-only pragma), making
  delete paths silently depend on manual cleanup; enforcement now matches
  PostgreSQL, where CI has always run the full suite. Performance pragmas
  (journal mode, busy timeout, synchronous) stay network-fs-only.
- Wave-2 fixes (end-to-end validation): a failed body read of a successful
  response no longer masquerades as an empty success; Business Impact no
  longer races customer switches and its retry clears stale errors;
  notification counts and the Read filter represent the loaded window
  honestly and bell fetch failures offer a retry instead of an empty list;
  the admin console surfaces directory/stat retrieval failures with retry
  instead of silently dropping the table, and its user-creation form has
  real labels, native submission, and a busy guard; sales-evaluation
  selection survives refreshes and customer switches; pipeline-stage
  validation rejects empty positions and keeps drafts on failed saves; the
  skip link has a destination on the login and not-found screens; customer
  responses carry `ownership_status` and sales-evaluation creation returns
  201.
- Gate hardening: the repository hygiene gate's synthetic-fixture exception
  no longer exempts secret/archive file types (data fixtures only) and its
  summary reports content-matching coverage; the frontend class gate scans
  the full source tree; the design-token gate recognizes 4-digit hex
  colors; the commit-message gate scans full messages (no comment
  stripping) with broader attribution patterns.

### Removed
- Consumed restart-point history: `docs/MIGRATION_STATUS.md` is
  consolidated to a final-state record (the session-by-session log is
  complete and archived in git history and the gitignored evaluation
  notes); `docs/UX_PLAN.md` is retained as the completed W0–W4 plan of
  record.

### Documentation
- Added `docs/USER_MANUAL.md` (full user manual, with 11 embedded screenshots
  from a live demo instance — `docs/screenshots/`), `docs/ADMIN_MANUAL.md`
  (application-management admin manual, with 6 screenshots), and this
  `docs/CHANGELOG.md`.
- Screenshots: demo-data values are masked where they were config or junk
  (pending-user identity, AI model name).
- Deep-ingest coverage: `docs/USER_MANUAL.md` §4.4 (Fig. 6; later figures
  renumbered), `docs/ADMIN_MANUAL.md` §4.1 + §9, and `docs/GLOSSARY.md`.
- End-to-end validation corrections (2026-12-14): admin screenshot count,
  Comments inbox behavior, Intelligence Import source list and per-pane
  workflows, workspace group descriptions, pipeline stage administration
  (`docs/ADMIN_MANUAL.md` §4.6), and the session boot-gate endpoint notation.
- Wave-2 documentation: import draft retention (UX-57, incl. account
  isolation) and round review (UX-58) workflows in the user manual;
  workspace-area coverage expanded to the shipped registry; saved-view
  workflow documented; document-processing provider choice (Docling vs
  Azure) in the admin manual; glossary terms for saved views, worklists,
  QBRs, pipeline stage classes, round filtering, and ownership review.

## [0.0.1] - 2026-11-30

First release. The working tree as of 2026-11-30.

### Added
- FastAPI + SQLAlchemy + Alembic backend (SQLite default, PostgreSQL supported),
  with full test suite (backend, 2735+ passing), CI workflows, lint/typecheck
  gates, repository guardrails and a gitleaks secret scan.
- React 18 + TypeScript + Vite frontend with multi-user demo seed: dashboard,
  customers, assessment list + use-case detail (scoring, review history,
  dimensions), portfolio analytics (Impact Matrix, Department Comparison,
  Readiness Insights, Business Impact), Global Intelligence (import, comments,
  notifications, exports), settings (appearance, account), and a full admin
  surface (Pending Approvals, All Users / add-edit-reset, Application Settings
  (Slack/Teams), Global Admin Dashboard, Customer Ownership).
- httpOnly, SameSite=Strict session cookie (memory-only SPA token; advisory UI
  hints in localStorage; `SAIL_COOKIE_SECURE` for TLS deployments); body token
  retained for API clients; WebSocket accepts the upgrade cookie.
- Cookie-session boot gate from `/api/auth/me/`, logout route clears the cookie,
  client password floor aligned to the server's 12-character policy.
- Real-browser-driven UX redesign (W0–W4): design tokens in light + dark,
  semantic surfaces, navy sidebar, shared component kit (PageHeader/TableSkeleton/
  Banner/ConfirmDialog/toast/Skeleton), states contracts on every surface,
  numeric scale and aria-labelled tables, lucide-react icon set, dynamic
  component-based titles, workspace grouping, and the portfolio analytics
  nav group.
- Import pipeline: generic CSV import (preview/confirm), knowledge upload
  (Azure Document Intelligence provider), Red Hat / RVTools / NetSuite / Azure panes.
- Exports: PDF / Excel / CSV, computed from a chosen customer + assessment round.
- Design-token ratchet gate (`scripts/ci/check_design_tokens.py`) with a
  line-number-keyed baseline.

### Changed
- Rebranded the product to the mission name "S-A-I-L — OpenSource Sales and
  Intelligence Launchpad" (brand = mission name) across UI, README, pyproject,
  document title and copy.
- Sidebar: section groups, localStorage-persisted expansion, real buttons,
  `aria-expanded`/`aria-current`.
- Customer workspace: job-grouped areas, deep links (`?customer_id=`,
  legacy names canonicalized), mobile drawer, contained tables.
- Admin section: wider tables contained in scroll regions; admin tables never
  force horizontal page overflow.
- SPA served with `no-cache` document + hashed-asset caching (ETag).
- Rate-limit UI: 429 messages now include the estimated retry time.
- Score governance: review/approve/reject score drafts in use-case detail;
  admin dimension config; hide/deprecate unsurfaced features (Jira, team-ops,
  project config, dependency CRUD) — API-only.

### Fixed
- Login dev-copy and register-as-disabled-error defects; edit-dialog
  stale-selection bugs; unknown-view h1/title; customer create deep link
  losing selection; FAILED knowledge counted as awaiting processing; weighted
  vs holistic score ambiguity; export-pdf dead end (now the full Export flow);
  per-page titles for admin/comments/ownership surfaces; analytics-trends vs
  analytics-correlation section-aware headers; SPA document revalidation;
  dimension-weight unbounded (now (0, 1]); whitespace-only customer names
  (now rejected); rate limiter counting successes (now counts failures only).

### Security
- Fail-closed bootstrap: `SAIL_ADMIN_BOOTSTRAP_PASSWORD` required for a fresh
  database's admin; weak policy aborts; seed never prints the password.
- CORS default removed (same-origin); wildcard origins refused at startup.
- Security headers on every response (CSP, nosniff, referrer-policy,
  X-Frame-Options DENY).
- CSV/Excel export formula injection neutralized (cells beginning with
  `=`, `+`, `-`, `@` are prefixed with an apostrophe).
- Knowledge-download filename sanitized at response time; bounded uploads;
  structured logging without secrets; admin fail-closed route gating.

### Documentation
- README rewritten (local quickstart, session authentication, integrations).
- `docs/GLOSSARY.md` (product terms), `docs/GRAPH_PALETTE.md` (Mobius palette),
  `docs/SECURITY_PLAN.md` (security review record).

No release tag is published yet. The package version is `0.0.1` (see
`pyproject.toml`); this file tracks the working tree, not a published
release, and changes will be versioned once a release is cut.
