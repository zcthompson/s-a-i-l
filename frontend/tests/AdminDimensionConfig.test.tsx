import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AdminDimensionConfig } from '../src/components/AdminDimensionConfig';
import { AdminPage } from '../src/pages/AdminPage';
import { dismissToast } from '../src/components/kit';

const { scoringMock, apiMock } = vi.hoisted(() => ({
  scoringMock: { getDimensions: vi.fn(), getDimensionConfigs: vi.fn(), createDimensionConfig: vi.fn() },
  apiMock: { getPendingUsers: vi.fn(), getAllUsers: vi.fn() },
}));
vi.mock('../src/lib/scoringApi', () => ({ scoringApi: scoringMock }));
vi.mock('../src/lib/api', () => ({ api: apiMock }));
vi.mock('../src/lib/auth', () => ({ getAuthUsername: () => 'admin' }));

beforeEach(() => {
  Object.values(scoringMock).forEach((m) => m.mockReset());
  Object.values(apiMock).forEach((m) => m.mockReset());
  scoringMock.getDimensions.mockResolvedValue([{ name: 'Data Readiness', weight: 0.2 }, { name: 'Implementation Complexity', weight: 0.1 }]);
  scoringMock.getDimensionConfigs.mockResolvedValue([{ id: 1, version: '1', name: 'Data Readiness', weight: 0.2, is_active: true, created_at: null }]);
  apiMock.getPendingUsers.mockResolvedValue([]);
  apiMock.getAllUsers.mockResolvedValue([]);
});
afterEach(() => { cleanup(); dismissToast(); });

describe('AdminDimensionConfig', () => {
  it('renders the dimensions with their weights and the version configs', async () => {
    render(<AdminDimensionConfig />);
    const dims = await screen.findByRole('table', { name: 'Scoring dimensions' });
    expect(within(dims).getByText('Data Readiness')).toBeTruthy();
    expect(within(dims).getByText('20%')).toBeTruthy();
    expect(within(dims).getByText('10%')).toBeTruthy();
    const configs = await screen.findByRole('table', { name: 'Dimension config versions' });
    expect(within(configs).getByText('0.2')).toBeTruthy();
    expect(scoringMock.getDimensionConfigs).toHaveBeenCalledWith('1');
  });

  it('shows the 409 duplicate-version error inline next to the form', async () => {
    scoringMock.createDimensionConfig.mockRejectedValue(Object.assign(new Error('Version 1 already exists'), { status: 409 }));
    render(<AdminDimensionConfig />);
    await screen.findByRole('table', { name: 'Scoring dimensions' });
    fireEvent.change(screen.getByLabelText(/Version id/), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/Dimension name/), { target: { value: 'Data Readiness' } });
    fireEvent.change(screen.getByLabelText(/^Weight/), { target: { value: '0.25' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create version' }));
    await waitFor(() => expect(scoringMock.createDimensionConfig).toHaveBeenCalledWith({ version: '1', name: 'Data Readiness', weight: 0.25 }));
    const form = screen.getByRole('form', { name: 'Create dimension config version' });
    expect((await within(form).findByRole('alert')).textContent).toContain('Version 1 already exists');
  });

  it('shows the 403 error inline', async () => {
    scoringMock.createDimensionConfig.mockRejectedValue(Object.assign(new Error('Admin access required'), { status: 403 }));
    render(<AdminDimensionConfig />);
    await screen.findByRole('table', { name: 'Scoring dimensions' });
    fireEvent.change(screen.getByLabelText(/Version id/), { target: { value: '2' } });
    fireEvent.change(screen.getByLabelText(/Dimension name/), { target: { value: 'X' } });
    fireEvent.change(screen.getByLabelText(/^Weight/), { target: { value: '0.1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create version' }));
    expect((await screen.findByText('Admin access is required to create dimension versions.'))).toBeTruthy();
  });

  it('rejects out-of-range weights inline and gates submit on (0, 1]', async () => {
    // Bug hunt M-2: 5.0 (a fraction above 1) used to pass straight to the API.
    render(<AdminDimensionConfig />);
    await screen.findByRole('table', { name: 'Scoring dimensions' });
    fireEvent.change(screen.getByLabelText(/Version id/), { target: { value: '9' } });
    fireEvent.change(screen.getByLabelText(/Dimension name/), { target: { value: 'X' } });
    const weight = screen.getByLabelText(/^Weight/);
    const button = screen.getByRole('button', { name: 'Create version' }) as HTMLButtonElement;
    fireEvent.change(weight, { target: { value: '5' } });
    expect(screen.getByText(/Weight must be greater than 0 and at most 1/)).toBeTruthy();
    expect(button.disabled).toBe(true);
    expect(scoringMock.createDimensionConfig).not.toHaveBeenCalled();
    fireEvent.change(weight, { target: { value: '0' } });
    expect(screen.getByText(/Weight must be greater than 0 and at most 1/)).toBeTruthy();
    expect(button.disabled).toBe(true);
    fireEvent.change(weight, { target: { value: '1' } });
    expect(screen.queryByText(/Weight must be greater than 0 and at most 1/)).toBeNull();
    expect(button.disabled).toBe(false);
  });
});

describe('AdminPage Scoring tab', () => {
  it('admin reaches the Scoring section from the admin tabs', async () => {
    render(<AdminPage activeView="pending" />);
    await screen.findByText('No pending users');
    fireEvent.click(screen.getByRole('tab', { name: 'Navigate to Scoring' }));
    expect(await screen.findByRole('table', { name: 'Scoring dimensions' })).toBeTruthy();
    expect(screen.queryByText('No pending users')).toBeNull();
  });
});
