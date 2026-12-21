import type { JobPosting } from "@/lib/types";
import {
  firstNonEmptyString,
  htmlToPlainText,
} from "./text";

const ASHBY_HOSTS = new Set(["jobs.ashbyhq.com"]);
const ASHBY_API_BASE = "https://api.ashbyhq.com/posting-api/job-board/";
const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const FETCH_TIMEOUT_MS = 5000;

export interface AshbyJobRef {
  board: string;
  jobId: string;
  sourceUrl: string;
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function absoluteHttpUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || !value.trim()) return undefined;
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // Fall through to undefined.
  }
  return undefined;
}

export function parseAshbyUrl(input: string | URL): AshbyJobRef | null {
  let url: URL;
  try {
    url = typeof input === "string" ? new URL(input.trim()) : input;
  } catch {
    return null;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!ASHBY_HOSTS.has(url.hostname.toLowerCase())) return null;

  const segments = url.pathname
    .split("/")
    .filter(Boolean)
    .map(safeDecode);
  if (segments.length < 2) return null;

  const [board, jobId] = segments;
  if (!board || !jobId) return null;
  if (!IDENTIFIER_PATTERN.test(board) || !IDENTIFIER_PATTERN.test(jobId)) {
    return null;
  }

  return { board, jobId, sourceUrl: url.toString() };
}

function formatCompensationComponent(
  component: Record<string, unknown>,
): string | undefined {
  const min =
    typeof component.minValue === "number" ? component.minValue : undefined;
  const max =
    typeof component.maxValue === "number" ? component.maxValue : undefined;
  if (min === undefined && max === undefined) return undefined;

  const format = (value: number) =>
    value.toLocaleString("en-US", { maximumFractionDigits: 0 });
  const currency = firstNonEmptyString(component.currencyCode, component.currency);
  const prefix = currency ? `${currency} ` : "";

  let amount: string;
  if (min !== undefined && max !== undefined) {
    amount = min === max ? `${prefix}${format(min)}` : `${prefix}${format(min)}–${format(max)}`;
  } else if (min !== undefined) {
    amount = `${prefix}${format(min)}+`;
  } else {
    amount = `Up to ${prefix}${format(max as number)}`;
  }

  const type = firstNonEmptyString(component.compensationType);
  const interval = firstNonEmptyString(component.interval);
  const suffix = [type, interval?.toLowerCase()].filter(Boolean).join(", ");
  return suffix ? `${amount} (${suffix})` : amount;
}

function extractCompensation(
  job: Record<string, unknown>,
): string | undefined {
  const compensation = job.compensation;
  if (typeof compensation === "string") {
    return firstNonEmptyString(compensation);
  }

  if (isRecord(compensation)) {
    const summary = firstNonEmptyString(
      compensation.compensationTierSummary,
      compensation.tierSummary,
      compensation.summary,
      compensation.description,
    );
    if (summary) return summary;

    if (Array.isArray(compensation.compensationTiers)) {
      const summaries: string[] = [];
      for (const tier of compensation.compensationTiers) {
        if (!isRecord(tier)) continue;
        const tierSummary = firstNonEmptyString(
          tier.compensationTierSummary,
          tier.tierSummary,
          tier.summary,
        );
        if (tierSummary) {
          summaries.push(tierSummary);
          continue;
        }
        if (!Array.isArray(tier.components)) continue;
        for (const component of tier.components) {
          if (!isRecord(component)) continue;
          const componentSummary =
            firstNonEmptyString(component.summary) ??
            formatCompensationComponent(component);
          if (componentSummary) summaries.push(componentSummary);
        }
      }
      if (summaries.length > 0) {
        return Array.from(new Set(summaries)).join("; ");
      }
    }
  }

  return firstNonEmptyString(
    job.compensationTierSummary,
    job.compensationSummary,
    job.salaryRange,
    job.salaryDescription,
  );
}

function extractLocation(job: Record<string, unknown>): string | undefined {
  const primary = firstNonEmptyString(job.location);
  if (primary) return primary;

  if (Array.isArray(job.secondaryLocations)) {
    const locations = job.secondaryLocations
      .map((value) => {
        if (typeof value === "string") return value.trim();
        if (isRecord(value)) return firstNonEmptyString(value.location);
        return undefined;
      })
      .filter((value): value is string => Boolean(value));
    if (locations.length > 0) {
      return Array.from(new Set(locations)).join(", ");
    }
  }

  if (job.isRemote === true) return "Remote";
  return undefined;
}

export function mapAshbyJob(
  payload: unknown,
  ref: AshbyJobRef,
): JobPosting {
  if (!isRecord(payload)) {
    throw new Error("Ashby API returned an unexpected payload.");
  }

  const jobs = payload.jobs;
  if (!Array.isArray(jobs)) {
    throw new Error("Ashby API response is missing a jobs list.");
  }

  const findJob = (caseInsensitive: boolean) =>
    jobs.find((candidate) => {
      if (!isRecord(candidate)) return false;
      const candidateId = firstNonEmptyString(candidate.id, candidate.jobId);
      if (!candidateId) return false;
      return caseInsensitive
        ? candidateId.toLowerCase() === ref.jobId.toLowerCase()
        : candidateId === ref.jobId;
    });

  const job = findJob(false) ?? findJob(true);
  if (!isRecord(job)) {
    throw new Error(`Ashby job ${ref.jobId} was not found.`);
  }

  const title = firstNonEmptyString(job.title);
  if (!title) {
    throw new Error("Ashby job is missing a title.");
  }

  const company =
    firstNonEmptyString(job.companyName, job.company) ?? ref.board;
  const url =
    absoluteHttpUrl(job.jobUrl) ??
    `https://jobs.ashbyhq.com/${encodeURIComponent(ref.board)}/${encodeURIComponent(ref.jobId)}`;

  const descriptionHtml = firstNonEmptyString(
    job.descriptionHtml,
    job.description_html,
  );
  let descriptionText = descriptionHtml ? htmlToPlainText(descriptionHtml) : "";
  if (!descriptionText) {
    const descriptionPlain = firstNonEmptyString(
      job.descriptionPlain,
      job.description_plain,
      job.description,
    );
    if (descriptionPlain) descriptionText = htmlToPlainText(descriptionPlain);
  }

  const posting: JobPosting = {
    source: "ashby",
    company,
    title,
    url,
    descriptionText,
  };

  const location = extractLocation(job);
  if (location) posting.location = location;

  const compensation = extractCompensation(job);
  if (compensation) posting.compensation = compensation;

  const postedAt = firstNonEmptyString(
    job.publishedAt,
    job.published_at,
    job.updatedAt,
    job.updated_at,
  );
  if (postedAt) posting.postedAt = postedAt;

  return posting;
}

export async function fetchAshbyJob(
  input: AshbyJobRef | string,
): Promise<JobPosting> {
  const ref = typeof input === "string" ? parseAshbyUrl(input) : input;
  if (!ref) {
    throw new Error("Unsupported Ashby job URL.");
  }

  const endpoint = `${ASHBY_API_BASE}${encodeURIComponent(ref.board)}?includeCompensation=true`;
  const response = await fetch(endpoint, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Ashby API request failed with HTTP ${response.status}.`);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Ashby API returned invalid JSON.");
  }

  return mapAshbyJob(payload, ref);
}
