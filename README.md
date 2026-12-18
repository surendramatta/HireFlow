# HireFlow
### Prepare better applications. Keep submission status honest.

[![CI](https://github.com/surendramatta/HireFlow/actions/workflows/ci.yml/badge.svg)](https://github.com/surendramatta/HireFlow/actions/workflows/ci.yml)

A React and Firebase job-search workspace for matching roles, preparing resumes and cover letters, organizing applications, and practicing interviews.

## Explore the workspace

| Screen | Purpose |
| --- | --- |
| Job search | Discover and import roles, inspect requirements and match signals |
| Resume builder | Organize candidate experience and prepare tailored material |
| Application preparation | Generate batches of drafts for human review |
| Tracker | Move applications through a visible pipeline |
| Outreach and interviews | Draft messages and practice questions |
| Analytics | Review application activity and outcomes |

**Preparation does not equal submission.** Batch-generated materials are saved as `ready_to_submit`; they do not increase the submitted counter. Employer submission still requires a person or an independently verified external workflow.

## Stack

React 19 · TypeScript 7 · Vite 8 · Express 4 · Firebase Auth/Firestore · Tailwind CSS · optional Gemini

Major screens load on demand. Authentication and persistent data require your own Firebase project; the repository does not ship another developer's Firebase connection.

## Run locally

Node.js 22.12+ and npm are required.

```bash
git clone https://github.com/surendramatta/HireFlow.git
cd HireFlow
npm ci
cp .env.example .env.local
npm run dev
```

1. Create a Firebase web app and copy its public web configuration into the `VITE_FIREBASE_*` variables.
2. Enable the Firebase sign-in methods you intend to use and configure authorized domains.
3. Create Firestore and review/deploy [firestore.rules](firestore.rules) to your project. Rules in this repository are not automatically deployed.
4. Optionally set server-only `GEMINI_API_KEY` for AI generation. Restart after changing configuration.

Without Firebase configuration, the app displays setup instructions instead of initializing an invalid connection. Vite variables are public in the browser bundle; **never put private AI keys or service-account credentials in a VITE_ variable**.

## Build and verify

```bash
npm run check
python .github/scripts/check-secrets.py
# After a successful build:
NODE_ENV=production npm start
```

The server binds to localhost by default. `HOST` and `PORT` are configurable.

CI runs submission-policy tests, type checking, a production build, dependency auditing and common-credential-pattern scanning. Dependencies are pinned in `package-lock.json`; install with `npm ci`.

## API

All endpoints are served by the Express server. Every endpoint except `/api/health` requires a signed-in Firebase user (`Authorization: Bearer <Firebase ID token>`) and is rate limited per user. Requests without a valid token receive `401`; excess requests receive `429`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Liveness check (public) |
| POST | `/api/jobs/search` | Search public Greenhouse, Lever and Ashby job boards by query, location and remote preference |
| POST | `/api/ai/search-real-jobs` | Same board search, with platform and skill filters, used by the Job Search screen |
| POST | `/api/ai/parse-resume-file` | Extract structured resume data from an uploaded file |
| POST | `/api/ai/analyze-resume` | Score a resume (ATS, impact, brevity) and list missing keywords and strengths |
| POST | `/api/ai/tailor-resume` | Rewrite resume content for a specific role |
| POST | `/api/ai/generate-cover-letter` | Draft a cover letter for a role |
| POST | `/api/ai/answer-screening-questions` | Draft answers to application screening questions |
| POST | `/api/ai/generate-outreach` | Draft recruiter or hiring-manager outreach messages |
| POST | `/api/ai/mock-interview-question` | Generate interview questions for a role |
| POST | `/api/ai/evaluate-interview-answer` | Critique a practice interview answer |
| POST | `/api/ai/parse-job-url` | Extract job details from a posting URL or pasted text |
| POST | `/api/ai/generate-playwright-script` | Generate a browser-automation script for a supported job form |

When `GEMINI_API_KEY` is not set, or the model is unavailable or over quota, the AI routes return heuristic results instead of failing. Treat heuristic output as a draft to review.

## Boundaries and next steps

- The Express AI and job-search endpoints (`/api/ai/*`, `/api/jobs/*`) verify Firebase ID tokens on the server and are rate limited per user (`API_RATE_LIMIT_PER_MINUTE`, default 30). They fail closed when `VITE_FIREBASE_PROJECT_ID` is missing.
- Shared job listings are create-only in [firestore.rules](firestore.rules): signed-in users can add a listing with bounded fields but cannot edit or delete one. Deploy the rules to your project before relying on them.
- Anonymous Firebase sign-in produces valid tokens, so anonymous users can call the protected endpoints. Disable anonymous sign-in in Firebase if you do not want that.
- The rate limiter is in-process memory. Run one server instance, or move the counter to a shared store before scaling out.
- Generated browser scripts and bookmarklets are assistance tools, not verified employer integrations.
- Provider quotas, Firebase configuration and real sign-in/submission flows must be tested in your environment.
- AI output can be wrong. Verify names, dates, experience, eligibility answers and every claim before using it.

See [SECURITY.md](SECURITY.md). A Firebase web API key is public configuration, not a service-account secret; provider restrictions and database rules remain important even after moving configuration out of Git.

## More from Surendra

[Kite](https://github.com/surendramatta/kite-job-agent) · [JobFlow](https://github.com/surendramatta/jobflow)

## License

MIT. See [LICENSE](LICENSE).
