# Glossary

One page of product terms for the customer workspace. UI labels follow the
canonical term in **bold**. Renames change labels only: `?area=` values, API
parameters and data keys never change (they are a URL and data contract).

## Entities

- **Customer** — an organization you sell to, with its own workspace. This is
  the canonical term in navigation, buttons and headings ("My Customers",
  "New Customer").
- **Prospect** — a customer that is not yet confirmed: created provisionally by
  a rep and waiting for an administrator to confirm or reassign the owner. A
  prospect is a *state* of a customer, not a separate entity.
- *Account* — not a separate concept. It stays only inside established feature
  names that describe work on one customer (Account Strategy, Account Brief,
  account timeline). New UI copy says "customer".

  *Drift resolved:* Customer vs Account vs Prospect. **Customer** won because it
  already names the list, the record type and the create flow; renaming the
  feature names that use "Account" would cost more than it would clarify.

## Workspace groups

The workspace has six groups, in this order:

1. **Overview** — the summary landing page.
2. **Relationships** — the people and interactions: Contacts, Activities, Tasks, Timeline.
3. **Pipeline** (was "Sales") — revenue in motion: Deals, Opportunities, Partner
   Pipeline, Vendor Intelligence, Account Strategy.
4. **Intelligence** — what we know about the customer: Summary (the intelligence
   constellation), Technology, Knowledge, Deep Ingest, Sales Notes, Brief,
   Third-Party Services.
5. **Value** (was "Discovery & Value") — proving value: Assessments, Use Cases,
   Analytics, Business Impact, Forecasting, Export, Bulk Score, Evaluations.
6. **Team** — Team, Departments.

## Terms

- **Saved View** — a named set of filters and sort options you can reapply
  from **Views** on the same list.
- **Worklist** — the dashboard's **My Work** list of open tasks, renewals,
  closing deals and upcoming or overdue reviews.
- **QBR** — quarterly business review. Record one in **Activities** and
  check **Timeline** for the next due date.
- **Pipeline stage class** — the outcome category of a deal stage
  (`open`, `won` or `lost`). When deactivating a stage still in use, choose
  an active **Replacement** in the same class for its deals.
- **Assessment round** — one assessment cycle for a customer. **Review round**
  filters **Use Cases** to that cycle. **Show all rounds** clears the filter.
- **Ownership review** — the administrator's review of the prospect queue
  to confirm the provisional owner or reassign the customer.
- **Assessment** — a discovery round that scores or tracks a set of use cases
  for a customer. The Value group's first section is labeled **Assessments**
  (was "Summary").

  *Drift resolved:* Discovery & Value vs Assessments. "Discovery & Value" named
  a group, "Assessments" named the work inside it, and "Summary" clashed with
  the Intelligence Summary. The group is now **Value** and the section is
  **Assessments**.
- **Use Case** — a candidate initiative inside an assessment.
- **Deal** — a committed opportunity record that a rep owns and moves through stages.
- **Opportunity** — an opening the product suggests from customer signals (gaps,
  renewals, risks) that has not become a deal yet. The section that lists them
  is labeled **Opportunities** (was "Attention").

  *Drift resolved:* Attention vs Opportunities. The area id
  (`sales-opportunities`) and the component (`OpportunitiesPanel`) already say
  "Opportunities", and "Attention" describes urgency, not a thing. The panel
  heading was renamed to "Opportunities" with this change (W2).
- **Partner Pipeline** — deals registered or co-sold with partners, read from
  the partner pipeline source.
- **Vendor Intelligence** — the customer's installed vendor footprint, read from
  imported virtualization inventories (the panel is headed "Infrastructure footprint"), used to spot displacement and renewal openings.

  *Drift resolved:* Partner Pipeline vs Vendor Intelligence. These are two
  different things, not synonyms: Partner Pipeline is *deals* (who we sell
  with), Vendor Intelligence is *installed base* (what the customer runs). Both
  labels stay, and these definitions keep them apart.
- **Evaluation** — a persona-driven write-up that tests a value case. It moved to
  **Value** because it builds on assessments, not pipeline.
- **Brief** — a generated one-page summary of the customer. It sits under **Intelligence**.
- **Deep ingest** — the Intelligence area that normalizes pasted research
  evidence into customer knowledge with the configured AI service.
  Application is evidence-bound: values must be quoted verbatim from the
  submitted evidence, vendors are kept only when the evidence names them,
  and *suggested* items are kept for review, never applied. Each run ends
  with a report of applied / skipped / suggested items, and the raw
  evidence is stored as a knowledge document on the customer.

## Area id → group mapping

The area ids did not change. `detail` (an open use case) is a transient
section of Value, and `overview` is the Overview group itself. The full map is
in `frontend/src/lib/workspaceGroups.ts`, which also holds `LEGACY_AREA_ALIASES`
(currently empty, because no id has been renamed).
