# Migration status — final state

## Closed 2026-12-06 — deep-ingest branch merged to main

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
