import type { Metadata } from "next";
import { routeMetadata } from "@/lib/site";

const ABOUT_TITLE = "Why this exists";
const ABOUT_DESCRIPTION =
  "Why I built Speedrun Fit Check: the broken early-stage job application loop, the earned-routing product bet, the Speedrun surfaces it builds on, and where I would take it next.";

export const metadata: Metadata = {
  title: ABOUT_TITLE,
  description: ABOUT_DESCRIPTION,
  ...routeMetadata({
    title: `${ABOUT_TITLE} | Speedrun Fit Check`,
    description: ABOUT_DESCRIPTION,
    path: "/about",
  }),
};

const META_CLASSES = "font-mono text-xs tabular-nums text-fg-base";
const CODE_CLASSES =
  "rounded-sm border border-border-base bg-bg-subtle px-1 py-0.5 font-mono text-xs tabular-nums text-fg-base";
const ABOUT_BLOCK_CLASSES =
  "grid gap-2 py-6 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-6";
const ABOUT_BODY_CLASSES =
  "max-w-prose space-y-3 text-sm leading-relaxed text-fg-muted";
const ABOUT_LIST_CLASSES =
  "max-w-prose list-disc space-y-2 pl-5 text-sm leading-relaxed text-fg-muted marker:text-fg-muted";
const ROADMAP_LEAD_CLASSES = "font-medium text-fg-base";

export default function AboutPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <header className="max-w-3xl space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-fg-base sm:text-3xl">
          Why this exists
        </h1>
        <p className="text-sm leading-relaxed text-fg-muted sm:text-base">
          My answer to the a16z speedrun Product Engineer prompt, &ldquo;We
          Want Your Opinion.&rdquo;
        </p>
      </header>

      <div className="max-w-3xl divide-y divide-border-base border-y border-border-base">
        <article className={ABOUT_BLOCK_CLASSES}>
          <div className="space-y-1">
            <p className="text-xs font-medium text-fg-muted">The thesis</p>
            <h2 className="text-sm font-semibold text-fg-base">
              Why I built this
            </h2>
          </div>
          <div className={ABOUT_BODY_CLASSES}>
            <p>
              Job seekers waste hours applying to roles they have no shot at.
              Early-stage founders drown in 500 generic applications. Existing
              tools tell candidates what they want to hear instead of what a
              founding engineer actually screens for.
            </p>
            <p>
              The goal: help job seekers stop wasting cycles on bad fits, and
              grow the Speedrun Talent Network with higher-intent signups and
              better matches.
            </p>
          </div>
        </article>

        <article className={ABOUT_BLOCK_CLASSES}>
          <div className="space-y-1">
            <p className="text-xs font-medium text-fg-muted">
              The product bet
            </p>
            <h2 className="text-sm font-semibold text-fg-base">
              Earned routing, not a billboard
            </h2>
          </div>
          <div className={ABOUT_BODY_CLASSES}>
            <p>
              Run a blunt 30-second fit audit on any Greenhouse, Lever, Ashby,
              or Speedrun job URL first.
            </p>
            <p>
              If the verdict is{" "}
              <span className={CODE_CLASSES}>Strong Fit</span>, Speedrun roles
              stay collapsed so the candidate focuses on shipping their
              proof-of-work angle for that role.
            </p>
            <p>
              Only when the verdict is{" "}
              <span className={CODE_CLASSES}>Stretch</span> or{" "}
              <span className={CODE_CLASSES}>Skip</span> does the tool surface
              matched live roles from the Speedrun Talent Network and invite
              the candidate to join. Earning trust first converts better than
              slapping a signup wall on cold traffic.
            </p>
          </div>
        </article>

        <article className={ABOUT_BLOCK_CLASSES}>
          <div className="space-y-1">
            <p className="text-xs font-medium text-fg-muted">
              Existing leverage
            </p>
            <h2 className="text-sm font-semibold text-fg-base">
              How it connects to what Speedrun already built
            </h2>
          </div>
          <ul className={ABOUT_LIST_CLASSES}>
            <li>
              <span className={META_CLASSES}>
                speedrun-talent-network.com/jobs
              </span>{" "}
              and the Speedrun MCP server for live portfolio roles, with a
              committed fallback snapshot so the demo never breaks.
            </li>
            <li>
              The blunt, no-fluff voice of{" "}
              <span className={META_CLASSES}>job hunting sux</span> applied to
              candidate feedback.
            </li>
            <li>
              Client-side PDF parsing with{" "}
              <span className={META_CLASSES}>pdfjs-dist</span> so candidates
              never have to trust a random tool with their resume file, plus a
              zero-cost free-tier Gemini cascade from{" "}
              <span className={META_CLASSES}>gemini-3.5-flash-lite</span> to{" "}
              <span className={META_CLASSES}>gemini-3.8-flash</span> with BYOK
              fallback.
            </li>
          </ul>
        </article>

        <article className={ABOUT_BLOCK_CLASSES}>
          <div className="space-y-1">
            <p className="text-xs font-medium text-fg-muted">Roadmap</p>
            <h2 className="text-sm font-semibold text-fg-base">
              Where I&apos;d spend the next 2 weeks
            </h2>
          </div>
          <ul className={ABOUT_LIST_CLASSES}>
            <li>
              <strong className={ROADMAP_LEAD_CLASSES}>
                Chrome extension on ATS pages:
              </strong>{" "}
              Trigger the 30-second fit check directly on Greenhouse, Lever,
              and Ashby pages before someone clicks Apply.
            </li>
            <li>
              <strong className={ROADMAP_LEAD_CLASSES}>
                Live MCP and profile handoff:
              </strong>{" "}
              Pre-fill a candidate&apos;s Speedrun Talent Network profile
              directly from their parsed resume and audit signal when they
              click Join the Network.
            </li>
            <li>
              <strong className={ROADMAP_LEAD_CLASSES}>
                Alpha Fellowship signal:
              </strong>{" "}
              Detect early-career builders and technical students with strong
              0-to-1 side projects and route them to the Alpha Fellowship,
              Talent or Founder track.
            </li>
          </ul>
        </article>
      </div>
    </main>
  );
}
