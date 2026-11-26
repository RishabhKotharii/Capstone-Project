import { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../../lib/api.js';
export function JdLibraryPage() {
  const [jds, setJds] = useState([]);
  const [company, setCompany] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [expanded, setExpanded] = useState('');
  const input = useRef(null);
  async function load() {
    try {
      const r = await api.get('/api/jd');
      setJds(r.data.jds);
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const form = new FormData();
      form.append('company', company);
      form.append('roleTitle', roleTitle);
      if (file) form.append('file', file);
      if (text) form.append('text', text);
      const r = await api.post('/api/jd', form);
      const saved = r.data.jd;
      localStorage.setItem('careerforge-target', saved._id);
      window.dispatchEvent(new Event('careerforge:target-change'));
      setCompany('');
      setRoleTitle('');
      setText('');
      setFile(null);
      if (input.current) input.current.value = '';
      setNotice(`“${saved.roleTitle}” was parsed and added to your library.`);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function remove(id) {
    try {
      await api.delete(`/api/jd/${id}`);
      if (localStorage.getItem('careerforge-target') === id) {
        localStorage.removeItem('careerforge-target');
        window.dispatchEvent(new Event('careerforge:target-change'));
      }
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  return (
    <div className="page-wrap">
      <div className="page-title-row">
        <div>
          <span className="eyebrow">YOUR TARGET ROLES</span>
          <h1>Job descriptions</h1>
          <p className="muted">Add a role to anchor your resume and preparation around it.</p>
        </div>
        <div className="count-chip">
          {jds.length} {jds.length === 1 ? 'ROLE' : 'ROLES'}
        </div>
      </div>
      {error && <div className="form-alert">{error}</div>}
      {notice && <div className="success-alert">✓ &nbsp;{notice}</div>}
      <div className="jd-layout">
        <form className="surface-card jd-create" onSubmit={submit}>
          <div className="card-kicker">01 / ADD A TARGET</div>
          <h2>Start with the role</h2>
          <p className="muted">
            Paste the description or upload a PDF or DOCX. We’ll extract skills and key
            responsibilities.
          </p>
          <div className="field-grid">
            <label>
              Role title
              <input
                required
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="e.g. Junior Backend Engineer"
              />
            </label>
            <label>
              Company <span className="optional">Optional</span>
              <input
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Company name"
              />
            </label>
            <label className="span-two">
              Job description
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Paste the job description here…"
                rows={8}
              />
            </label>
          </div>
          <div className="upload-row">
            <input
              ref={input}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
            <span>{file ? `Attached: ${file.name}` : 'PDF or DOCX · max 8 MB'}</span>
          </div>
          <button className="button primary full" disabled={busy}>
            {busy ? 'Reading and parsing…' : 'Parse and save role'} <span>→</span>
          </button>
        </form>
        <section className="jd-library">
          <div className="section-heading">
            <div>
              <div className="card-kicker">02 / YOUR LIBRARY</div>
              <h2>Saved roles</h2>
            </div>
          </div>
          {!jds.length ? (
            <div className="surface-card empty-state">
              <span>▤</span>
              <h3>No roles yet</h3>
              <p>Add your first job description. Every next step will be tailored to it.</p>
            </div>
          ) : (
            jds.map((j) => (
              <article className="surface-card jd-card" key={j._id}>
                <div className="jd-card-top">
                  <div className="company-mark">
                    {(j.company || j.roleTitle || 'J')[0].toUpperCase()}
                  </div>
                  <div className="jd-card-heading">
                    <span className="eyebrow">{j.company || 'TARGET ROLE'}</span>
                    <h3>{j.roleTitle}</h3>
                  </div>
                  <button title="Delete role" className="icon-button" onClick={() => remove(j._id)}>
                    ×
                  </button>
                </div>
                <div className="skill-pills">
                  {(j.parsed?.mustHaveSkills || []).slice(0, 7).map((s) => (
                    <span key={s}>{s}</span>
                  ))}
                  {!j.parsed?.mustHaveSkills?.length && <span>Skills not detected</span>}
                </div>
                <div className="jd-card-bottom">
                  <span>
                    {j.parsed?.responsibilities?.length || 0} responsibilities ·{' '}
                    {j.parsed?.seniority || 'unspecified'} level
                  </span>
                  <button
                    className="inline-button"
                    onClick={() => setExpanded(expanded === j._id ? '' : j._id)}
                  >
                    {expanded === j._id ? 'Hide details' : 'View analysis'} ↗
                  </button>
                </div>
                {expanded === j._id && (
                  <div className="jd-analysis">
                    <b>Key responsibilities</b>
                    <ul>
                      {(j.parsed?.responsibilities || []).slice(0, 6).map((x, i) => (
                        <li key={i}>{x}</li>
                      ))}
                    </ul>
                    <b>Keywords</b>
                    <p>{(j.parsed?.keywords || []).join(' · ') || 'No keywords extracted'}</p>
                  </div>
                )}
              </article>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
