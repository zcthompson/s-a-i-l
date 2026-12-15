# S-A-I-L — Admin Manual

This manual covers the **admin surface** of S-A-I-L for application management:
user governance, application settings, scoring governance, and portfolio-level
visibility. Non-admins do not see this section; the routes are gated
server-side, not by the UI.

How the manual is organized:

1. Roles and what an administrator sees
2. Sign in and sessions (admins)
3. Managing users — Pending Approvals and All Users
4. Application management — AI service, Document processing, Notifications,
   Sign-in & directory
5. Scoring governance (Admin → Scoring tab)
6. Customer Ownership
7. Global Admin Dashboard
8. Security, configuration, and data handling
9. Troubleshooting

Screenshots throughout are redacted where the demo data contained junk or
config values; the model name in the AI settings form is masked. Everything
else is the demo seed's fictional data (5 customers: Acme Manufacturing,
GlobalBank Financial Services, TechCorp Solutions, HealthFirst Medical Group,
RetailMax).

---

## 1. Roles and what an administrator sees

- The **Admin** sidebar group is visible to users with `is_admin`. It
  contains Pending Approvals, All Users, Application Settings, Global Admin
  Dashboard, and Customer Ownership.
- The **Dashboard** has an "All View" / "My View" scope toggle for admins —
  use it to scope to your own work or see everything.
- Non-admins see the same screens minus the Admin group; `ps_admin` users can
  see the Global Admin Dashboard's third-party services section only.
- Everything is gated server-side; UI visibility is advisory.

## 2. Sign in and sessions

Admins sign in exactly like regular users (the same login screen). Sessions are
held in an httpOnly Strict cookie; the SPA never stores the token.

- Cookie lifetime = token lifetime (default 8 h; `SAIL_TOKEN_EXPIRE_MINUTES`).
- The browser revalidates the SPA document with `no-cache`; hashed assets
  carry ETag/immutable caching.
- Log out via the sidebar user chip; the cookie is cleared and the SPA returns
  to the login screen.

![Login screen](screenshots/01-login.png)

*Fig. 1 — The login screen (unauthenticated).*

## 3. Managing users

### 3.1 Pending Approvals

Users who request access appear here until you approve or reject them.

![Pending approvals](screenshots/09-admin-pending.png)

*Fig. 2 — Pending Approvals (1 pending). The pending user's identity is masked
for documentation; the actions column is what an administrator works with.*

### 3.2 All Users

The full user directory. Here you can:

- Search and filter users.
- Add a user (username, role, display name) — the add dialog is a wide table-safe
  modal.
- Edit an existing user (roles — edit is restricted to non-self records; the
  backend enforces this) and the user's display name / email.
- Reset a password for a user (self-service password change lives in Settings,
  not here).

![All users](screenshots/10-admin-users.png)

*Fig. 3 — All Users (search, tabs, and the users table).*

Notes:

- All Users includes a **Scoring** tab for dimension configuration (see
  §5), in addition to the user tabs.
- The user tables scroll inside their own container and never force page-wide
  horizontal overflow.
- Emails in this screenshot are demo/fictional; the directory itself is
  authoritative.

## 4. Application management

Application Settings (`?view=admin-integrations`) manages the integrations and
runtime configuration the whole application depends on. Four tabs:

### 4.1 AI service

Provider endpoint, model, and API key replacement, TLS verification mode, and
advanced tuning (timeout, temperature, max tokens, custom CA bundle).

![AI service settings](screenshots/11-admin-integrations.png)

*Fig. 4 — Application Settings, AI service tab. The model name is masked for
documentation; the endpoint shown is the public default.*

- All fields are **optional** — blank keeps the current server configuration.
- Only enter an API key if replacing it; blank keeps the existing key.
- **TLS verification** modes: full (verify chain + hostname — recommended),
  skip (insecure, internal/dev only), ca (verify against a custom CA).
- **Save AI service settings** persists the changes; **Reset AI changes**
  restores the saved baseline.
- The endpoint, model, and key are never printed in the configuration UI
  (the key is masked dots either way); the AI key is server-side only and
  never returned to browsers.
- The same configuration powers **Deep ingest** in the customer workspace
  (Intelligence → Deep Ingest). When the endpoint, model, or key is
  missing — or the call fails — Deep ingest refuses with 503 and writes
  nothing; a model response that fails validation is retried once with a
  repair hint, then reported as a 502.

### 4.2 Document processing

Choose **Docling** or **Azure Document Intelligence** and select
**Save Document Processing Settings**. The selection applies to future
uploads. Existing documents are not reprocessed. Check the capability
matrix for supported formats. Markdown is processed locally with either
provider.

Each provider has its own endpoint, timeout and TLS verification settings.
Save Azure settings with the provider selection. For Docling, configure
**Docling connection** separately and select **Save Docling Settings**.

Set credentials in the server environment. Docling uses
`SAIL_DOCLING_API_KEY` and Azure uses `SAIL_AZURE_DI_API_KEY`. Neither
key is editable here. The Azure status indicates whether a key is configured
without displaying its value.

### 4.3 Notifications

Email notification settings (SMTP host/port/credentials, test-connection
send, and disable-while-in-app-only behavior). Notifications are in-app only
when email is disabled.

### 4.4 Sign-in & directory

LDAP/AD directory authentication: host, port, base DN, TLS mode, and
service-account credentials (server-side). Leave blank to keep the current
configuration.

### 4.5 Slack / Teams (the integrations section of Application Settings)

- The Slack and Teams blocks live at the bottom of the Applications page
  (below the four tabs). Each has its own form, status pill, and Reset
  button.
- Enter the webhook URL; leave blank to keep the current configuration.
- **Test Connection** sends a real outbound test message — expect a visible
  success banner on Slack/Teams (and a failure notice otherwise). Do not
  send test messages to production channels without the channel owner's
  knowledge.
- Changes take effect after saving; the About panel reports what is active.

### 4.6 Pipeline stage settings

In a customer workspace, open **Pipeline → Deals → Pipeline stage settings**.
Admins (`admin`) and sales administrators (`sales_admin`) can manage stages
here. Changes apply to **all accounts**.

- **New stage** — enter a stable key and label. Start the key with a lowercase
  letter and use only lowercase letters, digits, and underscores. Choose the
  class (`open`, `won`, or `lost`) and select **Save stage**.
- **Position** sets the stage order. Enter a whole number. **Suggested
  probability** is optional. Enter a whole percentage from 0 to 100 or
  leave it blank.
- **Edit** a stage to rename its label, change its position or probability,
  or check **Active stage** to reactivate it. The key and class are fixed
  after creation. Select **Save stage** to apply changes.
- To retire a stage, clear **Active stage**. If deals use the stage, choose
  an active **Replacement** of the same class. Select **Save stage**, then
  confirm **Retire stage** to move those deals to the replacement.

## 5. Scoring governance

Admins control how scoring weights are applied:

- **Review scores** — on the use-case detail, approve / reject / request
  changes, and the review history is preserved.
- **Configure dimensions** — on the All Users → Scoring tab, create a new
  version with named dimensions and weights.
  - Weights must be a fraction in (0, 1] — outside that range the form is
    rejected (the client gates it too).
  - Names must be unique within a version — duplicate names in a version
    return 409.
  - Approving a version with no scores is rejected (a clear error, not a
    crash).
  - After approval or rejection the use-case detail refreshes with the new
    state.

![Use-case detail](screenshots/06-use-case-detail.png)

*Fig. 5 — Use-case detail. The review buttons live alongside the detail;
scores come from the weighted dimension table in the scoring view.*

## 6. Customer Ownership

Customer Ownership shows per-customer ownership (owner, role, linked users):

- Admins can open a customer's detail directly from a row.
- This is the only ownership-listing surface (no editing from this tab —
  ownership is managed via user/role changes).

**Prospects (UX-56).** Any active account except auditor/ps_admin may
create a customer. An admin's creation is a customer directly; every other
identity creates a prospect, which enters the review queue shown here
(`ownership_status = needs_review`) with its creator as the temporary
owner. Resolving a prospect — confirming the temporary owner or reassigning
— goes through the ownership-review API
(`POST /api/admin/ownership-review/{customer_id}/`); like the other
ownership-transfer actions, it was ruled out of the UI in the W4 wave, so
this tab stays read-only.

## 7. Global Admin Dashboard

The global dashboard aggregates:

- Global Totals — customers, account impact, pipeline (not recorded), renewals
  (not recorded).
- Customer Portfolio — the per-customer table (name, impacts, user counts).
- Users — total, active, pending, admin count, role breakdown.
- Third-party services — vendor, customer, category, status, billing, fees.
- App Health — the API health card.

![Global Admin Dashboard](screenshots/12-global-admin-dashboard.png)

*Fig. 6 — Global Admin Dashboard. The h1 (`Global Admin Dashboard`) is the
single heading; the table scrolls inside its container.*

Each view carries a single `<h1>` and a matching tab title; the table scrolls
inside its container and never forces page-wide horizontal overflow.

## 8. Security, configuration, and data handling

- **Admin configuration is server-side only** — the AI/key/credentials never
  reach browsers in the clear; only masked values are displayed.
- **API clients** use the JWT returned in the login body; `Authorization:
  Bearer <token>`.
- **CORS is disabled by default** — do not add wildcard origins; the app is
  same-origin by design.
- **Exports** are neutralized against formula injection (cells beginning
  with `=`, `+`, `-`, `@` are prefixed with an apostrophe).
- **Uploads and downloads** are bounded and filenames are sanitized at
  response time.
- **Bootstrap**: `SAIL_ADMIN_BOOTSTRAP_PASSWORD` is required — without it a
  fresh database refuses to seed; weak passwords abort the seed.
- **Logging**: the application logs without secrets; tenant identifiers
  (SSID/MAC) are redacted if present.
- **Non-admin access**: the server enforces `is_admin` — UI visibility is
  advisory.

## 9. Troubleshooting

- **429 — Rate limit exceeded** — the error tells you the retry timing. Login
  counts failures only; keep the browser tab open.
- **403 — Access denied** — the user is not admin; the admin surface is gated
  on the server.
- **409 — Duplicate user** — username already exists.
- **Empty states** — check the search/filter state, not the network.
- **Stale data after save** — the settings status pill distinguishes "Unsaved
  changes" / "Saving" / "Settings saved" / "Saved configuration loaded"; treat
  the save state as authoritative.
- **Modal closes and reopens** — modals (edit user, reset password, confirm)
  are focus-trapped overlays; Escape closes them; focus returns to the
  triggering control.
- **Deep ingest reports the LLM is not configured (503)** — the AI service
  (endpoint/model/key) is unset or the call failed; check Application
  Settings → AI service. Nothing is written on failure.

---

## Appendix A — Screenshot inventory

| File | Role | Notes |
|---|---|---|
| 01-login.png | Login screen | Unauthenticated; shared by user + admin |
| 09-admin-pending.png | Pending Approvals | 1 pending user; identity masked (demo data) |
| 10-admin-users.png | All Users | Fictional Acme demo data |
| 11-admin-integrations.png | Application Settings | Model name masked; endpoint shown |
| 12-global-admin-dashboard.png | Global Admin Dashboard | Fictional demo customers |
| 06-use-case-detail.png | Use-case detail | Use-case detail + review buttons |

Files live in `docs/screenshots/`. The capture pipeline is headless Chrome
(CDP); re-capture via `docs/` screenshots is a one-command task and the
admin manual will track it.
