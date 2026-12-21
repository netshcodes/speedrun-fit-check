import type { Metadata } from "next";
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
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
