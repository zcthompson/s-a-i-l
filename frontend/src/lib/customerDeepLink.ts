/**
 * UX-27: customer deep links by id, with the legacy name param as fallback.
 *
 * Pure logic (no React, no DOM). The URL carries `?customer_id=<n>`; the
 * legacy `?customer=<name>` form still resolves. The app's internal
 * contract stays name-based, so resolution yields the customer NAME.
 */

export interface CustomerRow {
  id: number;
  name: string;
}

export const CUSTOMER_ID_PARAM = 'customer_id';
export const CUSTOMER_NAME_PARAM = 'customer';

/** The canonical customer params to write: null means "delete". */
export interface CustomerParams {
  customer_id: string | null;
  customer: string | null;
}

type ParamsLike = Pick<URLSearchParams, 'get'>;

/**
 * True when the URL names a customer by id but the customer list has not
 * loaded yet — callers must not treat the selection as "none" (and must not
 * drop the param) until rows arrive.
 */
export function isCustomerIdPending(params: ParamsLike, rows: readonly CustomerRow[] | null): boolean {
  return rows === null && params.get(CUSTOMER_ID_PARAM) !== null;
}

/**
 * Resolve the selected customer NAME from the URL.
 * - `customer_id` wins over `customer`; an id that matches no loaded row → null
 *   (also null while rows are not loaded — see isCustomerIdPending).
 * - legacy `customer=<name>`: case-sensitive exact match on a row name; before
 *   rows load the name is returned as-is (today's immediate restore).
 */
export function resolveCustomerName(params: ParamsLike, rows: readonly CustomerRow[] | null): string | null {
  const rawId = params.get(CUSTOMER_ID_PARAM);
  if (rawId !== null) {
    if (!rows || !/^\d+$/.test(rawId)) return null;
    const id = Number(rawId);
    return rows.find(r => r.id === id)?.name ?? null;
  }
  const name = params.get(CUSTOMER_NAME_PARAM);
  if (!name) return null;
  if (!rows) return name;
  return rows.some(r => r.name === name) ? name : null;
}

/**
 * Canonical params for a selection: writes customer_id and drops the name.
 * If the name is not (yet) in the loaded rows, falls back to the name param so
 * the selection is still restorable; null clears both.
 */
export function canonicalCustomerParams(name: string | null, rows: readonly CustomerRow[] | null): CustomerParams {
  if (!name) return { customer_id: null, customer: null };
  const row = rows?.find(r => r.name === name);
  return row ? { customer_id: String(row.id), customer: null } : { customer_id: null, customer: name };
}

export function customerParamsMatch(params: ParamsLike, wanted: CustomerParams): boolean {
  return (params.get(CUSTOMER_ID_PARAM) ?? null) === wanted.customer_id
    && (params.get(CUSTOMER_NAME_PARAM) ?? null) === wanted.customer;
}

export function applyCustomerParams(next: URLSearchParams, wanted: CustomerParams): void {
  if (wanted.customer_id !== null) next.set(CUSTOMER_ID_PARAM, wanted.customer_id);
  else next.delete(CUSTOMER_ID_PARAM);
  if (wanted.customer !== null) next.set(CUSTOMER_NAME_PARAM, wanted.customer);
  else next.delete(CUSTOMER_NAME_PARAM);
}

/**
 * Single-slot internal-write guard. `pending` is the resolved name of our
 * most recent write (undefined = nothing pending). Returns whether the URL
 * change is our own write landing (consume, do not re-apply).
 */
export function isOwnCustomerWrite(pending: string | null | undefined, resolved: string | null): boolean {
  return pending !== undefined && pending === resolved;
}
