import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { signedOut } from '../../features/auth/authSlice.js';
import { api, errorMessage } from '../../lib/api.js';
const links = [
  ['/dashboard', 'Overview', '◫'],
  ['/profile', 'My profile', '◉'],
  ['/jds', 'Job descriptions', '▤'],
  ['/resume', 'Resume studio', '▧'],
  ['/interview', 'Mock interview', '◉'],
  ['/quiz', 'Revision lab', '◫'],
  ['/roadmap', 'Prep roadmap', '▦'],
  ['/rolefit', 'Role fit', '◎'],
  ['/projects', 'Project ideas', '◇'],
];
export function Shell({ children }) {
  const user = useSelector((s) => s.auth.user);
  const dispatch = useDispatch();
  const nav = useNavigate();
  const [jds, setJds] = useState([]);
  const [target, setTarget] = useState(localStorage.getItem('careerforge-target') || '');
  const [error, setError] = useState('');
  const [theme, setTheme] = useState(localStorage.getItem('careerforge-theme') || 'light');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('careerforge-theme', theme);
  }, [theme]);
  useEffect(() => {
    const load = () =>
      api
        .get('/api/jd')
        .then((r) => setJds(r.data.jds))
        .catch((e) => setError(errorMessage(e)));
    load();
    window.addEventListener('careerforge:target-change', load);
    return () => window.removeEventListener('careerforge:target-change', load);
  }, []);
  useEffect(() => {
    if (jds.length && !jds.some((j) => j._id === target)) {
      setTarget(jds[0]._id);
      localStorage.setItem('careerforge-target', jds[0]._id);
    }
  }, [jds, target]);
  const choose = (value) => {
    setTarget(value);
    localStorage.setItem('careerforge-target', value);
    window.dispatchEvent(new Event('careerforge:target-change'));
  };
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">CF</span>
          <span>
            CareerForge<span className="brand-ai"> AI</span>
          </span>
        </div>
        <div className="nav-label">WORKSPACE</div>
        <nav>
          {links.map(([to, label, icon]) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <span className="nav-icon">{icon}</span>
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <span className="pulse-dot" />
            Free tier · mock AI enabled
          </div>
          <button
            className="user-row"
            onClick={() => {
              dispatch(signedOut());
              nav('/login');
            }}
          >
            <span className="avatar">{user?.name?.[0] || user?.email?.[0] || 'U'}</span>
            <span className="user-text">
              <b>{user?.name || 'Your account'}</b>
              <small>{user?.email}</small>
            </span>
            <span>↗</span>
          </button>
        </div>
      </aside>
      <main className="main-area">
        <header className="topbar">
          <div>
            <span className="eyebrow">YOUR PREPARATION SPACE</span>
            <strong>Build your next opportunity</strong>
          </div>
          <label className="target-select">
            <span>Target role</span>
            <select value={target} onChange={(e) => choose(e.target.value)}>
              <option value="">Select a job description</option>
              {jds.map((j) => (
                <option key={j._id} value={j._id}>
                  {j.roleTitle}
                  {j.company ? ` · ${j.company}` : ''}
                </option>
              ))}
            </select>
          </label>
          <button
            className="theme-toggle"
            type="button"
            onClick={() => setTheme((value) => (value === 'dark' ? 'light' : 'dark'))}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          >
            {theme === 'dark' ? '☼' : '◐'} <span>{theme === 'dark' ? 'Light' : 'Dark'} mode</span>
          </button>
        </header>
        {error && <div className="toast error-toast">{error}</div>}
        <div className="page-content">{children}</div>
      </main>
    </div>
  );
}
