/** V1 identity-isolated import drafts + V6 discard-vs-in-flight-read epoch. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, act } from '@testing-library/react';
import { useRef } from 'react';
import { setAuth, clearAuth } from '../src/lib/auth';
import { useDraftFile, clearImportDraft } from '../src/components/intelligence-import/shared';

const KEY = 'sail.import-draft.v1.redhat.file';
let current: File | null = null;
let setter: ((f: File | null) => void) | null = null;
function Probe() {
  const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useDraftFile('redhat', ref);
  current = file; setter = setFile;
  return <input ref={ref} type="file" />;
}
const payload = (owner?: string) => JSON.stringify({ name: 'a.csv', type: 'text/csv', size: 3, data: btoa('abc'), ...(owner !== undefined ? { owner } : {}) });

beforeEach(() => { window.sessionStorage.clear(); current = null; });
afterEach(() => { cleanup(); clearAuth(); vi.unstubAllGlobals(); });

describe('V1 import draft identity', () => {
  it('drops a draft written by another user', () => {
    setAuth('', 'bob', false, 'user');
    window.sessionStorage.setItem(KEY, payload('alice'));
    render(<Probe />);
    expect(current).toBeNull();
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });
  it('restores a same-user draft', () => {
    setAuth('', 'alice', false, 'user');
    window.sessionStorage.setItem(KEY, payload('alice'));
    render(<Probe />);
    expect(current?.name).toBe('a.csv');
  });
  it('stamps the owner on write', async () => {
    setAuth('', 'alice', false, 'user');
    render(<Probe />);
    act(() => setter!(new File(['abc'], 'a.csv', { type: 'text/csv' })));
    await vi.waitFor(() => expect(window.sessionStorage.getItem(KEY)).toBeTruthy());
    expect(JSON.parse(window.sessionStorage.getItem(KEY)!).owner).toBe('alice');
  });
  it('clearAuth removes every import draft key', () => {
    window.sessionStorage.setItem(KEY, payload('alice'));
    window.sessionStorage.setItem('sail.import-draft.v1.vmware.string', 'Acme');
    window.sessionStorage.setItem('unrelated', 'keep');
    clearAuth();
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
    expect(window.sessionStorage.getItem('sail.import-draft.v1.vmware.string')).toBeNull();
    expect(window.sessionStorage.getItem('unrelated')).toBe('keep');
  });
});

describe('V6 discard during an in-flight read', () => {
  it('does not resurrect the discarded draft', async () => {
    const readers: Array<{ onload: null | (() => void); result: string }> = [];
    class ControlledReader {
      onload: null | (() => void) = null; onerror: null | (() => void) = null; result = ''; error = null;
      readAsDataURL() { readers.push(this); }
    }
    vi.stubGlobal('FileReader', ControlledReader);
    setAuth('', 'alice', false, 'user');
    render(<Probe />);
    act(() => setter!(new File(['abc'], 'a.csv', { type: 'text/csv' })));
    expect(readers.length).toBe(1);
    clearImportDraft('redhat');
    readers[0]!.result = 'data:text/csv;base64,' + btoa('abc');
    readers[0]!.onload!();
    await new Promise((r) => setTimeout(r, 0));
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });
});
