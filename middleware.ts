import { NextResponse, type NextRequest } from "next/server";
import { isDemo } from "@/lib/config";
import { withNonce } from "@/lib/csp";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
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
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|.*\\.(?:png|jpg|svg|ico)$).*)"],
};
