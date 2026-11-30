import { useEffect, useMemo, useState } from 'react';
import { api, errorMessage } from '../../lib/api.js';
import { AiNotice } from '../../components/ai/AiNotice.jsx';
// Calendar dates in the student's own timezone (toISOString would use UTC).
const datePlus = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const MAX_PLAN_DAYS = 180;
const labels = {
  revise: 'Review',
  quiz: 'Quiz practice',
  'mock-interview': 'Mock interview',
  project: 'Project work',
  resume: 'Resume',
};
export function RoadmapPage() {
  const [jdId, setJdId] = useState(localStorage.getItem('careerforge-target') || '');
  const [roadmap, setRoadmap] = useState(null);
  const [date, setDate] = useState(datePlus(30));
  const [hours, setHours] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const sync = () => {
      setJdId(localStorage.getItem('careerforge-target') || '');
      setRoadmap(null);
    };
    window.addEventListener('careerforge:target-change', sync);
    return () => window.removeEventListener('careerforge:target-change', sync);
  }, []);
  useEffect(() => {
    let alive = true;
    if (!jdId) {
      setRoadmap(null);
      return () => {
        alive = false;
      };
    }
    api
      .get(`/api/roadmap/for-jd/${jdId}`)
      .then((r) => {
        if (!alive) return;
        setRoadmap(r.data.roadmap);
        if (r.data.roadmap) {
          setDate(new Date(r.data.roadmap.recruitmentDate).toISOString().slice(0, 10));
          setHours(r.data.roadmap.hoursPerDay);
        }
      })
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [jdId]);
  const progress = useMemo(() => {
    const tasks = roadmap?.days?.flatMap((d) => d.tasks) || [];
    return tasks.length ? Math.round((tasks.filter((t) => t.done).length / tasks.length) * 100) : 0;
  }, [roadmap]);
  async function generate() {
    const done = roadmap?.days?.flatMap((d) => d.tasks).filter((t) => t.done).length || 0;
    if (
      done &&
      !window.confirm(
        `Regenerating replaces your current plan and clears ${done} completed task${done === 1 ? '' : 's'}. Continue?`,
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      const r = await api.post('/api/roadmap/generate', {
        jdId,
        recruitmentDate: date,
        timezoneOffset: new Date().getTimezoneOffset(),
        hoursPerDay: Number(hours),
      });
      setRoadmap(r.data.roadmap);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function toggle(task, done) {
    try {
      const r = await api.patch(`/api/roadmap/${roadmap._id}/task/${task.id}`, { done });
      setRoadmap(r.data.roadmap);
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  async function recompute() {
    setBusy(true);
    try {
      const r = await api.post(`/api/roadmap/${roadmap._id}/recompute`);
      setRoadmap(r.data.roadmap);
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
          <span className="eyebrow">A PLAN THAT FITS YOUR TIMELINE</span>
          <h1>Preparation roadmap</h1>
          <p className="muted">
            A daily plan that puts your weakest required skills first, with AI-planned study topics
            for each skill.
          </p>
        </div>
      </div>
      {error && <div className="form-alert">{error}</div>}
      {!jdId ? (
        <div className="surface-card empty-state large-empty">
          <h2>Choose a target role first</h2>
          <p>Your plan is built around the selected job description.</p>
        </div>
      ) : (
        <>
          <form
            className="surface-card roadmap-setup"
            onSubmit={(e) => {
              e.preventDefault();
              generate();
            }}
          >
            <label>
              Recruitment date
              <input
                type="date"
                required
                min={datePlus(1)}
                max={datePlus(MAX_PLAN_DAYS)}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>
            <label>
              Prep time each day
              <select value={hours} onChange={(e) => setHours(Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                  <option key={n} value={n}>
                    {n} {n === 1 ? 'hour' : 'hours'}
                  </option>
                ))}
              </select>
            </label>
            <button className="button primary" disabled={busy}>
              {busy ? 'Planning with AI…' : roadmap ? 'Regenerate plan' : 'Create my roadmap'}{' '}
              <span>→</span>
            </button>
          </form>
          {roadmap && (
            <>
              <AiNotice ai={roadmap.planSource} />
              <section className="surface-card roadmap-progress">
                <div>
                  <span className="card-kicker">YOUR PREP PROGRESS</span>
                  <h2>{progress}% complete</h2>
                  <p className="muted">
                    {roadmap.days.length} planned days · {roadmap.hoursPerDay} hours per day
                  </p>
                </div>
                <div className="roadmap-progress-meter">
                  <div className="meter-track">
                    <span style={{ width: `${progress}%` }} />
                  </div>
                  <small>
                    {roadmap.days.flatMap((d) => d.tasks).filter((t) => t.done).length} /{' '}
                    {roadmap.days.flatMap((d) => d.tasks).length} tasks
                  </small>
                </div>
                <button className="button secondary small" disabled={busy} onClick={recompute}>
                  Update from recent practice ↻
                </button>
              </section>
              <div className="roadmap-days">
                {roadmap.days.map((d, i) => (
                  <section className="roadmap-day surface-card" key={d.date}>
                    <div className="roadmap-day-date">
                      <span>DAY {String(i + 1).padStart(2, '0')}</span>
                      <b>
                        {new Date(`${d.date}T00:00:00`).toLocaleDateString(undefined, {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </b>
                    </div>
                    <div className="roadmap-task-list">
                      {d.tasks.map((t) => (
                        <label className={`roadmap-task ${t.done ? 'completed' : ''}`} key={t.id}>
                          <input
                            type="checkbox"
                            checked={t.done}
                            onChange={(e) => toggle(t, e.target.checked)}
                          />
                          <span className="task-type">
                            {labels[t.type] || t.type} · {t.minutes} min
                          </span>
                          <b>{t.title}</b>
                          <small>
                            {t.topic}
                            {t.detail && <span className="task-detail">{t.detail}</span>}
                            {t.resources?.length > 0 && (
                              <span className="task-resources">
                                Resources: {t.resources.join(' · ')}
                              </span>
                            )}
                          </small>
                        </label>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
