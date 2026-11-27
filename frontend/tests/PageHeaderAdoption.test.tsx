import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HomeDashboard } from '../src/pages/HomeDashboard';
import { AssessmentList } from '../src/pages/AssessmentList';
import { BusinessImpact } from '../src/pages/BusinessImpact';
import { ExportPage } from '../src/pages/ExportPage';
import { IntelligenceImport } from '../src/pages/IntelligenceImport';
import { NotificationsPage } from '../src/pages/NotificationsPage';
import { Settings } from '../src/pages/Settings';
import { NotFound } from '../src/pages/NotFound';

const { apiMock } = vi.hoisted(() => ({ apiMock: {
  list: vi.fn(async () => []), listCustomers: vi.fn(async () => []),
  getCustomersStats: vi.fn(async () => null),
  getPortfolioAccountImpact: vi.fn(async () => ({ customers: [], rollup: {}, total_impact: {} })),
  aggregateStats: vi.fn(async () => ({ impact_summary: { total_savings: 0, total_revenue: 0, total_impact: 0 } })),
  getNotifications: vi.fn(async () => []), listRedHatImports: vi.fn(async () => []),
} }));
vi.mock('../src/lib/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/lib/api')>()), api: apiMock,
}));
vi.mock('../src/lib/websocket', () => ({ ws: { subscribe: vi.fn(() => () => {}) } }));
vi.mock('../src/components/AdminConsole', () => ({ AdminConsole: () => null }));
vi.mock('../src/components/ImpactMatrix', () => ({ ImpactMatrix: () => null }));
vi.mock('../src/components/AnalyticsDashboard', () => ({ AnalyticsDashboard: () => null }));
vi.mock('../src/components/intelligence-import/RedHatPipelinePane', () => ({ RedHatPipelinePane: () => null }));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const pages = [
  ['Dashboard', <HomeDashboard onNavigate={() => {}} />],
  ['My Assessments', <AssessmentList onSelect={() => {}} onScore={() => {}} onEdit={() => {}} />],
  ['Business Impact Analysis', <BusinessImpact />],
  ['Business Impact — Synthetic account', <BusinessImpact customer={{ id: 1, name: 'Synthetic account' }} />],
  ['Export', <ExportPage />],
  ['Export — Excel', <ExportPage initialFormat="excel" />],
  ['Intelligence Import', <IntelligenceImport />],
  ['Notifications', <NotificationsPage onBack={() => {}} username="" />],
  ['Settings', <Settings />],
  ['Page not found', <NotFound path="missing" />],
] as const;

describe('page header adoption', () => {
  it.each(pages)('%s has one h1 and owns its document title until unmount', async (label, page) => {
    document.title = 'Previous surface';
    const { unmount } = render(<MemoryRouter>{page}</MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(label);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(document.title).toBe(`${label} · S-A-I-L`);
    await act(async () => {});
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(label);
    expect(document.title).toBe(`${label} · S-A-I-L`);
    unmount();
    expect(document.title).toBe('Previous surface');
  });

  it.each([{ embedded: true }, { inWorkspace: true }])('defers the workspace heading and title for %j', async (props) => {
    document.title = 'Workspace · S-A-I-L';
    const { unmount } = render(<MemoryRouter><BusinessImpact {...props} customer={{ id: 1, name: 'Synthetic account' }} /></MemoryRouter>);
    await act(async () => {});
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(document.title).toBe('Workspace · S-A-I-L');
    unmount();
    expect(document.title).toBe('Workspace · S-A-I-L');
  });
});
