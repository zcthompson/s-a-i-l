import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AnalyticsDashboard } from '../src/components/AnalyticsDashboard';
import { CommentThread } from '../src/components/CommentThread';
import { DealPromotion } from '../src/components/DealPromotion';
import { DealsPanel } from '../src/components/DealsPanel';
import { dismissToast } from '../src/components/kit';
import type { AIPrediction, Comment } from '../src/types/use_case';
import type { Deal, PipelineStage } from '../src/types/deals';

const { mockApi } = vi.hoisted(() => ({
  mockApi: {
    listDeals: vi.fn(), listPipelineStages: vi.fn(), createDeal: vi.fn(), deleteDeal: vi.fn(), promoteDeal: vi.fn(),
    getComments: vi.fn(), deleteComment: vi.fn(), getMyCustomers: vi.fn(), list: vi.fn(), savedPredictions: vi.fn(), deletePrediction: vi.fn(),
  },
}));
vi.mock('../src/lib/api', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/lib/api')>();
  return { ...actual, api: { ...actual.api, ...mockApi }, getAuthUsername: () => 'example' };
});

const stage: PipelineStage = {
  id: 1, key: 'discovery', label: 'Discovery', stage_class: 'open', position: 10, active: true, default_probability: null,
};
const deal: Deal = {
  id: 4, customer_id: 1, name: 'Example renewal', owner_user_id: null, owner_name: null, stage,
  stage_id: 1, probability: null, suggested_probability: null, close_date: null, amount: null,
  amount_minor: null, currency: 'USD', amount_basis: null, deal_type: 'renewal', next_step: null,
  next_step_date: null, closed_reason: null, closed_at: null, source_type: null, source_id: null,
  source_key: null, created_by: 'example', created_at: null, updated_at: null, version: 2,
  contacts: [], task_ids: [], activity_ids: [], note_ids: [], technology_ids: [],
};

beforeEach(() => {
  vi.resetAllMocks();
  mockApi.listPipelineStages.mockResolvedValue([stage]);
  mockApi.listDeals.mockResolvedValue([]);
});
afterEach(() => {
  act(() => dismissToast());
  cleanup();
});

it('shows a deal loading skeleton, retries in place, and opens creation from the empty state', async () => {
  mockApi.listDeals.mockRejectedValueOnce(new Error('Deals temporarily unavailable'));
  render(<DealsPanel customerId={1} userRole="owner" />);

  const loading = screen.getByRole('status', { name: 'Loading deals' });
  expect(loading.querySelector('[data-ui="kit-table-skeleton"]')).toBeTruthy();
  expect(screen.queryByTestId('deals-empty')).toBeNull();

  const error = await screen.findByRole('alert');
  expect(error.textContent).toContain('Deals temporarily unavailable');
  expect(screen.queryByTestId('deals-empty')).toBeNull();
  fireEvent.click(within(error).getByRole('button', { name: 'Retry deals' }));

  const empty = await screen.findByTestId('deals-empty');
  fireEvent.click(within(empty).getByRole('button', { name: 'Add first deal' }));
  expect(screen.getByLabelText('Deal name')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(mockApi.listDeals).toHaveBeenCalledTimes(2);
});

it('announces successful deal creation', async () => {
  mockApi.createDeal.mockResolvedValue(deal);
  render(<DealsPanel customerId={1} userRole="owner" />);

  fireEvent.click(await screen.findByRole('button', { name: 'Add first deal' }));
  fireEvent.change(screen.getByLabelText('Deal name'), { target: { value: deal.name } });
  fireEvent.click(screen.getByRole('button', { name: 'Create deal' }));

  expect(await screen.findByText('Deal created.')).toBeTruthy();
  expect(mockApi.createDeal).toHaveBeenCalledOnce();
});

it('requires confirmation to delete a deal and uses the displayed version', async () => {
  mockApi.listDeals.mockResolvedValueOnce([deal]);
  mockApi.deleteDeal.mockResolvedValue(undefined);
  render(<DealsPanel customerId={1} userRole="owner" />);

  const deleteButton = await screen.findByRole('button', { name: 'Delete', exact: true });
  fireEvent.click(deleteButton);
  const dialog = screen.getByRole('dialog', { name: 'Delete deal?' });
  expect(dialog.textContent).toContain('permanently deleted');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  expect(mockApi.deleteDeal).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();

  fireEvent.click(deleteButton);
  const confirm = within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete deal' });
  expect(confirm.getAttribute('data-variant')).toBe('danger');
  fireEvent.click(confirm);

  expect(await screen.findByText('Deal deleted.')).toBeTruthy();
  expect(mockApi.deleteDeal).toHaveBeenCalledExactlyOnceWith(deal.id, deal.version);
  await screen.findByTestId('deals-empty');
});

it('requires confirmation before creating a deal from evidence', async () => {
  mockApi.promoteDeal.mockResolvedValue({ created: true, deal });
  const onOpen = vi.fn();
  render(<DealPromotion customerId={1} attentionId="example-evidence" allowed onOpen={onOpen} />);

  const promote = screen.getByRole('button', { name: 'Create a deal?' });
  fireEvent.click(promote);
  const dialog = screen.getByRole('dialog', { name: 'Create linked deal?' });
  expect(dialog.textContent).toContain('Vendor amounts will remain separate.');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  expect(mockApi.promoteDeal).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();

  fireEvent.click(promote);
  const confirm = within(screen.getByRole('dialog')).getByRole('button', { name: 'Create linked deal' });
  expect(confirm.getAttribute('data-variant')).toBe('primary');
  fireEvent.click(confirm);

  expect(await screen.findByRole('button', { name: 'Open linked deal #4' })).toBeTruthy();
  expect(mockApi.promoteDeal).toHaveBeenCalledExactlyOnceWith(1, { attention_id: 'example-evidence' });
  expect(onOpen).toHaveBeenCalledExactlyOnceWith(4);
});


it('deletes a comment only after confirmation', async () => {
  const comment: Comment = {
    id: 8, use_case_id: 1, user_name: 'example', content: 'Example comment',
    created_at: '2026-04-01T00:00:00Z', updated_at: '2026-04-01T00:00:00Z',
  };
  mockApi.getComments.mockResolvedValueOnce([comment]).mockResolvedValue([]);
  mockApi.deleteComment.mockResolvedValue(undefined);
  render(<CommentThread useCaseId={1} />);

  const remove = await screen.findByRole('button', { name: 'Delete comment by example' });
  fireEvent.click(remove);
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete comment?' })).getByRole('button', { name: 'Cancel' }));
  expect(mockApi.deleteComment).not.toHaveBeenCalled();
  expect(screen.getByText(comment.content)).toBeTruthy();

  fireEvent.click(remove);
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete comment' }));
  await screen.findByText('Comment deleted.');
  expect(mockApi.deleteComment).toHaveBeenCalledExactlyOnceWith(comment.id);
  await screen.findByText('No comments yet.');
});

it('deletes a saved prediction only after confirmation', async () => {
  const prediction: AIPrediction = {
    id: 5, use_case_id: 1, use_case_title: 'Example analysis', customer_id: 1, horizon_days: 30,
    predicted_score: 70, score_change: 5, trend: 'improving', confidence: null, reasoning: null,
    model: null, created_by: null, created_at: null,
  };
  mockApi.getMyCustomers.mockResolvedValue([{ customer_id: 1, role: 'owner' }]);
  mockApi.list.mockResolvedValue([]);
  mockApi.savedPredictions.mockResolvedValue([prediction]);
  mockApi.deletePrediction.mockResolvedValue(undefined);
  render(<AnalyticsDashboard section="predictions" selectedCustomerId={1} embedded />);

  const actions = await screen.findByRole('button', { name: 'Actions for prediction Example analysis' });
  fireEvent.click(actions);
  fireEvent.click(screen.getByRole('menuitem', { name: 'Delete prediction' }));
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Delete prediction?' })).getByRole('button', { name: 'Cancel' }));
  expect(mockApi.deletePrediction).not.toHaveBeenCalled();
  expect(screen.getByText('Example analysis')).toBeTruthy();

  fireEvent.click(actions);
  fireEvent.click(screen.getByRole('menuitem', { name: 'Delete prediction' }));
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete prediction' }));
  await screen.findByText('Prediction deleted.');
  expect(mockApi.deletePrediction).toHaveBeenCalledExactlyOnceWith(prediction.id);
  expect(screen.queryByText('Example analysis')).toBeNull();
});
