/** EN7: score–impact correlation section (GET /api/analytics/correlations/). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const { apiMock } = vi.hoisted(() => ({ apiMock: { getCorrelations: vi.fn() } }));
vi.mock('../src/lib/api', () => ({ api: apiMock }));
import { ScoreImpactCorrelation } from '../src/components/ScoreImpactCorrelation';
afterEach(cleanup);

describe('ScoreImpactCorrelation', () => {
  it('renders the coefficient, sample size and caveat, scoped to the customer', async () => {
    apiMock.getCorrelations.mockResolvedValue({ correlation: 0.512, r_squared: 0.262, sample_size: 14, mean_score: 61.2, mean_impact: 125000, interpretation: 'Moderate positive correlation' });
    render(<ScoreImpactCorrelation customerId={9} />);
    expect(await screen.findByText('0.512')).toBeTruthy();
    expect(apiMock.getCorrelations).toHaveBeenCalledWith(9);
    expect(screen.getByText('Moderate positive correlation')).toBeTruthy();
    expect(screen.getByText(/n = 14 scored use cases/)).toBeTruthy();
    expect(screen.getByText(/correlation is not causation/i)).toBeTruthy();
  });
  it('shows the empty state for the error marker', async () => {
    apiMock.getCorrelations.mockResolvedValue({ error: 'No scored use cases available' });
    render(<ScoreImpactCorrelation customerId={null} />);
    expect(await screen.findByText('No scored use cases to correlate.')).toBeTruthy();
  });
});
