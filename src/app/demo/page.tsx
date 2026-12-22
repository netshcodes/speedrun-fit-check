"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { SpeedrunMatches } from "@/components/SpeedrunMatches";
import { VerdictCard } from "@/components/VerdictCard";
import {
  DEMO_JOBS,
  SAMPLE_RESUME,
  type DemoJob,
  type DemoJobCase,
} from "@/data/sample-demo";
import type { Verdict } from "@/lib/types";

const REVEAL_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const ROLE_ACCENTS: Record<Verdict, string> = {
  "Strong Fit": "border-verdict-strong/70 bg-verdict-strong/10",
  Stretch: "border-verdict-stretch/70 bg-verdict-stretch/10",
  Skip: "border-verdict-skip/70 bg-verdict-skip/10",
};

const LINK_BUTTON_CLASSES =
  "shrink-0 rounded-sm text-left text-sm font-medium text-fg-muted underline decoration-border-strong underline-offset-4 transition-colors hover:text-fg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base";

export default function DemoPage() {
  const uid = useId();
  const resultsHeadingId = `${uid}-results`;
  const drawerId = `${uid}-drawer`;

  const [selectedCase, setSelectedCase] = useState<DemoJobCase>(
    DEMO_JOBS[0].case,
  );
  const [drawerOpen, setDrawerOpen] = useState(false);

  const selectedDemo =
    DEMO_JOBS.find((demo) => demo.case === selectedCase) ?? DEMO_JOBS[0];

  function handleRoleSelect(demo: DemoJob) {
    setSelectedCase(demo.case);
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-10 sm:px-6 sm:py-14">
      <aside className="flex flex-col gap-3 rounded-md border border-verdict-stretch/40 bg-verdict-stretch/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm leading-relaxed text-fg-base">
          <span className="font-mono text-xs font-semibold tabular-nums text-verdict-stretch">
            demo mode
          </span>
          <span aria-hidden="true" className="text-fg-muted">
            {" "}
            /{" "}
          </span>
          Demo Mode is active. The sample resume and sample roles are loaded for
          you.
        </p>
        <Link
          href="/audit"
          className="shrink-0 self-start rounded-sm text-sm font-medium text-fg-base underline decoration-border-strong underline-offset-4 transition-colors hover:decoration-fg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base sm:self-auto"
        >
          Test your own resume
        </Link>
      </aside>

      <header className="space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-fg-base sm:text-3xl">
          Demo Mode
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-fg-muted sm:text-base">
          Switch between three sample roles. Each one shows a precomputed audit
          result for the sample resume, including the verdict, proof-of-work
          angle, and earned Speedrun routing. No LLM calls, instant results.
        </p>
      </header>

      <main className="flex flex-col gap-6">
        <section
          aria-labelledby={`${uid}-roles-heading`}
          className="space-y-4 rounded-md border border-border-base bg-bg-surface p-4 sm:p-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <h2
                id={`${uid}-roles-heading`}
                className="text-sm font-semibold text-fg-base"
              >
                Sample roles
              </h2>
              <p className="text-xs text-fg-muted">
                Select a role to see its result.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDrawerOpen((open) => !open)}
              aria-expanded={drawerOpen}
              aria-controls={drawerId}
              className={LINK_BUTTON_CLASSES}
            >
              {drawerOpen ? "Hide" : "Inspect"} sample resume and job
              description
            </button>
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            {DEMO_JOBS.map((demo) => {
              const selected = selectedCase === demo.case;
              return (
                <button
                  key={demo.case}
                  type="button"
                  onClick={() => handleRoleSelect(demo)}
                  aria-pressed={selected}
                  className={`flex h-full flex-col items-start gap-1 rounded-md border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-surface ${
                    selected
                      ? ROLE_ACCENTS[demo.expectedVerdict]
                      : "border-border-base bg-bg-base hover:border-border-strong"
                  }`}
                >
                  <span className="text-sm font-semibold text-fg-base">
                    {demo.label}
                  </span>
                  <span className="text-xs text-fg-muted">
                    {demo.job.title}
                  </span>
                  <span className="font-mono text-xs tabular-nums text-fg-muted">
                    {demo.job.company}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-border-base bg-bg-base px-3 py-2 text-sm">
            <span className="font-semibold text-fg-base">
              {selectedDemo.job.title}
            </span>
            <span className="text-fg-muted">{selectedDemo.job.company}</span>
            {selectedDemo.job.location ? (
              <span className="text-xs text-fg-muted">
                {selectedDemo.job.location}
              </span>
            ) : null}
            {selectedDemo.job.compensation ? (
              <span className="font-mono text-xs tabular-nums text-fg-muted">
                {selectedDemo.job.compensation}
              </span>
            ) : null}
          </div>

          <AnimatePresence initial={false}>
            {drawerOpen ? (
              <motion.div
                key="demo-drawer"
                id={drawerId}
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.18, ease: REVEAL_EASE }}
                className="overflow-hidden"
              >
                <div className="grid gap-4 border-t border-border-base pt-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-fg-base">
                      Sample resume
                    </h3>
                    <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md border border-border-base bg-bg-base p-3 font-mono text-xs leading-relaxed text-fg-base">
                      {SAMPLE_RESUME}
                    </pre>
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-fg-base">
                      Job description
                    </h3>
                    <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md border border-border-base bg-bg-base p-3 font-sans text-xs leading-relaxed text-fg-base">
                      {selectedDemo.job.descriptionText}
                    </pre>
                  </div>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </section>

        <section aria-labelledby={resultsHeadingId} className="space-y-6">
          <h2 id={resultsHeadingId} className="sr-only">
            Demo audit results
          </h2>
          <VerdictCard
            key={`${selectedDemo.case}-verdict`}
            result={selectedDemo.result}
            job={{
              company: selectedDemo.job.company,
              title: selectedDemo.job.title,
            }}
          />
          <SpeedrunMatches
            key={`${selectedDemo.case}-matches`}
            verdict={selectedDemo.result.verdict}
            matchedSpeedrunRoles={selectedDemo.result.matchedSpeedrunRoles}
          />
        </section>
      </main>
    </div>
  );
}
