# Migration status — restart point

## Resume here (2026-12-06, later) — P2-a + P2-b FIXED; P3 live E2E DONE; tree committed + pushed

- **State:** all three open items from the previous restart point are
  resolved, and the pre-existing `build_test_db.py` URL bug found along
  the way is fixed too (owner authorization 2026-12-06). Committed as
  three slices on `fe-deep-customer-ingest` and pushed on owner
  authorization: `7b23874` (P2-a), `1d42c82` (P2-b + URL fix), and the
  status-doc commit below.
- **Owner rulings applied (2026-12-06):**
  1. P2-a — "flag dirty only on real edits": `needsAccountAppearanceSave()`
     removed from `frontend/src/lib/accountAppearance.ts`; the Settings
     dirty chip and Save enablement now derive solely from real form edits
     (`Settings.tsx` `appearanceDirty`). A never-saved account no longer
     sees "Unsaved changes" with zero edits. New regression test
     `frontend/tests/SettingsAppearanceDirty.test.tsx` (written RED
     first, GREEN after the fix); the last `AccountAppearance.test.ts`
     case rewritten to the new contract; stale mocks in
     `SettingsPending.test.tsx` / `W3GlobalSurfaces.test.tsx` updated.
     Live-browser verified on the scratch server: no chip + Save disabled
     before edits; chip + Save enabled after a dark-theme edit; chip
     cleared after reverting the edit.
  2. P2-b — "fix now": all 13 ruff errors in `scripts/build_test_db.py` +
     `scripts/sync_departments.py` resolved (duplicate/unused imports
     removed; backend imports kept after the path/env setup with a stated
     `# noqa: E402`). `ruff check scripts/` clean; `build_test_db.py`
     behavior unchanged (verified: fails identically to HEAD — see the
     pre-existing bug note below).
  3. P3 — deep-ingest live-model E2E: the owner relocated the local Qwen
     to 192.168.11.135:8004 (model `qwen4-35B-a3b`, same API key;
     settings live in the `sail8086` container's system_config). The
     read-only model check PASSED: verbatim quotes verified against the
     evidence, and the vendor-cue rule verified live — "provided by
     SAP SE" kept vendor `SAP SE`, bare "Power BI" got vendor null (no
     "Microsoft" invention). The full-pipeline E2E PASSED against a COPY
     of the scratch DB (`sail-e2e-p3.db`; the original `sail-e2e.db`
     verified untouched): POST `/api/customers/1/deep-ingest` → 200,
     counts 8/8 applied / 0 skipped, document stored
     (`enrichment_model=qwen4-35B-a3b`, READY), facts + provenance JSON
     applied to the customer row, contacts created with the corroborated
     buying role (`technical_buyer`/verified), technology vendor rules
     enforced.
- **Validation (all against the final tree):** backend FULL suite
  (SAIL_SKIP_REAL_INFERENCE=1) 2802 passed / 2 skipped (matches the
  restart baseline); frontend vitest 1016/1016 (125 files; +1 file/+1
  test = the new regression test); eslint + tsc --noEmit + build clean;
  ruff clean on `scripts/` and on the CI gate scope (`backend tests`);
  design-token gate PASS — the only baseline change is the legitimate
  line-shift re-key of `accountAppearance.ts` (933→933 entries / 72
  files; description multiset and per-file counts verified identical);
  repo hygiene PASS (726 files); duplication scan clean for the touched
  files.
- **Pre-existing bug — FIXED under owner authorization (2026-12-06):**
  `scripts/build_test_db.py` assigned a bare filesystem path to
  SAIL_DATABASE_URL, so `create_engine` failed with "Could not parse
  SQLAlchemy URL" — broken since the original import (verified
  identical at HEAD before the fix). Both assignment sites now use the
  `sqlite:///` + absolute-path form; verified by running the script:
  tables created, admin seeded, 176 KB test.db built, ruff still clean.
- **Scratch env state:** the :8098 server is STOPPED (port free). The
  relocated endpoint config (endpoint/model/key, 0600) is in
  `.hermes/scratch/e2e-eval-2026-12-06/live/ai-env.sh`; the probe scripts
  `readonly_model_check.py` + `p3_e2e_probe.py` live alongside; the E2E
  ran against the copy `sail-e2e-p3.db` (kept as evidence). To re-run:
  rebuild `frontend/dist` from the tree, then start uvicorn from the repo
  root with `env.sh` + `ai-env.sh` sourced, SAIL_DATABASE_URL pointed at
  the copy, SERVE_FRONTEND=1, on a free port.
- **Note:** the `sail8086` container image (built 2026-11-30) predates
  deep-ingest. On owner authorization (2026-12-06) it is being rebuilt
  from this branch: image `sail:latest` rebuilt (previous image kept as
  `sail:backup-20261130-pre-deep-ingest`), container recreated with the
  same name/port (127.0.0.1:8086)/volume (`sail8086_app-data`)/env;
  its DB (alembic 0030, 844 KB, backed up to the scratch live/ dir at
  0600 before the swap) migrates additively to the branch head on
  startup. The qwen4 inference settings live in that DB's
  system_config and survive the rebuild.
- **Open items:** none. The branch is pushed; remaining owner-gated
  follow-ups are merge-to-main decisions (not Hermes' to make).

## Resume here (2026-12-06) — P1 fixes DONE; branch PUSHED [SUPERSEDED]

- **State:** the two P1 defects from the end-to-end evaluation are fixed,
  validated, and committed; the four uncommitted files from the previous
  restart point are committed as two slices; the branch is pushed to
  origin (owner authorization 2026-12-06). At session end the owner was
  adjusting the local model configuration.
- **Branch:** fe-deep-customer-ingest, pushed. New commits since the
  previous restart point (22f3129):
  1. 6784ab9 — deep-ingest vendor-evidence hardening (carried WIP:
     evidence cue check + anti-invention prompt paragraph + 4 tests).
  2. c0758b5 — design-token gate fix (DeepIngestPanel retokenized onto
     the type scale + baseline re-key; the previous restart point's known
     gate failure, now PASS).
  3. 8e7b863 — P1-a: the login rate limiter's failures-only exemption
     compared the raw path to '/api/auth/login' while the real route is
     '/api/auth/login/' — in production every login was charged up front
     (~10 logins locked the IP out for the window; failures were never
     recorded). Now compares the canonical bucket. Regression test stubs
     the production-shaped slashed path; live-probed 12/12
     correct-password logins return 200.
  4. e8f8dad — P1-b: "New Customer" was a dead end from inside a
     workspace (doNav teardown ran only for view === 'customers'; the
     stale ?customer_id survived and the create form never showed). The
     teardown now runs for customer-create too and writes the target view
     into the same write, registered as an internal write (same
     convention as the URL-sync effect) so the safety net does not snap
     the navigation back. The post-create reload path does not go through
     doNav — the L-4 test is kept green. Regression test + live browser
     verification (workspace -> create form appears, old workspace gone,
     URL clean).
  5. cd6a065 — design-token baseline re-key for the Home.tsx line shift
     (multiset verified identical, 933 -> 933, zero added debt).
  Plus the restart-point commit below.
- **Validation (all re-run against the final tree):** backend FULL suite
  (SAIL_SKIP_REAL_INFERENCE=1) 2802 passed / 2 skipped; frontend vitest
  1015/1015 (124 files) + eslint + tsc --noEmit + build clean; ruff clean
  on the CI gate scope (backend tests); design-token gate PASS (933
  entries / 72 files); repo hygiene PASS; duplication scan clean; P1-a
  live probe and P1-b live browser check as recorded above.
- **Open items (owner rulings pending / infra-blocked):**
  1. P2-a (LOW-MED) — Settings shows "Unsaved changes" with zero edits
     for accounts that never saved appearance
     (frontend/src/lib/accountAppearance.ts null-appearance path). The
     owner skipped the optional-cleanup question — awaiting ruling.
  2. P2-b (LOW) — 13 pre-existing ruff errors in scripts/ (E402/I001/
     F811/F401; not gate scope). Same — awaiting ruling.
  3. P3 (BLOCKED) — deep-ingest live-model E2E: local Qwen host
     192.168.11.126:8004 still down (re-checked 2026-12-06: 100% packet
     loss). The owner was adjusting the local model configuration — retry
     the live E2E when the host returns.
- **Live scratch env:** .hermes/scratch/e2e-eval-2026-12-06/live/ — the
  server was STOPPED at this point. To restart: `set -a; .
  .hermes/scratch/e2e-eval-2026-12-06/live/env.sh; set +a;
  .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port
  8098` (SERVE_FRONTEND=1 is in the env file; rebuild frontend/dist from
  the tree first). The live/ dir also holds p1a_probe.py (the 12-login
  probe) and server-verify.log from the P1 verification run. Demo users
  use `seededpass123`; the bootstrap admin password is in the env file
  only (never print it).
- **Browser-check gotcha found this session:** viewports <=900px render
  the customer list + create form inside the drawer — checks of the
  create form need a wide viewport (1280 verified) or the drawer opened.
- **Working conventions:** unchanged — low-effort delegation, orchestrator
  reviews diffs + primary validation, humanized commits, no co-author
  trailers, no commit/push without owner authorization, baseline regen is
  orchestrator-only.

## Resume here (2026-12-06, later) — end-to-end evaluation COMPLETE; restart point set [SUPERSEDED]

- **State:** the full end-to-end evaluation the owner directed is DONE:
  validation re-run, design-token gate fixed, live API probes, and a complete
  browser walkthrough (zero console errors). Full report:
  `.hermes/scratch/e2e-eval-2026-12-06/findings.md` (gitignored; committed
  summary below is the durable record).
- **Branch:** fe-deep-customer-ingest @ 8d23406 (6 commits ahead of main
  @ 8c10fb5; the restart-point commit below makes it 7). NOT pushed — push
  only on owner authorization.
- **Open items found by the evaluation (all pre-exist on main unless noted;
  fix sketches in findings.md §2/§7):**
  1. P1-a (MED) — login rate limiter counts SUCCESSFUL logins against the
     10/hour IP budget: `backend/rate_limit.py:163` compares the path to
     `/api/auth/login` but the real route is `/api/auth/login/` (trailing
     slash; `redirect_slashes=False`), so the M-3 failures-only fix (19f52c1)
     is dead code. Live-proven: ~10 logins from one IP lock out login for an
     hour even with the correct password. CI missed it because
     `tests/backend/test_security_sec0234.py` stubs the unslashed path.
     Fix: normalize the path before the `failures_only` compare; regression
     test must hit the slashed path.
  2. P1-b (MED) — "New Customer" is a dead end when clicked from inside a
     customer workspace: `frontend/src/pages/Home.tsx` `doNav()` (~499)
     clears stale `?customer_id`/`?area` only for `view === 'customers'`;
     on `customer-create` the L-4 resolver re-selects the old customer and
     the create form (inside the hidden list panel,
     `CustomerDashboard.tsx:839`) never shows. Fix: extend the teardown to
     `customer-create`; keep the post-create reload path working.
  3. P2-a (LOW-MED) — Settings shows "Unsaved changes" with zero edits for
     accounts that never saved appearance: `frontend/src/lib/accountAppearance.ts`
     `needsAccountAppearanceSave()` stays true until the server returns a
     NON-NULL appearance (`{"appearance":null}` verified live for a
     never-saved account); line-29 early return never sets
     `persistedAccountKey`. Suggest neutral wording or dirty-only-on-edits.
  4. P2-b (LOW) — 13 pre-existing ruff errors in
     `scripts/build_test_db.py` + `scripts/sync_departments.py`
     (E402/I001/F811/F401), outside the CI gate scope (`ruff check backend
     tests`). Cleanup candidate.
  5. P3 (BLOCKED) — deep-ingest live-model E2E: local Qwen host
     192.168.11.126:8004 is DOWN (100% packet loss, 2026-12-06). Everything
     verifiable without the model passed (503 refusal when unconfigured; 403
     for non-privileged writers; mock-client suite green). Retry when the
     host returns — operator-side, outside the code box.
  6. Non-defects verified (do not re-flag): "Admin Console" h1 inside the
     closed dashboard `<details>` is excluded from the AX tree (CDP-verified)
     and hit-test null; the 🐴 tab-title artifact is browser-environment only
     (served `<title>` clean); Intelligence Import "Refreshing…" is a
     staleness WARNING text, not a spinner; customers detail route is
     name-keyed (id-based GET 404s by design); `gh run list` empty for this
     branch is EXPECTED — ci.yml triggers on main pushes / PRs / dispatch
     only (open a PR if branch CI signal is wanted).
- **Design-token gate FIXED this session** (was the previous restart point's
  known failure): retokenized the 8 off-scale fontSize literals in
  `frontend/src/components/DeepIngestPanel.tsx` (0.8rem×4 → `--text-12`,
  0.85rem×3 → `--text-14`, 1.15rem×1 → `--text-16`) and re-keyed the
  line-shift baseline entries (orchestrator-only regen; multiset verified
  933→933, zero added debt). Gate now PASSes. Live check: h2 renders 16px.
- **Uncommitted working tree (4 files — owner decision pending: own slices
  or fold):**
  1. WIP vendor-evidence hardening (carried from the previous restart point):
     `backend/services/deep_ingest_service.py` (`_vendor_named_in_evidence`
     cue check + anti-invention prompt paragraph) and 4 new tests in
     `tests/test_deep_ingest.py` — green inside the full suite.
  2. Gate fix: `frontend/src/components/DeepIngestPanel.tsx` +
     `scripts/ci/design_token_baseline.json` re-key.
- **Validation baseline (all re-run 2026-12-06 against the working tree):**
  backend FULL suite (SAIL_SKIP_REAL_INFERENCE=1) 2801 passed / 2 skipped
  (9m35s, includes the WIP vendor tests; tests/test_deep_ingest.py 65/65);
  frontend vitest 1014/1014 (124 files) + eslint + tsc --noEmit + build all
  clean; ruff clean on the CI gate scope; alembic single head
  0031_customer_profile_facts; repo hygiene PASS (726 files); design-token
  gate PASS (933 entries / 72 files); live API probes 15/15 core plus
  rate-limit / registration / write-gate probes (see findings.md §4);
  browser walkthrough complete with zero console errors (findings.md §5).
- **Next action on resume:** owner decisions first — (a) commit strategy for
  the 4 uncommitted files, (b) whether to fix P1-a and P1-b now (both small;
  fix sketches pinned in findings.md). Then optional P2 cleanup. Re-run the
  deep-ingest live E2E when 192.168.11.126 returns.
- **Reproducing the live pass:** scratch dir
  `.hermes/scratch/e2e-eval-2026-12-06/live/` holds the disposable env file
  (0600; bootstrap admin password + SAIL_JWT_SECRET + SAIL_DATABASE_URL to a
  fresh sqlite), seeded DB, and server logs; scratch server on :8098 was
  STOPPED at this point (kill the uvicorn pid; the in-memory rate limiter
  resets on restart). To restart: `set -a; . .hermes/scratch/e2e-eval-2026-12-06/live/env.sh;
  set +a; .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8098`
  (SERVE_FRONTEND=1 is in the env file; dist is built from the working tree).
  Full seed/probe/browser commands: findings.md §4-§5. Demo users use
  `seededpass123`; the bootstrap admin password is in the env file only.
- **Working conventions:** low-effort delegation, orchestrator reviews actual
  diffs + primary validation, humanized commit messages, no co-author
  trailers, no commit/push without owner authorization, baseline regen is
  orchestrator-only.

## Resume here (2026-12-06, earlier) — end-to-end evaluation PAUSED mid-pass [SUPERSEDED]

- **State:** owner directed a full end-to-end evaluation (gaps, bugs, UI/UX
  enhancements → prioritized plan). Evaluation WAS in progress at this pause;
  it is now COMPLETE — the block above is the authoritative restart point.
  Working findings:
  `.hermes/scratch/e2e-eval-2026-12-06/findings.md` (gitignored).
- **Branch:** fe-deep-customer-ingest @ f9d4197 (5 commits ahead of main
  @ 8c10fb5). Uncommitted WIP in the tree (do not lose): deep-ingest
  vendor-evidence hardening — `backend/services/deep_ingest_service.py`
  (+`_vendor_named_in_evidence` cue check, anti-invention prompt paragraph)
  and 4 new tests in `tests/test_deep_ingest.py`; the file's 65 tests pass.
  Owner decision pending: commit as its own slice or fold into the next one.
- **Validation captured:** frontend 1014/1014 + lint/typecheck/build clean;
  ruff clean on the CI gate scope (backend tests); alembic single head
  0031 (no drift); repo hygiene PASS; tests/test_deep_ingest.py 65/65.
  FULL backend suite (SAIL_SKIP_REAL_INFERENCE=1) was still running at the
  pause — re-run it before relying on this point.
- **Known gate failure on this branch:** design-token gate FAILS — 8 real
  new off-scale fontSize debt entries in the new `DeepIngestPanel.tsx`
  (0.8rem ×4, 0.85rem ×3, 1.15rem ×1) plus 49 line-shift-stale baseline
  entries (CustomerDashboard.tsx/Home.tsx). Main PASSES (933 entries).
  Fix: retokenize the 8 literals first, then orchestrator re-keys the
  baseline and verifies the multiset. Also: `gh run list` shows NO CI runs
  for this pushed branch — check the workflow trigger when resuming.
- **Pre-existing debt (not gate-covered):** ruff reports 13 errors in
  `scripts/build_test_db.py` + `scripts/sync_departments.py` (E402/I001/
  F811/F401) since the original import; LOW cleanup candidate.
- **Next action on resume:** finish the live end-to-end pass — fresh scratch
  DB + seed (bootstrap admin needs a 12+ char SAIL_ADMIN_BOOTSTRAP_PASSWORD;
  demo users seededpass123), uvicorn with SERVE_FRONTEND=1 on a free port
  (avoid 8000/8080/8123/8097; dist is already rebuilt from branch HEAD),
  browser walkthrough of every view incl. the new Deep ingest panel with
  console-error capture, API probes (auth/cookie session, rate limits,
  headers, CORS, error shapes), deep-ingest E2E against the local Qwen
  inference path, then the prioritized findings report.
- **Working conventions:** low-effort delegation, orchestrator reviews actual
  diffs + primary validation, humanized commit messages, no co-author
  trailers, no commit/push without owner authorization, baseline regen is
  orchestrator-only.

## Resume here (2026-11-30) — UX review fixes applied; committed
- **State:** UX phase (W0-W4), 2026-11-28 bug hunt, 2026-11-29 security plan,
  and the 2026-11-30 end-to-end UX review done 2026-11-30 (report:
  `.hermes/scratch/ux-review-2026-11-30/report.md`). The three review fixes
  were APPLIED, validated, and COMMITTED in 5d400f1 (owner authorized):
  1. Export PDF dead end fixed: `Home.tsx` mounts `<ExportPage initialFormat="pdf" />`
     (full Export flow: customer → round → format); the empty-state
     `components/PDFReport.tsx` was deleted (no references).
  2. Per-page titles added via a new `usePageTitle` hook in `kit.tsx`
     (PageHeader-consistent effect + restore) and applied to AdminPage
     (per-tab: Pending Approvals / All Users), GlobalAdminDashboard,
     CustomerOwnership, IntegrationSettings, CommentThread.
  3. `analytics-trends` now mounts `section="trends"`, `analytics-correlation`
     mounts `section="correlation"`; AnalyticsDashboard's PageHeader title
     derives from the section (Trends / Predictions / Readiness Insights).
- **Validation:** frontend 997/997 + tsc clean + build clean; design-token
  gate PASS (933 entries, 72 files — baseline re-keyed for the Home.tsx line
  shifts + deleted PDFReport.tsx, multiset-verified); live re-check on a
  scratch :8099 server: export-pdf loads the full Export flow, all admin
  routes + comments carry `<Label> · S-A-I-L` titles, Trends shows Trends
  content + title.
- **Restart point:** ALL CODE FIXES COMMITTED (5d400f1 + c96d4a3). Frontend 997/997 + lint/typecheck/build green, design gate PASS (933 entries, 72 files). Backend untouched. No uncommitted work. All recommendations from the 2026-11-30 end-to-end review have been addressed and are committed and pushed.
- **Non-defects recorded (do not re-flag):** "OpenSource Sales and Intelligence
  Launchpad" tagline is INTENTIONAL (brand = mission name, UX_PLAN §8 item 1);
  leftover `w0_acceptance_user` in the demo DB Pending Approvals is a seed
  artifact; `admin-global` renders "Global Totals" first with no h1 (out of
  scope, flag for a future pass).
- **Working conventions:** low-effort delegation, orchestrator reviews actual
  diffs + primary validation, humanized commit messages, no commit/push
  without owner authorization.

## Resume here (2026-11-29) — SECURITY REVIEW PLAN — phase 1 complete

- **State:** UX phase done (W0–W4, W4 tag `w4-complete-2026-11-27`); the
  2026-11-28 bug hunt resolved and pushed (`e8491be..68da316`, CI green,
  origin/main in sync). The 2026-11-29 security review (two independent
  read-only reviewers + orchestrator verification; findings + plan in
  `docs/SECURITY_PLAN.md`) is COMPLETE for Phase 1: H-1 (fail-closed
  bootstrap), H-2 (localStorage advisory-only contract documented; token
  lifetime 1440 → 480 min), M-1 (CORS default removed; wildcard refused),
  M-2 (upload filename sanitized at response time), M-3 (CSP/security
  headers on every response), L-1 (CSV/Excel formula injection
  neutralized), L-2 (client password floor aligned to server's 12).
- **Done/validated 2026-11-29:** backend 2730 passed / 2 skipped
  (SAIL_SKIP_REAL_INFERENCE=1, full suite), frontend 993/993 + lint/
  typecheck/build, ruff clean; headers live-verified on a scratch server
  (SPA, API, 404s, rate-limited); CORS refusal verified by subprocess
  import; bootstrap fail-closed verified on a scratch DB.
- **Done this session (cookie-session rework — "move to next phase"):**
  H-2 successor shipped — httpOnly + SameSite=Strict session cookie on
  login, server-cleared on POST /api/auth/logout/; SPA token memory-only
  (never localStorage); boot gate from /me/ (cookie-authenticated); WS
  accepts the upgrade cookie; advisory UI hints retained in localStorage;
  `SAIL_COOKIE_SECURE` for TLS deployments. Backend 2735 passed / 2 skipped,
  frontend 997/997 + lint/typecheck/build; live smoke-verified (login sets
  cookie, cookie-only /me/, logout clears); docs updated.
- **Next action:** none pending in the security plan. Open work: final
  human review pass; the running :8000 service untouched.
- **Live dev environment:** the old :8097 uvicorn is dead; nothing is
  serving the SPA right now. Restart a scratch server for the frontend if
  needed (SERVE_FRONTEND=1, .venv, free port); do not touch the running
  :8000 service (workspace's other project).
- **Validation baseline at this restart point:** backend 2730 / 2 skipped,
  frontend 993/993 + lint/typecheck/build, ruff clean.
- **Working conventions:** low-effort delegation (Claude/Codex),
  orchestrator reviews actual diffs + runs primary validation, humanized
  commit messages, no co-author trailers, no commit/push without owner
  authorization (the owner has authorized this commit+push), browser work
  is text-first, Context7 for docs lookups.

Full history below; see the previous restart point (W4) for the full
validation log.

---

## Previous restart point — UX phase complete (2026-11-29)

## Resume here (next session, 2026-11-29)

- **State:** W0 (all 10 P0) + W1 (design-system foundation) + W2 (shell,
  navigation, IA) + W3 (states & a11y) + W4 (architecture parity +
  polish) complete — the UX phase is done. The 2026-11-28 bug hunt
  (dogfood pass) found 11 findings — 3 medium (whitespace-only customer
  names accepted, unbounded scoring dimension weights, the login rate
  limit counting successful logins) + 8 low (post-create deep link lost
  the selection, unknown view ids echoed into the heading, no workspace
  title/h1, FAILED knowledge counted as awaiting processing, weighted
  vs holistic score unexplained, no doc cache header, 429 messages
  without retry timing, lowercase knowledge type labels). All 11 were
  fixed in priority order (13 commits `e8491be..68da316`, regression
  test per fix, live-verified), pushed on owner authorization, and CI
  is green (run 46272584067, 6/6 jobs). Working tree clean; synced with
  origin/main. Plan of record: `docs/UX_PLAN.md` — read its §5 waves,
  §6 validation log, §8 owner decisions. Bug-hunt report + resolution
  table: `.hermes/scratch/sail-bughunt-2026-11-28/report.md`.
- **Archive cleanup (2026-11-27):** the predecessor source archive and the
  repo-local private migration workspace are gone from this workspace —
  the workspace (handoff notes, name lists, scan outputs) is archived
  outside the repository on the owner's machine. Local history was
  rewritten to reword one commit message that named the predecessor's
  internal codename. The required one-time force-push was performed
  2026-11-28 (origin/main = `4556efc`, rewritten lineage verified on the
  remote) and the w2/w3/w4-complete tags were pushed the same day; the
  restart/hermes-* tags intentionally stay local.
- **Next action:** none in the UX phase (W4 landed 2026-11-27/28). The
  force-push and wave-tag items above are done; the only remaining item
  is the owner's own final human review pass (private name lists + scan
  outputs are archived outside the repository on the owner's machine).
  Any further work starts from a fresh owner ruling against the plan of
  record.
- **Owner decisions:** all §8 items RESOLVED 2026-11-27. Items 4–5
  (orphaned views, API-only features) were ruled after W2 shipped:
  UX-20 = surface the four portfolio-grade views as a "Portfolio
  Analytics" nav group + remove the four in-customer duplicates
  (W2 follow-up slice); UX-47…49 = surface score governance only,
  hide/deprecate Jira / team-ops / admin project config / tech
  dependency CRUD in W4.
- **Live dev environment (if still running after the Hermes update):**
  uvicorn on 127.0.0.1:8097 (`SERVE_FRONTEND=1`, SQLite `./sail.db` with
  the full multi-user demo seed — 33 users, 32 ownership junctions; admin
  password is the bootstrap value). Restart if dead:
  `cd /home/zcthompson/s-a-i-l && set -a && . ./.env && set +a &&
  .venv/bin/uvicorn backend.main:app --port 8097` (rebuild dist first if
  the frontend changed: `cd frontend && npm run build`). Stop with
  `pkill -f 'uvicorn backend.main'`. The `:8097` SPA serves the built
  `frontend/dist` — rebuild after frontend edits or you are looking at a
  stale app.
- **Validation baseline at this restart point:** ruff clean (W2 touched
  no backend files — the W0/W1 backend result stands); frontend 923
  passed, lint/typecheck/build isolated and clean with zero unhandled
  test errors; both design gates pass (token baseline re-keyed after W2:
  1041 entries, 0 new debt, 17 removed by PageHeader adoption).
  Evidence: `.hermes/ux-review-2026-11-26/` (gitignored) + W2 worker
  reports in `~/.hermes/cache/scratch/sail-ux/*-w2-*.out`, acceptance
  checklist `~/.hermes/cache/scratch/sail-ux/w2-acceptance-checklist.md`.
- **Working conventions that carried this phase:** orchestrator (Hermes)
  keeps architecture decisions, reviews the actual worker diffs, and runs
  primary validation (full suites + live-browser acceptance); workers get
  bounded briefs with explicit file ownership (no overlap), acceptance
  criteria, and privacy limits (never open the private migration
  material, `.env`, `.denylist`, `data/`, or `sail.db`); commits are
  human-voiced, no co-author trailers; browser work is text-first (the
  local model has no vision — use DOM/computed styles, screenshots are
  user evidence only); real `mousedown` dispatch is required to test
  click-outside handlers (synthetic `.click()` misses them). W2 added:
  four concurrent workers are safe with disjoint file ownership (the
  design-token baseline is orchestrator-only — workers may not regenerate
  it; a CDP device-metrics override does not fire `matchMedia` change
  events, so breakpoint browser checks need resize + reload; vitest
  `findBy*` defaults to 1s — the first test of a file pays jsdom
  cold-start and needs an explicit timeout on slow hosts). W3 added:
  worker "typecheck clean" self-reports are NOT trusted for final state —
  W3 workers' last edits left duplicated content appended to 8 files
  (entire components repeated up to 11×; undetected by the workers' own
  test runs because the corruption landed after their validation). The
  orchestrator re-ran tsc + a duplication scan (repeated `export
  default`/long-block scan) before committing and repaired the first
  complete copy of each file. Keep that check in every wave.

Restart point tag: `w3-complete-2026-11-27` (local). Read
`AGENTS.md` first. Private working notes from the migration are
archived outside the repository on the owner's machine.

**UX phase (2026-11-26):** end-to-end analysis + professional-interface
redesign planning complete — see `docs/UX_PLAN.md` (three independent
review passes: Claude medium cross-layer, Codex medium design audit,
orchestrator live browser walkthrough; 10 P0, 50 P1, P2 batch; five
implementation waves; owner decisions listed at the end). **W0 (all 10 P0
fixes), W1 (design-system foundation) and W2 (shell, navigation, IA)
COMPLETE (2026-11-26/27)** — W1 adds the semantic token layer, the navy
sidebar, the `:where()` workspace cascade fix, the ratchet design-token CI
gate, and the component kit (Field/Card/Dialog/ConfirmDialog/Banner/Toast/
Skeleton/PageHeader, 12 new tests). W2 adopts PageHeader + `document.title`
across the page roots, makes the sidebar rows real buttons with persisted
expansion, regroups the customer workspace into six job-based groups with
a published glossary (`docs/GLOSSARY.md`), deep-links customers by id
(legacy-name fallback), fixes the settings-section/Back history, removes
the shell's duplicate heading, and adds the ≤900px master-list drawer.
Owner rulings so far: brand name = mission name (commit `d3ad736`),
navy sidebar (W1), emoji icons kept for now (deferred to W4). Remaining
owner decisions: `docs/UX_PLAN.md` §8 items 4–5 (orphaned views UX-20 —
deliberately NOT started in W2; API-only features UX-47…49 — W4 scope).

## Done (v0.0.1)
- Guardrails: CI (hygiene, commit-message attribution check, gitleaks,
  backend/postgres/frontend/container jobs), git hooks (`sh scripts/setup-hooks.sh`).
- Backend, migrations, scripts, tests migrated and renamed (S-A-I-L, `SAIL_*` env).
- Frontend migrated with new logo/favicon and navy/ocean/teal palette.
- Real-data seed importers and organization/customer/branch/personal data removed;
  demo seed is fictional; customers are created in-app or via user-supplied CSV.
- Placeholder-only `.env.example`; README rewritten.
- Name review of all tracked files completed (evidence below): one real
  customer name found in a test docstring and replaced with generic wording.
- Residual historical comments referencing the predecessor's internal process
  (audit labels, operator notes, design-doc citations, ticket/decision codes,
  work-package and spec-item references, internal version markers) cleaned from
  comments/docstrings/test titles across the tree, in three reviewed passes.

## Validation at restart point
- `ruff check backend tests` — pass
- `pytest -q` — 2699 passed, 2 skipped
- frontend `lint`, `typecheck`, `test` (840 passed), `build` — pass
- `scripts/ci/check_frontend_classes.py`, repo hygiene, commit-message check — pass
- gitleaks over full history — no leaks

## Validation at UX-plan restart point (2026-11-26)
- `pytest -q` — 2699 passed, 1 skipped, 1 failed
  (`test_scoring_reaches_live_model_endpoint` needs a live endpoint or
  `SAIL_SKIP_REAL_INFERENCE=1`; environment-gated, not a regression)
- frontend `lint`, `typecheck`, `test` — pass; `npm run build` — pass
- live browser walkthrough (127.0.0.1:8097, SQLite demo seed, production
  topology): all surfaces exercised; evidence in
  `.hermes/ux-review-2026-11-26/` (gitignored)

## Validation at W0 restart point (2026-11-26, post-W0)
- `ruff check backend tests` — clean
- `pytest -q` with `SAIL_SKIP_REAL_INFERENCE=1` — 2707 passed, 2 skipped
- frontend `test` — 856 passed; `lint`, `typecheck`, `build` — pass
  (one ImpactMatrixLegend failure under concurrent CPU load reproduced
  green in isolation — load flake, component untouched by W0)
- live-browser acceptance of all ten P0 fixes on 127.0.0.1:8097 with a
  re-seeded demo DB (33 users, 32 ownership junctions); screenshots
  `.hermes/ux-review-2026-11-26/shots/30–33`

## Validation at W1 restart point (2026-11-26, post-W1)
- W1 touched no backend files; the backend suite result stands from the
  W0 point (2707 passed / 2 skipped) plus `ruff check backend tests`
  re-run clean.
- frontend `test` — 868 passed (856 + 12 kit tests); `lint`, `typecheck`,
  `build` — pass (isolated run, no concurrent load).
- `scripts/ci/check_frontend_classes.py` + `check_design_tokens.py` —
  pass; orchestrator's own ratchet demo: scratch raw-color/off-scale file
  → `NEW debt` FAIL (exit 1), removed → PASS.
- live (127.0.0.1:8097, fresh dist): navy sidebar computed
  `rgb(10,37,64)` with white nav ink and no purple residue; dark-mode
  sidebar unchanged (`rgb(25,27,38)`); injected-probe cascade check inside
  `.crm-workspace` — contracted primary button computes brand-500 fill +
  white text while a plain button keeps the neutral default (the
  `:where()` fix works in both directions). Screenshots
  `.hermes/ux-review-2026-11-26/shots/34–36`.

## Validation at W2 restart point (2026-11-27, post-W2)
- W2 touched no backend files; the backend result stands from the W0/W1
  points (2707 passed / 2 skipped, `SAIL_SKIP_REAL_INFERENCE=1`) plus
  `ruff check backend tests` unchanged-clean.
- Four concurrent LOW-effort workers (Claude ×2, Codex ×2) with disjoint
  file ownership; orchestrator reviewed every diff. Two orchestrator
  defects fixed during review/validation:
  1. UX-27 regression — the URL→state effect resolved its OWN legacy-name
     write against Home's one-shot-loaded customer rows, so a customer
     created after the rows loaded (the "land on the new customer"
     contract) had its selection cleared. Fixed with a raw-name
     own-write consumption (Home.tsx), pinned by
     `tests/CustomerCreateSelection.test.tsx` (written RED, verified
     GREEN).
  2. `ContactsPanel` crashed when the coverage block lacked `gaps`/
     `personas` (pre-existing defensive gap, surfaced by the W2 test
     flows) — guarded with `?? []`/`?? {}`; the suite's unhandled-error
     count went 1 → 0.
  Plus the glossary rename (Attention → Opportunities) applied app-wide
  in files outside the workers' ownership (panel heading, constellation
  deep-link labels, AccountOverview quick action, DealsPanel copy) and a
  cold-start timeout in the CrossViewHandoff helper.
- frontend `npm test` — 923 passed (868 W1 baseline + PageHeader 12 +
  sidebar/persistence 18 + workspaceGroups + drawer 26 + URL deep-link /
  history / shell-heading 20 + regression 1 + updated assertions), zero
  unhandled errors; `lint`, `typecheck`, `build` — pass (isolated).
- `scripts/ci/check_frontend_classes.py` — pass.
  `scripts/ci/check_design_tokens.py` — PASS after orchestrator baseline
  re-key (1041 entries; 0 new debt, 17 removed by the PageHeader
  adoption; verified content-wise before regenerating).
- Live-browser acceptance on 127.0.0.1:8097 (fresh dist, admin/admin,
  text-first): document.title per page ("Dashboard · S-A-I-L", "My
  Assessments · S-A-I-L", "Export · S-A-I-L", "Intelligence Import ·
  S-A-I-L"); shell bar has `data-view-label` and no `<h2>`; sidebar rows
  are native buttons (zero `div[role=button]`), `aria-expanded`/
  `aria-current` present, expansion persisted across reload via
  `sail.sidebar.expanded.v1`; customer deep links — selection writes
  `?customer_id=1` (name param dropped), `?customer_id=` deep link
  restores, legacy `?customer=` deep link resolves AND canonicalizes to
  the id; six workspace groups in order (Overview · Relationships ·
  Pipeline · Intelligence · Value · Team) with renamed labels
  ("Opportunities" heading; no "Attention" in the UI); settings section
  switch is a replace (history.length unchanged) and Back exits the view
  in one step; ≤900px master list collapses to the "Customers" drawer —
  dialog semantics (aria-modal, labelled "Customer list"), focus in on
  open / back to trigger on Escape, scrim click and customer pick both
  close; 1440px desktop layout unchanged. Note: a CDP device-metrics
  override does not fire `matchMedia` change events — breakpoint checks
  need resize + reload.

## Validation at UX-20 slice (2026-11-27, post-W2)
- Owner ruling 2026-11-27 applied: Portfolio Analytics nav group
  (Impact Matrix, Department Comparison, Readiness Insights, Business
  Impact) + removal of the four in-customer duplicate views (Bulk
  Scoring, Templates, Score History, Export Excel). One low-effort Codex
  worker; orchestrator reviewed the diff and ran primary validation.
- The three analytics components gained the BusinessImpact `inWorkspace`
  pattern (standalone PageHeader + `"<Label> · S-A-I-L"`; embedded
  call sites in CustomerDashboard ×4 and BusinessImpact ×2 pass
  `embedded`); legacy `?view=` aliases redirect the removed views
  (export-excel → export; assessment-bulk / assessment-templates →
  assessment-list; scoring-history → detail, `?uc=` preserved).
- frontend `npm test` — 937 passed (923 + 14 new), zero unhandled
  errors; `lint`, `typecheck`, `build` — pass (isolated). Both design
  gates pass (baseline re-keyed to 1037: 0 new debt, 1 removed).
- Live (127.0.0.1:8097, fresh dist): the group and its four children
  render in the sidebar; each view has exactly one h1 + its tab title;
  all three legacy aliases rewrite the URL and land on the target
  surface; bare `?view=scoring-history` (no `?uc=`) lands usefully on
  the assessment list; the customer workspace's Business Impact area
  still shows the matrix with the single customer h1 (no competing
  header/title).

## Validation at W3 restart point (2026-11-27, post-W3)
- Three concurrent LOW-effort workers (Claude ×2, Codex ×1) partitioned by
  component area: auth/login/global-shell (Login, index.html, theme.css,
  DepartmentManager, NotificationBell, backend seed/auth, README),
  customer workspace (CustomerDashboard, knowledge browser, assessment
  form, deals/tasks/comments/strategy/analytics panels), global surfaces
  (App boot, Home, HomeDashboard, AdminPage, Settings, the page roots,
  import panes, admin dashboard). Workers exceeded their declared file
  lists into adjacent surfaces (states/confirms are cross-cutting) — all
  reviewed, suite-verified as a whole.
- **Orchestrator repairs (W3 incident):** the workers' final edits left
  duplicated content appended in 8 files (IntegrationSettings ×11 copies,
  AdminPage ×7, AnalyticsDashboard ×3, Settings ×3, AssessmentForm/
  ScoringDashboard/ConstellationErrorBoundary/GlobalErrorBoundary ×2,
  CustomerExport +1 partial block) — landed AFTER the workers' own
  validation, so their green typecheck/test reports predate it.
  Repaired by truncating each file to its first complete copy (verified:
  worker change markers present in the kept copy, tsc clean, tests
  green). Lesson recorded in the working conventions above.
- Orchestrator fixes on top: `--on-positive`/`--on-warning` per-theme
  tokens + the verification-badge contrast (raw `#1f2937` on amber and
  white-on-solid-status → tokens, SalesNotes/TechnologyInventory/
  ThirdPartyServices/DepartmentManager); the "Create customer"
  accessible-name collision (EmptyState action → "New customer");
  AdminDestinationGates cold-start timeout; UX-45 codemod (185 redundant
  `role="button"` on real buttons/ActionButton props removed; the ~28
  remaining are legit div/span rows).
- Backend: 2707 passed / 2 skipped (`SAIL_SKIP_REAL_INFERENCE=1`), ruff
  clean; `SAIL_ADMIN_BOOTSTRAP_PASSWORD` honored (weak value → startup
  error; unset → documented default + warning; 4 new tests).
- frontend: 975 passed (937 + 38 new), zero unhandled errors;
  `lint`, `typecheck`, `build` pass (isolated, post-repair). Both design
  gates pass (baseline re-keyed to 961: 0 new debt, 32 removed).
- Live (127.0.0.1:8097, fresh dist, admin): login labels/autocomplete +
  primary/quiet actions + fluid card; register form with real email
  (required, validated, `new-password`/`email` autocomplete); reset
  ConfirmDialog (danger variant, cancel path); notification panel —
  focus in on open, Escape closes + focus back to the bell, live region
  on the panel, width clamped; dashboard money — zero per-row currency
  notes, one caption; Settings/Admin tabs are SegmentedNav
  (role=tablist); skip link reveals on focus (computed left 8px when
  focused); edit-customer kit Dialog (focus in, associated Field labels,
  Escape); Portfolio Analytics nav group intact (W2 regression spot).
  Note: Settings shows an honest "Unsaved changes" until the first
  account appearance save (server `appearance: null` for fresh
  accounts) — by design, clears on Save Appearance.

## Validation at W4 restart point (2026-11-27/28, post-W4)
- Five LOW-effort workers per the standing delegation policy: four
  concurrent (Claude score governance; Codex hide/deprecate + UX-50;
  Codex bundle split + compact; Codex P2 batch) with disjoint file
  ownership, then a sequential icon pass (Claude). Orchestrator reviewed
  every diff and ran primary validation.
- **Score governance (UX-47):** "Review scores" section in the shared
  UseCaseDetail (score history: status badge, overall + per-dimension
  scores, AI/manual, scored_by, date, collapsible reasoning; admin-only
  Approve/Reject on DRAFT entries via kit ConfirmDialog; W3 states
  contract). Admin page gained a local "Scoring" tab (Administration
  heading) with the dimensions + weights table, version picker and
  create-version form (409/403 inline). New `lib/scoringApi.ts` client
  (api.ts is shared, so the wrapper is standalone). Orchestrator fixes:
  `approve_history` 500 on never-scored use cases (`scores=None` → build
  the envelope from an empty dict), the 409 was per-version so a version
  could hold only one dimension → now per (version, name) with a
  dimension-naming detail; `onScoresChanged` wired at both UseCaseDetail
  call sites (Home + CustomerDashboard) so an approve refreshes the
  detail; All-Users rows on one visible action + RowActions overflow.
  +13 backend governance tests (2718 → 2724 passed) + 11 frontend tests.
- **Hide/deprecate (UX-48/49):** Jira section removed from Application
  Settings (Slack + Teams kept); Customer Ownership is a read-only
  queue (transfer actions gone, deep links kept); Technology Inventory
  read-only (CRUD forms/state removed, filters/details/EOL kept); README
  documents the API-only features honestly.
- **UX-50:** all five import sources generic-labeled (Pipeline report,
  Opportunity report, Infrastructure inventory, Rep intelligence, ERP
  ledger; groups "ERP exports"/"Vendor/Distributor Provided" kept as
  categories) with the vendor only as a source subtitle; data-testids
  and source ids unchanged. Plus an import draft guard: beforeunload +
  outside-control click interception + popstate cancel through a kit
  ConfirmDialog (Stay keeps the selection, Discard clears + navigates).
- **UX-29:** the 29 workspace panels in CustomerDashboard are
  React.lazy + Suspense (kit Skeleton fallbacks, area/URL contract
  intact); the three.js canvas is lazy at the constellation consumer.
  Build: CustomerDashboard chunk 987.39 → 79.81 kB; MobiusGraphCanvas
  (569.84 kB / 145.72 gzip) loads only when the Intelligence area opens
  (verified live via loaded resource entries); total output flat
  (+0.97 kB).
- **Compact mode:** the `zoom: 0.85` hack (plus the `--full-viewport`
  calc and body-strip compensation) is gone; compact now overrides the
  token layer (`--space-1..6` at 3/7/10/14/20/27 px, the type-scale
  tokens at ~0.9×) — verified live: `#root` zoom 1, `--space-4` 16→14 px,
  geometry intact. Partial coverage is by design: inline raw-px paddings
  outside the token system are unaffected until tokenized.
- **P2 batch:** ~245 dead lines removed from mobile.css (high-DPI radius
  override dropped — tokens cover it); the second font stack removed
  (body uses `--font-ui`); runtime `<style>` blocks moved to
  theme.css/app.css; ImpactMatrix empty data is a quiet kit EmptyState;
  the unreachable logged-in panel removed from Login; dashboard/knowledge
  browser polish (tokenized table typography, independent Markdown table
  scroll regions, filtered-empty EmptyState); `docs/GRAPH_PALETTE.md`
  documents the constellation palette as intentionally divergent.
- **Icons (owner ruling "revisit"):** emoji replaced with lucide-react
  (^0.577, the only new dependency) across 59 files — nav icons typed
  `LucideIcon` in lib/nav.ts, sidebar renders at 16/18 px, the old
  glyph-map component deleted, icon props converted to React nodes;
  accessible names/data-testids unchanged, one missing aria-label added
  (department-manager close). The single remaining glyph is data, not
  UI (the server-template icon fallback in lib/templates.ts). Index
  chunk +18.7 kB raw (tree-shaken icons).
- **Validation:** backend `SAIL_SKIP_REAL_INFERENCE=1 pytest -q` —
  2724 passed / 2 skipped (W3 baseline 2707/2); frontend 986/986
  (975 baseline + governance + icon test updates), `lint`/`typecheck`/
  `build` clean (isolated); design-token gate PASS after two
  orchestrator baseline re-keys (phase 1 + icons; both verified
  content-wise at 0 new debt before regenerating — 941 entries); repo
  hygiene + gitleaks green per commit. Live-browser acceptance on
  127.0.0.1:8097 (fresh dist, admin): workspace lazy chunks + the
  canvas chunk gated to the Intelligence area, Review scores history,
  Scoring tab create/second-dimension/409 (the dev server needed a
  restart for the backend fixes — it does not auto-reload), no Jira,
  read-only ownership + technology, generic import labels + draft guard
  (Stay/Discard), compact on/off token behavior, sidebar lucide icons
  with zero emoji.
- **Orchestrator repairs during verification:** B's README section
  landed in a new docs/README.md → merged into the root README and the
  stray file removed; a knowledge-browser cross-reference still read
  "VMware Footprint" → "Infrastructure footprint" (+ its test
  assertion); the AdminPage heading settled on "Administration" (+
  test); one stale test assertion followed the label change.

## Review evidence (name review, restart session)
- Name-list cross-reference: a fresh extraction from the archived data CSVs
  (customer companies, employee names, emails) was matched against every
  tracked file (full-name, two-word-tail, person-name, and email forms).
  The single real-customer match (a test docstring) was replaced; all other
  matches were generic terms, public product names (OpenShift, Ansible), or a
  public distributor name in a NetSuite header fixture.
- Synthetic-data checks: every email domain in tracked files is synthetic
  (example/.test/.local); no tracked data files (.db/.csv/.xlsx); no real
  internal domains, account IDs, or territory codes; no predecessor-company
  identity references.
- Owner flag (optional): one synthetic stakeholder persona in a mocked-LLM
  test payload (tests/backend/test_knowledge_enrichment.py) was renamed to a
  placeholder in the restart session.
- Test file names and suite titles that carried internal feature codes
  were renamed to descriptive names (restart session).

## Resolved (owner decisions, restart session)
- License: Apache-2.0 (LICENSE file + `license` field in pyproject.toml).
- GitHub repository secret `SAIL_DENYLIST` set from the local git-ignored
  `.denylist` (brand/identity regexes; the CI hygiene job reads it).
- Optional integrations: keep all (LDAP/AD directory auth, Azure Document
  Intelligence provider, NetSuite/RVTools/Red Hat import panes) — generic,
  config-gated; the import panes are core product value.

## Remaining (priority order)
1. Owner's final human review pass (agent review above states its coverage
   and limits; private name lists and scan outputs are archived outside
   the repository on the owner's machine).
2. Pushes are owner-authorized only; as of 2026-11-28 the one-time
   force-push is done (origin/main = `4556efc`, rewritten lineage) and the
   w2/w3/w4-complete tags are on the remote. Later pushes are ordinary
   `git push`.
