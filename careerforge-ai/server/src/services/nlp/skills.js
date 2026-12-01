// Client for the FastAPI skills service. Every call degrades gracefully when it is down.
function origin() {
  const base = process.env.NLP_SERVICE_URL || 'http://localhost:8000';
  return /^https?:\/\//i.test(base) ? base : `https://${base}`;
}
async function post(path, body) {
  const r = await fetch(`${origin()}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(4000),
  });
  if (!r.ok) throw new Error(`NLP service returned ${r.status}`);
  return r.json();
}
export async function extractSkills(text) {
  try {
    const j = await post('/extract-skills', { text });
    return Array.isArray(j.skills) ? j.skills.filter((s) => typeof s === 'string') : [];
  } catch {
    return [];
  }
}
const dedupe = (skills) => {
  const seen = new Set();
  return skills.filter((s) => {
    const key = s.toLowerCase();
    if (!s || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};
/** Map free-text skill labels to canonical taxonomy names; unknown labels are kept as typed. */
export async function canonicalizeSkills(skills) {
  const cleaned = dedupe(
    (skills || []).map((s) => String(s).trim().replace(/\s+/g, ' ')).filter(Boolean),
  );
  if (!cleaned.length) return [];
  try {
    const j = await post('/canonicalize', { skills: cleaned.slice(0, 300) });
    const mapped = new Map(
      (Array.isArray(j.skills) ? j.skills : [])
        .filter((x) => x && typeof x === 'object' && typeof x.input === 'string')
        .map((x) => [x.input, typeof x.canonical === 'string' ? x.canonical : null]),
    );
    return dedupe(cleaned.map((s) => mapped.get(s) || s));
  } catch {
    return cleaned;
  }
}
/** Map each label to its canonical taxonomy name (null when unknown); empty map if the service is down. */
export async function canonicalMap(skills) {
  const labels = [...new Set((skills || []).map((s) => String(s).trim()).filter(Boolean))];
  if (!labels.length) return new Map();
  try {
    const j = await post('/canonicalize', { skills: labels.slice(0, 300) });
    return new Map(
      (Array.isArray(j.skills) ? j.skills : [])
        .filter((x) => x && typeof x.input === 'string')
        .map((x) => [x.input, typeof x.canonical === 'string' ? x.canonical : null]),
    );
  } catch {
    return new Map();
  }
}
