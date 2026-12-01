import { useEffect, useRef, useState } from 'react';
import { api, errorMessage } from '../../lib/api.js';
import { AiBadge, AiNotice } from '../../components/ai/AiNotice.jsx';
export function ResumePage() {
  const [jdId, setJdId] = useState(localStorage.getItem('careerforge-target') || '');
  const [jd, setJd] = useState(null);
  const [resume, setResume] = useState(null);
  const [resumeFile, setResumeFile] = useState(null);
  const [evaluation, setEvaluation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const uploadInput = useRef(null);
  useEffect(() => {
    const update = () => {
      setJdId(localStorage.getItem('careerforge-target') || '');
      setResume(null);
      setEvaluation(null);
      setResumeFile(null);
      if (uploadInput.current) uploadInput.current.value = '';
    };
    window.addEventListener('careerforge:target-change', update);
    return () => window.removeEventListener('careerforge:target-change', update);
  }, []);
  useEffect(() => {
    let alive = true;
    if (!jdId) {
      setJd(null);
      return;
    }
    Promise.all([api.get(`/api/jd/${jdId}`), api.get(`/api/resume/for-jd/${jdId}`)])
      .then(([j, r]) => {
        if (!alive) return;
        setJd(j.data.jd);
        setResume(r.data.resume);
      })
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [jdId]);
  async function generate() {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const r = await api.post('/api/resume/generate', { jdId });
      setResume(r.data.resume);
      const t = r.data.resume.tailoring;
      setNotice(
        t?.source === 'ai'
          ? `Resume tailored by AI using only your profile facts.${t.rejectedLines ? ` ${t.rejectedLines} AI-written line${t.rejectedLines === 1 ? ' was' : 's were'} discarded for adding details your profile does not contain.` : ''}`
          : 'Resume built from your profile facts.',
      );
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function download() {
    if (!resume) return;
    try {
      const r = await api.get(`/api/resume/${resume._id}/pdf`, { responseType: 'blob' });
      const url = URL.createObjectURL(new Blob([r.data], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `careerforge-resume-${resume._id}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(errorMessage(e));
    }
  }
  async function evaluateUploaded(e) {
    e.preventDefault();
    if (!resumeFile || !jdId) return;
    setEvaluating(true);
    setError('');
    setNotice('');
    try {
      const form = new FormData();
      form.append('jdId', jdId);
      form.append('file', resumeFile);
      const r = await api.post('/api/resume/evaluate-upload', form);
      setEvaluation(r.data.evaluation);
      setNotice('Resume evaluated against the selected role. The uploaded PDF was not saved.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setEvaluating(false);
    }
  }
  return (
    <div className="page-wrap">
      <div className="page-title-row">
        <div>
          <span className="eyebrow">ATS-FRIENDLY · SINGLE COLUMN</span>
          <h1>Resume studio</h1>
          <p className="muted">
            Bring your most relevant, verified experience forward for your target role.
          </p>
        </div>
        <div className="privacy-stamp">✦ &nbsp;Profile facts only</div>
      </div>
      {error && <div className="form-alert">{error}</div>}
      {notice && <div className="success-alert">✓ &nbsp;{notice}</div>}
      {!jd ? (
        <div className="surface-card empty-state large-empty">
          <span>▧</span>
          <h2>Select a target role</h2>
          <p>Choose a job description from the header or add one before building your resume.</p>
        </div>
      ) : (
        <div className="resume-layout">
          <section className="resume-controls">
            <div className="surface-card target-summary">
              <span className="card-kicker">TAILORING FOR</span>
              <div className="role-monogram">{(jd.company || jd.roleTitle || 'R')[0]}</div>
              <h2>{jd.roleTitle}</h2>
              <p>{jd.company || 'Target opportunity'}</p>
              <div className="skill-pills">
                {(jd.parsed?.mustHaveSkills || []).slice(0, 6).map((x) => (
                  <span key={x}>{x}</span>
                ))}
              </div>
              <button className="button primary full" onClick={generate} disabled={busy}>
                {busy
                  ? 'Tailoring with AI…'
                  : resume
                    ? 'Regenerate resume'
                    : 'Generate tailored resume'}{' '}
                <span>→</span>
              </button>
              <small className="privacy-caption">
                AI rewrites your summary and bullets for this role using profile facts only. Lines
                that add numbers, skills, or employers your profile does not contain are discarded.
              </small>
            </div>
            <section className="surface-card upload-evaluation-card">
              <span className="card-kicker">ALREADY HAVE A RESUME?</span>
              <h3>Evaluate your PDF</h3>
              <p>Check its extracted text against the required skills in this job description.</p>
              <form onSubmit={evaluateUploaded}>
                <label className="resume-file-label">
                  PDF resume
                  <input
                    ref={uploadInput}
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={(e) => {
                      const selected = e.target.files?.[0] || null;
                      if (selected && selected.size > 8 * 1024 * 1024) {
                        setError('Choose a PDF smaller than 8 MB.');
                        setResumeFile(null);
                        e.target.value = '';
                        return;
                      }
                      setError('');
                      setResumeFile(selected);
                      setEvaluation(null);
                    }}
                  />
                </label>
                <small className="resume-file-hint">
                  {resumeFile
                    ? resumeFile.name
                    : 'Text-based PDF · up to 8 MB · scanned PDFs are not supported'}
                </small>
                <button
                  className="button secondary full"
                  type="submit"
                  disabled={!resumeFile || evaluating}
                >
                  {evaluating ? 'Evaluating PDF…' : 'Evaluate against this role'} <span>→</span>
                </button>
              </form>
              <small className="privacy-caption">
                The PDF is processed in memory. Its text is sent to the AI provider for the written
                review and is not stored by CareerForge.
              </small>
              {evaluation && (
                <div className="resume-evaluation-result" aria-live="polite">
                  <div className="resume-evaluation-score">
                    <div>
                      <span className="card-kicker">KEYWORD MATCH</span>
                      <strong>
                        {evaluation.matchScore === null ? '—' : `${evaluation.matchScore}%`}
                      </strong>
                    </div>
                    {evaluation.coverageScore != null && (
                      <div>
                        <span className="card-kicker">SKILL COVERAGE</span>
                        <strong>{evaluation.coverageScore}%</strong>
                      </div>
                    )}
                  </div>
                  <p className="resume-evaluation-caption">
                    Keyword match: {evaluation.matchedSkills.length} of{' '}
                    {evaluation.requiredSkillCount} required skills use the job description’s exact
                    words. Skill coverage: {evaluation.skillMatches.length} of{' '}
                    {evaluation.requiredSkillCount}, also counting other names for a skill and
                    AI-verified wording.
                  </p>
                  {[
                    ['exact', 'Exact words'],
                    ['alias', 'Same skill, another name'],
                  ].map(([how, label]) => {
                    const list = evaluation.skillMatches.filter((m) => m.how === how);
                    return list.length ? (
                      <div className="resume-evaluation-list" key={how}>
                        <b>{label}</b>
                        <p>{list.map((m) => m.skill).join(' · ')}</p>
                      </div>
                    ) : null;
                  })}
                  {evaluation.skillMatches.some((m) => m.how === 'meaning') && (
                    <div className="resume-evaluation-list">
                      <b>
                        Same meaning, different words <AiBadge source="ai" />
                      </b>
                      {evaluation.skillMatches
                        .filter((m) => m.how === 'meaning')
                        .map((m) => (
                          <p key={m.skill}>
                            {m.skill}:{' '}
                            <span className="resume-evaluation-quote">“{m.evidence}”</span>
                          </p>
                        ))}
                    </div>
                  )}
                  {evaluation.missingSkills.length > 0 && (
                    <div className="resume-evaluation-list">
                      <b>Not found</b>
                      <p>{evaluation.missingSkills.join(' · ')}</p>
                    </div>
                  )}
                  <div className="resume-evaluation-list">
                    <b>Resume sections detected</b>
                    <p>
                      {Object.entries(evaluation.sections)
                        .filter(([, found]) => found)
                        .map(([section]) => section)
                        .join(' · ') || 'No common section headings detected'}
                    </p>
                  </div>
                  <div className="resume-evaluation-list">
                    <b>Suggestions</b>
                    <ul>
                      {evaluation.suggestions.map((suggestion) => (
                        <li key={suggestion}>{suggestion}</li>
                      ))}
                    </ul>
                  </div>
                  <AiNotice ai={evaluation.ai} />
                  {evaluation.review && (
                    <div className="review-block">
                      <b>
                        AI review <AiBadge source="ai" />
                      </b>
                      <p className="ai-summary">{evaluation.review.overallAssessment}</p>
                      {evaluation.review.strengths.length > 0 && (
                        <div className="resume-evaluation-list">
                          <b>What works</b>
                          <ul>
                            {evaluation.review.strengths.map((x) => (
                              <li key={x}>{x}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <div className="resume-evaluation-list">
                        <b>Improve next</b>
                        <ul>
                          {evaluation.review.improvements.map((x) => (
                            <li key={x}>{x}</li>
                          ))}
                        </ul>
                      </div>
                      {evaluation.review.bulletSuggestions.length > 0 && (
                        <div className="resume-evaluation-list">
                          <b>Bullet rewrites</b>
                          {evaluation.review.bulletSuggestions.map((x, i) => (
                            <div className="bullet-suggestion" key={i}>
                              <s>{x.original}</s>
                              <br />→ {x.suggestion}
                              <br />
                              <small>{x.reason}</small>
                            </div>
                          ))}
                          <small className="privacy-caption">
                            Fill any [placeholders] only with results you can verify.
                          </small>
                        </div>
                      )}
                    </div>
                  )}
                  <small className="privacy-caption">{evaluation.note}</small>
                </div>
              )}
            </section>
            {resume && (
              <div className="surface-card match-score-card">
                <span className="card-kicker">SKILL ALIGNMENT</span>
                <div className="score-comparison">
                  <div>
                    <small>PROFILE</small>
                    <strong>{resume.matchScoreBefore}%</strong>
                  </div>
                  <span>→</span>
                  <div className="score-after">
                    <small>RESUME</small>
                    <strong>{resume.matchScoreAfter}%</strong>
                  </div>
                </div>
                <div className="meter-track">
                  <span style={{ width: `${resume.matchScoreAfter}%` }} />
                </div>
                <p>
                  Profile: required skills listed in your profile. Resume: required skills that
                  appear anywhere in the generated resume text.
                </p>
              </div>
            )}
          </section>
          <section className="resume-preview-wrap">
            <div className="preview-toolbar">
              <div>
                <span className="preview-dot" />
                <span>RESUME PREVIEW</span>
              </div>
              {resume && (
                <button className="button dark-button small" onClick={download}>
                  ↓ &nbsp;Download PDF
                </button>
              )}
            </div>
            {resume && <AiNotice ai={resume.tailoring} />}
            {resume ? (
              <article className="resume-paper">
                <header>
                  <h2>{resume.content.name || 'Your Name'}</h2>
                  <p>
                    {Object.values(resume.content.contact || {})
                      .filter(Boolean)
                      .join('  |  ')}
                  </p>
                </header>
                {resume.content.summary && (
                  <section>
                    <h3>SUMMARY</h3>
                    <p>{resume.content.summary}</p>
                  </section>
                )}
                {resume.content.skills?.length > 0 && (
                  <section>
                    <h3>SKILLS</h3>
                    <p>{resume.content.skills.join(' · ')}</p>
                  </section>
                )}
                {resume.content.experience?.length > 0 && (
                  <section>
                    <h3>EXPERIENCE</h3>
                    {resume.content.experience.map((x, i) => (
                      <div className="paper-item" key={i}>
                        <b>
                          {x.title} {x.company && `· ${x.company}`}
                        </b>
                        <small>{[x.startDate, x.endDate].filter(Boolean).join(' — ')}</small>
                        {x.bullets?.length ? (
                          <ul>
                            {x.bullets.map((b) => (
                              <li key={b}>{b}</li>
                            ))}
                          </ul>
                        ) : (
                          <p>{x.description}</p>
                        )}
                      </div>
                    ))}
                  </section>
                )}
                {resume.content.projects?.length > 0 && (
                  <section>
                    <h3>PROJECTS</h3>
                    {resume.content.projects.map((x, i) => (
                      <div className="paper-item" key={i}>
                        <b>{x.title}</b>
                        {x.bullets?.length ? (
                          <ul>
                            {x.bullets.map((b) => (
                              <li key={b}>{b}</li>
                            ))}
                          </ul>
                        ) : (
                          <p>{x.description}</p>
                        )}
                        {x.techStack?.length > 0 && (
                          <small>Technologies: {x.techStack.join(', ')}</small>
                        )}
                      </div>
                    ))}
                  </section>
                )}
                {resume.content.education?.length > 0 && (
                  <section>
                    <h3>EDUCATION</h3>
                    {resume.content.education.map((x, i) => (
                      <div className="paper-item" key={i}>
                        <b>
                          {x.degree} {x.field && `in ${x.field}`}
                        </b>
                        <p>
                          {x.school} {[x.startDate, x.endDate].filter(Boolean).join(' — ')}
                        </p>
                      </div>
                    ))}
                  </section>
                )}
                {resume.content.achievements?.length > 0 && (
                  <section>
                    <h3>ACHIEVEMENTS</h3>
                    <ul>
                      {resume.content.achievements.map((x, i) => (
                        <li key={i}>{x}</li>
                      ))}
                    </ul>
                  </section>
                )}
              </article>
            ) : (
              <div className="preview-empty">
                <div className="paper-ghost">
                  <div />
                  <div />
                  <div />
                  <hr />
                  <div />
                  <div />
                  <div />
                  <div />
                  <hr />
                  <div />
                  <div />
                </div>
                <span className="eyebrow">YOUR DRAFT WILL APPEAR HERE</span>
                <p>Generate a resume to see a clean, selectable-text preview.</p>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
