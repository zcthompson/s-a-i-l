# Migration status — restart point

## Resume here (next session, 2026-11-26)

- **State:** W0 (all 10 P0) + W1 (design-system foundation) complete.
  Tip `f189e5f`, working tree clean, unpushed (push only on owner
  authorization). Plan of record: `docs/UX_PLAN.md` — read its §5 waves,
  §6 validation log, §8 owner decisions.
- **Next action:** W2 (shell, navigation, IA) with LOW-effort workers
  (owner directive 2026-11-26: low effort only for Claude/Codex; see the
  DELEGATION POLICY line below and AGENTS.md). W2 scope is in
  `docs/UX_PLAN.md` §5 (PageHeader adoption, real-button sidebar rows,
  workspace regrouping, glossary, id deep links, history fixes, responsive
  master-detail).
- **Owner decisions still open:** `docs/UX_PLAN.md` §8 items 4–5 —
  orphaned global views (surface a Portfolio Analytics nav group vs
  remove) and which API-only features to surface vs deprecate (score
  governance, Jira, membership transfer, tech dependencies). The wave
  choice is settled: W2 after this ruling.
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
- **Validation baseline at this restart point:** ruff clean; backend
  2707 passed / 2 skipped (`SAIL_SKIP_REAL_INFERENCE=1`); frontend 868
  passed + lint/typecheck/build; both design gates pass. Evidence:
  `.hermes/ux-review-2026-11-26/` (gitignored: full review reports,
  worker reports `*-w0.out`/`*-w1.out` under
  `~/.hermes/cache/scratch/sail-ux/`, screenshots 00–36).
- **Working conventions that carried this phase:** orchestrator (Hermes)
  keeps architecture decisions, reviews the actual worker diffs, and runs
  primary validation (full suites + live-browser acceptance); workers get
  bounded briefs with explicit file ownership (no overlap), acceptance
  criteria, and privacy limits (never open `.private-migration/`,
  `s-i-l-t.tar`, `.env`, `.denylist`, `data/`, `sail.db`); commits are
  human-voiced, no co-author trailers; browser work is text-first (the
  local model has no vision — use DOM/computed styles, screenshots are
  user evidence only); real `mousedown` dispatch is required to test
  click-outside handlers (synthetic `.click()` misses them).

Restart point tag: `w1-complete-2026-11-26` (local). Read
`AGENTS.md` first. Private working notes live in the ignored
`.private-migration/HANDOFF.md`.

**UX phase (2026-11-26):** end-to-end analysis + professional-interface
redesign planning complete — see `docs/UX_PLAN.md` (three independent
review passes: Claude medium cross-layer, Codex medium design audit,
orchestrator live browser walkthrough; 10 P0, 50 P1, P2 batch; five
implementation waves; owner decisions listed at the end). **W0 (all 10 P0
fixes) and W1 (design-system foundation) COMPLETE 2026-11-26** — W1 adds
the semantic token layer, the navy sidebar, the `:where()` workspace
cascade fix, the ratchet design-token CI gate, and the component kit
(Field/Card/Dialog/ConfirmDialog/Banner/Toast/Skeleton/PageHeader, 12 new
tests). Owner rulings so far: brand name = mission name (commit `d3ad736`),
navy sidebar (W1), emoji icons kept for now (deferred to W4). Remaining
owner decisions: `docs/UX_PLAN.md` §8 items 4–6 (orphaned views, API-only
features, next wave — W2 recommended).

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
   and limits; private name lists remain in `.private-migration/`).
2. Push only when the user authorizes it (local is ahead of origin).
