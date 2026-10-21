import { createBrowserClient, parseCookieHeader, serializeCookieHeader } from "@supabase/ssr";
import { supabaseAnonKey, supabaseUrl } from "@/lib/config";
import { REMEMBER_COOKIE, withRemember } from "@/lib/remember";

export function createClient() {
  return createBrowserClient(supabaseUrl, supabaseAnonKey, {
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
