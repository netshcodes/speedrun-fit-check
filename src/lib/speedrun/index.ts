import { z } from "zod";
import { SpeedrunRoleSchema, type SpeedrunRole } from "@/lib/types";
import snapshotData from "@/data/speedrun-snapshot.json";

const CACHE_TTL_MS = 15 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5000;
const API_URL_ENV_VAR = "SPEEDRUN_TALENT_API_URL";

const RolesListSchema = z.array(SpeedrunRoleSchema).min(1);

const RolesPayloadSchema = z.union([
  RolesListSchema,
  z.object({ roles: RolesListSchema }),
  z.object({ data: RolesListSchema }),
  z.object({ results: RolesListSchema }),
]);

const SnapshotSchema = z.array(SpeedrunRoleSchema).min(1);

interface LiveCacheEntry {
  url: string;
  roles: SpeedrunRole[];
  expiresAt: number;
}

let liveCache: LiveCacheEntry | null = null;
let inFlight: { url: string; promise: Promise<SpeedrunRole[]> } | null = null;

function copyRoles(roles: SpeedrunRole[]): SpeedrunRole[] {
  return roles.map((role) => ({ ...role }));
}

function configuredApiUrl(): string | null {
  const raw = process.env[API_URL_ENV_VAR];
  if (typeof raw !== "string" || raw.trim() === "") return null;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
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

function parseLivePayload(payload: unknown): SpeedrunRole[] | null {
  const parsed = RolesPayloadSchema.safeParse(payload);
  if (!parsed.success) return null;

  const data = parsed.data;
  if (Array.isArray(data)) return data;
  if ("roles" in data) return data.roles;
  if ("data" in data) return data.data;
  return data.results;
}

async function fetchLiveRoles(url: string): Promise<SpeedrunRole[]> {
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

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Speedrun talent API returned invalid JSON.");
  }

  const roles = parseLivePayload(payload);
  if (!roles) {
    throw new Error("Speedrun talent API returned invalid role data.");
  }
  return roles;
}

/**
 * Returns validated Speedrun Talent Network roles.
 *
 * When `SPEEDRUN_TALENT_API_URL` is set, attempts a live fetch with a 5s
 * timeout, caches successful results for 15 minutes, and deduplicates
 * concurrent requests. Any failure — or an unconfigured source — falls back
 * to the committed snapshot in `src/data/speedrun-snapshot.json`. Never throws.
 */
export async function getSpeedrunRoles(): Promise<SpeedrunRole[]> {
  try {
    const apiUrl = configuredApiUrl();
    if (!apiUrl) return loadSnapshot();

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

/**
 * Looks up a single Speedrun Talent Network role by id via the shared loader,
 * inheriting its live cache, in-flight deduping, timeout, and snapshot
 * fallback. Returns `null` when the role is absent or the loader fails; never
 * throws or fabricates roles.
 */
export async function getSpeedrunRoleById(
  id: string,
): Promise<SpeedrunRole | null> {
  try {
    if (typeof id !== "string") return null;
    const trimmed = id.trim();
    if (!trimmed) return null;

    const roles = await getSpeedrunRoles();
    const role = roles.find((candidate) => candidate.id === trimmed);
    return role ? { ...role } : null;
  } catch {
    return null;
  }
}
