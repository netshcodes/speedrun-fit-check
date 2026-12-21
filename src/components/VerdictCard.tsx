"use client";

import { useId } from "react";
import type { AuditResult, JobPosting, Verdict } from "@/lib/types";

export interface VerdictCardProps {
  /** Structured audit result returned by `POST /api/audit`. */
  result: AuditResult;
  /** Optional job context rendered alongside the verdict. */
  job?: Pick<JobPosting, "company" | "title"> | null;
  className?: string;
}

interface VerdictPresentation {
  symbol: string;
  badge: string;
  accent: string;
  summary: string;
}

const VERDICT_PRESENTATION: Record<Verdict, VerdictPresentation> = {
  "Strong Fit": {
    symbol: "✓",
    badge: "border-emerald-400/60 bg-emerald-500/15 text-emerald-100",
    accent: "border-emerald-500/30",
    summary: "Lean in — your evidence matches this early-stage role.",
  },
  Stretch: {
    symbol: "~",
    badge: "border-amber-400/60 bg-amber-500/15 text-amber-100",
    accent: "border-amber-500/30",
    summary: "Close the gaps below and this becomes a real shot.",
  },
  Skip: {
    symbol: "✕",
    badge: "border-rose-400/60 bg-rose-500/15 text-rose-100",
    accent: "border-rose-500/30",
    summary: "Brutal honesty: this role is not worth your time.",
  },
};

const SECTION_CLASSES = "space-y-3 rounded-xl border p-4 sm:p-5";

export function VerdictCard({
  result,
  job = null,
  className = "",
}: VerdictCardProps) {
  const uid = useId();
  const verdictHeadingId = `${uid}-verdict`;
  const greenFlagsHeadingId = `${uid}-green-flags`;
  const gapsHeadingId = `${uid}-dealbreaker-gaps`;
  const proofOfWorkHeadingId = `${uid}-proof-of-work`;
  const closingTipHeadingId = `${uid}-closing-tip`;

  const {
    verdict,
    greenFlags,
    dealbreakerGaps,
    proofOfWorkAngle,
    closingTip,
  } = result;
  const presentation = VERDICT_PRESENTATION[verdict];
  const hasJobTitle = Boolean(job?.title?.trim());
  const hasJobCompany = Boolean(job?.company?.trim());
  const hasJobContext = hasJobTitle || hasJobCompany;
  const hasGaps = dealbreakerGaps.length > 0;
  const hasProofOfWork = proofOfWorkAngle.trim() !== "";
  const hasClosingTip = closingTip.trim() !== "";

  return (
    <article
      aria-labelledby={verdictHeadingId}
      className={`w-full space-y-5 break-words rounded-2xl border bg-zinc-900/60 p-5 shadow-xl shadow-black/20 sm:p-6 ${presentation.accent} ${className}`.trim()}
    >
      <header className="space-y-3">
        {hasJobContext ? (
          <p className="text-sm text-zinc-400">
            {hasJobTitle ? (
              <span className="font-medium text-zinc-200">{job?.title}</span>
            ) : null}
            {hasJobTitle && hasJobCompany ? (
              <span aria-hidden="true"> · </span>
            ) : null}
            {hasJobCompany ? <span>{job?.company}</span> : null}
          </p>
        ) : null}
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">
            Verdict
          </p>
          <h2
            id={verdictHeadingId}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-lg font-bold tracking-tight sm:text-xl ${presentation.badge}`}
          >
            <span aria-hidden="true">{presentation.symbol}</span>
            <span>{verdict}</span>
          </h2>
          <p className="text-sm leading-relaxed text-zinc-300">
            {presentation.summary}
          </p>
        </div>
      </header>

      <section
        aria-labelledby={greenFlagsHeadingId}
        className={`${SECTION_CLASSES} border-emerald-500/25 bg-emerald-500/5`}
      >
        <div className="space-y-1">
          <h3
            id={greenFlagsHeadingId}
            className="text-sm font-semibold text-emerald-200"
          >
            Green flags
          </h3>
          <p className="text-xs text-zinc-400">
            Evidence-backed strengths from your resume for this role.
          </p>
        </div>
        <ul className="space-y-2">
          {greenFlags.map((flag, index) => (
            <li
              key={`${index}-${flag}`}
              className="flex items-start gap-2.5 text-sm leading-relaxed text-zinc-100"
            >
              <span
                aria-hidden="true"
                className="mt-0.5 shrink-0 font-bold text-emerald-300"
              >
                ✓
              </span>
              <span className="min-w-0 flex-1 whitespace-pre-line">
                {flag}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby={gapsHeadingId}
        className={`${SECTION_CLASSES} border-rose-500/25 bg-rose-500/5`}
      >
        <div className="space-y-1">
          <h3
            id={gapsHeadingId}
            className="text-sm font-semibold text-rose-200"
          >
            Dealbreaker gaps
          </h3>
          <p className="text-xs text-zinc-400">
            Honest gaps between your evidence and what this role needs.
          </p>
        </div>
        {hasGaps ? (
          <ul className="space-y-2">
            {dealbreakerGaps.map((gap, index) => (
              <li
                key={`${index}-${gap}`}
                className="flex items-start gap-2.5 text-sm leading-relaxed text-zinc-100"
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 font-bold text-rose-300"
                >
                  ✕
                </span>
                <span className="min-w-0 flex-1 whitespace-pre-line">
                  {gap}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-zinc-300">
            No dealbreaker gaps detected for this role.
          </p>
        )}
      </section>

      <section
        aria-labelledby={proofOfWorkHeadingId}
        className={`${SECTION_CLASSES} border-sky-500/30 bg-sky-500/5`}
      >
        <div className="space-y-1">
          <h3
            id={proofOfWorkHeadingId}
            className="text-sm font-semibold uppercase tracking-wider text-sky-200"
          >
            Proof-of-Work Angle
          </h3>
          <p className="text-xs text-zinc-400">
            One concrete thing to build to prove your fit.
          </p>
        </div>
        {hasProofOfWork ? (
          <p className="whitespace-pre-line text-base font-medium leading-relaxed text-zinc-50 sm:text-lg">
            {proofOfWorkAngle}
          </p>
        ) : (
          <p className="text-sm text-zinc-400">
            No proof-of-work angle was returned for this role.
          </p>
        )}
      </section>

      <section
        aria-labelledby={closingTipHeadingId}
        className={`${SECTION_CLASSES} border-zinc-700/80 bg-zinc-950/50`}
      >
        <h3
          id={closingTipHeadingId}
          className="text-sm font-semibold text-zinc-100"
        >
          Closing tip
        </h3>
        {hasClosingTip ? (
          <p className="whitespace-pre-line text-sm leading-relaxed text-zinc-200">
            {closingTip}
          </p>
        ) : (
          <p className="text-sm text-zinc-400">
            No closing tip was returned for this role.
          </p>
        )}
      </section>
    </article>
  );
}
