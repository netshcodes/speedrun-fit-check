import type { Metadata } from "next";

export const SITE_NAME = "Speedrun Fit Check";
export const SITE_TITLE =
  "Speedrun Fit Check | 30-second early-stage job fit audit";
export const SITE_TAGLINE = "Know if the startup job fits before you apply.";
export const SITE_DESCRIPTION =
  "Blunt 30-second early-stage job fit audit. Score 0-to-1 ownership, flag dealbreakers, get a proof-of-work angle, and find live a16z speedrun roles.";
export const OG_IMAGE_ALT =
  "Speedrun Fit Check: know if the startup job fits before you apply.";

export const SITE_KEYWORDS = [
  "early-stage job fit",
  "startup job audit",
  "founding engineer jobs",
  "a16z speedrun",
  "Speedrun Talent Network",
  "proof of work",
  "resume fit check",
  "Greenhouse job audit",
  "Lever job audit",
  "Ashby job audit",
];

function normalizeUrl(raw: string): string {
  return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
}

/**
 * Resolves the public origin for canonical URLs, Open Graph, sitemap, and
 * robots. Prefers `NEXT_PUBLIC_SITE_URL`, then Vercel's system env vars, and
 * falls back to localhost for local development.
 */
export function getSiteUrl(): URL {
  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_URL,
  ];

  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (!trimmed) continue;
    try {
      return new URL(normalizeUrl(trimmed));
    } catch {
      continue;
    }
  }

  return new URL("http://localhost:3000");
}

/**
 * Shared canonical, Open Graph, and Twitter metadata for a route. Keeps the
 * social card image and canonical URL consistent across every page.
 */
export function routeMetadata({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}): Pick<Metadata, "alternates" | "openGraph" | "twitter"> {
  return {
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "en_US",
      url: path,
      title,
      description,
      images: [
        {
          url: "/opengraph-image.png",
          width: 1200,
          height: 630,
          alt: OG_IMAGE_ALT,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [
        {
          url: "/twitter-image.png",
          width: 1200,
          height: 630,
          alt: OG_IMAGE_ALT,
        },
      ],
    },
  };
}
