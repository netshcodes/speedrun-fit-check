import type { JobPosting } from "@/lib/types";
import {
  firstNonEmptyString,
  htmlToPlainText,
  normalizeWhitespace,
} from "./text";

const LEVER_HOSTS = new Set(["jobs.lever.co"]);
const LEVER_API_BASE = "https://api.lever.co/v0/postings/";
const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const FETCH_TIMEOUT_MS = 5000;

export interface LeverJobRef {
  company: string;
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

export function parseLeverUrl(input: string | URL): LeverJobRef | null {
  let url: URL;
  try {
    url = typeof input === "string" ? new URL(input.trim()) : input;
  } catch {
    return null;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!LEVER_HOSTS.has(url.hostname.toLowerCase())) return null;

  const segments = url.pathname
    .split("/")
    .filter(Boolean)
    .map(safeDecode);
  if (segments.length < 2) return null;

  const [company, jobId] = segments;
  if (!company || !jobId) return null;
  if (!IDENTIFIER_PATTERN.test(company) || !IDENTIFIER_PATTERN.test(jobId)) {
    return null;
  }

  return { company, jobId, sourceUrl: url.toString() };
}

const INTERVAL_LABELS: Record<string, string> = {
  "per-year-salary": "per year",
  "per-month-salary": "per month",
  "per-hour-wage": "per hour",
  "per-year": "per year",
  year: "per year",
  yearly: "per year",
  annual: "per year",
  "per-month": "per month",
  month: "per month",
  monthly: "per month",
  "per-hour": "per hour",
  hour: "per hour",
  hourly: "per hour",
};

const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  JPY: "¥",
  CAD: "CA$",
  AUD: "A$",
};

function formatSalaryRange(range: Record<string, unknown>): string | undefined {
  const min = typeof range.min === "number" ? range.min : undefined;
  const max = typeof range.max === "number" ? range.max : undefined;
  if (min === undefined && max === undefined) return undefined;

  const format = (value: number) =>
    value.toLocaleString("en-US", { maximumFractionDigits: 0 });
  const currency = firstNonEmptyString(range.currency);
  const prefix = currency
    ? (CURRENCY_SYMBOLS[currency.toUpperCase()] ?? `${currency} `)
    : "";

  let amount: string;
  if (min !== undefined && max !== undefined) {
    amount = min === max ? `${prefix}${format(min)}` : `${prefix}${format(min)}–${format(max)}`;
  } else if (min !== undefined) {
    amount = `${prefix}${format(min)}+`;
  } else {
    amount = `Up to ${prefix}${format(max as number)}`;
  }

  const interval = firstNonEmptyString(range.interval);
  const intervalLabel = interval
    ? INTERVAL_LABELS[interval.toLowerCase()] ?? interval.replace(/-/g, " ")
    : undefined;

  return intervalLabel ? `${amount} ${intervalLabel}` : amount;
}

function extractCompensation(
  payload: Record<string, unknown>,
): string | undefined {
  const direct = firstNonEmptyString(
    payload.compensation,
    payload.salaryDescription,
  );
  if (direct) return direct;

  const range = payload.salaryRange ?? payload.salary_range;
  if (typeof range === "string") return firstNonEmptyString(range);
  if (isRecord(range)) return formatSalaryRange(range);
  return undefined;
}

function formatDate(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    const millis = value < 1e12 ? value * 1000 : value;
    const date = new Date(millis);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }
  return firstNonEmptyString(value);
}

function firstPostedDate(...values: unknown[]): string | undefined {
  for (const value of values) {
    const formatted = formatDate(value);
    if (formatted) return formatted;
  }
  return undefined;
}

export function mapLeverJob(
  payload: unknown,
  ref: LeverJobRef,
): JobPosting {
  if (!isRecord(payload)) {
    throw new Error("Lever API returned an unexpected payload.");
  }

  const title = firstNonEmptyString(payload.text, payload.title);
  if (!title) {
    throw new Error("Lever job is missing a title.");
  }

  const company = ref.company;
  const url =
    absoluteHttpUrl(payload.hostedUrl) ??
    `https://jobs.lever.co/${encodeURIComponent(ref.company)}/${encodeURIComponent(ref.jobId)}`;

  const sections: string[] = [];
  const descriptionHtml = firstNonEmptyString(payload.description);
  if (descriptionHtml) {
    const text = htmlToPlainText(descriptionHtml);
    if (text) sections.push(text);
  } else {
    const descriptionPlain = firstNonEmptyString(
      payload.descriptionPlain,
      payload.description_plain,
    );
    if (descriptionPlain) sections.push(normalizeWhitespace(descriptionPlain));
  }

  if (Array.isArray(payload.lists)) {
    for (const list of payload.lists) {
      if (!isRecord(list)) continue;
      const heading = firstNonEmptyString(list.text, list.title);
      const contentSource = firstNonEmptyString(
        list.content,
        list.contentPlain,
        list.content_html,
      );
      const content = contentSource ? htmlToPlainText(contentSource) : "";
      if (heading && content) {
        sections.push(`${normalizeWhitespace(heading)}\n${content}`);
      } else if (heading) {
        sections.push(normalizeWhitespace(heading));
      } else if (content) {
        sections.push(content);
      }
    }
  }

  const additional = firstNonEmptyString(payload.additional);
  if (additional) {
    const text = htmlToPlainText(additional);
    if (text) sections.push(text);
  } else {
    const additionalPlain = firstNonEmptyString(payload.additionalPlain);
    if (additionalPlain) sections.push(normalizeWhitespace(additionalPlain));
  }

  const descriptionText = sections.join("\n\n");

  const job: JobPosting = {
    source: "lever",
    company,
    title,
    url,
    descriptionText,
  };

  const categories = isRecord(payload.categories) ? payload.categories : null;
  let location = firstNonEmptyString(categories?.location);
  if (!location && categories && Array.isArray(categories.allLocations)) {
    const locations = categories.allLocations
      .filter((value): value is string => typeof value === "string")
      .map((value) => value.trim())
      .filter(Boolean);
    if (locations.length > 0) {
      location = Array.from(new Set(locations)).join(", ");
    }
  }
  if (location) job.location = location;

  const compensation = extractCompensation(payload);
  if (compensation) job.compensation = compensation;

  const postedAt = firstPostedDate(
    payload.createdAt,
    payload.created_at,
    payload.updatedAt,
    payload.updated_at,
  );
  if (postedAt) job.postedAt = postedAt;

  return job;
}

export async function fetchLeverJob(
  input: LeverJobRef | string,
): Promise<JobPosting> {
  const ref = typeof input === "string" ? parseLeverUrl(input) : input;
  if (!ref) {
    throw new Error("Unsupported Lever job URL.");
  }

  const endpoint = `${LEVER_API_BASE}${encodeURIComponent(ref.company)}/${encodeURIComponent(ref.jobId)}`;
  const response = await fetch(endpoint, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Lever API request failed with HTTP ${response.status}.`);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Lever API returned invalid JSON.");
  }

  return mapLeverJob(payload, ref);
}
