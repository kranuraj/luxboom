// Members sign in with a username and password that the admin creates.
// Supabase sign-in needs an email address, so each username maps to an internal one under this
// domain. Nothing is ever sent there. Keep the domain fixed: changing it would lock members out.
export const MEMBER_EMAIL_DOMAIN = "members.luxboom.app";

/** The member's login: 2–40 letters, numbers, dots, dashes or underscores. */
export const USERNAME = /^[a-z0-9._-]{2,40}$/;
export const PASSWORD_MIN = 10; // matches Supabase → Auth → minimum password length

export const normalizeUsername = (value: string) => value.trim().replace(/^@/, "").toLowerCase();

/** What the login box accepts: a username, or a full email address (the admin's own account). */
export function loginEmail(input: string) {
  const v = input.trim().replace(/^@/, "").toLowerCase();
  return v.includes("@") ? v : `${v}@${MEMBER_EMAIL_DOMAIN}`;
}

export const memberEmail = (username: string) => `${username}@${MEMBER_EMAIL_DOMAIN}`;

/** True for the internal addresses behind usernames, which are never shown. */
export const isMemberEmail = (email: string | null | undefined) => Boolean(email?.endsWith(`@${MEMBER_EMAIL_DOMAIN}`));

export function checkUsername(value: string): string | null {
  return USERNAME.test(value) ? null : "Username: letters, numbers, dots, dashes or underscores, 2 to 40 characters.";
}

export function checkPassword(value: string): string | null {
  return value.length >= PASSWORD_MIN && value.length <= 72 ? null : `Password: at least ${PASSWORD_MIN} characters.`;
}

// Short, everyday words for temporary passwords (5–6 letters, easy to read out and type), plus 5 digits.
const WORDS = [
  "apple", "amber", "beach", "berry", "bloom", "brave", "cedar", "cloud", "coral", "daisy",
  "dream", "eagle", "earth", "flame", "frost", "grape", "green", "happy", "honey", "lemon",
  "light", "lotus", "mango", "maple", "melon", "metro", "money", "music", "ocean", "olive",
  "orbit", "panda", "pearl", "piano", "pilot", "plant", "power", "quiet", "radio", "river",
  "robin", "royal", "rocket", "sandy", "silver", "smile", "solar", "spark", "spice", "stone",
  "storm", "sugar", "sunny", "swift", "table", "tiger", "toast", "tulip", "valley", "velvet",
  "water", "whale", "winter", "yellow", "zebra", "bright", "candle", "garden", "island", "jungle",
];

/**
 * A temporary password that's easy to share and type: an everyday word and three digits,
 * e.g. "maple482". Members choose their own at first sign-in.
 */
export function generatePassword() {
  const [w, n] = crypto.getRandomValues(new Uint32Array(2));
  const word = WORDS[w % WORDS.length];
  const digits = String(10000 + (n % 90000));
  return `${word}${digits}`;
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
 * app_metadata, which only the server can write (supabase/launch.sql copies over older logins' flags).
 */
export function isTempPassword(appMeta: unknown) {
  return (appMeta as Meta)?.temp_password === true;
}
