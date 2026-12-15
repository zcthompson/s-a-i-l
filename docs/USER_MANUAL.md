# S-A-I-L — User Manual

S-A-I-L (OpenSource Sales and Intelligence Launchpad) is an open-source
workspace for sales teams to organize customer accounts, assess the
AI/technology readiness of opportunities, score them, and turn imported
pipeline and inventory data into account intelligence.

This manual covers the product as it ships: tasks, screens, workflows, and
the things a user can legitimately do without admin privileges (and what
needs an admin).

---

## 1. Getting started

### 1.1 Sign in

![Login screen](screenshots/01-login.png)

*Fig. 1 — The login screen, unauthenticated.*

Open the application in your browser. If you are the first user you registered
you will land on the login screen:

- **Sign in** — enter your username and password. A wrong username+password
  is counted as an authentication failure and is rate-limited (a burst of
  failures is throttled; the error message tells you roughly when to try
  again).
- **Register** — create your own account. Registration requires a real email
  and a password meeting the server policy (at least 12 characters). The
  registration is confirmed with a green status notice (not an error).
- Appearance: the sign-in card is a single primary action; confirm the name
  and appearance of the form before typing.

After sign-in you land on the **Dashboard**. Your session is held in an
httpOnly cookie (not localStorage), so re-opening the browser prompts you to
sign in only when the cookie expires. API clients can also use the JWT returned
in the login body (`Authorization: Bearer <token>`).

### 1.2 What you can do (roles)

| Role | What you can do |
|---|---|
| Regular user | Dashboard, your customers, assessments, analytics (your scope), notifications, settings, exports, and adding customer prospects (an admin reviews them) |
| Admin | Everything above, plus Pending Approvals, All Users (add/edit/reset), Application Settings, Global Admin Dashboard, Customer Ownership |

Non-admins see exactly the customers they are assigned to (plus any they
scoped). Admins keep the "My View"/"All View" toggle on the dashboard to
control what they see. Any active account except auditor and ps_admin
identities may add a customer — a non-admin's creation is a prospect an
admin reviews (4.2).

---

## 2. The sidebar, dashboard, and deep links

The sidebar groups navigation by job. Sections are keyboard-focusable, real
buttons, and which sections are open is remembered across sessions.

- **Dashboard** — the top of the app for every user.
- **Customers** — one workspace per account.
- **Portfolio Analytics** — Impact Matrix, Department Comparison,
  Readiness Insights, Business Impact.
- **Global Intelligence** — Intelligence Import, Comments, Notifications, Export.
- **Settings** — Appearance, Account. (Also read-only About.)
- **Admin** (admins only) — Pending Approvals, All Users, Application Settings,
  Global Admin Dashboard, Customer Ownership.

### 2.1 Deep links

The URL carries your place in the app:

- `?view=<view>` — e.g. `?view=customers`, `?view=admin-users`.
- `?customer_id=<n>` — selects the customer in the workspace.
- `?area=<area>` — selects a workspace area inside a customer, e.g.
  `?customer_id=<n>&area=deep-ingest`.
- Legacy names in the URL (e.g. the old `?customers=<name>` shape) are
  canonicalized automatically to the modern `?customer_id=` form.
- Unknown view ids fall back to a neutral "Select a section" screen rather
  than crashing or echoing the raw id into the page.

Use a browser back/forward button freely; the last view is restored.

### 2.2 Mobile

![Mobile dashboard](screenshots/14-mobile-dashboard.png)

*Fig. 2 — The dashboard at 390×844 (mobile).*

At ≤900 px the left pane collapses into a drawer with a trigger, the customer
workspace layout switches to a single column, and long lists paginate.

---

## 3. Dashboard

![Dashboard](screenshots/02-dashboard.png)

*Fig. 3 — The dashboard, signed in as admin (zero-state).*

The Dashboard is the home screen. It shows:

- Portfolio scope — the customer list your scope covers ("My View" for admins
  vs "All View"), the portfolio-level impact/pipeline summary, and counts.
- Quick actions — jump to the Customers list, the latest use cases, and the
  Export flow.
- My Tasks / My Work / My Team blocks — your pending tasks, recent work, and
  team scope (when applicable).

The dashboard never shows a 4k-pixel content spill on mobile; tables scroll
inside their own container.

---

## 4. Customers

### 4.1 My Customers

![Customers list](screenshots/03-customers.png)

*Fig. 4 — The My Customers list.*

The Customers list is a paginated, sortable table. Filters: search by name /
vertical / branch; sort by name, recency, impact; page size selectable.

- Select a row to open the customer workspace.
- A deep link can select the customer directly (`?customer_id=`).

#### Saved views

Set the filters and sort order, then open **Views** on the filter bar.
Choose **Save current**, enter a name and select **Save**. To reapply the
settings, open **Views** and select the name. To remove a view, select
**×** beside its name and confirm **Delete view**.

### 4.2 New Customer

New Customer opens an inline create form:

- The name field rejects blank/whitespace-only names server-side and
  client-side.
- After creation the URL canonicalizes to the customer's deep link, and the
  customer is re-selected automatically.

Any active account may create (UX-56). An admin's creation is a customer
directly; every other identity — member, rep, or any sales role — creates
a **prospect**: you own it provisionally, and an administrator reviews new
prospects in Customer Ownership (Admin) and confirms or reassigns the
owner. Non-admins see the entry labelled "New Prospect", and the form
carries the same review note. Auditors and ps_admin identities do not see
the entry, and the server refuses their creation as well.

### 4.3 Customer workspace

![Customer workspace](screenshots/04-customer-workspace.png)

*Fig. 5 — The customer workspace (RetailMax).*

Opening a customer gives you a single-screen workspace with a breadcrumb and
job-grouped areas:

- **Overview** — the summary landing page.
- **Relationships** — Contacts, Activities, Tasks, Timeline.
- **Pipeline** — Deals, Opportunities, Partner Pipeline, Vendor Intelligence,
  Account Strategy.
- **Intelligence** — Summary, Technology, Knowledge, Deep Ingest, Sales Notes,
  Brief, Third-Party Services.
- **Value** — Assessments, Use Cases, Analytics, Business Impact, Forecasting,
  Export, Bulk Score, Evaluations.
- **Team** — Team, Departments.

The active area persists in the URL. Use the back button to return to the
Customers list.

> The workspace deliberately does not show generic "potential" scoring in
> the account header — the score governance surfaces live on the assessment
> and admin pages.

#### Activities

Review past interactions or choose **Add Activity** to record a call,
meeting, email, demo or quarterly business review. Enter the date or the
date and time of the interaction.

#### Tasks

Use **Add Task** to record a follow-up, choose an assignee and optionally
set a due date. Check the list for overdue work and update assignments.

#### Timeline

Check when the next quarterly business review is due and browse the
read-only history of notes, activities, tasks and imports. Select
**Show older items** to go further back.

#### Partner Pipeline

Compare imported snapshots to see which opportunities changed. Use
**Renewal window** to find overdue or upcoming contract renewals.

#### Vendor Intelligence

Open **Infrastructure footprint** to inspect the latest RVTools inventory.
Review host capacity, cluster details and ESXi versions, then check the
source file and import date to judge how current the figures are.

#### Account Strategy

Review suggestions, edit the plan and select **Save plan**. Link next
actions, contacts or notes to the saved plan. Use **Publish snapshot** to
keep a fixed copy for later comparison.

#### Technology inventory

Open **Technology** to search the inventory. Filter by category or
verification state and sort by criticality or lifecycle to prioritize review.

#### Sales Notes

Add a note to capture discovery findings, meeting details or risks.
Search the text or filter by category to find and edit a previous note.

#### Account Brief

Open **Brief** to preview the customer summary. Choose **Download Markdown**
or **Download PDF** to export a copy if you have export access.

#### Third-Party Services

Record engagements with consultants, integrators and managed service
providers. Search the list or filter by status and category to see which
services are active.

#### Forecasting

Choose a timeline and select **Generate Projection**. Compare the projected
speed and value with current levels and review the factors behind the forecast.

#### Bulk Score

Select eligible use cases individually or use **Select All** to score them
together. Cases that cannot be scored by AI are unavailable for selection.

#### Evaluations

Choose an audience persona, review the preview for gaps in customer
knowledge and select **Generate Evaluation**. Select a previous evaluation
to read it again.

#### Departments

Review the customer's departments. Add a department, rename an existing
one or confirm deletion of a department you no longer need.

### 4.4 Deep ingest

![Deep ingest panel](screenshots/15-deep-ingest.png)

*Fig. 6 — The Deep ingest panel (Intelligence group), awaiting evidence.*

Deep ingest turns pasted research into structured customer knowledge. Open
a customer, go to **Intelligence → Deep Ingest**, and paste the evidence you
have — call notes, discovery summaries, org-chart fragments. Add an optional
source reference (a document id, a ticket, a URL) so the run is traceable.
**Normalize & apply** opens a confirmation dialog first: the endpoint
normalizes *and* applies in one request, so the confirmation is the review
gate, and the report that follows is the record of what happened.

- **Who:** admins and sales managers with edit rights on the customer.
  Everyone else sees a notice that the feature is unavailable to them.
- **What comes back:** contacts (name, title, email, phone, department),
  technologies (vendor, category, version, deployment model, quantity), and
  profile facts (headcount, annual revenue, revenue band, industry,
  headquarters) — each scored and ranked by the configured AI service.
- **Evidence-bound:** a value is applied only when the evidence states it
  verbatim; a vendor is kept only when the evidence names it next to an
  explicit cue ("provided by …"); numbers must carry their unit and
  currency, and ranges are rejected. Unsupported items are skipped with the
  reason shown, and *suggested* items are kept for a human — never applied
  as fact.
- **Existing data wins:** ingested values fill empty fields or match
  existing records; what is already recorded is never overwritten.
- **The report:** totals plus one card per item — outcome (Applied /
  Skipped / Suggested), score, rank, provenance (Verified / Inferred /
  Needs confirmation), confidence, the normalized values, and the verbatim
  evidence quote behind the decision.
- **Where results land:** contacts under Relationships, technologies in the
  Technology inventory, profile facts on the customer record. The raw
  evidence is stored as a knowledge document on the customer, so every run
  is auditable after the fact.
- **Limits:** up to 60,000 characters of evidence — the counter under the
  box shows the exact budget. The model's response is validated strictly; a
  malformed response is retried once with a repair hint, then reported as
  an error.

Deep link: `?view=customers&customer_id=<n>&area=deep-ingest` opens the panel
for a customer directly.

> Deep ingest runs on the configured AI service (Admin → Application
> Settings → AI service). When the endpoint, model, or key is missing — or
> the call fails — the run is refused with 503 and nothing is written.

---

## 5. Assessments and scoring

Assessments are the core loop: capture a customer's AI/technology use case,
get it scored, review the score, and (as an admin) govern how dimensions
contribute.

### 5.1 The assessment list

![Assessment list](screenshots/05-assessment-list.png)

*Fig. 7 — The assessment list.*

- Lists use cases with their current state; grouped by customer.
- Filter, sort, paginate.
- Selecting an item opens the use-case detail.

In **Value → Assessments**, each round row has a **Review round** action.
It opens **Use Cases** filtered to that round. Select **Show all rounds**
to clear the filter.

### 5.2 Create / edit a use case

- Fill the title, description, customer, department, timeline and goal.
- A use case cannot be created without a title.
- The create view canonicalizes to a deep link; refresh restores the selection.

### 5.3 Scoring

![Use-case detail](screenshots/06-use-case-detail.png)

*Fig. 8 — A use-case detail page (Retail Waste Reduction).*

- A use case has two numbers you should not confuse:
  - **Overall readiness score** — the AI-provided holistic field, set by the
    scoring service; it is *not* the sum of the dimension weights.
  - **Dimension scores** — a table of dimensions (weighted), with weights from
    the scoring configuration. The weighted column sums to something
    different from the overall score by design (the overall field is holistic);
    the UI states this explicitly.
- Scoring breakdown shows the dimensions, their weights (must be a fraction
  in (0, 1]) and their per-dimension readiness.
- Score review: a human can approve / reject / request changes in use-case
  detail, and the review history shows the decisions.

### 5.4 Admin scoring configuration

Admins configure scoring dimension weights:

- Existing versions are read-only once approved; you create a new version via
  a form.
- Each dimension has a name and a weight in (0, 1] — outside that range the
  form is rejected.
- Creating a version with the same name as an existing one in the same version
  is rejected (409).
- Approving a version that has no scores is not allowed (clear error).
- The admin can approve / reject / request changes and the use-case detail
  refreshes after the action.

---

## 6. Portfolio Analytics

Four portfolio-grade views, grouped under **Portfolio Analytics** in the sidebar:

- **Impact Matrix** — multi-dimension impact per customer/account.
- **Department Comparison** — department-level rollups.
- **Readiness Insights** — trends and correlation analysis, opened either as
  `analytics-correlation` or the `analytics-trends` alias (same dashboard,
  section-aware headers and content). It includes a score–impact correlation
  panel (Pearson r, R², mean score and mean estimated impact with the sample
  size and an interpretation caveat; empty state until use cases are scored).
- **Business Impact** — business-level impact story.

Each view has one `<h1>`, a tab title of `<Label> · S-A-I-L`, and the
section-aware PageHeader. Exporting happens via the Export view, not here.

## 7. Global Intelligence

### 7.1 Intelligence Import

Choose a source and select a file. Each pane submits the import directly
when you click the import button. There is no separate mapping preview or
confirmation step.

Each source keeps an unsubmitted draft in this tab's session storage
(`sessionStorage`). When you refresh or navigate away and return, the
selected file and, for VMware imports, the target customer are restored.
Files over 3 MB stay in memory only and must be reselected after a refresh.
**Discard** clears the saved draft as well as the current selection.
Drafts are private to your account and cleared when you sign out.

- **Vendor/Distributor Provided**
  - **Pipeline report** (`.csv`) — upload the report and review customer
    matches in the import details.
  - **Opportunity report** (`.xlsx`) — import the workbook, then select
    **Review unmatched rows** to check gaps.
- **Customer Provided Accepted Imports**
  - **Infrastructure inventory** (`.xlsx`, `.xlsm`) — select the target
    customer before submitting the workbook.
- **Rep Provided**
  - **Rep intelligence** (`.csv`) — download the template if needed, then
    upload the completed file.
- **ERP exports**
  - **ERP ledger** (`.csv`, `.xlsx`) — upload the ledger. You can rerun
    customer matching from the import details.

### 7.2 Collaboration (Comments)

- Open **Comments** in the sidebar to see a cross-account inbox of use-case
  threads across all customers you can access. Select a thread to open it.
- Search the inbox by use-case text or filter by customer; threads page 50
  at a time with **Load more**, and the count above the list shows how many
  are loaded.
- Add a comment, reply, and see the thread's messages in reverse order.
- Comments are per customer — non-admins only see threads they have
  access to.

### 7.3 Notifications

![Notifications](screenshots/08-notifications.png)

*Fig. 9 — The Notifications view (empty state).*

- A notification bell in the header (opens a portal panel; Escape and real
  mousedown-outside close it).
- The Notifications view lists items with filters and an empty state ("All
  caught up").

### 7.4 Export

![Export page](screenshots/07-export.png)

*Fig. 10 — The Export flow (customer selection + output format).*

Exports are computed **from a chosen customer + assessment round**, never
from ad-hoc selections.

- Pick a customer and a round from the selector; formats are PDF, Excel, CSV.
- The PDF shows the formatted report for that round's use cases; Excel is a
  multi-sheet workbook; CSV is the round's use cases.
- The Export flow is the only export surface — the legacy "Export PDF"
  sidebar entry opens the same flow pre-focused on PDF.
- Formulas in exported cells are neutralized (cells beginning with `=`, `+`,
  `-`, `@` are prefixed with an apostrophe) so spreadsheet apps cannot execute
  them.

---

## 8. Settings

### 8.1 Appearance

![Settings — Appearance](screenshots/13-settings.png)

*Fig. 11 — Settings, Appearance tab.*

- Theme: **Light** or **Dark** (system is not an option — pick one).
- Font size: **Small / Medium / Large**.
- Compact mode: density tokens drive spacing; compact mode is also remembered.

- **Save appearance** applies and stores the preferences against your account.
- **Reset appearance** restores the defaults (and warns via a confirm dialog).
- Compact mode shows a short confirmation that reverts if you do not scroll in
  under 10 seconds (the reset is a safety net).

### 8.2 Account

- Read-only profile (name, role, email, department).
- Change password — current password, new password, confirm.
  - New password must meet the server policy (≥ 12 characters).
  - Mismatch and weak passwords are blocked by the form.

### 8.3 About

- About panel shows the product name, version, and repository link.

---

## 9. Admin

Admin privileges are required for the whole Admin section. Non-admins cannot
reach any of it; non-admins with `ps_admin` role may still see the Global
Admin dashboard's third-party services section only.

### 9.1 Pending Approvals

Users who requested access wait to be approved / rejected here.

- **All users** tab lists every user; you can add, edit, or reset a password
  (admin-only reset; self-service change is in Settings).
- Pending users can approve / reject; creating a pending user with the same
  username as an existing account is rejected.
- The admin table is horizontally contained and scrolls inside its own
  container.

### 9.2 Application Settings

Slack and Teams integrations:

- Toggle the integration; enter credentials (webhook URL / channel).
- **Test Connection** sends a real outbound test message — expect a visible
  success banner on Slack/Teams (and a failure notice otherwise).
- Changes apply to the running application; the About panel shows the active
  integrations.

### 9.3 Global Admin Dashboard

- Global Totals (customers, portfolio impact), Customer Portfolio (per-customer
  table), Users statistics, Third-party Services (vendors + fees), app health.
- Each view has a single `<h1>Global Admin Dashboard</h1>` and a matching tab
  title.

### 9.4 Customer Ownership

- Per-customer owner listing with role; admins can open a customer's detail
  directly from the row.

---

## 10. Accounts and sessions

- Logout from the sidebar user chip button; the httpOnly cookie is cleared and
  the SPA returns to the login view.
- Cookie lifetime = token lifetime (8 h default; `SAIL_TOKEN_EXPIRE_MINUTES`).
  On a page reload the cookie carries the session.
- Appearance preferences (theme/font size/compact) are per-account and sync
  across devices.
- The SPA never stores the session token in localStorage — only advisory UI
  hints (username, roles), which are advisory and never authorize anything.
- API clients use the body token; CORS is disabled by default, so browsers do
  not call the API cross-origin.

---

## 11. Keyboard, accessibility, and screen reader notes

- Every page lands on a single `<h1>` and a `<Label> · S-A-I-L` tab title.
- Skip link — focusable "Skip to main content" link at the top of the screen;
  the rest of the app has a focus ring that does not clip.
- Dialogs (edit, reset password, ConfirmDialog) trap focus inside them, close
  on Escape, and return focus to the triggering control.
- Notification bell: opens and closes on click, Escape, and real outside
  mousedown (synthetic dispatches do not reproduce this in automated tests).
- Tables that exceed the viewport scroll horizontally inside their container
  with a visible fade and `tabIndex=0`.
- Reduced-motion preference is respected (no animated transitions).

---

## 12. Troubleshooting

- **429 — Rate limit exceeded** — the error says how long to wait (e.g.
  "try again in about 5 minutes"). Login is limited by authentication
  *failures* (not successes); keep the browser session tab open.
- **Unknown view id** — the app shows a neutral "Select a section" screen,
  not an error. Use a valid sidebar path.
- **409 — duplicate user** — the username already exists; use another or reset.
- **Export failed / no round selected** — verify the customer and round, then
  retry; the Export page is the only surface that produces files.
- **403 Access denied** — you are not admin; the admin surface is gated on the
  server side.
- **Deep ingest — "The application LLM is not configured" (503)** — the AI
  service is not set up or the call failed; an admin checks Application
  Settings → AI service. If a run ends with a dropped connection or a 5xx,
  the ingest *may* still have been applied — check the customer's Knowledge
  before retrying.
- **Loading long** — most surfaces have a skeleton; if content does not appear
  in roughly 30 seconds and a console error is visible, check your network
  and the server logs.

---

## 13. What this release deliberately does not do

- No Jira, no team-ops (membership grant/ownership transfer), no admin
  project config, no technology dependency CRUD — API-only, no UI surface
  (the API remains available for integrators).
- No sandbox / demo accounts in production — the demo seed is disabled on
  fresh production databases unless you run `python -m backend.seed --csv` or
  `--admin-only`.
- No multi-tenancy — single-tenant per deployment.

---

## 14. Getting the most out of S-A-I-L

- Use the deep links (`?customer_id=`, `?view=`) to build bookmarks and
  dashboards your team can share.
- In the Export flow, attach the round to a customer — the export is
  round-scoped; ad-hoc selections are not supported by design.
- Use the Dashboard "My View" toggle to scope to your team or see the whole
  portfolio (admins only).
- For keyboard-heavy navigation, tab through the sidebar top-down: it lands
  on the section roots as real buttons.
