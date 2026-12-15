# Migration status — restart point

## Resume here (2026-12-10) — UX review fully cleared (PRs #4–#6); rollback path verified

- **State:** NO work in progress; nothing dispatched, running, or pending on
  the agent side. Session outcome: the owner-directed UX review of
  2026-12-08 (docs/UX_PLAN.md §10) surfaced eight items; three owner
  directives cleared them all. "Complete P1, P2, commit and push" → UX-51
  (P1 — the global Comments view shows a cross-account thread inbox
  instead of auto-opening one arbitrary thread) and UX-52/53/54/55 (P2 —
  standalone use-case detail title, Deep Ingest "LLM not configured"
  error names the fix location, Settings sidebar lists the page's real
  tabs, unresolvable customer deep links say so explicitly) FIXED and
  merged via PR #4 (`5ccce14`). "Push and keep working" → UX-57 (P3 —
  Intelligence Import drafts retained in sessionStorage per source; the
  Discard confirmation is a true discard) and UX-58 (P3 — every
  assessment round row carries a "Review round" action opening the Use
  Cases area filtered to that round) FIXED and merged via PR #5
  (`4fac7f0`). "Proceed with UX-56" → UX-56 (member customer creation —
  any active account except auditor/ps_admin creates a prospect through
  the existing ownership-review queue; resolution stays API-only per the
  W4 ruling) FIXED and merged via PR #6 (`da37f40`). The rebase merges
  kept the linear history; main CI is green (run 48559365360, success).
  All three feature branches were deleted local+origin after merge
  verification (`git cherry`: 0 unmerged; trees identical). The earlier
  deep-ingest and knowledge-browser work remains merged as before (PRs
  #1–#3). Tree clean.
- **Open items:** NONE — the §10 review is fully cleared (UX-51…UX-58
  across PRs #4–#6). **Update 2026-12-14:** a full end-to-end validation
  (orchestrator live battery + independent Claude/Codex read-only review,
  findings verified claim-by-claim) is recorded in docs/UX_PLAN.md §11 —
  fixes NOT started, owner scope ruling pending; report at
  .hermes/scratch/e2e-validation-2026-12-14/REPORT.md (gitignored).
  **Update 2026-12-15 — wave 1 MERGED:** owner ruled wave 1 (V1-V12 +
  V24 tests + G1-G4/G7/G9/G14 + EN5/EN7/EN21); implemented by three
  low-effort workers with non-overlapping ownership, orchestrator-verified
  (backend 2817/2, frontend 1064/1064 + gates, live probes 16/16 + 70/70,
  browser journeys); PR #7 CI green on all six jobs including the first
  live container-runtime-smoke run (49544938393); rebase-merged to main
  2026-12-15 (tip 0923b46, linear history preserved), main CI run
  49588692716 green; branch deleted local+origin after tree-identity
  verification (diff = 0). Status detail: UX_PLAN §11 wave-1 status.
  **Update 2026-12-15 — wave 2 MERGED:** owner ruling "start wave-2" (the
  deferred remainder) → "push for pre-merge" + merge-after-clean; PR #8 CI
  green on all six jobs (run 49605996376 — incl. Backend-on-PostgreSQL
  proving migration 0032 on PG and the container build with its runtime
  smoke); rebase-merged to main (tip af01203, linear history preserved),
  main CI run 49609555644 green; branch deleted local+origin.
  Orchestrator-verified pre-merge: backend 2846/2, frontend 1094/1094 +
  gates re-keyed 916/72, live probes 18/18 + 70/70, browser spot-checks;
  migration 0032 adds token_version — one-time re-login at deploy. Status
  detail: UX_PLAN §11.
  The `sail8086` rollback test the owner directed
  earlier on 2026-12-08 was run and passed (below). **Next start:** the
  operator-gated container rebuild (one-time re-login after 0032) + fresh
  owner rulings. Flagged-item rulings (2026-12-15): V40 MERGED via PR #9
  (rebase → main tip 19ec60a; PR CI green on all six jobs incl.
  Backend-on-PostgreSQL; main CI run 49629465683 green; branch deleted);
  V41/EN4/EN12 record-only/closed — detail in UX_PLAN §11.
- **Instance inference config (owner-managed):** the `sail8086` AI
  settings live in the container DB's `system_config` (category
  `inference`), not the env file — check there. As of 2026-12-08 the
  owner set endpoint `http://192.168.11.135:8003/v1` with model
  `inlking2-mini` (an earlier 8004 port was wrong; the corrected config
  was verified read-only against the app's deep-ingest protocol —
  schema-valid output, verbatim quotes, vendor-cue rule — with no DB
  writes). Note: `inlking2-mini` is a reasoning model; a tight
  `max_tokens` can exhaust on the reasoning field and return null
  content.
- **Rollback path verified 2026-12-08:** the backup image plus the
  pre-rebuild DB booted a parallel test container (spare volume, port
  8087, same env file and healthcheck as live) healthy in 15s; schema
  stayed at alembic 0030 with no drift; `/health` and the frontend both
  200; DB integrity ok; the snapshot is faithful (0 customers in both it
  and the live DB); negative control confirms the two builds differ (the
  deep-ingest route 404s on the backup image, answers on live). The test
  rig was fully removed afterwards; the live instance was never touched
  (healthy, alembic 0031).
- **Rollback artifacts verified intact** — they live under the REPO-relative
  `.hermes/scratch/e2e-eval-2026-12-06/live/` (NOT `~/.hermes/scratch/`,
  which does not exist on this host): `sail8086-pre-rebuild-20261206.db`
  (0600; alembic 0030; integrity ok), `sail8086-run.env` (0600; all 13
  keys byte-identical to the live container's env),
  `recreate-sail8086.sh` (every parameter matches the live container),
  and image `sail:backup-20261130-pre-deep-ingest`. Keep until the owner
  confirms stability through a normal usage cycle, or asks.
- **Validation baseline at this point:** backend full suite 2809 passed /
  2 skipped (`SAIL_SKIP_REAL_INFERENCE=1`) on local SQLite; the CI
  Backend-on-PostgreSQL job is green on the same tree; frontend
  1041/1041 (1026 after the P1/P2 batch, +14 from the P3 batch, +1 from
  the UX-56 gate tests); eslint + tsc + build + ruff + design-token gate
  (933 entries / 72 files, multiset-verified re-keys) + repo hygiene
  green.
- **Environment state:** the `sail8086` container runs the merged build on
  127.0.0.1:8086 (alembic 0031, deep-ingest route live; the inference
  settings were updated in-place by the owner — see the instance
  inference config bullet above; the docs-only and frontend-only commits
  after the rebuild do not change image content). No scratch servers are
  running; the disposable PG test container was removed. (The historical
  local endpoint for the 2026-12-06 E2E was 192.168.11.135:8004 /
  `qwen4-35B-a3b`; the instance now runs the owner-configured
  8003/`inlking2-mini` — see above.)
- **Gotchas for the next session:**
  1. The installed SQLAlchemy 2.1.9 inserts same-flush child rows BEFORE
     the parent (reproduced outside the repo). SQLite does not enforce FKs,
     so local suites stay green while CI's PostgreSQL job fails — PG tests
     must commit/flush the parent row first; never rely on unit-of-work
     ordering.
  2. Frontend edits that shift lines in a file with design-token baseline
     entries require a verified pure-line-shift re-key (uniform offset +
     line-stripped literal multiset identical) via the orchestrator-only
     `--regen-baseline`, bundled in the same commit. Never re-key to accept
     new debt.
  3. ci.yml triggers on main pushes / PRs / dispatch only — feature-branch
     pushes produce no CI runs.
- **Working conventions:** no commit/push without explicit owner
  authorization; humanized commits, no co-author trailers; orchestrator
  reviews diffs and runs primary validation; design-token baseline regen is
  orchestrator-only; LOW effort for any Claude/Codex delegation; Context7
  for library docs.

---

## Final state (2026-12-06) — deep-ingest branch merged to main

The `fe-deep-customer-ingest` effort is complete. It shipped on owner
authorization (2026-12-06) through a pull request whose CI went green
before merge, preserving the branch's linear history on `main`.

This file previously accumulated the session-by-session "resume here"
log for the effort. That history is complete and archived in git
(`git log --follow docs/MIGRATION_STATUS.md`) and in the gitignored
evaluation notes under `.hermes/scratch/e2e-eval-2026-12-06/` (the
end-to-end findings report, API/browser probes, and scratch DB copies).

### What shipped

- **Deep customer ingest** — customer workspace → Intelligence → Deep
  Ingest: pasted research evidence is normalized and scored by the
  configured AI service into contacts, technologies, and customer profile
  facts. The run is confirmation-gated (no server-side draft step),
  evidence-bound (values must be quoted verbatim from the evidence;
  vendors are kept only when the evidence names them; numbers must carry
  unit/currency; ranges are rejected; existing data wins), and ends with
  an applied / skipped / suggested report. The raw evidence is stored as
  a knowledge document, so every run is auditable. Migration
  `0031_customer_profile_facts` adds the nullable profile-fact columns
  and provenance map (additive, reversible).
- **End-to-end evaluation fixes** — login rate-limit slash-path exemption
  (P1-a); "New Customer" dead end from inside a workspace (P1-b);
  Settings false "Unsaved changes" (P2-a — owner ruling: dirty state
  reflects real edits only); `scripts/` ruff debt + the `build_test_db.py`
  database-URL bug (P2-b).
- **Documentation** — deep-ingest coverage in `docs/USER_MANUAL.md`
  (§4.4, Fig. 6; later figures renumbered), `docs/ADMIN_MANUAL.md`
  (§4.1, §9), `docs/GLOSSARY.md`, and `docs/CHANGELOG.md`.

### Validation at closure

- Backend full suite (`SAIL_SKIP_REAL_INFERENCE=1`): 2802 passed /
  2 skipped. Frontend: 1016/1016 (125 files) + eslint + `tsc --noEmit`
  + build clean.
- ruff clean on the CI gate scope and on `scripts/`; design-token gate
  PASS (933 entries / 72 files, multiset-verified re-key); repo hygiene
  PASS; duplication scan clean.
- Live deep-ingest E2E against the relocated Qwen endpoint
  (192.168.11.135:8004, `qwen4-35B-a3b`): the read-only model check
  passed (verbatim quotes; the vendor-cue rule verified live —
  "provided by SAP SE" kept the vendor, bare "Power BI" stayed null),
  and the full pipeline applied 8/8 items on a scratch DB copy; the
  recorded evaluation DB (`sail-e2e.db`) was left untouched.
- Merge-PR CI green before merge.

### Deployment state

- `sail8086` (127.0.0.1:8086) runs the merged build: image `sail:latest`
  (rebuilt 2026-12-06), alembic `0031`, deep-ingest route live, qwen4
  inference settings intact in its `system_config`. The docs-only commits
  after the rebuild do not change image content.
- Rollback artifacts — keep until the owner confirms the rebuilt instance
  is stable through a normal usage cycle, or on request:
  image `sail:backup-20261130-pre-deep-ingest`, and the pre-rebuild DB
  backup + recreate script + runtime env (0600) in
  `.hermes/scratch/e2e-eval-2026-12-06/live/`.

### Open items

None. Any further work starts from a fresh owner ruling.
