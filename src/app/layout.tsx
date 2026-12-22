import type { Metadata } from "next";
import { MotionProvider } from "@/components/MotionProvider";
import { SiteNav } from "@/components/SiteNav";
import "./globals.css";

export const metadata: Metadata = {
  title: "Speedrun Fit Check",
  description:
    "A 30-second, brutally honest early-stage job fit audit. No buzzword bingo, no corporate fluff.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className="bg-bg-base font-sans text-fg-base antialiased"
        suppressHydrationWarning
      >
        <MotionProvider>
          <SiteNav />
          {children}
        </MotionProvider>
      </body>
    </html>
  );
}
