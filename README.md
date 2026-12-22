# Speedrun Fit Check

A 30-second, brutally honest job-fit auditor for early-stage startup roles, built to plug into the a16z speedrun ecosystem.

Upload a resume (PDF or text) and paste a job URL. You get a calibrated early-stage verdict (`Strong Fit`, `Stretch`, or `Skip`), three green flags, real dealbreaker gaps, one concrete proof-of-work angle, and matched live roles from the Speedrun Talent Network when the target role is not a match.

## Routes

- `/` : Project overview, supported ATS integrations, and entry points.
- `/audit` : Live workspace for uploading your resume, ingesting a job URL, and running an audit.
- `/demo` : Standalone one-click Demo Mode pre-loaded with a sample founding-engineer resume and three contrasting roles (`Strong Fit`, `Stretch`, `Skip`).

## How It Works

### 1. Client-Side Resume Parsing

PDF resumes are extracted directly in the browser using `pdfjs-dist`. No resume files are uploaded to or stored on a server.

### 2. Job Ingestion (`POST /api/ingest-job`)

The ATS router (`src/lib/ats/index.ts`) detects and normalizes job postings into a Zod-validated `JobPosting` schema across four sources:

- **Greenhouse** (boards API)
- **Lever** (postings API)
- **Ashby** (job-board API)
- **Speedrun Talent Network** (`speedrun-talent-network.com/jobs/{slug}`)

Unsupported or paywalled URLs return `{ fallbackRequired: true }`, which reveals a raw job description paste box in the UI.

### 3. Early-Stage Fit Audit & Earned Routing (`POST /api/audit`)

- **Rubric:** Calibrated for 0-to-1 startup hiring (shipped outcomes, ownership, technical depth) rather than keyword matching.
- **Earned routing:** On `Strong Fit`, Speedrun matches stay collapsed so the candidate stays focused on the target role. On `Stretch` or `Skip`, matched Speedrun Talent Network roles surface prominently with a `/join` CTA.
- **Speedrun data:** Fetches live Speedrun-scoped roles from the Speedrun Talent Network jobs API (paginated, cached in memory for 15 minutes; override with `SPEEDRUN_TALENT_API_URL`) and falls back to the committed `src/data/speedrun-snapshot.json` snapshot of real open roles.

### 4. Zero-Cost LLM Cascade + BYOK Fallback

- **Default free tier:** Uses `GOOGLE_GENERATIVE_AI_API_KEY` with an automatic cascade from `gemini-3.5-flash-lite` to `gemini-3.8-flash` on quota limits.
- **BYOK fallback:** If both free-tier models return `429` (`RATE_LIMITED`), the UI opens the BYOK modal. Users can supply their own key for Anthropic, DeepSeek, Gemini, or OpenAI. Keys live only in React state / `sessionStorage` and are sent per request via `x-byok-provider` and `x-byok-api-key` headers.

## Tech Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript
- **Styling & Motion:** Tailwind CSS 4 (semantic light/dark CSS tokens), `motion/react` (with `prefers-reduced-motion` support)
- **AI & Validation:** Vercel AI SDK, Zod
- **PDF Parsing:** `pdfjs-dist` (client-side)
