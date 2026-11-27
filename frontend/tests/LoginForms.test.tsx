import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from '../src/pages/Login';

const { apiMock } = vi.hoisted(() => ({
  apiMock: {
    getAuthPublicSettings: vi.fn(),
    getPendingUsers: vi.fn(),
    approveUser: vi.fn(),
    login: vi.fn(),
    register: vi.fn(),
  },
}));

vi.mock('../src/lib/api', () => ({
  api: apiMock,
  setAuth: vi.fn(),
  clearAuth: vi.fn(),
  getAuthToken: () => null,
  getAuthUsername: () => null,
  getAuthIsAdmin: () => false,
  getAuthSalesRole: () => null,
}));

beforeEach(() => {
  Object.values(apiMock).forEach((mock) => mock.mockReset());
  apiMock.getAuthPublicSettings.mockResolvedValue({ local_register_enabled: true, ldap_enabled: false, login_hint: '' });
});
afterEach(cleanup);

const mount = () => render(<MemoryRouter><LoginPage /></MemoryRouter>);

async function openRegister() {
  mount();
  fireEvent.click(await screen.findByRole('button', { name: 'Switch to registration' }));
}

describe('Login form (UX-36)', () => {
  it('uses visible labels and the right autocomplete hints', async () => {
    mount();
    await screen.findByRole('button', { name: 'Switch to registration' });
    const user = screen.getByLabelText('Username');
    const pass = screen.getByLabelText('Password');
    expect(document.querySelector(`label[for="${user.id}"]`)?.textContent).toBe('Username');
    expect(user.getAttribute('autocomplete')).toBe('username');
    expect(pass.getAttribute('autocomplete')).toBe('current-password');
  });

  it('makes Log in the single primary action and Register quiet', async () => {
    mount();
    const register = await screen.findByRole('button', { name: 'Switch to registration' });
    const login = screen.getByRole('button', { name: 'Log in' });
    expect(login.getAttribute('data-variant')).toBe('primary');
    expect(login.getAttribute('type')).toBe('submit');
    expect(register.getAttribute('data-variant')).toBe('quiet');
    expect(register.getAttribute('type')).toBe('button');
  });

  it('keeps the card fluid so it never overflows a 320px viewport', async () => {
    const { container } = mount();
    await screen.findByRole('button', { name: 'Log in' });
    const card = container.querySelector<HTMLElement>('[data-ui="login-card"]')!;
    expect(card.style.width).toBe('min(100%, 380px)');
    expect(card.style.maxWidth).toBe('100%');
    expect(card.style.boxSizing).toBe('border-box');
    expect(container.innerHTML).not.toMatch(/width: (380|450)px/);
  });
});

describe('Register form (UX-36 / UX-37)', () => {
  it('labels every field with register autocomplete hints', async () => {
    await openRegister();
    expect(screen.getByLabelText('Username').getAttribute('autocomplete')).toBe('username');
    expect(screen.getByLabelText('Password').getAttribute('autocomplete')).toBe('new-password');
    const email = screen.getByLabelText(/^Email/) as HTMLInputElement;
    expect(email.type).toBe('email');
    expect(email.getAttribute('autocomplete')).toBe('email');
    expect(email.getAttribute('aria-required')).toBe('true');
  });

  it('is a real form: submitting (Enter) registers with the entered email', async () => {
    apiMock.register.mockResolvedValue({});
    await openRegister();
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pat' } });
    fireEvent.change(screen.getByLabelText(/^Email/), { target: { value: 'pat@example.test' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'synthetic-password-1' } });
    const form = screen.getByRole('form', { name: 'Register' });
    expect(form.tagName).toBe('FORM');
    fireEvent.submit(form);
    await waitFor(() => expect(apiMock.register).toHaveBeenCalledTimes(1));
    expect(apiMock.register).toHaveBeenCalledWith({
      username: 'pat',
      email: 'pat@example.test',
      password: 'synthetic-password-1',
      display_name: 'pat',
      department: undefined,
    });
  });

  it('requires a valid email and does not submit without one', async () => {
    await openRegister();
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'pat' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'synthetic-password-1' } });
    fireEvent.submit(screen.getByRole('form', { name: 'Register' }));
    const email = screen.getByLabelText(/^Email/);
    expect(await screen.findByText('Enter your email address')).toBeTruthy();
    expect(email.getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(email, { target: { value: 'not-an-email' } });
    fireEvent.submit(screen.getByRole('form', { name: 'Register' }));
    expect(await screen.findByText(/Enter a valid email address/)).toBeTruthy();
    expect(apiMock.register).not.toHaveBeenCalled();
  });
});
