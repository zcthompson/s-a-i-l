/** DeepIngestPanel component tests (synthetic fixtures only). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DeepIngestPanel } from '../src/components/DeepIngestPanel';

const { apiMock } = vi.hoisted(() => ({ apiMock: { deepIngest: vi.fn() } }));
vi.mock('../src/lib/api', () => ({ api: apiMock }));

const item = (id: number, over: Record<string, unknown>) => ({
  knowledge_item_id: id, kind: 'technology', name: 'ExampleDB', normalized: { name: 'ExampleDB', vendor: null },
  score: 8, rank: 'high', provenance: 'explicit', verification_state: 'verified', confidence: 0.9,
  evidence: 'They run  ExampleDB.', outcome: 'applied', reason: null, object_type: 'technology', object_id: 4, ...over,
});
const report = {
  customer_id: 5, knowledge_id: 9, source_ref: 'ref-1',
  counts: { total: 3, applied: 1, skipped: 1, suggested: 1 },
  items: [
    item(1, {}),
    item(2, { kind: 'stakeholder', name: 'Pat Example', provenance: 'derived', outcome: 'skipped', reason: 'A matching contact is archived' }),
    item(3, { kind: 'customer_fact', name: 'industry', provenance: 'suggested', outcome: 'suggested', confidence: null }),
  ],
};

const type = (value: string) => fireEvent.change(screen.getByLabelText('Research evidence *'), { target: { value } });
const button = () => screen.getByRole('button', { name: 'Normalize & apply' }) as HTMLButtonElement;
const confirm = () => fireEvent.click(screen.getByRole('button', { name: 'Confirm & apply' }));
const submit = () => { type('They run  ExampleDB.'); fireEvent.click(button()); confirm(); };
const text = (id: number) => screen.getByTestId(`deep-ingest-item-${id}`).textContent;

describe('DeepIngestPanel', () => {
  beforeEach(() => {
    apiMock.deepIngest.mockReset().mockResolvedValue(report);
    render(<DeepIngestPanel customerId={5} allowWrite />);
  });
  afterEach(() => cleanup());

  it('blocks empty evidence', () => {
    type('   ');
    fireEvent.click(button());
    expect(screen.getByText('Paste some evidence first.')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(apiMock.deepIngest).not.toHaveBeenCalled();
  });

  it('caps evidence at the backend limit, counting its label and code points', () => {
    type('😀'.repeat(59_993));
    expect(button().disabled).toBe(false);
    type('a'.repeat(59_994));
    expect(button().disabled).toBe(true);
    expect(screen.getByRole('alert').textContent).toContain('59,994 / 59,993 characters — too long');
  });

  it('posts nothing until confirmed', () => {
    type('Evidence');
    fireEvent.click(button());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(apiMock.deepIngest).not.toHaveBeenCalled();
    expect((screen.getByLabelText('Research evidence *') as HTMLTextAreaElement).value).toBe('Evidence');
  });

  it('posts once with verbatim evidence and renders the report', async () => {
    fireEvent.change(screen.getByLabelText('Source reference (optional)'), { target: { value: ' ref-1 ' } });
    submit();
    expect(await screen.findByText('Ingest report')).toBeTruthy();
    expect(apiMock.deepIngest.mock.calls).toEqual([[5, {
      contacts: [], technologies: [], profile_facts: {}, notes: 'They run  ExampleDB.', source_ref: 'ref-1',
    }]]);
    expect(screen.getByTestId('deep-ingest-counts').textContent).toBe('3 total · 1 applied · 1 skipped · 1 suggested');
    expect(text(1)).toMatch(/Technology.*Applied.*Score 8\/10 · Rank high · Provenance: Verified · Confidence 90%/);
    expect(text(1)).toContain('They run  ExampleDB.');
    expect(text(1)).not.toContain('vendor');
    expect(text(2)).toMatch(/Contact.*Skipped — not applied.*Provenance: Inferred.*Reason: A matching contact is archived/);
    expect(text(3)).toMatch(/Profile fact.*Suggested — not applied.*Provenance: Needs confirmation/);
    expect(text(3)).not.toContain('Confidence');
  });

  it.each([422, 502, 503])('shows the backend error verbatim and keeps the evidence (%i)', async (status) => {
    apiMock.deepIngest.mockRejectedValue(Object.assign(new Error('Backend detail'), { status }));
    submit();
    expect(await screen.findByText('Backend detail')).toBeTruthy();
    expect((screen.getByLabelText('Research evidence *') as HTMLTextAreaElement).value).toBe('They run  ExampleDB.');
    expect(screen.queryByText('Ingest report')).toBeNull();
    await waitFor(() => expect(button().disabled).toBe(false));
  });

  it('warns that the outcome is unknown when the connection drops', async () => {
    apiMock.deepIngest.mockRejectedValue(new Error('Failed to fetch'));
    submit();
    expect(await screen.findByText(/Failed to fetch — the ingest may still have been applied/)).toBeTruthy();
  });

  it('hides the form without write access', () => {
    cleanup();
    render(<DeepIngestPanel customerId={5} />);
    expect(screen.queryByLabelText('Research evidence *')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
