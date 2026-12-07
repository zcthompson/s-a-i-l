# Migration status — restart point

## Resume here (2026-12-07) — effort complete and merged; owner paused for system adjustments

- **State:** NO work in progress; nothing dispatched, running, or pending on
  the agent side. The deep-ingest effort is complete and merged (PR #1), as
  are the two knowledge-browser label follow-ups (PR #2: deep_ingest +
  pipeline_report labels; PR #3: rvtools_report → "Infrastructure report",
  owner-delegated wording, presentation-only). `main` @ `5b41095` is the
  only branch — local and origin — after deleting the three merged feature
  branches, each validated first with `git cherry origin/main <branch>`
  (0 unmerged patches). Main CI is green (run 47828421310, success). This
  restart-point docs commit sits on local `main` (origin was at `5b41095`
  when written; push awaits the owner's word). Tree otherwise clean.
- **Owner is away** making system adjustments; this restart point was set on
  their instruction. **Next start:** the owner returns. The only open item
  is owner-side — test the `sail8086` rollback (artifacts below). Any new
  work starts from a fresh owner ruling.
- **Environment state:** the `sail8086` container runs the merged build on
  127.0.0.1:8086 (alembic 0031, deep-ingest route live, qwen4 inference
  settings intact; the docs-only commits after the rebuild do not change
  image content). No scratch servers are running; the disposable PG test
  container was removed. Local Qwen endpoint: 192.168.11.135:8004
  (`qwen4-35B-a3b`).
- **Validation baseline at this point:** backend full suite 2802 passed /
  2 skipped on BOTH SQLite and PostgreSQL (`SAIL_SKIP_REAL_INFERENCE=1`;
  PG via `scripts/test_postgres.py` against a disposable postgres:17
  container with a `sail_test` database and `TEST_DATABASE_URL`); frontend
  1016/1016 (125 files); eslint + tsc + build + ruff + design-token gate
  (933 entries / 72 files) + repo hygiene green.
- **Rollback artifacts (keep until the owner confirms stability or asks):**
  image `sail:backup-20261130-pre-deep-ingest`; pre-rebuild DB backup +
  recreate script + runtime env (0600) in
  `.hermes/scratch/e2e-eval-2026-12-06/live/`.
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
