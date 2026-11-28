/**
 * TechnologyInventory optional EOL fields (end_of_support_date +
 * eol_source). Same mocking pattern as TechnologyInventory.test.tsx
 * (vi.hoisted + vi.mock factory). Synthetic fixtures only.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { TechnologyInventory } from '../src/components/TechnologyInventory';

afterEach(() => cleanup());

const ts = '2026-08-01T00:00:00Z';
const base = {
  customer_id: 5, category: 'software', version_edition: null, deployment_model: null, quantity: null,
  footprint: null, purpose: null, lifecycle_state: 'eol_announced', support_state: null, business_criticality: 'high',
  source: null, date_observed: null, verification_state: 'unverified', confidence: null, notes: null,
  created_at: ts, updated_at: ts,
};
const mockTech = [
  { ...base, id: 1, name: 'Synthetic DB', vendor: 'Synthetic Vendor', end_of_support_date: '2027-03-31', eol_source: 'vendor lifecycle page' },
  { ...base, id: 2, name: 'Synthetic Queue', vendor: null, end_of_support_date: null, eol_source: null },
  { ...base, id: 3, name: 'Synthetic Cache', vendor: null },
];

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    listCustomerTechnology: vi.fn(),
    createTechnology: vi.fn(),
    updateTechnology: vi.fn(),
    deleteTechnology: vi.fn(),
  },
}));

vi.mock('../src/lib/api', () => ({
  api: apiMock,
  getAuthUsername: () => 'admin',
  getAuthIsAdmin: () => true,
  getAuthSalesRole: () => null,
}));


describe('TechnologyInventory EOL fields', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMock.listCustomerTechnology.mockResolvedValue(mockTech);
    apiMock.createTechnology.mockResolvedValue(mockTech[0]);
    apiMock.updateTechnology.mockResolvedValue(mockTech[0]);
    apiMock.deleteTechnology.mockResolvedValue(undefined);
  });

  it('row shows the EOL line when present and nothing extra when absent', async () => {
    render(<TechnologyInventory customerId={5} userRole="member" allowWrite={true} />);
    await screen.findByText('Synthetic DB');
    expect(screen.getByTestId('tech-eol-1').textContent).toBe('EOL Mar 31, 2027 · vendor lifecycle page');
    expect(screen.queryByTestId('tech-eol-2')).toBeNull();
    expect(screen.queryByTestId('tech-eol-3')).toBeNull();
  });

});
