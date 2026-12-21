import {
  JobPostingSchema,
  type IngestJobResponse,
  type JobPosting,
} from "@/lib/types";
import { fetchGreenhouseJob, parseGreenhouseUrl } from "./greenhouse";
import { fetchLeverJob, parseLeverUrl } from "./lever";
import { fetchAshbyJob, parseAshbyUrl } from "./ashby";
import { fetchSpeedrunJob, parseSpeedrunUrl } from "./speedrun";

export {
  fetchAshbyJob,
  mapAshbyJob,
  parseAshbyUrl,
  type AshbyJobRef,
} from "./ashby";
export {
  fetchGreenhouseJob,
  mapGreenhouseJob,
  parseGreenhouseUrl,
  type GreenhouseJobRef,
} from "./greenhouse";
export {
  fetchLeverJob,
  mapLeverJob,
  parseLeverUrl,
  type LeverJobRef,
} from "./lever";
export {
  fetchSpeedrunJob,
  mapSpeedrunRole,
  parseSpeedrunUrl,
  type SpeedrunJobRef,
} from "./speedrun";

function fallback(reason: string): IngestJobResponse {
  return { fallbackRequired: true, reason };
}

function errorReason(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      return "Timed out while fetching the job posting.";
    }
    if (error.message) return error.message;
  }
  return "Unable to fetch the job posting.";
}

function validateJob(job: JobPosting): IngestJobResponse {
  const parsed = JobPostingSchema.safeParse(job);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const detail = issue
      ? `${issue.path.join(".") || "job"} ${issue.message}`
      : "invalid posting";
    return fallback(`Could not normalize job posting: ${detail}.`);
  }
  return { job: parsed.data };
}

export async function ingestJobFromUrl(
  input: string,
): Promise<IngestJobResponse> {
  try {
    if (typeof input !== "string" || input.trim() === "") {
      return fallback("Invalid job URL.");
    }

    let url: URL;
    try {
      url = new URL(input.trim());
    } catch {
      return fallback("Invalid job URL.");
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return fallback("Job URL must use http or https.");
    }

    const greenhouseRef = parseGreenhouseUrl(url);
    if (greenhouseRef) {
      return validateJob(await fetchGreenhouseJob(greenhouseRef));
    }

    const leverRef = parseLeverUrl(url);
    if (leverRef) {
      return validateJob(await fetchLeverJob(leverRef));
    }

    const ashbyRef = parseAshbyUrl(url);
    if (ashbyRef) {
      return validateJob(await fetchAshbyJob(ashbyRef));
    }

    const speedrunRef = parseSpeedrunUrl(url);
    if (speedrunRef) {
      return validateJob(await fetchSpeedrunJob(speedrunRef));
    }

    return fallback(
      "Unsupported job URL. Paste the job description instead.",
    );
  } catch (error) {
    return fallback(errorReason(error));
  }
}
