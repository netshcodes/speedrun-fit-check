import { z } from "zod";

/**
 * Shared domain contracts for Speedrun Fit Check.
 *
 * Every TypeScript type in this module is inferred from its Zod schema so
 * runtime validation and compile-time types cannot drift. Schemas are pure
 * and importable from both client and server code without side effects.
 */

export const VerdictSchema = z.enum(["Strong Fit", "Stretch", "Skip"]);
export type Verdict = z.infer<typeof VerdictSchema>;

export const JobSourceSchema = z.enum([
  "greenhouse",
  "lever",
  "ashby",
  "speedrun",
  "manual",
]);
export type JobSource = z.infer<typeof JobSourceSchema>;

export const JobPostingSchema = z.object({
  source: JobSourceSchema,
  company: z.string().min(1),
  title: z.string().min(1),
  url: z.url(),
  descriptionText: z.string(),
  location: z.string().optional(),
  compensation: z.string().optional(),
  postedAt: z.string().optional(),
});
export type JobPosting = z.infer<typeof JobPostingSchema>;

export const SpeedrunRoleSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  company: z.string().min(1),
  url: z.url(),
  location: z.string().optional(),
  compBand: z.string().optional(),
  description: z.string().optional(),
});
export type SpeedrunRole = z.infer<typeof SpeedrunRoleSchema>;

/** Lightweight role reference embedded in audit results for earned routing. */
export const SpeedrunRoleRefSchema = SpeedrunRoleSchema.pick({
  id: true,
  title: true,
  company: true,
  url: true,
  location: true,
  compBand: true,
});
export type SpeedrunRoleRef = z.infer<typeof SpeedrunRoleRefSchema>;

export const AuditResultSchema = z.object({
  verdict: VerdictSchema,
  greenFlags: z.array(z.string().min(1)).length(3),
  dealbreakerGaps: z.array(z.string()),
  proofOfWorkAngle: z.string(),
  closingTip: z.string(),
  matchedSpeedrunRoles: z.array(SpeedrunRoleRefSchema),
});
export type AuditResult = z.infer<typeof AuditResultSchema>;

export const IngestJobResponseSchema = z.union([
  z.object({ job: JobPostingSchema }),
  z.object({
    fallbackRequired: z.literal(true),
    reason: z.string().optional(),
  }),
]);
export type IngestJobResponse = z.infer<typeof IngestJobResponseSchema>;

export const AuditRequestSchema = z.object({
  resumeText: z.string(),
  job: JobPostingSchema,
});
export type AuditRequest = z.infer<typeof AuditRequestSchema>;

export const AuditApiResponseSchema = z.union([
  z.object({
    result: AuditResultSchema,
    modelUsed: z.string().min(1).optional(),
  }),
  z.object({
    error: z.literal("RATE_LIMITED"),
    allowByok: z.literal(true),
  }),
]);
export type AuditApiResponse = z.infer<typeof AuditApiResponseSchema>;

export const ByokProviderSchema = z.enum([
  "deepseek",
  "gemini",
  "openai",
  "anthropic",
]);
export type ByokProvider = z.infer<typeof ByokProviderSchema>;
