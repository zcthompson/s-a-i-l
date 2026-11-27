/** UX-27: pure customer deep-link resolution (id wins; legacy name fallback). */
import { describe, it, expect } from 'vitest';
import {
  resolveCustomerName, canonicalCustomerParams, customerParamsMatch, applyCustomerParams,
  isCustomerIdPending, isOwnCustomerWrite,
} from '../src/lib/customerDeepLink';

const rows = [{ id: 3, name: 'Acme Manufacturing' }, { id: 9, name: 'Northwind Logistics' }];
const q = (s: string) => new URLSearchParams(s);

describe('resolveCustomerName', () => {
  it('customer_id wins over the legacy name param', () => {
    expect(resolveCustomerName(q('customer_id=9&customer=Acme+Manufacturing'), rows)).toBe('Northwind Logistics');
  });
  it('legacy ?customer=<name> still resolves (exact, case-sensitive)', () => {
    expect(resolveCustomerName(q('customer=Acme+Manufacturing'), rows)).toBe('Acme Manufacturing');
    expect(resolveCustomerName(q('customer=acme+manufacturing'), rows)).toBeNull();
  });
  it('legacy name resolves as-is before rows load (immediate restore)', () => {
    expect(resolveCustomerName(q('customer=Acme+Manufacturing'), null)).toBe('Acme Manufacturing');
  });
  it('an unknown or malformed customer_id resolves to null', () => {
    expect(resolveCustomerName(q('customer_id=404'), rows)).toBeNull();
    expect(resolveCustomerName(q('customer_id=abc&customer=Acme+Manufacturing'), rows)).toBeNull();
  });
  it('a customer_id is pending (null) until rows load', () => {
    expect(resolveCustomerName(q('customer_id=3'), null)).toBeNull();
    expect(isCustomerIdPending(q('customer_id=3'), null)).toBe(true);
    expect(isCustomerIdPending(q('customer_id=3'), rows)).toBe(false);
    expect(isCustomerIdPending(q('customer=Acme'), null)).toBe(false);
  });
  it('no params → null', () => {
    expect(resolveCustomerName(q('view=customers'), rows)).toBeNull();
  });
});

describe('canonical write', () => {
  it('a selection writes customer_id and drops the name param', () => {
    const next = q('view=customers&customer=Acme+Manufacturing&area=tasks');
    const wanted = canonicalCustomerParams('Acme Manufacturing', rows);
    expect(wanted).toEqual({ customer_id: '3', customer: null });
    applyCustomerParams(next, wanted);
    expect(next.get('customer_id')).toBe('3');
    expect(next.has('customer')).toBe(false);
    expect(next.get('area')).toBe('tasks');
    expect(customerParamsMatch(next, wanted)).toBe(true);
  });
  it('falls back to the name param when the row is not (yet) known', () => {
    expect(canonicalCustomerParams('Acme Manufacturing', null)).toEqual({ customer_id: null, customer: 'Acme Manufacturing' });
  });
  it('clearing the selection removes both params', () => {
    const next = q('customer_id=3&customer=x');
    applyCustomerParams(next, canonicalCustomerParams(null, rows));
    expect(next.toString()).toBe('');
  });
});

describe('internal-write guard (single slot)', () => {
  it('consumes only our own pending write', () => {
    expect(isOwnCustomerWrite('Acme Manufacturing', 'Acme Manufacturing')).toBe(true);
    expect(isOwnCustomerWrite(null, null)).toBe(true);
    expect(isOwnCustomerWrite(undefined, null)).toBe(false);
    expect(isOwnCustomerWrite('Acme Manufacturing', 'Northwind Logistics')).toBe(false);
  });
});
