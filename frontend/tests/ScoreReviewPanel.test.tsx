import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ScoreReviewPanel } from '../src/components/ScoreReviewPanel';
import { dismissToast } from '../src/components/kit';

const { scoringMock } = vi.hoisted(() => ({
  scoringMock: { getHistory: vi.fn(), approve: vi.fn(), reject: vi.fn() },
}));
vi.mock('../src/lib/scoringApi', () => ({ scoringApi: scoringMock }));

const draft = {
  id: 11, use_case_id: 5, score: 72.5, scored_at: '2026-11-20T10:00:00', scored_by: 'analyst',
  is_manual: false, reasoning: 'Strong data foundation.', status: 'draft',
  dimension_scores: [{ name: 'Data Readiness', score: 80 }, { name: 'ROI Potential', score: 65 }],
};
const approved = { ...draft, id: 10, score: 60, status: 'approved', reasoning: null, dimension_scores: { 'Data Readiness': 55 } };

beforeEach(() => {
  Object.values(scoringMock).forEach((m) => m.mockReset());
});
afterEach(() => { cleanup(); dismissToast(); });

describe('ScoreReviewPanel', () => {
  it('shows a skeleton while loading, then the history list', async () => {
    let resolve: (v: unknown) => void = () => {};
    scoringMock.getHistory.mockReturnValue(new Promise((r) => { resolve = r; }));
    render(<ScoreReviewPanel useCaseId={5} isAdmin={false} />);
    expect(screen.getByRole('status', { name: 'Loading score history' })).toBeTruthy();
    resolve([draft, approved]);
    const list = await screen.findByRole('list', { name: 'Score history' });
    expect(within(list).getByText('72.5/100')).toBeTruthy();
    expect(within(list).getByText('Draft — awaiting review')).toBeTruthy();
    expect(within(list).getByText('Approved')).toBeTruthy();
    expect(screen.getAllByRole('list', { name: 'Dimension scores' })).toHaveLength(2);
    expect(scoringMock.getHistory).toHaveBeenCalledWith(5);
  });

  it('keeps reasoning collapsed until expanded', async () => {
    scoringMock.getHistory.mockResolvedValue([draft]);
    render(<ScoreReviewPanel useCaseId={5} isAdmin={false} />);
    const toggle = await screen.findByRole('button', { name: 'Show reasoning' });
    expect(screen.queryByText('Strong data foundation.')).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByText('Strong data foundation.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hide reasoning' }).getAttribute('aria-expanded')).toBe('true');
  });

  it('non-admin sees statuses but no approve/reject actions', async () => {
    scoringMock.getHistory.mockResolvedValue([draft]);
    render(<ScoreReviewPanel useCaseId={5} isAdmin={false} />);
    await screen.findByText('Draft — awaiting review');
    expect(screen.queryByRole('button', { name: /^Approve score/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Reject score/ })).toBeNull();
  });

  it('admin approves a draft: toast, refetch, onChanged', async () => {
    scoringMock.getHistory.mockResolvedValueOnce([draft, approved]).mockResolvedValueOnce([{ ...draft, status: 'approved' }, approved]);
    scoringMock.approve.mockResolvedValue({});
    const onChanged = vi.fn();
    render(<ScoreReviewPanel useCaseId={5} isAdmin onChanged={onChanged} />);
    // Only the draft entry carries actions.
    const approveButtons = await screen.findAllByRole('button', { name: /^Approve score/ });
    expect(approveButtons).toHaveLength(1);
    fireEvent.click(approveButtons[0]);
    await waitFor(() => expect(scoringMock.approve).toHaveBeenCalledWith(11));
    expect(await screen.findByText('Score 72.5 approved and applied to the use case.')).toBeTruthy();
    await waitFor(() => expect(scoringMock.getHistory).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('button', { name: /^Approve score/ })).toBeNull();
  });

  it('admin rejects through the confirm dialog (cancel first, then confirm)', async () => {
    scoringMock.getHistory.mockResolvedValueOnce([draft]).mockResolvedValueOnce([{ ...draft, status: 'rejected' }]);
    scoringMock.reject.mockResolvedValue({ message: 'Score 11 rejected', status: 'rejected', use_case_id: 5 });
    const onChanged = vi.fn();
    render(<ScoreReviewPanel useCaseId={5} isAdmin onChanged={onChanged} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Reject score/ }));
    let dialog = screen.getByRole('dialog', { name: 'Reject this draft score?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(scoringMock.reject).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /^Reject score/ }));
    dialog = screen.getByRole('dialog', { name: 'Reject this draft score?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Reject score' }));
    await waitFor(() => expect(scoringMock.reject).toHaveBeenCalledWith(11));
    expect(await screen.findByText('Score 72.5 rejected.')).toBeTruthy();
    expect(await screen.findByText('Rejected')).toBeTruthy();
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows an empty state when there is no history', async () => {
    scoringMock.getHistory.mockResolvedValue([]);
    render(<ScoreReviewPanel useCaseId={5} isAdmin />);
    expect(await screen.findByText('No score history yet')).toBeTruthy();
  });

  it('shows an inline error with a retry that refetches', async () => {
    scoringMock.getHistory.mockRejectedValueOnce(new Error('Use case not found')).mockResolvedValueOnce([draft]);
    render(<ScoreReviewPanel useCaseId={5} isAdmin={false} />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Use case not found');
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry loading score history' }));
    expect(await screen.findByText('72.5/100')).toBeTruthy();
    expect(scoringMock.getHistory).toHaveBeenCalledTimes(2);
  });
});
