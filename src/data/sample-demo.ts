import type { AuditResult, JobPosting, SpeedrunRoleRef, Verdict } from "@/lib/types";

/**
 * Committed demo fixtures for Demo Mode.
 *
 * Pure, client-safe data: no server-only imports, network calls, LLM calls,
 * or side effects. Each demo job carries a precomputed audit result for
 * `SAMPLE_RESUME` so Demo Mode can render verdicts and earned routing without
 * touching the LLM or the audit API.
 */

export type DemoJobCase = "strong" | "stretch" | "skip";

export interface DemoJob {
  /** Stable case id for demo buttons ("strong", "stretch", "skip"). */
  case: DemoJobCase;
  /** Human-readable label for the demo button. */
  label: string;
  /** Verdict the real LLM audit should produce for this pairing. */
  expectedVerdict: Verdict;
  job: JobPosting;
  /** Precomputed audit result shown in Demo Mode (no LLM call). */
  result: AuditResult;
}

const ROLE_FOUNDING_FULL_STACK: SpeedrunRoleRef = {
  id: "12d4ee35-aabc-41d0-ad1d-7bb1aac01a75",
  title: "Founding Engineer",
  company: "Motherboard",
  url: "https://speedrun-talent-network.com/jobs/founding-engineer-motherboard-12d4ee35",
  location: "San Francisco, CA",
  compBand: "$150K – $200K • 0.5% – 1% • Benefits",
};

const ROLE_APPLIED_AI: SpeedrunRoleRef = {
  id: "10316930-23ed-4ebe-b05c-293fa7888fd5",
  title: "Founding AI Engineer",
  company: "Corlen",
  url: "https://speedrun-talent-network.com/jobs/founding-ai-engineer-corlen-10316930",
  location: "San Francisco, CA",
};

const ROLE_BACKEND_MID: SpeedrunRoleRef = {
  id: "939c58ea-e854-ea7b-45ff-2abceb37cf6b",
  title: "Fullstack Engineer",
  company: "Clair Health",
  url: "https://speedrun-talent-network.com/jobs/fullstack-engineer-clair-health-939c58ea",
  location: "Menlo Park, CA",
  compBand: "$110,000 – $150,000 per year",
};

export const SAMPLE_RESUME = `MAYA CHEN
San Francisco, CA · maya.chen@example.com · github.com/mayachen · linkedin.com/in/mayachen

SUMMARY
Founding engineer and full-stack product engineer with 6 years of experience taking seed-stage products from zero to paying customers. I own problems end to end: customer discovery, schema design, shipping UI and backend, deploying, and supporting users. I am most effective with a small team, short feedback loops, and direct access to customers.

EXPERIENCE

Founding Engineer, Parcel (seed-stage logistics AI, 6 people) | San Francisco | Mar 2022 – Present
- First engineering hire; built the company's core quoting and operations product from an empty repo to 38 paying freight brokerages.
- Designed and shipped a Next.js + TypeScript + Postgres web app that turned emailed rate requests into structured quotes, cutting average quote turnaround from 2 days to 8 minutes.
- Built an LLM pipeline (OpenAI + Anthropic) to extract shipment details from messy PDFs and carrier emails, with a 140-case golden eval set, regression checks in CI, and human-in-the-loop review for low-confidence fields; extraction accuracy on the eval set improved from 61% to 93% over three iterations.
- Owned infrastructure (Vercel + AWS RDS + S3), observability, and on-call as the sole engineer for the first 14 months; later hired and mentored two engineers.
- Ran weekly customer calls with the CEO and turned findings into roadmap bets: built a carrier rate lookup and a Slack intake bot that now handle 60% of quote requests.
- Wrote the first pricing experiments and usage dashboards; helped the team grow ARR from $0 to $420k.

Software Engineer, Fieldwork (Series A marketplace, 45 people) | Seattle | Jul 2020 – Feb 2022
- Shipped booking, payments, and scheduling features in React, Node.js, and Postgres for a two-sided field-services marketplace serving 12k monthly users.
- Led a migration from a monolithic cron worker to event-driven jobs (SQS), reducing booking-confirmation latency from 90s to under 4s.
- Built the first internal analytics pipeline in Python and dbt, replacing manual spreadsheet reporting for the ops team.

PROJECTS
- pdf-to-ledger: Open-source CLI that extracts line items from invoices and bank statements into structured JSON with confidence scores. 1.4k GitHub stars; used by 200+ developers.
- Recon: Solo-built small SaaS for freelancers that reconciles Stripe payouts against invoices. 90 paying users, $1.4k MRR, built and maintained nights and weekends on Next.js + Postgres.

SKILLS
TypeScript, JavaScript, React, Next.js, Node.js, Python, PostgreSQL, Prisma, Redis, LLM orchestration (OpenAI, Anthropic, Gemini), retrieval and evaluation pipelines, Vercel, AWS (S3, RDS, SQS, Lambda), Playwright, CI/CD.

EDUCATION
B.S. Computer Science, University of Washington, 2020`;

export const DEMO_JOBS: readonly [DemoJob, DemoJob, DemoJob] = [
  {
    case: "strong",
    label: "Strong Fit",
    expectedVerdict: "Strong Fit",
    result: {
      verdict: "Strong Fit",
      greenFlags: [
        "Founding engineer at Parcel: built the core quoting product from an empty repo to 38 paying freight brokerages and grew ARR from $0 to $420k.",
        "Shipped a production LLM extraction pipeline with a 140-case eval set, regression checks in CI, and accuracy up from 61% to 93%.",
        "Owns full-stack delivery in Next.js, TypeScript, and Postgres, plus infrastructure and on-call as a sole early engineer, and runs weekly customer calls.",
      ],
      dealbreakerGaps: [
        "No property-management or real-estate operations domain experience.",
      ],
      proofOfWorkAngle:
        "Build a small document-intake demo that turns a messy maintenance request or lease PDF into a structured work order with confidence scores. Publish the repo, the eval set, and the extraction accuracy.",
      closingTip:
        "Lead with the 2-day to 8-minute quote turnaround and the 61% to 93% extraction accuracy. Both numbers map directly to what Latchpoint is shipping.",
      matchedSpeedrunRoles: [ROLE_FOUNDING_FULL_STACK, ROLE_APPLIED_AI],
    },
    job: {
      source: "manual",
      company: "Latchpoint",
      title: "Founding Full-Stack Engineer",
      url: "https://jobs.ashbyhq.com/latchpoint/founding-full-stack-engineer",
      location: "San Francisco, CA (Hybrid, 3 days on-site)",
      compensation: "$150k–$190k base + 0.75%–1.25% equity",
      descriptionText: `About Latchpoint
Latchpoint is a seed-stage company (7 people, $3.2M raised) building an AI-native operations platform for independent property-management firms. Today those teams paste maintenance requests, leases, and vendor invoices between email, spreadsheets, and three disconnected tools. We are building one system of record that reads those documents, drafts the next action, and keeps owners and tenants updated automatically. We have 14 paying customers and are growing 20% month over month. You would be employee #4 on the engineering team and report directly to the CEO and CTO.

The Role
As our Founding Full-Stack Engineer, you will own product problems end to end: talking to property managers, scoping the workflow, designing the data model, shipping the UI and backend, and supporting it in production. This is a 0-to-1 role: you will ship user-facing features in your first week and help set the technical direction of the company.

Responsibilities
- Talk directly to customers every week and turn messy operational workflows into simple product features.
- Build and ship features across our stack: Next.js, TypeScript, PostgreSQL, and serverless APIs on Vercel.
- Design and operate LLM-powered document extraction and drafting workflows, including evaluation sets and human-review fallbacks for low-confidence outputs.
- Own data modeling, integrations (email, PDFs, accounting exports), and production reliability as we scale from 14 to 100 customers.
- Help hire and mentor the next two engineers and shape engineering standards.

Requirements
- 3+ years of full-stack product engineering experience, including at least one 0-to-1 build at an early-stage startup (seed or pre-seed preferred).
- Strong TypeScript, React/Next.js, and relational database (Postgres) experience; comfortable owning a feature from database schema to deployed UI.
- Hands-on experience shipping LLM features to production (extraction, RAG, or agents) and measuring their quality with evaluations.
- Bias toward customer contact and fast iteration; comfortable shipping weekly and making decisions with incomplete information.
- Based in San Francisco or willing to work on-site 3 days a week.

Nice to Have
- Experience in logistics, property management, or another document-heavy operations domain.
- Experience as a first or early engineer at a seed-stage company.
- Comfort with Python for data pipelines and offline evaluation tooling.

Compensation
$150k–$190k base + 0.75%–1.25% equity, with full benefits.`,
    },
  },
  {
    case: "stretch",
    label: "Stretch",
    expectedVerdict: "Stretch",
    result: {
      verdict: "Stretch",
      greenFlags: [
        "Ships LLM document-extraction pipelines with evaluation sets, regression checks, and human review for low-confidence fields.",
        "Strong product engineering across Next.js, TypeScript, and Postgres, with end-to-end ownership at a seed-stage company.",
        "Comfortable owning production infrastructure, observability, and on-call, and turning customer calls into roadmap bets.",
      ],
      dealbreakerGaps: [
        "No production ML experience with model training, feature stores, or backtesting in PyTorch or SageMaker.",
        "No regulated fintech, lending, or model-risk governance experience such as SR 11-7 or fair lending reviews.",
      ],
      proofOfWorkAngle:
        "Build a small cash-flow scoring prototype on public small-business loan data. Ship a backtest, a calibration report, and a short write-up on where the model fails.",
      closingTip:
        "Frame your Parcel eval work as model evaluation discipline, then close the ML gap with one public modeling artifact before you apply.",
      matchedSpeedrunRoles: [ROLE_APPLIED_AI, ROLE_FOUNDING_FULL_STACK],
    },
    job: {
      source: "manual",
      company: "Ledgerline",
      title: "Applied AI Engineer, Underwriting",
      url: "https://jobs.lever.co/ledgerline/applied-ai-engineer-underwriting",
      location: "New York, NY (Hybrid) or Remote (US)",
      compensation: "$170k–$220k base + 0.2%–0.45% equity",
      descriptionText: `About Ledgerline
Ledgerline (Series A, $18M raised, 35 people) builds credit-underwriting infrastructure for small-business lenders. Our models ingest bank statements, tax filings, and operational data to produce cash-flow and risk assessments that lenders use to approve loans in minutes instead of weeks. We process $1.2B in annualized loan applications and hold ourselves to the accuracy, auditability, and fairness standards of a regulated financial institution.

The Role
We are hiring an Applied AI Engineer to own the design, training, and production reliability of our underwriting models end to end. You will work with our credit risk and product teams to move models from research notebooks into regulated production pipelines, and you will own the evaluation and monitoring systems that keep them honest.

Responsibilities
- Design, train, and tune machine-learning models for cash-flow modeling and credit-risk scoring using bank-transaction and tax data.
- Build production ML pipelines (feature stores, batch and real-time inference, drift monitoring) with Python, PyTorch, and AWS SageMaker.
- Own offline and online evaluation frameworks, backtesting on historical loan performance, and calibration analysis for every model change.
- Partner with compliance and credit risk to produce model-risk documentation, fairness audits, and explainability reports for lender partners.
- Work with LLM-based document extraction systems to feed clean structured features into the underwriting models.
- Participate in on-call for model serving and data pipelines.

Requirements
- 4+ years of applied ML or data science experience shipping models to production, ideally in fintech, lending, insurance, or another regulated domain.
- Deep experience with Python ML tooling (PyTorch or scikit-learn, pandas), feature engineering, model training, and backtesting.
- Track record owning model evaluation and monitoring, including statistical calibration and drift detection.
- Experience with model-risk management or regulated model governance (SR 11-7, fair lending, or similar).
- Strong SQL and data pipeline skills; comfortable with AWS.
- Master's or PhD in statistics, computer science, economics, or a related quantitative field preferred.

Nice to Have
- Credit underwriting or small-business lending experience.
- LLM extraction or document-understanding pipeline experience.
- Experience at a startup scaling from 10 to 50 people.

Compensation
$170k–$220k base + equity, plus medical, dental, and vision coverage.`,
    },
  },
  {
    case: "skip",
    label: "Skip",
    expectedVerdict: "Skip",
    result: {
      verdict: "Skip",
      greenFlags: [
        "Founding engineer with 0-to-1 ownership at a seed-stage startup, from first engineering hire to a team of three.",
        "Runs weekly customer calls and turns findings into shipped product bets like the carrier rate lookup and Slack intake bot.",
        "Ships directly to paying users: 200+ developers use pdf-to-ledger and 90 paying users run Recon.",
      ],
      dealbreakerGaps: [
        "No quota-carrying enterprise sales experience or track record of closing six-figure contracts.",
        "No healthcare compliance or enterprise procurement background, including HIPAA, SOC 2, and hospital sales cycles.",
        "Resume and proof of work are engineering-focused, with no outbound pipeline or sales playbook ownership.",
      ],
      proofOfWorkAngle:
        "No engineering artifact proves fit for a quota-carrying sales role. If you want sales, publish a teardown of the healthcare compliance market with a 30-day outbound plan and target account list.",
      closingTip:
        "Skip this one and apply to founding engineering roles where your shipped proof and customer contact carry weight.",
      matchedSpeedrunRoles: [
        ROLE_FOUNDING_FULL_STACK,
        ROLE_APPLIED_AI,
        ROLE_BACKEND_MID,
      ],
    },
    job: {
      source: "manual",
      company: "Tessellate",
      title: "Founding Enterprise Account Executive",
      url: "https://jobs.ashbyhq.com/tessellate/founding-enterprise-account-executive",
      location: "Remote (US) with travel",
      compensation: "$140k–$170k base + $140k–$170k variable (OTE $280k–$340k) + 0.5%–1.0% equity",
      descriptionText: `About Tessellate
Tessellate is a seed-stage company (5 people, $2.5M raised) selling a compliance automation platform to mid-market healthcare providers. We have 9 design partners, a signed LOI pipeline, and a plan to grow ARR from $300k to $2M over the next 18 months. Our founders are former healthcare operators and are building the go-to-market motion from scratch.

The Role
We are looking for a Founding Enterprise Account Executive to own the full enterprise sales cycle and build our sales playbook. This is a quota-carrying individual-contributor role with significant equity and direct partnership with the CEO. You will be the first dedicated sales hire and will be responsible for closing six-figure annual contracts with hospital systems and large clinic groups.

Responsibilities
- Own the entire sales cycle from outbound prospecting and discovery through security review, legal negotiation, and close.
- Build and maintain a pipeline of $2M+ in qualified enterprise opportunities using outbound sequences, conferences, partner referrals, and inbound leads.
- Lead multi-threaded enterprise deals with C-level healthcare executives, IT security, and procurement.
- Develop our first sales playbook: qualification criteria, pricing and packaging, discovery questions, and mutual action plans.
- Negotiate MSAs, BAAs, and multi-year contracts with hospital procurement and legal teams.
- Partner with the CEO and founders on pricing strategy, product feedback, and hiring the next sales hires.
- Maintain accurate forecasting and pipeline reporting in HubSpot.

Requirements
- 5+ years of quota-carrying enterprise SaaS sales experience, with a track record of closing $100k+ ACV deals.
- Consistent attainment of 100%+ of annual quota (please be prepared to share performance history).
- Experience selling into healthcare providers, hospital systems, or another regulated enterprise vertical.
- Experience running complex, 6-to-12-month sales cycles involving security, compliance, and procurement stakeholders.
- Ability to build pipeline through outbound prospecting; this is a hunter role with limited lead flow at the start.
- Based in the US and willing to travel to customer sites and industry conferences.
- Prior experience as a founding AE or early sales hire at a seed-stage company strongly preferred.

Nice to Have
- Knowledge of HIPAA, SOC 2, and healthcare compliance workflows.
- Experience selling compliance, security, or workflow automation software.

Compensation
$140k–$170k base + $140k–$170k variable commission (OTE $280k–$340k) + 0.5%–1.0% equity, plus full benefits.`,
    },
  },
];
