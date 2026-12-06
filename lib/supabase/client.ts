import { createBrowserClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { supabaseAnonKey, supabaseUrl } from "@/lib/config";
import { REMEMBER_COOKIE, withRemember } from "@/lib/remember";

// Some networks block supabase.co. When a direct request can't get through, the same request goes through
// this site (/sbx, passed on to Supabase by next.config.ts), and this browser keeps using that route.
const RELAY_KEY = "lb_sb_relay";
const base = supabaseUrl.replace(/\/$/, "");
function relayed(url: string) {
  return `${window.location.origin}/sbx${url.slice(base.length)}`;
}
function relayOn(): boolean {
  try {
    return window.localStorage.getItem(RELAY_KEY) === "1";
  } catch {
    return false;
  }
}
export const relayFetch: typeof fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (!base || !url.startsWith(base)) return fetch(input, init);
  const viaRelay = () => fetch(input instanceof Request ? new Request(relayed(url), input) : relayed(url), init);
  if (relayOn()) return viaRelay();
  try {
    return await fetch(input, init);
  } catch (e) {
    // A network failure (not an HTTP error): blocked, or offline. Try the relay; remember it if it works.
    if (init?.signal?.aborted) throw e;
    const res = await viaRelay();
    try {
      window.localStorage.setItem(RELAY_KEY, "1");
    } catch {
      // private mode: this visit only
    }
    return res;
  }
};

export function createClient() {
  return createBrowserClient(supabaseUrl, supabaseAnonKey, {
    global: { fetch: relayFetch },
    cookies: {
      getAll() {
        return parseCookieHeader(document.cookie).map(({ name, value }) => ({ name, value: value ?? "" }));
      },
      setAll(cookiesToSet) {
        const remember = !document.cookie.split("; ").includes(`${REMEMBER_COOKIE}=0`);
        cookiesToSet.forEach(({ name, value, options }) => {
          document.cookie = serializeCookieHeader(name, value, withRemember(options, remember));
        });
      },
    },
  });
}
