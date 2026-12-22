import Link from "next/link";
import {
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TAGLINE,
  getSiteUrl,
} from "@/lib/site";

const PRIMARY_CTA_CLASSES =
  "inline-flex items-center justify-center rounded-md bg-fg-base px-4 py-2.5 text-sm font-semibold text-bg-base transition-colors hover:bg-fg-base/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base";
const SECONDARY_CTA_CLASSES =
  "inline-flex items-center justify-center rounded-md border border-border-base bg-bg-surface px-4 py-2.5 text-sm font-medium text-fg-base transition-colors hover:border-border-strong hover:bg-bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg-base focus-visible:ring-offset-2 focus-visible:ring-offset-bg-base";
const META_CLASSES = "font-mono text-xs tabular-nums text-fg-base";

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: SITE_NAME,
  url: getSiteUrl().toString(),
  description: SITE_DESCRIPTION,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  isAccessibleForFree: true,
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  featureList: [
    "30-second early-stage job fit audit",
    "Client-side PDF resume parsing",
    "Greenhouse, Lever, Ashby, and Speedrun job ingestion",
    "Earned routing to Speedrun Talent Network roles",
  ],
  sameAs: [
    "https://github.com/netshcodes/speedrun-fit-check",
    "https://netsh.codes",
  ],
} as const;

const BREAKDOWN = [
  {
    term: "Supported inputs",
    body: (
      <>
        Client-side PDF resume extraction in the browser, or paste the text
        directly. Job postings load live from{" "}
        <span className={META_CLASSES}>Greenhouse</span>,{" "}
        <span className={META_CLASSES}>Lever</span>,{" "}
        <span className={META_CLASSES}>Ashby</span>, and the{" "}
        <span className={META_CLASSES}>Speedrun Talent Network</span>, with a
        raw JD paste fallback when a URL cannot be read.
      </>
    ),
  },
  {
    term: "Earned routing",
    body: (
      <>
        Strong Fit keeps the result focused on your target role. Stretch and
        Skip surface matched Speedrun Talent Network roles, so a weak fit still
        routes you somewhere useful.
      </>
    ),
  },
  {
    term: "Zero-cost architecture",
    body: (
      <>
        A free-tier Gemini cascade from{" "}
        <span className={META_CLASSES}>gemini-3.5-flash-lite</span> to{" "}
        <span className={META_CLASSES}>gemini-3.8-flash</span>, with BYOK
        fallback for DeepSeek, Gemini, OpenAI, or Anthropic keys.
      </>
    ),
  },
] as const;

export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(STRUCTURED_DATA).replace(/</g, "\\u003c"),
        }}
      />
      <main className="mx-auto flex w-full max-w-4xl flex-col gap-14 px-4 py-14 sm:px-6 sm:py-20">
        <section className="space-y-6">
          <h1 className="max-w-3xl text-3xl font-bold tracking-tight text-fg-base sm:text-5xl">
            {SITE_TAGLINE}
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-fg-muted sm:text-lg">
            Speedrun Fit Check is a 30-second early-stage job-fit auditor. It
            scores 0-to-1 ownership, flags real dealbreakers, gives one
            concrete proof-of-work angle, and routes weak fits to live a16z
            speedrun roles.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Link href="/audit" className={PRIMARY_CTA_CLASSES}>
              Run fit check
            </Link>
            <Link href="/demo" className={SECONDARY_CTA_CLASSES}>
              Try demo mode
            </Link>
          </div>
        </section>

        <section aria-labelledby="how-it-works-heading" className="space-y-4">
          <h2
            id="how-it-works-heading"
            className="text-base font-semibold text-fg-base"
          >
            How it works
          </h2>
          <dl className="divide-y divide-border-base border-y border-border-base">
            {BREAKDOWN.map((item) => (
              <div
                key={item.term}
                className="grid gap-2 py-4 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-6"
              >
                <dt className="text-sm font-medium text-fg-base">
                  {item.term}
                </dt>
                <dd className="text-sm leading-relaxed text-fg-muted">
                  {item.body}
                </dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
    </>
  );
}
