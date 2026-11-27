/** UX-28a: settings section switches REPLACE the URL (no history entries, no hash). */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigationType } from 'react-router-dom';
import { IntegrationSettings } from '../src/components/IntegrationSettings';

vi.mock('../src/lib/api', () => ({
  api: new Proxy({}, { get: () => () => Promise.resolve({}) }),
}));

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function Probe() {
  const location = useLocation();
  const type = useNavigationType();
  return <span data-testid="loc" data-nav={type}>{location.search + location.hash}</span>;
}
const loc = () => screen.getByTestId('loc');

describe('IntegrationSettings section history', () => {
  it('switching sections replaces ?settings_section= and never pushes or writes a hash', () => {
    const push = vi.spyOn(window.history, 'pushState');
    render(<MemoryRouter initialEntries={['/?view=admin-integrations&customer_id=3']}><IntegrationSettings /><Probe /></MemoryRouter>);
    fireEvent.click(screen.getByRole('link', { name: 'Document processing' }));
    expect(loc().getAttribute('data-nav')).toBe('REPLACE');
    const params = new URLSearchParams(loc().textContent!);
    expect(params.get('settings_section')).toBe('documents');
    expect(params.get('view')).toBe('admin-integrations');
    expect(params.get('customer_id')).toBe('3');
    expect(loc().textContent).not.toContain('#');
    expect(push).not.toHaveBeenCalled();
    expect((document.getElementById('settings-documents') as HTMLElement).hidden).toBe(false);
    expect((document.getElementById('settings-ai') as HTMLElement).hidden).toBe(true);
    expect(screen.getByRole('link', { name: 'Document processing' }).getAttribute('aria-current')).toBe('location');
  });

  it('deep link ?settings_section=notifications selects that section', () => {
    render(<MemoryRouter initialEntries={['/?view=admin-integrations&settings_section=notifications']}><IntegrationSettings /></MemoryRouter>);
    expect((document.getElementById('settings-notifications') as HTMLElement).hidden).toBe(false);
    expect((document.getElementById('settings-ai') as HTMLElement).hidden).toBe(true);
  });

  it('missing or unknown section falls back to AI service', () => {
    render(<MemoryRouter initialEntries={['/?view=admin-integrations&settings_section=bogus']}><IntegrationSettings /></MemoryRouter>);
    expect((document.getElementById('settings-ai') as HTMLElement).hidden).toBe(false);
    expect(screen.getByRole('link', { name: 'AI service' }).getAttribute('aria-current')).toBe('location');
  });
});
