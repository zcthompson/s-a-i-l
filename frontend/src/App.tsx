import { useEffect, useState } from 'react';
import { synchronizeAppearance } from './lib/accountAppearance';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useMatch } from 'react-router-dom';
import { Home } from './pages/Home';
import { LoginPage } from './pages/Login';
import { NotFound } from './pages/NotFound';
import { fetchCurrentUser, isAuthenticated } from './lib/auth';
import { useReducedMotion } from './lib/theme';
import './styles/mobile.css';
import './styles/theme.css';
import './styles/kit.css';

// Minimum gap between /auth/me/ refreshes triggered by window focus.
const USER_REFRESH_MIN_INTERVAL_MS = 30_000;
let lastUserRefresh = 0;

// Guard: an authenticated session is established at boot from /me/ (the
// cookie, not the in-memory token). The boot gate renders the login page
// only once the session check completes with no identity.
function AuthenticatedRoute({ children }: { children: JSX.Element }) {
  const location = useLocation();
  const [bootReady, setBootReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  useEffect(() => {
    let active = true;
    lastUserRefresh = Date.now();
    // Refresh roles + appearance from the server alongside the session check,
    // so the first render reflects the current is_admin/role (UX-08).
    // fetchCurrentUser never rejects; offline keeps the cached values.
    Promise.allSettled([
      synchronizeAppearance(),
      fetchCurrentUser(),
    ]).then(() => {
      if (!active) return;
      setHasSession(isAuthenticated());
      setBootReady(true);
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!hasSession) return;
    const onFocus = () => {
      if (Date.now() - lastUserRefresh < USER_REFRESH_MIN_INTERVAL_MS) return;
      lastUserRefresh = Date.now();
      void fetchCurrentUser();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [hasSession]);
  if (!bootReady) return <BootScreen />;
  if (!hasSession) {
    // Remember the intended destination (including any ?view= deep link)
    // so the post-login redirect returns the user to where they headed.
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  return children;
}

// UX-30: branded boot screen while appearance + roles sync. Full-viewport and
// centered so nothing jumps when the shell replaces it; static under reduced motion.
export function BootScreen() {
  const reduced = useReducedMotion();
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading S-A-I-L"
      data-testid="boot-screen"
      style={{
        minHeight: '100dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
        gap: 'var(--space-4)', background: 'var(--surface-page)', color: 'var(--text-primary)', fontFamily: 'var(--font-ui)',
      }}
    >
      <img src="/sail_logo.svg" alt="" aria-hidden="true" width={56} height={56} style={{ display: 'block' }} />
      <div style={{ fontSize: 'var(--text-20)', lineHeight: 'var(--lh-20)', fontWeight: 600, letterSpacing: '0.04em' }}>S-A-I-L</div>
      <span
        aria-hidden="true"
        data-testid="boot-spinner"
        data-motion={reduced ? 'static' : 'spin'}
        style={{
          width: 24, height: 24, boxSizing: 'border-box', borderRadius: '50%',
          border: '3px solid var(--border-subtle)', borderTopColor: 'var(--brand-500)',
          animation: reduced ? 'none' : 'sail-boot-spin 0.9s linear infinite',
        }}
      />
      <span style={{ fontSize: 'var(--text-14)', lineHeight: 'var(--lh-14)', color: 'var(--text-secondary)' }}>Loading your workspace…</span>
    </div>
  );
}

// Route to stay on login if already logged in
function RedirectIfAuthenticated({ children }: { children: JSX.Element }) {
  const location = useLocation();
  const [checked, setChecked] = useState(false);
  const [hasSession, setHasSession] = useState(false);
  useEffect(() => {
    let active = true;
    fetchCurrentUser().then(() => {
      if (!active) return;
      setHasSession(isAuthenticated());
      setChecked(true);
    });
    return () => { active = false; };
  }, []);
  if (!checked) return <BootScreen />;
  if (hasSession) {
    // Redirect to the page they were trying to access, or to home.
    // Preserve pathname AND search so deep links (?view=…) survive login.
    const from = location.state?.from as { pathname?: string; search?: string } | undefined;
    const to = from ? `${from.pathname ?? '/'}${from.search ?? ''}` : '/';
    return <Navigate to={to} replace />;
  }
  return children;
}

// UX audit #2: unknown routes used to silently bounce to the dashboard with
// no signal the destination didn't exist (a real problem for ?view=/
// ?customer= deep links). The catch-all now renders a 404 view with the
// unmatched path.
function NotFoundRoute() {
  const match = useMatch('/*');
  return <NotFound path={match?.params['*']} />;
}

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<RedirectIfAuthenticated><LoginPage /></RedirectIfAuthenticated>} />
        <Route
          path="/"
          element={
            <AuthenticatedRoute>
              <Home />
            </AuthenticatedRoute>
          }
        />
        <Route path="*" element={<NotFoundRoute />} />
      </Routes>
    </BrowserRouter>
  );
}
