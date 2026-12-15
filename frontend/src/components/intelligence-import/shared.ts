import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { CSSProperties, RefObject } from 'react';

/** Inline-style conventions shared by the Intelligence Import vendor panes. */
export const cardStyle: CSSProperties = {
  background: 'var(--neutral-0)', borderRadius: 'var(--radius)',
  boxShadow: 'var(--shadow-card)', padding: '16px 20px', marginBottom: '16px',
};
export const thStyle: CSSProperties = { padding: '10px 12px', textAlign: 'left', fontSize: '0.8rem', fontWeight: 600, color: 'var(--neutral-500)' };
export const tdStyle: CSSProperties = { padding: '10px 12px', fontSize: '0.85rem', verticalAlign: 'middle' };
export const numStyle: CSSProperties = { ...tdStyle, textAlign: 'right' };
export const linkBtn: CSSProperties = { background: 'none', border: 'none', color: 'var(--brand-700)', cursor: 'pointer', fontSize: '0.85rem', textDecoration: 'underline', padding: 0 };

/** Non-blocking import warning banner. */
export const warningStyle: CSSProperties = {
  marginTop: '10px', padding: '8px 12px', fontSize: '0.85rem', fontWeight: 500,
  color: 'var(--neutral-700)', background: 'var(--neutral-50, #f5f9fa)',
  borderLeft: '4px solid var(--status-warning)',
};

import { getAuthUsername } from '../../lib/auth';

/** The operator-specified warning for rows no customer name or alias matched. */
export function unmatchedRowsWarning(rows: number): string {
  return `${rows} row${rows === 1 ? '' : 's'} could not be imported — no matching customer name or alias. The rest of the file was imported; no customers were created.`;
}

export function isForbidden(err: unknown): boolean {
  return (err as { status?: number } | null)?.status === 403;
}

/** A pane reports only unsubmitted input; persisted import history is safe to leave. */
export const ImportDraftContext = createContext<(dirty: boolean) => void>(() => {});
export function useImportDraft(dirty: boolean) {
  const report = useContext(ImportDraftContext);
  useEffect(() => {
    report(dirty);
    return () => report(false);
  }, [dirty, report]);
}

// ── UX-57: import draft retention ─────────────────────────────────────────
// Unsubmitted import drafts live in sessionStorage, keyed per source, for
// the tab's lifetime: refreshing — or navigating away and back — restores
// the selected file (and the VMware target customer). Best-effort by
// design: quota errors, private browsing, and files over the cap degrade to
// the previous volatile behavior, which the page's leave guard still
// covers. Closing the tab ends the session and the drafts with it.

const DRAFT_FILE_KEY = (sourceId: string) => `sail.import-draft.v1.${sourceId}.file`;
const DRAFT_STRING_KEY = (sourceId: string) => `sail.import-draft.v1.${sourceId}.string`;

/** Raw bytes above this are not retained (sessionStorage is ~5 MB per
 *  origin; the base64 payload adds ~33%). */
export const MAX_DRAFT_FILE_BYTES = 3 * 1024 * 1024;

function tabStorage(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null; // Storage unavailable: drafts stay volatile.
  }
}

interface DraftFilePayload {
  name: string;
  type: string;
  size: number;
  data: string; // base64 of the file bytes
  owner?: string; // V1: username that wrote the draft
}

/** V6: per-source discard epoch — clearImportDraft bumps it so an
 *  in-flight FileReader write started before the discard is dropped. */
const draftEpochs = new Map<string, number>();
const draftEpoch = (sourceId: string) => draftEpochs.get(sourceId) ?? 0;

function readDraftFile(sourceId: string): File | null {
  const storage = tabStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(DRAFT_FILE_KEY(sourceId));
    if (!raw) return null;
    const payload = JSON.parse(raw) as DraftFilePayload;
    if (!payload || typeof payload.data !== 'string' || typeof payload.name !== 'string') return null;
    if (payload.owner !== getAuthUsername()) {
      // V1: another identity's (or an unstamped) draft is never restored.
      storage.removeItem(DRAFT_FILE_KEY(sourceId));
      return null;
    }
    const binary = atob(payload.data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    if (typeof payload.size === 'number' && bytes.length !== payload.size) return null; // corrupted draft
    return new File([bytes], payload.name, { type: typeof payload.type === 'string' ? payload.type : '' });
  } catch {
    return null;
  }
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : '');
    };
    reader.onerror = () => reject(reader.error ?? new Error('file read failed'));
    reader.readAsDataURL(file);
  });
}

/** Persists (or clears) the file draft. `generation`/`guard` drop a stale
 *  async write — a slow large-file write must not resurrect over a newer
 *  selection or a successful upload's clear that landed in the meantime. */
/** EN13: whether the selected file survives a refresh (null = no file). */
export type DraftRetention = 'retained' | 'too-large' | 'failed' | null;

function writeDraftFile(
  sourceId: string, file: File | null, generation: number, guard: { current: number },
  onResult: (r: DraftRetention) => void = () => {},
): void {
  const storage = tabStorage();
  if (!storage) { onResult(file ? 'failed' : null); return; }
  const key = DRAFT_FILE_KEY(sourceId);
  if (!file || file.size > MAX_DRAFT_FILE_BYTES) {
    try { storage.removeItem(key); } catch { /* volatile */ }
    onResult(file ? 'too-large' : null);
    return;
  }
  const epoch = draftEpoch(sourceId);
  const owner = getAuthUsername();
  void readFileAsBase64(file).then((data) => {
    if (guard.current !== generation) return; // superseded by a newer write
    if (draftEpoch(sourceId) !== epoch) return; // V6: discarded meanwhile
    try {
      storage.setItem(key, JSON.stringify({ name: file.name, type: file.type, size: file.size, data, owner }));
      onResult('retained');
    } catch { onResult('failed'); /* quota: stays volatile */ }
  }).catch(() => {
    if (guard.current === generation) onResult('failed'); /* unreadable file: stays volatile */
  });
}

/** UX-57: a pane's file state, backed by the per-source draft storage.
 *  Drop-in replacement for `useState<File | null>`: the setter persists /
 *  clears the draft and syncs the native picker's display (the DataTransfer
 *  sync is display-only and guarded — jsdom has no DataTransfer). Restored
 *  drafts re-sync the picker on mount. */
export function useDraftFile(
  sourceId: string,
  inputRef: RefObject<HTMLInputElement | null>,
): [File | null, (file: File | null) => void, DraftRetention] {
  const generation = useRef(0);
  const [file, setFileState] = useState<File | null>(() => readDraftFile(sourceId));
  // EN13: a restored draft was retained by definition.
  const [retention, setRetention] = useState<DraftRetention>(() => (file ? 'retained' : null));
  const setFile = useCallback((next: File | null) => {
    generation.current += 1;
    const mine = generation.current;
    setFileState(next);
    setRetention(null);
    writeDraftFile(sourceId, next, mine, generation, (r) => {
      if (generation.current === mine) setRetention(r);
    });
    const input = inputRef.current;
    if (!input) return;
    try {
      const transfer = new DataTransfer();
      if (next) transfer.items.add(next);
      input.files = transfer.files;
    } catch {
      // Picker display only; the file state still drives Import.
    }
  }, [sourceId, inputRef]);
  // Mount sync: a draft restored from storage leaves the picker empty.
  useEffect(() => {
    const input = inputRef.current;
    if (!input || !file || (input.files && input.files.length > 0)) return;
    try {
      const transfer = new DataTransfer();
      transfer.items.add(file);
      input.files = transfer.files;
    } catch { /* display only */ }
  }, [file, inputRef]);
  return [file, setFile, retention];
}

/** UX-57: one retained string entry per source (the VMware target
 *  customer). Persisted on change; cleared when the value is empty. */
export function useDraftString(sourceId: string): [string, (value: string) => void] {
  const [value, setValue] = useState<string>(() => {
    const storage = tabStorage();
    if (!storage) return '';
    try {
      return storage.getItem(DRAFT_STRING_KEY(sourceId)) ?? '';
    } catch {
      return '';
    }
  });
  useEffect(() => {
    const storage = tabStorage();
    if (!storage) return;
    try {
      if (value) storage.setItem(DRAFT_STRING_KEY(sourceId), value);
      else storage.removeItem(DRAFT_STRING_KEY(sourceId));
    } catch { /* quota: stays volatile */ }
  }, [sourceId, value]);
  return [value, setValue];
}

/** Clears a source's retained drafts (the page's Discard path). */
export function clearImportDraft(sourceId: string): void {
  draftEpochs.set(sourceId, draftEpoch(sourceId) + 1);
  const storage = tabStorage();
  if (!storage) return;
  try {
    storage.removeItem(DRAFT_FILE_KEY(sourceId));
    storage.removeItem(DRAFT_STRING_KEY(sourceId));
  } catch { /* volatile */ }
}
