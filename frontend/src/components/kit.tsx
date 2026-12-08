/**
 * W1 design-system component kit.
 *
 * Shared primitives the W2/W3 restyle adopts: Field, Card, Dialog,
 * ConfirmDialog, Banner, toast, Skeleton/TableSkeleton and PageHeader.
 * Inline styles + semantic design tokens only (no raw colors, no off-scale
 * type); the few rules that cannot be inlined (focus rings, keyframes, the
 * ≤600px steps, reduced motion, forced colors) live in styles/kit.css behind
 * the reviewed `sail-kit-*` hook classes.
 */
import { Children, cloneElement, isValidElement, useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, ReactElement, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { createRoot, type Root } from 'react-dom/client';
import { ActionButton } from './ActionButton';
import { Breadcrumbs, type Crumb } from './workspacePrimitives';
import { useDialogFocus } from '../lib/useDialogFocus';
import { useReducedMotion } from '../lib/theme';

const supportText: CSSProperties = { margin: 0, fontSize: 'var(--text-14)', lineHeight: 'var(--lh-14)' };

/* ── Field ───────────────────────────────────────────────── */
interface FieldProps {
  label: ReactNode;
  /** A single form control element; it receives id/aria wiring. */
  children: ReactElement;
  required?: boolean;
  help?: ReactNode;
  error?: ReactNode;
  /** Explicit control id; generated (stable per mount) when omitted. */
  id?: string;
}

/** When to use: wrap every form control so it has a persistent label, a stable id and help/error association. */
export function Field({ label, children, required, help, error, id }: FieldProps) {
  const generated = useId();
  const child = Children.only(children);
  const controlId = id || (isValidElement<{ id?: string }>(child) && child.props.id) || `kit-field-${generated}`;
  const helpId = `${controlId}-help`;
  const errorId = `${controlId}-error`;
  const describedBy = [help ? helpId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  const control = cloneElement(child as ReactElement<Record<string, unknown>>, {
    id: controlId,
    'aria-describedby': describedBy,
    'aria-invalid': error ? true : undefined,
    'aria-required': required || undefined,
  });
  return (
    <div className="sail-kit-field" style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', minWidth: 0 }}>
      <label htmlFor={controlId} style={{ fontSize: 'var(--text-14)', lineHeight: 'var(--lh-14)', fontWeight: 600, color: 'var(--text-secondary)' }}>
        {label}
        {required && <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}> (required)</span>}
      </label>
      {control}
      {help && <p id={helpId} style={{ ...supportText, color: 'var(--text-muted)' }}>{help}</p>}
      {error && <p id={errorId} style={{ ...supportText, color: 'var(--status-negative)' }}>{error}</p>}
    </div>
  );
}

/* ── Card ────────────────────────────────────────────────── */
interface CardProps {
  children: ReactNode;
  dense?: boolean;
  variant?: 'flat' | 'raised';
  /** Makes the whole card a native button. */
  onActivate?: () => void;
  ariaLabel?: string;
  style?: CSSProperties;
}

/** When to use: the standard neutral surface for grouped content; pass onActivate only when the whole card is one action. */
export function Card({ children, dense, variant = 'flat', onActivate, ariaLabel, style }: CardProps) {
  const base: CSSProperties = {
    background: 'var(--surface-card)',
    border: '1px solid var(--kit-card-border, var(--border-subtle))',
    borderRadius: 'var(--radius)',
    padding: dense ? 'var(--space-4)' : 'var(--space-5)',
    boxShadow: variant === 'raised' ? 'var(--shadow-raised)' : 'none',
    color: 'var(--text-primary)',
    minWidth: 0,
  };
  if (onActivate) {
    return (
      <button
        type="button"
        className="sail-kit-card"
        aria-label={ariaLabel}
        onClick={onActivate}
        style={{ ...base, display: 'block', width: '100%', margin: 0, textAlign: 'left', font: 'inherit', cursor: 'pointer', appearance: 'none', ...style }}
      >
        {children}
      </button>
    );
  }
  return <div className="sail-kit-card" aria-label={ariaLabel} style={{ ...base, ...style }}>{children}</div>;
}

/* ── Dialog ──────────────────────────────────────────────── */
interface DialogProps {
  open: boolean;
  onClose: () => void;
  /** Accessible name; also the visible heading unless `title` is given. */
  label: string;
  title?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** Visible label of the close control (icon-only by default). */
  closeLabel?: string;
  /** Layer: 'modal' (default) or 'confirm' for a nested confirmation. */
  layer?: 'modal' | 'confirm';
}

/** When to use: a managed modal task that must block the page; closes via Escape or the close control only (never the scrim). */
export function Dialog({ open, onClose, label, title, children, footer, closeLabel = 'Close', layer = 'modal' }: DialogProps) {
  const panel = useRef<HTMLDivElement>(null);
  useDialogFocus(panel, open ? label : null, onClose);
  if (!open) return null;
  return createPortal(
    <div
      data-ui="kit-scrim"
      style={{
        position: 'fixed', inset: 0, background: 'var(--overlay-scrim)',
        zIndex: layer === 'confirm' ? 'var(--z-confirm)' : 'var(--z-modal)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className="sail-kit-dialog"
        style={{
          width: 'min(640px, calc(100vw - 32px))', maxHeight: 'calc(100dvh - 32px)',
          display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', boxSizing: 'border-box',
          padding: 'var(--kit-dialog-pad, var(--space-5))', borderRadius: 'var(--radius)',
          boxShadow: 'var(--shadow-modal)', background: 'var(--surface-card)', color: 'var(--text-primary)',
          fontFamily: 'var(--font-ui)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-4)' }}>
          <h2 style={{ margin: 0, fontSize: 'var(--text-24)', lineHeight: 'var(--lh-24)', fontWeight: 600 }}>{title ?? label}</h2>
          <button
            type="button"
            aria-label={closeLabel}
            data-ui="kit-close"
            onClick={onClose}
            style={{
              flex: '0 0 auto', width: 40, height: 40, margin: 0, padding: 0, border: '1px solid transparent',
              borderRadius: 'var(--radius)', background: 'transparent', color: 'var(--text-secondary)',
              fontSize: 'var(--text-20)', lineHeight: 'var(--lh-20)', cursor: 'pointer',
            }}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
        <div data-ui="kit-dialog-body" style={{ overflowY: 'auto', minHeight: 0, flex: '1 1 auto', fontSize: 'var(--text-16)', lineHeight: 'var(--lh-16)' }}>
          {children}
        </div>
        {footer && <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 'var(--space-2)' }}>{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* ── ConfirmDialog ───────────────────────────────────────── */
type ActionVariant = 'primary' | 'secondary' | 'danger' | 'quiet';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  /** What will happen if the user confirms (the consequence, plainly). */
  consequence: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  cancelLabel?: string;
  confirmVariant?: ActionVariant;
  cancelVariant?: ActionVariant;
  busy?: boolean;
  layer?: 'modal' | 'confirm';
}

/** When to use: confirm a consequential (often destructive) action with one explicit confirm and one cancel. */
export function ConfirmDialog({
  open, title, consequence, confirmLabel, onConfirm, onCancel, cancelLabel = 'Cancel',
  confirmVariant = 'primary', cancelVariant = 'secondary', busy, layer = 'confirm',
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      label={title}
      layer={layer}
      footer={(
        <>
          <ActionButton variant={cancelVariant} onClick={onCancel} disabled={busy}>{cancelLabel}</ActionButton>
          <ActionButton variant={confirmVariant} onClick={onConfirm} busy={busy}>{confirmLabel}</ActionButton>
        </>
      )}
    >
      <div className="sail-kit-confirm">
        <p style={{ margin: 0, color: 'var(--text-secondary)' }}>{consequence}</p>
      </div>
    </Dialog>
  );
}

/* ── Banner ──────────────────────────────────────────────── */
export type BannerTone = 'info' | 'success' | 'warning' | 'error';

const BANNER_TONE: Record<BannerTone, { fg: string; bg: string }> = {
  info: { fg: 'var(--brand-700)', bg: 'var(--brand-50)' },
  success: { fg: 'var(--status-positive)', bg: 'var(--status-positive-soft)' },
  warning: { fg: 'var(--status-warning)', bg: 'var(--status-warning-soft)' },
  error: { fg: 'var(--status-negative)', bg: 'var(--status-negative-soft)' },
};

interface BannerProps {
  tone?: BannerTone;
  children: ReactNode;
  /** Shows an icon-only Dismiss button; the banner hides itself after calling this. */
  onDismiss?: () => void;
  dismissible?: boolean;
  style?: CSSProperties;
}

/** When to use: an inline page/section status message (validation summary, save result, degraded state). */
export function Banner({ tone = 'info', children, onDismiss, dismissible, style }: BannerProps) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  const { fg, bg } = BANNER_TONE[tone];
  const urgent = tone === 'error';
  return (
    <div
      className="sail-kit-banner"
      role={urgent ? 'alert' : 'status'}
      aria-live={urgent ? 'assertive' : 'polite'}
      data-tone={tone}
      style={{
        display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)',
        padding: 'var(--space-3) var(--space-4)', background: bg, color: fg,
        borderLeft: `4px solid ${fg}`, borderRadius: 'var(--radius-sm)',
        fontSize: 'var(--text-14)', lineHeight: 'var(--lh-14)', ...style,
      }}
    >
      <div style={{ flex: '1 1 auto', minWidth: 0 }}>{children}</div>
      {(onDismiss || dismissible) && (
        <button
          type="button"
          aria-label="Dismiss"
          data-ui="kit-dismiss"
          onClick={() => { setHidden(true); onDismiss?.(); }}
          style={{
            flex: '0 0 auto', width: 32, height: 32, margin: 0, padding: 0, border: '1px solid transparent',
            borderRadius: 'var(--radius-sm)', background: 'transparent', color: 'inherit', cursor: 'pointer',
            fontSize: 'var(--text-16)', lineHeight: 'var(--lh-16)',
          }}
        >
          <span aria-hidden="true">×</span>
        </button>
      )}
    </div>
  );
}

/* ── Toast ───────────────────────────────────────────────── */
interface ToastItem { id: number; message: ReactNode; tone: BannerTone }

let toastItems: ToastItem[] = [];
let toastSeq = 0;
let toastRoot: Root | null = null;
let toastHost: HTMLElement | null = null;
const toastTimers = new Map<number, number>();

function ToastStack({ items }: { items: ToastItem[] }) {
  return (
    <div
      data-ui="kit-toast-stack"
      style={{
        position: 'fixed', right: 'var(--space-4)', bottom: 'var(--space-4)', zIndex: 'var(--z-modal)',
        display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', width: 'min(360px, calc(100vw - 32px))',
      }}
    >
      {items.map(item => (
        <div key={item.id} className="sail-kit-toast" style={{ boxShadow: 'var(--shadow-raised)', borderRadius: 'var(--radius-sm)', background: 'var(--surface-card)' }}>
          <Banner tone={item.tone} onDismiss={() => dismissToast(item.id)}>{item.message}</Banner>
        </div>
      ))}
    </div>
  );
}

function renderToasts() {
  if (typeof document === 'undefined') return;
  if (!toastHost || !toastHost.isConnected) {
    toastRoot?.unmount();
    toastHost = document.createElement('div');
    toastHost.setAttribute('data-ui', 'kit-toast-host');
    document.body.appendChild(toastHost);
    toastRoot = createRoot(toastHost);
  }
  toastRoot?.render(<ToastStack items={toastItems} />);
}

/** When to use: brief, non-blocking confirmation of a completed action; returns an id for dismissToast. */
export function toast(message: ReactNode, { tone = 'info', duration = 4000 }: { tone?: BannerTone; duration?: number } = {}): number {
  const id = ++toastSeq;
  toastItems = [...toastItems, { id, message, tone }];
  if (duration > 0) toastTimers.set(id, window.setTimeout(() => dismissToast(id), duration));
  renderToasts();
  return id;
}

/** When to use: remove one toast now (or every toast when called without an id). */
export function dismissToast(id?: number) {
  const ids = id === undefined ? toastItems.map(item => item.id) : [id];
  ids.forEach(key => {
    const timer = toastTimers.get(key);
    if (timer !== undefined) window.clearTimeout(timer);
    toastTimers.delete(key);
  });
  const before = toastItems.length;
  toastItems = toastItems.filter(item => !ids.includes(item.id));
  if (toastItems.length !== before || id === undefined) renderToasts();
}

/* ── Skeleton ────────────────────────────────────────────── */
interface SkeletonProps {
  width?: CSSProperties['width'];
  height?: CSSProperties['height'];
  style?: CSSProperties;
}

/** When to use: a decorative placeholder that holds layout while content loads (pair with one role=status line). */
export function Skeleton({ width = '100%', height = 16, style }: SkeletonProps) {
  const reduced = useReducedMotion();
  return (
    <span
      aria-hidden="true"
      className="sail-kit-skeleton"
      data-motion={reduced ? 'static' : 'pulse'}
      style={{
        display: 'block', width, height, background: 'var(--surface-subtle)', borderRadius: 'var(--radius-sm)',
        animation: reduced ? 'none' : 'sail-kit-pulse 1.4s ease-in-out infinite', ...style,
      }}
    />
  );
}

/** When to use: initial table loading — header plus five 44px placeholder rows in standard table geometry. */
export function TableSkeleton({ columns = 4 }: { columns?: number }) {
  const cols = Array.from({ length: Math.max(1, columns) }, (_, i) => i);
  const cell: CSSProperties = { padding: 'var(--space-3) var(--space-4)', borderBottom: '1px solid var(--border-subtle)', textAlign: 'left' };
  return (
    <div aria-hidden="true" data-ui="kit-table-skeleton" style={{ maxWidth: '100%', overflowX: 'auto', minWidth: 0 }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--text-14)', lineHeight: 'var(--lh-14)' }}>
        <thead>
          <tr style={{ background: 'var(--surface-page)' }}>
            {cols.map(c => <th key={c} style={cell}><Skeleton width="60%" height={12} /></th>)}
          </tr>
        </thead>
        <tbody>
          {[0, 1, 2, 3, 4].map(r => (
            <tr key={r} data-ui="kit-skeleton-row" style={{ height: 44 }}>
              {cols.map(c => <td key={c} style={cell}><Skeleton width={c === 0 ? '80%' : '50%'} height={12} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ── PageHeader ──────────────────────────────────────────── */
interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  crumbs?: Crumb[];
  homeLabel?: string;
  onHome?: () => void;
  /** Sets document.title while mounted; the previous title is restored on unmount. */
  pageTitle?: string;
}

/** Sets document.title while mounted and restores the previous title
 *  on unmount. Sibling of PageHeader's pageTitle effect for pages that
 *  render their own header markup instead of the kit PageHeader.
 *  `undefined` is a no-op (UX-52: opt-in surfaces — the effect must stay
 *  unconditional, so the guard lives here). */
export function usePageTitle(title: string | undefined): void {
  useEffect(() => {
    if (title === undefined) return;
    const previous = document.title;
    document.title = title;
    return () => { document.title = previous; };
  }, [title]);
}

/** When to use: the single header for every content surface (breadcrumbs, h1, subtitle, actions). */
export function PageHeader({ title, subtitle, actions, crumbs, homeLabel, onHome, pageTitle }: PageHeaderProps) {
  useEffect(() => {
    if (pageTitle === undefined) return;
    const previous = document.title;
    document.title = pageTitle;
    return () => { document.title = previous; };
  }, [pageTitle]);
  return (
    <header
      className="sail-kit-pageheader"
      style={{
        display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'space-between',
        gap: 'var(--space-4)', marginBottom: 'var(--space-5)',
      }}
    >
      <div style={{ flex: '1 1 320px', minWidth: 0 }}>
        {crumbs && <Breadcrumbs crumbs={crumbs} homeLabel={homeLabel} onHome={onHome} />}
        <h1 style={{ margin: 0, fontSize: 'var(--text-32)', lineHeight: 'var(--lh-32)', fontWeight: 700, color: 'var(--text-primary)' }}>{title}</h1>
        {subtitle && (
          <p style={{ margin: 'var(--space-2) 0 0', maxWidth: '70ch', fontSize: 'var(--text-14)', lineHeight: 'var(--lh-14)', color: 'var(--text-secondary)' }}>
            {subtitle}
          </p>
        )}
      </div>
      {actions && (
        <div data-ui="kit-pageheader-actions" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
          {actions}
        </div>
      )}
    </header>
  );
}
