"use server";

import { logEvent } from "@/lib/security";
import { revalidatePath } from "next/cache";
import { ALL_CHART_LINKS, ALL_EXCHANGES, isDemo } from "@/lib/config";
import { checkPassword, checkUsername, memberEmail, normalizeUsername } from "@/lib/members";
import { todayIST } from "@/lib/dates";
import { createAdminClient } from "@/lib/supabase/admin";
import { seedBuiltInTerms } from "@/lib/terms-store";
import { createClient } from "@/lib/supabase/server";

type Status = "pending" | "approved" | "removed";

/** A failure whose message is written for the admin; anything else is logged and kept generic. */
class ActionError extends Error {}

function failure(e: unknown) {
  if (e instanceof ActionError) return e.message;
  console.error("admin action:", e);
  return "Something went wrong. Try again in a moment.";
}

async function requireAdmin() {
  if (isDemo) throw new ActionError("Admin actions are off in demo mode.");
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new ActionError("Your session ended. Sign in again.");
  const { data: me } = await supabase.from("profiles").select("is_admin").eq("id", data.user.id).maybeSingle();
  if (!me?.is_admin) {
    await logEvent("admin_denied", { userId: data.user.id }, "Admin action refused: not an admin");
    throw new ActionError("Admins only.");
  }
  return supabase;
}

export async function setStatus(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "") as Status;
  if (!UUID.test(id) || !["pending", "approved", "removed"].includes(status)) return { ok: false, message: "Unknown member." };
  try {
    const supabase = await requireAdmin();
    const { data, error } = await supabase.from("profiles").update({ status }).eq("id", id).eq("is_admin", false).select("id");
    if (error || !data?.length) return { ok: false, message: "Couldn't update this member. Refresh and try again." };
    // Removed or sent back to waiting: sign them out everywhere now, not when their access is next checked.
    if (status !== "approved") await endSessions(createAdminClient(), id);
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
  revalidatePath("/admin");
  return { ok: true, message: "Saved." };
}

export async function saveLookback(_: unknown, formData: FormData): Promise<{ ok: boolean; message: string }> {
  const days = Math.round(Number(formData.get("days")));
  if (!Number.isFinite(days) || days < 7 || days > 365) {
    return { ok: false, message: "Enter a number of days between 7 and 365." };
  }
  let before = days;
  try {
    const supabase = await requireAdmin();
    const { data: old } = await supabase.from("settings").select("value").eq("key", "lookback_days").maybeSingle();
    if (Number.isFinite(Number(old?.value))) before = Number(old?.value);
    const { error } = await supabase.from("settings").upsert({ key: "lookback_days", value: days });
    if (error) return { ok: false, message: "Couldn't save. Try again." };
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
  revalidatePath("/admin");
  revalidatePath("/");
  // Older signals were already cleared by the scanner, so a longer range fills in from the next update.
  return {
    ok: true,
    message: days > before ? `Saved. Members see up to the last ${days} days from the next update.` : `Saved. Members now see the last ${days} days.`,
  };
}

export async function saveExchanges(_: unknown, formData: FormData): Promise<{ ok: boolean; message: string }> {
  const on = ALL_EXCHANGES.filter((ex) => formData.get(ex) === "on");
  if (on.length === 0) return { ok: false, message: "Keep at least one exchange on." };
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("settings").upsert({ key: "exchanges", value: on });
    if (error) return { ok: false, message: "Couldn't save. Run the exchanges SQL in Supabase first, then try again." };
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
  revalidatePath("/admin");
  revalidatePath("/");
  return {
    ok: true,
    message:
      on.length === 2
        ? "Saved. Members see NSE and BSE; updates by 13:00 and 16:45 IST."
        : `Saved. Members see ${on[0]} only; updates by 10:00, 12:00, 14:00 and 16:45 IST.`,
  };
}

/** LuxSuper's channel in the screeners' small charts, for everyone. */
export async function setMiniLuxSuper(on: boolean): Promise<{ ok: boolean; message: string }> {
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("settings").upsert({ key: "mini_luxsuper", value: Boolean(on) });
    if (error) return { ok: false, message: "Couldn't save. Run supabase/mini-luxsuper.sql in Supabase first, then try again." };
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
  return { ok: true, message: on ? "Small charts now show the LuxSuper channel." : "Small charts no longer show the LuxSuper channel." };
}

/** Where a stock name opens for members: LuxChart, TradingView, or a choice of both. */
export async function saveChartLinks(_: unknown, formData: FormData): Promise<{ ok: boolean; message: string }> {
  const on = ALL_CHART_LINKS.filter((c) => formData.get(c) === "on");
  if (on.length === 0) return { ok: false, message: "Keep at least one chart on." };
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("settings").upsert({ key: "chart_links", value: on });
    if (error) return { ok: false, message: "Couldn't save. Run supabase/settings-keys.sql in Supabase first, then try again." };
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
  revalidatePath("/admin");
  revalidatePath("/");
  return {
    ok: true,
    message:
      on.length === 2
        ? "Saved. Tapping a stock asks: LuxChart or TradingView."
        : `Saved. Tapping a stock opens ${on[0] === "lux" ? "LuxChart" : "TradingView"} straight away.`,
  };
}

export type MemberState = { ok: boolean; message: string; username?: string; password?: string; expires?: string | null } | null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const taken = (message: string) => /already|exists|duplicate|registered/i.test(message);

/** Runs an admin-only change; turns failures into a message for the form. */
async function asAdmin(run: () => Promise<MemberState>): Promise<MemberState> {
  try {
    await requireAdmin();
    const result = await run();
    revalidatePath("/admin");
    return result;
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
}

/**
 * Signs a person out everywhere (or everywhere but `keep`), via a database function only the
 * server key can call. Quietly skipped if supabase/security-2.sql hasn't been run yet.
 */
async function endSessions(admin: ReturnType<typeof createAdminClient>, userId: string, keep?: string) {
  await admin.rpc("end_sessions", { p_user: userId, p_keep: keep ?? null });
}

/** Admin login changes never touch admin accounts; those are managed from their own profile. */
async function memberTarget(id: string) {
  if (!UUID.test(id)) throw new ActionError("Unknown member.");
  const admin = createAdminClient();
  const { data } = await admin.from("profiles").select("is_admin, status").eq("id", id).maybeSingle();
  if (!data) throw new ActionError("Unknown member.");
  if (data.is_admin) throw new ActionError("Admin logins are changed from Your profile.");
  return Object.assign(admin, { targetStatus: data.status as Status });
}

/** "" → no expiry; otherwise a YYYY-MM-DD date that isn't in the past (India time). */
function readExpiry(formData: FormData): { value: string | null } | { error: string } {
  const raw = String(formData.get("expires") ?? "").trim();
  if (!raw) return { value: null };
  // Round-trip the date so impossible ones like 2026-02-31 are caught here, not by the database.
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(Date.parse(raw)) && new Date(`${raw}T00:00:00Z`).toISOString().slice(0, 10) === raw;
  if (!valid) return { error: "Pick a valid expiry date." };
  if (raw < todayIST()) return { error: "The expiry date is in the past." };
  return { value: raw };
}

export async function createMember(_: MemberState, formData: FormData): Promise<MemberState> {
  const username = normalizeUsername(String(formData.get("username") ?? ""));
  const password = String(formData.get("password") ?? "");
  const expiry = readExpiry(formData);
  const problem = checkUsername(username) ?? checkPassword(password) ?? ("error" in expiry ? expiry.error : null);
  if (problem || "error" in expiry) return { ok: false, message: problem ?? "" };

  return asAdmin(async () => {
    const admin = createAdminClient();
    const { data, error } = await admin.auth.admin.createUser({
      email: memberEmail(username),
      password,
      email_confirm: true,
      // Kept in app_metadata, which only the server can change. temp_password: the member chooses
      // their own password at first sign-in. created_by_admin: the database approves only these.
      app_metadata: { created_by_admin: true, temp_password: true },
    });
    if (error || !data.user) {
      return { ok: false, message: error && taken(error.message) ? `The username “${username}” is taken.` : "Couldn't create the member. Try again." };
    }
    // The sign-up trigger has made a pending profile; approve it.
    const { error: profileError } = await admin
      .from("profiles")
      .upsert({ id: data.user.id, email: memberEmail(username), username, tradingview_username: username, status: "approved", expires_at: expiry.value });
    if (profileError) {
      await admin.auth.admin.deleteUser(data.user.id);
      if (profileError.code === "23505") return { ok: false, message: `The username “${username}” is taken.` };
      return { ok: false, message: "Couldn't save the member. Try again." };
    }
    return { ok: true, message: `${username} can sign in now.`, username, password, expires: expiry.value };
  });
}

export async function setExpiry(_: MemberState, formData: FormData): Promise<MemberState> {
  const id = String(formData.get("id") ?? "");
  const expiry = readExpiry(formData);
  if ("error" in expiry) return { ok: false, message: expiry.error };

  return asAdmin(async () => {
    const admin = await memberTarget(id);
    const { error } = await admin.from("profiles").update({ expires_at: expiry.value }).eq("id", id);
    if (error) return { ok: false, message: "Couldn't save the expiry. Try again." };
    return { ok: true, message: expiry.value ? `Access ends after ${expiry.value}.` : "No expiry: access stays until you change it." };
  });
}

export async function changeUsername(_: MemberState, formData: FormData): Promise<MemberState> {
  const id = String(formData.get("id") ?? "");
  const username = normalizeUsername(String(formData.get("username") ?? ""));
  const problem = checkUsername(username);
  if (problem) return { ok: false, message: problem };

  return asAdmin(async () => {
    const admin = await memberTarget(id);
    const { data: clash } = await admin.from("profiles").select("id").eq("username", username).neq("id", id).maybeSingle();
    if (clash) return { ok: false, message: `The username “${username}” is taken.` };
    const { data: current } = await admin.auth.admin.getUserById(id);
    const previousEmail = current.user?.email;
    const { error } = await admin.auth.admin.updateUserById(id, { email: memberEmail(username), email_confirm: true });
    if (error) return { ok: false, message: taken(error.message) ? `The username “${username}” is taken.` : "Couldn't change the username. Try again." };
    const { error: profileError } = await admin
      .from("profiles")
      .update({ username, tradingview_username: username, email: memberEmail(username) })
      .eq("id", id);
    if (profileError) {
      // Put the login back so the login and the profile never disagree.
      if (previousEmail) await admin.auth.admin.updateUserById(id, { email: previousEmail, email_confirm: true });
      return { ok: false, message: profileError.code === "23505" ? `The username “${username}” is taken.` : "Couldn't change the username. Try again." };
    }
    // The old username no longer works, so sign them out everywhere.
    await endSessions(admin, id);
    return { ok: true, message: `Username changed to ${username}. Password unchanged.`, username };
  });
}

export async function resetPassword(_: MemberState, formData: FormData): Promise<MemberState> {
  const id = String(formData.get("id") ?? "");
  const password = String(formData.get("password") ?? "");
  const problem = checkPassword(password);
  if (problem) return { ok: false, message: problem };

  return asAdmin(async () => {
    const admin = await memberTarget(id);
    const { data: current } = await admin.auth.admin.getUserById(id);
    const { error } = await admin.auth.admin.updateUserById(id, {
      password,
      app_metadata: { ...current.user?.app_metadata, temp_password: true },
    });
    if (error) return { ok: false, message: "Couldn't set the password. Try again." };
    // Whoever was signed in with the old password is signed out, and their saved devices are cleared,
    // so they can sign in again from whichever phone or computer they have now.
    await endSessions(admin, id);
    await admin.from("member_devices").delete().eq("user_id", id);
    await admin.from("profiles").update({ active_session: null }).eq("id", id);
    await admin.from("profiles").update({ active_sessions: null }).eq("id", id);
    return { ok: true, message: "Temporary password set and devices cleared. They'll choose their own password at next sign-in.", password };
  });
}

/**
 * Erases a removed member for good: their login and profile (the profile goes with the login).
 * Their terms agreement records stay, as evidence of what they agreed to.
 */
export async function deleteMember(formData: FormData): Promise<{ ok: boolean; message: string }> {
  const id = String(formData.get("id") ?? "");
  try {
    await requireAdmin();
    const admin = await memberTarget(id);
    if (admin.targetStatus !== "removed") return { ok: false, message: "Remove the member first, then delete them." };
    await endSessions(admin, id);
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) {
      console.error("deleteMember:", error.message);
      return { ok: false, message: "Couldn't delete this member. Try again." };
    }
    // In case the profile isn't tied to the login (older databases).
    await admin.from("profiles").delete().eq("id", id);
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
  revalidatePath("/admin");
  return { ok: true, message: "Deleted." };
}

const TERMS_MAX = 60_000;

/** Publishes new Terms of use as the next version; everyone is asked to agree again. */
export async function publishTerms(_: unknown, formData: FormData): Promise<{ ok: boolean; message: string; version?: number }> {
  const body = String(formData.get("body") ?? "").replace(/\r\n?/g, "\n").trim();
  if (body.length < 200) return { ok: false, message: "The terms look too short. Paste the full text." };
  if (body.length > TERMS_MAX) return { ok: false, message: "The terms are too long." };
  try {
    const supabase = await requireAdmin();
    const { data: me } = await supabase.auth.getUser();
    const admin = createAdminClient();
    // Store the built-in version first if it's newer, so the new version follows on from it.
    const latest = await seedBuiltInTerms(admin);
    if (!latest) return { ok: false, message: "Couldn't read the terms. Run supabase/terms-2.sql in Supabase first." };
    if (latest.body.trim() === body) return { ok: false, message: "Nothing changed: these are the current terms." };
    const version = latest.version + 1;
    const { error } = await admin.from("terms_documents").insert({ version, body, created_by: me.user?.id ?? null });
    if (error) return { ok: false, message: error.code === "23505" ? "Someone just published a version. Reload and try again." : "Couldn't publish. Try again." };
    revalidatePath("/terms");
    return { ok: true, message: `Published version ${version}. Members will be asked to agree on their next visit.`, version };
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
}

// ───────── Themes ─────────

export type ThemeState = { ok: boolean; message: string } | null;

/** NSE symbols include & and -, e.g. M&M, BAJAJ-AUTO. */
const SYMBOL = /^[A-Z0-9&-]{1,20}$/;
const MAX_THEME_SYMBOLS = 60;

/** Symbols from a textarea: split on commas, spaces or new lines; "NSE:" prefixes dropped; no repeats. */
function parseThemeSymbols(raw: string): { symbols: string[]; bad: string[] } {
  const seen = new Set<string>();
  const bad: string[] = [];
  for (const part of raw.split(/[\s,;]+/)) {
    const sym = part.trim().toUpperCase().replace(/^NSE:/, "");
    if (!sym) continue;
    if (!SYMBOL.test(sym)) bad.push(part.trim());
    else seen.add(sym);
  }
  return { symbols: [...seen], bad };
}

export async function saveTheme(_: ThemeState, formData: FormData): Promise<ThemeState> {
  const idRaw = String(formData.get("id") ?? "");
  const id = idRaw ? Number(idRaw) : null;
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 40) return { ok: false, message: "Give the theme a name of 2 to 40 characters." };
  const { symbols, bad } = parseThemeSymbols(String(formData.get("symbols") ?? ""));
  if (bad.length) return { ok: false, message: `These don't look like NSE symbols: ${bad.slice(0, 5).join(", ")}.` };
  if (symbols.length === 0) return { ok: false, message: "Add at least one NSE symbol." };
  if (symbols.length > MAX_THEME_SYMBOLS) return { ok: false, message: `Up to ${MAX_THEME_SYMBOLS} symbols per theme (this has ${symbols.length}).` };
  if (id !== null && !Number.isInteger(id)) return { ok: false, message: "Unknown theme. Refresh and try again." };
  try {
    const supabase = await requireAdmin();
    if (id === null) {
      const { data: last } = await supabase.from("themes").select("position").order("position", { ascending: false }).limit(1).maybeSingle();
      const { error } = await supabase.from("themes").insert({ name, symbols, position: (last?.position ?? 0) + 1 });
      if (error) throw themeError(error);
    } else {
      const { data, error } = await supabase
        .from("themes")
        .update({ name, symbols, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select("id");
      if (error) throw themeError(error);
      if (!data?.length) return { ok: false, message: "That theme no longer exists. Refresh and try again." };
    }
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
  revalidatePath("/admin");
  return { ok: true, message: `Saved ${name} (${symbols.length} ${symbols.length === 1 ? "stock" : "stocks"}). It updates at the next scan.` };
}

function themeError(error: { code?: string; message: string }) {
  if (error.code === "23505" || /duplicate|unique/i.test(error.message)) return new ActionError("A theme with that name already exists.");
  if (error.code === "42P01" || /does not exist|schema cache/i.test(error.message)) return new ActionError("Run supabase/themes.sql in Supabase first.");
  return error;
}

export async function deleteTheme(id: number): Promise<{ ok: boolean; message: string }> {
  if (!Number.isInteger(id)) return { ok: false, message: "Unknown theme." };
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("themes").delete().eq("id", id);
    if (error) throw themeError(error);
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
  revalidatePath("/admin");
  return { ok: true, message: "Deleted. Its readings disappear after the next scan." };
}

/** Swaps a theme with its neighbour in the list order. */
export async function moveTheme(id: number, direction: "up" | "down"): Promise<{ ok: boolean; message: string }> {
  if (!Number.isInteger(id) || !["up", "down"].includes(direction)) return { ok: false, message: "Unknown theme." };
  try {
    const supabase = await requireAdmin();
    const { data: list, error } = await supabase.from("themes").select("id, position, name").order("position").order("name");
    if (error) throw themeError(error);
    const order = list ?? [];
    const i = order.findIndex((t) => t.id === id);
    const j = direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= order.length) return { ok: true, message: "" };
    // Renumber the whole list so equal positions can't block a swap.
    [order[i], order[j]] = [order[j], order[i]];
    for (const [index, t] of order.entries()) {
      if (t.position !== index + 1) {
        const { error: e } = await supabase.from("themes").update({ position: index + 1 }).eq("id", t.id);
        if (e) throw themeError(e);
      }
    }
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
  revalidatePath("/admin");
  return { ok: true, message: "" };
}

export async function setThemesVisible(visible: boolean): Promise<{ ok: boolean; message: string }> {
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("settings").upsert({ key: "themes_visible", value: Boolean(visible) });
    if (error) return { ok: false, message: "Couldn't save. Run supabase/themes.sql in Supabase first, then try again." };
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
  revalidatePath("/admin");
  revalidatePath("/");
  return { ok: true, message: visible ? "Members now see the Themes tab." : "Only admins see the Themes tab now." };
}

export type RsBenchmarkState = { ok: boolean; message: string } | null;

/** The RS benchmark: a Yahoo Finance index symbol (e.g. ^CRSLDX for Nifty 500) and its name. Used from the next scan. */
export async function saveRsBenchmark(_: RsBenchmarkState, formData: FormData): Promise<RsBenchmarkState> {
  const symbol = String(formData.get("symbol") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim().replace(/\s+/g, " ");
  if (!/^\^?[A-Za-z0-9._&-]{1,30}$/.test(symbol)) return { ok: false, message: "Enter a Yahoo Finance index symbol, such as ^CRSLDX." };
  if (name.length < 1 || name.length > 40) return { ok: false, message: "Give the benchmark a name of up to 40 characters." };
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("settings").upsert({ key: "rs_benchmark", value: { symbol, name } });
    if (error) return { ok: false, message: "Couldn't save. Run supabase/rs.sql in Supabase first, then try again." };
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
  revalidatePath("/admin");
  revalidatePath("/");
  return { ok: true, message: `RS benchmark set to ${name} (${symbol}). It applies from the next scan.` };
}

export async function setRsVisible(visible: boolean): Promise<{ ok: boolean; message: string }> {
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("settings").upsert({ key: "rs_visible", value: Boolean(visible) });
    if (error) return { ok: false, message: "Couldn't save. Run supabase/rs.sql in Supabase first, then try again." };
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
  revalidatePath("/admin");
  revalidatePath("/");
  return { ok: true, message: visible ? "Members now see the RS tab." : "Only admins see the RS tab now." };
}

/** Forgets a member's devices and signs them out, so they can sign in on new ones (2 at most). */
export async function resetDevices(_: MemberState, formData: FormData): Promise<MemberState> {
  const id = String(formData.get("id") ?? "");
  return asAdmin(async () => {
    const admin = await memberTarget(id);
    const { data, error } = await admin.from("member_devices").delete().eq("user_id", id).select("label");
    if (error) return { ok: false, message: "Couldn't clear devices. Run supabase/devices.sql first." };
    await admin.from("profiles").update({ active_session: null }).eq("id", id);
    // Before supabase/two-sessions.sql this column doesn't exist; the update then just fails quietly.
    await admin.from("profiles").update({ active_sessions: null }).eq("id", id);
    await endSessions(admin, id);
    const labels = (data ?? []).map((d) => d.label as string).filter(Boolean);
    return {
      ok: true,
      message: labels.length ? `Cleared ${labels.length} device${labels.length > 1 ? "s" : ""} (${labels.join(", ")}). They're signed out.` : "No devices saved yet.",
    };
  });
}

/** Warning entries in the security log (failed checks, blocked copying, refused sign-ins). */
const WARNING_EVENTS = [
  "password_wrong",
  "rate_limited",
  "admin_denied",
  "device_limit",
  "copy_attempt",
  "devtools_open",
  "screenshot_key",
  "login_failed",
];

/** Deletes every warning from the security log; ordinary entries stay. The clearing itself is logged. */
export async function clearSecurityWarnings(): Promise<{ ok: boolean; message: string }> {
  try {
    const supabase = await requireAdmin();
    const { data: me } = await supabase.auth.getUser();
    const { data, error } = await createAdminClient().from("security_events").delete().in("event", WARNING_EVENTS).select("id");
    if (error) return { ok: false, message: "Couldn't clear the warnings. Try again in a moment." };
    const n = data?.length ?? 0;
    await logEvent("admin_action", { userId: me.user?.id ?? null }, `Cleared ${n} warning${n === 1 ? "" : "s"} from the security log`);
    revalidatePath("/admin");
    return { ok: true, message: n ? `Cleared ${n} warning${n === 1 ? "" : "s"}.` : "No warnings to clear." };
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
}

/** The admin's chart colours and line thickness become everyone's defaults (members' own choices
 *  still win; "Reset" goes back to these). */
export async function saveChartDefaultStyles(styles: unknown): Promise<{ ok: boolean; message: string }> {
  const { cleanStyles } = await import("@/components/chart/lineStyles");
  const clean = cleanStyles(styles);
  try {
    const supabase = await requireAdmin();
    const { error } = await supabase.from("settings").upsert({ key: "chart_style_defaults", value: clean });
    if (error) return { ok: false, message: "Couldn't save the default colours." };
  } catch (e) {
    return { ok: false, message: failure(e) };
  }
  return { ok: true, message: "Your colours are now everyone's default." };
}
