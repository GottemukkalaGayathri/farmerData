import { useState } from 'react';
import { apiRequest } from '../api/client';

export function AccessDeniedPage() {
  const [signingOut, setSigningOut] = useState(false);
  async function signOut() {
    setSigningOut(true);
    try { await apiRequest('/auth/logout', { method: 'POST' }); } finally { window.location.assign('/login'); }
  }
  return <main className="access-denied-page"><div className="access-denied-card"><span className="access-denied-icon">⌑</span><span className="page-eyebrow">ADMINISTRATOR ACCESS</span><h1>This page is for admins.</h1><p>Your account doesn’t have the role needed to open this dashboard.</p><button className="admin-primary-link" type="button" onClick={() => void signOut()} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'}</button></div></main>;
}
