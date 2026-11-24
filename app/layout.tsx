import type { Metadata, Viewport } from "next";
import { GeistMono } from "geist/font/mono";
import { GeistSans } from "geist/font/sans";
import { cookies } from "next/headers";
import "./globals.css";
import { ServiceWorker } from "@/components/ServiceWorker";
import { AppCheck } from "@/components/AppCheck";
import { ChartPicker } from "@/components/ChartPicker";

// Every page is rendered per request so it can carry that request's script nonce (see lib/csp.ts).
export const dynamic = "force-dynamic";

const description = "A rule-based screener for GD and GD Breakout setups across NSE and BSE. Invite-only; for education, not investment advice.";

// Link previews (WhatsApp, Telegram, X, LinkedIn) need absolute image addresses.
const siteUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000";
const preview = { url: "/og.png?v=2", width: 1200, height: 630, alt: "LuxBoom stock screener: GD and GD Breakout setups across NSE and BSE" };

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "LuxBoom",
  description,
  robots: { index: false, follow: false },
  openGraph: { title: "LuxBoom · Stock screener", description, siteName: "LuxBoom", type: "website", locale: "en_IN", url: "/", images: [preview] },
  twitter: { card: "summary_large_image", title: "LuxBoom · Stock screener", description, images: [preview.url] },
  // Added to the home screen, it opens full screen with its own name.
  appleWebApp: { capable: true, title: "LuxBoom", statusBarStyle: "default" },
  applicationName: "LuxBoom",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
  // Full screen on notched phones; the top bar and bottom tab bar pad themselves clear of the edges.
  viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Light / dark / system, picked on the profile page and kept in a cookie, so the page arrives in it.
  const saved = (await cookies()).get("lb_theme")?.value;
  const theme = saved === "dark" || saved === "system" ? saved : "light";
  return (
    <html lang="en-IN" className={`${GeistSans.variable} ${GeistMono.variable}`} data-theme={theme}>
      <body>
        {children}
        <ServiceWorker />
        <AppCheck />
        <ChartPicker />
      </body>
    </html>
  );
}
