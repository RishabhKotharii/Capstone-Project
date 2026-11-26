# CareerForge AI diagrams

## Architecture

```mermaid
flowchart LR
  Browser[React PWA] -->|JWT REST requests| API[Express API]
  API --> Mongo[(MongoDB)]
  API --> NLP[FastAPI spaCy taxonomy service]
  API --> Gateway[Validated LLM gateway]
  Gateway --> Cache[(Mongo LLM response cache)]
  Gateway --> Mock[Key-free mock mode]
  Gateway -. Optional free quota .-> Providers[Gemini / Groq / local Ollama]
  API --> Vector[VectorStore interface]
  Vector --> Atlas[Atlas Vector Search adapter]
  Vector --> Cosine[Local hashed-vector cosine fallback]
  API --> PDF[PDFKit resume export]
  Browser --> Speech[Web Speech / MediaRecorder / typing]
```

## Use case

```mermaid
flowchart LR
  Student((Student)) --> Auth[Create account / sign in]
  Student --> Profile[Build profile]
  Student --> Target[Add and select target JD]
  Target --> Resume[Tailor ATS resume]
  Target --> Interview[Practice interview]
  Target --> Quiz[Take adaptive CS quizzes]
  Target --> Roadmap[Plan preparation days]
  Target --> Fit[Review role fit]
  Target --> Projects[Explore portfolio projects]
  Target --> Dashboard[Review preparation dashboard]
  Profile --> Resume
  Profile --> Fit
  Profile --> Projects
  Quiz --> Roadmap
  Interview --> Roadmap
```

## Activity: prepare for a target role

```mermaid
sequenceDiagram
  actor Student
  participant UI as React client
  participant API as Express API
  participant NLP as FastAPI NLP
  participant DB as MongoDB
  Student->>UI: Select target job description
  UI->>API: Load consolidated dashboard with JWT
  API->>DB: Load JD, profile, practice and roadmap data
  API->>API: Calculate deterministic skill fit and progress
  API-->>UI: Target-specific summary
  Student->>UI: Complete quiz or interview
  UI->>API: Submit answers
  API->>DB: Store deterministic score / rubric report
  API->>API: Recompute existing roadmap
  API-->>UI: Feedback and updated plan
```

## Core classes

```mermaid
classDiagram
  class User {+ObjectId id +String email +String name}
  class Profile {+ObjectId userId +Personal personal +SkillSet skills +Project[] projects}
  class JobDescription {+ObjectId userId +String roleTitle +ParsedJD parsed +Number[] embedding}
  class Resume {+ObjectId userId +ObjectId jdId +Object content +Number matchScoreBefore +Number matchScoreAfter}
  class Question {+String subject +String topic +String difficulty +String type +String[] tags}
  class QuizAttempt {+ObjectId userId +ObjectId jdId +Number score +QuizItem[] items}
  class InterviewSession {+ObjectId userId +ObjectId jdId +QuestionAnswer[] questions +Object report}
  class Roadmap {+ObjectId userId +ObjectId jdId +Date recruitmentDate +Day[] days +Object weaknessScores}
  class ProjectRec {+ObjectId userId +ObjectId jdId +String[] missingSkills +SuggestedProject[] projects}
  class LlmCache {+String key +Object response +Date createdAt}
  User "1" --> "1" Profile
  User "1" --> "many" JobDescription
  JobDescription "1" --> "many" Resume
  JobDescription "1" --> "many" QuizAttempt
  JobDescription "1" --> "many" InterviewSession
  JobDescription "1" --> "1" Roadmap
  JobDescription "1" --> "1" ProjectRec
  Question "1" --> "many" QuizAttempt
```
