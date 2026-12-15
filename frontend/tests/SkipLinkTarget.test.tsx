import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const { apiMock } = vi.hoisted(() => ({ apiMock: { getAuthPublicSettings: vi.fn(() => Promise.resolve({ local_register_enabled: true, ldap_enabled: false, login_hint: '' })) } }));
vi.mock('../src/lib/api', () => ({
  api: apiMock, setAuth: vi.fn(), clearAuth: vi.fn(), getAuthToken: () => null,
  getAuthUsername: () => null, getAuthIsAdmin: () => false, getAuthSalesRole: () => null,
}));
import { LoginPage } from '../src/pages/Login';
import { NotFound } from '../src/pages/NotFound';
afterEach(cleanup);

it('V39: Login provides the #main-content skip-link target', () => {
  const { container } = render(<MemoryRouter><LoginPage /></MemoryRouter>);
  const main = container.querySelector('main#main-content');
  expect(main).not.toBeNull();
  expect(main!.getAttribute('tabindex')).toBe('-1');
});

it('V39: NotFound provides the #main-content skip-link target', () => {
  const { container } = render(<MemoryRouter><NotFound path="/x" /></MemoryRouter>);
  const main = container.querySelector('main#main-content');
  expect(main).not.toBeNull();
  expect(main!.getAttribute('tabindex')).toBe('-1');
});
