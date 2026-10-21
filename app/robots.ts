import type { MetadataRoute } from "next";

// Invite-only: search engines stay out (the pages also carry noindex), but link-preview bots may
// read the page head and the preview image so shared links show a card.
const PREVIEW_BOTS = ["facebookexternalhit", "Facebot", "WhatsApp", "Twitterbot", "LinkedInBot", "TelegramBot", "Slackbot", "Discordbot"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: PREVIEW_BOTS, allow: "/" },
      { userAgent: "*", disallow: "/" },
    ],
  };
}
