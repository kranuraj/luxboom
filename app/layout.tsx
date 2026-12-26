import { BAR } from "@/lib/site-theme";
import { Recorder } from "@/components/Recorder";
import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { TermsGate } from "@/components/TermsGate";
import { TERMS_HEADER } from "@/lib/terms-default";
import { getCurrentTerms } from "@/lib/terms-store";
import "./globals.css";
import "./look.css";
import { ServiceWorker } from "@/components/ServiceWorker";
import { AppCheck } from "@/components/AppCheck";
import { ChartPicker } from "@/components/ChartPicker";
import { Toaster } from "@/components/Toaster";
import { ExpiryReminder } from "@/components/ExpiryReminder";
import { isDemo, supabaseUrl } from "@/lib/config";
import { preconnect } from "react-dom";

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

export async function generateViewport(): Promise<Viewport> {
  const saved = (await cookies()).get("lb_theme")?.value;
  return {
    width: "device-width",
    initialScale: 1,
    // The phone's status bar matches the page; a change of theme updates it in place (lib/site-theme.ts).
    themeColor:
      saved === "dark"
        ? BAR.dark
        : saved === "system"
          ? [
              { media: "(prefers-color-scheme: light)", color: BAR.light },
              { media: "(prefers-color-scheme: dark)", color: BAR.dark },
            ]
          : BAR.light,
    // Full screen on notched phones; the top bar and bottom tab bar pad themselves clear of the edges.
    viewportFit: "cover",
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The browser reads the lists straight from the database: open that connection while the page loads.
  if (!isDemo) preconnect(new URL(supabaseUrl).origin, { crossOrigin: "anonymous" });
  // Light / dark / system, picked on the profile page and kept in a cookie, so the page arrives in it.
  const saved = (await cookies()).get("lb_theme")?.value;
  const theme = saved === "dark" || saved === "system" ? saved : "light";
  // Newer Terms of use: a pop-up over the page the member is on, never a sign-out or a trip elsewhere.
  const terms = (await headers()).get(TERMS_HEADER) === "1" ? await getCurrentTerms() : null;
  return (
    <html lang="en-IN" data-theme={theme}>
      <body>
        {children}
        {terms && <TermsGate terms={terms} updated stay />}
        <ServiceWorker />
        <AppCheck />
        <ChartPicker />
        <Toaster />
        <Recorder />
        {/* A few days before a member's access ends: a small, closable reminder (at most once a day, three times). */}
        {!isDemo && !terms && <ExpiryReminder />}
      </body>
    </html>
  );
}
