import { useEffect, useState } from 'react';
import { api, errorMessage } from '../../lib/api.js';
import { AiNotice } from '../../components/ai/AiNotice.jsx';
export function ProjectsPage() {
  const [jdId, setJdId] = useState(localStorage.getItem('careerforge-target') || '');
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const sync = () => {
      setJdId(localStorage.getItem('careerforge-target') || '');
      setData(null);
    };
    window.addEventListener('careerforge:target-change', sync);
    return () => window.removeEventListener('careerforge:target-change', sync);
  }, []);
  useEffect(() => {
    let alive = true;
    if (!jdId) return;
    api
      .get(`/api/projects/for-jd/${jdId}`)
      .then((r) => alive && setData(r.data.recommendation))
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [jdId]);
  async function recommend() {
    setBusy(true);
    setError('');
    try {
      const r = await api.post('/api/projects/recommend', { jdId });
      setData(r.data.recommendation);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page-wrap">
      <div className="page-title-row">
        <div>
          <span className="eyebrow">LEARN BY BUILDING</span>
          <h1>Project ideas</h1>
          <p className="muted">
            Choose a scoped portfolio project that gives you evidence for skills in this role.
          </p>
        </div>
      </div>
      {error && <div className="form-alert">{error}</div>}
      {!jdId ? (
        <div className="surface-card empty-state large-empty">
          <h2>Choose a target role first</h2>
          <p>Recommendations use your selected job description and profile.</p>
        </div>
      ) : (
        <>
          <section className="surface-card project-intro">
            <div>
              <span className="card-kicker">PERSONALIZED PROJECTS</span>
              <h2>Turn a skill gap into something you can show.</h2>
              <p className="muted">
                Recommendations are project proposals. Resume bullet drafts are future templates;
                use them only after you complete and verify the work.
              </p>
            </div>
            <button className="button primary" disabled={busy} onClick={recommend}>
              {busy ? 'Generating ideas…' : data ? 'Suggest different ideas' : 'Recommend projects'}{' '}
              <span>→</span>
            </button>
          </section>
          {data && (
            <>
              <AiNotice ai={data.ai} />
              <div className="surface-card project-gap">
                <b>Skills to demonstrate</b>
                <div className="skill-pills">
                  {data.missingSkills.length ? (
                    data.missingSkills.map((x) => <span key={x}>{x}</span>)
                  ) : (
                    <span>
                      Your listed role skills already appear in your profile. These ideas deepen
                      that evidence.
                    </span>
                  )}
                </div>
              </div>
              <div className="project-grid">
                {data.projects.map((p, i) => (
                  <article className="surface-card project-card" key={`${p.title}-${i}`}>
                    <div className="project-card-top">
                      <span className="project-index">0{i + 1}</span>
                      <span className="difficulty-badge">
                        {p.difficulty}
                        {p.estimatedWeeks ? ` · ~${p.estimatedWeeks} wk` : ''}
                      </span>
                    </div>
                    <h2>{p.title}</h2>
                    <p className="muted">{p.summary}</p>
                    {p.whyItHelps && (
                      <>
                        <b className="project-label">WHY IT HELPS</b>
                        <p className="muted">{p.whyItHelps}</p>
                      </>
                    )}
                    {p.skillsCovered?.length > 0 && (
                      <>
                        <b className="project-label">SHOWS EVIDENCE OF</b>
                        <div className="skill-pills">
                          {p.skillsCovered.map((s) => (
                            <span className="skill-match" key={s}>
                              {s}
                            </span>
                          ))}
                        </div>
                      </>
                    )}
                    <b className="project-label">TECH STACK</b>
                    <div className="skill-pills">
                      {p.techStack.map((s) => (
                        <span key={s}>{s}</span>
                      ))}
                    </div>
                    <b className="project-label">BUILD CHECKLIST</b>
                    <ul>
                      {p.features.map((x) => (
                        <li key={x}>{x}</li>
                      ))}
                    </ul>
                    <div className="resume-template">
                      <small>FUTURE RESUME BULLET · EDIT AFTER COMPLETION</small>
                      <p>{p.resumeBullet}</p>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
