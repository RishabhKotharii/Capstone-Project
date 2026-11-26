import { useEffect, useState } from 'react';
import { api, errorMessage } from '../../lib/api.js';
export function RoleFitPage() {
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
  async function analyze() {
    setBusy(true);
    setError('');
    try {
      const r = await api.post('/api/rolefit/analyze', { jdId });
      setData(r.data.analysis);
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
          <span className="eyebrow">FIT & CAREER SCOPE</span>
          <h1>Role fit</h1>
          <p className="muted">
            A transparent snapshot from your profile and the selected job description.
          </p>
        </div>
      </div>
      {error && <div className="form-alert">{error}</div>}
      {!jdId ? (
        <div className="surface-card empty-state large-empty">
          <h2>Choose a target role first</h2>
          <p>Select a job description in the top bar.</p>
        </div>
      ) : (
        <>
          <div className="surface-card rolefit-summary">
            <div className="rolefit-gauge" style={{ '--fit': `${data?.score || 0}%` }}>
              <div>
                <b>{data ? data.score : '—'}</b>
                <small>FIT / 100</small>
              </div>
            </div>
            <div>
              <span className="card-kicker">INDICATIVE MATCH</span>
              <h2>{data?.roleTitle || 'See how your profile aligns'}</h2>
              <p className="muted">
                Combines profile-to-role text similarity (60%) and required skill coverage (40%).
                Scores are guidance, not a hiring prediction.
              </p>
              <button className="button primary" disabled={busy} onClick={analyze}>
                {busy ? 'Analyzing…' : 'Analyze my fit'} <span>→</span>
              </button>
            </div>
            <div className="rolefit-subscore">
              <div>
                <span>Text similarity</span>
                <b>{data ? `${Math.round(data.embeddingSimilarity * 100)}%` : '—'}</b>
              </div>
              <div>
                <span>Skill coverage</span>
                <b>{data ? `${Math.round(data.skillCoverage * 100)}%` : '—'}</b>
              </div>
            </div>
          </div>
          {data && (
            <>
              <div className="fit-skill-grid">
                <section className="surface-card">
                  <span className="card-kicker">ALREADY SHOWN</span>
                  <h3>Matching skills</h3>
                  <div className="skill-pills">
                    {data.matchedSkills.length ? (
                      data.matchedSkills.map((x) => (
                        <span className="skill-match" key={x}>
                          ✓ {x}
                        </span>
                      ))
                    ) : (
                      <p className="muted">No exact required-skill matches yet.</p>
                    )}
                  </div>
                </section>
                <section className="surface-card">
                  <span className="card-kicker">OPPORTUNITIES</span>
                  <h3>Skills to build</h3>
                  <div className="skill-pills">
                    {data.missingSkills.length ? (
                      data.missingSkills.map((x) => <span key={x}>{x}</span>)
                    ) : (
                      <p className="muted">All required skills appear in your profile.</p>
                    )}
                  </div>
                </section>
              </div>
              <div className="fit-insight-grid">
                <section className="surface-card">
                  <span className="card-kicker">YOUR STRENGTHS</span>
                  {data.strengths.map((x) => (
                    <p className="insight-line" key={x}>
                      ✓ &nbsp;{x}
                    </p>
                  ))}
                </section>
                <section className="surface-card">
                  <span className="card-kicker">RISKS TO CHECK</span>
                  {data.risks.map((x) => (
                    <p className="insight-line" key={x}>
                      ↗ &nbsp;{x}
                    </p>
                  ))}
                </section>
                <section className="surface-card">
                  <span className="card-kicker">INTEREST ALIGNMENT</span>
                  <p className="muted">{data.interestAlignment}</p>
                </section>
                <section className="surface-card">
                  <span className="card-kicker">CAREER SCOPE</span>
                  <p className="muted">{data.careerScope}</p>
                  {data.growth.map((x) => (
                    <p className="insight-line" key={x}>
                      ↗ &nbsp;{x}
                    </p>
                  ))}
                </section>
              </div>
              <p className="fit-disclaimer">{data.disclaimer}</p>
            </>
          )}
        </>
      )}
    </div>
  );
}
