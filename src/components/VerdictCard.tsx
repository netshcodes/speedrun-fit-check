"use client";

import { useId } from "react";
import { motion, type Variants } from "motion/react";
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
  summary: string;
}

const REVEAL_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const REVEAL_CONTAINER: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.06,
    },
  },
};

const REVEAL_ITEM: Variants = {
  hidden: { opacity: 0, y: 6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.18, ease: REVEAL_EASE },
  },
};

const VERDICT_PRESENTATION: Record<Verdict, VerdictPresentation> = {
  "Strong Fit": {
    symbol: "✓",
    badge:
      "border-verdict-strong/50 bg-verdict-strong/10 text-verdict-strong",
    summary: "Lean in. Your evidence matches this early-stage role.",
  },
  Stretch: {
    symbol: "~",
    badge:
      "border-verdict-stretch/50 bg-verdict-stretch/10 text-verdict-stretch",
    summary: "Close the gaps below and this becomes a real shot.",
  },
  Skip: {
    symbol: "✕",
    badge: "border-verdict-skip/50 bg-verdict-skip/10 text-verdict-skip",
    summary: "Brutal honesty: this role is not worth your time.",
  },
};

const SECTION_CLASSES = "space-y-3 rounded-md border p-4 sm:p-5";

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
    <motion.article
      aria-labelledby={verdictHeadingId}
      variants={REVEAL_CONTAINER}
      initial="hidden"
      animate="visible"
      className={`w-full space-y-5 break-words rounded-md border border-border-base bg-bg-surface p-5 sm:p-6 ${className}`.trim()}
    >
      <motion.header variants={REVEAL_ITEM} className="space-y-3">
        {hasJobContext ? (
          <p className="text-sm text-fg-muted">
            {hasJobTitle ? (
              <span className="font-medium text-fg-base">{job?.title}</span>
            ) : null}
            {hasJobTitle && hasJobCompany ? (
              <span aria-hidden="true"> · </span>
            ) : null}
            {hasJobCompany ? <span>{job?.company}</span> : null}
          </p>
        ) : null}
        <div className="space-y-2">
          <p className="text-xs font-medium text-fg-muted">Verdict</p>
          <h2
            id={verdictHeadingId}
            className={`inline-flex items-center gap-2 rounded-md border px-3 py-1 font-mono text-base font-semibold tabular-nums sm:text-lg ${presentation.badge}`}
          >
            <span aria-hidden="true">{presentation.symbol}</span>
            <span>{verdict}</span>
          </h2>
          <p className="text-sm leading-relaxed text-fg-muted">
            {presentation.summary}
          </p>
        </div>
      </motion.header>

      <motion.section
        variants={REVEAL_ITEM}
        aria-labelledby={greenFlagsHeadingId}
        className={`${SECTION_CLASSES} border-verdict-strong/30 bg-verdict-strong/5`}
      >
        <div className="space-y-1">
          <h3
            id={greenFlagsHeadingId}
            className="text-sm font-semibold text-verdict-strong"
          >
            Green flags
          </h3>
          <p className="text-xs text-fg-muted">
            Evidence-backed strengths from your resume for this role.
          </p>
        </div>
        <ul className="space-y-2">
          {greenFlags.map((flag, index) => (
            <li
              key={`${index}-${flag}`}
              className="flex items-start gap-2.5 text-sm leading-relaxed text-fg-base"
            >
              <span
                aria-hidden="true"
                className="mt-0.5 shrink-0 font-bold text-verdict-strong"
              >
                ✓
              </span>
              <span className="min-w-0 flex-1 whitespace-pre-line">
                {flag}
              </span>
            </li>
          ))}
        </ul>
      </motion.section>

      <motion.section
        variants={REVEAL_ITEM}
        aria-labelledby={gapsHeadingId}
        className={`${SECTION_CLASSES} border-verdict-skip/30 bg-verdict-skip/5`}
      >
        <div className="space-y-1">
          <h3
            id={gapsHeadingId}
            className="text-sm font-semibold text-verdict-skip"
          >
            Dealbreaker gaps
          </h3>
          <p className="text-xs text-fg-muted">
            Honest gaps between your evidence and what this role needs.
          </p>
        </div>
        {hasGaps ? (
          <ul className="space-y-2">
            {dealbreakerGaps.map((gap, index) => (
              <li
                key={`${index}-${gap}`}
                className="flex items-start gap-2.5 text-sm leading-relaxed text-fg-base"
              >
                <span
                  aria-hidden="true"
                  className="mt-0.5 shrink-0 font-bold text-verdict-skip"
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
          <p className="text-sm text-fg-muted">
            No dealbreaker gaps detected for this role.
          </p>
        )}
      </motion.section>

      <motion.section
        variants={REVEAL_ITEM}
        aria-labelledby={proofOfWorkHeadingId}
        className={`${SECTION_CLASSES} border-border-strong bg-bg-subtle`}
      >
        <div className="space-y-1">
          <h3
            id={proofOfWorkHeadingId}
            className="text-sm font-semibold text-fg-base"
          >
            Proof-of-work angle
          </h3>
          <p className="text-xs text-fg-muted">
            One concrete thing to build to prove your fit.
          </p>
        </div>
        {hasProofOfWork ? (
          <p className="whitespace-pre-line text-base font-medium leading-relaxed text-fg-base sm:text-lg">
            {proofOfWorkAngle}
          </p>
        ) : (
          <p className="text-sm text-fg-muted">
            No proof-of-work angle was returned for this role.
          </p>
        )}
      </motion.section>

      <motion.section
        variants={REVEAL_ITEM}
        aria-labelledby={closingTipHeadingId}
        className={`${SECTION_CLASSES} border-border-base bg-bg-base`}
      >
        <h3
          id={closingTipHeadingId}
          className="text-sm font-semibold text-fg-base"
        >
          Closing tip
        </h3>
        {hasClosingTip ? (
          <p className="whitespace-pre-line text-sm leading-relaxed text-fg-base">
            {closingTip}
          </p>
        ) : (
          <p className="text-sm text-fg-muted">
            No closing tip was returned for this role.
          </p>
        )}
      </motion.section>
    </motion.article>
  );
}
