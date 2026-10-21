import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "./globals.css";

// Every page is rendered per request so it can carry that request's script nonce (see lib/csp.ts).
export const dynamic = "force-dynamic";

const description = "A rule-based screener for Green Dot and GD Breakout setups across NSE and BSE. Invite-only; for education, not investment advice.";

export const metadata: Metadata = {
  title: "LuxBoom",
  description,
  robots: { index: false, follow: false },
  openGraph: { title: "LuxBoom", description, siteName: "LuxBoom", type: "website", locale: "en_IN" },
  twitter: { card: "summary", title: "LuxBoom", description },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
