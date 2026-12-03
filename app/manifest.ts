import type { MetadataRoute } from "next";

// Lets members add LuxBoom to their home screen and open it full screen, like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "LuxBoom",
    short_name: "LuxBoom",
    description: "GD, GD Breakout, retest, relative strength and theme screener for NSE and BSE.",
    // Opens on the chart (today's GD Breakout stocks); Back goes to the screener.
    start_url: "/?open=chart",
    scope: "/",
    display: "standalone",
    display_override: ["standalone"],
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#ffffff",
    categories: ["finance", "education"],
    icons: [
      // The round logo on its own: launcher icon and the splash screen shown while the app opens.
      { src: "/app-icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app-icons/icon-384.png", sizes: "384x384", type: "image/png", purpose: "any" },
      { src: "/app-icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/app-icons/icon-1024.png", sizes: "1024x1024", type: "image/png", purpose: "any" },
      // With a white safe area, for Android's shaped (circle / squircle) icons.
      { src: "/app-icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/app-icons/maskable-1024.png", sizes: "1024x1024", type: "image/png", purpose: "maskable" },
    ],
  };
}
