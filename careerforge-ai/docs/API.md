# CareerForge AI API

Base URL: `http://localhost:4000`. Protected routes require `Authorization: Bearer <JWT>`. JSON errors use `{ "error": { "code": "...", "message": "..." } }`. All state is scoped to the authenticated user and selected job description.

## Health and authentication

- `GET /health`
- `POST /api/auth/register` — `{name,email,password}`
- `POST /api/auth/login` — `{email,password}`
- `GET /api/auth/me` — JWT required
- `POST /api/auth/google` — reserved; returns `501 NOT_CONFIGURED` until an OAuth client is configured.

## Profile and job descriptions

- `GET /api/profile` — current saved profile or empty profile.
- `PUT /api/profile` — replaces the profile sections: personal, education, skills, projects, achievements, experience, interests, hobbies.
- `POST /api/jd` — JSON `{company,roleTitle,text}` or multipart `file` (PDF/DOCX, max 8 MB); parses skills and stores the job description.
- `GET /api/jd`, `GET /api/jd/:id`, `DELETE /api/jd/:id`.

## Resume

- `POST /api/resume/generate` — `{jdId}`; builds a profile-grounded resume.
- `POST /api/resume/evaluate-upload` — multipart form fields `jdId` and `file` (PDF, max 8 MB); extracts text in memory and returns JD required-skill matches, missing skills, common sections, and suggestions. Uploads and extracted text are not stored; scanned PDFs without extractable text are unsupported.
- `GET /api/resume/:id`
- `GET /api/resume/:id/pdf` — ATS-friendly PDF download.

## Interview practice

- `POST /api/interview/start` — `{jdId,count?,difficulty?}`.
- `GET /api/interview/:id/next`
- `POST /api/interview/:id/answer` — `{questionId,transcript,durationSec}`.
- `POST /api/interview/transcribe` — multipart `audio`; optional Groq transcription. Typed answers work without a key.
- `GET /api/interview/:id/report`, `GET /api/interview/history`.

## Quizzes

- `POST /api/quiz/generate` — `{jdId,subject,n}`, subject is `OS`, `DBMS`, `OOPs`, or `CN`.
- `POST /api/quiz/:id/submit` — `{answers:[{questionId,chosen}]}`; chosen is a zero-based option index.
- `GET /api/quiz/stats?jdId=<id>` — per-topic accuracy and recent scores.

## Preparation roadmap

- `POST /api/roadmap/generate` — `{jdId,recruitmentDate,hoursPerDay}`; date must be in the future and daily hours between 1 and 12. Regenerating replaces the target role's plan.
- `GET /api/roadmap/:id`
- `PATCH /api/roadmap/:id/task/:taskId` — `{done:boolean}`.
- `POST /api/roadmap/:id/recompute` — refreshes the schedule from recent quiz/interview results and carries matching completion marks forward.
- `GET /api/roadmap/for-jd/:jdId` — fetch the saved plan for the selected target role, if one exists.

## Role fit and projects

- `POST /api/rolefit/analyze` — `{jdId}`; returns a 0–100 indicative score from profile-to-role text similarity (60%) and required skill coverage (40%), with matched/missing skills and career context.
- `POST /api/projects/recommend` — `{jdId}`; returns 3–5 project proposals, gap skills, suggested stack, features, difficulty and clearly marked future resume-bullet templates.

## Dashboard

- `GET /api/dashboard/:jdId` — combines target role, profile/skill coverage, role-fit analysis, latest resume score, roadmap progress and next tasks, quiz history, and interview history.
