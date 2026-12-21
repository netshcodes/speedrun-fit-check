# Speedrun Fit Check — Architecture & Build Blueprint

## 1. Product Goal & Non-Negotiable Guardrails

Speedrun Fit Check is a 30-second, brutally honest early-stage job fit auditor built on top of a16z speedrun's talent ecosystem (`speedrun-talent-network.com`). It moves **Goal #2 (Grow the network)** by earning candidate trust on external job postings and routing them to live speedrun roles only when the match is genuinely strong.

**Hard Product Guardrails:**

- **Early-stage calibration:** Audit for seed/founding-team signal (0-to-1 ownership, shipped proof of work, stage fit), NOT Big Tech ATS keyword density.
- **No AI cold-email slop:** Never generate copy-paste outreach emails. Surface one concrete **Proof-of-Work Angle** instead.
- **Earned routing:**
  - `Skip` or `Stretch` -> Prominently surface 2–3 live speedrun roles + `/join` CTA.
  - `Strong Fit` -> Celebrate the fit, give a sharp closing tip, and keep speedrun roles collapsed/secondary below the fold.
- **Zero-friction demo:** Include a 1-click sample resume + 3 real sample job postings (covering Strong Fit, Stretch, and Skip) so any reviewer can test the app in under 10 seconds.

---

## 2. System Architecture (Shape B: Two-Stage Pipeline)

Each piece of state has a single owner. PDF parsing happens client-side; job ingestion and fit auditing are split into two stateless API routes.

1. **Client (`src/app/page.tsx`)**
   - Extracts resume text client-side from uploaded PDF (`pdfjs-dist`) or raw textarea.
   - Manages 1-click Demo Mode state and optional BYOK key in React state / `sessionStorage` only (never persisted server-side).
2. **Stage 1 — `POST /api/ingest-job` (`src/lib/ats/*`)**
   - Detects Greenhouse, Lever, Ashby, or Speedrun URLs and fetches their public JSON endpoints.
   - Returns normalized `JobPosting` or `{ fallbackRequired: true }` so the UI cleanly reveals a raw JD paste box without losing the user's resume.
3. **Stage 2 — `POST /api/audit` (`src/lib/llm/*` + `src/lib/speedrun/*`)**
   - Loads live roles from the Speedrun Talent Network REST/MCP layer (15-min in-memory cache + committed `src/data/speedrun-snapshot.json` fallback).
   - Evaluates `(resumeText, job)` + top candidate speedrun roles in a single structured JSON LLM call via Vercel AI SDK (`generateObject` + Zod).
   - Default provider: free-tier model (`gemini-2.5-flash` or `deepseek-flash`). On `429` rate limit, returns `{ error: "RATE_LIMITED", allowByok: true }` so the UI opens the BYOK drawer.

---

## 3. Directory & Module Boundaries

```text
src/
├── app/
│   ├── layout.tsx                 # Blunt, anti-corporate typography & metadata
│   ├── page.tsx                   # Main 30-second flow + 1-click Demo Mode + BYOK modal
│   └── api/
│       ├── ingest-job/route.ts    # Stage 1: URL -> normalized JobPosting
│       └── audit/route.ts         # Stage 2: (Resume, Job) -> AuditResult JSON
├── components/
│   ├── InputPanel.tsx             # PDF upload / paste + Job URL / fallback paste + Demo buttons
│   ├── VerdictCard.tsx            # Verdict badge, 3 green flags, dealbreaker gaps, proof-of-work angle
│   ├── SpeedrunMatches.tsx        # Earned routing cards + /founding-engineer-salary context + /join CTA
│   └── ByokModal.tsx              # Triggered on 429 or user toggle (DeepSeek / Gemini / OpenAI / Anthropic)
├── data/
│   ├── speedrun-snapshot.json     # Committed fallback snapshot of live speedrun roles + comp bands
│   └── sample-demo.ts             # 1 realistic sample resume + 3 real sample JDs (Strong / Stretch / Skip)
└── lib/
    ├── types.ts                   # Shared TypeScript interfaces & Zod schemas
    ├── pdf.ts                     # Client-side PDF text extraction wrapper
    ├── ats/
    │   ├── index.ts               # URL router -> greenhouse | lever | ashby | manual fallback
    │   ├── greenhouse.ts          # boards-api.greenhouse.io/v1/boards/{board}/jobs/{id}
    │   ├── lever.ts               # api.lever.co/v0/postings/{company}/{id}
    │   └── ashby.ts               # [api.ashbyhq.com/posting-api/job-board/](https://api.ashbyhq.com/posting-api/job-board/){board}
    ├── speedrun/
    │   └── index.ts               # Fetches speedrun-talent-network.com REST/MCP (scope=speedrun) + fallback
    └── llm/
        ├── provider.ts            # Vercel AI SDK factory: default free-tier + BYOK header override
        └── rubric.ts              # Early-stage hiring system prompt + Zod AuditResultSchema
```
