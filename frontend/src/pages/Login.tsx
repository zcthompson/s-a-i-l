import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { api, setAuth, getAuthToken } from '../lib/api';
import { consumeSessionExpired, consumeSessionReturn, isInternalPath, resetSessionRedirect } from '../lib/sessionRedirect';
import { Field } from '../components/kit';
import { ActionButton } from '../components/ActionButton';
import { AlertTriangle, Check } from 'lucide-react';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.75rem',
  border: '1px solid var(--border-control)',
  borderRadius: 'var(--radius)',
  fontSize: 'var(--text-16)',
  boxSizing: 'border-box',
};

// UX-36/UX-46: fluid card — never wider than the viewport (320px phones).
const cardStyle: React.CSSProperties = {
  background: 'var(--neutral-0)',
  borderRadius: 'var(--radius)',
  padding: 'clamp(1rem, 5vw, 2rem)',
  width: 'min(100%, 380px)',
  maxWidth: '100%',
  boxSizing: 'border-box',
  boxShadow: 'var(--shadow-modal)',
};

export function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const [localRegisterEnabled, setLocalRegisterEnabled] = useState(true);
  const [ldapEnabled, setLdapEnabled] = useState(false);
  const [loginHint, setLoginHint] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const [regDepartment, setRegDepartment] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [emailError, setEmailError] = useState('');

  // Load public authentication settings and any session-expiry message.
  useEffect(() => {
    if (consumeSessionExpired()) setError('Session expired — please sign in again.');
    const token = getAuthToken();
    if (!token && typeof api.getAuthPublicSettings === 'function') {
      api.getAuthPublicSettings()
        .then((settings) => {
          setLocalRegisterEnabled(settings.local_register_enabled);
          setLdapEnabled(settings.ldap_enabled);
          setLoginHint(settings.login_hint || '');
          if (!settings.local_register_enabled) {
            setIsRegistering(false);
          }
        })
        .catch(() => {
          // Older backends may not expose public auth settings. Preserve the
          // legacy login/register experience when that endpoint is absent.
        });
    }
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const result = await api.login(username, password);
      setAuth(result.token, result.username, result.is_admin, result.role, result.sales_role ?? null);
      resetSessionRedirect();
      // FE-08: return to the pre-expiry destination (validated internal
      // path saved in sessionStorage), falling back to home. Credential
      // failures never reach here, so this only fires on a real login.
      const from = (location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null)?.from;
      const stateDestination = from ? `${from.pathname ?? '/'}${from.search ?? ''}${from.hash ?? ''}` : null;
      navigate(consumeSessionReturn() ?? (stateDestination && isInternalPath(stateDestination) ? stateDestination : '/'));
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = regEmail.trim();
    const nextEmailError = !email
      ? 'Enter your email address'
      : EMAIL_PATTERN.test(email) ? '' : 'Enter a valid email address, like name@example.com';
    setEmailError(nextEmailError);
    if (!username || !password) {
      setError('Enter username and password');
      return;
    }
    if (nextEmailError) {
      setError('');
      return;
    }
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      await api.register({
        username,
        email,
        password,
        display_name: username,
        department: regDepartment || undefined,
      });
      setIsRegistering(false);
      setRegEmail('');
      setError('');
      setSuccess('Registration successful — log in');
    } catch (err: any) {
      setError(err.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  // ── Login/Register form (not logged in) ───────────────────────────────────
  return (
    <main id="main-content" tabIndex={-1} style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 'var(--full-viewport, 100vh)',
      background: 'var(--gradient-brand-deep)',
      padding: 'var(--space-4)',
      boxSizing: 'border-box',
    }}>
      <div data-ui="login-card" style={cardStyle}>
        <img
          src="/sail_logo.svg"
          alt="S-A-I-L — OpenSource Sales and Intelligence Launchpad"
          style={{
            display: 'block',
            width: 'min(220px, 100%)',
            height: 'auto',
            margin: '0 auto 0.75rem',
            borderRadius: 'var(--radius)',
            objectFit: 'contain',
          }}
        />
        <h2 style={{ textAlign: 'center', color: 'var(--neutral-700)', marginBottom: '1.5rem' }}>
          OpenSource Sales and Intelligence Launchpad
        </h2>
        {isRegistering && localRegisterEnabled ? (
          /* Registration form */
          <form onSubmit={handleRegister} noValidate aria-label="Register">
            <div style={{ display: 'grid', gap: 'var(--space-3)', marginBottom: 'var(--space-4)' }}>
              <Field label="Username">
                <input id="register-username" type="text" name="username" autoComplete="username"
                  placeholder="e.g. jdoe" value={username}
                  onChange={(e) => setUsername(e.target.value)} style={inputStyle} />
              </Field>
              <Field label="Email" required error={emailError || undefined}>
                <input id="register-email" type="email" name="email" autoComplete="email"
                  placeholder="name@example.com" value={regEmail}
                  onChange={(e) => { setRegEmail(e.target.value); if (emailError) setEmailError(''); }}
                  style={inputStyle} />
              </Field>
              <Field label="Password" help="At least 12 characters.">
                <input id="register-password" type="password" name="password" autoComplete="new-password"
                  value={password} onChange={(e) => setPassword(e.target.value)} style={inputStyle} />
              </Field>
              <Field label="Department (optional)">
                <input id="register-department" type="text" name="department" autoComplete="organization-title"
                  value={regDepartment} onChange={(e) => setRegDepartment(e.target.value)} style={inputStyle} />
              </Field>
            </div>
            <ActionButton aria-label="Register a new account" type="submit" variant="primary" busy={loading}
              style={{ width: '100%', marginBottom: 'var(--space-2)' }}>
              {loading ? 'Registering...' : 'Register'}
            </ActionButton>
            <ActionButton aria-label="Back to login" variant="quiet" onClick={() => setIsRegistering(false)}
              style={{ width: '100%' }}>
              Back to Login
            </ActionButton>
          </form>
        ) : (
          /* Login form */
          <form onSubmit={handleLogin} aria-label="Log in">
            <div style={{ display: 'grid', gap: 'var(--space-3)', marginBottom: 'var(--space-4)' }}>
              <Field label="Username">
                <input id="login-username" type="text" name="username" autoComplete="username"
                  value={username} onChange={(e) => setUsername(e.target.value)} style={inputStyle} />
              </Field>
              <Field label="Password">
                <input id="login-password" type="password" name="password" autoComplete="current-password"
                  value={password} onChange={(e) => setPassword(e.target.value)} style={inputStyle} />
              </Field>
            </div>
            <ActionButton aria-label="Log in" type="submit" variant="primary" busy={loading}
              style={{ width: '100%', marginBottom: 'var(--space-2)' }}>
              {loading ? 'Logging in...' : 'Log in'}
            </ActionButton>
            {localRegisterEnabled ? (
              <ActionButton aria-label="Switch to registration" variant="quiet"
                onClick={() => { setError(''); setIsRegistering(true); }} disabled={loading}
                style={{ width: '100%' }}>
                Create an account
              </ActionButton>
            ) : (
              <p style={{ margin: '0.75rem 0 0', color: 'var(--text-muted)', textAlign: 'center', fontSize: 'var(--text-14)' }}>
                Self-registration is disabled — contact an administrator.
              </p>
            )}
          </form>
        )}
        {ldapEnabled && loginHint && (
          <p style={{ margin: '0.75rem 0 0', color: 'var(--text-muted)', textAlign: 'center', fontSize: 'var(--text-14)' }}>
            {loginHint}
          </p>
        )}
        {error && (
          <p role="alert" aria-live="assertive" style={{ color: 'var(--status-negative-on-soft)', background: 'var(--status-negative-soft)', borderLeft: '4px solid var(--status-negative)', padding: '12px 16px', textAlign: 'center', marginTop: '1rem' }}>
            <span aria-hidden="true"><AlertTriangle size="1em" aria-hidden style={{ verticalAlign: 'text-bottom' }} /> </span>{error}
          </p>
        )}
        {loading && <p role="status" aria-live="polite" style={{ color: 'var(--neutral-500)', textAlign: 'center' }}>Processing your request…</p>}
        {success && (
          <p role="status" aria-live="polite" style={{ color: 'var(--status-positive-on-soft)', background: 'var(--status-positive-soft)', borderLeft: '4px solid var(--status-positive)', padding: '12px 16px', textAlign: 'center', marginTop: '1rem' }}>
            <span aria-hidden="true"><Check size="1em" aria-hidden style={{ verticalAlign: 'text-bottom' }} /> </span>{success}
          </p>
        )}
      </div>
    </main>
  );
}
