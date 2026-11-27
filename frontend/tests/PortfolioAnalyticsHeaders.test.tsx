import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ImpactMatrix } from '../src/components/ImpactMatrix';
import { DeptComparison } from '../src/components/DeptComparison';
import { AnalyticsDashboard } from '../src/components/AnalyticsDashboard';
import { BusinessImpact } from '../src/pages/BusinessImpact';

vi.mock('../src/lib/api', () => ({ api: new Proxy({}, { get: (_target, prop) => async () => {
  if (prop === 'aggregateStats') return { impact_summary: { total_savings: 0, total_revenue: 0, total_impact: 0 } };
  if (prop === 'impactMatrix') return { points: [], quadrants: {} };
  if (prop === 'deptComparison') return { departments: [] };
  return [];
} }) }));
afterEach(cleanup);

const surfaces = [
  ['Impact Matrix', ImpactMatrix],
  ['Department Comparison', DeptComparison],
  ['Readiness Insights', AnalyticsDashboard],
] as const;

it.each(surfaces)('%s owns one heading/title through loading and empty states', async (label, Component) => {
  document.title = 'Previous surface';
  const onBack = vi.fn();
  const { unmount } = render(<Component onBack={onBack} />);
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(label);
  expect(document.title).toBe(`${label} · S-A-I-L`);
  fireEvent.click(screen.getByRole('button', { name: 'Back to analytics' }));
  expect(onBack).toHaveBeenCalledOnce();
  await act(async () => {});
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  expect(document.title).toBe(`${label} · S-A-I-L`);
  unmount();
  expect(document.title).toBe('Previous surface');
});

it.each(surfaces)('%s defers heading/title for both workspace props', async (_label, Component) => {
  for (const props of [{ embedded: true }, { inWorkspace: true }]) {
    document.title = 'Workspace · S-A-I-L';
    const { unmount } = render(<Component {...props} />);
    await act(async () => {});
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(document.title).toBe('Workspace · S-A-I-L');
    unmount();
    expect(document.title).toBe('Workspace · S-A-I-L');
  }
});

it('BusinessImpact real embedded children preserve the workspace heading and title', async () => {
  document.title = 'Workspace · S-A-I-L';
  const { unmount } = render(<MemoryRouter><BusinessImpact embedded customer={{ id: 7, name: 'Synthetic account' }} /></MemoryRouter>);
  await act(async () => {});
  expect(screen.getByText('No scored use cases with impact data to display.')).toBeTruthy();
  expect(screen.getByRole('heading', { name: /Readiness Insights/ })).toBeTruthy();
  expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
  expect(document.title).toBe('Workspace · S-A-I-L');
  unmount();
  expect(document.title).toBe('Workspace · S-A-I-L');
});
