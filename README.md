# NarsiTech Solutions — AI Resume Screener & ATS Platform

A full-stack, decoupled ATS platform for **NarsiTech Solutions** with a React frontend and a Spring Boot backend. It supports candidate job applications, resume upload + ATS scoring, and an admin hiring console for reviewing/ranking applicants, viewing resumes, shortlisting, and sending invitation emails.

## Project Structure

```text
NarsiTechSolutions/
├── narsitech-ats-backend/    # Spring Boot API (Java 17)
├── narsitech-ats-frontend/   # React + Vite web app
└── README.md
```

## Features

### Candidate
- Register/login (direct auth, no email/OTP)
- Browse open jobs
- Apply to a job with resume upload (`.pdf` / `.docx`, max 5MB)
- Track application status (`APPLIED`, `SHORTLISTED`, `REJECTED`)
- ATS score is used internally by recruiters (not exposed to candidates)

### Admin / Company
- Admin login / admin signup with company admin code
- Create, edit, close/reopen, and delete jobs (delete only when no applications exist)
- Dashboard stats (jobs/applicants/pending reviews)
- View ATS-ranked applicants per job (highest score first)
- View/download candidate resume
- Shortlist candidate and send editable invitation email
- Update applicant status manually (`APPLIED` / `SHORTLISTED` / `REJECTED`)

### ATS Scoring
- Resume text extraction: **Apache PDFBox** (PDF) + **Apache POI** (DOCX)
- **Primary:** Gemini evaluates resume vs job description + required skills and returns `{score, matchedSkills, missingSkills, summary}`
- **Fallback:** local weighted scorer (**70% required-skill match + 30% job-description keyword overlap**) when Gemini key is missing/rate-limited/offline
- Score is calculated at application time and stored in PostgreSQL

## Tech Stack

### Frontend (`narsitech-ats-frontend`)
- React 19 + Vite
- Tailwind CSS (v4 via `@tailwindcss/vite`)
- React Router
- Axios
- Lucide Icons

### Backend (`narsitech-ats-backend`)
- Java 17, Spring Boot 3.3.5
- Spring Security + JWT (stateless)
- Spring Data JPA + PostgreSQL
- Spring Mail (Gmail SMTP)
- Apache PDFBox / Apache POI
- Gemini API (optional, with fallback scorer)

## Prerequisites
- Node.js 18+ (npm)
- Java 17
- Maven (or add Maven wrapper)
- PostgreSQL

## Local Setup

### 1) Database
Create a PostgreSQL database:

```sql
CREATE DATABASE narsitech_ats;
```

### 2) Backend Setup
From `narsitech-ats-backend/`:

```bash
mvn spring-boot:run
```

Backend runs at: `http://localhost:8080`

> On Windows, if `mvn` is not on PATH, use your installed Maven path or run from your IDE.

### 3) Frontend Setup
From `narsitech-ats-frontend/`:

```bash
npm install
npm run dev
```

Frontend runs at: `http://localhost:5173`

## Environment Variables

### Backend (`narsitech-ats-backend`)

| Variable | Default | Description |
|---|---|---|
| `DB_URL` | `jdbc:postgresql://localhost:5432/narsitech_ats` | PostgreSQL JDBC URL (Neon connection string in prod) |
| `DB_USER` | `postgres` | DB username |
| `DB_PASS` | `postgres` | DB password |
| `JWT_SECRET` | (dev default) | JWT signing secret (set a long random value in prod) |
| `JWT_EXPIRATION_MS` | `86400000` | Token expiry (ms) |
| `BREVO_SMTP_HOST` | `smtp-relay.brevo.com` | Brevo SMTP host |
| `BREVO_SMTP_PORT` | `587` | Brevo SMTP port |
| `BREVO_SMTP_USER` | (empty) | Brevo SMTP login/username |
| `BREVO_SMTP_KEY` | (empty) | Brevo SMTP key/password |
| `MAIL_FROM` | `venkatanarasimhulu021@gmail.com` | Sender/from email address |
| `GEMINI_API_KEY` | (empty) | Gemini API key (optional; fallback scorer used if absent) |
| `GEMINI_MODEL` | `gemini-1.5-flash` | Gemini model |
| `ADMIN_SECRET_CODE` | `NARSITECH2026` | Company admin signup code |
| `FRONTEND_URL` | `http://localhost:5173` | Allowed CORS origin(s), comma-separated |
| `SEED_ADMIN_EMAIL` | `admin@narsitech.com` | Seeded admin email (if no admin exists) |
| `SEED_ADMIN_PASSWORD` | `admin123` | Seeded admin password |
| `SEED_ADMIN_NAME` | `NarsiTech Admin` | Seeded admin name |
| `PORT` | `8080` | Server port |

### Frontend (`narsitech-ats-frontend`)

Create `.env` (or set in Vercel):

```env
VITE_API_URL=http://localhost:8080
```

## Seeded Admin (Default)
On backend startup, if no admin exists, a default admin is created:

- Email: `admin@narsitech.com`
- Password: `admin123`

(You can override via `SEED_ADMIN_*` env vars.)

## Main API Endpoints

### Health
- `GET /api/health` — public health check (`{"status":"UP","service":"NarsiTech ATS API"}`)

### Auth
- `POST /api/auth/request-otp` — send 6-digit email OTP (`{email, purpose: "LOGIN"|"REGISTER"}`)
- `POST /api/auth/verify-otp` — verify OTP and obtain short-lived `verificationToken` (`{email, otp, purpose}`)
- `POST /api/auth/register` — register candidate/admin (admin requires company code, `verificationToken` required)
- `POST /api/auth/login` — login (`verificationToken` required)

### Jobs / Candidate
- `GET /api/jobs` — public open jobs
- `GET /api/jobs/{id}` — job details
- `POST /api/jobs/{jobId}/apply` — apply with multipart resume (CANDIDATE)
- `GET /api/candidate/applications` — candidate applications (CANDIDATE)

### Admin
- `POST /api/admin/jobs` — create job
- `GET /api/admin/jobs` — list all jobs
- `GET /api/admin/dashboard/stats` — dashboard totals
- `PUT /api/admin/jobs/{id}` — edit job
- `DELETE /api/admin/jobs/{id}` — delete job (only if no applications)
- `PATCH /api/admin/jobs/{id}/toggle` — open/close job
- `GET /api/admin/jobs/{jobId}/applicants` — ranked applicants (ATS score desc)
- `GET /api/admin/applications/{appId}/resume` — stream resume (PDF/DOCX)
- `POST /api/admin/applications/{appId}/shortlist` — shortlist + send email (`{subject,message}`)
- `PATCH /api/admin/applications/{appId}/status` — update status (`APPLIED|SHORTLISTED|REJECTED`)

## Frontend Routes
- `/` — Landing page (public)
- `/login` — Login
- `/register` — Register (Candidate / Company Admin)
- `/candidate` — Candidate dashboard (protected)
- `/admin` — Admin dashboard (protected)

## Deployment

### Backend (Render + Docker)
- Service type: **Web Service** (Docker)
- Dockerfile: `narsitech-ats-backend/Dockerfile` (multi-stage Maven build + JRE runtime)
- Render uses `PORT` automatically; container runs with `-Xmx380m -Xms256m` for the 512MB free tier
- Set env vars (`DB_URL`, `DB_USER`, `DB_PASS`, `JWT_SECRET`, `BREVO_SMTP_HOST`, `BREVO_SMTP_PORT`, `BREVO_SMTP_USER`, `BREVO_SMTP_KEY`, `MAIL_FROM`, `GEMINI_API_KEY`, `FRONTEND_URL`, `ADMIN_SECRET_CODE`, etc.)
- Use a Neon PostgreSQL JDBC connection string for `DB_URL` (e.g. `jdbc:postgresql://<host>/<db>?sslmode=require`)
- Set `FRONTEND_URL` to your deployed Vercel URL (comma-separated if you want localhost + prod both allowed)
- Health check path: `/api/health`

### Frontend (Vercel)
- Framework preset: **Vite**
- Build command: `npm run build`
- Output directory: `dist`
- Env var: `VITE_API_URL=https://<your-backend-domain>`
- SPA rewrites are configured in `narsitech-ats-frontend/vercel.json`

## Notes / Troubleshooting
- Configure Brevo SMTP with `BREVO_SMTP_USER` (your Brevo account email), `BREVO_SMTP_KEY` (SMTP key), and `MAIL_FROM` (sender address).
- Outbound SMTP port 587 must be allowed by your hosting provider for OTP and shortlist emails.
- If email sending fails, the shortlist/status update still succeeds and the API returns a clear message.
- Resumes are stored in PostgreSQL (`BYTEA`) in the `applications` table.
- CORS supports comma-separated `FRONTEND_URL` values (localhost + live Vercel) and allows `*.vercel.app`.
- If Maven is missing locally, install Maven or run the backend from an IDE with Maven support.
