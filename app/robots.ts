import type { MetadataRoute } from "next";

// Invite-only: nothing here is for search engines (the pages also carry noindex).
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}
