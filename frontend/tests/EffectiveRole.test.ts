import { describe, expect, it } from 'vitest';
import { computeEffectiveRole, canCreateCustomers } from '../src/lib/auth';

describe('V5 effective role mirrors the backend', () => {
  it('precedence', () => {
    expect(computeEffectiveRole({ isAdmin: true, role: 'auditor', salesRole: 'rep' })).toBe('system_admin');
    expect(computeEffectiveRole({ isAdmin: false, role: 'ps_admin', salesRole: 'rep' })).toBe('ps_admin');
    expect(computeEffectiveRole({ isAdmin: false, role: 'auditor', salesRole: 'rep' })).toBe('rep');
    expect(computeEffectiveRole({ isAdmin: false, role: 'user', salesRole: 'auditor' })).toBe('auditor');
    expect(computeEffectiveRole({ isAdmin: false, role: 'auditor', salesRole: null })).toBe('auditor');
    expect(computeEffectiveRole({ isAdmin: false, role: 'user', salesRole: 'bogus' })).toBe('user');
  });
  it('create gate', () => {
    expect(canCreateCustomers({ isAdmin: false, role: 'user', salesRole: 'auditor' })).toBe(false);
    expect(canCreateCustomers({ isAdmin: false, role: 'auditor', salesRole: 'rep' })).toBe(true);
    expect(canCreateCustomers({ isAdmin: false, role: 'auditor', salesRole: null })).toBe(false);
    expect(canCreateCustomers({ isAdmin: false, role: 'ps_admin', salesRole: null })).toBe(false);
    expect(canCreateCustomers({ isAdmin: false, role: 'user', salesRole: null })).toBe(true);
    expect(canCreateCustomers({ isAdmin: true, role: 'user', salesRole: null })).toBe(true);
  });
});
