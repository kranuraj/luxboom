import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import "./globals.css";

// Every page is rendered per request so it can carry that request's script nonce (see lib/csp.ts).
export const dynamic = "force-dynamic";

const description = "A rule-based screener for Green Dot and GD Breakout setups across NSE and BSE. Invite-only; for education, not investment advice.";

// Link previews (WhatsApp, Telegram, X, LinkedIn) need absolute image addresses.
const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000";
const preview = { url: "/og.png", width: 1200, height: 630, alt: "LuxBoom stock screener: Green Dot and GD Breakout setups across NSE and BSE" };

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "LuxBoom",
  description,
  robots: { index: false, follow: false },
  openGraph: { title: "LuxBoom · Stock screener", description, siteName: "LuxBoom", type: "website", locale: "en_IN", url: "/", images: [preview] },
  twitter: { card: "summary_large_image", title: "LuxBoom · Stock screener", description, images: [preview.url] },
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
