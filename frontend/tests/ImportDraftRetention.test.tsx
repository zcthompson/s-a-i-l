/**
 * UX-57 regression tests — Intelligence Import draft retention.
 *
 * Unsubmitted import drafts (the selected file, and the VMware target
 * customer) are retained in sessionStorage per source for the tab's
 * lifetime: selecting a file, remounting (refresh / navigate away and
 * back) restores it; a successful upload clears the draft; files over the
 * 3 MB cap stay volatile; the page's Discard is a true discard.
 *
 * RED notes: on the pre-fix code the panes held plain `useState` file
 * state — every restore assertion here fails (the draft was never
 * persisted), and the Discard test fails because nothing was retained to
 * clear.
 *
 * Conventions: repo test pattern (vi.hoisted + vi.mock factory), jsdom.
 * jsdom has sessionStorage and FileReader but no DataTransfer — the
 * picker display sync is guarded in the hook and stays unexercised here.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { RedHatPipelinePane } from '../src/components/intelligence-import/RedHatPipelinePane';
import { VMwareRvToolsPane } from '../src/components/intelligence-import/VMwareRvToolsPane';
import { IntelligenceImport } from '../src/pages/IntelligenceImport';
import {
  clearImportDraft,
  MAX_DRAFT_FILE_BYTES,
} from '../src/components/intelligence-import/shared';

const REDHAT_FILE_KEY = 'sail.import-draft.v1.redhat.file';
const VMWARE_STRING_KEY = 'sail.import-draft.v1.vmware.string';

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    listIntelligenceImports: vi.fn(),
    uploadIntelligenceImport: vi.fn(),
    getIntelligenceImport: vi.fn(),
    deleteIntelligenceImport: vi.fn(),
    listRvToolsImports: vi.fn(),
    uploadRvToolsImport: vi.fn(),
    getRvToolsImport: vi.fn(),
    deleteRvToolsImport: vi.fn(),
    listCustomers: vi.fn(),
  },
}));
vi.mock('../src/lib/api', () => ({ api: apiMock }));

const UPLOAD_RESULT = {
  import_id: 1,
  file_name: 'report.csv',
  total_rows: 1,
  matched_accounts: 1,
  matched_rows: 1,
  unmatched_accounts: 0,
  skipped_rows: 0,
  amount_issues: [],
};

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
  apiMock.listIntelligenceImports.mockResolvedValue([]);
  apiMock.listRvToolsImports.mockResolvedValue([]);
  apiMock.listCustomers.mockResolvedValue([{ id: 1, name: 'Acme Corp' }, { id: 2, name: 'Beta LLC' }]);
  apiMock.uploadIntelligenceImport.mockResolvedValue(UPLOAD_RESULT);
});

afterEach(() => {
  cleanup();
  window.sessionStorage.clear();
});

async function readAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

function selectRedHatFile(name = 'report.csv', content = 'a,b\n1,2'): File {
  const file = new File([content], name, { type: 'text/csv' });
  fireEvent.change(screen.getByTestId('intelligence-import-file'), { target: { files: [file] } });
  return file;
}

describe('UX-57: Red Hat pipeline draft retention', () => {
  it('retains the selected file and restores it across a remount', async () => {
    render(<RedHatPipelinePane />);
    selectRedHatFile();
    // The draft reaches storage (async read) and Import is enabled.
    await waitFor(() => expect(window.sessionStorage.getItem(REDHAT_FILE_KEY)).toBeTruthy());
    expect((screen.getByTestId('intelligence-import-submit') as HTMLButtonElement).disabled).toBe(false);
    // Remount (refresh / navigate away and back): the draft is restored.
    cleanup();
    render(<RedHatPipelinePane />);
    await waitFor(() => expect((screen.getByTestId('intelligence-import-submit') as HTMLButtonElement).disabled).toBe(false));
    // The restored file is byte-identical — Import sends it as-is.
    fireEvent.click(screen.getByTestId('intelligence-import-submit'));
    await waitFor(() => expect(apiMock.uploadIntelligenceImport).toHaveBeenCalled());
    const uploaded = apiMock.uploadIntelligenceImport.mock.calls[0][0] as File;
    expect(uploaded.name).toBe('report.csv');
    expect(await readAsText(uploaded)).toBe('a,b\n1,2');
  });

  it('clears the draft on a successful upload', async () => {
    render(<RedHatPipelinePane />);
    selectRedHatFile();
    await waitFor(() => expect(window.sessionStorage.getItem(REDHAT_FILE_KEY)).toBeTruthy());
    fireEvent.click(screen.getByTestId('intelligence-import-submit'));
    const summary = await screen.findByTestId('intelligence-import-summary');
    expect(summary.textContent).toContain('Imported report.csv');
    await waitFor(() => expect(window.sessionStorage.getItem(REDHAT_FILE_KEY)).toBeNull());
  });

  it('does not retain files over the cap (they stay volatile)', async () => {
    render(<RedHatPipelinePane />);
    const big = new File([new Uint8Array(MAX_DRAFT_FILE_BYTES + 1)], 'big.csv');
    fireEvent.change(screen.getByTestId('intelligence-import-file'), { target: { files: [big] } });
    // The selection still works in-session...
    await waitFor(() => expect((screen.getByTestId('intelligence-import-submit') as HTMLButtonElement).disabled).toBe(false));
    // ...but nothing is persisted (grace period for any async path).
    await new Promise((resolve) => setTimeout(resolve, 75));
    expect(window.sessionStorage.getItem(REDHAT_FILE_KEY)).toBeNull();
  });

  it('EN13: an oversized file shows an inline not-retained note', async () => {
    render(<RedHatPipelinePane />);
    expect(screen.queryByText(/too large to retain/i)).toBeNull();
    const big = new File([new Uint8Array(MAX_DRAFT_FILE_BYTES + 1)], 'big.csv');
    fireEvent.change(screen.getByTestId('intelligence-import-file'), { target: { files: [big] } });
    expect(await screen.findByText(/too large to retain across refreshes/i)).toBeTruthy();
  });

  it('EN13: a storage failure shows the not-retained note', async () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    try {
      render(<RedHatPipelinePane />);
      selectRedHatFile();
      expect(await screen.findByText(/won.t be kept if you refresh/i)).toBeTruthy();
    } finally { spy.mockRestore(); }
  });

  it('clearImportDraft removes the source drafts', async () => {
    render(<RedHatPipelinePane />);
    selectRedHatFile();
    await waitFor(() => expect(window.sessionStorage.getItem(REDHAT_FILE_KEY)).toBeTruthy());
    clearImportDraft('redhat');
    expect(window.sessionStorage.getItem(REDHAT_FILE_KEY)).toBeNull();
  });
});

describe('UX-57: VMware target customer retention', () => {
  it('retains the picked customer across a remount', async () => {
    render(<VMwareRvToolsPane />);
    const select = await screen.findByTestId('rvtools-import-customer');
    await waitFor(() => expect((select as HTMLSelectElement).options.length).toBeGreaterThan(1));
    fireEvent.change(select, { target: { value: 'Acme Corp' } });
    await waitFor(() => expect(window.sessionStorage.getItem(VMWARE_STRING_KEY)).toBe('Acme Corp'));
    // Remount: the first customer-list load must NOT wipe the restored
    // target (only a retry drops a stale one).
    cleanup();
    render(<VMwareRvToolsPane />);
    const restored = await screen.findByTestId('rvtools-import-customer');
    await waitFor(() => expect((restored as HTMLSelectElement).value).toBe('Acme Corp'));
  });
});

describe('UX-57: page-level Discard is a true discard', () => {
  it('clears the retained draft when the operator confirms Discard', async () => {
    const outsideAction = vi.fn();
    render(
      <div>
        <button onClick={outsideAction}>Go elsewhere</button>
        <MemoryRouter initialEntries={['/?view=gi-import&source=redhat']}>
          <IntelligenceImport />
        </MemoryRouter>
      </div>,
    );
    selectRedHatFile();
    await waitFor(() => expect(window.sessionStorage.getItem(REDHAT_FILE_KEY)).toBeTruthy());
    // The leave guard intercepts the outside navigation (dirty draft).
    fireEvent.click(screen.getByRole('button', { name: 'Go elsewhere' }));
    await screen.findByText('Discard unsubmitted import?');
    fireEvent.click(screen.getByRole('button', { name: 'Discard' }));
    await waitFor(() => expect(window.sessionStorage.getItem(REDHAT_FILE_KEY)).toBeNull());
    // The intercepted navigation is replayed after the discard.
    expect(outsideAction).toHaveBeenCalled();
  });
});