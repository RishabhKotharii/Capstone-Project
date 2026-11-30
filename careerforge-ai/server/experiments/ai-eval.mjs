// AI-mode evaluation for the CareerForge AI paper (experiments A1-A4).
// Runs the production services against the real OpenRouter model named in OPENROUTER_MODEL.
//
// Run from the server folder with a local MongoDB and the NLP service available:
//   EVAL_MONGODB_URI=mongodb://localhost:27017/careerforge_eval \
//   NLP_SERVICE_URL=http://localhost:8001 node experiments/ai-eval.mjs
//
// The evaluation database is dropped before and after the run. Results:
//   experiments/results/ai-eval.json       summary numbers used in the paper
//   experiments/results/ai-eval-raw.jsonl  every input, model response and check decision
// Model output varies between runs, so re-running gives similar, not identical, numbers.
import { AsyncLocalStorage } from 'node:async_hooks';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const EVAL_DB = process.env.EVAL_MONGODB_URI || 'mongodb://localhost:27017/careerforge_eval';
if (!/\/careerforge_eval(\?|$)/.test(EVAL_DB))
  throw new Error('EVAL_MONGODB_URI must point to a database named careerforge_eval');
// Must be set before the app's env module is imported; dotenv never overrides set values.
process.env.MONGODB_URI = EVAL_DB;
process.env.NODE_ENV = 'development';

const mongoose = (await import('mongoose')).default;
const { env } = await import('../src/config/env.js');
const { aiStatus } = await import('../src/services/ai/llm.js');
const { isGrounded } = await import('../src/modules/resume/service.js');
const { createJd } = await import('../src/modules/jd/service.js');
const resume = await import('../src/modules/resume/service.js');
const quiz = await import('../src/modules/quiz/service.js');
const { evaluate, heuristicEvaluation } = await import('../src/modules/interview/service.js');
const { extractSkills } = await import('../src/services/nlp/skills.js');
const { facts } = await import('../src/seed/questionBank.js');
const { ensureQuestionBank } = await import('../src/seed/seedQuestions.js');
const { User } = await import('../src/models/User.js');
const { Profile } = await import('../src/models/Profile.js');
const { JobDescription } = await import('../src/models/JobDescription.js');
const { Question } = await import('../src/models/Question.js');
const { generatedQuestionsSchema } = await import('../src/modules/quiz/schema.js');

const status = aiStatus();
if (!status.configured) throw new Error('Set OPENROUTER_API_KEY and OPENROUTER_MODEL first');

const here = (p) => new URL(p, import.meta.url);
// EVAL_SMOKE=1 runs a tiny subset to check the script; it writes ai-eval-smoke.* files instead.
const SMOKE = process.env.EVAL_SMOKE === '1';
const OUT = SMOKE ? 'ai-eval-smoke' : 'ai-eval';
const allJds = JSON.parse(readFileSync(here('./data/jds.json'))).jds;
const allProfiles = JSON.parse(readFileSync(here('./data/profiles.json'))).profiles;
const profiles = SMOKE
  ? [{ ...allProfiles[0], targets: allProfiles[0].targets.slice(0, 1) }]
  : allProfiles;
const jds = SMOKE
  ? allJds.filter((j) => j.id === profiles[0].targets[0] || j.id === 'jd02')
  : allJds;

// ------------------------------------------------------------ call recorder
// Wraps fetch so every OpenRouter request is timed and its response kept, tagged with
// the experiment item (op) that caused it. NLP-service calls pass through untouched.
// AsyncLocalStorage keeps the tag correct when several items run concurrently.
const calls = [];
const opContext = new AsyncLocalStorage();
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url).includes('/chat/completions')) return realFetch(url, init);
  const op = opContext.getStore() ?? null;
  const body = JSON.parse(init.body);
  const last = body.messages[body.messages.length - 1]?.content || '';
  const record = {
    op,
    task: body.response_format?.json_schema?.name,
    corrective: /did not match the schema/.test(last),
    startedAt: new Date().toISOString(),
  };
  const t0 = performance.now();
  try {
    const response = await realFetch(url, init);
    record.status = response.status;
    const json = await response
      .clone()
      .json()
      .catch(() => null);
    // Timed after the whole body has arrived, not just the response headers.
    record.ms = Math.round(performance.now() - t0);
    record.model = json?.model;
    record.promptTokens = json?.usage?.prompt_tokens;
    record.completionTokens = json?.usage?.completion_tokens;
    record.error = json?.error?.message;
    record.finishReason = json?.choices?.[0]?.finish_reason;
    record.content = json?.choices?.[0]?.message?.content;
    calls.push(record);
    return response;
  } catch (error) {
    record.ms = Math.round(performance.now() - t0);
    record.error = String(error?.message || error);
    calls.push(record);
    throw error;
  }
};
const callsFor = (op) => calls.filter((c) => c.op === op);
const lastContent = (op, task) => {
  const hit = callsFor(op)
    .filter((c) => c.task === task && c.content)
    .pop();
  try {
    return hit ? JSON.parse(hit.content.replace(/^```(?:json)?\s*|\s*```$/g, '')) : null;
  } catch {
    return null;
  }
};

// ------------------------------------------------------------ helpers
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const sd = (a) => Math.sqrt(mean(a.map((x) => (x - mean(a)) ** 2)));
const r2 = (x) => Number(x.toFixed(2));
const pct = (a, p) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))] : null;
};
const lower = (a) => new Set(a.map((s) => s.toLowerCase()));
const raw = [];
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
function timed(op, fn) {
  return opContext.run(op, async () => {
    const t0 = performance.now();
    const value = await fn();
    return { value, ms: Math.round(performance.now() - t0) };
  });
}
async function pool(items, size, worker) {
  let next = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (next < items.length) {
        const i = next++;
        await worker(items[i], i);
      }
    }),
  );
}
async function nlpCanonical(skills) {
  if (!skills.length) return [];
  const r = await realFetch(`${env.NLP_SERVICE_URL}/canonicalize`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ skills }),
  });
  return (await r.json()).skills;
}
let userCount = 0;
const newUser = () =>
  User.create({
    name: `Eval user ${++userCount}`,
    email: `eval${userCount}@example.com`,
    passwordHash: 'not-a-login-account',
  });

// ------------------------------------------------------------ setup
await mongoose.connect(EVAL_DB);
await mongoose.connection.dropDatabase();
await Question.syncIndexes();
await ensureQuestionBank();
const runStarted = new Date();
log(`model ${status.model}; database ${mongoose.connection.name}`);

// ------------------------------------------------------------ A1 JD analysis
const a1 = [];
const analysed = {};
const a1User = await newUser();
for (const jd of jds) {
  const op = `A1:${jd.id}`;
  const dictionary = await extractSkills(jd.text);
  const { value: doc, ms } = await timed(op, () =>
    createJd(a1User._id, { company: jd.company, roleTitle: jd.roleTitle, rawText: jd.text }),
  );
  analysed[jd.id] = doc.toObject();
  const must = doc.parsed.mustHaveSkills || [];
  const nice = doc.parsed.niceToHaveSkills || [];
  const extracted = [...must, ...nice];
  const known = (await nlpCanonical(extracted)).filter((x) => x.canonical).length;
  const dict = lower(dictionary);
  const got = lower(extracted);
  const item = {
    experiment: 'A1',
    jd: jd.id,
    roleTitle: jd.roleTitle,
    source: doc.analysis.source,
    code: doc.analysis.code || null,
    ms,
    dictionarySkills: dictionary,
    mustHaveSkills: must,
    niceToHaveSkills: nice,
    seniority: doc.parsed.seniority,
    roleSummary: doc.parsed.roleSummary,
    responsibilities: doc.parsed.responsibilities,
    dictionaryFoundByAi: [...dict].filter((s) => got.has(s)).length,
    aiOnlySkills: extracted.filter((s) => !dict.has(s.toLowerCase())),
    inTaxonomy: known,
    calls: callsFor(op),
  };
  a1.push(item);
  raw.push(item);
  log(`A1 ${jd.id} ${item.source} ${must.length}+${nice.length} skills ${ms} ms`);
}

// ------------------------------------------------------------ A2 grounded resume tailoring
// Mirrors the sources used by resume/service.js so each rejected line can be explained.
const NUMBER = /\d+(?:[.,]\d+)*%?/g;
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mentions = (text, term) => {
  const phrase = String(term).trim().split(/\s+/).map(escapeRegex).join('\\s+');
  return (
    Boolean(phrase) && new RegExp(`(?:^|[^a-z0-9+#])${phrase}(?=$|[^a-z0-9+#])`, 'i').test(text)
  );
};
function rejectionReason(text, source, guardTerms) {
  const src = String(source || '').toLowerCase();
  for (const n of String(text).match(NUMBER) || [])
    if (!src.includes(n.toLowerCase())) return { kind: 'number', value: n };
  const term = guardTerms.find((t) => mentions(text, t) && !mentions(src, t));
  return term ? { kind: 'guarded term', value: term } : { kind: 'unknown', value: null };
}
const itemSource = (x, fields) =>
  [...fields.map((f) => x[f]), ...(x.techStack || [])].filter(Boolean).join(' \n ');
const profileFacts = (p) =>
  [
    ...(p.achievements || []),
    ...(p.experience || []).map((x) => `${x.title} ${x.company} ${x.description}`),
    ...(p.projects || []).map(
      (x) => `${x.title} ${x.description} ${(x.techStack || []).join(' ')}`,
    ),
    ...(p.education || []).map((x) => `${x.degree} ${x.field} ${x.school}`),
  ]
    .join(' ')
    .toLowerCase();
const profileText = (p) =>
  [p.personal?.summary, ...(p.skills?.technical || []), ...(p.skills?.soft || []), profileFacts(p)]
    .filter(Boolean)
    .join(' \n ');

const a2 = [];
for (const entry of profiles) {
  const user = await newUser();
  await Profile.create({ userId: user._id, ...entry.profile });
  const p = (await Profile.findOne({ userId: user._id }).lean()) || entry.profile;
  for (const target of entry.targets) {
    const src = analysed[target];
    const jd = await JobDescription.create({
      userId: user._id,
      company: src.company,
      roleTitle: src.roleTitle,
      rawText: src.rawText,
      parsed: src.parsed,
      analysis: src.analysis,
    });
    const op = `A2:${entry.id}:${target}`;
    const { value: doc, ms } = await timed(op, () => resume.generate(user._id, jd._id));
    const guardTerms = [
      ...(src.parsed.mustHaveSkills || []),
      ...(src.parsed.niceToHaveSkills || []),
      ...(src.company ? [src.company] : []),
    ];
    const out = lastContent(op, 'resume_tailor');
    const lines = [];
    if (out) {
      const check = (text, source, where) => {
        const accepted = isGrounded(text, source, guardTerms);
        lines.push({
          where,
          text,
          source,
          accepted,
          reason: accepted ? null : rejectionReason(text, source, guardTerms),
        });
      };
      if (out.summary?.trim()) check(out.summary, profileText(p), 'summary');
      for (const [kind, fields] of [
        ['projects', ['title', 'description']],
        ['experience', ['title', 'company', 'description']],
      ])
        (p[kind] || []).forEach((x, i) => {
          for (const b of out[kind]?.find((t) => t.index === i)?.bullets || [])
            check(b, itemSource(x, fields), `${kind}[${i}]`);
        });
    }
    // Secondary check, not part of the app: taxonomy skills named in a line but not in its source.
    // The grounding check only guards JD skills, so these lines are candidates for human review.
    for (const l of lines) {
      const inSource = lower(await extractSkills(l.source));
      l.skillsNotInSource = (await extractSkills(l.text)).filter(
        (k) => !inSource.has(k.toLowerCase()),
      );
    }
    const t = doc.tailoring || {};
    const item = {
      experiment: 'A2',
      profile: entry.id,
      jd: target,
      source: t.source,
      code: t.code || null,
      ms,
      acceptedLines: t.acceptedLines ?? 0,
      rejectedLines: t.rejectedLines ?? 0,
      // Consistency check: the line-by-line re-check must agree with the service's counts.
      recheckAgrees:
        lines.filter((l) => l.accepted).length === (t.acceptedLines ?? 0) &&
        lines.filter((l) => !l.accepted).length === (t.rejectedLines ?? 0),
      matchScoreBefore: doc.matchScoreBefore,
      matchScoreAfter: doc.matchScoreAfter,
      lines,
      calls: callsFor(op),
    };
    a2.push(item);
    raw.push(item);
    log(
      `A2 ${entry.id}/${target} ${item.source} accepted ${item.acceptedLines} rejected ${item.rejectedLines}`,
    );
  }
}

// ------------------------------------------------------------ A3 verified quiz generation
const a3 = [];
const a3User = await newUser();
for (const jd of jds) {
  const src = analysed[jd.id];
  const doc = await JobDescription.create({
    userId: a3User._id,
    company: src.company,
    roleTitle: src.roleTitle,
    rawText: src.rawText,
    parsed: src.parsed,
    analysis: src.analysis,
  });
  const op = `A3:${jd.id}`;
  let result;
  let error = null;
  const { ms } = await timed(op, async () => {
    try {
      result = await quiz.generate(a3User._id, { jdId: doc._id, subject: 'ROLE', n: 10 });
    } catch (e) {
      error = e.code || e.message;
    }
  });
  const genCalls = callsFor(op).filter((c) => c.task === 'quiz_generate');
  const validOutput = (c) => {
    try {
      return generatedQuestionsSchema.safeParse(JSON.parse(c.content)).success;
    } catch {
      return false;
    }
  };
  const outcome =
    genCalls[0] && validOutput(genCalls[0])
      ? 'valid first try'
      : genCalls.some(validOutput)
        ? 'valid after correction'
        : 'failed';
  const gen = lastContent(op, 'quiz_generate');
  const ver = lastContent(op, 'quiz_verify');
  const all = gen?.questions || [];
  const distinct = all.filter((q) => new Set(q.options.map((o) => o.toLowerCase())).size === 4);
  const candidates = distinct.slice(0, 30);
  const verdict = new Map((ver?.answers || []).map((a) => [a.number, a.answer]));
  const questions = candidates.map((q, i) => ({
    text: q.text,
    options: q.options,
    generatorKey: q.answer,
    checkerKey: verdict.has(i + 1) ? verdict.get(i + 1) : null,
    agreed: verdict.get(i + 1) === q.answer,
    explanation: q.explanation,
  }));
  const item = {
    experiment: 'A3',
    jd: jd.id,
    ms,
    error,
    ai: result?.ai || null,
    generationOutcome: outcome,
    truncatedResponses: genCalls.filter((c) => c.finishReason === 'length').length,
    generated: all.length,
    droppedDuplicateOptions: all.length - distinct.length,
    candidates: candidates.length,
    agreed: questions.filter((q) => q.agreed).length,
    servedAiQuestions: result?.aiQuestionCount ?? 0,
    servedTotal: result?.questions?.length ?? 0,
    questions,
    calls: callsFor(op),
  };
  a3.push(item);
  raw.push(item);
  log(`A3 ${jd.id} generated ${item.generated} agreed ${item.agreed} served ${item.servedTotal}`);
}

// ------------------------------------------------------------ A4 AI grading vs rule-based grading
// Rebuilds exactly the 240 answers of experiment E1 in run.mjs (same seed and order).
let seed = 20261126;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};
const pick = (a) => a[Math.floor(rand() * a.length)];
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const NON_ANSWERS = [
  "I don't know.",
  'No idea, sorry.',
  'I am not sure.',
  'Pass.',
  'I do not know about this.',
];
const WORDS =
  'lorem ipsum dolor sit amet blorf quazz zibber nopqr vexil trundle maxo pell sorn'.split(' ');
const gradingJd = {
  roleTitle: 'Graduate Software Engineer',
  parsed: {
    seniority: 'entry',
    mustHaveSkills: [
      'Operating Systems',
      'DBMS',
      'SQL',
      'Java',
      'OOPs',
      'Computer Networks',
      'Linux',
    ],
  },
};
const allFacts = Object.entries(facts).flatMap(([subject, items]) =>
  items.slice(0, 10).map((f) => ({ ...f, subject })),
);
const categories = {
  'non-answer': (f, i) => NON_ANSWERS[i % NON_ANSWERS.length],
  gibberish: () => Array.from({ length: 12 }, () => pick(WORDS)).join(' '),
  'off-topic': (f, i) => {
    const o = allFacts[(i + 17) % allFacts.length];
    return `${cap(o.concept)} is ${o.definition}. I would use it when ${o.scenario}.`;
  },
  'on-topic, incorrect': (f, i) => {
    const o = allFacts[(i + 17) % allFacts.length];
    return `${cap(f.concept)} is ${o.definition}. I would use ${f.concept} when ${o.scenario}.`;
  },
  'on-topic, partial': (f) => `${cap(f.concept)} is ${f.definition}.`,
  'on-topic, complete': (f) =>
    `${cap(f.concept)} is ${f.definition}. I would use ${f.concept} when ${f.scenario}. For example, in a course project I applied ${f.concept} and verified the behaviour with a small test case, and I would compare it with alternatives before choosing it.`,
};
const answers = [];
for (const [category, make] of Object.entries(categories))
  allFacts.forEach((f, i) =>
    answers.push({
      category,
      index: i,
      question: {
        text: `Explain ${f.concept} and describe when you would use it.`,
        topic: f.topic,
      },
      transcript: make(f, i),
    }),
  );
const overall = (e) => (e.relevance + e.accuracy + e.depth + e.clarity) / 4;
const graded = SMOKE ? answers.filter((a) => a.index === 0) : answers;
const a4 = new Array(graded.length);
await pool(graded, 4, async (a, k) => {
  const op = `A4:${a.category}:${a.index}`;
  const { value: scored, ms } = await timed(op, () =>
    evaluate({
      jd: gradingJd,
      question: a.question,
      transcript: a.transcript,
      difficulty: 'medium',
    }),
  );
  const rule = heuristicEvaluation({
    jd: gradingJd,
    question: a.question,
    transcript: a.transcript,
  });
  const item = {
    experiment: 'A4',
    ...a,
    ms,
    source: scored.source,
    usedModel: callsFor(op).length > 0,
    ai: {
      relevance: scored.relevance,
      accuracy: scored.accuracy,
      depth: scored.depth,
      clarity: scored.clarity,
      overall: overall(scored),
      summary: scored.summary,
    },
    ruleBased: { ...rule, overall: overall(rule) },
    calls: callsFor(op),
  };
  a4[k] = item;
  if (k % 20 === 0) log(`A4 ${k + 1}/${graded.length}`);
});
raw.push(...a4);

// ------------------------------------------------------------ summary
const byTask = {};
for (const c of calls) {
  const t = (byTask[c.task] ??= {
    requests: 0,
    corrective: 0,
    httpErrors: 0,
    truncated: 0,
    ms: [],
    promptTokens: 0,
    completionTokens: 0,
  });
  t.requests++;
  if (c.corrective) t.corrective++;
  if (c.finishReason === 'length') t.truncated++;
  if (!c.status || c.status >= 400 || c.error) t.httpErrors++;
  t.ms.push(c.ms);
  t.promptTokens += c.promptTokens || 0;
  t.completionTokens += c.completionTokens || 0;
}
const taskSummary = Object.fromEntries(
  Object.entries(byTask).map(([k, t]) => [
    k,
    {
      requests: t.requests,
      correctiveRetries: t.corrective,
      truncatedAtTokenLimit: t.truncated,
      httpErrors: t.httpErrors,
      medianMs: pct(t.ms, 50),
      p95Ms: pct(t.ms, 95),
      promptTokens: t.promptTokens,
      completionTokens: t.completionTokens,
    },
  ]),
);
const countBy = (items, key) => items.reduce((o, x) => ((o[key(x)] = (o[key(x)] || 0) + 1), o), {});

const a2Lines = a2.flatMap((x) => x.lines);
const a2Rejected = a2Lines.filter((l) => !l.accepted);
const a4ByCat = {};
for (const cat of Object.keys(categories)) {
  const items = a4.filter((x) => x.category === cat);
  a4ByCat[cat] = {
    n: items.length,
    modelGraded: items.filter((x) => x.source === 'ai').length,
    aiMean: r2(mean(items.map((x) => x.ai.overall))),
    aiSd: r2(sd(items.map((x) => x.ai.overall))),
    ruleMean: r2(mean(items.map((x) => x.ruleBased.overall))),
    ruleSd: r2(sd(items.map((x) => x.ruleBased.overall))),
    aiAccuracyMean: r2(mean(items.map((x) => x.ai.accuracy))),
    ruleAccuracyMean: r2(mean(items.map((x) => x.ruleBased.accuracy))),
  };
}
const pairs = (better, worse, grader) => {
  let wins = 0;
  let n = 0;
  for (const i of [...new Set(a4.map((x) => x.index))]) {
    const b = a4.find((x) => x.category === better && x.index === i)[grader].overall;
    for (const w of [].concat(worse)) {
      const s = a4.find((x) => x.category === w && x.index === i)[grader].overall;
      n++;
      if (b > s) wins++;
    }
  }
  return { comparisons: n, higherShare: r2(wins / n) };
};
const ordering = {};
for (const grader of ['ai', 'ruleBased'])
  ordering[grader] = {
    completeAboveNonGibberishOffTopic: pairs(
      'on-topic, complete',
      ['non-answer', 'gibberish', 'off-topic'],
      grader,
    ),
    completeAboveIncorrect: pairs('on-topic, complete', 'on-topic, incorrect', grader),
    partialAboveIncorrect: pairs('on-topic, partial', 'on-topic, incorrect', grader),
  };

const models = [...new Set(calls.map((c) => c.model).filter(Boolean))];
const summary = {
  run: {
    startedAt: runStarted.toISOString(),
    finishedAt: new Date().toISOString(),
    configuredModel: status.model,
    modelsReportedByProvider: models,
    node: process.version,
    totalRequests: calls.length,
    promptTokens: calls.reduce((s, c) => s + (c.promptTokens || 0), 0),
    completionTokens: calls.reduce((s, c) => s + (c.completionTokens || 0), 0),
    inputs: {
      jobDescriptions: jds.length,
      profiles: profiles.length,
      gradedAnswers: graded.length,
    },
  },
  requestsByTask: taskSummary,
  A1_jdAnalysis: {
    n: a1.length,
    bySource: countBy(a1, (x) => x.source),
    fallbackCodes: countBy(
      a1.filter((x) => x.source !== 'ai'),
      (x) => x.code,
    ),
    meanMustHave: r2(mean(a1.map((x) => x.mustHaveSkills.length))),
    meanNiceToHave: r2(mean(a1.map((x) => x.niceToHaveSkills.length))),
    jdsWithNiceToHave: a1.filter((x) => x.niceToHaveSkills.length).length,
    meanDictionarySkills: r2(mean(a1.map((x) => x.dictionarySkills.length))),
    dictionarySkillsKeptByAi: r2(
      a1.reduce((s, x) => s + x.dictionaryFoundByAi, 0) /
        Math.max(
          1,
          a1.reduce((s, x) => s + x.dictionarySkills.length, 0),
        ),
    ),
    meanAiOnlySkills: r2(mean(a1.map((x) => x.aiOnlySkills.length))),
    extractedSkillsInTaxonomy: r2(
      a1.reduce((s, x) => s + x.inTaxonomy, 0) /
        Math.max(
          1,
          a1.reduce((s, x) => s + x.mustHaveSkills.length + x.niceToHaveSkills.length, 0),
        ),
    ),
    medianMs: pct(
      a1.map((x) => x.ms),
      50,
    ),
    p95Ms: pct(
      a1.map((x) => x.ms),
      95,
    ),
  },
  A2_resumeGrounding: {
    resumes: a2.length,
    bySource: countBy(a2, (x) => x.source),
    linesGenerated: a2Lines.length,
    accepted: a2Lines.length - a2Rejected.length,
    rejected: a2Rejected.length,
    rejectedShare: r2(a2Rejected.length / Math.max(1, a2Lines.length)),
    rejectedByKind: countBy(a2Rejected, (l) => l.reason.kind),
    rejectedSummaries: a2Rejected.filter((l) => l.where === 'summary').length,
    resumesWithAnyRejection: a2.filter((x) => x.rejectedLines > 0).length,
    acceptedLinesNamingSkillNotInSource: a2Lines.filter(
      (l) => l.accepted && l.skillsNotInSource.length,
    ).length,
    recheckAgreesWithService: a2.filter((x) => x.recheckAgrees).length,
    meanMatchBefore: r2(mean(a2.map((x) => x.matchScoreBefore))),
    meanMatchAfter: r2(mean(a2.map((x) => x.matchScoreAfter))),
    medianMs: pct(
      a2.map((x) => x.ms),
      50,
    ),
  },
  A3_quizVerification: {
    quizzes: a3.length,
    errors: a3.filter((x) => x.error).length,
    generated: a3.reduce((s, x) => s + x.generated, 0),
    droppedDuplicateOptions: a3.reduce((s, x) => s + x.droppedDuplicateOptions, 0),
    candidates: a3.reduce((s, x) => s + x.candidates, 0),
    agreed: a3.reduce((s, x) => s + x.agreed, 0),
    disagreementShare: r2(
      1 -
        a3.reduce((s, x) => s + x.agreed, 0) /
          Math.max(
            1,
            a3.reduce((s, x) => s + x.candidates, 0),
          ),
    ),
    generationOutcomes: countBy(a3, (x) => x.generationOutcome),
    truncatedGenerationResponses: a3.reduce((s, x) => s + x.truncatedResponses, 0),
    generatorKeyPositions: [0, 1, 2, 3].map(
      (k) => a3.flatMap((x) => x.questions).filter((q) => q.generatorKey === k).length,
    ),
    quizzesFullyServedByAi: a3.filter((x) => x.servedAiQuestions >= 10).length,
    meanAiQuestionsServed: r2(mean(a3.map((x) => x.servedAiQuestions))),
    medianMs: pct(
      a3.map((x) => x.ms),
      50,
    ),
  },
  A4_grading: {
    answers: a4.length,
    modelRequests: a4.filter((x) => x.usedModel).length,
    bySource: countBy(a4, (x) => x.source),
    byCategory: a4ByCat,
    ordering,
    medianMsModelGraded: pct(
      a4.filter((x) => x.usedModel).map((x) => x.ms),
      50,
    ),
  },
};

mkdirSync(here('./results/'), { recursive: true });
writeFileSync(here(`./results/${OUT}.json`), `${JSON.stringify(summary, null, 2)}\n`);
writeFileSync(
  here(`./results/${OUT}-raw.jsonl`),
  `${raw.map((x) => JSON.stringify(x)).join('\n')}\n`,
);
await mongoose.connection.dropDatabase();
await mongoose.disconnect();
log(`done: ${calls.length} model requests; results in experiments/results/`);
console.log(JSON.stringify(summary, null, 2));
