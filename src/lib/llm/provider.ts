import { createAnthropic } from "@ai-sdk/anthropic";
import { createDeepSeek } from "@ai-sdk/deepseek";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";
import { ByokProviderSchema, type ByokProvider } from "@/lib/types";

/**
 * LLM provider resolution for Stage 2 (audit).
 *
 * Default path: free-tier Gemini 2.5 Flash (or DeepSeek if only
 * `DEEPSEEK_API_KEY` is configured). BYOK path: per-provider Vercel AI SDK
 * factories with low-cost default models. API keys are only kept in memory for
 * the in-flight request and are never logged or returned to callers.
 */

export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
export const DEFAULT_DEEPSEEK_MODEL = "deepseek-flash";

export const BYOK_DEFAULT_MODELS: Record<ByokProvider, string> = {
  deepseek: DEFAULT_DEEPSEEK_MODEL,
  gemini: DEFAULT_GEMINI_MODEL,
  openai: "gpt-4o-mini",
  anthropic: "claude-haiku-4-5",
};

export const BYOK_PROVIDER_HEADER = "x-byok-provider";
export const BYOK_API_KEY_HEADER = "x-byok-api-key";

export const DEFAULT_ENV_VARS = {
  gemini: "GOOGLE_GENERATIVE_AI_API_KEY",
  deepseek: "DEEPSEEK_API_KEY",
} as const;

export interface ByokCredentials {
  provider: ByokProvider;
  apiKey: string;
}

export interface ResolvedAuditModel {
  model: LanguageModel;
  provider: ByokProvider;
  modelId: string;
  isByok: boolean;
}

export class MissingDefaultCredentialsError extends Error {
  constructor() {
    super("No default LLM credentials are configured.");
    this.name = "MissingDefaultCredentialsError";
  }
}

export class ByokHeaderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ByokHeaderError";
  }
}

function nonEmptyEnv(name: string): string | null {
  const value = process.env[name];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function createProviderModel(
  provider: ByokProvider,
  modelId: string,
  apiKey: string,
): LanguageModel {
  switch (provider) {
    case "deepseek":
      return createDeepSeek({ apiKey })(modelId);
    case "gemini":
      return createGoogleGenerativeAI({ apiKey })(modelId);
    case "openai":
      return createOpenAI({ apiKey })(modelId);
    case "anthropic":
      return createAnthropic({ apiKey })(modelId);
  }
}

/**
 * Reads BYOK credentials from request headers.
 *
 * Returns `null` when neither header is present so the default provider can
 * be used. Throws `ByokHeaderError` (mapped to HTTP 400) when only one header
 * is present or the provider is not supported.
 */
export function parseByokHeaders(headers: Headers): ByokCredentials | null {
  const providerRaw = headers.get(BYOK_PROVIDER_HEADER);
  const apiKeyRaw = headers.get(BYOK_API_KEY_HEADER);

  if (providerRaw === null && apiKeyRaw === null) return null;

  const provider = providerRaw?.trim() ?? "";
  const apiKey = apiKeyRaw?.trim() ?? "";

  if (provider === "" || apiKey === "") {
    throw new ByokHeaderError(
      `Both ${BYOK_PROVIDER_HEADER} and ${BYOK_API_KEY_HEADER} headers are required for BYOK.`,
    );
  }

  const parsedProvider = ByokProviderSchema.safeParse(provider);
  if (!parsedProvider.success) {
    throw new ByokHeaderError(
      `Unsupported ${BYOK_PROVIDER_HEADER} value. Use one of: ${ByokProviderSchema.options.join(", ")}.`,
    );
  }

  return { provider: parsedProvider.data, apiKey };
}

/**
 * Resolves the language model for an audit request.
 *
 * BYOK takes precedence when credentials are supplied. Otherwise selects the
 * default free-tier provider from environment variables. Never includes keys
 * in errors.
 */
export function resolveAuditModel(
  byok: ByokCredentials | null = null,
): ResolvedAuditModel {
  if (byok) {
    const parsedProvider = ByokProviderSchema.safeParse(byok.provider);
    if (!parsedProvider.success || byok.apiKey.trim() === "") {
      throw new ByokHeaderError("Invalid BYOK credentials.");
    }
    const provider = parsedProvider.data;
    const modelId = BYOK_DEFAULT_MODELS[provider];
    return {
      model: createProviderModel(provider, modelId, byok.apiKey.trim()),
      provider,
      modelId,
      isByok: true,
    };
  }

  const googleKey = nonEmptyEnv(DEFAULT_ENV_VARS.gemini);
  if (googleKey) {
    return {
      model: createProviderModel("gemini", DEFAULT_GEMINI_MODEL, googleKey),
      provider: "gemini",
      modelId: DEFAULT_GEMINI_MODEL,
      isByok: false,
    };
  }

  const deepseekKey = nonEmptyEnv(DEFAULT_ENV_VARS.deepseek);
  if (deepseekKey) {
    return {
      model: createProviderModel("deepseek", DEFAULT_DEEPSEEK_MODEL, deepseekKey),
      provider: "deepseek",
      modelId: DEFAULT_DEEPSEEK_MODEL,
      isByok: false,
    };
  }

  throw new MissingDefaultCredentialsError();
}

const RATE_LIMIT_PATTERN =
  /(?:\b429\b|rate[\s_-]?limit|too many requests|quota|resource[\s_-]?exhausted|insufficient_quota)/i;

function isRateLimitStatus(value: unknown): boolean {
  return value === 429 || value === "429";
}

function isRateLimitText(value: string): boolean {
  return RATE_LIMIT_PATTERN.test(value);
}

/**
 * Best-effort classification of provider/SDK errors as rate-limit or quota
 * failures. Traverses wrapped errors (`cause`, `lastError`, `errors`) because
 * the AI SDK wraps HTTP failures in `RetryError` / `APICallError`.
 */
export function isRateLimitError(error: unknown): boolean {
  const queue: unknown[] = [error];
  const seen = new Set<unknown>();

  while (queue.length > 0) {
    const current = queue.shift();
    if (current === null || current === undefined) continue;
    if (typeof current === "string") {
      if (isRateLimitText(current)) return true;
      continue;
    }
    if (typeof current !== "object") continue;
    if (seen.has(current)) continue;
    seen.add(current);

    const record = current as Record<string, unknown>;

    for (const key of ["statusCode", "status", "httpStatus"]) {
      if (isRateLimitStatus(record[key])) return true;
    }

    for (const key of ["message", "code", "type", "responseBody", "name"]) {
      const value = record[key];
      if (typeof value === "string" && isRateLimitText(value)) return true;
    }

    for (const key of ["cause", "lastError", "error", "data", "response"]) {
      if (key in record) queue.push(record[key]);
    }

    if (Array.isArray(record.errors)) {
      for (const nested of record.errors) queue.push(nested);
    }
  }

  return false;
}

export function isMissingCredentialsError(error: unknown): boolean {
  if (error instanceof MissingDefaultCredentialsError) return true;
  if (!(error instanceof Error)) return false;
  if (error.name === "LoadAPIKeyError") return true;
  return /api key.*missing|missing.*api key/i.test(error.message);
}
