import type { Metadata } from "next";
import { routeMetadata } from "@/lib/site";

const TITLE = "Demo Mode";
const DESCRIPTION =
  "See Speedrun Fit Check in action with three sample roles: Strong Fit, Stretch, and Skip. Instant precomputed verdicts, proof-of-work angles, and earned routing with no LLM calls.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  ...routeMetadata({
    title: `${TITLE} | Speedrun Fit Check`,
    description: DESCRIPTION,
    path: "/demo",
  }),
};

export default function DemoLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
