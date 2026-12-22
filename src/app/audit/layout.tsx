import type { Metadata } from "next";
import { routeMetadata } from "@/lib/site";

const TITLE = "Run a fit check";
const DESCRIPTION =
  "Audit your resume against any Greenhouse, Lever, Ashby, or Speedrun job URL. Get a blunt early-stage verdict, 3 green flags, dealbreaker gaps, and one proof-of-work angle.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  ...routeMetadata({
    title: `${TITLE} | Speedrun Fit Check`,
    description: DESCRIPTION,
    path: "/audit",
  }),
};

export default function AuditLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
