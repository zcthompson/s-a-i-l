// Customer workspace information architecture (UX-21 / UX-22).
// Pure data + helpers: no React, no DOM. Area ids are a URL contract
// (?area=) and NEVER change here — only group membership, order and labels.
// Canonical labels follow docs/GLOSSARY.md.

export type WorkspaceArea = { id: string; label: string };
export type WorkspaceGroup = { id: string; label: string; areas: WorkspaceArea[] };

// Group ids are internal (never written to the URL); 'sales' and
// 'assessments' keep their historical ids so in-code references stay stable.
export const WORKSPACE_GROUPS: readonly WorkspaceGroup[] = [
  { id: 'overview', label: 'Overview', areas: [] },
  {
    id: 'relationships', label: 'Relationships', areas: [
      { id: 'contacts', label: 'Contacts' },
      { id: 'activities', label: 'Activities' },
      { id: 'tasks', label: 'Tasks' },
      { id: 'account-timeline', label: 'Timeline' },
    ],
  },
  {
    id: 'sales', label: 'Pipeline', areas: [
      { id: 'sales-deals', label: 'Deals' },
      { id: 'sales-opportunities', label: 'Opportunities' },
      { id: 'sales-pipeline', label: 'Partner Pipeline' },
      { id: 'sales-vendor-intelligence', label: 'Vendor Intelligence' },
      { id: 'account-strategy', label: 'Account Strategy' },
    ],
  },
  {
    id: 'intelligence', label: 'Intelligence', areas: [
      { id: 'intelligence-summary', label: 'Summary' },
      { id: 'technology-inventory', label: 'Technology' },
      { id: 'customer-knowledge', label: 'Knowledge' },
      { id: 'deep-ingest', label: 'Deep Ingest' },
      { id: 'sales-notes', label: 'Sales Notes' },
      { id: 'account-brief', label: 'Brief' },
      { id: 'third-party-services', label: 'Third-Party Services' },
    ],
  },
  {
    id: 'assessments', label: 'Value', areas: [
      { id: 'assessments', label: 'Assessments' },
      { id: 'use-cases', label: 'Use Cases' },
      { id: 'analytics', label: 'Analytics' },
      { id: 'business-impact', label: 'Business Impact' },
      { id: 'business-impact-forecasting', label: 'Forecasting' },
      { id: 'export', label: 'Export' },
      { id: 'bulk-score', label: 'Bulk Score' },
      { id: 'sales-evaluations', label: 'Evaluations' },
    ],
  },
  {
    id: 'team', label: 'Team', areas: [
      { id: 'team', label: 'Team' },
      { id: 'departments', label: 'Departments' },
    ],
  },
];

// Transient areas: in the URL contract but not a rail item of their own.
// 'detail' (an open use case) is a transient secondary of Value.
const TRANSIENT_GROUP: Record<string, string> = { overview: 'overview', detail: 'assessments' };

// Legacy ?area= value → current id. Empty: no area id has been renamed.
// Add an entry here if one ever is, so old deep links / saved views resolve.
export const LEGACY_AREA_ALIASES: Readonly<Record<string, string>> = {};

export const AREA_IDS: readonly string[] = [
  'overview',
  ...WORKSPACE_GROUPS.flatMap(group => group.areas.map(area => area.id)),
  'detail',
];

const AREA_SET = new Set(AREA_IDS);

/** Resolve a raw ?area= value to a current area id, or null if unknown. */
export function resolveArea(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const id = LEGACY_AREA_ALIASES[raw] ?? raw;
  return AREA_SET.has(id) ? id : null;
}

/** The group id an area belongs to (unknown areas fall back to Overview). */
export function groupOf(areaId: string): string {
  if (TRANSIENT_GROUP[areaId]) return TRANSIENT_GROUP[areaId];
  return WORKSPACE_GROUPS.find(group => group.areas.some(area => area.id === areaId))?.id ?? 'overview';
}

export function groupById(groupId: string): WorkspaceGroup | undefined {
  return WORKSPACE_GROUPS.find(group => group.id === groupId);
}
