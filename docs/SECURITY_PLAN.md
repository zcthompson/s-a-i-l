# Security & bug review — plan of record (2026-11-29)

## Status (2026-11-29)

- **H-1 — DONE** (owner ruling: fail closed; applied 2026-11-29): `SAIL_ADMIN_BOOTSTRAP_PASSWORD` now REQUIRED for the first database's admin — unset → seed refuses with a non-zero exit; weak → policy abort; strong → admin created (source printed, never the value). The old default-password warning path is gone. Tests rewritten; README/.env.example updated. Live-verified on a scratch database.
- **H-2 — interim DONE** (owner ruling: hardening only, localStorage kept, short token lifetime): advisory-only contract documented in `auth.ts` (token + role/admin flags = UI hints; server authoritative); default `SAIL_TOKEN_EXPIRE_MINUTES` shortened 1440 → 480 (8 h) in `backend/config.py` + `.env.example`. Cookie-session rework remains a separate design session.
- **M-1 — DONE** (2026-11-29): CORS wildcard+credentials default removed — empty `SAIL_CORS_ORIGINS` now installs no CORS middleware (same-origin; vite dev server proxies `/api`); `*` in the explicit list aborts startup with a clear message; `.env.example` documents the refusal. Verified by subprocess import (wildcard → RuntimeError; unset → import OK, no CORS middleware).
- **M-2 — DONE** (2026-11-29): the knowledge-download route sanitizes the stored filename at response time (basename strip, CR/LF+quote strip, character allow-list, bounded length, extension check, safe fallback); stored name left untouched; new regression test `test_download_sanitizes_hostile_filename` (CR/LF + quote + path traversal → single safe basename in Content-Disposition). Added supporting tests; `_attachment_filename` helper in `backend/routes/customer_knowledge.py`.
- **M-3 — DONE** (2026-11-29): security headers middleware (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`) applied to EVERY response (SPA + API + 404s + rate-limited), declared after the SPA middleware so it wraps it. Verified live on a scratch server: SPA document, /healthz, 404s, rate-limit responses all carry the headers.
- **L-1 — DONE** (2026-11-29): CSV and Excel exports neutralize cells whose value starts with `=`, `+`, `-`, `@` (apostrophe prefix) — `_cs_cell` helper in `backend/services/stats_service.py` applied at every cell write in `export_to_csv` + `export_excel` (sheets 1-5). New regression test for the CSV path.
- **L-2 — DONE** (2026-11-29): AdminConsole client-only password check aligned to the server default (12 chars), was 8. No server change (server already enforces >= 12).
- **Phase 1 COMPLETE.**
- **H-2 cookie-session rework — DONE** (2026-11-30, owner ruling "move to next phase"): the SPA authenticates with an httpOnly, SameSite=Strict session cookie (`SAIL_COOKIE_SECURE` for TLS deployments; body token kept for API clients); token is memory-only in the SPA (never localStorage); boot gate established from /me/ (cookie-authenticated); logout route clears the cookie; WebSocket accepts the upgrade cookie; advisory UI hints (username/roles/email/department) stay in localStorage; new backend tests (5) + new frontend tests (4); 997 frontend / 2735 backend tests green.
- **Phase 2/3 — cookie session complete; nothing else pending in this plan.** (Remaining open: VME/session-lifetime governance + Phase 2 verification pass.)

Scope: full static review of the s-a-i-l application (backend FastAPI + SQLAlchemy + Pydantic v2; frontend React 18 + TS + Vite), tip ce9e967. Two independent read-only reviewers (backend, frontend) + orchestrator verification of every claimed finding. Phases 1 (H-1/H-2 interim, M-1, M-2, M-3, L-1, L-2) and the H-2 cookie-session rework are DONE.

Method: static read of `backend/` (main, auth, config, database, rate_limit, upload_size, storage, seed, knowledge_ingestion, entrypoint, monitoring, runtime + route/service skim) and `frontend/src` (XSS sinks, token storage, security headers, error handling). Findings were verified against the actual files/lines by the orchestrator before being admitted into this plan. Static review of ~41k backend lines can miss runtime-only behavior (e.g. middleware ordering, live header emission, cross-origin cookie behavior); live verification is part of the per-fix validation steps below.

## Findings (verified — do not re-review blindly)

### High

**H-1. Fresh-database bootstrap admin falls back to the hardcoded password `admin`.**
`backend/seed.py:2489-2516` — when `SAIL_ADMIN_BOOTSTRAP_PASSWORD` is unset, the bootstrap admin is created with the literal `"admin"`, deliberately skipping `validate_password_strength`, printing only a stdout WARNING. Any deployment whose env lacks the variable gets an admin account with a publicly known password.
Fix options (owner ruling needed — pick one):
- (a) refuse to bootstrap a fresh DB without the env var (fail closed — recommended); or
- (b) auto-generate a random password, print it once to stdout at bootstrap, and require env var before any deployment is considered done.

**H-2. Auth token + admin/role flags stored in localStorage.**
`frontend/src/lib/auth.ts:22-31,46-52,85,133` — `auth_token`, `username`, `user_is_admin`, `user_role`, `user_sales_role` persist in localStorage and are read back at import time. Any XSS (one dangerouslySetInnerHTML sink exists in `CustomerKnowledgeBrowser.tsx:742`, DOMPurify-sanitized today) can read and replay the long-lived token. Also: admin/role flags are client-side hints — UI-level admin controls are advisory and must never be the only gate (server remains authoritative; that part is already correct, keep it enforced).
Fix: httpOnly + SameSite cookie session is the strong option but is a cross-layer rework (auth routes, frontend client, CSRF posture) — plan as a separate phase with owner signoff, not a quick add. Cheap interim: shorten token lifetime, document that UI admin flags are advisory-only.

### Medium

**M-1. CORS wildcard with credentials.**
`backend/main.py:110-115` — when `cors_origins` is empty (the default), the middleware installs `allow_origins=["*"]` with `allow_credentials=True` (and `allow_methods=["*"]`). Also reachable via `SAIL_CORS_ORIGINS=*` in `.env.example`. Credentialed wildcard CORS is a known misconfiguration; browsers reject it, but the middleware signals intent.
Fix: never install the wildcard+credentials combination; default to same-origin (no CORS middleware) when the list is empty; reject `*` in the explicit list with the same rule.

**M-2. Unsanitized upload filename in `Content-Disposition`.**
`backend/routes/customer_knowledge.py:449-451` — `download_knowledge_original` sets `filename="{record.file_name}"` from the client-supplied `file.filename` (persisted unbounded; validated only for presence/extension). A name containing CR/LF or `"` either 500s at render time or produces ambiguous headers. The export paths (briefs, reports) already sanitize via `sanitize_brief_filename`/`report_filename` — this route does not.
Fix: reuse the same filename sanitizer for the knowledge download; reject/escape CR/LF, quotes, and path separators.

**M-3. No CSP / security headers.**
`frontend/index.html` and `vite.config.ts` carry no Content-Security-Policy and no X-Content-Type-Options / Referrer-Policy / frame-ancestors. The single `dangerouslySetInnerHTML` sink is only protected by DOMPurify.
Fix (easy): add a FastAPI response-headers middleware (and/or SPA meta tag) with: `Content-Security-Policy` (default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' for the Vite-inlined styles; img-src 'self' data:), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` or `strict-origin-when-cross-origin`, `X-Frame-Options: DENY` or a CSP `frame-ancestors 'none'`. Verify with a live SPA fetch.

### Low

**L-1. CSV/Excel export formula injection.**
`backend/services/stats_service.py:286-301` (and the openpyxl path just below) writes user-controlled free-text cells (title, description, goals, impact description, timeline, notes) verbatim; a cell beginning with `=`, `+`, `-`, or `@` is interpreted as a formula by Excel/LibreOffice/Sheets. Cell values must be neutralized (prefix with `'` or skip cells matching that pattern).

**L-2. Client-side password min-length only.**
`frontend/src/components/AdminConsole.tsx:123` — form validates >=8 chars client-side only; server policy is enforced separately (`validate_password_strength`, 12 chars default). Align the client form with the server default and confirm there is a server-side rejection test. No functional security gap, but an inconsistent UX hint.

**L-3. Admin/role flags in localStorage (client-side gating).**
`frontend/src/lib/auth.ts:26,47-52,140-141` — see H-2; no server changes needed beyond keeping server-side gating authoritative; make the advisory-only contract documented and test-covered.

### Not flagged (checked, clean)
Hardcoded secrets (static scan clean), SQL injection in queries (ORM/parameterized; LDAP filter parameterization present), unsafe deserialization (no pickle/yaml.load/eval), path traversal in uploads/downloads (storage paths verified safe via `is_relative_to` checks), secrets persisted or returned by API (SMTP/API keys env-only), export-scope access checks, JWT secret validation (SEC-01), login brute-force lockout, bounded uploads, admin-gated monitoring/config routes, open redirects.

## Plan (phased; owner confirms scope per phase)

- Phase 1 — quick, low-risk (recommended first): M-1 (CORS default), M-2 (filename sanitize), M-3 (CSP + headers middleware), L-1 (CSV formula escape). Plus L-2 client-form alignment (one-line change).
- Phase 2 — owner decision needed: H-1 (fail-closed admin bootstrap) — needs an option (a) vs (b) ruling; do not change bootstrap behavior silently.
- Phase 3 — owner ruling + design session: H-2 (localStorage → cookie session) — cross-layer auth rework; not "easy"; each migration step needs its own verification (login/register/password-change still work, no session loss for existing users).
- P2/cosmetic: L-3 documentation.

No phase starts until the owner confirms; this document is binding once confirmed.

## Validation

- Phase 1: `SAIL_SKIP_REAL_INFERENCE=1 pytest -q` (baseline 2724 passed / 2 skipped), frontend `npm test` (baseline 993), ruff, both design gates; live check on 127.0.0.1:8097 of each fix (CORS headers on API 404/403 responses, headers on the SPA document, download filename with CR/LF → sanitized, SPA behavior unchanged).
- Phase 2: bootstrap tests (no env var → abort; with env var → enforced; weak env var → startup error).
- Phase 3: live login/register/logout + cookie flow; re-run full suites.
