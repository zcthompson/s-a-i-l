# Changelog

All notable changes to S-A-I-L are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed
- Global Admin Dashboard renders a single visible `<h1>Global Admin Dashboard</h1>`
  in every state (loaded, loading, error, denied, services-only, stats-missing),
  matching the one-h1-per-view convention. Skeletons stay inside the
  `role="status"` container so the heading is never announced as status.
- `docs/SECURITY_PLAN.md`: removed a stray cross-project reference ("VME/session-lifetime
  governance" → "session-lifetime governance").

### Removed
- Consumed restart-point notes: `docs/MIGRATION_STATUS.md` and `docs/UX_PLAN.md`
  (the W0–W4 plan and the "resume here" history are complete and archived in git history).

### Documentation
- Added `docs/USER_MANUAL.md` (full user manual, with 10 embedded screenshots
  from a live demo instance — `docs/screenshots/`), `docs/ADMIN_MANUAL.md`
  (application-management admin manual, with 5 screenshots), and this
  `docs/CHANGELOG.md`.
- Screenshots: demo-data values are masked where they were config or junk
  (pending-user identity, AI model name).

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
- Cookie-session boot gate from `/me//`, logout route clears the cookie,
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
