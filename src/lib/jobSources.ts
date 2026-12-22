import type { JobSource } from "./types";

/** Human-readable labels for every job source the app can produce. */
export const JOB_SOURCE_LABELS: Record<JobSource, string> = {
  greenhouse: "Greenhouse",
  lever: "Lever",
  ashby: "Ashby",
  speedrun: "Speedrun",
  manual: "Manual paste",
};

/** Job URL sources that can be ingested automatically by `/api/ingest-job`. */
export const SUPPORTED_JOB_SOURCES: ReadonlyArray<JobSource> = [
  "greenhouse",
  "lever",
  "ashby",
  "speedrun",
];
