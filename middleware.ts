import { NextResponse, type NextRequest } from "next/server";
import { isDemo } from "@/lib/config";
import { withNonce } from "@/lib/csp";
import { updateSession } from "@/lib/supabase/middleware";

// AI crawlers, scrapers and scripted clients. robots.txt already asks them to stay out; this enforces it.
// Link-preview bots (WhatsApp, Telegram…) are not on the list. Headless browsers are refused only on the live site.
const BLOCKED_AGENTS =
  /GPTBot|ChatGPT-User|OAI-SearchBot|ClaudeBot|Claude-Web|Claude-User|anthropic-ai|CCBot|PerplexityBot|Perplexity-User|Bytespider|Amazonbot|Applebot-Extended|Google-Extended|meta-externalagent|cohere-ai|Diffbot|ImagesiftBot|Omgilibot|YouBot|DataForSeoBot|AhrefsBot|SemrushBot|MJ12bot|PetalBot|scrapy|python-requests|python-httpx|aiohttp|Go-http-client|curl\/|Wget|libwww-perl|okhttp|axios\/|node-fetch|undici|HTTrack|Puppeteer|Playwright/i;
const LIVE = process.env.VERCEL_ENV === "production";

export async function middleware(request: NextRequest) {
  const agent = request.headers.get("user-agent") ?? "";
  if (!agent || BLOCKED_AGENTS.test(agent) || (LIVE && /HeadlessChrome|PhantomJS|Selenium|webdriver/i.test(agent))) {
    return new NextResponse("Automated access is not allowed.", { status: 403, headers: { "X-Robots-Tag": "noindex, nofollow, noai, noimageai" } });
  }
  const { headers, csp } = withNonce(request);
  let response: NextResponse;
  if (isDemo) {
    // Never fall back to the open demo on the live site if its keys go missing.
    if (process.env.VERCEL_ENV === "production") {
      return new NextResponse("LuxBoom is not configured.", { status: 503 });
    }
    response = NextResponse.next({ request: { headers } });
  } else {
    response = await updateSession(request, headers);
  }
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: ["/((?!sbx/|tesseract/|_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|.*\\.(?:png|jpg|svg|ico|webp)$).*)"],
};
