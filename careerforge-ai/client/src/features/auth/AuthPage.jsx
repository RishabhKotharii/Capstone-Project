import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { signedIn } from './authSlice.js';
import { api, errorMessage } from '../../lib/api.js';
export function AuthPage({ register = false }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dispatch = useDispatch();
  const nav = useNavigate();
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const r = await api.post(
        `/api/auth/${register ? 'register' : 'login'}`,
        register ? { name, email, password } : { email, password },
      );
      dispatch(signedIn(r.data));
      nav('/dashboard');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth-page">
      <section className="auth-intro">
        <div className="brand light">
          <span className="brand-mark">CF</span>
          <span>
            CareerForge<span className="brand-ai"> AI</span>
          </span>
        </div>
        <div className="auth-story">
          <div className="pill">
            <span className="pulse-dot" /> MADE FOR YOUR NEXT INTERVIEW
          </div>
          <h1>
            Prepare with
            <br />
            <em>purpose.</em>
          </h1>
          <p>
            Your job description becomes the blueprint for focused practice, a sharper resume, and a
            clear plan forward.
          </p>
          <div className="auth-proof">
            <span>01</span>
            <div>
              One target role
              <br />
              <small>Every step stays relevant</small>
            </div>
            <span>02</span>
            <div>
              Your own experience
              <br />
              <small>No made-up resume claims</small>
            </div>
          </div>
        </div>
        <div className="auth-footer">Private by design · Your profile stays yours</div>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <span className="eyebrow">
            CAREERFORGE AI / {register ? 'CREATE ACCOUNT' : 'WELCOME BACK'}
          </span>
          <h2>{register ? 'Start building your edge' : 'Sign in to continue'}</h2>
          <p className="muted">
            {register
              ? 'Create a free account to start your preparation workspace.'
              : 'Your preparation workspace is ready when you are.'}
          </p>
          {error && <div className="form-alert">{error}</div>}
          <form onSubmit={submit} className="form-stack">
            {register && (
              <label>
                Full name
                <input
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                />
              </label>
            )}
            <label>
              Email address
              <input
                required
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </label>
            <label>
              Password
              <input
                required
                minLength={8}
                type="password"
                autoComplete={register ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
              />
            </label>
            <button className="button primary full" disabled={busy}>
              {busy ? 'Please wait…' : register ? 'Create free account' : 'Sign in'} <span>→</span>
            </button>
          </form>
          <div className="auth-switch">
            {register ? 'Already have an account?' : 'New to CareerForge?'}{' '}
            <Link to={register ? '/login' : '/register'}>
              {register ? 'Sign in' : 'Create an account'}
            </Link>
          </div>
          <div className="free-note">
            ✳ &nbsp;Free to use. AI feedback grounded in your own profile.
          </div>
        </div>
      </section>
    </main>
  );
}
