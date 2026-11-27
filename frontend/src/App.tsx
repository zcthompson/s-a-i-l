import { useEffect, useState } from 'react';
import { synchronizeAppearance } from './lib/accountAppearance';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useMatch } from 'react-router-dom';
import { Home } from './pages/Home';
import { LoginPage } from './pages/Login';
import { NotFound } from './pages/NotFound';
import { getAuthToken } from './lib/api';
import { fetchCurrentUser } from './lib/auth';
import { useReducedMotion } from './lib/theme';
import './styles/mobile.css';
import './styles/theme.css';
import './styles/kit.css';

// Minimum gap between /auth/me/ refreshes triggered by window focus.
const USER_REFRESH_MIN_INTERVAL_MS = 30_000;
let lastUserRefresh = 0;

// Guard: redirect to login only if no token exists.
// Prevents the redirect loop caused by navigation state updates by checking once.
function AuthenticatedRoute({ children }: { children: JSX.Element }) {
  const token = getAuthToken();
  const location = useLocation();
  const [readyToken, setReadyToken] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    // Refresh roles from the server alongside the appearance sync, so the
    // first render already reflects the current is_admin/role (UX-08).
    // fetchCurrentUser never rejects; offline keeps the cached values.
    if (token) {
      lastUserRefresh = Date.now();
      Promise.allSettled([
        synchronizeAppearance(),
        fetchCurrentUser(),
      ]).then(() => { if (active) setReadyToken(token); });
    }
    return () => { active = false; };
  }, [token]);
  useEffect(() => {
    if (!token) return;
    const onFocus = () => {
      if (Date.now() - lastUserRefresh < USER_REFRESH_MIN_INTERVAL_MS) return;
      lastUserRefresh = Date.now();
      void fetchCurrentUser();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [token]);
  if (!token) {
    // Remember the intended destination (including any ?view= deep link)
    // so the post-login redirect returns the user to where they headed.
    return <Navigate to="/login" replace state={{ from: location }} />;
  }
  if (readyToken !== token) return <BootScreen />;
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
      {!reduced && <style>{'@keyframes sail-boot-spin { to { transform: rotate(360deg); } }'}</style>}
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
  const token = getAuthToken();
  const location = useLocation();

  if (token) {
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
