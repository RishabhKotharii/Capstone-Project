import { useEffect, useState } from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { api, errorMessage } from '../../lib/api.js';
import { AiBadge, AiNotice } from '../../components/ai/AiNotice.jsx';
const subjects = [
  { id: 'ROLE', title: 'Role skills', short: 'AI-written', icon: '✦', color: '#6f9b4a' },
  { id: 'OS', title: 'Operating Systems', short: 'OS', icon: '⌘', color: '#93b469' },
  { id: 'DBMS', title: 'Databases', short: 'DBMS', icon: '◫', color: '#68917d' },
  { id: 'OOPs', title: 'Object-oriented programming', short: 'OOPs', icon: '◇', color: '#8d83b6' },
  { id: 'CN', title: 'Computer Networks', short: 'CN', icon: '⌁', color: '#c28d61' },
];
export function QuizPage() {
  const [jdId, setJdId] = useState(localStorage.getItem('careerforge-target') || '');
  const [subject, setSubject] = useState('ROLE');
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [results, setResults] = useState(null);
  const [stats, setStats] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [questionCount, setQuestionCount] = useState(10);
  useEffect(() => {
    const update = () => {
      setJdId(localStorage.getItem('careerforge-target') || '');
      setQuiz(null);
      setResults(null);
    };
    window.addEventListener('careerforge:target-change', update);
    return () => window.removeEventListener('careerforge:target-change', update);
  }, []);
  useEffect(() => {
    if (!jdId) {
      setStats(null);
      return;
    }
    api
      .get('/api/quiz/stats', { params: { jdId } })
      .then((r) => setStats(r.data))
      .catch((e) => setError(errorMessage(e)));
  }, [jdId]);
  async function start() {
    setBusy(true);
    setError('');
    setResults(null);
    setAnswers({});
    try {
      const r = await api.post('/api/quiz/generate', { jdId, subject, n: questionCount });
      setQuiz(r.data);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    if (!quiz) return;
    setBusy(true);
    setError('');
    try {
      const payload = {
        answers: quiz.questions.map((q) => ({ questionId: q.id, chosen: answers[q.id] })),
      };
      const r = await api.post(`/api/quiz/${quiz.attemptId}/submit`, payload);
      setResults(r.data);
      setQuiz((q) => ({ ...q, submitted: true }));
      const s = await api.get('/api/quiz/stats', { params: { jdId } });
      setStats(s.data);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const unanswered = quiz ? quiz.questions.filter((q) => answers[q.id] === undefined).length : 0;
  const chart = stats?.recent?.slice(-7) || [];
  return (
    <div className="page-wrap">
      <div className="page-title-row">
        <div>
          <span className="eyebrow">CORE CS · ADAPTIVE PRACTICE</span>
          <h1>Revision lab</h1>
          <p className="muted">
            Quiz yourself on your target role’s skills or core CS subjects. Difficulty adapts to
            your recent accuracy.
          </p>
        </div>
        <span className="privacy-stamp">✦ &nbsp;AI answer keys double-checked</span>
      </div>
      {error && <div className="form-alert">{error}</div>}
      {!jdId ? (
        <div className="surface-card empty-state large-empty">
          <span>◫</span>
          <h2>Choose a target role first</h2>
          <p>Select a job description in the top bar to get relevant CS practice.</p>
        </div>
      ) : (
        <>
          <div className="subject-grid">
            {subjects.map((s) => (
              <button
                key={s.id}
                className={`subject-card ${subject === s.id ? 'selected' : ''}`}
                onClick={() => {
                  setSubject(s.id);
                  setQuiz(null);
                  setResults(null);
                }}
              >
                <span className="subject-icon" style={{ '--subject-color': s.color }}>
                  {s.icon}
                </span>
                <span>
                  <b>{s.title}</b>
                  <small>{s.short} revision</small>
                </span>
                <span className="subject-check">{subject === s.id ? '✓' : '→'}</span>
              </button>
            ))}
          </div>
          <div className="quiz-layout">
            <section className="quiz-main">
              {!quiz ? (
                <div className="surface-card quiz-start">
                  <span className="card-kicker">READY WHEN YOU ARE</span>
                  <div className="quiz-start-icon">
                    {subjects.find((s) => s.id === subject)?.icon}
                  </div>
                  <h2>{subjects.find((s) => s.id === subject)?.title} check-in</h2>
                  <p>
                    {subject === 'ROLE'
                      ? 'AI writes fresh questions on the skills in your job description. Each answer key is independently re-checked, and questions that fail the check are dropped.'
                      : 'Questions come from a curated bank, prioritized by your target role’s skills.'}{' '}
                    Your next quiz difficulty responds to your last three scores.
                  </p>
                  <div className="quiz-start-settings">
                    <label>
                      Questions
                      <select
                        value={questionCount}
                        onChange={(e) => setQuestionCount(Number(e.target.value))}
                      >
                        <option value="5">5 questions</option>
                        <option value="10">10 questions</option>
                        <option value="15">15 questions</option>
                        <option value="20">20 questions</option>
                      </select>
                    </label>
                    <span>
                      ⏱ &nbsp;About {Math.ceil(questionCount * 1.2)} minutes
                      {subject === 'ROLE' ? ' · generating can take up to a minute' : ''}
                    </span>
                  </div>
                  <button className="button primary" onClick={start} disabled={busy}>
                    {busy ? 'Preparing questions…' : 'Start quiz'} <span>→</span>
                  </button>
                </div>
              ) : (
                <div className="quiz-form">
                  <div className="quiz-heading">
                    <div>
                      <span className="eyebrow">{quiz.subject} REVISION</span>
                      <h2>
                        {results
                          ? 'Your results'
                          : `Quick check · ${quiz.questions.length} questions`}
                        {quiz.aiQuestionCount > 0 && <AiBadge source="ai" />}
                      </h2>
                    </div>
                    <span className="difficulty-badge">{quiz.difficulty} level</span>
                  </div>
                  <AiNotice ai={quiz.ai} />
                  {!results && (
                    <div className="quiz-progress">
                      <span
                        style={{
                          width: `${(Object.keys(answers).length / quiz.questions.length) * 100}%`,
                        }}
                      />
                    </div>
                  )}
                  {results && (
                    <div className="quiz-score-banner">
                      <div>
                        <small>YOUR SCORE</small>
                        <b>{results.score}%</b>
                      </div>
                      <div>
                        <small>CORRECT</small>
                        <b>
                          {results.correct} / {results.total}
                        </b>
                      </div>
                      <span>
                        {results.score >= 80
                          ? 'Solid command. Keep building depth.'
                          : results.score >= 50
                            ? 'Good base. Review the missed concepts below.'
                            : 'A useful checkpoint. Revisit the concepts and try again.'}
                      </span>
                    </div>
                  )}
                  <div className="question-list">
                    {quiz.questions.map((q, i) => {
                      const result = results?.results?.find((x) => x.questionId === q.id);
                      return (
                        <article
                          className={`mcq-card ${result ? (result.correct ? 'got-it' : 'missed-it') : ''}`}
                          key={q.id}
                        >
                          <div className="mcq-top">
                            <span>QUESTION {String(i + 1).padStart(2, '0')}</span>
                            <span>{q.topic}</span>
                          </div>
                          <h3>{q.text}</h3>
                          <div className="option-list">
                            {q.options.map((option, index) => (
                              <button
                                key={index}
                                disabled={Boolean(results) || busy}
                                onClick={() => setAnswers((a) => ({ ...a, [q.id]: index }))}
                                className={`option-row ${answers[q.id] === index ? 'chosen' : ''} ${result && result.answer === index ? 'answer-correct' : ''} ${result && answers[q.id] === index && !result.correct ? 'answer-wrong' : ''}`}
                              >
                                <span>{String.fromCharCode(65 + index)}</span>
                                {option}
                                {result && result.answer === index && <b>Correct answer</b>}
                              </button>
                            ))}
                          </div>
                          {result && (
                            <div
                              className={`answer-explanation ${result.correct ? 'quiz-explanation-ok' : ''}`}
                            >
                              {result.correct ? 'Why: ' : 'Review: '}
                              {result.explanation}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                  <div className="quiz-submit-row">
                    {results ? (
                      <button
                        className="button primary"
                        onClick={() => {
                          setQuiz(null);
                          setResults(null);
                          setAnswers({});
                        }}
                      >
                        Try another quiz →
                      </button>
                    ) : (
                      <>
                        <span>
                          {unanswered ? `${unanswered} unanswered` : 'All questions answered'}
                        </span>
                        <button
                          className="button primary"
                          onClick={submit}
                          disabled={busy || unanswered > 0}
                        >
                          {busy ? 'Scoring…' : 'Submit answers'} <span>→</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </section>
            <aside className="quiz-sidebar">
              <div className="surface-card stats-card">
                <div className="section-heading">
                  <div>
                    <span className="card-kicker">YOUR TRACK RECORD</span>
                    <h3>Quiz progress</h3>
                  </div>
                </div>
                <div className="stat-pair">
                  <div>
                    <b>{stats?.averageScore ?? 0}%</b>
                    <small>AVERAGE SCORE</small>
                  </div>
                  <div>
                    <b>{stats?.attemptCount ?? 0}</b>
                    <small>QUIZZES TAKEN</small>
                  </div>
                </div>
                {chart.length ? (
                  <div className="chart-wrap">
                    <ResponsiveContainer width="100%" height={150}>
                      <BarChart data={chart} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#edf0eb" />
                        <XAxis
                          dataKey="subject"
                          tick={{ fontSize: 11, fill: '#56635a' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          domain={[0, 100]}
                          tick={{ fontSize: 11, fill: '#56635a' }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          contentStyle={{
                            fontSize: 10,
                            borderRadius: 7,
                            border: '1px solid #e6ebe4',
                          }}
                        />
                        <Bar dataKey="score" fill="#5f9233" radius={[4, 4, 0, 0]} barSize={20} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="chart-empty">Your recent scores will appear here.</div>
                )}
                <p className="chart-caption">Recent quiz scores · all subjects</p>
              </div>
              <div className="surface-card topic-card">
                <span className="card-kicker">TOPIC BREAKDOWN</span>
                <h3>Concepts to revisit</h3>
                {stats?.byTopic && Object.keys(stats.byTopic).length ? (
                  Object.entries(stats.byTopic)
                    .sort((a, b) => a[1].accuracy - b[1].accuracy)
                    .slice(0, 5)
                    .map(([topic, v]) => (
                      <div className="topic-stat" key={topic}>
                        <div>
                          <span>{topic}</span>
                          <b>{v.accuracy}%</b>
                        </div>
                        <div className="meter-track">
                          <span style={{ width: `${v.accuracy}%` }} />
                        </div>
                      </div>
                    ))
                ) : (
                  <p className="muted">Complete a quiz to see topic-level accuracy.</p>
                )}
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
