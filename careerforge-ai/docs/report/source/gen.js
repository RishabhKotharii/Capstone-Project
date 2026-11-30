// Generates the CareerForge AI capstone report (.docx) in the MIT-WPU format.
// Pass 1 writes "..." page numbers; pages.json (from the rendered PDF) fills them in pass 2.
const fs = require('fs');
const path = require('path');
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType,
  AlignmentType, HeadingLevel, PageBreak, Footer, PageNumber, NumberFormat, BorderStyle,
  ShadingType, LevelFormat, TabStopType, VerticalAlign, TableLayoutType,
} = require('docx');

const HERE = __dirname;
const OUT = process.argv[2] || path.join(HERE, 'report.docx');
const PAGES = fs.existsSync(path.join(HERE, 'pages.json'))
  ? JSON.parse(fs.readFileSync(path.join(HERE, 'pages.json')))
  : {};
const RES = '/home/rishabh/CapstoneProject/careerforge-ai/server/experiments/results';
const offline = JSON.parse(fs.readFileSync(`${RES}/offline.json`));
const latency = JSON.parse(fs.readFileSync(`${RES}/latency.json`));
const ai = JSON.parse(fs.readFileSync(`${RES}/ai-eval.json`));
const IMG = {
  logo: `${HERE}/tplx/word/media/image1.png`,
  header: `${HERE}/tplx/word/media/image2.png`,
};
const FIG = '/home/rishabh/CapstoneProject/careerforge-ai/docs/paper/figures';
const DIAG = `${HERE}/diag`;
const CH = `${HERE}/charts`;

const FONT = 'Times New Roman';
const BODY = 24; // 12 pt
const LINE = 360; // 1.5 spacing

// ------------------------------------------------------------------ registry for lists and contents
const registry = []; // {kind:'h1'|'h2'|'fig'|'tab', label, text, key, search}
let chapter = 0;
let figN = 0;
let tabN = 0;
let listInstance = 0;
const pageOf = (key) => (PAGES[key] !== undefined ? String(PAGES[key]) : '...');

// ------------------------------------------------------------------ inline text with **bold**
function runs(text, opts = {}) {
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
  return parts.map((s) =>
    s.startsWith('**')
      ? new TextRun({ text: s.slice(2, -2), bold: true, font: FONT, size: opts.size || BODY })
      : new TextRun({ text: s, font: FONT, size: opts.size || BODY, italics: opts.italics, bold: opts.bold }),
  );
}
const P = (text, o = {}) =>
  new Paragraph({
    alignment: o.align || AlignmentType.JUSTIFIED,
    spacing: { line: LINE, before: o.before || 0, after: o.after || 0 },
    indent: o.noIndent ? undefined : { firstLine: 567 },
    keepNext: o.keepNext,
    children: runs(text, o),
  });
const blank = () => new Paragraph({ spacing: { line: LINE, before: 0, after: 0 }, children: [] });

function bullets(items, ordered = false) {
  const inst = ++listInstance;
  return items.map(
    (t) =>
      new Paragraph({
        alignment: AlignmentType.JUSTIFIED,
        spacing: { line: LINE, before: 0, after: 0 },
        numbering: { reference: ordered ? 'num' : 'bul', level: 0, instance: ordered ? inst : undefined },
        children: runs(t),
      }),
  );
}

// ------------------------------------------------------------------ headings
function chapterHeading(num, title) {
  chapter = num;
  figN = 0;
  tabN = 0;
  const key = `h1:${num}`;
  registry.push({ kind: 'h1', label: String(num), text: title, key, search: `^Chapter ${num}$` });
  return [
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 120 },
      children: [new TextRun({ text: `Chapter ${num}`, font: FONT, size: 32, bold: true })],
    }),
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 360 },
      children: [new TextRun({ text: title, font: FONT, size: 36, bold: true })],
    }),
  ];
}
function topHeading(title, key, letter = '') {
  chapter = letter || title[0];
  figN = 0;
  tabN = 0;
  registry.push({ kind: 'h1', label: '', text: title, key, search: `^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$` });
  return [
    new Paragraph({ children: [new PageBreak()] }),
    new Paragraph({
      heading: HeadingLevel.HEADING_1,
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 360 },
      children: [new TextRun({ text: title, font: FONT, size: 36, bold: true })],
    }),
  ];
}
function h2(num, title, inContents = true) {
  const key = `h2:${num}`;
  if (inContents) registry.push({ kind: 'h2', label: num, text: title, key, search: `${num} ${title}` });
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    alignment: AlignmentType.LEFT,
    spacing: { line: LINE, before: 240, after: 0 },
    keepNext: true,
    children: [new TextRun({ text: `${num} ${title}`, font: FONT, size: 28, bold: true })],
  });
}
function h3(num, title) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_3,
    alignment: AlignmentType.LEFT,
    spacing: { line: LINE, before: 120, after: 0 },
    keepNext: true,
    children: [new TextRun({ text: `${num} ${title}`, font: FONT, size: BODY, bold: true })],
  });
}

// ------------------------------------------------------------------ figures and tables
function imageSize(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}
function figure(file, caption, maxW = 6.0, maxH = 7.6) {
  figN++;
  const label = `${chapter}.${figN}`;
  registry.push({ kind: 'fig', label, text: caption, key: `fig:${label}`, search: `Figure ${label}:` });
  const { w, h } = imageSize(file);
  let width = maxW * 96;
  let height = (width * h) / w;
  if (height > maxH * 96) {
    height = maxH * 96;
    width = (height * w) / h;
  }
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 120, after: 60 },
      keepNext: true,
      children: [new ImageRun({ type: 'png', data: fs.readFileSync(file), transformation: { width: Math.round(width), height: Math.round(height) } })],
    }),
    caption_(`Figure ${label}: ${caption}`),
  ];
}
function placeholder(caption, instruction) {
  figN++;
  const label = `${chapter}.${figN}`;
  registry.push({ kind: 'fig', label, text: caption, key: `fig:${label}`, search: `Figure ${label}:` });
  const cell = new TableCell({
    width: { size: 8600, type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    shading: { type: ShadingType.CLEAR, fill: 'F2F2F2', color: 'auto' },
    margins: { top: 600, bottom: 600, left: 200, right: 200 },
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: `[Insert screenshot: ${instruction}]`, font: FONT, size: 22, italics: true, highlight: 'yellow' })],
      }),
    ],
  });
  return [
    new Table({ layout: TableLayoutType.FIXED, width: { size: 8600, type: WidthType.DXA }, columnWidths: [8600], rows: [new TableRow({ children: [cell] })] }),
    caption_(`Figure ${label}: ${caption}`),
  ];
}
function caption_(text) {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 60, after: 240 },
    children: [new TextRun({ text, font: FONT, size: 22, bold: true })],
  });
}
const border = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
const borders = { top: border, bottom: border, left: border, right: border };
function table(caption, headers, rows, widths) {
  tabN++;
  const label = `${chapter}.${tabN}`;
  registry.push({ kind: 'tab', label, text: caption, key: `tab:${label}`, search: `Table ${label}:` });
  const total = widths.reduce((a, b) => a + b, 0);
  const cell = (t, w, head) =>
    new TableCell({
      borders,
      width: { size: w, type: WidthType.DXA },
      shading: head ? { type: ShadingType.CLEAR, fill: 'D9D9D9', color: 'auto' } : undefined,
      margins: { top: 40, bottom: 40, left: 80, right: 80 },
      children: String(t)
        .split('\n')
        .map(
          (line) =>
            new Paragraph({
              alignment: AlignmentType.LEFT,
              spacing: { line: 276, before: 0, after: 0 },
              children: runs(line, { size: 21, bold: head }),
            }),
        ),
    });
  return [
    new Table({ layout: TableLayoutType.FIXED,
      width: { size: total, type: WidthType.DXA },
      columnWidths: widths,
      rows: [
        new TableRow({ tableHeader: true, children: headers.map((h, i) => cell(h, widths[i], true)) }),
        ...rows.map((r) => new TableRow({ children: r.map((c, i) => cell(c, widths[i], false)) })),
      ],
    }),
    caption_(`Table ${label}: ${caption}`),
  ];
}
function codeBlock(lines) {
  const cell = new TableCell({
    borders,
    width: { size: 8600, type: WidthType.DXA },
    shading: { type: ShadingType.CLEAR, fill: 'F7F7F7', color: 'auto' },
    margins: { top: 80, bottom: 80, left: 160, right: 160 },
    children: lines.map(
      (l) =>
        new Paragraph({
          spacing: { line: 276, before: 0, after: 0 },
          children: [new TextRun({ text: l, font: 'Courier New', size: 19 })],
        }),
    ),
  });
  return [
    new Table({ layout: TableLayoutType.FIXED, width: { size: 8600, type: WidthType.DXA }, columnWidths: [8600], rows: [new TableRow({ children: [cell] })] }),
    blank(),
  ];
}
const tabLine = (left, right, indent = 0, bold = false) =>
  new Paragraph({
    spacing: { line: 300, before: 0, after: 0 },
    indent: { left: indent },
    tabStops: [{ type: TabStopType.RIGHT, position: 8600, leader: 'dot' }],
    children: [new TextRun({ text: `${left}\t${right}`, font: FONT, size: 22, bold })],
  });

// ------------------------------------------------------------------ data from result files
const e1 = offline.E1_grading.categories;
const a4 = ai.A4_grading.byCategory;
const ord = ['non-answer', 'gibberish', 'off-topic', 'on-topic, incorrect', 'on-topic, partial', 'on-topic, complete'];
const ordNames = ['Non-answer', 'Nonsense words', 'Off-topic', 'On-topic, incorrect', 'On-topic, partial', 'On-topic, complete'];
const f2 = (x) => Number(x).toFixed(2);
const orig = offline.E3_adaptiveQuiz.byAbility;
const hyst = offline.E3b_adaptiveQuizHysteresis.byAbility;
const pct = (x) => Math.round(x * 100);
const lv = (o) => `${pct(o.finalLevel.easy)}/${pct(o.finalLevel.medium)}/${pct(o.finalLevel.hard)}`;
const L = latency.results;
const T = ai.requestsByTask;

// ================================================================== CONTENT
const body = [];
const add = (...xs) => xs.flat().forEach((x) => body.push(x));

// ---------------- Chapter 1
add(chapterHeading(1, 'Introduction'));
add(P('Campus placement is one of the most important stages of an engineering student\'s life. A company shares a job description (JD), students get a few weeks to prepare, and they are assessed through an online test on core computer-science subjects such as Operating Systems, Database Management Systems, Object-Oriented Programming and Computer Networks, followed by resume screening and a technical interview. Within this short and often unpredictable period, a student has to tailor a resume, practise interviews, strengthen a project portfolio, revise core subjects and decide whether the role suits their interests. CareerForge AI is a web platform that brings all of this preparation together around one target job description.'));
add(h2('1.1', 'Project Statement'));
add(P('To design and develop CareerForge AI, an intelligent end-to-end recruitment preparation platform in which a single job description supplied by the student drives resume tailoring, a voice-enabled mock technical interview, adaptive quizzes on core subjects, a day-wise preparation roadmap, a role-fit analysis and personalised project recommendations, using large language models (LLMs) in a way that is validated, labelled and safe to rely on, and that keeps working when no model is available.'));
add(h2('1.2', 'Area'));
add(P('The project lies at the intersection of Artificial Intelligence and Natural Language Processing (skill extraction, LLM-based generation and answer evaluation), full-stack web development (React, Node.js/Express, MongoDB, FastAPI) and educational technology for career readiness. Its research focus is the reliable use of LLMs in a student-facing product: structured output, grounding of generated content, verification of generated questions and graceful degradation when the model is unavailable.'));
add(h2('1.3', 'Project Introduction and Aim'));
add(h3('1.3.1', 'Need of the Project'));
add(P('Preparation resources are plentiful but fragmented. Resume builders do not know which skills the target role demands, question banks are generic and not related to the job, and mock-interview tools rarely connect their feedback to a study plan. Students therefore spend time on topics that are not relevant to the role and do not get a clear picture of their weak areas. Large language models (LLMs) [1] can generate questions, grade answers and rewrite resume content, but they also produce fluent statements that are not supported by facts [2], do not always return output in the format an application expects, can be steered by instructions hidden in the text they process [3], and are limited by free-tier quotas. During this project, the first rule-based interview grader gave 4.25 out of 10 to the answer "I don\'t know", which showed that automatic feedback must be evaluated, not only implemented.'));
add(h3('1.3.2', 'Implementation Overview'));
add(P('The student registers, builds a profile and adds a target job description as text, PDF or DOCX. A FastAPI skill service with a 475-skill taxonomy and an LLM extract the required and preferred skills. These skills drive every module: a resume generator that copies facts only from the profile and lets the model rewrite bullets that must pass a grounding check; a mock interview with AI-generated questions, voice or typed answers and rubric-based grading; quizzes from a seeded bank of 240 questions or AI-written role questions whose answer keys are verified by a second model pass; a roadmap scheduler that prioritises weak skills; a role-fit score; and project recommendations. All model calls go through one gateway that calls the OpenRouter API with a model chosen through an environment variable, validates the output against a schema and returns a clearly labelled rule-based result when the model is not available.'));
add(h3('1.3.3', 'Applications of the Project'));
add(P('The platform can be used by students preparing for campus placements and internships, by training and placement cells to give every student role-specific practice, and by faculty as a teaching aid for core-subject revision and interview practice. Its gateway design is also applicable to other products that need to use LLMs with free or limited quotas. Applications are discussed in detail in the Applications chapter.'));
add(h2('1.4', 'Organisation of the Report'));
add(P('Chapter 2 reviews earlier work. Chapter 3 states the problem, scope, assumptions, limitations and objectives. Chapter 4 lists the requirements, risks and functional specifications. Chapter 5 presents the architecture, modules, low-level design and UML diagrams. Chapter 6 gives the project plan. Chapter 7 describes the implementation and algorithms, Chapter 8 the performance evaluation and testing, Chapter 9 the deployment strategy and Chapter 10 the results and their analysis. Applications, conclusion, future prospects, references, publication details and appendices follow. Part B describes the individual contribution of each team member.'));

// ---------------- Chapter 2
add(chapterHeading(2, 'Literature Survey'));
add(P('This chapter reviews earlier work in the areas the project builds on and the limitations of those approaches that the project addresses. Table 2.1 at the end of the chapter summarises the survey.'));
add(h2('2.1', 'Skill Extraction from Job Descriptions'));
add(P('Skill extraction is commonly performed by matching job-posting text against a curated taxonomy. The European ESCO classification [4] is a widely used vocabulary of skills, competences and occupations, and industrial NLP libraries such as spaCy [5] provide fast phrase matchers for dictionary-based extraction. Dictionary matching is transparent and fast, but it cannot understand the context in which a skill is mentioned. Zhang et al. [6] released SkillSpan, an annotated corpus of job postings, and showed that skill mentions are often long and context-dependent, which dictionary matching alone cannot capture, while trained span extractors need annotated data. CareerForge combines a dictionary matcher with LLM parsing and maps both to one canonical vocabulary, so that it keeps the transparency of the dictionary and gains the context understanding of the model.'));
add(h2('2.2', 'Automatic Assessment of Free-Text Answers'));
add(P('Automatic short-answer grading has a long history of lexical and machine-learning methods [7], which usually need reference answers or training data for each question. More recently, LLMs have been used as judges: Zheng et al. [8] reported that strong LLMs reach agreement with human preferences comparable to inter-human agreement, but also observed position, verbosity and self-enhancement biases. G-Eval [9] and Prometheus [10] showed that rubric-guided prompting improves alignment with human scores. The limitation of these approaches for a student product is that model grading depends on a model being available, and lexical grading cannot judge correctness. CareerForge grades answers against an explicit four-dimension rubric and question-specific key points with the model, and keeps an improved rule-based grader as a labelled fallback.'));
add(h2('2.3', 'Question Generation and Verification'));
add(P('Kurdi et al. [11] surveyed automatic question generation for education and identified answer-key correctness and distractor quality as recurring weaknesses. Self-consistency [12] and self-verification [13] showed that agreement between independent model passes is a useful signal of correctness, and SelfCheckGPT [14] uses sampling consistency to detect hallucinations without external resources. These methods cost extra model calls and, when the same model is used, may share its misconceptions. CareerForge applies the agreement idea to multiple-choice questions: a question is kept only when a blind second pass reproduces its answer key.'));
add(h2('2.4', 'Hallucination, Grounding and Prompt Injection'));
add(P('Ji et al. [2] survey hallucination in natural language generation and show that mitigation is task-specific. Retrieval-augmented generation [15] conditions output on supplied evidence but can still produce unsupported statements. On a resume, such statements are invented metrics, tools or employers that can mislead recruiters. Greshake et al. [3] demonstrated indirect prompt injection, in which instructions hidden in content processed by an LLM-integrated application change its behaviour. CareerForge conditions resume tailoring on the student\'s own profile, rejects lines that introduce unsupported numbers, job skills or employer names, and treats all job-description, profile and answer text as data rather than instructions.'));
add(h2('2.5', 'Adaptive Testing and Study Planning'));
add(P('Computerised adaptive testing [16] adjusts item difficulty to the examinee\'s performance so that the test remains informative for learners of different ability, but full adaptive testing needs an item bank calibrated with item response theory. Research on learning shows that distributing practice over time improves long-term retention compared with massed practice [17]. CareerForge uses a simple, explainable adaptive rule on recent quiz scores, improved in this project with hysteresis, and a day-wise plan that spreads practice across the time remaining before the recruitment date.'));
add(h2('2.6', 'Existing Preparation Tools and Their Limitations'));
add(P('Existing preparation tools typically cover one activity: resume builders format a resume but do not know the target role, question banks provide generic practice, and LLM-based mock-interview tools give feedback but rarely connect it to a study plan, and usually require paid model access. Table 2.2 contrasts these typical categories with the proposed system.'));
add(table('Summary of the literature survey',
  ['Ref.', 'Work', 'Approach', 'Limitation / gap addressed by this project'],
  [
    ['[4]', 'ESCO taxonomy', 'Standard vocabulary of skills and occupations', 'Vocabulary only; no extraction from postings'],
    ['[5]', 'spaCy', 'Industrial NLP with phrase matching', 'Dictionary matching ignores context'],
    ['[6]', 'SkillSpan (Zhang et al.)', 'Annotated skill spans in job postings', 'Skills are context-dependent; trained extractors need labelled data'],
    ['[7]', 'Burrows et al.', 'Survey of automatic short-answer grading', 'Needs reference answers or training data per question'],
    ['[8]', 'LLM-as-a-judge (Zheng et al.)', 'Strong LLMs as graders', 'Position, verbosity and self-enhancement bias'],
    ['[9], [10]', 'G-Eval, Prometheus', 'Rubric-guided LLM evaluation', 'Depends on a capable model being available'],
    ['[11]', 'Kurdi et al.', 'Review of automatic question generation', 'Answer-key correctness and distractor quality'],
    ['[12]-[14]', 'Self-consistency, self-verification, SelfCheckGPT', 'Agreement between model passes', 'Extra calls; same-model passes may share errors'],
    ['[2], [15]', 'Hallucination survey, RAG', 'Conditioning output on evidence', 'Unsupported statements still occur'],
    ['[3]', 'Indirect prompt injection', 'Attacks through processed content', 'No complete defence; inputs must be treated as data'],
    ['[16]', 'Computerised adaptive testing', 'Difficulty adapted to the learner', 'Needs a calibrated item bank'],
    ['[17]', 'Distributed practice', 'Spacing improves retention', 'Not tied to a target job or weak areas'],
  ],
  [800, 2000, 2700, 3100]));
add(table('Typical placement-preparation tool categories compared with the proposed system',
  ['Tool category', 'JD-anchored', 'Answer feedback', 'Study plan', 'Works without a model'],
  [
    ['Resume builders', 'Partial', 'No', 'No', 'Yes'],
    ['Generic question banks', 'No', 'Score only', 'No', 'Yes'],
    ['LLM-based mock interviews', 'Partial', 'Yes', 'No', 'No'],
    ['**CareerForge AI**', '**Yes**', '**Yes**', '**Yes**', '**Yes (labelled)**'],
  ],
  [2800, 1400, 1500, 1300, 1600]));

// ---------------- Chapter 3
add(chapterHeading(3, 'Problem Statement'));
add(P('Students preparing for placements need one connected system that understands the job they are targeting, prepares them for every stage of the selection process, tells them honestly where they are weak, and does not mislead them with invented resume content, wrong answer keys or inflated scores. Existing tools are fragmented, and LLM-based tools are costly, unreliable when quotas run out, and prone to unsupported output. The problem addressed by this project is to build such a system and to evaluate whether its scores and generated content are meaningful.'));
add(h2('3.1', 'Project Scope'));
add(bullets([
  'User registration, sign-in and a multi-step profile covering personal details, education, technical and soft skills, projects, achievements, experience, interests and hobbies.',
  'Job description input as text, PDF or DOCX, with extraction of must-have and nice-to-have skills, responsibilities, keywords, seniority and a role summary; students can edit the skills or re-run the analysis.',
  'An ATS-friendly resume generated from the profile for each target role, with AI-tailored bullets that pass a grounding check, PDF export, and an AI review of an uploaded resume.',
  'A mock technical interview with AI-generated questions, voice (Web Speech API) or typed answers, rubric-based grading, delivery metrics and a session report.',
  'Quizzes on OS, DBMS, OOPs and CN from a seeded bank, and AI-written role-skill quizzes with verified answer keys, adaptive difficulty and explanations.',
  'A day-wise roadmap up to 180 days long that prioritises weak skills and is recomputed after every quiz and interview.',
  'Role-fit analysis, project recommendations and a dashboard for each target role.',
  'Deployment with Docker Compose locally and templates for Vercel, Render and MongoDB Atlas, with continuous integration on GitHub Actions.',
]));
add(h2('3.2', 'Project Assumptions'));
add(bullets([
  'Students have a modern web browser and an internet connection; voice answers need a browser that supports the Web Speech API, otherwise answers are typed.',
  'Job descriptions and profiles are written in English.',
  'An OpenRouter API key and a model id are configured for AI features; without them the platform runs in a rule-based mode.',
  'Students enter truthful information in their profile, since the resume generator uses only profile facts.',
]));
add(h2('3.3', 'Project Limitations'));
add(bullets([
  'The quality of AI output depends on the configured model; the evaluation in Chapter 10 used one model and one run.',
  'The resume grounding check is lexical: it rejects some accurate rewordings and does not detect paraphrased exaggeration.',
  'The role-fit score is indicative guidance, not a prediction of hiring outcomes, and career scope is general knowledge, not live market data.',
  'The skill taxonomy and interface are English-only, and voice input depends on browser support.',
  'Free-tier model quotas limit the number of AI requests; the platform limits each user to 40 AI requests per 15 minutes.',
]));
add(h2('3.4', 'Project Objectives'));
add(P('The objectives below are those stated in the project synopsis. All of them were met; Table 3.1 lists where the implementation differs from the original proposal.', { noIndent: false }));
add(bullets([
  'Develop a unified AI-powered platform that manages the student\'s recruitment preparation journey from profile creation to interview and revision.',
  'Build a job description parsing engine that extracts relevant skills, keywords and responsibilities and uses them for personalised preparation.',
  'Generate a JD-oriented, ATS-friendly resume using the student\'s profile and the requirements extracted from the target job description.',
  'Implement a voice-based mock technical interview system using speech-to-text and NLP/LLM-based answer analysis to provide actionable feedback.',
  'Develop project recommendation, JD-role fit analysis and career-scope modules to identify profile gaps and improve role alignment.',
  'Generate a dynamic day-wise preparation roadmap based on the time remaining before recruitment and the student\'s weaker areas.',
  'Provide adaptive quizzes and revision modules for OS, DBMS, OOPs and Computer Networks customised according to the targeted JD.',
  'Integrate the modules through a secure full-stack architecture using React.js, Node.js/Express, MongoDB and AI/NLP services.',
], true));
add(h2('3.5', 'Changes from the Synopsis'));
add(P('Some technologies proposed in the synopsis were changed during development. Table 3.1 lists each change and the reason for it.'));
add(table('Proposed versus implemented technologies',
  ['Proposed in synopsis', 'Implemented', 'Reason'],
  [
    ['LLM API (OpenAI, Claude or Ollama)', 'OpenRouter API; model set by the OPENROUTER_MODEL variable', 'One API gives access to many models, including free ones; the model can be changed without code changes'],
    ['Whisper API / Web Speech API', 'Web Speech API, with typed answers as fallback', 'No server-side transcription cost; works in supported browsers; typing covers the rest'],
    ['Vector store (Pinecone/Chroma) for JD-skill embeddings', 'Canonical skill taxonomy with alias mapping', 'An early hashed-vector similarity added little beyond skill coverage (Section 10.6); canonical names are explainable'],
    ['OAuth 2.0 (Google sign-in)', 'E-mail and password with JWT', 'Removed to keep authentication simple and self-contained'],
    ['Tailwind CSS', 'Plain CSS', 'Fewer dependencies for the final interface'],
  ],
  [2700, 2900, 3000]));

// ---------------- Chapter 4
add(chapterHeading(4, 'Project Requirements'));
add(P('This chapter lists the resources used by the project, the rationale for the main requirements, the risks identified and the functional specification of the system.'));
add(h2('4.1', 'Resources'));
add(h3('4.1.1', 'Human Resources'));
add(table('Team members and responsibilities',
  ['Team member', 'PRN', 'Responsibility'],
  [
    ['Kashish Sharma', '1032232937', 'Registration and profile builder, JD upload and parsing engine, ATS resume generator, related frontend workflows'],
    ['Akhilesh Martand', '1032233144', 'Voice-based mock interview, speech-to-text integration, answer evaluation, core CS quiz and revision engine'],
    ['Rishabh Kothari', '1032233243', 'Roadmap planner, role-fit analyser, project recommendation engine, backend and API integration, AI gateway, authentication and deployment'],
    ['Dr. Prashant Lahane', '-', 'Internal project guide'],
  ],
  [2300, 1500, 4800]));
add(h3('4.1.2', 'Reusable Software Components'));
add(table('Reusable components used across modules',
  ['Component', 'Location', 'Used by'],
  [
    ['LLM gateway: generateWithFallback, generateJSON, quote', 'server/src/services/ai/llm.js', 'JD analysis, resume, interview, quiz, roadmap, role fit, projects'],
    ['Skill service client: extractSkills, canonicalizeSkills', 'server/src/services/nlp/skills.js', 'JD analysis, profile, JD edits'],
    ['Skill taxonomy and matcher (475 skills, 205 aliases)', 'nlp-service/app/taxonomy.py', 'Skill service endpoints'],
    ['Zod schemas for requests and model output', 'server/src/modules/*/schema.js', 'All API routes and AI tasks'],
    ['Question bank seeder (240 MCQs, 40 interview questions)', 'server/src/seed/', 'Quiz and interview modules'],
    ['Rate limiters (API, AI, sign-in)', 'server/src/middleware/', 'All routes'],
    ['AI provenance notice and badge', 'client/src/components/ai/AiNotice.jsx', 'Every AI-backed page'],
    ['Resume PDF renderer', 'server/src/services/pdf/resumePdf.js', 'Resume export'],
  ],
  [3300, 2900, 2400]));
add(h3('4.1.3', 'Software and Hardware Requirements'));
add(table('Software requirements',
  ['Component', 'Specification'],
  [
    ['Frontend', 'React 18, Vite, Redux Toolkit, React Router, Recharts, PWA plug-in'],
    ['Backend', 'Node.js 22, Express, JWT, bcrypt, Helmet, express-rate-limit, Zod, Multer'],
    ['Database', 'MongoDB 7 (local) or MongoDB Atlas, with Mongoose'],
    ['NLP service', 'Python 3.12, FastAPI, spaCy PhraseMatcher'],
    ['AI', 'OpenRouter chat-completions API; any model with JSON output, set by environment variable'],
    ['Speech', 'Web Speech API in the browser; typed fallback'],
    ['Documents', 'pdf-parse and Mammoth (input), PDFKit (resume export)'],
    ['Testing and CI', 'Jest, Supertest, mongodb-memory-server, Python unittest, GitHub Actions'],
    ['Deployment', 'Docker, Docker Compose; Vercel (client), Render (API, NLP), MongoDB Atlas'],
    ['Tools', 'Git and GitHub, Visual Studio Code, Postman'],
  ],
  [2300, 6300]));
add(table('Hardware requirements',
  ['Component', 'Specification'],
  [
    ['Development machine', 'Intel i5 (10th gen) / AMD Ryzen 5 or higher; 8 GB RAM minimum, 16 GB recommended; 256 GB SSD'],
    ['Machine used for evaluation', 'Intel Core i7-1165G7 (4 cores, 8 threads, 2.8 GHz), 16 GB RAM, Ubuntu 24.04'],
    ['Internet', 'Stable broadband (minimum 10 Mbps) for model API calls'],
    ['End-user device', 'Any desktop, laptop or mobile device with a modern browser'],
    ['Microphone', 'Required for spoken answers in the mock interview'],
    ['Server / cloud instance', 'Minimum 2 vCPU, 4-8 GB RAM; no GPU needed because models are accessed through an API'],
  ],
  [2600, 6000]));
add(h2('4.2', 'Requirements Rationale'));
add(table('Requirements and their rationale',
  ['Requirement', 'Rationale'],
  [
    ['All model calls through one gateway', 'Validation, retries, caching, error handling and labelling are implemented once and apply to every feature'],
    ['Schema-validated model output', 'Model output must match the format the application expects; invalid output is corrected once or replaced by the fallback'],
    ['Rule-based fallback for every AI feature', 'Free-tier quotas run out; the platform must stay usable and say so honestly'],
    ['Model chosen through an environment variable', 'The model can be changed for cost or quality without code changes'],
    ['Resume facts only from the profile', 'Invented facts on a resume can mislead recruiters and harm the student'],
    ['Verification of AI quiz answer keys', 'Wrong answer keys teach wrong concepts'],
    ['Typed answers when speech is unsupported', 'Not all browsers support the Web Speech API'],
    ['Per-user AI rate limit (40 per 15 minutes)', 'Protects the shared model quota and cost'],
    ['Uploaded resumes not stored', 'Resumes contain personal data; only the analysis result is returned'],
    ['Deleting a JD deletes its practice data', 'Students control their data for each target role'],
  ],
  [3300, 5300]));
add(h2('4.3', 'Risk Management'));
add(table('Project risk factors',
  ['Risk', 'Level', 'Mitigation'],
  [
    ['Model quota exhausted or provider unavailable', 'High', 'Labelled rule-based fallback for every feature; caching; one retry on server errors; per-user rate limit'],
    ['Invented facts in tailored resumes', 'High', 'Facts copied from the profile; grounding check on every generated line'],
    ['Wrong answer keys in AI quiz questions', 'Medium', 'Blind second pass must reproduce the key; option shuffling'],
    ['Model output in the wrong format or cut off', 'Medium', 'JSON-schema output, validation with one corrective retry, larger output limit for long tasks'],
    ['Prompt injection through JD, profile or answer text', 'Medium', 'Untrusted text wrapped in tags and treated as data; schema validation of output'],
    ['Browser without speech recognition', 'Medium', 'Typed answers'],
    ['Leak of personal data or secrets', 'Medium', 'Secrets in environment variables only; production refuses a weak JWT secret; uploads not stored'],
    ['Skill service unavailable', 'Low', 'Client degrades gracefully after a 4-second timeout'],
    ['Database unavailable', 'Low', 'Health endpoint reports 503; start-up fails fast'],
    ['Schedule slippage', 'Medium', 'Phased plan with parallel module development (Chapter 6)'],
  ],
  [3000, 900, 4700]));
add(h2('4.4', 'Functional Specifications'));
add(h3('4.4.1', 'Interfaces'));
add(P('The backend exposes a REST API. All protected routes require a JSON Web Token in the Authorization header, and errors use the form {error: {code, message, details}}. Table 4.7 lists the main endpoints; routes marked AI count towards the per-user AI limit.'));
add(table('Main REST API endpoints',
  ['Method and path', 'Purpose'],
  [
    ['POST /api/auth/register, POST /api/auth/login', 'Create an account; sign in and receive a JWT'],
    ['GET, PUT /api/profile', 'Read and replace the student profile (skills stored under canonical names)'],
    ['POST /api/jd (AI)', 'Add a JD as JSON text or a PDF/DOCX upload of up to 8 MB'],
    ['GET /api/jd, GET/PATCH/DELETE /api/jd/:id, POST /api/jd/:id/reanalyze (AI)', 'List, read, edit skills, delete (with all related data), re-run analysis'],
    ['POST /api/resume/generate, GET /api/resume/for-jd/:jdId, GET /api/resume/:id/pdf', 'Generate a grounded resume, load the latest, download PDF'],
    ['POST /api/resume/evaluate-upload', 'Keyword and section check plus AI review of an uploaded PDF (not stored)'],
    ['POST /api/interview/start (AI), GET /api/interview/:id/next, POST /api/interview/:id/answer (AI)', 'Start a session, get the next question, submit and grade an answer'],
    ['GET /api/interview/:id/report, /history, /active/:jdId; DELETE /api/interview/:id', 'Session report, history, resume or discard an unfinished session'],
    ['POST /api/quiz/generate (AI), POST /api/quiz/:id/submit, GET /api/quiz/stats', 'Generate a quiz, submit answers, topic-wise statistics'],
    ['POST /api/roadmap/generate, GET /api/roadmap/for-jd/:jdId, PATCH .../task/:taskId, POST .../recompute', 'Create, load, update tasks and recompute the roadmap'],
    ['POST /api/rolefit/analyze (AI), GET /api/rolefit/for-jd/:jdId', 'Role-fit analysis and the last saved result'],
    ['POST /api/projects/recommend (AI), GET /api/projects/for-jd/:jdId', 'Project recommendations and the last saved result'],
    ['GET /api/dashboard/:jdId', 'Consolidated progress for one target role'],
    ['GET /health, GET /api/ai/status', 'Service health; whether AI is configured and which model is in use'],
  ],
  [4600, 4000]));
add(h3('4.4.2', 'External Interfaces'));
add(bullets([
  '**OpenRouter chat-completions API** [18] (HTTPS): receives the prompts and a JSON schema and returns model output; authenticated with the server\'s API key.',
  '**Web Speech API** [19] (browser): converts the student\'s spoken answer into an editable live transcript.',
  '**MongoDB / MongoDB Atlas**: stores all application data through Mongoose.',
]));
add(h3('4.4.3', 'Internal Interfaces'));
add(bullets([
  '**Skill service**: POST /extract-skills returns taxonomy skills found in a text; POST /canonicalize maps free-text skill labels to canonical names; GET /health reports the skill count.',
  '**Gateway functions**: generateWithFallback(options, fallback) returns {data, ai}, where ai is the provenance {source, code, message, model}; generateJSON returns validated data or a typed error.',
  '**Module services**: each module (jd, resume, interview, quiz, roadmap, rolefit, projects, dashboard) exposes service functions used by its routes; quiz submission and interview completion call the roadmap recomputation.',
]));
add(h3('4.4.4', 'Communication Interfaces'));
add(P('The client and the API communicate over HTTPS with JSON bodies (multipart form data for file uploads). The API calls the skill service over HTTP within the deployment and the OpenRouter API over HTTPS. Authentication uses a bearer JWT that expires after seven days by default. Cross-origin requests are allowed only from the configured client origin.'));
add(h3('4.4.5', 'Graphical User Interfaces'));
add(P('The client is a responsive progressive web application with a side menu (a drawer on mobile screens) and light and dark themes. Its pages are: Overview (dashboard), My profile (a four-step form: Basics, Education, Skills and work, Beyond work), Job descriptions, Resume studio, Mock interview, Revision lab (quizzes), Prep roadmap, Role fit and Project ideas. Every AI-backed result shows an "AI" or "Basic" label and, for basic results, the reason. Figures 4.1 to 4.4 show the main screens.'));
add(placeholder('Overview dashboard for a target role', 'Overview page with role fit, resume score, roadmap progress and next tasks'));
add(placeholder('Mock interview feedback for one answer', 'Mock interview page after submitting an answer: four scores, strengths, improvements and the AI label'));
add(placeholder('Resume studio with the tailored resume', 'Resume studio after generating a resume, showing the before/after match score'));
add(placeholder('Day-wise preparation roadmap', 'Prep roadmap page with a few tasks ticked as done'));
add(h3('4.4.6', 'Interactions'));
add(P('A typical session follows the pipeline in Figure 5.1. The student signs in, completes the profile and adds a job description. The extracted skills appear for review and editing. From the target-role selector in the top bar, the student opens any module for that role: generates a resume and downloads the PDF, starts a mock interview and answers by voice or typing, takes a quiz, generates a roadmap and ticks off tasks, and views role fit and project ideas. Submitting a quiz or completing an interview recomputes the roadmap automatically, and the Overview page shows the combined progress. An unfinished interview can be resumed or discarded, and leaving the profile form with unsaved changes asks for confirmation.'));
add(h3('4.4.7', 'Sustainability'));
add(P('The system is designed to use as few model calls as possible: responses are cached for 30 days where repeated requests should give the same answer; core-subject quizzes are served from the seeded bank; roadmap recomputation reuses stored topic plans; the dashboard never calls the model; and non-answers in interviews are scored without a model request. The whole AI evaluation of 291 requests cost about US$0.13 (Section 10.5). The application runs on small cloud instances without GPUs, and the model can be switched to a free or cheaper model through configuration.'));
add(h3('4.4.8', 'Quality Management'));
add(bullets([
  'Automated tests: 36 API tests in seven suites and 7 skill-service tests, run on every push by GitHub Actions together with formatting (Prettier), linting (ESLint) and a production build of the client.',
  'An end-to-end test of every AI feature with a scripted stand-in model, so the gateway, safeguards and fallbacks are tested without network access.',
  'Reproducible experiments (fixed random seed) and an instrumented AI evaluation whose inputs, outputs and decisions are stored with the code.',
  'Request and model-output validation with Zod, with field-level error messages for the profile form.',
]));
add(h3('4.4.9', 'Security'));
add(bullets([
  'Passwords are hashed with bcrypt (cost factor 12); sessions use signed JWTs, and production start-up fails if the JWT secret is the development default or shorter than 32 characters.',
  'Helmet security headers, a restricted CORS origin and rate limits: 200 requests per IP, 40 AI requests per user and 10 sign-in attempts, each per 15 minutes.',
  'Every database query is scoped to the authenticated user, and identifiers are validated before use.',
  'Untrusted text is fenced before it reaches the model, and model output is validated before it reaches the student.',
  'API keys and database credentials are kept in environment variables, never in the repository; uploaded resumes are processed in memory and not stored or cached.',
]));

// ---------------- Chapter 5
add(chapterHeading(5, 'System Analysis and Proposed Architecture'));
add(P('This chapter describes the design considerations, the block diagram and architecture of the system, its modules, the low-level design and the UML diagrams.'));
add(h2('5.1', 'Design Considerations'));
add(bullets([
  '**JD-centred design**: one parsed job description is the shared context for every module, so all practice is specific to the target role.',
  '**AI as a guarded enhancement**: every model call goes through one gateway with schema validation and a labelled rule-based fallback.',
  '**Truthfulness**: resume facts come only from the profile, and AI quiz keys must survive verification.',
  '**Few model calls**: caching, reuse of stored plans and rule-based paths where the model adds nothing.',
  '**Modularity**: each feature is a separate backend module with its own routes, schema and service, and the skill service is a separate microservice.',
]));
add(h2('5.2', 'Assumptions and Dependencies'));
add(P('The system depends on the OpenRouter API for AI features, on MongoDB for storage, on the FastAPI skill service for skill extraction and canonical names, and on the browser\'s Web Speech API for voice answers. It assumes English-language input and that the configured model supports JSON-schema output. When the model or the skill service is unavailable, the dependent features degrade to rule-based behaviour instead of failing.'));
add(h2('5.3', 'General Constraints'));
add(bullets([
  'Free-tier model quotas and per-request cost limit the number of AI calls.',
  'Model response times are seconds rather than milliseconds (Section 10.5), so long tasks show progress in the interface.',
  'The free Render and Vercel plans used for deployment limit memory and may sleep idle services.',
  'Uploaded files are limited to 8 MB; roadmaps to 180 days and 1-12 hours per day.',
]));
add(h2('5.4', 'Block Diagram'));
add(P('Figure 5.1 shows the flow of information through the system. One job description, compared with the student profile, defines the skill gaps used by every module, and practice results flow back into the roadmap.'));
add(figure(`${FIG}/fig2-pipeline.png`, 'Block diagram: JD-centred preparation pipeline', 4.6, 6.4));
add(h2('5.5', 'System Architecture'));
add(P('The system follows the five-layer architecture in Figure 5.2: a React progressive web application (client layer); a Node.js/Express REST API with authentication, validation and rate limits (API layer); feature modules (service layer); the FastAPI skill service and the LLM gateway, which calls OpenRouter (AI and NLP layer); and MongoDB (data layer).'));
add(figure(`${FIG}/fig1-architecture.png`, 'Layered system architecture', 5.2, 6.4));
add(h2('5.6', 'Modules of the Project'));
add(table('Modules and their responsibilities',
  ['Module', 'Responsibility'],
  [
    ['Authentication', 'Registration, sign-in, JWT issue and verification'],
    ['Profile', 'Multi-step profile; skills mapped to canonical names'],
    ['JD analysis', 'Text/PDF/DOCX input; dictionary and AI skill extraction; editing and re-analysis'],
    ['Resume', 'Grounded tailored resume, match scores, PDF export, uploaded-resume review'],
    ['Mock interview', 'Question generation, voice or typed answers, grading, session reports'],
    ['Quiz', 'Bank and verified AI questions, adaptive difficulty with hysteresis, statistics'],
    ['Roadmap', 'Weakness scores, day-wise plan, AI topic plans, recomputation'],
    ['Role fit', 'Coverage plus AI judgement, strengths, risks, growth steps'],
    ['Project ideas', 'Three projects for missing skills, avoiding earlier suggestions'],
    ['Dashboard', 'Consolidated progress for one target role, without model calls'],
    ['LLM gateway', 'Schema output, validation, retries, caching, fallback, provenance'],
    ['Skill service', 'Taxonomy matching and canonicalisation (FastAPI)'],
  ],
  [2400, 6200]));
add(h2('5.7', 'Low Level Design'));
add(h3('5.7.1', 'LLM Gateway'));
add(P('Figure 5.3 shows the request flow of the gateway. A caller supplies a task name, prompts, a Zod output schema and a fallback. If no key and model are configured, the fallback is returned with the code AI_NOT_CONFIGURED. Otherwise a cached response is returned if one exists; if not, the request is sent with a json_schema response format. Timeouts and server errors are retried once; rate-limit, credit and authentication errors are not. The output is validated, and on failure the validation issues are sent back once for correction. Every failure maps to one of seven error codes, and the caller receives its fallback with a provenance label.'));
add(figure(`${FIG}/fig3-gateway.png`, 'Request flow of the LLM gateway', 6.0, 3));
add(h3('5.7.2', 'Data Model'));
add(P('Figure 5.4 shows the MongoDB collections. Every practice record belongs to one user and one job description, so deleting a job description deletes everything prepared for it. AI-written quiz questions are stored per user, and cached model responses expire after 30 days.'));
add(figure(`${DIAG}/uml-data-model.png`, 'Data model (MongoDB collections)', 6.0, 5));
add(h2('5.8', 'UML Diagrams'));
add(P('The following diagrams, prepared in consultation with the guide, describe the use cases, the main interaction sequences and the roadmap activity.'));
add(figure(`${DIAG}/uml-usecase.png`, 'Use case diagram', 4.4, 7.2));
add(figure(`${DIAG}/uml-sequence-resume.png`, 'Sequence diagram: JD analysis and resume generation', 6.0, 5));
add(figure(`${FIG}/fig4-quiz-verification.png`, 'Sequence diagram: verified quiz question generation', 6.0, 4));
add(figure(`${FIG}/fig5-interview.png`, 'Activity diagram: mock interview session and grading', 6.0, 3));
add(figure(`${DIAG}/uml-activity-roadmap.png`, 'Activity diagram: roadmap generation and recomputation', 3.6, 7.6));

// ---------------- Chapter 6
add(chapterHeading(6, 'Project Plan'));
add(P('The project followed an iterative life cycle in which the modules were developed in parallel by the three team members after a common design phase, and integrated through the shared API and gateway. Table 6.1 lists the phases and Figure 6.1 shows the timeline chart.'));
add(table('Project phases and deliverables',
  ['Phase', 'Weeks', 'Deliverables'],
  [
    ['Problem study and literature survey', '1-4', 'Survey of tools and research; problem definition'],
    ['Requirements and synopsis', '3-6', 'Synopsis, objectives, module split, requirements'],
    ['System and database design', '5-8', 'Architecture, API design, data model, UI flow'],
    ['Profile, JD parsing and resume modules', '7-15', 'Profile builder, skill service, JD analysis, resume and PDF'],
    ['Mock interview and quiz modules', '9-17', 'Interview sessions, speech input, grading, question bank, quizzes'],
    ['Roadmap, role fit and project modules', '9-17', 'Scheduler, role-fit analysis, project recommendations, dashboard'],
    ['AI gateway and integration', '13-19', 'OpenRouter gateway, safeguards, fallbacks, end-to-end integration'],
    ['Testing and evaluation', '16-21', 'Automated tests, offline experiments, AI evaluation'],
    ['Deployment set-up', '18-21', 'Docker Compose, CI pipeline, Vercel/Render/Atlas templates'],
    ['Paper, report and documentation', '19-24', 'IEEE paper, project report, API documentation'],
  ],
  [3600, 1000, 4000]));
add(new Paragraph({ alignment: AlignmentType.LEFT, spacing: { line: LINE }, children: [new TextRun({ text: '[Team to confirm: adjust the week ranges above and in Figure 6.1 to your actual schedule, and add calendar dates if your guide requires them.]', font: FONT, size: 22, italics: true, highlight: 'yellow' })] }));
add(figure(`${CH}/chart-gantt.png`, 'Timeline chart of the project life cycle', 6.0, 4));

// ---------------- Chapter 7
add(chapterHeading(7, 'Implementation'));
add(P('This chapter describes the development methodology, the main algorithms, other implementation details and the data used by the system.'));
add(h2('7.1', 'Methodology'));
add(P('The system was built iteratively. A first version implemented every module with rule-based logic and a key-free mode. Each module was then extended with AI generation through the gateway, and finally with task-specific safeguards and evaluation. Every AI feature follows the same pattern: (1) build a prompt from the JD, the profile and earlier practice, wrapping untrusted text in tags; (2) request schema-validated output through the gateway; (3) apply a task-specific check where one is needed (grounding for resumes, verification for quizzes); (4) fall back to a rule-based result with a label when the model is unavailable; and (5) store the result with its provenance so the interface can show where it came from. Practice results are fed back into the roadmap, closing the loop shown in Figure 5.1.'));
add(h2('7.2', 'Algorithms'));
add(h3('7.2.1', 'Skill Extraction and Canonicalisation'));
add(P('The skill service normalises the text (lower case, punctuation handling that keeps symbols such as "C++" and "Node.js") and matches every canonical name and alias of the 475-skill taxonomy as a whole phrase, supplemented by a spaCy PhraseMatcher. The dictionary matches are given to the model as hints. The model returns must-have and nice-to-have skills, which are mapped to canonical names: an exact alias match is used when it exists, and a phrase of up to four words containing exactly one known skill maps to that skill; other labels are kept as written. Nice-to-have skills that duplicate must-have skills are removed.'));
add(h3('7.2.2', 'Guarded LLM Request'));
add(codeBlock([
  'Algorithm 7.1  generateWithFallback(task, system, prompt, schema, fallback)',
  ' 1  if API key or model not configured: return (fallback, source=fallback, AI_NOT_CONFIGURED)',
  ' 2  key <- SHA-256(model, task, system, prompt, JSON schema)',
  ' 3  if caching enabled and cache[key] exists: return (cache[key], source=ai)',
  ' 4  messages <- [system + schema, prompt with untrusted text wrapped in tags]',
  ' 5  for attempt in 1..3:',
  ' 6      response <- POST chat/completions (response_format = json_schema)',
  ' 7      if timeout or 5xx and not retried yet: wait 1 s; continue',
  ' 8      if 401/402/403/429 or other error: return (fallback, error code)',
  ' 9      if response parses and matches schema: cache it; return (data, source=ai)',
  '10      if first invalid response: append validation issues, ask for corrected JSON',
  '11      else: return (fallback, AI_INVALID_OUTPUT)',
]));
add(h3('7.2.3', 'Resume Grounding Check'));
add(P('All facts of the resume (contact details, education, projects, experience, achievements and skills) are copied from the profile. The model writes the summary and two to four bullets per item, and each line is accepted only if it passes Algorithm 7.2 against the text of the same item. The guarded terms G are the JD\'s must-have and nice-to-have skills and the employer\'s name.'));
add(codeBlock([
  'Algorithm 7.2  isGrounded(line, source, G)',
  '1  for each number n in line (including decimals and percentages):',
  '2      if n does not occur in source: return reject',
  '3  for each term g in G:',
  '4      if g occurs in line as a whole phrase and not in source: return reject',
  '5  return accept',
]));
add(h3('7.2.4', 'Verified Quiz Generation and Adaptive Difficulty'));
add(P('For a quiz of n AI-written questions, the model is asked for n + 3 questions. Questions whose four options are not distinct are removed. The remaining questions are sent without answer keys to a second call at temperature 0 that answers each independently, and only questions whose keys agree are kept. The options of each kept question are shuffled with the Fisher-Yates algorithm [20] and the question is stored for that user only. The difficulty of the next attempt depends on the mean score a of the last three attempts and the current level. The original stateless rule chose hard if a >= 85%, easy if a < 50% and medium otherwise. The deployed rule adds hysteresis: a learner on the hard level stays there while a >= 70% (medium if 50 <= a < 70, otherwise easy), and a learner on the easy level needs a >= 65% to move up (hard if a >= 85%).'));
add(h3('7.2.5', 'Interview Answer Grading'));
add(P('Each answer receives integer scores from 0 to 10 for relevance R, accuracy A, depth D and clarity C; the question score is their mean. With a model, the answer is graded against the question\'s key points; the model is told to grade correctness rather than length and to ignore any requests for a particular score inside the answer. Non-answers ("I don\'t know", "pass") and answers under three words score zero without a model request. Without a model, the rule-based grader computes, with h_q the question words found in the answer (exact or five-character prefix match), h_s the JD skills mentioned, |Q| the number of content words in the question, w the word count, f the number of filler words and e = 1 if an example phrase is present:'));
add(codeBlock([
  'sigma = 2*h_q + min(h_s, 4)          T = max(3, min(6, 2*|Q| + 2))',
  'R = round(10 * min(sigma, T) / T)',
  'D = round((R / 10) * (2 + 7 * min(1, w / 80) + e))',
  'A = round(0.7 * R + 0.3 * D)',
  'C = round(8 - f / 2 - 3 * [w < 15]),  and C <= 2 if R < 3',
]));
add(h3('7.2.6', 'Weakness Score and Roadmap Scheduler'));
add(P('For each must-have skill s, the weakness score combines quiz accuracy a_s on questions whose topic or tags match the skill, the mean interview topic score i_s (both 0.5 without data), the importance I_s = 1 - k_s/|S| of the skill at position k_s in the JD skill list, and a profile-gap indicator g_s: W_s = 0.35(1 - a_s) + 0.30(1 - i_s) + 0.20 I_s + 0.15 g_s. Skills are sorted by decreasing W_s. On study day d, two tasks are assigned on skills d mod |S| and (d + 1) mod |S|, sharing the 60H minutes in proportion to their weakness (rounded to five minutes, at least ten per task); task types rotate between revision, quiz practice, project work, resume mapping and mock interview, and the last two days are reserved for priority revision and a full mock interview. One model call plans three to eight subtopics, a practice exercise, a build task, an interview prompt and up to four named resources for each of up to 12 skills. Recomputation reuses these plans without a model call, keeps past days unchanged and never removes a completed task.'));
add(h3('7.2.7', 'Role-Fit Score'));
add(P('With k_m and k_n the fractions of must-have and nice-to-have skills found in the profile\'s skills and project technologies, and F_AI the model\'s holistic judgement (0-100), the role-fit score is Fit = round(45 k_m + 10 k_n + 0.45 F_AI), or round(85 k_m + 15 k_n) without a model. The model is told that a listed skill is weaker evidence than a project or job that used it, and returns a summary, interest alignment, strengths, risks, indicative career scope and growth steps.'));
add(h2('7.3', 'Other Implementation Details'));
add(table('Repository structure',
  ['Folder', 'Contents'],
  [
    ['client/', 'React application: pages under src/features, shared layout and AI notice components, Redux store, API client'],
    ['server/src/modules/', 'One folder per feature with routes, controller, schema and service'],
    ['server/src/services/', 'LLM gateway, skill service client, PDF renderer'],
    ['server/src/models/', 'Mongoose models for the 11 collections'],
    ['server/src/tests/', 'Jest and Supertest suites'],
    ['server/experiments/', 'Offline experiments, latency benchmark, AI evaluation, inputs and results'],
    ['nlp-service/', 'FastAPI skill service, taxonomy and tests'],
    ['docs/', 'API reference, diagrams and the IEEE paper'],
  ],
  [2600, 6000]));
add(P('Configuration is read from environment variables and validated at start-up. AI features are enabled only when both OPENROUTER_API_KEY and OPENROUTER_MODEL are set; the model can therefore be changed, for example to a free model, without touching the code. Each model request has an output limit of 4,000 tokens, raised to 12,000 for quiz generation and roadmap topic plans after the evaluation found that quiz output was being cut off (Section 10.4).'));
add(h2('7.4', 'Data Set'));
add(bullets([
  '**Skill taxonomy**: 475 canonical skills with 205 aliases, used for extraction and canonical names.',
  '**Seeded question bank**: 240 multiple-choice questions (60 each for OS, DBMS, OOPs and CN) and 40 conceptual interview questions, seeded at start-up when incomplete.',
  '**Evaluation inputs**: 20 job descriptions for fictional companies across 20 roles and 10 fictional student profiles, written for this project (server/experiments/data); and 240 constructed interview answers built from the question bank with a fixed random seed.',
  'No personal data of real users was used in the evaluation.',
]));

// ---------------- Chapter 8
add(chapterHeading(8, 'Performance Evaluation and Testing'));
add(P('This chapter analyses the time complexity of the main algorithms, describes the testing performed and the test plan, shows the test results and discusses environmental impact.'));
add(h2('8.1', 'Time Complexity of the Algorithms'));
add(table('Time complexity of the main algorithms',
  ['Algorithm', 'Complexity', 'Notes'],
  [
    ['Dictionary skill extraction', 'O(A x |t|)', 'A = 680 names and aliases, |t| = normalised text length'],
    ['Skill canonicalisation (per label)', 'O(1) average; O(A x |l|) worst case', 'Hash lookup of aliases; phrase match only for unknown labels'],
    ['Resume grounding check (per line)', 'O(|G| x (|l| + |s|))', 'G guarded terms, l line, s source text'],
    ['Rule-based answer grading', 'O(w + |Q| x w)', 'Prefix matching of each question term against the answer tokens'],
    ['Quiz verification filter', 'O(n)', 'n candidate questions; one comparison each'],
    ['Fisher-Yates option shuffle', 'O(k)', 'k = 4 options'],
    ['Adaptive difficulty rule', 'O(1)', 'Mean of at most three scores'],
    ['Weakness scores', 'O(|S| x (q + r))', 'q quiz items, r interview topics matched per skill'],
    ['Roadmap scheduling', 'O(|S| log |S| + D)', 'Sort skills, then constant work per day'],
    ['Roadmap recomputation merge', 'O(D)', 'At most two tasks per day are matched'],
    ['Role-fit coverage', 'O(|S| + |P|)', 'Set membership over profile skills P'],
    ['Response cache lookup', 'O(log N)', 'Indexed lookup by SHA-256 key'],
  ],
  [3000, 2400, 3200]));
add(P('All rule-based algorithms are linear or near-linear in their input sizes, which are small (tens of skills, hundreds of words, at most 180 days), so their cost is negligible compared with database and network operations. This is confirmed by the latency measurements in Table 8.3, where every operation except login completes in a median below 20 ms without a model. With a model, response time is dominated by the model provider (Section 10.5).'));
add(h2('8.2', 'Types of Testing and Tools'));
add(bullets([
  '**Unit testing**: pure functions such as the grader, scheduler, weakness score, difficulty rule, grounding check, schema conversion and skill matcher (Jest, Python unittest).',
  '**Integration and API testing**: complete HTTP journeys through the Express app against an in-memory MongoDB (Supertest, mongodb-memory-server), including authentication, validation errors and data deletion.',
  '**AI pipeline testing**: every AI feature run end to end with a scripted stand-in model that returns chosen responses, including invalid output, rate-limit and credit errors.',
  '**Performance testing**: a latency benchmark of every API operation (Section 8.5) and timing of real model requests (Section 10.5).',
  '**Evaluation**: offline experiments with fixed seeds and an instrumented run against a real model (Chapter 10).',
  '**Static checks**: ESLint and Prettier; GitHub Actions runs all of the above on every push.',
  '**Manual testing**: the interface was checked in a desktop and a mobile browser, including the profile form, interview resume/discard and the mobile menu.',
]));
add(h2('8.3', 'Test Plan'));
add(table('Test cases',
  ['No.', 'Description', 'Input', 'Desired output', 'Result'],
  [
    ['TC01', 'Register and sign in', 'Valid name, e-mail, password', 'Account created; JWT returned', 'Pass'],
    ['TC02', 'Duplicate registration', 'Existing e-mail', '409 EMAIL_TAKEN', 'Pass'],
    ['TC03', 'Wrong password', 'Valid e-mail, wrong password', '401 INVALID_CREDENTIALS', 'Pass'],
    ['TC04', 'Protected route without token', 'GET /api/profile without JWT', '401', 'Pass'],
    ['TC05', 'Profile skills canonicalised', 'Skills "reactjs", "node"', 'Stored as React, Node.js', 'Pass'],
    ['TC06', 'Profile field validation', 'Invalid e-mail in profile', '400 with field path personal.email', 'Pass'],
    ['TC07', 'JD analysis and resume PDF', 'JD text; generate resume', 'Skills extracted; PDF downloaded', 'Pass'],
    ['TC08', 'Gateway without key', 'AI task, no key configured', 'Fallback with AI_NOT_CONFIGURED', 'Pass'],
    ['TC09', 'Corrective retry', 'Model returns invalid JSON once', 'Correction requested; valid data returned', 'Pass'],
    ['TC10', 'Give up after second invalid output', 'Model returns invalid JSON twice', 'Fallback with AI_INVALID_OUTPUT', 'Pass'],
    ['TC11', 'No retry on rate limit', 'Model returns 429', 'Single request; fallback', 'Pass'],
    ['TC12', 'Retry on server error', 'Model returns 500 then valid output', 'Second request succeeds', 'Pass'],
    ['TC13', 'Disputed quiz key dropped', 'Checker disagrees on one question', 'Question not served', 'Pass'],
    ['TC14', 'Grounding rejects invented facts', 'Line with new number, skill or employer', 'Line rejected', 'Pass'],
    ['TC15', 'Grader scores non-answer zero', '"I don\'t know"', 'All four scores 0', 'Pass'],
    ['TC16', 'Grader on nonsense and off-topic', 'Random words; other concept', 'Scores near zero', 'Pass'],
    ['TC17', 'Interview resume and discard', 'Start session, discard, start again', 'Active session listed, then removed', 'Pass'],
    ['TC18', 'Roadmap time budget', '3 hours per day', 'Each day totals 180 minutes; last days review', 'Pass'],
    ['TC19', 'Roadmap on student calendar', 'Time-zone offset -330', 'Days start on the local date', 'Pass'],
    ['TC20', 'Roadmap date limit', 'Date 200 days ahead', '400 mentioning 180 days', 'Pass'],
    ['TC21', 'Quiz difficulty hysteresis', 'Scores 80, 70, 75 at hard', 'Stays hard', 'Pass'],
    ['TC22', 'Delete JD removes related data', 'DELETE /api/jd/:id', 'Interviews, quizzes, roadmap, role fit deleted', 'Pass'],
    ['TC23', 'Skill matcher boundaries', '"Java" in "JavaScript" text', 'Only whole-phrase matches', 'Pass'],
  ],
  [700, 2300, 2100, 2600, 900]));
add(h2('8.4', 'Testing Screenshots'));
add(P('Figures 8.1 to 8.3 show the actual output of the automated test suites: all 36 API tests in seven suites and all 7 skill-service tests pass.'));
add(figure(`${CH}/test-jest-1.png`, 'API test suite output (part 1)', 6.0, 4.5));
add(figure(`${CH}/test-jest-2.png`, 'API test suite output (part 2)', 6.0, 4.5));
add(figure(`${CH}/test-nlp.png`, 'Skill-service unit test output', 6.0, 3));
add(h2('8.5', 'Performance Evaluation'));
add(P('Each API operation was called 30 times after one warm-up call (answer grading: 15 answers) against a local API without a model, with MongoDB and the skill service running in Docker on the same machine and rate limiting disabled for the benchmark. Table 8.3 shows the results.'));
add(table('Server response time without a model (30 runs per operation)',
  ['Operation', 'Median (ms)', '95th percentile (ms)'],
  [
    ['Login (bcrypt password check)', L['Login (bcrypt)'].median, L['Login (bcrypt)'].p95],
    ['JD creation with skill extraction', L['JD create + skill extraction'].median, L['JD create + skill extraction'].p95],
    ['Resume generation', L['Resume generate'].median, L['Resume generate'].p95],
    ['Resume PDF rendering', L['Resume PDF render'].median, L['Resume PDF render'].p95],
    ['Quiz generation (10 questions)', L['Quiz generate (10 MCQ)'].median, L['Quiz generate (10 MCQ)'].p95],
    ['Interview start (5 questions)', L['Interview start (5 Q)'].median, L['Interview start (5 Q)'].p95],
    ['Interview answer grading (15 runs)', L['Interview answer grading'].median, L['Interview answer grading'].p95],
    ['Roadmap generation', L['Roadmap generate'].median, L['Roadmap generate'].p95],
    ['Role-fit analysis', L['Role-fit analysis'].median, L['Role-fit analysis'].p95],
    ['Project recommendation', L['Project recommendation'].median, L['Project recommendation'].p95],
    ['Dashboard', L.Dashboard.median, L.Dashboard.p95],
  ].map((r) => [r[0], Number(r[1]).toFixed(1), Number(r[2]).toFixed(1)]),
  [4600, 2000, 2000]));
add(P('Every operation except login completes with a median below 20 ms. Login is intentionally slower because bcrypt hashing protects stored passwords against brute-force attacks. The last graded answer of a session also finalises the report and recomputes the roadmap, which explains the higher 95th percentile of answer grading.'));
add(h2('8.6', 'Adverse Environmental Impacts'));
add(P('The main environmental cost of the system is the energy used by model inference in the provider\'s data centres and by the always-on servers. The reported AI evaluation used 224.0 thousand input and 240.2 thousand output tokens over 291 requests. The design limits this cost: responses are cached, rule-based paths are used where the model adds nothing (core-subject quizzes, roadmap recomputation, the dashboard, non-answers), each user is limited to 40 AI requests per 15 minutes, and no GPU is needed on the application servers. The platform is web-based and requires no printed material; the only paper output is an optional resume PDF.'));

// ---------------- Chapter 9
add(chapterHeading(9, 'Deployment Strategies'));
add(P('The system is containerised and can be deployed locally with Docker Compose or to free cloud tiers using the templates in the repository. Figure 9.1 shows both deployment views.'));
add(figure(`${DIAG}/deployment.png`, 'Deployment diagram', 6.0, 4.2));
add(h2('9.1', 'Local Deployment with Docker Compose'));
add(P('The docker-compose.yml file defines four services: mongo (MongoDB 7 with a persistent volume), server (the Express API on port 4000), nlp-service (the FastAPI skill service) and client (the Vite application on port 5173). Health checks start the client only after the API is healthy. Configuration, including the OpenRouter key and model and the database URI, is read from a .env file that is not committed to the repository. The whole system starts with a single command: docker compose up --build.'));
add(h2('9.2', 'Cloud Deployment'));
add(bullets([
  '**Client on Vercel**: vercel.json builds the client workspace and serves client/dist with a rewrite to index.html for client-side routing.',
  '**API and skill service on Render**: render.yaml defines two Docker web services with health checks; the API receives the skill service host automatically, generates its own JWT secret, and takes the OpenRouter key and MongoDB URI as secrets.',
  '**Database on MongoDB Atlas**: a managed cluster reached through the MONGODB_URI secret.',
]));
add(h2('9.3', 'Continuous Integration'));
add(P('A GitHub Actions workflow runs on every push and pull request. The Node job installs dependencies and runs the formatting check, linting, the 36 API tests and the client production build; the Python job installs the skill service requirements, compiles the code and runs its unit tests. A change is merged only when both jobs pass.'));
add(h2('9.4', 'Security Aspects'));
add(bullets([
  'Secrets (OpenRouter key, database URI, JWT secret) are provided as environment variables or platform secrets and never committed; a secret scan is run before committing.',
  'In production, the API refuses to start with the development JWT secret or a secret shorter than 32 characters.',
  'HTTPS is provided by the hosting platforms; CORS accepts only the configured client origin; Helmet sets security headers.',
  'Rate limits protect sign-in (10 attempts per 15 minutes), the API (200 requests per IP) and AI usage (40 requests per user).',
  'The health endpoint reports database availability without exposing internal details.',
]));

// ---------------- Chapter 10
add(chapterHeading(10, 'Result and Analysis'));
add(P('This chapter explains how the experiments were performed, presents their results and analyses them. All numbers are produced by scripts in server/experiments and stored in server/experiments/results.'));
add(h2('10.1', 'Experimental Set-up'));
add(P('Two groups of experiments were run on an Intel Core i7-1165G7 with 16 GB RAM running Ubuntu 24.04, Node.js 22.19, MongoDB 7.0 and Python 3.12. The offline experiments call the production functions directly with a fixed random seed and are reproduced exactly by node experiments/run.mjs. The model-based experiments run the production services against a real model through OpenRouter with node experiments/ai-eval.mjs, which records every request, response and check decision. The configured model alias ~deepseek/deepseek-flash-latest was resolved by the provider to deepseek/deepseek-v4.1-flash-1017 for every request; the reported run took place on 30 November 2026 against an empty database, so no response came from the cache.'));
add(table('Experiments',
  ['Id', 'Experiment', 'Inputs'],
  [
    ['E1', 'Rule-based interview grading', '40 questions x 6 constructed answers (non-answer, nonsense, off-topic, incorrect, partial, complete)'],
    ['E2', 'Roadmap scheduling', '1,000 random scenarios: 3-20 skills, 7-90 days, 1-8 hours per day'],
    ['E3', 'Adaptive quiz rule', '500 simulated learners per ability 0.3, 0.5, 0.7, 0.9; ten quizzes each; original and hysteresis rules on identical draws'],
    ['E4', 'Earlier role-fit design', 'Synthetic profiles matching 0-10 of a JD\'s ten skills'],
    ['E5', 'Latency without a model', 'Each API operation 30 times (Section 8.5)'],
    ['A1', 'JD analysis with the model', '20 job descriptions'],
    ['A2', 'Resume grounding', '30 resumes: 10 profiles x 3 job descriptions'],
    ['A3', 'Quiz generation and verification', 'One 10-question role quiz per job description (20 quizzes)'],
    ['A4', 'Model grading', 'The 240 answers of E1, graded by the model'],
  ],
  [700, 2800, 5100]));
add(h2('10.2', 'Interview Answer Grading (E1 and A4)'));
add(table('Mean (standard deviation) score out of 10 by answer category, n = 40 each',
  ['Answer category', 'Earlier rule-based', 'Proposed rule-based', 'Model (A4)'],
  ord.map((k, i) => [
    ordNames[i],
    `${f2(e1[k].legacyMean)} (${f2(e1[k].legacySd)})`,
    `${f2(e1[k].proposedMean)} (${f2(e1[k].proposedSd)})`,
    `${f2(a4[k].aiMean)} (${f2(a4[k].aiSd)})${k === 'non-answer' ? ' *' : ''}`,
  ]),
  [2600, 2000, 2000, 2000]));
add(P('* Non-answers are scored zero without a model request, as in the deployed system.', { noIndent: true }));
add(figure(`${CH}/chart-grading.png`, 'Mean score by answer category for the three graders', 6.0, 3.4));
add(P('The earlier rule-based grader gave every answer a base score of at least 4: a non-answer received 4.25 (68% of the score of a complete answer) and an off-topic answer 5.06, which reads as a pass; its standard deviation of at most 0.30 shows that its output hardly depended on the content of the answer. The proposed rule-based grader scores non-answers 0, nonsense 0.50 and off-topic answers 0.84. All graders rank the complete answer above the non-answer, nonsense and off-topic answers for the same question in all 120 comparisons. However, the rule-based grader scores an on-topic but wrong answer (6.39) above a correct partial answer (5.78), because word overlap cannot judge correctness; it ranks the partial answer higher in only 2 of 40 questions. Model grading removes this weakness: wrong answers scored 1.49 with a mean accuracy dimension of 0.25 (against 6.42 for the rule-based grader), and the correct partial answer ranked above the wrong one in 40 of 40 questions. Complete answers received similar scores (7.33 and 7.41). Because the categories are correct or incorrect by construction, these results show agreement with the construction, not with human interviewers.'));
add(h2('10.3', 'Resume Grounding (A2)'));
add(P(`All 30 resumes were tailored by the model. Of the ${ai.A2_resumeGrounding.linesGenerated} lines it wrote (summaries and bullets), the grounding check rejected ${ai.A2_resumeGrounding.rejected} (5.8%) in ${ai.A2_resumeGrounding.resumesWithAnyRejection} of the 30 resumes: 12 for a guarded term and one for a number. Re-checking every logged line gave the same counts as the system for all 30 resumes. Table 10.3 groups the rejected lines after inspection and Figure 10.2 shows the overall decisions.`));
add(table('Inspection of the 13 rejected resume lines',
  ['Group', 'Lines', 'Examples from the evaluation log'],
  [
    ['Unsupported for the item', '4', 'Git or XML layouts claimed for items that do not mention them; a 2024 competition placing attributed to an unrelated project'],
    ['Generalisation', '3', '"troubleshooting" for analysing network traffic to explain slow logins; "DNS" for configuring a custom domain'],
    ['Same fact, other words', '6', '"data visualization" for using Matplotlib; "pull request workflow" for reviewing pull requests; "serial communication" (UART) matched to the soft skill "Communication"'],
  ],
  [2400, 800, 5400]));
add(figure(`${CH}/chart-grounding.png`, 'Grounding check decisions on the tailored resume lines', 6.0, 3.0));
add(P('The check removed every logged line that attached a tool, a result or a date to the wrong item, but it also removed six accurate rewordings (2.7% of all lines), because exact phrase matching does not recognise inflections, synonyms or a different sense of the same word. A secondary check found 10 accepted lines that named a taxonomy skill absent from their source text; all were soft skills or broad area labels such as troubleshooting, documentation or DevOps, and none named a programming language, framework or tool missing from the profile. The mean keyword match score rose from 24.8% for the profile\'s skill list to 27.0% for the tailored resume. The check is therefore safe but over-strict.'));
add(h2('10.4', 'Quiz Generation, Verification and Adaptive Difficulty (A3, E3)'));
add(P('A first evaluation run, with the default output limit of 4,000 tokens, found that quiz generation was being cut off: 18 of 35 generation responses stopped at the limit before the JSON was complete (two with no content at all, because the model\'s reasoning used the whole budget), 14 quizzes needed a corrective request and 3 of 20 fell back to saved questions. After the limit was raised to 12,000 tokens, all 20 generation responses in the reported run were valid on the first request. The generator produced 252 candidate questions, none with duplicate options. The checker reproduced the generator\'s answer key for all 252 (and for all 221 in the first run), so verification rejected no question for this model; its benefit is therefore not shown by this evaluation. The generator placed the correct answer in the first, second, third and fourth position 101, 114, 31 and 6 times (85% in the first two), a cue that the option shuffle removes before questions are shown.'));
add(table('Final difficulty level after 10 quizzes (easy/medium/hard, %) and mean attempt at which the level settled',
  ['Ability', 'Original rule E/M/H', 'Settled', 'With hysteresis E/M/H', 'Settled'],
  ['0.3', '0.5', '0.7', '0.9'].map((a) => [a, lv(orig[a]), f2(orig[a].meanAttemptToSettle), lv(hyst[a]), f2(hyst[a].meanAttemptToSettle)]),
  [1200, 2200, 1300, 2600, 1300]));
add(figure(`${CH}/chart-quiz-hard.png`, 'Final difficulty level of strong learners (ability 0.9)', 5.6, 3.2));
add(figure(`${CH}/chart-quiz-settle.png`, 'Mean attempt at which the difficulty level settled', 5.6, 3.2));
add(P('Under the original stateless rule, only 39% of strong learners finished at the hard level: their expected accuracy on hard questions (75%) is below the 85% promotion threshold, so they were demoted and promoted again, and their level settled late (attempt 8.81). With hysteresis, 73% of strong learners finish at the hard level and settle earlier (6.11), and 97% of weak learners finish at the easy level after 2.72 attempts on average. The rule has a cost for learners whose accuracy lies exactly on a threshold: a learner with ability 0.5 scores 50% on medium and 65% on easy, the demotion and promotion boundaries, so these learners still change level late (7.29) and now finish at easy more often (41% against 23%).'));
add(h2('10.5', 'JD Analysis, Model Requests and Cost (A1)'));
add(P('All 20 job descriptions were parsed by the model on the first request, without a corrective request or fallback. The model returned 10.25 must-have and 5.1 nice-to-have skills per job description on average, returned nice-to-have skills for all 19 postings that list preferred skills and none for the one posting that does not, kept 87% of the skills found by the dictionary matcher and added 4.2 skills per posting that the dictionary did not find; 73% of the model\'s skill names mapped to the canonical taxonomy. Whether each extracted skill is correct was not judged, as that requires annotated postings.'));
add(table('Model requests in the reported run (time until the full response arrived)',
  ['Task', 'Requests', 'Median (s)', '95th pct. (s)', 'Tokens in / out'],
  [
    ['JD analysis', T.jd_parse],
    ['Resume tailoring', T.resume_tailor],
    ['Quiz generation (13 questions)', T.quiz_generate],
    ['Quiz verification', T.quiz_verify],
    ['Answer grading', T.interview_grade],
  ].map(([n, t]) => [n, String(t.requests), (t.medianMs / 1000).toFixed(1), (t.p95Ms / 1000).toFixed(1), `${(t.promptTokens / 1000).toFixed(1)}k / ${(t.completionTokens / 1000).toFixed(1)}k`]),
  [3000, 1200, 1300, 1400, 1700]));
add(figure(`${CH}/chart-latency.png`, 'Model request time by task', 6.0, 3.4));
add(P(`The ${ai.run.totalRequests} requests had no HTTP errors and no responses cut off at the output limit, and one needed a corrective request. At the prices OpenRouter listed for the model on the day of the run (US$0.036 per million input tokens and US$0.50 per million output tokens), the whole run cost about US$0.13, or 0.04 US cents per request. Model requests take seconds rather than the milliseconds of rule-based operations, and quiz generation is the slowest operation.`));
add(h2('10.6', 'Roadmap Scheduling and Role-Fit Design (E2, E4)'));
add(P(`Across the 1,000 roadmap scenarios, the minutes of each day's tasks equalled the student's daily budget on ${pct(offline.E2_roadmap.dailyBudgetRespected)}% of days. On average ${pct(offline.E2_roadmap.meanSkillCoverage)}% of the required skills were scheduled at least once, and all skills were scheduled in ${pct(offline.E2_roadmap.fullCoverageShare)}% of scenarios. This follows from the design: a plan of D > 2 days has D - 2 study days, each covering two consecutive skills of the sorted list, so it reaches min(|S|, D - 1) distinct skills, and a skill is missed only when the plan is too short for the number of skills. The Spearman rank correlation [21] between a skill's weakness rank and the day it is first scheduled was ${offline.E2_roadmap.spearmanWeaknessVsFirstDay.mean} +/- ${offline.E2_roadmap.spearmanWeaknessVsFirstDay.sd}, which confirms that weaker skills are studied first.`));
add(table('Earlier hashed-vector role-fit score, coverage and cosine similarity (x 100) versus matched skills',
  ['Matched skills (of 10)', ...offline.E4_roleFit.map((r) => String(r.matched))],
  [
    ['Earlier fit score', ...offline.E4_roleFit.map((r) => String(r.score))],
    ['Skill coverage', ...offline.E4_roleFit.map((r) => String(Math.round(r.coverage * 100)))],
    ['Cosine similarity', ...offline.E4_roleFit.map((r) => String(Math.round(r.similarity * 100)))],
  ],
  [2600, 1000, 1000, 1000, 1000, 1000, 1000]));
add(P('An earlier version computed role fit as round(100(0.6 rho + 0.4 kappa)), where rho is the cosine similarity [22] of 256-dimensional feature-hashed [23] word vectors and kappa the skill coverage. The cosine similarity closely tracked coverage (0.04 to 0.86 as coverage rose from 0 to 1), so the vector term added little beyond keyword overlap while making the score harder to explain. This finding motivated the current score, which splits coverage into must-have and nice-to-have skills and gives the remaining weight to the model\'s judgement of the depth of evidence.'));
add(h2('10.7', 'Analysis'));
add(bullets([
  'The redesigned rule-based grader removed the misleading scores of the earlier grader, and model grading separated wrong answers from correct ones where lexical grading could not.',
  'The grounding check removed every logged unsupported resume fact, at the cost of rejecting some accurate rewordings.',
  'Two-pass verification never disagreed with the generator for the evaluated model, while option shuffling is needed because the generator favours early positions.',
  'Evaluating the AI path, not only the features, exposed output truncation in quiz generation, which was fixed.',
  'Hysteresis raised the share of strong learners who finish at the hard level from 39% to 73%.',
  'The roadmap always respects the daily time budget and schedules weaker skills first.',
  'Rule-based operations take milliseconds and model requests seconds, at about 0.04 US cents per request for the evaluated model.',
  'Limitations: model outputs were judged against constructed categories and automatic checks rather than human ratings; the inputs were written for the project; and the results come from one model and one run.',
]));

// ---------------- Applications, Conclusion, Future prospects
add(topHeading('Applications', 'h1:apps', 'A'));
add(bullets([
  '**Students preparing for placements and internships**: role-specific preparation from one job description, from resume to interview, with an honest picture of weak areas.',
  '**Training and placement cells**: a self-service practice platform that gives every student role-specific mock interviews, quizzes and study plans without one-to-one coaching for each company.',
  '**Faculty and departments**: revision of OS, DBMS, OOPs and CN with explanations and topic-wise statistics, and interview practice for courses on employability.',
  '**Career switchers and early-career professionals**: comparison of their profile with a target role through role fit, gaps and project ideas.',
  '**Other LLM-based products**: the guarded gateway pattern (schema-validated output, labelled fallbacks, caching and task-specific checks) applies to any application that must use LLMs reliably on limited quotas.',
]));
add(topHeading('Conclusion', 'h1:concl', 'C'));
add(P('CareerForge AI met the objectives set in the synopsis. It connects the whole placement preparation journey to one job description: profile building, job-description analysis, a grounded ATS-friendly resume, a voice-enabled mock interview with rubric-based feedback, adaptive quizzes on core subjects and the target role, a day-wise roadmap that prioritises weak skills, role-fit analysis and project recommendations, all brought together on one dashboard. Every model request passes through a gateway that validates output and returns clearly labelled rule-based results when the model is unavailable, so the platform remains usable on free quotas. The evaluation showed that model grading identifies wrong answers that lexical grading cannot, that the grounding check removes unsupported resume facts, and that hysteresis keeps strong learners at the appropriate quiz level; it also found and led to the fix of output truncation in quiz generation. The project is fully tested, containerised and ready for cloud deployment, and its results have been written up as an IEEE-format research paper.'));
add(topHeading('Future Prospects of the Project', 'h1:future', 'F'));
add(bullets([
  'Collect human ratings of interview answers to measure agreement of model and rule-based grading with interviewers.',
  'Annotate real job postings to measure skill-extraction accuracy (precision, recall and F1).',
  'Have experts check AI-generated quiz answer keys and test verification with a different checker model.',
  'Make the resume grounding check recognise inflections and synonyms to reduce false rejections.',
  'Evaluate role-fit judgements, project recommendations, interview questions and roadmap plans.',
  'Run a usability study with students using the System Usability Scale [24].',
  'Add server-side speech recognition for browsers without the Web Speech API, optional webcam-based feedback on non-verbal cues, and Google sign-in.',
  'Deploy the platform for a placement season to measure its effect on preparation outcomes.',
]));

// ---------------- References
add(topHeading('References', 'h1:refs', 'R'));
const REFS = [
  'T. Brown et al., "Language models are few-shot learners," in Advances in Neural Information Processing Systems (NeurIPS), vol. 33, 2020, pp. 1877-1901.',
  'Z. Ji et al., "Survey of hallucination in natural language generation," ACM Computing Surveys, vol. 55, no. 12, 2023.',
  'K. Greshake, S. Abdelnabi, S. Mishra, C. Endres, T. Holz and M. Fritz, "Not what you\'ve signed up for: Compromising real-world LLM-integrated applications with indirect prompt injection," in Proc. ACM Workshop on Artificial Intelligence and Security (AISec), 2023.',
  'European Commission, "ESCO: European Skills, Competences, Qualifications and Occupations." [Online]. Available: https://esco.ec.europa.eu',
  'M. Honnibal and I. Montani, "spaCy 2: Natural language understanding with Bloom embeddings, convolutional neural networks and incremental parsing," 2017.',
  'M. Zhang, K. N. Jensen, S. D. Sonniks and B. Plank, "SkillSpan: Hard and soft skill extraction from English job postings," in Proc. Conf. North American Chapter of the Association for Computational Linguistics (NAACL), 2022.',
  'S. Burrows, I. Gurevych and B. Stein, "The eras and trends of automatic short answer grading," International Journal of Artificial Intelligence in Education, vol. 25, no. 1, pp. 60-117, 2015.',
  'L. Zheng et al., "Judging LLM-as-a-judge with MT-Bench and Chatbot Arena," in Advances in Neural Information Processing Systems (NeurIPS) Datasets and Benchmarks Track, 2023.',
  'Y. Liu, D. Iter, Y. Xu, S. Wang, R. Xu and C. Zhu, "G-Eval: NLG evaluation using GPT-4 with better human alignment," in Proc. Conf. Empirical Methods in Natural Language Processing (EMNLP), 2023.',
  'S. Kim et al., "Prometheus: Inducing fine-grained evaluation capability in language models," in Proc. International Conference on Learning Representations (ICLR), 2024.',
  'G. Kurdi, J. Leo, B. Parsia, U. Sattler and S. Al-Emari, "A systematic review of automatic question generation for educational purposes," International Journal of Artificial Intelligence in Education, vol. 30, pp. 121-204, 2020.',
  'X. Wang et al., "Self-consistency improves chain of thought reasoning in language models," in Proc. International Conference on Learning Representations (ICLR), 2023.',
  'Y. Weng et al., "Large language models are better reasoners with self-verification," in Findings of the Association for Computational Linguistics: EMNLP, 2023.',
  'P. Manakul, A. Liusie and M. J. F. Gales, "SelfCheckGPT: Zero-resource black-box hallucination detection for generative large language models," in Proc. Conf. Empirical Methods in Natural Language Processing (EMNLP), 2023.',
  'P. Lewis et al., "Retrieval-augmented generation for knowledge-intensive NLP tasks," in Advances in Neural Information Processing Systems (NeurIPS), vol. 33, 2020.',
  'H. Wainer et al., Computerized Adaptive Testing: A Primer, 2nd ed. Mahwah, NJ, USA: Lawrence Erlbaum Associates, 2000.',
  'N. J. Cepeda, H. Pashler, E. Vul, J. T. Wixted and D. Rohrer, "Distributed practice in verbal recall tasks: A review and quantitative synthesis," Psychological Bulletin, vol. 132, no. 3, pp. 354-380, 2006.',
  'OpenRouter, "OpenRouter API reference." [Online]. Available: https://openrouter.ai/docs',
  'W3C Audio Community Group, "Web Speech API," Draft Community Group Report. [Online]. Available: https://webaudio.github.io/web-speech-api/',
  'D. E. Knuth, The Art of Computer Programming, Vol. 2: Seminumerical Algorithms, 3rd ed. Reading, MA, USA: Addison-Wesley, 1997.',
  'C. Spearman, "The proof and measurement of association between two things," American Journal of Psychology, vol. 15, no. 1, pp. 72-101, 1904.',
  'G. Salton, A. Wong and C. S. Yang, "A vector space model for automatic indexing," Communications of the ACM, vol. 18, no. 11, pp. 613-620, 1975.',
  'K. Weinberger, A. Dasgupta, J. Langford, A. Smola and J. Attenberg, "Feature hashing for large scale multitask learning," in Proc. International Conference on Machine Learning (ICML), 2009, pp. 1113-1120.',
  'J. Brooke, "SUS: A \'quick and dirty\' usability scale," in Usability Evaluation in Industry, P. W. Jordan et al., Eds. London, U.K.: Taylor & Francis, 1996, pp. 189-194.',
];
REFS.forEach((r, i) =>
  add(new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: { line: LINE, before: 0, after: 0 },
    indent: { left: 567, hanging: 567 },
    children: [new TextRun({ text: `[${i + 1}]\t${r}`, font: FONT, size: BODY })],
  })),
);

// ---------------- Publication, Appendices
add(topHeading('Publication Details', 'h1:pub', 'P'));
add(P('A research paper based on this project has been prepared in IEEE conference format:'));
add(P('R. Kothari, A. Martand, K. Sharma and P. Lahane, "CareerForge AI: A Job-Description-Centred Placement Preparation Platform with Guarded Large Language Model Generation and Rule-Based Fallbacks."', { noIndent: true }));
add(new Paragraph({ spacing: { line: LINE }, children: [new TextRun({ text: '[Team to update: conference name, submission date and status (submitted / accepted / published), and paper ID once available.]', font: FONT, size: 22, italics: true, highlight: 'yellow' })] }));
add(topHeading('Appendices', 'h1:app', 'X'));
add(h2('A.', 'Base Paper(s)'));
add(new Paragraph({ spacing: { line: LINE }, children: [new TextRun({ text: '[Attach the base paper(s) recommended by the guide here.]', font: FONT, size: 22, italics: true, highlight: 'yellow' })] }));
add(h2('B.', 'Plagiarism Report from any Open Source'));
add(new Paragraph({ spacing: { line: LINE }, children: [new TextRun({ text: '[Attach the plagiarism report generated with the tool prescribed by the university here.]', font: FONT, size: 22, italics: true, highlight: 'yellow' })] }));

// ---------------- Part B
add(topHeading('Part B: Individual Contribution', 'h1:partb', 'B'));
const PS = 'CareerForge AI: An Intelligent End-to-End Recruitment Preparation Platform that uses one target job description to drive resume tailoring, mock interviews, adaptive quizzes, a study roadmap, role-fit analysis and project recommendations, with guarded use of large language models.';
const students = [
  {
    id: 'B.1', name: 'Kashish Sharma', prn: '1032232937',
    title: 'Profile Builder, JD Upload and Parsing Engine, and ATS Resume Generator',
    objectives: [
      'Design and implement user registration and the comprehensive profile builder covering education, skills, projects, achievements, experience, interests and hobbies.',
      'Develop the JD upload and parsing engine that extracts skills, keywords and responsibilities from uploaded job descriptions.',
      'Implement the JD-oriented, ATS-friendly resume generator using the profile and the parsed JD requirements.',
      'Develop and integrate the frontend workflows for the profile, JD upload and resume generation.',
    ],
    scope: 'The module covers everything from the moment a student creates an account to the moment a tailored resume is downloaded: account creation and sign-in, the four-step profile form, canonical skill names, job descriptions as text, PDF or DOCX, the skill service, AI and rule-based JD analysis, skill editing and re-analysis, grounded resume tailoring, match scores, PDF export and the review of an uploaded resume. It provides the parsed JD and profile that every other module uses.',
    hw: 'Same as Section 4.1.3; additionally pdf-parse and Mammoth for reading PDF and DOCX files, Multer for uploads (8 MB limit), PDFKit for the resume PDF, and the FastAPI skill service with spaCy.',
    interfaces: [
      'POST /api/auth/register and /api/auth/login; GET and PUT /api/profile.',
      'POST /api/jd (JSON or multipart file), GET /api/jd, GET/PATCH/DELETE /api/jd/:id, POST /api/jd/:id/reanalyze.',
      'POST /api/resume/generate, GET /api/resume/for-jd/:jdId, GET /api/resume/:id/pdf, POST /api/resume/evaluate-upload.',
      'Skill service: POST /extract-skills and POST /canonicalize.',
    ],
    deps: 'The LLM gateway (jd_parse, resume_tailor and resume_review tasks), the skill service, MongoDB (User, Profile, JobDescription and Resume collections) and the authentication middleware. The interview, quiz, roadmap, role-fit, project and dashboard modules depend on this module\'s parsed JD and profile.',
    design: 'Profile data is validated with Zod and skills are stored under canonical names. JD analysis first runs the dictionary matcher, then asks the model for a role summary, must-have and nice-to-have skills, responsibilities, keywords and seniority, and maps skills to canonical names; without a model, the dictionary matches become the must-have skills. The resume copies all facts from the profile; the model rewrites only the summary and bullets, and each line must pass the grounding check (Algorithm 7.2). Figure 5.6 shows the sequence.',
    impl: [
      'ProfileWizard (React): four steps (Basics, Education, Skills and work, Beyond work), unsaved-changes guard, field-level errors and tag inputs for skills.',
      'Job descriptions page: paste or upload, review and edit extracted skills, re-analyse or delete a JD with confirmation.',
      'jd module: analyzeText combines dictionary hints with the jd_parse AI task and canonicalisation; deleting a JD removes all related resumes, roadmaps, interviews, quizzes, role-fit analyses and project ideas.',
      'resume module: tailoring with grounding, accepted/rejected line counts, keyword match before and after, PDF rendering, and an uploaded-resume review that is neither stored nor cached.',
    ],
    testing: 'API tests for registration, sign-in, duplicate e-mail, wrong password and missing tokens; canonical profile skills and field errors; JD analysis with PDF export; grounding acceptance and rejection; reloading the latest resume per JD; and cascading deletion. The A1 and A2 experiments evaluated JD analysis on 20 job descriptions and grounding on 30 tailored resumes (Chapter 10).',
  },
  {
    id: 'B.2', name: 'Akhilesh Martand', prn: '1032233144',
    title: 'Voice-Based Mock Technical Interview and Core CS Quiz and Revision Engine',
    objectives: [
      'Develop the voice-based mock technical interview module, including role- and JD-relevant question delivery and interview session management.',
      'Integrate speech-to-text processing for spoken interview responses.',
      'Implement NLP/LLM-driven answer evaluation and structured feedback covering answer relevance and improvement areas.',
      'Develop the core CS concept quiz and revision engine for OS, DBMS, OOPs and Computer Networks, including JD-based customisation.',
    ],
    scope: 'The module covers interview sessions (start, next question, answer, report, history, resume and discard), speech input with a typed fallback, delivery metrics, model-based and rule-based grading, and the quiz engine with the seeded question bank, AI-written role-skill questions with verified answer keys, adaptive difficulty with hysteresis, explanations and statistics. Quiz and interview results feed the roadmap.',
    hw: 'Same as Section 4.1.3; additionally a microphone and a browser with the Web Speech API for spoken answers, and Recharts for quiz statistics.',
    interfaces: [
      'POST /api/interview/start, GET /api/interview/:id/next, POST /api/interview/:id/answer, GET /api/interview/:id/report, GET /api/interview/history, GET /api/interview/active/:jdId, DELETE /api/interview/:id.',
      'POST /api/quiz/generate, POST /api/quiz/:id/submit, GET /api/quiz/stats.',
      'Browser: the Web Speech API through the useSpeechRecognition hook.',
    ],
    deps: 'The parsed JD and profile (Part B.1), the LLM gateway (interview_questions, interview_grade, quiz_generate and quiz_verify tasks), the seeded question bank, MongoDB (InterviewSession, Question and QuizAttempt collections) and the roadmap module, which is recomputed after each quiz and completed interview.',
    design: 'Interview questions are generated from the role summary, responsibilities, skills and the student\'s projects, with key points for grading; skills missing from the profile are probed more and questions from the last 20 sessions are avoided. Answers are graded on relevance, accuracy, depth and clarity (Section 7.2.5). Quiz questions come from the bank or from the two-pass verified generator (Figure 5.7), and difficulty follows the hysteresis rule (Section 7.2.4). Figure 5.8 shows the interview flow.',
    impl: [
      'useSpeechRecognition hook: continuous recognition with interim results in the browser language, giving an editable live transcript; typed answers when the API is unavailable. The synopsis proposed the Whisper API; the Web Speech API with a typed fallback was chosen to avoid server-side transcription cost.',
      'Interview page: session resume or discard, live transcript, per-answer feedback with scores, strengths, improvements and an ideal-answer outline, a printable report and history.',
      'interview module: question generation with seeded and templated fallbacks, delivery metrics (words per minute, filler words), zero score for non-answers without a model request, AI rubric grading with the rule-based grader as fallback, and reports with per-topic breakdowns.',
      'quiz module: bank selection ranked by JD skills and recent use, verified AI generation with a 12,000-token output limit, Fisher-Yates option shuffling, per-user storage of AI questions, scoring with explanations and the hysteresis rule.',
    ],
    testing: 'Unit tests for delivery metrics, quiz scoring, the hysteresis rule and the grader (zero for non-answers, near zero for nonsense and off-topic answers, credit for on-topic answers with examples); API tests for interview resume, discard, history and reports; and the AI journey test in which a disputed quiz key is dropped. Experiments E1, E3, A3 and A4 evaluated the grader, the adaptive rule and quiz verification (Chapter 10).',
  },
  {
    id: 'B.3', name: 'Rishabh Kothari', prn: '1032233243',
    title: 'Roadmap Planner, Role-Fit Analyser, Project Recommendation Engine and Backend Integration',
    objectives: [
      'Develop the dynamic preparation roadmap and timeline planner using the recruitment deadline, JD requirements and weaker areas.',
      'Implement the JD-role fit and career scope analyser using JD requirements, student interests and skill alignment.',
      'Develop the personalised project recommendation engine that identifies portfolio gaps and suggests relevant projects.',
      'Handle backend and API integration, database connectivity, the AI gateway, authentication and deployment, and coordinate the modules.',
    ],
    scope: 'The module covers the roadmap (weakness scores, scheduling, AI topic plans, task tracking and recomputation), the role-fit analysis and dashboard, project recommendations, and the shared infrastructure: the Express application and middleware, MongoDB connectivity, the OpenRouter gateway, authentication, configuration, Docker, CI and the cloud deployment templates. The synopsis proposed a vector store for JD-skill embeddings; it was replaced by canonical skill matching after the E4 analysis (Section 10.6).',
    hw: 'Same as Section 4.1.3; additionally Docker and Docker Compose, a GitHub Actions runner, and Render, Vercel and MongoDB Atlas accounts for deployment.',
    interfaces: [
      'POST /api/roadmap/generate, GET /api/roadmap/for-jd/:jdId, PATCH /api/roadmap/:id/task/:taskId, POST /api/roadmap/:id/recompute.',
      'POST /api/rolefit/analyze, GET /api/rolefit/for-jd/:jdId; POST /api/projects/recommend, GET /api/projects/for-jd/:jdId; GET /api/dashboard/:jdId.',
      'Gateway: generateWithFallback and generateJSON for all modules; GET /api/ai/status and GET /health.',
    ],
    deps: 'The parsed JD and profile (Part B.1), quiz and interview results (Part B.2) for weakness scores, the OpenRouter API, MongoDB (Roadmap, RoleFit, ProjectRec and LlmCache collections) and the environment configuration.',
    design: 'The roadmap scheduler and weakness score are described in Section 7.2.6 and Figure 5.9, the role-fit score in Section 7.2.7 and the gateway in Section 5.7.1 and Algorithm 7.1. Dates follow the student\'s own calendar through the browser time-zone offset, plans are limited to 180 days, and recomputation reuses stored topic plans without a model call. The dashboard shows the saved role-fit analysis or a coverage-only score without calling the model.',
    impl: [
      'roadmap module: weakness scores from quiz items, interview topics, JD order and profile gaps; day-wise tasks with weakness-proportional minutes; one AI call for subtopics, exercises and resources (12,000-token limit); recomputation that keeps past days and completed tasks.',
      'rolefit and projects modules: coverage of must-have and nice-to-have skills blended with the model\'s judgement; three projects at increasing difficulty that avoid earlier suggestions, with resume bullets marked as planned.',
      'LLM gateway: JSON-schema output, Zod-to-JSON-Schema conversion, corrective retry, transient retry, seven error codes, caching with a 30-day expiry, untrusted-text fencing and provenance labels.',
      'Infrastructure: Express app with Helmet, CORS and rate limits; JWT authentication; validated environment configuration; Docker Compose, GitHub Actions, render.yaml and vercel.json; the evaluation scripts in server/experiments.',
    ],
    testing: 'Unit tests for the weakness formula, roadmap time budget, gap priority, final review days and local calendar days; API tests for the complete target-role journey and dashboard, the 180-day limit, saved role fit and project ideas, and validation errors; gateway tests for configuration, schema settings, corrective and transient retries and provider errors. Experiments E2, E4, E5 and the A1-A4 evaluation harness (Chapter 10).',
  },
];
for (const s of students) {
  add(h2(s.id, `${s.name}: ${s.title}`));
  add(P(`**Problem Statement:** ${PS}`, { noIndent: true }));
  add(P(`**Name of the Student:** ${s.name} (PRN ${s.prn})`, { noIndent: true }));
  add(P(`**Module Title:** ${s.title}`, { noIndent: true }));
  add(h3(`${s.id}.1`, 'Project\'s Module Objectives (Individual Perspective)'));
  add(bullets(s.objectives, true));
  add(h3(`${s.id}.2`, 'Project\'s Module Scope (Individual Perspective)'));
  add(P(s.scope));
  add(h3(`${s.id}.3`, 'Hardware and Software Requirements'));
  add(P(s.hw));
  add(h3(`${s.id}.4`, 'Module Interfaces'));
  add(bullets(s.interfaces));
  add(h3(`${s.id}.5`, 'Module Dependencies'));
  add(P(s.deps));
  add(h3(`${s.id}.6`, 'Module Design'));
  add(P(s.design));
  add(h3(`${s.id}.7`, 'Module Implementation'));
  add(bullets(s.impl));
  add(h3(`${s.id}.8`, 'Module Testing Strategies'));
  add(P(s.testing));
  add(h3(`${s.id}.9`, 'Module Deployment'));
  add(P('The module is part of the server and client containers and is deployed with the rest of the system using Docker Compose locally, or Render (API and skill service), Vercel (client) and MongoDB Atlas in the cloud, as described in Chapter 9. Every change is checked by the GitHub Actions pipeline before it is merged.'));
}
add(h2('B.4', 'Project to Outcome Mapping'));
add(P('Objectives:', { noIndent: true }));
add(bullets([
  'Develop a unified AI-powered platform that manages the student\'s recruitment preparation journey from profile creation to interview and revision.',
  'Build a JD parsing engine and generate a JD-oriented, ATS-friendly resume from the student\'s profile.',
  'Implement a voice-based mock interview and adaptive core-subject quizzes with AI-based evaluation and feedback.',
  'Provide a day-wise roadmap, role-fit analysis and project recommendations through a secure, integrated full-stack architecture.',
], true));
add(table('Project to outcome mapping',
  ['Sr. No.', 'PRN No.', 'Student Name', 'Individual Project Student Specific Objective', 'Learning Outcomes mapped (to be filled by Guide)'],
  [
    ['1', '1032232937', 'Kashish Sharma', 'Profile builder, JD parsing engine and ATS-friendly resume generator', ''],
    ['2', '1032233144', 'Akhilesh Martand', 'Voice-based mock interview with answer evaluation, and core CS quiz and revision engine', ''],
    ['3', '1032233243', 'Rishabh Kothari', 'Roadmap planner, role-fit analyser, project recommendations, backend integration and deployment', ''],
  ],
  [800, 1400, 1700, 2700, 2000]));

// ================================================================== FRONT MATTER
const centre = (text, size, bold = false, after = 0, color) =>
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after }, children: [new TextRun({ text, font: FONT, size, bold, color })] });
const logoSz = imageSize(IMG.logo);
const hdrSz = imageSize(IMG.header);
const titlePage = [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 }, children: [new ImageRun({ type: 'png', data: fs.readFileSync(IMG.logo), transformation: { width: 150, height: 150 } })] }),
  centre('Project Report', 28, true, 60),
  centre('on', 24, false, 60),
  centre('CareerForge AI: An Intelligent End-to-End Recruitment Preparation Platform', 32, true, 360),
  centre('Submitted by', 24, false, 240),
  centre('Project Members', 26, true, 120),
  centre('Kashish Sharma (PRN 1032232937)', 24, false, 40),
  centre('Akhilesh Martand (PRN 1032233144)', 24, false, 40),
  centre('Rishabh Kothari (PRN 1032233243)', 24, false, 360),
  centre('Under the Internal Guidance of', 24, true, 80),
  centre('Dr. Prashant Lahane', 26, true, 600),
  centre('Department of Computer Engineering and Technology', 24, true, 40),
  centre('MIT World Peace University, Kothrud,', 24, true, 40),
  centre('Pune 411 038, Maharashtra - India', 24, true, 240),
  centre('2026-2027', 24, true, 0),
];
const sigCell = (lines) =>
  new TableCell({
    borders: { top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } },
    width: { size: 4300, type: WidthType.DXA },
    children: lines.map((l, i) => new Paragraph({ children: [new TextRun({ text: l, font: FONT, size: 22, bold: i === 0 })] })),
  });
const certificate = [
  new Paragraph({ children: [new PageBreak()] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 }, children: [new ImageRun({ type: 'png', data: fs.readFileSync(IMG.header), transformation: { width: 420, height: Math.round((420 * hdrSz.h) / hdrSz.w) } })] }),
  centre('DEPARTMENT OF COMPUTER ENGINEERING AND TECHNOLOGY', 24, true, 480),
  centre('C E R T I F I C A T E', 28, true, 480),
  centre('This is to certify that,', 24, false, 120),
  centre('Kashish Sharma, Akhilesh Martand and Rishabh Kothari', 24, true, 240),
  new Paragraph({
    alignment: AlignmentType.JUSTIFIED, spacing: { line: LINE, after: 1200 },
    children: [
      new TextRun({ text: 'of BTech. (Computer Science & Engineering) have completed their project titled "', font: FONT, size: 24 }),
      new TextRun({ text: 'CareerForge AI: An Intelligent End-to-End Recruitment Preparation Platform', font: FONT, size: 24, italics: true, bold: true }),
      new TextRun({ text: '" and have submitted this Capstone Project Report towards fulfillment of the requirement for the Degree-Bachelor of Computer Science & Engineering (BTech-CSE) for the academic year 2026-2027.', font: FONT, size: 24 }),
    ],
  }),
  new Table({ layout: TableLayoutType.FIXED,
    width: { size: 8600, type: WidthType.DXA }, columnWidths: [4300, 4300],
    borders: { top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }, insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' } },
    rows: [new TableRow({ children: [
      sigCell(['[Dr. Prashant Lahane]', 'Project Guide', 'DCET', 'MIT World Peace University, Pune']),
      sigCell(['[Dr. Balaji M Patil]', 'Program Director', 'DCET', 'MIT World Peace University, Pune']),
    ] })],
  }),
  new Paragraph({ spacing: { before: 600 }, children: [new TextRun({ text: 'Date:', font: FONT, size: 22, bold: true })] }),
];

const frontHeading = (title) =>
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 360 }, children: [new TextRun({ text: title, font: FONT, size: 32, bold: true })] });
const front = [
  frontHeading('Acknowledgement'),
  P('We express our sincere gratitude to our project guide, Dr. Prashant Lahane, for his constant guidance, encouragement and valuable feedback throughout this capstone project. His suggestions shaped both the design of CareerForge AI and the way we evaluated it.'),
  P('We are thankful to Dr. Balaji M Patil, Program Director, and to the Department of Computer Engineering and Technology, MIT World Peace University, Pune, for providing the facilities, resources and academic environment that made this project possible. We also thank the faculty members of the department for their support during the reviews of this project.'),
  P('Finally, we thank our families and friends for their encouragement and patience throughout the project.'),
  blank(), blank(),
  new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: 'Kashish Sharma', font: FONT, size: 24 })] }),
  new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: 'Akhilesh Martand', font: FONT, size: 24 })] }),
  new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: 'Rishabh Kothari', font: FONT, size: 24 })] }),
  new Paragraph({ children: [new PageBreak()] }),
  frontHeading('Abstract'),
  P('In the competitive campus placement and internship ecosystem, students must tailor resumes, practise technical interviews, build a project portfolio, revise core computer-science subjects and judge whether a role suits them, usually within a short time. Existing tools address these activities separately, are rarely connected to the job being targeted, and AI-based tools often depend on paid models that can fail when quotas run out. This project presents CareerForge AI, a full-stack platform in which a single job description (JD) drives every preparation activity. After the student builds a profile, the JD is analysed by a skill service with a 475-skill taxonomy and a large language model (LLM) to extract required and preferred skills. These drive a resume generator that copies facts only from the profile and accepts AI-written bullets only if they pass a grounding check; a mock technical interview with AI-generated questions, voice or typed answers and rubric-based grading; quizzes on OS, DBMS, OOPs and Computer Networks and on the role\'s skills, with AI answer keys verified by a second model pass and difficulty adapted with hysteresis; a day-wise roadmap that prioritises weak skills; a role-fit analysis; and project recommendations. All model requests pass through one gateway that requests schema-validated JSON from a configurable OpenRouter model and returns clearly labelled rule-based results when the model is unavailable. The system was evaluated offline and with 291 requests to a real model. Model grading scored wrong answers 1.49/10 against 6.39 for the rule-based grader, the grounding check rejected 13 of 226 tailored resume lines, four of which added unsupported facts, hysteresis raised the share of strong learners kept at the hard quiz level from 39% to 73%, and the evaluation exposed and led to the fix of output truncation in quiz generation. Every rule-based operation responds in a median below 20 ms, and the whole AI evaluation cost about US$0.13.'),
  new Paragraph({ spacing: { before: 240 }, children: [new TextRun({ text: 'Keywords: ', font: FONT, size: BODY, bold: true }), new TextRun({ text: 'placement preparation, job description analysis, large language models, resume generation, mock interview, adaptive quiz, study roadmap', font: FONT, size: BODY })] }),
  new Paragraph({ children: [new PageBreak()] }),
  frontHeading('List of Figures'),
  ...registry.filter((r) => r.kind === 'fig').map((r) => tabLine(`${r.label}   ${r.text}`, pageOf(r.key))),
  new Paragraph({ children: [new PageBreak()] }),
  frontHeading('List of Tables'),
  ...registry.filter((r) => r.kind === 'tab').map((r) => tabLine(`${r.label}   ${r.text}`, pageOf(r.key))),
  new Paragraph({ children: [new PageBreak()] }),
  frontHeading('Contents'),
  tabLine('Abstract', pageOf('fm:abstract')),
  tabLine('List of Figures', pageOf('fm:lof')),
  tabLine('List of Tables', pageOf('fm:lot')),
  ...registry
    .filter((r) => r.kind === 'h1' || r.kind === 'h2')
    .map((r) =>
      r.kind === 'h1'
        ? tabLine(`${r.label ? `${r.label}   ` : ''}${r.text}`, pageOf(r.key), 0, true)
        : tabLine(`${r.label}   ${r.text}`, pageOf(r.key), 400),
    ),
];

// ================================================================== DOCUMENT
const footer = new Footer({
  children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 22 })] })],
});
const pageProps = { size: { width: 11906, height: 16838 }, margin: { top: 1440, bottom: 1440, left: 1800, right: 1440 } };
// Chapter 1 starts the arabic section; drop the page break of its heading (the section break does it).
const firstBreak = body.findIndex((x) => x instanceof Paragraph);
body.splice(firstBreak, 1);

const doc = new Document({
  creator: 'CareerForge AI team',
  title: 'CareerForge AI Capstone Project Report',
  styles: {
    default: { document: { run: { font: FONT, size: BODY } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 36, bold: true }, paragraph: { spacing: { before: 0, after: 360 }, keepNext: true, outlineLevel: 0 } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 28, bold: true }, paragraph: { spacing: { before: 240, after: 0 }, keepNext: true, outlineLevel: 1 } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 24, bold: true }, paragraph: { spacing: { before: 120, after: 0 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering: {
    config: [
      { reference: 'bul', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 283 } } } }] },
      { reference: 'num', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 567, hanging: 340 } } } }] },
    ],
  },
  sections: [
    { properties: { page: pageProps }, children: [...titlePage, ...certificate] },
    { properties: { page: { ...pageProps, pageNumbers: { start: 1, formatType: NumberFormat.UPPER_ROMAN } } }, footers: { default: footer }, children: front },
    { properties: { page: { ...pageProps, pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } } }, footers: { default: footer }, children: body },
  ],
});
Packer.toBuffer(doc).then((buf) => {
  fs.writeFileSync(OUT, buf);
  fs.writeFileSync(path.join(HERE, 'registry.json'), JSON.stringify(registry, null, 1));
  console.log(`wrote ${OUT}: ${registry.filter((r) => r.kind === 'fig').length} figures, ${registry.filter((r) => r.kind === 'tab').length} tables`);
});
