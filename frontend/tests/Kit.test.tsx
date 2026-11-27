import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import {
  Banner, Card, ConfirmDialog, Dialog, Field, PageHeader, Skeleton, TableSkeleton, dismissToast, toast,
} from '../src/components/kit';

afterEach(() => {
  act(() => dismissToast());
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Field', () => {
  it('labels the control, marks required textually, and wires error/help without an alert', () => {
    render(
      <Field label="Account name" required help="Shown on reports." error="Enter an account name.">
        <input />
      </Field>,
    );
    const input = screen.getByLabelText(/Account name/);
    expect(input.tagName).toBe('INPUT');
    expect(screen.getByText('(required)')).toBeTruthy();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const ids = (input.getAttribute('aria-describedby') || '').split(' ');
    expect(ids).toHaveLength(2);
    expect(document.getElementById(ids[0])?.textContent).toBe('Shown on reports.');
    expect(document.getElementById(ids[1])?.textContent).toBe('Enter an account name.');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('omits aria-invalid and describedby when there is no help or error', () => {
    render(<Field label="Region"><input id="region" /></Field>);
    const input = screen.getByLabelText('Region');
    expect(input.id).toBe('region');
    expect(input.getAttribute('aria-invalid')).toBeNull();
    expect(input.getAttribute('aria-describedby')).toBeNull();
  });
});

describe('Card', () => {
  it('uses dense padding and renders a real button when interactive', () => {
    const activate = vi.fn();
    const { container } = render(<Card dense>Dense body</Card>);
    expect((container.firstChild as HTMLElement).style.padding).toBe('var(--space-4)');
    render(<Card onActivate={activate} ariaLabel="Open account">Body</Card>);
    const button = screen.getByRole('button', { name: 'Open account' });
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('type')).toBe('button');
    fireEvent.click(button);
    expect(activate).toHaveBeenCalledTimes(1);
  });
});

function DialogHarness() {
  const [open, setOpen] = useState(false);
  return (
    <div data-testid="app-root">
      <button onClick={() => setOpen(true)}>Open dialog</button>
      <Dialog open={open} onClose={() => setOpen(false)} label="Edit account">
        <input aria-label="Name" />
        <button>Save</button>
      </Dialog>
    </div>
  );
}

describe('Dialog', () => {
  it('portals, traps focus, closes on Escape only, and restores focus', () => {
    render(<DialogHarness />);
    const opener = screen.getByRole('button', { name: 'Open dialog' });
    opener.focus();
    fireEvent.click(opener);
    const dialog = screen.getByRole('dialog', { name: 'Edit account' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(screen.getByTestId('app-root').contains(dialog)).toBe(false);
    expect(dialog.contains(document.activeElement)).toBe(true);

    const close = screen.getByRole('button', { name: 'Close' });
    const save = screen.getByRole('button', { name: 'Save' });
    expect(document.activeElement).toBe(close);
    save.focus();
    fireEvent.keyDown(save, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(save);

    const scrim = dialog.parentElement as HTMLElement;
    fireEvent.mouseDown(scrim);
    fireEvent.click(scrim);
    expect(screen.getByRole('dialog')).toBeTruthy();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
});

describe('ConfirmDialog', () => {
  it('renders the danger ActionButton variant for the confirm action', () => {
    const confirm = vi.fn();
    render(
      <ConfirmDialog open title="Delete account?" consequence="This removes the account and its notes."
        confirmLabel="Delete" confirmVariant="danger" onConfirm={confirm} onCancel={() => {}} />,
    );
    expect(screen.getByRole('dialog', { name: 'Delete account?' })).toBeTruthy();
    const del = screen.getByRole('button', { name: 'Delete' });
    expect(del.getAttribute('data-ui')).toBe('action-button');
    expect(del.getAttribute('data-variant')).toBe('danger');
    expect(screen.getByRole('button', { name: 'Cancel' }).getAttribute('data-variant')).toBe('secondary');
    fireEvent.click(del);
    expect(confirm).toHaveBeenCalledTimes(1);
  });
});

describe('Banner', () => {
  it('uses alert for errors and status otherwise; dismiss removes it', () => {
    const dismissed = vi.fn();
    render(<><Banner tone="error">Save failed.</Banner><Banner tone="info" onDismiss={dismissed}>Synced.</Banner></>);
    expect(screen.getByRole('alert').textContent).toContain('Save failed.');
    expect(screen.getByRole('alert').getAttribute('aria-live')).toBe('assertive');
    const status = screen.getByRole('status');
    expect(status.textContent).toContain('Synced.');
    expect(status.getAttribute('aria-live')).toBe('polite');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByText('Synced.')).toBeNull();
    expect(dismissed).toHaveBeenCalledTimes(1);
  });
});

describe('toast', () => {
  it('renders and auto-dismisses after the duration', () => {
    vi.useFakeTimers();
    act(() => { toast('Account saved.', { tone: 'success', duration: 3000 }); });
    expect(screen.getByText('Account saved.')).toBeTruthy();
    act(() => { vi.advanceTimersByTime(2999); });
    expect(screen.getByText('Account saved.')).toBeTruthy();
    act(() => { vi.advanceTimersByTime(1); });
    expect(screen.queryByText('Account saved.')).toBeNull();
  });

  it('dismissToast removes a toast immediately', () => {
    let id = 0;
    act(() => { id = toast('Export queued.'); });
    expect(screen.getByRole('status').textContent).toContain('Export queued.');
    act(() => dismissToast(id));
    expect(screen.queryByText('Export queued.')).toBeNull();
  });
});

describe('Skeleton', () => {
  const stubMotion = (reduce: boolean) => vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    matches: reduce && query.includes('prefers-reduced-motion'), media: query,
    addEventListener: vi.fn(), removeEventListener: vi.fn(),
  })));

  it('is aria-hidden and pulses by default', () => {
    stubMotion(false);
    const { container } = render(<Skeleton width={120} height={12} />);
    const block = container.firstChild as HTMLElement;
    expect(block.getAttribute('aria-hidden')).toBe('true');
    expect(block.style.animation).toContain('sail-kit-pulse');
  });

  it('is static under prefers-reduced-motion', () => {
    stubMotion(true);
    const { container } = render(<Skeleton />);
    const block = container.firstChild as HTMLElement;
    expect(block.getAttribute('data-motion')).toBe('static');
    expect(block.style.animation).toBe('none');
  });

  it('TableSkeleton renders a hidden header plus five 44px rows', () => {
    stubMotion(false);
    const { container } = render(<TableSkeleton columns={3} />);
    const wrapper = container.firstChild as HTMLElement;
    expect(wrapper.getAttribute('aria-hidden')).toBe('true');
    expect(wrapper.querySelectorAll('thead th')).toHaveLength(3);
    const rows = wrapper.querySelectorAll('tbody tr');
    expect(rows).toHaveLength(5);
    rows.forEach(row => expect((row as HTMLElement).style.height).toBe('44px'));
  });
});

describe('PageHeader', () => {
  it('sets document.title while mounted, restores it on unmount, and renders breadcrumbs', () => {
    document.title = 'Previous title';
    const { unmount } = render(
      <PageHeader title="Accounts" subtitle="Everything you own." pageTitle="Accounts · s-a-i-l"
        crumbs={[{ label: 'Accounts' }]} actions={<button>New account</button>} />,
    );
    expect(document.title).toBe('Accounts · s-a-i-l');
    expect(screen.getByRole('heading', { level: 1, name: 'Accounts' })).toBeTruthy();
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New account' })).toBeTruthy();
    unmount();
    expect(document.title).toBe('Previous title');
  });
});
