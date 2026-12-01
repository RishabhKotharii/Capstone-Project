import { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../../lib/api.js';
import { AiBadge, AiNotice } from '../../components/ai/AiNotice.jsx';
const splitSkills = (text) =>
  text
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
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
  const [lastAi, setLastAi] = useState(null);
  const [editing, setEditing] = useState(null);
  const [working, setWorking] = useState('');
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
    setError('');
    setNotice('');
    if (!file && !text.trim()) {
      setError('Paste the job description or attach a PDF or DOCX file.');
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.append('company', company);
      form.append('roleTitle', roleTitle);
      // An attached file is the job description; pasted text is used only without a file.
      if (file) form.append('file', file);
      else form.append('text', text);
      const r = await api.post('/api/jd', form);
      const saved = r.data.jd;
      localStorage.setItem('careerforge-target', saved._id);
      window.dispatchEvent(new Event('careerforge:target-change'));
      setCompany('');
      setRoleTitle('');
      setText('');
      setFile(null);
      if (input.current) input.current.value = '';
      setLastAi(saved.analysis);
      setNotice(
        saved.analysis?.source === 'ai'
          ? `“${saved.roleTitle}” was analyzed by AI and added to your library. Review the extracted skills below.`
          : `“${saved.roleTitle}” was added to your library.`,
      );
      setExpanded(saved._id);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function saveSkills(id) {
    setWorking(id);
    setError('');
    try {
      await api.patch(`/api/jd/${id}`, {
        mustHaveSkills: splitSkills(editing.must),
        niceToHaveSkills: splitSkills(editing.nice),
      });
      setEditing(null);
      setNotice('Skills updated. Your preparation will use the corrected list.');
      window.dispatchEvent(new Event('careerforge:target-change'));
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setWorking('');
    }
  }
  async function reanalyze(id) {
    setWorking(id);
    setError('');
    setNotice('');
    try {
      const r = await api.post(`/api/jd/${id}/reanalyze`);
      setLastAi(r.data.jd.analysis);
      if (r.data.jd.analysis?.source === 'ai') setNotice('AI analysis refreshed.');
      window.dispatchEvent(new Event('careerforge:target-change'));
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setWorking('');
    }
  }
  async function remove(j) {
    if (
      !window.confirm(
        `Delete “${j.roleTitle}”? Its resumes, roadmap, interviews, quizzes, role-fit analysis, and project ideas will be deleted too.`,
      )
    )
      return;
    const id = j._id;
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
      <AiNotice ai={lastAi} />
      <div className="jd-layout">
        <form className="surface-card jd-create" onSubmit={submit}>
          <div className="card-kicker">01 / ADD A TARGET</div>
          <h2>Start with the role</h2>
          <p className="muted">
            Paste the description or upload a PDF or DOCX. We’ll extract skills and key
            responsibilities, and read the role title and company from it if you leave them blank.
          </p>
          <div className="field-grid">
            <label>
              Role title <span className="optional">Optional</span>
              <input
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="Detected from the JD if left blank"
              />
            </label>
            <label>
              Company <span className="optional">Optional</span>
              <input
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Detected from the JD if left blank"
              />
            </label>
            <label className="span-two">
              Job description
              <textarea
                value={file ? '' : text}
                onChange={(e) => setText(e.target.value)}
                disabled={Boolean(file)}
                placeholder={
                  file
                    ? `Using the attached file: ${file.name}`
                    : 'Paste the job description here, or attach a file below…'
                }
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
            {file && (
              <button
                type="button"
                className="button secondary small"
                onClick={() => {
                  setFile(null);
                  if (input.current) input.current.value = '';
                }}
              >
                Remove file
              </button>
            )}
          </div>
          <button className="button primary full" disabled={busy}>
            {busy ? 'Analyzing with AI… this can take a minute' : 'Analyze and save role'}{' '}
            <span>→</span>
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
                    <h3>
                      {j.roleTitle}
                      <AiBadge source={j.analysis?.source} />
                    </h3>
                  </div>
                  <button title="Delete role" className="icon-button" onClick={() => remove(j)}>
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
                    {j.parsed?.roleSummary && <p>{j.parsed.roleSummary}</p>}
                    <b>Required skills</b>
                    <p>{(j.parsed?.mustHaveSkills || []).join(' · ') || 'None extracted'}</p>
                    <b>Nice to have</b>
                    <p>{(j.parsed?.niceToHaveSkills || []).join(' · ') || 'None listed'}</p>
                    {editing?.id === j._id ? (
                      <div className="skill-editor">
                        <label>
                          Required skills (comma separated)
                          <textarea
                            value={editing.must}
                            onChange={(e) => setEditing({ ...editing, must: e.target.value })}
                          />
                        </label>
                        <label>
                          Nice-to-have skills (comma separated)
                          <textarea
                            value={editing.nice}
                            onChange={(e) => setEditing({ ...editing, nice: e.target.value })}
                          />
                        </label>
                        <div className="skill-editor-actions">
                          <button
                            className="button small primary"
                            disabled={working === j._id}
                            onClick={() => saveSkills(j._id)}
                          >
                            {working === j._id ? 'Saving…' : 'Save skills'}
                          </button>
                          <button
                            className="button small secondary"
                            onClick={() => setEditing(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="skill-editor-actions">
                        <button
                          className="button small secondary"
                          onClick={() =>
                            setEditing({
                              id: j._id,
                              must: (j.parsed?.mustHaveSkills || []).join(', '),
                              nice: (j.parsed?.niceToHaveSkills || []).join(', '),
                            })
                          }
                        >
                          Edit skills
                        </button>
                        <button
                          className="button small secondary"
                          disabled={working === j._id}
                          onClick={() => reanalyze(j._id)}
                        >
                          {working === j._id ? 'Analyzing…' : 'Re-run AI analysis'}
                        </button>
                      </div>
                    )}
                    {j.analysis?.source === 'fallback' && j.analysis?.message && (
                      <p className="muted">{j.analysis.message}</p>
                    )}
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
