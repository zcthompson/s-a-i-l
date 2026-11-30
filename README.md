# S-A-I-L — OpenSource Sales and Intelligence Launchpad

Open-source workspace for sales teams to organize customer accounts, assess
AI/technology use-case readiness, score opportunities, and turn imported
pipeline and inventory data into account intelligence.

**Version:** 0.0.1 (see `VERSION`)

## Stack

- Backend: Python 3.12, FastAPI, SQLAlchemy, Alembic (SQLite by default, PostgreSQL supported)
- Frontend: React 18 + TypeScript, Vite, Vitest
- Container: multi-stage `Dockerfile`, `docker-compose.yml`

## Quick start (local)

```sh
cp .env.example .env              # fill in placeholders; set SAIL_JWT_SECRET (openssl rand -hex 32)
                                 # and SAIL_ADMIN_BOOTSTRAP_PASSWORD (required; the seed aborts without it)
python -m venv .venv && . .venv/bin/activate
pip install -e ".[dev]"
alembic upgrade head
python -m backend.seed --admin-only   # bootstrap the admin user only
# or: python -m backend.seed          # fictional demo data
# or: python -m backend.seed --csv my_customers.csv   # your own customers (customer_name,rep_name,branch)
uvicorn backend.main:app --reload

cd frontend && npm ci && npm run dev
```

Customers, branches, sales teams, and users are created from scratch in the
application (admin console / import screens) or from your own CSV — no
organization data ships with the project.

The bootstrap admin (`admin`) is created **only** when `SAIL_ADMIN_BOOTSTRAP_PASSWORD`
is set at seed time — it must meet the 12-character policy, or `python -m backend.seed`
aborts with a non-zero exit (a fresh database is never seeded with a default password).
Existing users and passwords are never modified. The seeder prints the env-provided
source of the password, never the password value.

## Session authentication

The browser SPA authenticates with an httpOnly, SameSite=Strict cookie set at
login (`SAIL_COOKIE_SECURE=1` behind HTTPS; off for plain-HTTP local dev).
The same JWT is returned in the login body for API clients
(`Authorization: Bearer <token>` — also supported). After a page reload the
cookie carries the session; in-memory bearer tokens are gone by design. The
cookie is not shared with third-party origins (SameSite=Strict + no CORS by
default) and carries `max-age` equal to the token lifetime.

## Integrations & API-only features

Jira integration, team-ops actions (membership grants and ownership
transfer), admin project settings (app name, maintenance mode, and
categories), and technology dependency management are available via API in
this release without a UI surface.

## Documents

- [docs/USER_MANUAL.md](docs/USER_MANUAL.md) — the full user manual: tasks,
  screens, workflows, roles, troubleshooting.
- [docs/ADMIN_MANUAL.md](docs/ADMIN_MANUAL.md) — the admin manual: user and
  application management, scoring governance, security.
- [docs/CHANGELOG.md](docs/CHANGELOG.md) — versioned release notes (Keep a
  Changelog format).
- [docs/SECURITY_PLAN.md](docs/SECURITY_PLAN.md) — the security review record
  (Findings and plan of record).
- [docs/GLOSSARY.md](docs/GLOSSARY.md) — product terms.

## Tests

```sh
pytest -q
cd frontend && npm run lint && npm run typecheck && npm test
```

## Contributing

Run `sh scripts/setup-hooks.sh` once after cloning. The hooks and CI block
agent working folders, secrets, data exports, version drift, and
co-author/agent attribution trailers in commit messages. See `AGENTS.md`.

## License

Apache-2.0 — see [LICENSE](LICENSE).
