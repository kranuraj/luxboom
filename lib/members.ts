// Members sign in with a username and password that the admin creates.
// Supabase sign-in needs an email address, so each username maps to an internal one under this
// domain. Nothing is ever sent there. Keep the domain fixed: changing it would lock members out.
export const MEMBER_EMAIL_DOMAIN = "members.luxboom.app";

/** The member's TradingView username, which is also their login: 2–40 letters, numbers, dots, dashes or underscores. */
export const USERNAME = /^[a-z0-9._-]{2,40}$/;
export const PASSWORD_MIN = 8;

export const normalizeUsername = (value: string) => value.trim().replace(/^@/, "").toLowerCase();

/** What the login box accepts: a username, or a full email address (the admin's own account). */
export function loginEmail(input: string) {
  const v = input.trim().toLowerCase();
  return v.includes("@") ? v : `${v}@${MEMBER_EMAIL_DOMAIN}`;
}

export const memberEmail = (username: string) => `${username}@${MEMBER_EMAIL_DOMAIN}`;

/** True for the internal addresses behind usernames, which are never shown. */
export const isMemberEmail = (email: string | null | undefined) => Boolean(email?.endsWith(`@${MEMBER_EMAIL_DOMAIN}`));

export function checkUsername(value: string): string | null {
  return USERNAME.test(value) ? null : "Username: their TradingView username (letters, numbers, dots, dashes or underscores).";
}

export function checkPassword(value: string): string | null {
  return value.length >= PASSWORD_MIN && value.length <= 72 ? null : `Password: at least ${PASSWORD_MIN} characters.`;
}

/** An easy-to-read random password, without look-alike characters (0/O, 1/l/I). */
export function generatePassword(length = 10) {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

/** How a login is shown in the app: "@username" for members, the email for the admin's own account. */
export function displayLogin(email: string | null | undefined) {
  if (!email) return null;
  // The username is the part before the internal domain, so the display can't drift from the login.
  return isMemberEmail(email) ? `@${email.split("@")[0]}` : email;
}

type Meta = Record<string, unknown> | null | undefined;

/**
 * Whether the member is still on a temporary password from the admin. The flag lives in
 * app_metadata, which only the server can write; logins made before that move kept it in
 * user_metadata, which is honoured only when app_metadata doesn't say.
 */
export function isTempPassword(appMeta: unknown, userMeta: unknown) {
  const app = appMeta as Meta;
  if (app && typeof app.temp_password === "boolean") return app.temp_password;
  return (userMeta as Meta)?.temp_password === true;
}
