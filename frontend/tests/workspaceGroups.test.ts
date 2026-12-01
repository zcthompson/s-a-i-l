import { describe, expect, it } from 'vitest';
import { AREA_IDS, LEGACY_AREA_ALIASES, WORKSPACE_GROUPS, groupOf, resolveArea } from '../src/lib/workspaceGroups';

// The 27 ?area= values persisted in URLs / saved views before UX-21.
const LEGACY_AREA_VALUES = [
  'overview', 'intelligence-summary', 'technology-inventory', 'customer-knowledge',
  'sales-notes', 'contacts', 'activities', 'tasks', 'account-brief',
  'third-party-services', 'assessments', 'bulk-score', 'use-cases', 'analytics',
  'business-impact', 'business-impact-forecasting', 'export', 'sales-opportunities',
  'sales-evaluations', 'account-strategy', 'team', 'departments', 'detail',
  'sales-pipeline', 'sales-vendor-intelligence', 'account-timeline', 'sales-deals',
];

describe('workspace groups (UX-21)', () => {
  it('orders the primary groups', () => {
    expect(WORKSPACE_GROUPS.map(g => g.label)).toEqual(['Overview', 'Relationships', 'Pipeline', 'Intelligence', 'Value', 'Team']);
  });

  it('places every area id in exactly one group', () => {
    expect(LEGACY_AREA_VALUES).toHaveLength(27);
    expect(new Set(AREA_IDS)).toEqual(new Set([...LEGACY_AREA_VALUES, 'deep-ingest']));
    const railIds = WORKSPACE_GROUPS.flatMap(g => g.areas.map(a => a.id));
    expect(new Set(railIds).size).toBe(railIds.length);
    for (const id of AREA_IDS) {
      const owners = WORKSPACE_GROUPS.filter(g => g.areas.some(a => a.id === id) || groupOf(id) === g.id);
      expect(owners.map(g => g.id), id).toEqual([groupOf(id)]);
    }
    expect(groupOf('overview')).toBe('overview');
    expect(groupOf('detail')).toBe('assessments');
  });

  it('maps the requested membership', () => {
    const rail = (label: string) => WORKSPACE_GROUPS.find(g => g.label === label)!.areas.map(a => a.id);
    expect(rail('Relationships')).toEqual(['contacts', 'activities', 'tasks', 'account-timeline']);
    expect(rail('Pipeline')).toEqual(['sales-deals', 'sales-opportunities', 'sales-pipeline', 'sales-vendor-intelligence', 'account-strategy']);
    expect(rail('Intelligence')).toEqual(['intelligence-summary', 'technology-inventory', 'customer-knowledge', 'deep-ingest', 'sales-notes', 'account-brief', 'third-party-services']);
    expect(rail('Value')).toEqual(['assessments', 'use-cases', 'analytics', 'business-impact', 'business-impact-forecasting', 'export', 'bulk-score', 'sales-evaluations']);
    expect(rail('Team')).toEqual(['team', 'departments']);
  });

  it('resolves every legacy ?area= value to itself (no id was renamed)', () => {
    expect(LEGACY_AREA_ALIASES).toEqual({});
    for (const id of LEGACY_AREA_VALUES) expect(resolveArea(id)).toBe(id);
    expect(resolveArea('sales')).toBeNull();
    expect(resolveArea('bogus')).toBeNull();
    expect(resolveArea(null)).toBeNull();
  });

  it('uses the glossary labels (docs/GLOSSARY.md)', () => {
    const label = (id: string) => WORKSPACE_GROUPS.flatMap(g => g.areas).find(a => a.id === id)?.label;
    expect(label('sales-opportunities')).toBe('Opportunities');
    expect(label('assessments')).toBe('Assessments');
    expect(label('sales-pipeline')).toBe('Partner Pipeline');
    expect(label('sales-vendor-intelligence')).toBe('Vendor Intelligence');
    const labels = WORKSPACE_GROUPS.flatMap(g => [g.label, ...g.areas.map(a => a.label)]);
    for (const retired of ['Attention', 'Discovery & Value', 'Sales']) expect(labels).not.toContain(retired);
  });
});
