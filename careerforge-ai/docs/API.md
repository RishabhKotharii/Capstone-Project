# CareerForge AI API

Base URL: `http://localhost:4000`. Protected routes require `Authorization: Bearer <JWT>`. JSON errors use `{ "error": { "code": "...", "message": "...", "details"? } }`. All state is scoped to the authenticated user and selected job description.

AI-backed responses carry a provenance object (`ai`, or `analysis` on a JD, `tailoring` on a resume, `planSource` on a roadmap): `{source: 'ai'|'fallback', code?, message?, model?}`. `fallback` means a rule-based result was returned; `message` explains why (AI not configured, rate limited, timed out, invalid output). Routes marked _AI_ count toward the limit of 40 AI requests per user per 15 minutes.

## Health and authentication

- `GET /health` — `200 {status:'ok', database:'ok'}`, or `503` when MongoDB is unreachable.
- `GET /api/ai/status` — `{configured, model, provider}`; `model` is the `OPENROUTER_MODEL` in use, or `null` when AI is not configured.
- `POST /api/auth/register` — `{name,email,password}`; `409 EMAIL_TAKEN` for an existing email.
- `POST /api/auth/login` — `{email,password}`; `401 INVALID_CREDENTIALS` on failure.

## Profile and job descriptions

- `GET /api/profile` — current saved profile or an empty profile.
- `PUT /api/profile` — replaces personal, education, skills, projects, achievements, experience, interests, hobbies. Skills and project tech stacks are stored under canonical taxonomy names. Validation errors list `details.fields: [{path, message}]`.
- `POST /api/jd` — _AI_ — JSON `{company?,roleTitle?,text}` or multipart `file` (PDF/DOCX, max 8 MB; a file takes precedence over `text`). Extracts required and nice-to-have skills, responsibilities, keywords, seniority, and a role summary. A blank `roleTitle` or `company` is read from the posting (by the model, or from lines such as `Role:` / `Company:`); a title that cannot be found becomes `Untitled role`, and a company is never guessed.
- `GET /api/jd`, `GET /api/jd/:id`.
- `PATCH /api/jd/:id` — `{company?,roleTitle?,mustHaveSkills?,niceToHaveSkills?}`; skills are mapped to canonical names.
- `POST /api/jd/:id/reanalyze` — _AI_ — re-runs extraction, e.g. after AI was unavailable at upload.
- `DELETE /api/jd/:id` — also deletes the role's resumes, roadmap, interviews, quizzes, role-fit analysis, and project ideas.

## Resume

- `POST /api/resume/generate` — `{jdId}`; profile-grounded resume. The AI rewrites the summary and bullets; lines adding numbers, job skills, or the employer name absent from the profile are discarded (`tailoring.rejectedLines`).
- `GET /api/resume/for-jd/:jdId` — latest generated resume for the role, or `{resume:null}`.
- `GET /api/resume/:id/pdf` — ATS-friendly PDF download.
- `POST /api/resume/evaluate-upload` — multipart `jdId` and `file` (PDF, max 8 MB). Matches each required JD skill at three levels in `skillMatches` (`how`: `exact` words; `alias`, the same skill under another taxonomy name such as "postgres" for PostgreSQL; `meaning`, reported by the AI with a quote that must appear in the resume, otherwise discarded). `matchScore` is the exact keyword match an ATS would see; `coverageScore` counts all three levels. Also returns detected sections, suggestions and an AI `review` (assessment, strengths, improvements, bullet rewrites). The upload and its text are never stored; the text is sent to OpenRouter for the review.

## Interview practice

- `POST /api/interview/start` — _AI_ — `{jdId,count?,difficulty?}`; questions with key points, based on the JD, profile gaps, and earlier questions.
- `GET /api/interview/active/:jdId` — unfinished session for the role, or `{session:null}`.
- `DELETE /api/interview/:id` — discard an unfinished session.
- `GET /api/interview/:id/next`
- `POST /api/interview/:id/answer` — _AI_ — `{questionId,transcript,durationSec}`; rubric grading (relevance, accuracy, depth, clarity) with summary, strengths, improvements, and an answer outline.
- `GET /api/interview/:id/report` — report plus every question, answer, and evaluation.
- `GET /api/interview/history?jdId=<id>` — completed sessions for the role.

## Quizzes

- `POST /api/quiz/generate` — _AI_ — `{jdId,subject,n}`. `subject` is `ROLE` (AI-written questions on the JD's skills; a second blind AI pass must agree with each answer key, and questions are stored only for that user) or `OS`, `DBMS`, `OOPs`, `CN` (curated bank).
- `POST /api/quiz/:id/submit` — `{answers:[{questionId,chosen}]}`; zero-based option index. Results include explanations.
- `GET /api/quiz/stats?jdId=<id>` — per-topic accuracy and recent scores.

## Preparation roadmap

- `POST /api/roadmap/generate` — `{jdId,recruitmentDate:'YYYY-MM-DD',hoursPerDay,timezoneOffset}`; `timezoneOffset` is `Date.prototype.getTimezoneOffset()` so days follow the student's calendar. The date must be in the future and within 180 days. One AI call plans subtopics, exercises, and resources per skill. Regenerating replaces the plan.
- `GET /api/roadmap/for-jd/:jdId` — saved plan for the role, or `{roadmap:null}`.
- `PATCH /api/roadmap/:id/task/:taskId` — `{done:boolean}`.
- `POST /api/roadmap/:id/recompute` — reprioritizes from recent quiz/interview results, reusing the saved topic plan (no AI call) and keeping completed tasks.

## Role fit and projects

- `POST /api/rolefit/analyze` — _AI_ — `{jdId}`; 0–100 score blending required-skill coverage (45%), nice-to-have coverage (10%), and the AI's fit judgement (45%); without AI, coverage only. The result is saved.
- `GET /api/rolefit/for-jd/:jdId` — last saved analysis, or `{analysis:null}`.
- `POST /api/projects/recommend` — _AI_ — `{jdId}`; three project proposals with stack, features, skills covered, estimated weeks, and a clearly marked future resume bullet. Refreshing avoids repeating earlier ideas.
- `GET /api/projects/for-jd/:jdId` — last saved recommendations, or `{recommendation:null}`.

## Dashboard

- `GET /api/dashboard/:jdId` — target role, profile skill match, role fit (last saved analysis, or coverage-only without an AI call), latest resume score, roadmap progress and next tasks, quiz history, and interview history.
