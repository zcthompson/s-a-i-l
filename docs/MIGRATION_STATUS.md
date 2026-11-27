# Migration status — restart point

Restart point tag: `w0-complete-2026-11-26` (local, tip `85275b8`). Read
`AGENTS.md` first. Private working notes live in the ignored
`.private-migration/HANDOFF.md`.

**UX phase (2026-11-26):** end-to-end analysis + professional-interface
redesign planning complete — see `docs/UX_PLAN.md` (three independent
review passes: Claude medium cross-layer, Codex medium design audit,
orchestrator live browser walkthrough; 10 P0, 50 P1, P2 batch; five
implementation waves; owner decisions listed at the end). **W0 (all 10 P0
fixes) COMPLETE 2026-11-26** — commits `f04e579` + `85275b8`, validated
(ruff clean, backend 2707 passed / 2 skipped, frontend 856 passed +
lint/typecheck/build, live-browser acceptance of every fix; details in
`docs/UX_PLAN.md` §6). Owner rulings so far: brand name = mission name
(commit `d3ad736`), navy sidebar (W2). Remaining owner decisions:
items 3–6 of `docs/UX_PLAN.md` §8 (icon set, orphaned views, API-only
features, next wave — W1 recommended).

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
