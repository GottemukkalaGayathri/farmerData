import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiRequest } from '../api/client';
import { cacheAuthUser, type AuthUser } from '../components/AuthGate';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    if (new URLSearchParams(window.location.search).get('passwordChanged') === '1') {
      setNotice('Your password was changed. Sign in with your new password.');
    }
    apiRequest<{ user: AuthUser }>('/auth/me')
      .then(({ user }) => { if (active) window.location.replace(user.mustChangePassword ? '/admin/change-password' : '/admin/dashboard'); })
      .catch((cause: unknown) => {
        if (!active) return;
        setChecking(false);
        if (!(cause instanceof ApiError && cause.status === 401)) {
          setError(cause instanceof Error ? cause.message : 'Could not check your secure session.');
        }
      });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!email.trim()) { setError('Enter your email address.'); return; }
    if (!password) { setError('Enter your password.'); return; }
    setLoading(true);
    try {
      const response = await apiRequest<{ user: AuthUser }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      cacheAuthUser(response.user);
      window.location.assign(response.user.mustChangePassword ? '/admin/change-password' : '/admin/dashboard');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'We couldn’t sign you in. Please try again.');
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <section className="login-art-panel"><a className="admin-brand login-brand" href="/register"><span className="brand-mark">F</span><span>Farmers<span className="brand-light">Data</span></span></a><div className="login-art-copy"><span className="login-orbit orbit-a"/><span className="login-orbit orbit-b"/><div className="login-overline"><span/> FARMERSDATA NETWORK</div><h1>Every strong<br />farm story starts<br />with <em>care.</em></h1><p>A thoughtful space to support the people growing our food and shaping a more connected future.</p><div className="login-art-rule"/><div className="login-art-note"><span>✳</span> Built for the people who grow our food</div></div><div className="login-art-footer">© {new Date().getFullYear()} FARMERSDATA</div></section>
      <section className="login-form-panel"><div className="login-mobile-brand"><span className="brand-mark">F</span><span>Farmers<span className="brand-light">Data</span></span></div><div className="login-form-wrap"><div className="login-icon">⌑</div><div className="login-kicker">ADMIN PORTAL</div><h2>Welcome back</h2><p className="login-subtitle">Sign in to continue to your workspace.</p>
        {notice && <div className="login-notice" role="status"><span>✓</span>{notice}</div>}
        {error && <div className="login-error" role="alert"><span>!</span>{error}</div>}
        <form className="login-form" onSubmit={(event) => void submit(event)} noValidate>
          <label htmlFor="login-email">Email address</label><div className="login-input-wrap"><span className="login-input-icon">✉</span><input id="login-email" type="email" autoComplete="username" placeholder="name@company.com" value={email} onChange={(event) => setEmail(event.target.value)} disabled={loading || checking} /></div>
          <div className="login-password-label"><label htmlFor="login-password">Password</label><span>Secure sign in</span></div><div className="login-input-wrap"><span className="login-input-icon">♙</span><input id="login-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} disabled={loading || checking} /><button type="button" className="password-toggle" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button></div>
          <button className="login-submit" type="submit" disabled={loading || checking}>{loading ? <><span className="spinner"/> Signing in…</> : checking ? 'Checking session…' : <>Sign in <span>→</span></>}</button>
        </form><p className="login-help">Need access? <a href="/register">Register as a farmer</a></p></div><footer className="login-footer"><span>Protected administrator access</span><span>FarmersData <b>✳</b></span></footer></section>
    </main>
  );
}
