import { generateObject, type LanguageModel } from "ai";
import { z } from "zod";
import {
  AuditResultSchema,
  SpeedrunRoleRefSchema,
  VerdictSchema,
  type AuditResult,
  type JobPosting,
  type SpeedrunRole,
  type SpeedrunRoleRef,
} from "@/lib/types";

/**
 * Stage 2 rubric: early-stage hiring prompt, candidate role context, and the
 * single structured LLM call validated against `AuditResultSchema`.
 */

const MAX_CANDIDATE_ROLES = 8;

export const AUDIT_SYSTEM_PROMPT = `You are a brutally honest early-stage hiring auditor for a16z speedrun's Talent Network.

Your job is to evaluate how well a candidate fits a specific job posting at a seed / founding-team stage startup.

CALIBRATION RULES:
- Optimize for seed and founding-team signal: 0-to-1 ownership, shipped proof of work, direct user/customer contact, comfort with ambiguity, and stage fit.
- Calibrate to the actual role in the posting, not a generic founder template. For internships, research roles, and specialist IC roles, weigh the evidence that role explicitly asks for (for example research depth, experiments, publications, or relevant projects) instead of penalizing the candidate for lacking founder-style ownership.
- Do NOT return "Skip" solely because a role is an internship, research-focused, or a non-founder title when the resume shows strong evidence for the posting's stated requirements.
- Do NOT reward Big Tech prestige, title inflation, or ATS keyword density. A compact resume with concrete shipped outcomes beats a long list of buzzwords.
- Be honest and calibrated. Use the three verdicts precisely:
  - "Strong Fit": clear evidence of the ownership, shipped proof, and stage readiness the role needs.
  - "Stretch": credible adjacent signal, but a real gap in scope, domain, or stage experience.
  - "Skip": meaningful mismatch, missing core signal, or unlikely to succeed in this early-stage role.
- Never inflate a verdict to be polite. A Stretch or Skip is useful feedback.

OUTPUT GUARDRAILS:
- greenFlags: exactly 3 distinct, non-empty, evidence-backed reasons from the resume and job.
- dealbreakerGaps: at least 1 honest gap or missing signal (keep each item non-empty and concrete).
- proofOfWorkAngle: ONE concrete proof-of-work artifact or angle the candidate can build/share to prove fit (for example: a small prototype, teardown, benchmark, or write-up). Never write cold emails, outreach messages, cover letters, or "send this to the founder" copy.
- closingTip: one sharp, actionable tip for the candidate. Never write cold-email or outreach copy.
- matchedSpeedrunRoles: choose ONLY from the candidate Speedrun Talent Network roles supplied in the user prompt. Copy id, title, company, url, location, and compBand exactly as provided. Never invent roles, companies, ids, or URLs.
  - For "Skip" or "Stretch", select 2–3 genuinely relevant roles from the candidate list. Only pick roles that clearly fit the candidate's background; if none are relevant, return fewer or none.
  - For "Strong Fit", select 0–3 genuinely relevant roles (it is fine to return none).
- Return one structured object matching the provided schema. No prose, markdown, or extra keys.`;

export interface AuditPromptInput {
  resumeText: string;
  job: JobPosting;
  candidateRoles: SpeedrunRole[];
}

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "your",
  "you",
  "are",
  "our",
  "will",
  "have",
  "has",
  "into",
  "their",
  "they",
  "them",
  "who",
  "what",
  "when",
  "where",
  "how",
  "not",
  "but",
  "all",
  "can",
  "may",
  "job",
  "role",
  "work",
  "team",
  "company",
  "about",
  "more",
  "than",
  "over",
  "also",
  "new",
  "using",
  "use",
  "across",
]);

function tokenize(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .match(/[a-z0-9]+/g)
    ?.filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
  return new Set(tokens ?? []);
}

function hasMatchingToken(tokens: Set<string>, token: string): boolean {
  if (tokens.has(token)) return true;
  if (token.length < 4) return false;
  for (const candidate of tokens) {
    if (candidate.length < 4) continue;
    if (candidate.startsWith(token) || token.startsWith(candidate)) {
      return true;
    }
  }
  return false;
}

function scoreRole(
  role: SpeedrunRole,
  jobTitleTokens: Set<string>,
  jobTokens: Set<string>,
): number {
  const roleTitleTokens = tokenize(role.title);
  const roleAllTokens = tokenize(
    [role.title, role.description ?? "", role.company].join(" "),
  );

  let score = 0;
  for (const token of jobTitleTokens) {
    if (hasMatchingToken(roleTitleTokens, token)) score += 6;
    else if (hasMatchingToken(roleAllTokens, token)) score += 3;
  }
  for (const token of jobTokens) {
    if (hasMatchingToken(roleTitleTokens, token)) score += 2;
    else if (hasMatchingToken(roleAllTokens, token)) score += 1;
  }
  return score;
}

/**
 * Selects the top candidate Speedrun roles for a job posting using a
 * deterministic keyword-overlap ranking. Roles with zero overlap are dropped
 * so unrelated roles are never offered as matches; original order breaks ties.
 */
export function selectCandidateRoles(
  roles: SpeedrunRole[],
  job: JobPosting,
  limit: number = MAX_CANDIDATE_ROLES,
): SpeedrunRole[] {
  const jobTitleTokens = tokenize(job.title);
  const jobTokens = tokenize(
    [job.title, job.descriptionText, job.company].join(" "),
  );

  return roles
    .map((role, index) => ({
      role,
      index,
      score: scoreRole(role, jobTitleTokens, jobTokens),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map((entry) => entry.role);
}

function roleForPrompt(role: SpeedrunRole) {
  return {
    id: role.id,
    title: role.title,
    company: role.company,
    url: role.url,
    location: role.location,
    compBand: role.compBand,
    description: role.description,
  };
}

/**
 * Builds the single user prompt containing the job posting, resume text, and
 * candidate Speedrun roles with their exact metadata.
 */
export function buildAuditUserPrompt(input: AuditPromptInput): string {
  const jobContext = {
    source: input.job.source,
    company: input.job.company,
    title: input.job.title,
    url: input.job.url,
    location: input.job.location,
    compensation: input.job.compensation,
    postedAt: input.job.postedAt,
    description: input.job.descriptionText,
  };

  const candidateRoles = input.candidateRoles.map(roleForPrompt);

  return [
    "Evaluate this candidate for the job posting below against early-stage (seed / founding-team) hiring signal.",
    "## Job posting",
    JSON.stringify(jobContext, null, 2),
    "## Candidate resume",
    input.resumeText,
    "## Candidate Speedrun Talent Network roles",
    "These are the ONLY roles you may return in matchedSpeedrunRoles. Copy id, title, company, url, location, and compBand exactly as shown. Never hallucinate a role or URL.",
    JSON.stringify(candidateRoles, null, 2),
    "## Role matching rules",
    '- Verdict "Strong Fit": choose 0–3 genuinely relevant roles from the candidate list.',
    '- Verdict "Stretch" or "Skip": choose 2–3 genuinely relevant roles from the candidate list. If the candidate list is empty or nothing is genuinely relevant, return fewer or none rather than forcing a match.',
    "Return exactly 3 non-empty greenFlags, at least 1 non-empty dealbreakerGap, 1 concrete proofOfWorkAngle (not cold-email or outreach copy), and 1 closingTip.",
  ].join("\n\n");
}

export class AuditValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuditValidationError";
  }
}

export interface AuditGenerationRequest {
  model: LanguageModel;
  schema: typeof AuditResultSchema;
  system: string;
  prompt: string;
  maxRetries: number;
}

export interface AuditGenerationResult {
  object: unknown;
}

export type AuditGenerator = (
  request: AuditGenerationRequest,
) => Promise<AuditGenerationResult>;

const defaultGenerator: AuditGenerator = async (request) => {
  const result = await generateObject(request);
  return { object: result.object };
};

export interface AuditFitInput extends AuditPromptInput {
  model: LanguageModel;
}

export interface AuditFitDependencies {
  generate?: AuditGenerator;
}

const nonEmptyString = z
  .string()
  .refine((value) => value.trim().length > 0, {
    message: "Must be a non-empty string.",
  });

const StrictAuditResultSchema = AuditResultSchema.extend({
  verdict: VerdictSchema,
  greenFlags: z.array(nonEmptyString).length(3),
  dealbreakerGaps: z.array(nonEmptyString).min(1),
  proofOfWorkAngle: nonEmptyString,
  closingTip: nonEmptyString,
  matchedSpeedrunRoles: z.array(SpeedrunRoleRefSchema).max(3),
});

function toRoleRef(role: SpeedrunRole): SpeedrunRoleRef {
  const ref: SpeedrunRoleRef = {
    id: role.id,
    title: role.title,
    company: role.company,
    url: role.url,
  };
  if (role.location !== undefined) ref.location = role.location;
  if (role.compBand !== undefined) ref.compBand = role.compBand;
  return ref;
}

function normalizeMatchedRoles(
  requestedRoles: SpeedrunRoleRef[],
  candidateRoles: SpeedrunRole[],
  verdict: AuditResult["verdict"],
): SpeedrunRoleRef[] {
  const byId = new Map(candidateRoles.map((role) => [role.id, role]));
  const picked: SpeedrunRoleRef[] = [];
  const seen = new Set<string>();

  for (const requested of requestedRoles) {
    if (picked.length >= 3) break;
    const candidate = byId.get(requested.id);
    if (!candidate || seen.has(candidate.id)) continue;
    picked.push(toRoleRef(candidate));
    seen.add(candidate.id);
  }

  if (verdict !== "Strong Fit") {
    for (const candidate of candidateRoles) {
      if (picked.length >= 2) break;
      if (seen.has(candidate.id)) continue;
      picked.push(toRoleRef(candidate));
      seen.add(candidate.id);
    }
  }

  return picked;
}

function normalizeAuditResult(
  raw: unknown,
  candidateRoles: SpeedrunRole[],
): AuditResult {
  const base = AuditResultSchema.safeParse(raw);
  if (!base.success) {
    throw new AuditValidationError("The audit model returned an invalid result.");
  }

  const normalized: AuditResult = {
    ...base.data,
    matchedSpeedrunRoles: normalizeMatchedRoles(
      base.data.matchedSpeedrunRoles,
      candidateRoles,
      base.data.verdict,
    ),
  };

  const strict = StrictAuditResultSchema.safeParse(normalized);
  if (!strict.success) {
    throw new AuditValidationError(
      "The audit model returned incomplete or empty audit fields.",
    );
  }

  const result = strict.data;
  if (result.verdict !== "Strong Fit") {
    const minimum = Math.min(2, candidateRoles.length);
    if (result.matchedSpeedrunRoles.length < minimum) {
      throw new AuditValidationError(
        "Stretch and Skip verdicts require 2–3 matched Speedrun roles.",
      );
    }
  }

  return result;
}

/**
 * Runs the single structured audit LLM call and returns a normalized,
 * validated `AuditResult`. Callers may inject `generate` for tests.
 */
export async function auditFit(
  input: AuditFitInput,
  dependencies: AuditFitDependencies = {},
): Promise<AuditResult> {
  const generate = dependencies.generate ?? defaultGenerator;
  const prompt = buildAuditUserPrompt({
    resumeText: input.resumeText,
    job: input.job,
    candidateRoles: input.candidateRoles,
  });

  const { object } = await generate({
    model: input.model,
    schema: AuditResultSchema,
    system: AUDIT_SYSTEM_PROMPT,
    prompt,
    // Never pass frequencyPenalty or presencePenalty here:
    // gemini-3.5-flash-lite rejects both parameters.
    maxRetries: 0,
  });

  return normalizeAuditResult(object, input.candidateRoles);
}
