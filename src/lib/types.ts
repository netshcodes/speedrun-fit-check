import { z } from "zod";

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
  company: z.string(),
  title: z.string(),
  url: z.url(),
  descriptionText: z.string(),
  location: z.string().optional(),
  compensation: z.string().optional(),
  postedAt: z.string().optional(),
});
export type JobPosting = z.infer<typeof JobPostingSchema>;

export const SpeedrunRoleSchema = z.object({
  id: z.string(),
  title: z.string(),
  company: z.string(),
  url: z.url(),
  location: z.string().optional(),
  compBand: z.string().optional(),
  description: z.string().optional(),
});
export type SpeedrunRole = z.infer<typeof SpeedrunRoleSchema>;

export const MatchedSpeedrunRoleSchema = z.object({
  id: z.string(),
  title: z.string(),
  company: z.string(),
  url: z.url(),
  location: z.string().optional(),
  compBand: z.string().optional(),
  reason: z.string().optional(),
});
export type MatchedSpeedrunRole = z.infer<typeof MatchedSpeedrunRoleSchema>;

export const AuditResultSchema = z.object({
  verdict: VerdictSchema,
  greenFlags: z.array(z.string()).length(3),
  dealbreakerGaps: z.array(z.string()),
  proofOfWorkAngle: z.string(),
  closingTip: z.string(),
  matchedSpeedrunRoles: z.array(MatchedSpeedrunRoleSchema),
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

export const ByokProviderSchema = z.enum([
  "deepseek",
  "gemini",
  "openai",
  "anthropic",
]);
export type ByokProvider = z.infer<typeof ByokProviderSchema>;

export const RateLimitedErrorSchema = z.object({
  error: z.literal("RATE_LIMITED"),
  allowByok: z.literal(true),
});
export type RateLimitedError = z.infer<typeof RateLimitedErrorSchema>;

export const AuditApiResponseSchema = z.union([
  z.object({ result: AuditResultSchema }),
  RateLimitedErrorSchema,
]);
export type AuditApiResponse = z.infer<typeof AuditApiResponseSchema>;
