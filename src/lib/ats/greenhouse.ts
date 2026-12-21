import type { JobPosting } from "@/lib/types";
import {
  firstNonEmptyString,
  htmlToPlainText,
} from "./text";

const GREENHOUSE_HOSTS = new Set([
  "boards.greenhouse.io",
  "job-boards.greenhouse.io",
]);
const GREENHOUSE_API_BASE = "https://boards-api.greenhouse.io/v1/boards/";
const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const FETCH_TIMEOUT_MS = 5000;

export interface GreenhouseJobRef {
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

export function parseGreenhouseUrl(
  input: string | URL,
): GreenhouseJobRef | null {
  let url: URL;
  try {
    url = typeof input === "string" ? new URL(input.trim()) : input;
  } catch {
    return null;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!GREENHOUSE_HOSTS.has(url.hostname.toLowerCase())) return null;

  const segments = url.pathname
    .split("/")
    .filter(Boolean)
    .map(safeDecode);
  if (segments.length < 3) return null;

  const [board, jobsSegment, jobId] = segments;
  if (!board || !jobId || jobsSegment !== "jobs") return null;
  if (!IDENTIFIER_PATTERN.test(board) || !IDENTIFIER_PATTERN.test(jobId)) {
    return null;
  }

  return { board, jobId, sourceUrl: url.toString() };
}

function extractLocation(value: unknown): string | undefined {
  if (typeof value === "string") return firstNonEmptyString(value);
  if (isRecord(value)) return firstNonEmptyString(value.name);
  return undefined;
}

function formatPayRange(range: Record<string, unknown>): string | undefined {
  const min =
    typeof range.min_cents === "number"
      ? range.min_cents / 100
      : typeof range.min === "number"
        ? range.min
        : undefined;
  const max =
    typeof range.max_cents === "number"
      ? range.max_cents / 100
      : typeof range.max === "number"
        ? range.max
        : undefined;
  if (min === undefined && max === undefined) return undefined;

  const currency = firstNonEmptyString(range.currency_type, range.currency);
  const format = (value: number) =>
    value.toLocaleString("en-US", { maximumFractionDigits: 0 });

  let amount: string;
  if (min !== undefined && max !== undefined) {
    amount = min === max ? format(min) : `${format(min)}–${format(max)}`;
  } else if (min !== undefined) {
    amount = `${format(min)}+`;
  } else {
    amount = `Up to ${format(max as number)}`;
  }
  return currency ? `${currency} ${amount}` : amount;
}

function extractCompensation(
  payload: Record<string, unknown>,
): string | undefined {
  const direct = firstNonEmptyString(
    payload.compensation,
    payload.salary_range,
    payload.salaryRange,
  );
  if (direct) return direct;

  if (Array.isArray(payload.pay_input_ranges)) {
    for (const range of payload.pay_input_ranges) {
      if (!isRecord(range)) continue;
      const formatted = formatPayRange(range);
      if (formatted) return formatted;
    }
  }

  if (Array.isArray(payload.metadata)) {
    for (const item of payload.metadata) {
      if (!isRecord(item)) continue;
      const name = firstNonEmptyString(item.name);
      if (!name || !/salary|compensation|pay|range/i.test(name)) continue;
      const value = firstNonEmptyString(item.value);
      if (value) return value;
    }
  }

  return undefined;
}

export function mapGreenhouseJob(
  payload: unknown,
  ref: GreenhouseJobRef,
): JobPosting {
  if (!isRecord(payload)) {
    throw new Error("Greenhouse API returned an unexpected payload.");
  }

  const title = firstNonEmptyString(payload.title);
  if (!title) {
    throw new Error("Greenhouse job is missing a title.");
  }

  const company =
    firstNonEmptyString(payload.company_name, payload.company) ?? ref.board;
  const url =
    absoluteHttpUrl(payload.absolute_url) ??
    `https://boards.greenhouse.io/${encodeURIComponent(ref.board)}/jobs/${encodeURIComponent(ref.jobId)}`;
  const descriptionSource =
    firstNonEmptyString(payload.content, payload.content_plain) ?? "";
  const descriptionText = htmlToPlainText(descriptionSource);

  const job: JobPosting = {
    source: "greenhouse",
    company,
    title,
    url,
    descriptionText,
  };

  const location = extractLocation(payload.location);
  if (location) job.location = location;

  const compensation = extractCompensation(payload);
  if (compensation) job.compensation = compensation;

  const postedAt = firstNonEmptyString(
    payload.updated_at,
    payload.created_at,
    payload.posted_at,
  );
  if (postedAt) job.postedAt = postedAt;

  return job;
}

export async function fetchGreenhouseJob(
  input: GreenhouseJobRef | string,
): Promise<JobPosting> {
  const ref = typeof input === "string" ? parseGreenhouseUrl(input) : input;
  if (!ref) {
    throw new Error("Unsupported Greenhouse job URL.");
  }

  const endpoint = `${GREENHOUSE_API_BASE}${encodeURIComponent(ref.board)}/jobs/${encodeURIComponent(ref.jobId)}`;
  const response = await fetch(endpoint, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(
      `Greenhouse API request failed with HTTP ${response.status}.`,
    );
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Greenhouse API returned invalid JSON.");
  }

  return mapGreenhouseJob(payload, ref);
}
