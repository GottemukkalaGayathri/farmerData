import { useEffect, useState, type ReactNode } from 'react';
import { ApiError, apiRequest } from '../api/client';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'user';
  isActive: boolean;
  isSuperAdmin: boolean;
  mustChangePassword: boolean;
}

const AUTH_USER_CACHE_KEY = 'farmersdata_auth_user';

function readCachedUser(): AuthUser | null {
  try {
    const value = sessionStorage.getItem(AUTH_USER_CACHE_KEY);
    return value ? JSON.parse(value) as AuthUser : null;
  } catch { return null; }
}

export function cacheAuthUser(user: AuthUser): void {
  try { sessionStorage.setItem(AUTH_USER_CACHE_KEY, JSON.stringify(user)); } catch { /* Storage may be disabled. */ }
}

export function clearCachedAuthUser(): void {
  try { sessionStorage.removeItem(AUTH_USER_CACHE_KEY); } catch { /* Storage may be disabled. */ }
}

interface AuthGateProps {
  children: (user: AuthUser) => ReactNode;
  allowPasswordChange?: boolean;
  adminOnly?: boolean;
}

export function AuthGate({ children, allowPasswordChange = false, adminOnly = false }: AuthGateProps) {
  const [user, setUser] = useState<AuthUser | null>(readCachedUser);
  const [checking, setChecking] = useState(() => !readCachedUser());
  const [connectionError, setConnectionError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    if (!user) setChecking(true);
    setConnectionError('');
    apiRequest<{ user: AuthUser }>('/auth/me')
      .then(({ user: current }) => {
        if (!active) return;
        if (adminOnly && current.role !== 'admin') {
          window.location.replace('/access-denied');
          return;
        }
        if (current.mustChangePassword && !allowPasswordChange) {
          window.location.replace('/admin/change-password');
          return;
        }
        setUser(current);
        cacheAuthUser(current);
        setChecking(false);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        if (cause instanceof ApiError && cause.status === 401) {
          clearCachedAuthUser();
          setUser(null);
          window.location.replace('/login');
          return;
        }
        if (!user) setConnectionError(cause instanceof Error ? cause.message : 'Could not check your secure session.');
        setChecking(false);
      });
    return () => { active = false; };
  }, [allowPasswordChange, adminOnly, retryCount]);

  if (checking && !user) return <main className="auth-checking"><span className="spinner" /> Checking your secure connection…</main>;
  if (connectionError) return <main className="auth-checking"><section className="auth-check-error" role="alert"><h1>Could not connect</h1><p>{connectionError}</p><div><button type="button" onClick={() => setRetryCount((value) => value + 1)}>Try again</button><a href="/login">Go to sign in</a></div></section></main>;
  if (!user || (user.mustChangePassword && !allowPasswordChange)) return null;
  return <>{children(user)}</>;
}
