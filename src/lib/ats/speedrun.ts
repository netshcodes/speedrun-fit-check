import {
  SpeedrunRoleSchema,
  type JobPosting,
} from "@/lib/types";
import { getSpeedrunRoleById } from "@/lib/speedrun";
import {
  firstNonEmptyString,
  htmlToPlainText,
} from "./text";

const SPEEDRUN_HOSTS = new Set([
  "speedrun-talent-network.com",
  "www.speedrun-talent-network.com",
]);
const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

export interface SpeedrunJobRef {
  id: string;
  sourceUrl: string;
}

function safeDecode(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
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

export function parseSpeedrunUrl(
  input: string | URL,
): SpeedrunJobRef | null {
  let url: URL;
  try {
    url = typeof input === "string" ? new URL(input.trim()) : input;
  } catch {
    return null;
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!SPEEDRUN_HOSTS.has(url.hostname.toLowerCase())) return null;

  const segments = url.pathname
    .split("/")
    .filter(Boolean)
    .map(safeDecode);
  if (segments.length < 2) return null;

  const [rolesSegment, id] = segments;
  if (rolesSegment !== "roles" || !id) return null;
  if (!IDENTIFIER_PATTERN.test(id)) return null;

  return { id, sourceUrl: url.toString() };
}

export function mapSpeedrunRole(
  role: unknown,
  ref: SpeedrunJobRef,
): JobPosting {
  const parsed = SpeedrunRoleSchema.safeParse(role);
  if (!parsed.success) {
    throw new Error("Speedrun role data is invalid.");
  }
  const data = parsed.data;

  const title = firstNonEmptyString(data.title);
  if (!title) {
    throw new Error("Speedrun role is missing a title.");
  }

  const company = firstNonEmptyString(data.company);
  if (!company) {
    throw new Error("Speedrun role is missing a company.");
  }

  const url =
    absoluteHttpUrl(data.url) ??
    absoluteHttpUrl(ref.sourceUrl) ??
    `https://speedrun-talent-network.com/roles/${encodeURIComponent(ref.id)}`;

  const descriptionSource = firstNonEmptyString(data.description) ?? "";
  const descriptionText = descriptionSource
    ? htmlToPlainText(descriptionSource)
    : "";

  const job: JobPosting = {
    source: "speedrun",
    company,
    title,
    url,
    descriptionText,
  };

  const location = firstNonEmptyString(data.location);
  if (location) job.location = location;

  const compensation = firstNonEmptyString(data.compBand);
  if (compensation) job.compensation = compensation;

  return job;
}

export async function fetchSpeedrunJob(
  input: SpeedrunJobRef | string,
): Promise<JobPosting> {
  const ref = typeof input === "string" ? parseSpeedrunUrl(input) : input;
  if (!ref) {
    throw new Error("Unsupported Speedrun job URL.");
  }

  const role = await getSpeedrunRoleById(ref.id);
  if (!role) {
    throw new Error(`Speedrun role ${ref.id} was not found.`);
  }

  return mapSpeedrunRole(role, ref);
}
