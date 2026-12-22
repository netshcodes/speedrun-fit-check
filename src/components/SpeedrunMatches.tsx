"use client";

import { useId, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { SpeedrunRoleRef, Verdict } from "@/lib/types";

export interface SpeedrunMatchesProps {
  /** Verdict from the audit result, used to decide how prominently roles are surfaced. */
  verdict: Verdict;
  /** Live Speedrun Talent Network roles matched by the audit (from the committed snapshot). */
  matchedSpeedrunRoles: SpeedrunRoleRef[];
  className?: string;
}

const JOIN_URL = "https://speedrun-talent-network.com/join";
const COMP_CONTEXT_URL =
  "https://speedrun-talent-network.com/founding-engineer-salary";
const MAX_VISIBLE_ROLES = 3;
const REVEAL_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

const LINK_CLASSES =
  "rounded-sm font-medium text-fg-base underline decoration-border-strong underline-offset-4 transition-colors hover:decoration-fg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base";
const PRIMARY_LINK_CLASSES =
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-fg-base px-4 py-2.5 text-sm font-semibold text-bg-base transition-colors hover:bg-fg-base/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base";

interface VerdictPresentation {
  heading: string;
  headingAccent: string;
  body: string;
  roleHeading: string;
  roleIntro: string;
  joinHeading: string;
  joinCopy: string;
  joinLabel: string;
}

const VERDICT_PRESENTATION: Record<Verdict, VerdictPresentation> = {
  "Strong Fit": {
    heading: "Strong fit. You earned this shot.",
    headingAccent: "text-verdict-strong",
    body: "Your evidence already lines up with what founding teams look for. Use your proof-of-work angle as the edge in your application and go in with confidence.",
    roleHeading: "Matching Speedrun roles",
    roleIntro:
      "Kept secondary on purpose. Your fit is the headline here, not the next shiny role.",
    joinHeading: "More early-stage roles",
    joinCopy:
      "No pressure if you're set on this role. If you ever want to see more early-stage openings, the Speedrun Talent Network is there.",
    joinLabel: "Explore the Speedrun Talent Network (optional)",
  },
  Stretch: {
    heading: "Stretch. Close the gaps and this is a real shot.",
    headingAccent: "text-verdict-stretch",
    body: "You're close. Tighten the gaps above, then pressure-test your fit against these live Speedrun Talent Network roles that may suit your stage better right now.",
    roleHeading: "Live Speedrun roles worth a look",
    roleIntro:
      "A short list of live Speedrun Talent Network openings matched to your stage. Take a look if they feel relevant.",
    joinHeading: "More roles built for your stage",
    joinCopy:
      "Want more roles like these routed to you? Joining the Speedrun Talent Network is free, and it's only worth it if it's useful to you.",
    joinLabel: "Join the Speedrun Talent Network",
  },
  Skip: {
    heading: "Skip. This role isn't worth your time.",
    headingAccent: "text-verdict-skip",
    body: "Brutal honesty: this posting doesn't match your stage right now. Don't force it. Put your energy toward roles built for where you actually are.",
    roleHeading: "Live Speedrun roles for your stage",
    roleIntro:
      "Instead of forcing this role, look at live Speedrun Talent Network openings that fit your stage.",
    joinHeading: "More roles built for your stage",
    joinCopy:
      "Want early-stage roles that actually match your stage? Join the Speedrun Talent Network. It's free, and only worth it if it's useful to you.",
    joinLabel: "Join the Speedrun Talent Network",
  },
};

function ExternalLinkHint() {
  return (
    <>
      <span aria-hidden="true">↗</span>
      <span className="sr-only"> (opens in a new tab)</span>
    </>
  );
}

function RoleCard({ role }: { role: SpeedrunRoleRef }) {
  const location = role.location?.trim();
  const compBand = role.compBand?.trim();
  const hasMeta = Boolean(location || compBand);

  return (
    <li className="min-w-0">
      <article className="flex h-full flex-col gap-2 rounded-md border border-border-base bg-bg-base p-4 transition-colors hover:border-border-strong">
        <h4 className="break-words text-base font-semibold leading-snug text-fg-base">
          <a
            href={role.url}
            target="_blank"
            rel="noopener noreferrer"
            className={LINK_CLASSES}
          >
            {role.title}
            <span className="sr-only">
              {" "}
              at {role.company} (opens in a new tab)
            </span>
            <span aria-hidden="true" className="ml-1 text-fg-muted">
              ↗
            </span>
          </a>
        </h4>
        <p className="break-words text-sm text-fg-muted">{role.company}</p>
        {hasMeta ? (
          <div className="mt-auto flex flex-wrap items-center gap-2 pt-1 font-mono text-xs tabular-nums text-fg-muted">
            {location ? (
              <span className="break-words rounded-sm border border-border-base px-2 py-0.5">
                {location}
              </span>
            ) : null}
            {compBand ? (
              <span className="break-words rounded-sm border border-border-base px-2 py-0.5">
                {compBand}
              </span>
            ) : null}
          </div>
        ) : null}
      </article>
    </li>
  );
}

function RoleList({ roles }: { roles: SpeedrunRoleRef[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {roles.map((role) => (
        <RoleCard key={role.id} role={role} />
      ))}
    </ul>
  );
}

export function SpeedrunMatches({
  verdict,
  matchedSpeedrunRoles,
  className = "",
}: SpeedrunMatchesProps) {
  const uid = useId();
  const headingId = `${uid}-heading`;
  const rolesHeadingId = `${uid}-roles`;
  const rolesPanelId = `${uid}-roles-panel`;
  const joinHeadingId = `${uid}-join`;
  const compHeadingId = `${uid}-comp`;

  const [rolesOpen, setRolesOpen] = useState(false);

  const presentation = VERDICT_PRESENTATION[verdict];
  const visibleRoles = matchedSpeedrunRoles.slice(0, MAX_VISIBLE_ROLES);
  const hasRoles = visibleRoles.length > 0;
  const isStrongFit = verdict === "Strong Fit";
  const roleCountLabel = `${visibleRoles.length} ${
    visibleRoles.length === 1 ? "role" : "roles"
  }`;

  return (
    <section
      aria-labelledby={headingId}
      className={`w-full space-y-5 break-words rounded-md border border-border-base bg-bg-surface p-5 sm:p-6 ${className}`.trim()}
    >
      <header className="space-y-2">
        <p className="text-xs font-medium text-fg-muted">
          Speedrun Talent Network
        </p>
        <h2
          id={headingId}
          className={`text-xl font-bold tracking-tight sm:text-2xl ${presentation.headingAccent}`}
        >
          {presentation.heading}
        </h2>
        <p className="text-sm leading-relaxed text-fg-muted">
          {presentation.body}
        </p>
      </header>

      {isStrongFit ? (
        hasRoles ? (
          <section
            aria-labelledby={rolesHeadingId}
            className="space-y-2 rounded-md border border-border-base bg-bg-base p-4"
          >
            <div className="space-y-1">
              <h3
                id={rolesHeadingId}
                className="text-sm font-semibold text-fg-base"
              >
                {presentation.roleHeading}
              </h3>
              <p className="text-xs text-fg-muted">
                {presentation.roleIntro}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRolesOpen((open) => !open)}
              aria-expanded={rolesOpen}
              aria-controls={rolesPanelId}
              className="rounded-sm text-left text-sm font-medium text-fg-muted transition-colors hover:text-fg-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base"
            >
              {rolesOpen ? "Hide" : "Show"} {roleCountLabel} (optional)
            </button>
            <AnimatePresence initial={false}>
              {rolesOpen ? (
                <motion.div
                  key="strong-fit-roles"
                  id={rolesPanelId}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18, ease: REVEAL_EASE }}
                  className="overflow-hidden"
                >
                  <div className="pt-3">
                    <RoleList roles={visibleRoles} />
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </section>
        ) : null
      ) : hasRoles ? (
        <section
          aria-labelledby={rolesHeadingId}
          className="space-y-3 rounded-md border border-border-base bg-bg-base p-4 sm:p-5"
        >
          <div className="space-y-1">
            <h3
              id={rolesHeadingId}
              className="text-base font-semibold text-fg-base"
            >
              {presentation.roleHeading}
            </h3>
            <p className="text-sm leading-relaxed text-fg-muted">
              {presentation.roleIntro}
            </p>
          </div>
          <RoleList roles={visibleRoles} />
        </section>
      ) : null}

      {isStrongFit ? (
        <section
          aria-labelledby={joinHeadingId}
          className="rounded-md border border-border-base bg-bg-base p-4"
        >
          <h3
            id={joinHeadingId}
            className="text-sm font-semibold text-fg-base"
          >
            {presentation.joinHeading}
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-fg-muted">
            {presentation.joinCopy}{" "}
            <a
              href={JOIN_URL}
              target="_blank"
              rel="noopener noreferrer"
              className={LINK_CLASSES}
            >
              {presentation.joinLabel}
              <ExternalLinkHint />
            </a>
          </p>
        </section>
      ) : (
        <section
          aria-labelledby={joinHeadingId}
          className="rounded-md border border-border-strong bg-bg-subtle p-4 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-5"
        >
          <div className="min-w-0 space-y-1">
            <h3
              id={joinHeadingId}
              className="text-base font-semibold text-fg-base"
            >
              {presentation.joinHeading}
            </h3>
            <p className="text-sm leading-relaxed text-fg-muted">
              {presentation.joinCopy}
            </p>
          </div>
          <a
            href={JOIN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`${PRIMARY_LINK_CLASSES} mt-4 sm:mt-0`}
          >
            {presentation.joinLabel}
            <ExternalLinkHint />
          </a>
        </section>
      )}

      <section
        aria-labelledby={compHeadingId}
        className="rounded-md border border-border-base bg-bg-base p-4"
      >
        <h3 id={compHeadingId} className="text-sm font-semibold text-fg-base">
          Founding-engineer compensation context
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-fg-muted">
          Curious how early-stage founding-engineer offers are put together?
          Read Speedrun&apos;s{" "}
          <a
            href={COMP_CONTEXT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={LINK_CLASSES}
          >
            founding-engineer salary context
            <ExternalLinkHint />
          </a>{" "}
          for a quick look at cash, equity, and comp bands at seed-stage
          startups.
        </p>
      </section>
    </section>
  );
}

export default SpeedrunMatches;
