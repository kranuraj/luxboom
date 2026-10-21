// "Remember me on this device". On (the default): the sign-in cookies last as long as Supabase
// allows (about 400 days), so members stay signed in. Off: they become browser-session cookies
// that are dropped when the browser is closed. The choice itself lives in this cookie.
export const REMEMBER_COOKIE = "lb_remember";

type CookieOptions = { maxAge?: number; expires?: Date | string | number; [key: string]: unknown };

// Sign-in cookies only travel over HTTPS (local development runs on plain http).
const SECURE = process.env.NODE_ENV !== "development";

/** Cookie options for a sign-in cookie, honouring the member's choice. Deletions are left alone. */
export function withRemember<T extends CookieOptions | undefined>(options: T, remember: boolean): T {
  if (!options) return options;
  const secured = (SECURE ? { ...options, secure: true } : options) as T & CookieOptions;
  if (remember || secured.maxAge === 0) return secured;
  const { maxAge: _maxAge, expires: _expires, ...rest } = secured; // eslint-disable-line @typescript-eslint/no-unused-vars
  return rest as T;
}
