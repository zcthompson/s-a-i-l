import { ConfirmDialog, PageHeader } from '../components/kit';
/**
 * Intelligence Import (Global Intelligence) — source-selectable surface. Each
 * source pane is self-contained (form + history + detail). The selector is a
 * native grouped <select> driven by the typed registry in
 * components/intelligence-import/sources.ts (single source of truth); add a
 * future importer as a registry entry + pane. The selection lives in
 * ?source=<id> (router replace — never pushes entries, preserves ?view=
 * and other params). Manager-gated panes render their own access-denied state
 * when the API 403s; the Rep Provided pane is open to every authenticated user.
 */
import { useEffect, useRef, useState } from 'react';
import { ImportDraftContext, clearImportDraft } from '../components/intelligence-import/shared';
import { useInRouterContext, useSearchParams } from 'react-router-dom';
import { RedHatPipelinePane } from '../components/intelligence-import/RedHatPipelinePane';
import { RedHatOpportunityPane } from '../components/intelligence-import/RedHatOpportunityPane';
import { VMwareRvToolsPane } from '../components/intelligence-import/VMwareRvToolsPane';
import { GenericRepIntelligencePane } from '../components/intelligence-import/GenericRepIntelligencePane';
import { NetSuiteImportPane } from '../components/intelligence-import/NetSuiteImportPane';
import {
  DEFAULT_IMPORT_SOURCE,
  IMPORT_SOURCES,
  groupImportSources,
  isImportSourceId,
  type ImportSourceId,
} from '../components/intelligence-import/sources';

interface IntelligenceImportProps {
  /** Open a customer's dashboard (sets the selected customer + view). */
  onOpenCustomer?: (name: string) => void;
}

function readSourceFromUrl(): ImportSourceId {
  if (typeof window === 'undefined') return DEFAULT_IMPORT_SOURCE;
  const raw = new URLSearchParams(window.location.search).get('source');
  return isImportSourceId(raw) ? raw : DEFAULT_IMPORT_SOURCE;
}

function useRoutedSource(): [ImportSourceId, (next: string) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get('source');
  const source = isImportSourceId(raw) ? raw : DEFAULT_IMPORT_SOURCE;
  const change = (next: string) => {
    if (!isImportSourceId(next)) return;
    setParams((previous) => {
      const updated = new URLSearchParams(previous);
      updated.set('source', next);
      updated.delete('import');
      return updated;
    }, { replace: true });
  };
  return [source, change];
}

function useLocalSource(): [ImportSourceId, (next: string) => void] {
  const [source, setSource] = useState<ImportSourceId>(readSourceFromUrl);
  const change = (next: string) => {
    if (!isImportSourceId(next)) return;
    setSource(next);
    const url = new URL(window.location.href);
    url.searchParams.set('source', next);
    url.searchParams.delete('import');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  };
  return [source, change];
}

export function IntelligenceImport({ onOpenCustomer }: IntelligenceImportProps = {}) {
  const inRouter = useInRouterContext();
  // Router context remains stable for the lifetime of this mounted page.
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const [source, changeSource] = inRouter ? useRoutedSource() : useLocalSource();
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState<(() => void) | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const bypass = useRef(false);
  useEffect(() => {
    if (!dirty) return;
    const unload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    // Shell navigation uses links and buttons outside this page. Replay the
    // original control only after the operator confirms discarding the draft.
    const navigate = (event: MouseEvent) => {
      if (bypass.current || !(event.target instanceof Element)) return;
      const control = event.target.closest<HTMLElement>('a[href], button');
      if (!control || root.current?.contains(control) || control.closest('.sail-kit-dialog')) return;
      const label = control.getAttribute('aria-label') || '';
      if (control.id === 'mobile-nav-backdrop' || /^(Expand |Collapse |Open navigation|Close navigation|Dismiss |Mark .*read|Notifications(?:,|$))/.test(label)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      setPending(() => () => { bypass.current = true; control.click(); bypass.current = false; });
    };
    const originalIndex = window.history.state?.idx as number | undefined;
    let restoring = false;
    let pendingDelta = 0;
    const historyNavigation = (event: PopStateEvent) => {
      if (bypass.current) { bypass.current = false; return; }
      // BrowserRouter indexes entries. Restore the current entry before asking
      // so Stay preserves both the URL and the mounted pane's selected file.
      const nextIndex = event.state?.idx as number | undefined;
      if (originalIndex === undefined || nextIndex === undefined) return;
      event.stopImmediatePropagation();
      if (restoring) {
        restoring = false;
        const delta = pendingDelta;
        setPending(() => () => { bypass.current = true; window.history.go(-delta); });
        return;
      }
      const delta = originalIndex - nextIndex;
      if (!delta) return;
      restoring = true;
      pendingDelta = delta;
      window.history.go(delta);
    };
    window.addEventListener('popstate', historyNavigation, true);
    window.addEventListener('beforeunload', unload);
    document.addEventListener('click', navigate, true);
    return () => {
      window.removeEventListener('popstate', historyNavigation, true);
      window.removeEventListener('beforeunload', unload);
      document.removeEventListener('click', navigate, true);
    };
  }, [dirty]);
  const current = IMPORT_SOURCES.find((s) => s.id === source) ?? IMPORT_SOURCES[0];

  return (
    <ImportDraftContext.Provider value={setDirty}>
    <div ref={root} style={{ padding: '2rem', maxWidth: '1100px', margin: '0 auto' }} data-testid="intelligence-import">
      <PageHeader title="Intelligence Import" pageTitle="Intelligence Import · S-A-I-L"
        subtitle="Unsubmitted files and entries are kept in this tab — refreshing or coming back restores them. Closing the tab clears them; files over 3 MB are not retained." />
      <div style={{ margin: '0 0 16px' }}>
        <label htmlFor="intelligence-import-source" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--neutral-500)', marginBottom: '4px' }}>
          Import source
        </label>
        <select
          id="intelligence-import-source"
          data-testid="intelligence-import-source-select"
          value={source}
          onChange={(e) => { const next = e.target.value; if (next === source) return; if (dirty) setPending(() => () => changeSource(next)); else changeSource(next); }}
          style={{ width: '100%', maxWidth: '420px', padding: '8px 12px', borderRadius: 'var(--radius)', border: '1px solid var(--divider)', background: 'var(--neutral-0)', color: 'var(--neutral-700)', fontSize: '0.9rem' }}
        >
          {groupImportSources().map((g) => (
            <optgroup key={g.group} label={g.group}>
              {g.sources.map((s) => (
                <option key={s.id} value={s.id}>{s.label}</option>
              ))}
            </optgroup>
          ))}
        </select>
        <div data-testid="intelligence-import-source-formats" style={{ marginTop: '4px', fontSize: '0.8rem', color: 'var(--neutral-500)' }}>
          Accepted: {current.formats}
        </div>
      </div>
      <ConfirmDialog open={pending !== null} title="Discard unsubmitted import?"
        consequence="The selected file and unsubmitted form entries will be cleared."
        cancelLabel="Stay" confirmLabel="Discard" confirmVariant="danger"
        onCancel={() => setPending(null)}
        // UX-57: Discard is a true discard — the retained draft for this
        // source is cleared too, so it does not resurface on the next visit.
        onConfirm={() => { const action = pending; setPending(null); clearImportDraft(source); action?.(); }} />
      {source === 'redhat' && <RedHatPipelinePane onOpenCustomer={onOpenCustomer} />}
      {source === 'redhat-opportunity' && <RedHatOpportunityPane />}
      {source === 'vmware' && <VMwareRvToolsPane onOpenCustomer={onOpenCustomer} />}
      {source === 'rep' && <GenericRepIntelligencePane onOpenCustomer={onOpenCustomer} />}
      {source === 'netsuite' && <NetSuiteImportPane />}
    </div>
    </ImportDraftContext.Provider>
  );
}

export default IntelligenceImport;
