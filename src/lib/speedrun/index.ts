import { z } from "zod";
import { SpeedrunRoleSchema, type SpeedrunRole } from "@/lib/types";
import snapshotData from "@/data/speedrun-snapshot.json";

const CACHE_TTL_MS = 15 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;
const API_URL_ENV_VAR = "SPEEDRUN_TALENT_API_URL";
const DEFAULT_API_URL =
  "https://speedrun-talent-network.com/api/v1/jobs?scope=speedrun";
const MAX_PAGES = 10;

const SnapshotSchema = z.array(SpeedrunRoleSchema).min(1);

/**
 * Raw job shape returned by the Speedrun Talent Network REST API
 * (`GET /api/v1/jobs`), plus the canonical `SpeedrunRole` fields for legacy
 * payloads.
 */
const LiveJobSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  company: z.string().min(1),
  url: z.url(),
  status: z.string().nullish(),
  location: z.string().nullish(),
  compBand: z.string().nullish(),
  comp_summary: z.string().nullish(),
  comp_min: z.number().nullish(),
  comp_max: z.number().nullish(),
  comp_currency: z.string().nullish(),
  description: z.string().nullish(),
  description_text: z.string().nullish(),
});

const JobsPageSchema = z.object({
  jobs: z.array(z.unknown()),
  has_more: z.boolean().optional(),
  next_cursor: z.string().nullable().optional(),
});

interface LiveCacheEntry {
  url: string;
  roles: SpeedrunRole[];
  expiresAt: number;
}

let liveCache: LiveCacheEntry | null = null;
let inFlight: { url: string; promise: Promise<SpeedrunRole[]> } | null = null;
const detailCache = new Map<
  string,
  { role: SpeedrunRole; expiresAt: number }
>();
const detailInFlight = new Map<string, Promise<SpeedrunRole | null>>();

function copyRoles(roles: SpeedrunRole[]): SpeedrunRole[] {
  return roles.map((role) => ({ ...role }));
}

function configuredApiUrl(): string {
  const raw = process.env[API_URL_ENV_VAR];
  if (typeof raw === "string" && raw.trim() !== "") {
    try {
      const url = new URL(raw.trim());
      if (url.protocol === "http:" || url.protocol === "https:") {
        return url.toString();
      }
    } catch {
      // Fall through to the default endpoint below.
    }
  }
  return DEFAULT_API_URL;
}

function loadSnapshot(): SpeedrunRole[] {
  try {
    const parsed = SnapshotSchema.safeParse(snapshotData);
    if (parsed.success) return copyRoles(parsed.data);
  } catch {
    // Fall through to the empty fallback below.
  }
  return [];
}

function formatCompBand(job: z.infer<typeof LiveJobSchema>): string | undefined {
  const summary = job.compBand ?? job.comp_summary;
  if (typeof summary === "string" && summary.trim() !== "") {
    return summary.trim();
  }

  const { comp_min: min, comp_max: max } = job;
  if (min == null && max == null) return undefined;

  const currency = job.comp_currency?.trim() || "USD";
  const prefix = currency === "USD" ? "$" : `${currency} `;
  const format = (value: number) =>
    value >= 1000 ? `${prefix}${Math.round(value / 1000)}k` : `${prefix}${value}`;

  if (min != null && max != null) return `${format(min)}–${format(max)}`;
  if (min != null) return `From ${format(min)}`;
  if (max != null) return `Up to ${format(max)}`;
  return undefined;
}

function toSpeedrunRole(raw: unknown): SpeedrunRole | null {
  const parsed = LiveJobSchema.safeParse(raw);
  if (!parsed.success) return null;
  const job = parsed.data;

  const status = job.status?.trim().toLowerCase();
  if (status && status !== "open") return null;

  const candidate: SpeedrunRole = {
    id: job.id.trim(),
    title: job.title.trim(),
    company: job.company.trim(),
    url: job.url,
  };

  const location = job.location?.trim();
  if (location) candidate.location = location;

  const compBand = formatCompBand(job);
  if (compBand) candidate.compBand = compBand;

  const description = (job.description_text ?? job.description)?.trim();
  if (description) candidate.description = description;

  const validated = SpeedrunRoleSchema.safeParse(candidate);
  return validated.success ? validated.data : null;
}

function dedupeRoles(roles: SpeedrunRole[]): SpeedrunRole[] {
  const seen = new Set<string>();
  const unique: SpeedrunRole[] = [];
  for (const role of roles) {
    if (seen.has(role.id)) continue;
    seen.add(role.id);
    unique.push(role);
  }
  return unique;
}

function mapRoles(rawJobs: unknown[]): SpeedrunRole[] {
  const roles: SpeedrunRole[] = [];
  for (const raw of rawJobs) {
    const role = toSpeedrunRole(raw);
    if (role) roles.push(role);
  }
  return dedupeRoles(roles);
}

function collectRoles(payload: unknown): SpeedrunRole[] | null {
  if (Array.isArray(payload)) {
    const roles = mapRoles(payload);
    return roles.length > 0 ? roles : null;
  }
  if (typeof payload === "object" && payload !== null) {
    const record = payload as Record<string, unknown>;
    for (const key of ["jobs", "roles", "data", "results"]) {
      const value = record[key];
      if (Array.isArray(value)) {
        const roles = mapRoles(value);
        return roles.length > 0 ? roles : null;
      }
    }
  }
  return null;
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(
      `Speedrun talent API request failed with HTTP ${response.status}.`,
    );
  }

  try {
    return await response.json();
  } catch {
    throw new Error("Speedrun talent API returned invalid JSON.");
  }
}

function withCursor(url: string, cursor: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set("cursor", cursor);
  return parsed.toString();
}

async function fetchLiveRoles(url: string): Promise<SpeedrunRole[]> {
  const first = await fetchJson(url);
  const firstPage = JobsPageSchema.safeParse(first);

  if (firstPage.success) {
    const roles = mapRoles(firstPage.data.jobs);
    let cursor = firstPage.data.has_more
      ? (firstPage.data.next_cursor ?? null)
      : null;
    let pageCount = 1;

    while (cursor && pageCount < MAX_PAGES) {
      const next = await fetchJson(withCursor(url, cursor));
      const nextPage = JobsPageSchema.safeParse(next);
      if (!nextPage.success) {
        throw new Error("Speedrun talent API returned invalid role data.");
      }
      roles.push(...mapRoles(nextPage.data.jobs));
      cursor = nextPage.data.has_more
        ? (nextPage.data.next_cursor ?? null)
        : null;
      pageCount += 1;
    }

    const deduped = dedupeRoles(roles);
    if (deduped.length === 0) {
      throw new Error("Speedrun talent API returned no roles.");
    }
    return deduped;
  }

  const roles = collectRoles(first);
  if (!roles) {
    throw new Error("Speedrun talent API returned invalid role data.");
  }
  return roles;
}

/**
 * Returns validated Speedrun Talent Network roles.
 *
 * Fetches the live jobs API (`SPEEDRUN_TALENT_API_URL`, defaulting to the
 * Speedrun-scoped jobs endpoint) with a 5s timeout per page, walking
 * pagination via cursors, caching successful results for 15 minutes, and
 * deduplicating concurrent requests. Any failure falls back to the committed
 * snapshot in `src/data/speedrun-snapshot.json`. Never throws.
 */
export async function getSpeedrunRoles(): Promise<SpeedrunRole[]> {
  try {
    const apiUrl = configuredApiUrl();
    const now = Date.now();
    if (liveCache && liveCache.url === apiUrl && liveCache.expiresAt > now) {
      return copyRoles(liveCache.roles);
    }

    if (inFlight && inFlight.url === apiUrl) {
      try {
        return copyRoles(await inFlight.promise);
      } catch {
        return loadSnapshot();
      }
    }

    const promise = fetchLiveRoles(apiUrl).then((roles) => {
      liveCache = {
        url: apiUrl,
        roles,
        expiresAt: Date.now() + CACHE_TTL_MS,
      };
      return roles;
    });
    inFlight = { url: apiUrl, promise };

    try {
      return copyRoles(await promise);
    } catch {
      return loadSnapshot();
    } finally {
      if (inFlight?.promise === promise) inFlight = null;
    }
  } catch {
    return loadSnapshot();
  }
}

function jobDetailUrl(id: string): string | null {
  try {
    const url = new URL(configuredApiUrl());
    const marker = "/api/v1/jobs";
    const index = url.pathname.indexOf(marker);
    if (index === -1) return null;
    url.pathname = `${url.pathname.slice(0, index)}${marker}/${encodeURIComponent(id)}`;
    url.search = "";
    return url.toString();
  } catch {
    return null;
  }
}

async function fetchRoleDetail(id: string): Promise<SpeedrunRole | null> {
  const url = jobDetailUrl(id);
  if (!url) return null;

  const cached = detailCache.get(id);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.role };
  }

  const pending = detailInFlight.get(id);
  if (pending) return pending;

  const promise = (async () => {
    try {
      const payload = await fetchJson(url);
      const raw =
        typeof payload === "object" &&
        payload !== null &&
        "job" in payload
          ? (payload as { job: unknown }).job
          : payload;
      const role = toSpeedrunRole(raw);
      if (role) {
        detailCache.set(id, {
          role,
          expiresAt: Date.now() + CACHE_TTL_MS,
        });
        return role;
      }
      return null;
    } catch {
      return null;
    } finally {
      detailInFlight.delete(id);
    }
  })();
  detailInFlight.set(id, promise);

  const role = await promise;
  return role ? { ...role } : null;
}

function mergeRoleDetail(
  role: SpeedrunRole,
  detail: SpeedrunRole | null,
): SpeedrunRole {
  if (!detail) return { ...role };
  return {
    ...role,
    ...detail,
    id: role.id,
    url: role.url,
  };
}

/**
 * Fills in missing role descriptions (for example, list API payloads omit
 * them) by fetching each role's detail endpoint. Failures keep the base role.
 */
export async function enrichSpeedrunRoles(
  roles: SpeedrunRole[],
): Promise<SpeedrunRole[]> {
  return Promise.all(
    roles.map(async (role) => {
      if (role.description) return { ...role };
      const detail = await fetchRoleDetail(role.id);
      return mergeRoleDetail(role, detail);
    }),
  );
}

function roleSlug(role: SpeedrunRole): string | null {
  try {
    const segments = new URL(role.url).pathname
      .split("/")
      .filter(Boolean)
      .map((segment) => {
        try {
          return decodeURIComponent(segment);
        } catch {
          return segment;
        }
      });
    return segments.length > 0 ? (segments[segments.length - 1] ?? null) : null;
  } catch {
    return null;
  }
}

function matchesRoleIdentifier(role: SpeedrunRole, identifier: string): boolean {
  const needle = identifier.trim().toLowerCase();
  if (!needle) return false;

  const id = role.id.toLowerCase();
  if (id === needle) return true;
  if (needle.length >= 4 && id.startsWith(needle)) return true;

  const slug = roleSlug(role)?.toLowerCase();
  if (!slug) return false;
  if (slug === needle) return true;
  return needle.length >= 4 && slug.endsWith(`-${needle}`);
}

/**
 * Looks up a single Speedrun Talent Network role by id (full UUID, id prefix,
 * or canonical job slug) via the shared loader, inheriting its live cache,
 * in-flight deduping, timeout, and snapshot fallback. Returns `null` when the
 * role is absent or the loader fails; never throws or fabricates roles.
 */
export async function getSpeedrunRoleById(
  id: string,
): Promise<SpeedrunRole | null> {
  try {
    if (typeof id !== "string") return null;
    const trimmed = id.trim();
    if (!trimmed) return null;

    const roles = await getSpeedrunRoles();
    const role = roles.find((candidate) =>
      matchesRoleIdentifier(candidate, trimmed),
    );
    if (!role) {
      return fetchRoleDetail(trimmed);
    }
    if (role.description) return { ...role };
    const detail = await fetchRoleDetail(role.id);
    return mergeRoleDetail(role, detail);
  } catch {
    return null;
  }
}
