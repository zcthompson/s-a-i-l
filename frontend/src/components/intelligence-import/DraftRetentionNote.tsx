import type { DraftRetention } from './shared';

/** EN13: inline note when the selected file will NOT survive a refresh
 *  (oversized, or the tab's storage refused it). */
export function DraftRetentionNote({ retention }: { retention: DraftRetention }) {
  if (retention !== 'too-large' && retention !== 'failed') return null;
  return (
    <p role="status" style={{ margin: 'var(--space-2) 0 0', fontSize: 'var(--text-12)', lineHeight: 'var(--lh-12)', color: 'var(--status-warning)' }}>
      {retention === 'too-large'
        ? 'This file is too large to retain across refreshes — import it before leaving the page.'
        : 'This file couldn’t be saved in the browser and won’t be kept if you refresh — import it before leaving the page.'}
    </p>
  );
}
