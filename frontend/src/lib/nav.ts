// Shared navigation model — single source of truth for the sidebar tree,
// section-root resolution, view normalization, and view labels.
//
// Consumed by:
//   - Sidebar.tsx: nav tree, active-state detection, breadcrumb
//   - Home.tsx:    view state ↔ ?view= URL sync (seed, back/forward, deep links)
//
// Keeping this here (rather than duplicated in each component) means adding
// or renaming a nav entry requires touching exactly one file.

import { BarChart3, Bell, Building2, ClipboardList, Compass, Download, Home, Info, KeyRound, Lightbulb, LineChart, Link, MessageCircle, NotebookPen, Palette, Plus, Scale, Settings2, Shield, Square, Telescope, Upload, User, Users, type LucideIcon } from 'lucide-react';

// Recursive: a child may itself be a group with children (Global Intelligence
// ▸ Collaboration ▸ Comments).
export interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  children?: NavItem[];
}

/** @deprecated alias kept for existing imports; children are NavItems. */
export type NavChildItem = NavItem;

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'customers', label: 'Customers', icon: Building2, children: [
    { id: 'customers', label: 'My Customers', icon: ClipboardList },
    { id: 'customer-create', label: 'New Customer', icon: Plus },
  ]},
  { id: 'portfolio-analytics', label: 'Portfolio Analytics', icon: Telescope, children: [
    { id: 'analytics-matrix', label: 'Impact Matrix', icon: Square },
    { id: 'analytics-dept', label: 'Department Comparison', icon: Scale },
    { id: 'analytics-correlation', label: 'Readiness Insights', icon: Lightbulb },
    { id: 'business-impact', label: 'Business Impact', icon: LineChart },
  ]},
  { id: 'global-intelligence', label: 'Global Intelligence', icon: Compass, children: [
    { id: 'gi-import', label: 'Intelligence Import', icon: Download },
    { id: 'gi-collab', label: 'Collaboration', icon: MessageCircle, children: [
      { id: 'collab-comments', label: 'Comments', icon: NotebookPen },
      { id: 'collab-notifications', label: 'Notifications', icon: Bell },
    ]},
    { id: 'export', label: 'Export', icon: Upload },
  ]},
  { id: 'settings', label: 'Settings', icon: Settings2, children: [
    { id: 'settings-appearance', label: 'Appearance', icon: Palette },
    // UX-54: the Settings page's real tabs (Appearance / Account / About)
    // are listed here; the view ids alias the routed settings_tab.
    { id: 'settings-account', label: 'Account', icon: User },
    { id: 'settings-about', label: 'About', icon: Info },
  ]},
  { id: 'admin', label: 'Admin', icon: Shield, children: [
    { id: 'admin-pending', label: 'Pending Approvals', icon: ClipboardList },
    { id: 'admin-users', label: 'All Users', icon: Users },
    { id: 'admin-integrations', label: 'Application Settings', icon: Link },
    { id: 'admin-global', label: 'Global Admin Dashboard', icon: BarChart3 },
    { id: 'admin-ownership', label: 'Customer Ownership', icon: KeyRound },
  ]},
];

// Views that only render meaningful content when a use case is selected.
// Arriving at one of these with no selection (e.g. a shared ?view=detail
// link) lands on the assessment list instead of a dead-end page.
export const SELECTION_REQUIRED_VIEWS: ReadonlySet<string> = new Set([
  'detail',
  'scoring-dashboard',
  'scoring-drilldown',
]);

// Section roots that Home does not render directly: navigating to them
// lands on the section's first child.
const SECTION_FALLBACKS: Record<string, string> = {
  'portfolio-analytics': 'analytics-matrix',
  // Removed UX-20 duplicates; ?uc= still applies to the detail target.
  'export-excel': 'export',
  'assessment-bulk': 'assessment-list',
  'assessment-templates': 'assessment-list',
  'scoring-history': 'detail',
  'global-intelligence': 'gi-import',
  'gi-collab': 'collab-comments',
  // Legacy section id from the pre-Global-Intelligence nav (old deep links).
  collab: 'collab-comments',
  'my-dashboard': 'dashboard',
};

/** Map a section-root view id to a renderable view id. */
export function normalizeView(view: string): string {
  return SECTION_FALLBACKS[view] ?? view;
}

/** True when the view needs a selected use case to render. */
export function isSelectionRequiredView(view: string): boolean {
  return SELECTION_REQUIRED_VIEWS.has(view);
}

/** Find a nav node by id anywhere in the tree. */
export function findNavItem(id: string, items: NavItem[] = NAV_ITEMS): NavItem | null {
  for (const item of items) {
    if (item.id === id) return item;
    const hit = item.children ? findNavItem(id, item.children) : null;
    if (hit) return hit;
  }
  return null;
}

// Innermost group (a node with children) that contains the view as a
// descendant, walking the tree recursively. Child view ids may also share a
// child's prefix (e.g. 'admin-pending-x' under 'admin-pending').
function findSectionRoot(view: string, items: NavItem[]): string | null {
  for (const item of items) {
    if (!item.children) continue;
    const nested = findSectionRoot(view, item.children);
    if (nested) return nested;
    for (const child of item.children) {
      if (child.id === view || view.startsWith(child.id + '-')) return item.id;
    }
  }
  return null;
}

/** Parent section id for a view, or null when the view is outside sections.
 *  Returns the INNERMOST group containing the view
 *  (collab-comments → 'gi-collab'; export / gi-import → 'global-intelligence'). */
export function getSectionRoot(view: string): string | null {
  return findSectionRoot(view, NAV_ITEMS);
}

/** All group ids enclosing a view, outermost first (expand-on-arrival and
 *  active-state of every ancestor). */
export function getSectionPath(view: string): string[] {
  const walk = (items: NavItem[]): string[] | null => {
    for (const item of items) {
      if (!item.children) continue;
      const nested = walk(item.children);
      if (nested) return [item.id, ...nested];
      if (item.children.some(c => c.id === view || view.startsWith(c.id + '-'))) return [item.id];
    }
    return null;
  };
  return walk(NAV_ITEMS) ?? [];
}

/** First child id of a section — where breadcrumb-root and collapsed-rail
 *  clicks navigate. Leaf sections (no children) return their own id. A
 *  nested group resolves down to its first renderable leaf. */
export function firstChildOf(sectionId: string): string {
  const item = findNavItem(sectionId);
  return item ? firstLeafOf(item) : sectionId;
}

/** First renderable leaf under an item (the item's own id when it is a leaf).
 *  Operates on the given node so role-filtered copies (ps_admin's Admin)
 *  resolve against the children actually shown. */
export function firstLeafOf(item: NavItem): string {
  const first = item.children?.[0];
  return first ? firstLeafOf(first) : item.id;
}

/** Human label for a view id (breadcrumb / header). Unknown ids (typo'd or
 *  hand-edited URLs) get the generic fallback rather than an echoed id. */
const VIEW_LABELS: Record<string, string> = {
  'dashboard': 'Dashboard',
  'my-dashboard': 'Dashboard',
  'customers': 'My Customers',
  'customer-create': 'New Customer',
  'global-intelligence': 'Global Intelligence',
  'gi-import': 'Intelligence Import',
  'export': 'Export',
  'export-pdf': 'Export PDF',
  'export-excel': 'Export Excel',
  'collab-comments': 'Comments',
  'collab-notifications': 'Notifications',
  'settings': 'Settings',
  'settings-appearance': 'Appearance',
  'settings-account': 'Account',
  'settings-about': 'About',
  'admin': 'Admin',
  'admin-pending': 'Pending Approvals',
  'admin-users': 'All Users',
  'admin-integrations': 'Application Settings',
  'admin-global': 'Global Admin Dashboard',
  'admin-ownership': 'Customer Ownership',
  'assessment': 'Assessments',
  'assessment-list': 'Assessments',
  'assessment-create': 'New Assessment',
  'assessment-bulk': 'Bulk Scoring',
  'assessment-templates': 'Templates',
  'detail': 'Use Case Detail',
  'scoring-dashboard': 'Scoring Results',
  'scoring-history': 'Score History',
  'scoring-drilldown': 'Score Drill-Down',
  'portfolio-analytics': 'Portfolio Analytics',
  'analytics-matrix': 'Impact Matrix',
  'analytics-dept': 'Department Comparison',
  'analytics-correlation': 'Readiness Insights',
  'analytics-trends': 'Trends',
  'business-impact': 'Business Impact',
};

export function getViewLabel(view: string): string {
  if (VIEW_LABELS[view]) return VIEW_LABELS[view];
  // Bug hunt L-5: never echo an arbitrary view id into the h1 / document
  // title — unknown values (typo'd or hand-edited URLs) get the generic
  // fallback instead of "Bogus View Xyz".
  return 'Select a section';
}
