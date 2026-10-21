// "Remember me on this device". On (the default): the sign-in cookies last as long as Supabase
// allows (about 400 days), so members stay signed in. Off: they become browser-session cookies
// that are dropped when the browser is closed. The choice itself lives in this cookie.
export const REMEMBER_COOKIE = "lb_remember";

type CookieOptions = { maxAge?: number; expires?: Date | string | number; [key: string]: unknown };

/** Cookie options for a sign-in cookie, honouring the member's choice. Deletions are left alone. */
export function withRemember<T extends CookieOptions | undefined>(options: T, remember: boolean): T {
  if (remember || !options || options.maxAge === 0) return options;
  const { maxAge: _maxAge, expires: _expires, ...rest } = options; // eslint-disable-line @typescript-eslint/no-unused-vars
  return rest as T;
}
