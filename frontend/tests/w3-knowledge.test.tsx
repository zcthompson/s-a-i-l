import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { AssessmentForm } from '../src/components/AssessmentForm';
import { CustomerKnowledgeBrowser } from '../src/components/CustomerKnowledgeBrowser';

const mocks = vi.hoisted(() => ({
  listCustomerKnowledge: vi.fn(),
  deleteCustomerKnowledge: vi.fn(),
  listCustomers: vi.fn(),
  listVerticals: vi.fn(),
}));

vi.mock('../src/lib/api', () => ({ api: mocks }));
vi.mock('../src/lib/templates', () => ({ loadTemplates: vi.fn().mockResolvedValue([]) }));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listCustomerKnowledge.mockResolvedValue([]);
  mocks.listCustomers.mockResolvedValue([]);
  mocks.listVerticals.mockResolvedValue({ verticals: [] });
});

afterEach(cleanup);

it('routes the focusable Choose File button to the hidden input and restores focus on Escape', async () => {
  render(<CustomerKnowledgeBrowser customerId={1} allowWrite />);
  const opener = await screen.findByRole('button', { name: 'Upload Knowledge File' });
  opener.focus();
  fireEvent.click(opener);

  const dialog = screen.getByRole('dialog', { name: 'Upload Knowledge File' });
  const chooseFile = within(dialog).getByRole('button', { name: 'Choose File' });
  expect(chooseFile.tagName).toBe('BUTTON');
  expect(chooseFile.getAttribute('type')).toBe('button');
  expect((chooseFile as HTMLButtonElement).disabled).toBe(false);
  const category = within(dialog).getByRole('combobox', { name: 'Knowledge category' });
  const close = within(dialog).getByRole('button', { name: 'Close upload dialog' });
  const picker = dialog.querySelector<HTMLInputElement>('input[type=file]')!;
  expect(picker.hidden).toBe(true);
  expect(picker.accept).toContain('.pdf');
  const pickerClick = vi.spyOn(picker, 'click').mockImplementation(() => {});

  expect(document.activeElement).toBe(close);
  fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(category);
  fireEvent.keyDown(category, { key: 'Tab' });
  expect(document.activeElement).toBe(close);

  chooseFile.focus();
  expect(document.activeElement).toBe(chooseFile);
  // jsdom has no native keyboard click synthesis. A focused native button's
  // click exercises the same handler used by keyboard activation.
  fireEvent.click(chooseFile, { detail: 0 });
  expect(pickerClick).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(chooseFile, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(opener);
});

it('cancels a knowledge deletion and restores focus to the row menu', async () => {
  mocks.listCustomerKnowledge.mockResolvedValue([{
    id: 7, customer_id: 1, file_name: 'synthetic.pdf', knowledge_type: 'file',
    processing_status: 'UPLOADED', uploaded_at: '2026-01-01T00:00:00Z',
  }]);
  render(<CustomerKnowledgeBrowser customerId={1} allowWrite />);
  const opener = await screen.findByRole('button', { name: 'Actions for synthetic.pdf' });
  opener.focus();
  fireEvent.click(opener);
  const menuItem = screen.getByRole('menuitem', { name: 'Delete entry' });
  menuItem.focus();
  fireEvent.click(menuItem);

  const dialog = screen.getByRole('dialog', { name: 'Delete knowledge entry?' });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(mocks.deleteCustomerKnowledge).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(opener);
});

it('keeps a dirty assessment draft when Escape dismisses the discard dialog', async () => {
  const onCancel = vi.fn();
  render(<AssessmentForm editMode onSubmit={vi.fn()} onCancel={onCancel} />);
  const title = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Use Case Title *' });
  fireEvent.change(title, { target: { value: 'Synthetic draft' } });
  const cancel = screen.getByRole('button', { name: 'Cancel assessment' });
  cancel.focus();
  fireEvent.click(cancel);

  const dialog = screen.getByRole('dialog', { name: 'Discard unsaved changes?' });
  fireEvent.keyDown(within(dialog).getByRole('button', { name: 'Close' }), { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(title.value).toBe('Synthetic draft');
  expect(onCancel).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(cancel);
});

it('lets the user retry a failed knowledge list request', async () => {
  mocks.listCustomerKnowledge.mockRejectedValueOnce(new Error('Synthetic list failure'));
  render(<CustomerKnowledgeBrowser customerId={1} />);
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toContain('Synthetic list failure');
  expect(screen.queryByText('No knowledge entries found.')).toBeNull();
  fireEvent.click(within(alert).getByRole('button', { name: 'Retry loading knowledge entries' }));
  expect(await screen.findByText('No knowledge entries found.')).toBeTruthy();
  expect(mocks.listCustomerKnowledge).toHaveBeenNthCalledWith(2, 1);
});

it('acknowledges missing impact estimation inputs and returns focus to Estimate', async () => {
  render(<AssessmentForm editMode onSubmit={vi.fn()} onCancel={vi.fn()} />);
  await screen.findByRole('textbox', { name: 'Use Case Title *' });
  for (let step = 0; step < 4; step += 1) {
    fireEvent.click(screen.getByRole('button', { name: 'Go to next step' }));
  }
  const estimate = screen.getByRole('button', { name: 'Estimate business impact' });
  estimate.focus();
  fireEvent.click(estimate);

  const dialog = screen.getByRole('dialog', { name: 'Title and description required' });
  expect(dialog.textContent).toContain('Please enter a title and description first.');
  fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(estimate);
  expect(screen.getByRole<HTMLInputElement>('spinbutton', { name: 'Estimated Savings ($)' }).value).toBe('');
});
