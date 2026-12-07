import type { Metadata } from "next";
import "./globals.css";
import { BoltConciergeWidget } from "@/components/ui/BoltConciergeWidget";

export const metadata: Metadata = {
  title: {
    default: "EVOALLIANCE — Where Connections Become Opportunities",
    template: "%s | EVOALLIANCE — The Intelligent Business Network",
  },
  description:
    "EVOALLIANCE is an intelligent business network within EVOBRAND ONE connecting entrepreneurs, executives, organizations, and strategic partners in Dallas-Fort Worth and nationwide.",
  icons: {
    icon: "/favicon-2026.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-full flex flex-col bg-obsidian text-white">
        {children}
        <BoltConciergeWidget />
      </body>
    </html>
  );
}
