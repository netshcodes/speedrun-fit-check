"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ByokModal } from "@/components/ByokModal";
import {
  InputPanel,
  type InputPanelFallbackState,
} from "@/components/InputPanel";
import { SpeedrunMatches } from "@/components/SpeedrunMatches";
import { VerdictCard } from "@/components/VerdictCard";
import {
  BYOK_PROVIDER_LABELS,
  useAuditRunner,
} from "@/hooks/useAuditRunner";
import type { JobPosting } from "@/lib/types";

const BYOK_BUTTON_CLASSES =
  "inline-flex shrink-0 items-center justify-center rounded-md border border-border-base bg-bg-surface px-3 py-1.5 text-xs font-medium text-fg-base transition-colors hover:border-border-strong hover:bg-bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base disabled:cursor-not-allowed disabled:opacity-50";
const RETRY_BUTTON_CLASSES =
  "inline-flex shrink-0 items-center justify-center rounded-md border border-verdict-skip/50 bg-bg-base px-4 py-2 text-sm font-medium text-verdict-skip transition-colors hover:bg-verdict-skip/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base disabled:cursor-not-allowed disabled:opacity-50";

export default function AuditPage() {
  const uid = useId();
  const resultsHeadingId = `${uid}-results`;
  const resultsRef = useRef<HTMLElement | null>(null);

  const [resumeText, setResumeText] = useState("");
  const [job, setJob] = useState<JobPosting | null>(null);
  const [fallback, setFallback] = useState<InputPanelFallbackState>({
    required: false,
  });

  const {
    loading,
    result,
    auditedJob,
    error,
    byokOpen,
    byokReason,
    byokSubmitting,
    byokError,
    byokCredentials,
    submit,
    handleByokSubmit,
    handleOpenByok,
    handleCloseByok,
    handleRetry,
  } = useAuditRunner({
    getCurrentRequest: () => {
      const trimmedResume = resumeText.trim();
      if (trimmedResume === "" || !job) return null;
      return { resumeText: trimmedResume, job };
    },
  });

  useEffect(() => {
    if (!result) return;
    const node = resultsRef.current;
    if (!node || typeof node.scrollIntoView !== "function") return;
    const prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
  }, [result]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-fg-base sm:text-3xl">
          Run a fit check
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-fg-muted sm:text-base">
          Drop in your resume and a job posting. You get a blunt early-stage
          verdict, evidence-backed green flags, honest dealbreaker gaps, and
          one concrete proof-of-work angle.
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
          onSubmit={submit}
        />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-xs tabular-nums text-fg-muted">
            {byokCredentials
              ? `Using your own ${BYOK_PROVIDER_LABELS[byokCredentials.provider]} key for this browser session.`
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
            className="flex flex-col gap-3 rounded-md border border-verdict-skip/40 bg-verdict-skip/10 p-4 text-sm text-fg-base sm:flex-row sm:items-center sm:justify-between"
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
