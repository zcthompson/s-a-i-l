import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { mockApi } = vi.hoisted(() => ({ mockApi: { listPipelineStages: vi.fn(), createPipelineStage: vi.fn(), updatePipelineStage: vi.fn() } }));
vi.mock('../src/lib/api', () => ({ api: mockApi }));
vi.mock('../src/components/kit', async (orig) => ({ ...(await orig<object>()), toast: vi.fn() }));
import { PipelineStageSettings } from '../src/components/PipelineStageSettings';

const stage = { id: 1, key: 'discovery', label: 'Discovery', stage_class: 'open', position: 10, active: true, default_probability: null };
const retired = { ...stage, id: 2, key: 'old', label: 'Old stage', active: false };
beforeEach(() => {
  mockApi.listPipelineStages.mockReset().mockResolvedValue([stage, retired]);
  mockApi.createPipelineStage.mockReset().mockResolvedValue({});
  mockApi.updatePipelineStage.mockReset().mockResolvedValue({});
});
afterEach(cleanup);

it('V29: an empty position is rejected, never saved as 0', async () => {
  render(<PipelineStageSettings onChanged={vi.fn()} />);
  await screen.findByRole('button', { name: 'Edit Discovery' });
  fireEvent.change(screen.getByLabelText('Stage key'), { target: { value: 'new_stage' } });
  fireEvent.change(screen.getByLabelText('Stage label'), { target: { value: 'New' } });
  fireEvent.change(screen.getByLabelText('Stage position'), { target: { value: '' } });
  fireEvent.submit(screen.getByLabelText('Stage label').closest('form')!);
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(mockApi.createPipelineStage).not.toHaveBeenCalled();
});

it('V30: a successful retry clears the load error', async () => {
  mockApi.listPipelineStages.mockReset().mockRejectedValueOnce(new Error('Stage list down')).mockResolvedValue([stage]);
  render(<PipelineStageSettings onChanged={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Retry stages' }));
  await screen.findByRole('button', { name: 'Edit Discovery' });
  expect(screen.queryByText(/Stage list down/)).toBeNull();
});

it('EN10: stage switching is disabled while a save is pending; a failed save keeps the draft', async () => {
  let reject!: (e: Error) => void;
  mockApi.updatePipelineStage.mockImplementation(() => new Promise((_, r) => { reject = r; }));
  render(<PipelineStageSettings onChanged={vi.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Edit Discovery' }));
  fireEvent.change(screen.getByLabelText('Stage label'), { target: { value: 'Discovery edited' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save stage' }));
  expect((screen.getByRole('button', { name: 'Edit Old stage' }) as HTMLButtonElement).disabled).toBe(true);
  reject(new Error('conflict'));
  await screen.findByText(/conflict/);
  expect((screen.getByLabelText('Stage label') as HTMLInputElement).value).toBe('Discovery edited');
});

it('EN17: active and retired stages are visually distinguished', async () => {
  render(<PipelineStageSettings onChanged={vi.fn()} />);
  await screen.findByRole('button', { name: 'Edit Discovery' });
  expect(screen.getByTestId('stage-status-1').getAttribute('data-status')).toBe('active');
  expect(screen.getByTestId('stage-status-2').getAttribute('data-status')).toBe('retired');
});
