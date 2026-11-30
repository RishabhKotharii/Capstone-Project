import { useEffect, useState } from 'react';
import { api, errorMessage } from '../../lib/api.js';
import { AiBadge, AiNotice } from '../../components/ai/AiNotice.jsx';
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
  useEffect(() => {
    let alive = true;
    if (!jdId) return;
    api
      .get(`/api/rolefit/for-jd/${jdId}`)
      .then((r) => alive && setData(r.data.analysis))
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [jdId]);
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
              <h2>
                {data?.roleTitle || 'See how your profile aligns'}
                {data && <AiBadge source={data.ai?.source} />}
              </h2>
              {data?.summary ? (
                <p className="ai-summary">{data.summary}</p>
              ) : (
                <p className="muted">
                  Combines your required-skill coverage with an AI review of the evidence in your
                  profile. Scores are guidance, not a hiring prediction.
                </p>
              )}
              <button className="button primary" disabled={busy} onClick={analyze}>
                {busy ? 'Analyzing…' : data ? 'Re-analyze' : 'Analyze my fit'} <span>→</span>
              </button>
            </div>
            <div className="rolefit-subscore">
              <div>
                <span>Required skills</span>
                <b>{data ? `${Math.round(data.skillCoverage * 100)}%` : '—'}</b>
              </div>
              <div>
                <span>Nice to have</span>
                <b>
                  {data?.niceToHaveCoverage != null
                    ? `${Math.round(data.niceToHaveCoverage * 100)}%`
                    : '—'}
                </b>
              </div>
              <div>
                <span>AI assessment</span>
                <b>{data?.aiFitScore != null ? `${data.aiFitScore}/100` : '—'}</b>
              </div>
            </div>
          </div>
          {data && (
            <>
              {data.analyzedAt && (
                <p className="fit-disclaimer">
                  Last analyzed {new Date(data.analyzedAt).toLocaleString()}. Re-analyze after
                  updating your profile.
                </p>
              )}
              <AiNotice ai={data.ai} />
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
