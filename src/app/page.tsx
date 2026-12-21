"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ByokModal, type ByokSubmission } from "@/components/ByokModal";
import {
  InputPanel,
  type InputPanelFallbackState,
} from "@/components/InputPanel";
import { SpeedrunMatches } from "@/components/SpeedrunMatches";
import { VerdictCard } from "@/components/VerdictCard";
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

const PROVIDER_LABELS: Record<ByokProvider, string> = {
  deepseek: "DeepSeek",
  gemini: "Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic",
};

const BYOK_BUTTON_CLASSES =
  "inline-flex shrink-0 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 disabled:cursor-not-allowed disabled:opacity-50";
const RETRY_BUTTON_CLASSES =
  "inline-flex shrink-0 items-center justify-center rounded-lg border border-rose-400/50 bg-zinc-950/40 px-4 py-2 text-sm font-medium text-rose-100 transition hover:border-rose-300 hover:bg-rose-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-200 focus-visible:ring-offset-2 focus-visible:ring-offset-zinc-950 disabled:cursor-not-allowed disabled:opacity-50";

interface ByokCredentials {
  provider: ByokProvider;
  apiKey: string;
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

export default function Home() {
  const uid = useId();
  const resultsHeadingId = `${uid}-results`;
  const resultsRef = useRef<HTMLElement | null>(null);
  const pendingRequestRef = useRef<AuditRequest | null>(null);
  const inFlightRef = useRef(false);

  const [resumeText, setResumeText] = useState("");
  const [job, setJob] = useState<JobPosting | null>(null);
  const [fallback, setFallback] = useState<InputPanelFallbackState>({
    required: false,
  });

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AuditResult | null>(null);
  const [auditedJob, setAuditedJob] = useState<Pick<
    JobPosting,
    "company" | "title"
  > | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [byokOpen, setByokOpen] = useState(false);
  const [byokReason, setByokReason] = useState<string | null>(null);
  const [byokSubmitting, setByokSubmitting] = useState(false);
  const [byokError, setByokError] = useState<string | null>(null);
  const [byokCredentials, setByokCredentials] =
    useState<ByokCredentials | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let stored: string | null;
    try {
      stored = window.sessionStorage.getItem(BYOK_STORAGE_KEY);
    } catch {
      return;
    }
    if (!stored) return;
    const credentials = parseStoredCredentials(stored);
    if (!credentials) return;

    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setByokCredentials(credentials);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!result) return;
    const node = resultsRef.current;
    if (!node || typeof node.scrollIntoView !== "function") return;
    node.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [result]);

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

  function requestFromState(): AuditRequest | null {
    const trimmedResume = resumeText.trim();
    if (trimmedResume === "" || !job) return null;
    return { resumeText: trimmedResume, job };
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
              "The free audit quota is tapped out right now. Add your own API key to run this audit — it stays in this browser session and is never stored on our servers.",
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

  function handleInputSubmit(request: AuditRequest) {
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

    const request = requestFromState() ?? pendingRequestRef.current;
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
    const request = pendingRequestRef.current ?? requestFromState();
    if (!request) return;
    void runAudit(request, byokCredentials, false);
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
        <header className="space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">
            Speedrun Talent Network
          </p>
          <h1 className="text-3xl font-black tracking-tight text-zinc-50 sm:text-5xl">
            Speedrun Fit Check
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-zinc-400 sm:text-lg">
            A 30-second, brutally honest early-stage job fit audit. Drop in your
            resume and a job posting to see if it&apos;s worth your time — plus
            one concrete proof-of-work angle instead of buzzword bingo.
          </p>
        </header>

        <main className="flex flex-col gap-6">
          <InputPanel
            resumeText={resumeText}
            onResumeTextChange={setResumeText}
            job={job}
            onJobChange={setJob}
            fallback={fallback}
            onFallbackChange={setFallback}
            loading={loading}
            disabled={byokSubmitting}
            onSubmit={handleInputSubmit}
          />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-zinc-500">
              {byokCredentials
                ? `Using your own ${PROVIDER_LABELS[byokCredentials.provider]} key for this browser session.`
                : "Hit a rate limit? Swap in your own API key any time."}
            </p>
            <button
              type="button"
              onClick={handleOpenByok}
              disabled={loading || byokSubmitting}
              className={BYOK_BUTTON_CLASSES}
            >
              Use your own API key
            </button>
          </div>

          {error ? (
            <div
              role="alert"
              aria-live="assertive"
              className="flex flex-col gap-3 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-100 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="leading-relaxed">{error}</p>
              <button
                type="button"
                onClick={handleRetry}
                disabled={loading || byokSubmitting}
                className={RETRY_BUTTON_CLASSES}
              >
                Try again
              </button>
            </div>
          ) : null}

          {result ? (
            <section
              ref={resultsRef}
              aria-labelledby={resultsHeadingId}
              className="scroll-mt-6 space-y-6"
            >
              <h2 id={resultsHeadingId} className="sr-only">
                Audit results
              </h2>
              <VerdictCard result={result} job={auditedJob} />
              <SpeedrunMatches
                verdict={result.verdict}
                matchedSpeedrunRoles={result.matchedSpeedrunRoles}
              />
            </section>
          ) : null}
        </main>
      </div>

      <ByokModal
        open={byokOpen}
        onClose={handleCloseByok}
        onSubmit={handleByokSubmit}
        reason={byokReason}
        submitting={byokSubmitting}
        error={byokError}
      />
    </div>
  );
}
