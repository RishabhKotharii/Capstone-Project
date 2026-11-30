import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, errorMessage } from '../lib/api.js';
export function DashboardPage() {
  const [jdId, setJdId] = useState(localStorage.getItem('careerforge-target') || '');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    const sync = () => setJdId(localStorage.getItem('careerforge-target') || '');
    window.addEventListener('careerforge:target-change', sync);
    return () => window.removeEventListener('careerforge:target-change', sync);
  }, []);
  useEffect(() => {
    let active = true;
    if (!jdId) {
      setData(null);
      setLoading(false);
      return () => {
        active = false;
      };
    }
    setLoading(true);
    setError('');
    api
      .get(`/api/dashboard/${jdId}`)
      .then((r) => active && setData(r.data.dashboard))
      .catch((e) => active && setError(errorMessage(e)))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [jdId]);
  if (loading) return <div className="loading-card">Gathering your target-role preparation…</div>;
  if (!jdId)
    return (
      <div className="page-wrap">
        <div className="welcome-row">
          <div>
            <span className="eyebrow">YOUR PREPARATION SPACE</span>
            <h1>Start with a target role.</h1>
            <p className="muted">Add a job description to bring your preparation into one place.</p>
          </div>
          <Link className="button primary" to="/jds">
            Add a target role <span>→</span>
          </Link>
        </div>
        <div className="surface-card empty-state large-empty">
          <span>⌖</span>
          <h2>Your workspace is ready.</h2>
          <p>Add your profile and choose a job description to get a tailored dashboard.</p>
          <Link to="/profile" className="button secondary">
            Build your profile
          </Link>
        </div>
      </div>
    );
  return (
    <div className="page-wrap dashboard-page">
      {error && <div className="form-alert">{error}</div>}
      <div className="welcome-row">
        <div>
          <span className="eyebrow">TARGET ROLE DASHBOARD</span>
          <h1>{data?.jd?.roleTitle || 'Your preparation plan'}</h1>
          <p className="muted">
            {data?.jd?.company || 'Selected opportunity'} ·{' '}
            {data?.jd?.seniority || 'seniority unspecified'}
          </p>
        </div>
        <Link className="button primary" to="/jds">
          Review job description <span>→</span>
        </Link>
      </div>
      <section className="dashboard-metrics">
        <article className="surface-card dashboard-metric">
          <span className="card-kicker">ROLE FIT</span>
          <b>
            {data?.roleFit?.score ?? 0}
            <small>/100</small>
          </b>
          <Link to="/rolefit">
            {data?.roleFit?.analyzedAt
              ? 'View role analysis'
              : 'Skill coverage only · run full analysis'}{' '}
            →
          </Link>
        </article>
        <article className="surface-card dashboard-metric">
          <span className="card-kicker">PROFILE MATCH</span>
          <b>
            {data?.profile?.matchedSkills ?? 0}
            <small>/{data?.profile?.totalSkills ?? 0} skills</small>
          </b>
          <Link to="/profile">Improve your profile →</Link>
        </article>
        <article className="surface-card dashboard-metric">
          <span className="card-kicker">RESUME MATCH</span>
          <b>
            {data?.resume?.matchScoreAfter ?? 0}
            <small>%</small>
          </b>
          <Link to="/resume">
            {data?.resume ? 'Open tailored resume' : 'Build a tailored resume'} →
          </Link>
        </article>
        <article className="surface-card dashboard-metric">
          <span className="card-kicker">ROADMAP PROGRESS</span>
          <b>
            {data?.roadmap?.progress ?? 0}
            <small>%</small>
          </b>
          <Link to="/roadmap">{data?.roadmap ? 'Continue preparation' : 'Create a roadmap'} →</Link>
        </article>
      </section>
      <div className="dashboard-module-grid">
        <section className="surface-card dashboard-module">
          <div className="section-heading">
            <div>
              <span className="card-kicker">YOUR NEXT STEPS</span>
              <h3>Upcoming preparation</h3>
            </div>
            <Link to="/roadmap" className="inline-button">
              Open roadmap →
            </Link>
          </div>
          {data?.roadmap?.nextTasks?.length ? (
            data.roadmap.nextTasks.map((t) => (
              <div className="dashboard-next-task" key={t.id}>
                <span>
                  {new Date(`${t.date}T00:00:00`).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
                <div>
                  <b>{t.title}</b>
                  <small>
                    {t.topic} · {t.minutes} min
                  </small>
                </div>
              </div>
            ))
          ) : (
            <div className="dashboard-empty-line">Create a roadmap to plan your prep days.</div>
          )}
        </section>
        <section className="surface-card dashboard-module">
          <div className="section-heading">
            <div>
              <span className="card-kicker">RECENT PRACTICE</span>
              <h3>Knowledge and interview practice</h3>
            </div>
          </div>
          <div className="dashboard-activity">
            <div>
              <span className="activity-icon">◫</span>
              <div>
                <b>{data?.quiz?.attemptCount ?? 0} recent quizzes</b>
                <small>
                  {data?.quiz?.recent?.[0]
                    ? `${data.quiz.recent[0].subject} · ${data.quiz.recent[0].score}%`
                    : 'Build knowledge across core CS topics'}
                </small>
              </div>
              <Link to="/quiz">Practice →</Link>
            </div>
            <div>
              <span className="activity-icon">◉</span>
              <div>
                <b>{data?.interviews?.completed ?? 0} completed interviews</b>
                <small>
                  {data?.interviews?.latest?.overallScore != null
                    ? `Latest score · ${data.interviews.latest.overallScore}/10`
                    : 'Practice explaining your technical thinking'}
                </small>
              </div>
              <Link to="/interview">Start →</Link>
            </div>
            <div>
              <span className="activity-icon">◇</span>
              <div>
                <b>{data?.projectCount ?? 0} project ideas saved</b>
                <small>Build evidence for skills in your target role</small>
              </div>
              <Link to="/projects">Explore →</Link>
            </div>
          </div>
        </section>
      </div>
      <section className="surface-card dashboard-skills">
        <div>
          <span className="card-kicker">SKILLS IN THE JOB DESCRIPTION</span>
          <h3>Your alignment at a glance</h3>
        </div>
        <div className="skill-pills">
          {data?.jd?.skills?.map((s) => (
            <span
              className={
                data.roleFit?.matchedSkills?.some((m) => m.toLowerCase() === s.toLowerCase())
                  ? 'skill-match'
                  : ''
              }
              key={s}
            >
              {data.roleFit?.matchedSkills?.some((m) => m.toLowerCase() === s.toLowerCase())
                ? '✓ '
                : ''}
              {s}
            </span>
          ))}
        </div>
        <Link to="/projects" className="inline-button">
          Build skills with a project →
        </Link>
      </section>
    </div>
  );
}
