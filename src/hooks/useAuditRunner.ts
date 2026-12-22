"use client";

import { useEffect, useRef, useState } from "react";
import type { ByokSubmission } from "@/components/ByokModal";
import {
  AuditApiResponseSchema,
  ByokProviderSchema,
  type AuditRequest,
  type AuditResult,
  type ByokProvider,
  type JobPosting,
} from "@/lib/types";

const BYOK_STORAGE_KEY = "speedrun-fit-check.byok";
const BYOK_PROVIDER_HEADER = "x-byok-provider";
const BYOK_API_KEY_HEADER = "x-byok-api-key";

export const BYOK_PROVIDER_LABELS: Record<ByokProvider, string> = {
  deepseek: "DeepSeek",
  gemini: "Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic",
};

export interface ByokCredentials {
  provider: ByokProvider;
  apiKey: string;
}

export interface UseAuditRunnerOptions {
  /** Returns the request the page would submit right now, if any. */
  getCurrentRequest?: () => AuditRequest | null;
}

class AuditClientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuditClientError";
  }
}

function parseStoredCredentials(raw: string): ByokCredentials | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    const provider = ByokProviderSchema.safeParse(record.provider);
    if (!provider.success) return null;
    if (typeof record.apiKey !== "string") return null;
    const apiKey = record.apiKey.trim();
    if (apiKey === "") return null;
    return { provider: provider.data, apiKey };
  } catch {
    return null;
  }
}

function extractErrorDetail(payload: unknown): string | null {
  if (typeof payload !== "object" || payload === null) return null;
  const message = (payload as { message?: unknown }).message;
  if (typeof message !== "string") return null;
  const trimmed = message.trim();
  return trimmed === "" ? null : trimmed;
}

export function useAuditRunner(options: UseAuditRunnerOptions = {}) {
  const { getCurrentRequest } = options;
  const pendingRequestRef = useRef<AuditRequest | null>(null);
  const inFlightRef = useRef(false);

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AuditResult | null>(null);
  const [auditedJob, setAuditedJob] = useState<Pick<
    JobPosting,
    "company" | "title" | "source"
  > | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [byokOpen, setByokOpen] = useState(false);
  const [byokReason, setByokReason] = useState<string | null>(null);
  const [byokSubmitting, setByokSubmitting] = useState(false);
  const [byokError, setByokError] = useState<string | null>(null);
  const [byokCredentials, setByokCredentials] =
    useState<ByokCredentials | null>(null);
  const [credentialsReady, setCredentialsReady] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let stored: string | null = null;
    try {
      stored = window.sessionStorage.getItem(BYOK_STORAGE_KEY);
    } catch {
      stored = null;
    }
    const credentials = stored ? parseStoredCredentials(stored) : null;

    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (credentials) {
        setByokCredentials(credentials);
      }
      setCredentialsReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function saveByokCredentials(credentials: ByokCredentials) {
    if (typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(
        BYOK_STORAGE_KEY,
        JSON.stringify(credentials),
      );
    } catch {
      // Keep credentials in React state if sessionStorage is blocked.
    }
  }

  async function runAudit(
    request: AuditRequest,
    credentials: ByokCredentials | null,
    viaModal: boolean,
  ) {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    pendingRequestRef.current = request;

    setLoading(true);
    setResult(null);
    setAuditedJob(null);
    if (viaModal) {
      setByokSubmitting(true);
      setByokError(null);
    } else {
      setError(null);
    }

    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (credentials) {
        headers[BYOK_PROVIDER_HEADER] = credentials.provider;
        headers[BYOK_API_KEY_HEADER] = credentials.apiKey;
      }

      let response: Response;
      try {
        response = await fetch("/api/audit", {
          method: "POST",
          headers,
          body: JSON.stringify({
            resumeText: request.resumeText,
            job: request.job,
          }),
        });
      } catch {
        throw new AuditClientError(
          "Couldn't reach the audit service. Check your connection and try again.",
        );
      }

      let payload: unknown = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      const parsed = AuditApiResponseSchema.safeParse(payload);

      if (response.status === 429) {
        if (parsed.success && "error" in parsed.data) {
          if (viaModal) {
            setByokError(
              "That API key hit a rate limit or ran out of quota. Try another key or provider.",
            );
          } else {
            setByokError(null);
            setByokReason(
              "The free audit quota is tapped out right now. Add your own API key to run this audit. It stays in this browser session and is never stored on our servers.",
            );
            setByokOpen(true);
          }
          return;
        }
      }

      if (response.ok) {
        if (parsed.success && "result" in parsed.data) {
          setResult(parsed.data.result);
          setAuditedJob({
            company: request.job.company,
            title: request.job.title,
            source: request.job.source,
          });
          setError(null);
          if (viaModal) {
            setByokOpen(false);
            setByokReason(null);
            setByokError(null);
          }
          return;
        }
        throw new AuditClientError(
          "The audit service returned an unexpected response. Please try again.",
        );
      }

      throw new AuditClientError(
        extractErrorDetail(payload) ??
          `The audit failed (HTTP ${response.status}). Please try again.`,
      );
    } catch (caught) {
      const message =
        caught instanceof AuditClientError
          ? caught.message
          : "Something went wrong while running the audit. Please try again.";
      if (viaModal) {
        setByokError(message);
      } else {
        setError(message);
      }
    } finally {
      inFlightRef.current = false;
      setLoading(false);
      if (viaModal) {
        setByokSubmitting(false);
      }
    }
  }

  function submit(request: AuditRequest) {
    void runAudit(request, byokCredentials, false);
  }

  function handleByokSubmit(submission: ByokSubmission) {
    const apiKey = submission.apiKey.trim();
    const provider = ByokProviderSchema.safeParse(
      typeof submission.provider === "string"
        ? submission.provider.trim()
        : submission.provider,
    );

    if (!provider.success) {
      setByokError("Choose a supported provider and enter your API key.");
      return;
    }
    if (apiKey === "") {
      setByokError("Enter your API key to run the audit.");
      return;
    }

    const credentials: ByokCredentials = {
      provider: provider.data,
      apiKey,
    };
    setByokCredentials(credentials);
    saveByokCredentials(credentials);
    setByokError(null);

    const request = getCurrentRequest?.() ?? pendingRequestRef.current;
    if (!request) {
      setByokOpen(false);
      setByokReason(null);
      return;
    }

    void runAudit(request, credentials, true);
  }

  function handleOpenByok() {
    setByokReason(null);
    setByokError(null);
    setByokOpen(true);
  }

  function handleCloseByok() {
    setByokOpen(false);
    setByokReason(null);
    setByokError(null);
  }

  function handleRetry() {
    if (loading || byokSubmitting) return;
    const request = pendingRequestRef.current ?? getCurrentRequest?.() ?? null;
    if (!request) return;
    void runAudit(request, byokCredentials, false);
  }

  return {
    loading,
    result,
    auditedJob,
    error,
    byokOpen,
    byokReason,
    byokSubmitting,
    byokError,
    byokCredentials,
    credentialsReady,
    submit,
    handleByokSubmit,
    handleOpenByok,
    handleCloseByok,
    handleRetry,
  };
}
