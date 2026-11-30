import { useEffect, useState } from 'react';
import { useSpeechRecognition } from './useSpeechRecognition.js';
import { api, errorMessage } from '../../lib/api.js';
import { AiBadge, AiNotice } from '../../components/ai/AiNotice.jsx';
const Count = ({ value, onChange }) => (
  <label className="count-control">
    Questions
    <select value={value} onChange={(e) => onChange(Number(e.target.value))}>
      <option value="3">3</option>
      <option value="5">5</option>
      <option value="8">8</option>
      <option value="10">10</option>
    </select>
  </label>
);
export function InterviewPage() {
  const [jdId, setJdId] = useState(localStorage.getItem('careerforge-target') || '');
  const [sessionId, setSessionId] = useState('');
  const [question, setQuestion] = useState(null);
  const [index, setIndex] = useState(0);
  const [total, setTotal] = useState(5);
  const [count, setCount] = useState(5);
  const [difficulty, setDifficulty] = useState('medium');
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [feedback, setFeedback] = useState(null);
  const [report, setReport] = useState(null);
  const [questionAi, setQuestionAi] = useState(null);
  const [reportQuestions, setReportQuestions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const speech = useSpeechRecognition();
  useEffect(() => {
    const update = () => {
      setJdId(localStorage.getItem('careerforge-target') || '');
      setSessionId('');
      setQuestion(null);
      setReport(null);
      setReportQuestions([]);
      setFeedback(null);
      setActiveSession(null);
      setHistory([]);
    };
    window.addEventListener('careerforge:target-change', update);
    return () => window.removeEventListener('careerforge:target-change', update);
  }, []);
  useEffect(() => {
    let alive = true;
    if (!jdId || sessionId) return;
    Promise.all([
      api.get(`/api/interview/active/${jdId}`),
      api.get('/api/interview/history', { params: { jdId } }),
    ])
      .then(([a, h]) => {
        if (!alive) return;
        setActiveSession(a.data.session);
        setHistory(h.data.sessions);
      })
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [jdId, sessionId, report]);
  async function showReport(id) {
    setBusy(true);
    setError('');
    try {
      const r = await api.get(`/api/interview/${id}/report`);
      setReport(r.data.report);
      setReportQuestions(r.data.questions || []);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function resume(session) {
    setError('');
    setSessionId(session.id);
    setTotal(session.total);
    setQuestionAi(session.ai);
    setActiveSession(null);
    await loadNext(session.id);
  }
  async function discard(session) {
    if (!window.confirm('Discard this unfinished interview? Its answers will be deleted.')) return;
    try {
      await api.delete(`/api/interview/${session.id}`);
      setActiveSession(null);
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  useEffect(() => {
    if (!speech.recording) return;
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [speech.recording]);
  const time = `${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`;
  async function begin() {
    setBusy(true);
    setError('');
    setFeedback(null);
    setReport(null);
    try {
      const r = await api.post('/api/interview/start', { jdId, count, difficulty });
      setSessionId(r.data.sessionId);
      setQuestionAi(r.data.ai);
      setTotal(r.data.count);
      setIndex(0);
      setElapsed(0);
      speech.setTranscript('');
      await loadNext(r.data.sessionId);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function loadNext(id = sessionId) {
    setBusy(true);
    try {
      const r = await api.get(`/api/interview/${id}/next`);
      if (r.data.completed) {
        await showReport(id);
        setQuestion(null);
      } else {
        setQuestion(r.data.question);
        setIndex(r.data.current);
        setElapsed(0);
        speech.setTranscript('');
        setFeedback(null);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function submitAnswer() {
    const transcript = speech.transcript.trim();
    if (!question || !transcript) return;
    speech.stop();
    setBusy(true);
    setError('');
    try {
      const r = await api.post(`/api/interview/${sessionId}/answer`, {
        questionId: question.id,
        transcript,
        durationSec: elapsed,
      });
      setFeedback({ evaluation: r.data.evaluation, metrics: r.data.metrics });
      if (r.data.completed) {
        await showReport(sessionId);
        setQuestion(null);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  function startRecording() {
    setElapsed(0);
    speech.start();
  }

  return (
    <div className="page-wrap">
      <div className="page-title-row">
        <div>
          <span className="eyebrow">VOICE PRACTICE · ROLE RELEVANT</span>
          <h1>Mock interview</h1>
          <p className="muted">
            Practice aloud, then review structured feedback question by question.
          </p>
        </div>
        <span className="privacy-stamp">✦ &nbsp;Typed fallback always available</span>
      </div>
      {error && <div className="form-alert">{error}</div>}
      {!jdId ? (
        <div className="surface-card empty-state large-empty">
          <span>◉</span>
          <h2>Choose a target role first</h2>
          <p>Select a job description in the top bar to get relevant questions.</p>
        </div>
      ) : report ? (
        <div className="interview-report surface-card">
          <div className="report-top">
            <div>
              <span className="eyebrow">SESSION REPORT</span>
              <h2>Good work. Here’s your review.</h2>
              <p className="muted">
                {report.aiGraded
                  ? `${report.aiGraded} of ${report.answered} answers were graded by AI against a technical rubric.`
                  : 'Answers were scored with the basic rule-based rubric because AI grading was unavailable.'}
              </p>
            </div>
            <div className="report-score">
              <b>{report.overallScore}</b>
              <small>/10</small>
            </div>
          </div>
          <div className="report-dimensions">
            {Object.entries(report.dimensions || {}).map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}/10</b>
                <div className="meter-track">
                  <span style={{ width: `${v * 10}%` }} />
                </div>
              </div>
            ))}
          </div>
          <div className="report-columns">
            <section>
              <h3>Strengths to keep</h3>
              {report.topStrengths?.length ? (
                report.topStrengths.map((x) => <p key={x}>✓ &nbsp;{x}</p>)
              ) : (
                <p>Keep practicing concise, grounded answers.</p>
              )}
            </section>
            <section>
              <h3>Areas to develop</h3>
              {report.topWeaknesses?.length ? (
                report.topWeaknesses.map((x) => <p key={x}>↗ &nbsp;{x}</p>)
              ) : (
                <p>Your answers covered the rubric well.</p>
              )}
            </section>
          </div>
          <div className="topic-results">
            <h3>Topic scores</h3>
            {Object.entries(report.topicBreakdown || {}).map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <b>{v}/10</b>
              </div>
            ))}
          </div>
          {reportQuestions.length > 0 && (
            <div className="topic-results">
              <h3>Your answers</h3>
              {reportQuestions.map((q, i) => (
                <div className="paper-item" key={q._id || i}>
                  <b>
                    Q{i + 1}. {q.text}
                  </b>
                  <p className="muted">
                    {q.evaluation ? `${q.evaluation.score}/10` : 'Not answered'}
                    {q.evaluation?.summary ? ` · ${q.evaluation.summary}` : ''}
                  </p>
                  {q.transcript && <p>“{q.transcript}”</p>}
                </div>
              ))}
            </div>
          )}
          <div className="wizard-actions no-print">
            <button className="button secondary" onClick={() => window.print()}>
              ⎙ &nbsp;Print or save as PDF
            </button>
            <button
              className="button primary"
              onClick={() => {
                setSessionId('');
                setReport(null);
                setReportQuestions([]);
                setFeedback(null);
              }}
            >
              {sessionId ? 'Start another interview →' : 'Back to interviews →'}
            </button>
          </div>
        </div>
      ) : !sessionId ? (
        <>
          {activeSession && (
            <div className="surface-card interview-resume">
              <div>
                <span className="card-kicker">UNFINISHED INTERVIEW</span>
                <p>
                  {activeSession.answered} of {activeSession.total} questions answered ·{' '}
                  {activeSession.difficulty} · started{' '}
                  {new Date(activeSession.startedAt).toLocaleString()}
                </p>
              </div>
              <div className="skill-editor-actions">
                <button className="button primary small" onClick={() => resume(activeSession)}>
                  Resume →
                </button>
                <button className="button secondary small" onClick={() => discard(activeSession)}>
                  Discard
                </button>
              </div>
            </div>
          )}
          <section className="interview-start surface-card">
            <div className="start-illustration">
              <div className="mic-orbit">◉</div>
              <span className="sound-bars">
                <i />
                <i />
                <i />
                <i />
                <i />
                <i />
                <i />
              </span>
              <span className="decor-line line-one" />
              <span className="decor-line line-two" />
            </div>
            <div className="start-copy">
              <span className="card-kicker">A FOCUSED PRACTICE SESSION</span>
              <h2>Let’s rehearse your next conversation.</h2>
              <p>
                Questions draw from your target role and core CS concepts. Speak naturally, or type
                if voice input isn’t available.
              </p>
              <div className="start-settings">
                <Count value={count} onChange={setCount} />
                <label className="count-control">
                  Difficulty
                  <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                    <option>easy</option>
                    <option>medium</option>
                    <option>hard</option>
                  </select>
                </label>
                <span className="voice-capability">
                  {speech.supported ? '◉ Voice input detected' : '⌨ Typed answer ready'}
                </span>
              </div>
              <button className="button primary" onClick={begin} disabled={busy}>
                {busy ? 'Preparing questions…' : 'Start mock interview'} <span>→</span>
              </button>
            </div>
          </section>
          {history.length > 0 && (
            <section className="surface-card interview-history">
              <span className="card-kicker">PAST INTERVIEWS FOR THIS ROLE</span>
              {history.map((h) => (
                <div className="interview-history-row" key={h.id}>
                  <div>
                    <b>{h.overallScore ?? '—'}/10</b>
                    <small>
                      {new Date(h.completedAt).toLocaleDateString()} · {h.questionCount} questions ·{' '}
                      {h.difficulty} · {h.topics.join(', ')}
                    </small>
                  </div>
                  <button
                    className="inline-button"
                    onClick={() => showReport(h.id)}
                    disabled={busy}
                  >
                    View report →
                  </button>
                </div>
              ))}
            </section>
          )}
        </>
      ) : question ? (
        <>
          <div className="interview-progress">
            <div>
              <span className="eyebrow">
                QUESTION {index} OF {total}
              </span>
              <span className="progress-topic">
                {question.topic} ·{' '}
                {question.source === 'llm'
                  ? 'Role-specific · AI'
                  : question.source === 'profile-gap'
                    ? 'Profile gap'
                    : question.source === 'template'
                      ? 'Role practice'
                      : 'Core concept'}
              </span>
            </div>
            <div className="progress-line">
              <span style={{ width: `${Math.round(((index - 1) / total) * 100)}%` }} />
            </div>
            <span className="timer-chip">◷ &nbsp;{time}</span>
          </div>
          <AiNotice ai={questionAi} />
          <section className="question-card surface-card">
            <div className="question-label">
              <span className="question-number">Q{String(index).padStart(2, '0')}</span>
              <span>OPEN RESPONSE</span>
              <span className="difficulty-label">{difficulty.toUpperCase()}</span>
            </div>
            <h2>{question.text}</h2>
            <p className="question-hint">
              Take a moment to organize your thoughts. Your answer is reviewed after you submit it.
            </p>
            <div className="recording-area">
              <div className={`record-visual ${speech.recording ? 'is-recording' : ''}`}>
                <span className="record-wave wave-one" />
                <span className="record-wave wave-two" />
                <button
                  className={`record-button ${speech.recording ? 'recording' : ''}`}
                  onClick={speech.recording ? speech.stop : startRecording}
                  aria-label={speech.recording ? 'Stop recording' : 'Start recording'}
                >
                  <span>{speech.recording ? '■' : '●'}</span>
                </button>
              </div>
              <div className="record-copy">
                <b>
                  {speech.recording
                    ? 'Listening…'
                    : speech.mode === 'browser' && speech.transcript
                      ? 'Answer captured'
                      : 'Speak your answer'}
                </b>
                <small>
                  {speech.recording
                    ? 'Tap the button when you’re done.'
                    : speech.supported
                      ? 'Press the button to begin voice capture.'
                      : 'Type your answer below.'}
                </small>
              </div>
            </div>
            {speech.error && <div className="inline-warning">ⓘ &nbsp;{speech.error}</div>}
            <label className="transcript-label">
              LIVE TRANSCRIPT <span>{speech.mode === 'typed' ? '· edit or type below' : ''}</span>
              <textarea
                value={speech.transcript}
                onChange={(e) => speech.setTranscript(e.target.value)}
                readOnly={Boolean(feedback)}
                placeholder="Your speech transcript will appear here. You can edit it or type your answer…"
                rows={5}
              />
              {speech.interim && <small className="interim-text">{speech.interim}</small>}
            </label>
            <div className="question-actions">
              <span className="word-count">
                {speech.transcript.trim() ? speech.transcript.trim().split(/\s+/).length : 0} words
                · {time}
              </span>
              <button
                className="button primary"
                onClick={submitAnswer}
                disabled={busy || Boolean(feedback) || !speech.transcript.trim()}
              >
                {busy ? 'Evaluating…' : feedback ? 'Answer submitted' : 'Submit answer'}{' '}
                <span>→</span>
              </button>
            </div>
          </section>
          {feedback && (
            <section className="feedback-card surface-card">
              <div className="feedback-head">
                <div>
                  <span className="card-kicker">ANSWER FEEDBACK</span>
                  <h3>
                    Your answer: <b>{feedback.evaluation.score}/10</b>
                    <AiBadge source={feedback.evaluation.source} />
                  </h3>
                </div>
                <div className="delivery-metrics">
                  <span>
                    {feedback.metrics.wpm} <small>WPM</small>
                  </span>
                  <span>
                    {feedback.metrics.fillerCount} <small>fillers</small>
                  </span>
                </div>
              </div>
              {feedback.evaluation.notice && (
                <AiNotice ai={{ source: 'fallback', message: feedback.evaluation.notice }} />
              )}
              {feedback.evaluation.summary && (
                <p className="ai-summary">{feedback.evaluation.summary}</p>
              )}
              <div className="evaluation-grid">
                {['relevance', 'accuracy', 'depth', 'clarity'].map((k) => (
                  <div key={k}>
                    <span>{k}</span>
                    <b>{feedback.evaluation[k]}/10</b>
                    <div className="meter-track">
                      <span style={{ width: `${feedback.evaluation[k] * 10}%` }} />
                    </div>
                  </div>
                ))}
              </div>
              <div className="report-columns">
                <section>
                  <h4>What worked</h4>
                  {feedback.evaluation.strengths.map((x) => (
                    <p key={x}>✓ &nbsp;{x}</p>
                  ))}
                </section>
                <section>
                  <h4>Next time</h4>
                  {feedback.evaluation.improvements.map((x) => (
                    <p key={x}>↗ &nbsp;{x}</p>
                  ))}
                </section>
              </div>
              <div className="ideal-outline">
                <b>Answer outline</b>
                <ol>
                  {feedback.evaluation.idealAnswerOutline.map((x, i) => (
                    <li key={i}>{x}</li>
                  ))}
                </ol>
              </div>
              <button className="button primary" onClick={() => loadNext()} disabled={busy}>
                Continue to next question →
              </button>
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}
