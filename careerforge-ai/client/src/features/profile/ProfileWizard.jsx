import { useEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import { api, errorMessage } from '../../lib/api.js';
const blank = {
  personal: {
    name: '',
    email: '',
    phone: '',
    location: '',
    summary: '',
    linkedin: '',
    github: '',
    website: '',
  },
  education: [],
  skills: { technical: [], soft: [] },
  projects: [],
  achievements: [],
  experience: [],
  interests: [],
  hobbies: [],
};
const steps = ['Basics', 'Education', 'Skills & work', 'Beyond work'];
const emptyEdu = { school: '', degree: '', field: '', startDate: '', endDate: '', grade: '' },
  emptyProject = { title: '', description: '', techStack: [], link: '' },
  emptyExp = { company: '', title: '', description: '', startDate: '', endDate: '' };
const add = (arr, item) => [...arr, item];
const FIELD_LABELS = {
  'personal.email': 'Email',
  'personal.name': 'Full name',
  'personal.phone': 'Phone',
  'personal.summary': 'Professional summary',
};
const fieldLabel = (path) =>
  FIELD_LABELS[path] ||
  path
    .replace(/\.(\d+)\./g, (_, i) => ` ${Number(i) + 1} › `)
    .replace(/^(\w)/, (c) => c.toUpperCase());
const merge = (p) => ({
  ...blank,
  ...p,
  personal: { ...blank.personal, ...p.personal },
  skills: { ...blank.skills, ...p.skills },
});
function RepeatRows({ title, items, empty, onChange, render, emptyText }) {
  return (
    <section className="wizard-section">
      <div className="section-heading">
        <div>
          <h3>{title}</h3>
          <p>Add details you want available for your tailored resume.</p>
        </div>
        <button className="button small secondary" onClick={() => onChange(add(items, empty))}>
          ＋ Add
        </button>
      </div>
      {items.length ? (
        items.map((item, i) => (
          <div className="repeat-card" key={i}>
            <button
              className="remove-row"
              aria-label={`Remove ${title}`}
              onClick={() => onChange(items.filter((_, j) => j !== i))}
            >
              ×
            </button>
            {render(item, i)}
          </div>
        ))
      ) : (
        <div className="empty-inline">{emptyText || `No ${title.toLowerCase()} added yet.`}</div>
      )}
    </section>
  );
}
const Field = ({ label, value, onChange, placeholder = '', ...props }) => (
  <label>
    {label}
    <input
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      {...props}
    />
  </label>
);
const Text = ({ label, value, onChange, placeholder = '', ...props }) => (
  <label>
    {label}
    <textarea
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      {...props}
    />
  </label>
);
export function ProfileWizard() {
  const [profile, setProfile] = useState(blank);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState([]);
  const [savedSnapshot, setSavedSnapshot] = useState(JSON.stringify(blank));
  // Text typed in a tag field but not yet added is a draft; Save includes it.
  const drafts = useRef({});
  const [, setDraftTick] = useState(0);
  const [clearTick, setClearTick] = useState(0);
  const setDraft = (path, text) => {
    if (text.trim()) drafts.current[path] = text.trim();
    else delete drafts.current[path];
    setDraftTick((t) => t + 1);
  };
  const withDrafts = (p) => {
    const n = structuredClone(p);
    for (const [path, text] of Object.entries(drafts.current)) {
      const list = path.split('.').reduce((o, k) => o?.[k], n);
      if (Array.isArray(list) && !list.some((x) => x.toLowerCase() === text.toLowerCase()))
        list.push(text);
    }
    return n;
  };
  const dirty =
    !busy && (JSON.stringify(profile) !== savedSnapshot || Object.keys(drafts.current).length > 0);
  const loaded = (p) => {
    const merged = merge(p);
    setProfile(merged);
    setSavedSnapshot(JSON.stringify(merged));
  };
  useEffect(() => {
    api
      .get('/api/profile')
      .then((r) => loaded(r.data.profile))
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setBusy(false));
  }, []);
  // Warn before leaving with unsaved edits, both in-app and when closing the tab.
  const blocker = useBlocker(dirty);
  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (window.confirm('You have unsaved profile changes. Leave without saving?'))
      blocker.proceed();
    else blocker.reset();
  }, [blocker]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const set = (path, value) =>
    setProfile((p) => {
      const n = structuredClone(p);
      const keys = path.split('.');
      let dest = n;
      for (const k of keys.slice(0, -1)) dest = dest[k];
      dest[keys.at(-1)] = value;
      return n;
    });
  const patch = (list, index, key, value) =>
    setProfile((p) => ({
      ...p,
      [list]: p[list].map((x, i) => (i === index ? { ...x, [key]: value } : x)),
    }));
  async function save() {
    setSaving(true);
    setNotice('');
    setError('');
    setFieldErrors([]);
    try {
      const r = await api.put('/api/profile', withDrafts(profile));
      drafts.current = {};
      setClearTick((t) => t + 1);
      loaded(r.data.profile);
      setNotice(
        'Profile saved. Skills are stored under their standard names so they match job descriptions.',
      );
    } catch (e) {
      setError(errorMessage(e));
      setFieldErrors(e.response?.data?.error?.details?.fields || []);
    } finally {
      setSaving(false);
    }
  }
  if (busy) return <div className="loading-card">Loading your profile…</div>;
  return (
    <div className="page-wrap">
      <div className="page-title-row">
        <div>
          <span className="eyebrow">YOUR FOUNDATION</span>
          <h1>Build your profile</h1>
          <p className="muted">
            Add the real details you want CareerForge to use across your preparation.
          </p>
        </div>
        <span className="saved-badge">
          ● &nbsp;{dirty ? 'Unsaved changes' : 'Saved to your account'}
        </span>
      </div>
      {error && (
        <div className="form-alert">
          {error}
          {fieldErrors.length > 0 && (
            <ul>
              {fieldErrors.map((f) => (
                <li key={f.path}>
                  {fieldLabel(f.path)}: {f.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {notice && <div className="success-alert">✓ &nbsp;{notice}</div>}
      <div className="wizard-layout">
        <aside className="step-list">
          {steps.map((x, i) => (
            <button
              key={x}
              className={`step-item ${step === i ? 'selected' : ''} ${i < step ? 'complete' : ''}`}
              onClick={() => setStep(i)}
            >
              <span>{i < step ? '✓' : `0${i + 1}`}</span>
              <div>
                <b>{x}</b>
                <small>
                  {
                    [
                      'Personal details',
                      'Your education',
                      'Skills and experience',
                      'Interests and achievements',
                    ][i]
                  }
                </small>
              </div>
              {i === step && <i>→</i>}
            </button>
          ))}
          <div className="privacy-card">
            <span>✦</span>
            <b>Keep it factual</b>
            <p>Your resume is built from profile facts you enter here.</p>
          </div>
        </aside>
        <div className="wizard-main">
          <div className="wizard-main-head">
            <div>
              <span className="eyebrow">STEP 0{step + 1} / 04</span>
              <h2>{steps[step]}</h2>
            </div>
            <span className="step-count">{step + 1} of 4</span>
          </div>
          {step === 0 && (
            <div className="field-grid">
              <Field
                label="Full name"
                value={profile.personal.name}
                onChange={(v) => set('personal.name', v)}
                placeholder="e.g. Alex Morgan"
              />
              <Field
                label="Email"
                type="email"
                value={profile.personal.email}
                onChange={(v) => set('personal.email', v)}
                placeholder="alex@example.com"
              />
              <Field
                label="Phone"
                value={profile.personal.phone}
                onChange={(v) => set('personal.phone', v)}
                placeholder="+1 555 000 0000"
              />
              <Field
                label="Location"
                value={profile.personal.location}
                onChange={(v) => set('personal.location', v)}
                placeholder="City, country"
              />
              <Text
                label="Professional summary"
                value={profile.personal.summary}
                onChange={(v) => set('personal.summary', v)}
                placeholder="A short introduction grounded in your experience…"
                className="span-two"
              />
              <Field
                label="LinkedIn URL"
                value={profile.personal.linkedin}
                onChange={(v) => set('personal.linkedin', v)}
                placeholder="linkedin.com/in/you"
              />
              <Field
                label="GitHub URL"
                value={profile.personal.github}
                onChange={(v) => set('personal.github', v)}
                placeholder="github.com/you"
              />
              <Field
                label="Portfolio / website"
                value={profile.personal.website}
                onChange={(v) => set('personal.website', v)}
                placeholder="your-site.com"
              />
            </div>
          )}
          {step === 1 && (
            <RepeatRows
              title="Education"
              items={profile.education}
              empty={emptyEdu}
              onChange={(v) => set('education', v)}
              render={(x, i) => (
                <div className="field-grid compact">
                  <Field
                    label="School / institution"
                    value={x.school}
                    onChange={(v) => patch('education', i, 'school', v)}
                  />
                  <Field
                    label="Degree"
                    value={x.degree}
                    onChange={(v) => patch('education', i, 'degree', v)}
                  />
                  <Field
                    label="Field of study"
                    value={x.field}
                    onChange={(v) => patch('education', i, 'field', v)}
                  />
                  <Field
                    label="Grade / GPA"
                    value={x.grade}
                    onChange={(v) => patch('education', i, 'grade', v)}
                  />
                  <Field
                    label="Start"
                    value={x.startDate}
                    onChange={(v) => patch('education', i, 'startDate', v)}
                    placeholder="2022"
                  />
                  <Field
                    label="End"
                    value={x.endDate}
                    onChange={(v) => patch('education', i, 'endDate', v)}
                    placeholder="2026"
                  />
                </div>
              )}
            />
          )}
          {step === 2 && (
            <>
              <div className="field-grid">
                <TagField
                  label="Technical skills"
                  items={profile.skills.technical}
                  onChange={(v) => set('skills.technical', v)}
                  onDraft={(t) => setDraft('skills.technical', t)}
                  clearTick={clearTick}
                  placeholder="Add a skill and press Enter"
                />
                <TagField
                  label="Soft skills"
                  items={profile.skills.soft}
                  onChange={(v) => set('skills.soft', v)}
                  onDraft={(t) => setDraft('skills.soft', t)}
                  clearTick={clearTick}
                  placeholder="Add a skill and press Enter"
                />
              </div>
              <RepeatRows
                title="Projects"
                items={profile.projects}
                empty={emptyProject}
                onChange={(v) => set('projects', v)}
                render={(x, i) => (
                  <div className="field-grid compact">
                    <Field
                      label="Project title"
                      value={x.title}
                      onChange={(v) => patch('projects', i, 'title', v)}
                    />
                    <Field
                      label="Project link"
                      value={x.link}
                      onChange={(v) => patch('projects', i, 'link', v)}
                    />
                    <Text
                      label="What did you build?"
                      value={x.description}
                      onChange={(v) => patch('projects', i, 'description', v)}
                      className="span-two"
                    />
                    <TagField
                      label="Technology stack"
                      items={x.techStack}
                      onChange={(v) => patch('projects', i, 'techStack', v)}
                      onDraft={(t) => setDraft(`projects.${i}.techStack`, t)}
                      clearTick={clearTick}
                      placeholder="Add a technology and press Enter"
                    />
                  </div>
                )}
              />
              <RepeatRows
                title="Experience"
                items={profile.experience}
                empty={emptyExp}
                onChange={(v) => set('experience', v)}
                render={(x, i) => (
                  <div className="field-grid compact">
                    <Field
                      label="Role"
                      value={x.title}
                      onChange={(v) => patch('experience', i, 'title', v)}
                    />
                    <Field
                      label="Company"
                      value={x.company}
                      onChange={(v) => patch('experience', i, 'company', v)}
                    />
                    <Field
                      label="Start"
                      value={x.startDate}
                      onChange={(v) => patch('experience', i, 'startDate', v)}
                    />
                    <Field
                      label="End"
                      value={x.endDate}
                      onChange={(v) => patch('experience', i, 'endDate', v)}
                    />
                    <Text
                      label="What did you do?"
                      value={x.description}
                      onChange={(v) => patch('experience', i, 'description', v)}
                      className="span-two"
                    />
                  </div>
                )}
              />
            </>
          )}
          {step === 3 && (
            <>
              <RepeatRows
                title="Achievements"
                items={profile.achievements.map((text) => ({ text }))}
                empty={{ text: '' }}
                onChange={(v) =>
                  set(
                    'achievements',
                    v.map((x) => x.text),
                  )
                }
                emptyText="Add awards, outcomes, or milestones you can support."
                render={(x, i) => (
                  <Text
                    label={`Achievement ${i + 1}`}
                    value={x.text}
                    onChange={(v) =>
                      set(
                        'achievements',
                        profile.achievements.map((old, j) => (j === i ? v : old)),
                      )
                    }
                    placeholder="Describe an achievement…"
                  />
                )}
              />
              <div className="field-grid">
                <TagField
                  label="Interests"
                  items={profile.interests}
                  onChange={(v) => set('interests', v)}
                  onDraft={(t) => setDraft('interests', t)}
                  clearTick={clearTick}
                  placeholder="Add an interest and press Enter"
                />
                <TagField
                  label="Hobbies"
                  items={profile.hobbies}
                  onChange={(v) => set('hobbies', v)}
                  onDraft={(t) => setDraft('hobbies', t)}
                  clearTick={clearTick}
                  placeholder="Add a hobby and press Enter"
                />
              </div>
            </>
          )}
          <div className="wizard-actions">
            <button
              className="button secondary"
              disabled={step === 0}
              onClick={() => setStep((s) => Math.max(0, s - 1))}
            >
              ← &nbsp;Previous
            </button>
            <div>
              <button className="button primary" onClick={save} disabled={saving || !dirty}>
                {saving ? 'Saving…' : dirty ? 'Save profile' : 'Saved'}
              </button>
              {step < 3 && (
                <button
                  className="button text-button"
                  onClick={() => setStep((s) => Math.min(3, s + 1))}
                >
                  Next step →
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
function TagField({ label, items = [], onChange, onDraft, clearTick, placeholder }) {
  const [value, setValue] = useState('');
  useEffect(() => setValue(''), [clearTick]);
  const update = (text) => {
    setValue(text);
    onDraft?.(text);
  };
  function addTag(e) {
    e?.preventDefault();
    const next = value.trim();
    if (next && !items.some((x) => x.toLowerCase() === next.toLowerCase()))
      onChange([...items, next]);
    update('');
  }
  return (
    <div className="tag-field">
      <form onSubmit={addTag}>
        <label>
          {label}
          <div className="tag-input-wrap">
            <input
              value={value}
              onChange={(e) => update(e.target.value)}
              placeholder={placeholder}
            />
            <button type="submit" aria-label={`Add ${label}`}>
              +
            </button>
          </div>
        </label>
      </form>
      <div className="tag-list">
        {items.map((tag, i) => (
          <button
            key={`${tag}-${i}`}
            className="tag-chip"
            onClick={() => onChange(items.filter((_, j) => j !== i))}
          >
            {tag}
            <span>×</span>
          </button>
        ))}
      </div>
    </div>
  );
}
