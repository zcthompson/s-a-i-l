/** EN5: Comments inbox — server-side search, customer filter, pagination. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const { apiMock } = vi.hoisted(() => ({ apiMock: { list: vi.fn(), listCustomers: vi.fn() } }));
vi.mock('../src/lib/api', () => ({ api: apiMock }));
import { CommentsInbox } from '../src/components/CommentsInbox';

const ucs = (n: number, start = 0) => Array.from({ length: n }, (_, i) => ({ id: start + i + 1, title: `UC ${start + i + 1}`, customer_name: 'Acme' }));
beforeEach(() => {
  apiMock.list.mockReset().mockImplementation(async (p: { skip: number }) => (p.skip === 0 ? ucs(50) : ucs(3, 50)));
  apiMock.listCustomers.mockReset().mockResolvedValue([{ id: 7, name: 'Acme' }, { id: 8, name: 'Beta' }]);
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('CommentsInbox', () => {
  it('loads the first page of 50 and appends on Load more', async () => {
    const onOpen = vi.fn();
    render(<CommentsInbox onOpen={onOpen} />);
    await screen.findByRole('button', { name: 'Open comments for UC 1, Acme' });
    expect(apiMock.list).toHaveBeenLastCalledWith({ status: '', skip: 0, limit: 50 });
    expect(screen.getByText('50 threads loaded')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    await screen.findByRole('button', { name: 'Open comments for UC 53, Acme' });
    expect(apiMock.list).toHaveBeenLastCalledWith({ status: '', skip: 50, limit: 50 });
    expect(screen.getByText('53 threads loaded')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open comments for UC 2, Acme' }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 2 }));
  });

  it('re-queries with the debounced search param', async () => {
    render(<CommentsInbox onOpen={() => {}} />);
    await screen.findByRole('button', { name: 'Open comments for UC 1, Acme' });
    vi.useFakeTimers();
    fireEvent.change(screen.getByLabelText('Search comment threads'), { target: { value: 'cloud' } });
    expect(apiMock.list).not.toHaveBeenCalledWith(expect.objectContaining({ search: 'cloud' }));
    await act(async () => { vi.advanceTimersByTime(350); });
    expect(apiMock.list).toHaveBeenLastCalledWith({ status: '', skip: 0, limit: 50, search: 'cloud' });
  });

  it('filters by customer', async () => {
    render(<CommentsInbox onOpen={() => {}} />);
    await screen.findByRole('option', { name: 'Beta' });
    fireEvent.change(screen.getByLabelText('Filter comment threads by customer'), { target: { value: '8' } });
    await vi.waitFor(() => expect(apiMock.list).toHaveBeenLastCalledWith({ status: '', skip: 0, limit: 50, customer_id: '8' }));
  });

  it('shows the empty state', async () => {
    apiMock.list.mockResolvedValue([]);
    render(<CommentsInbox onOpen={() => {}} />);
    expect(await screen.findByText('No use cases are available to display a comment thread.')).toBeTruthy();
  });

  it('EN20: renders the customer name once when the assessment label already embeds it', async () => {
    apiMock.list.mockReset().mockResolvedValue([{ id: 1, title: 'UC 1', customer_name: 'Acme', assessment_name: 'Acme — Assessment 1' }]);
    render(<CommentsInbox onOpen={() => {}} />);
    await screen.findByRole('button', { name: 'Open comments for UC 1, Acme' });
    expect(screen.getByText('Acme — Assessment 1')).toBeTruthy();
    expect(screen.queryByText(/Acme · Acme/)).toBeNull();
  });
});
