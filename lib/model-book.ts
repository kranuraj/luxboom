// Model Book (supabase/model-book.sql): charts saved to study, each with its date, a folder and a note.
// Private to the member; an admin can share an example with everyone. The demo keeps them in this browser.
import { createClient } from "@/lib/supabase/client";

export type BookTf = "D" | "W" | "M";
/** The small picture: candles as whole numbers 0–999 (open, high, low, close in turn), and which one is the day. */
export type BookPic = { at: number; b: number[] };
export type BookEntry = {
  id: string;
  folder: string;
  exchange: "NSE" | "BSE";
  symbol: string;
  tf: BookTf;
  day: string;
  note: string;
  shared: boolean;
  /** Best rise and worst fall from that day's close over the next `seen` candles, in %. */
  best: number | null;
  worst: number | null;
  seen: number;
  pic: BookPic | null;
};
export type NewEntry = Omit<BookEntry, "id">;

export const FOLDERS = ["GD Breakout", "VCP", "Stage 2 start", "RS leader", "Mistakes"];
export const MAX_NOTE = 2000;
export const MAX_FOLDER = 40;
/** How far on each chart looks for what happened next: about 3 months, 6 months, a year. */
export const AHEAD: Record<BookTf, number> = { D: 60, W: 26, M: 12 };
export const UNIT: Record<BookTf, string> = { D: "sessions", W: "weeks", M: "months" };
const BEFORE = 60;
const AFTER = 30;

type Candles = { time: number[]; open: number[]; high: number[]; low: number[]; close: number[] };

export const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);

/** The candle of a day, or the last one before it (a holiday, a week's other days); -1 when it is older than the chart. */
export function barOn(time: number[], day: string): number {
  let lo = 0;
  let hi = time.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (dayOf(time[mid]) <= day) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

/** What a saved chart keeps of its candles: what happened next, and the small picture. */
export function snapshot(c: Candles, at: number, tf: BookTf): Pick<BookEntry, "best" | "worst" | "seen" | "pic"> {
  const close = c.close[at];
  const end = Math.min(c.close.length, at + 1 + AHEAD[tf]);
  const seen = end - at - 1;
  const pct = (v: number) => Math.round((v / close - 1) * 1000) / 10;
  const from = Math.max(0, at - BEFORE + 1);
  const to = Math.min(c.close.length, at + AFTER + 1);
  const low = Math.min(...c.low.slice(from, to));
  const high = Math.max(...c.high.slice(from, to));
  const scale = (v: number) => Math.round(((v - low) / (high - low || 1)) * 999);
  const b: number[] = [];
  for (let i = from; i < to; i++) b.push(scale(c.open[i]), scale(c.high[i]), scale(c.low[i]), scale(c.close[i]));
  return {
    best: seen ? Math.max(0, pct(Math.max(...c.high.slice(at + 1, end)))) : null,
    worst: seen ? Math.min(0, pct(Math.min(...c.low.slice(at + 1, end)))) : null,
    seen,
    pic: { at: at - from, b },
  };
}

const DAY = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** "12 May 2026": always with its year, as saved charts can be years old. */
export const bookDate = (day: string) => DAY.format(new Date(`${day}T00:00:00Z`));

const num = (v: unknown) => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));

/** A saved row, checked: anything odd in it is left out rather than breaking the page. */
export function cleanEntry(raw: unknown): BookEntry | null {
  const r = raw as Partial<BookEntry> | null;
  if (!r || typeof r.id !== "string" || typeof r.symbol !== "string" || typeof r.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.day)) return null;
  const b = r.pic?.b;
  const ok = Array.isArray(b) && b.length >= 4 && b.length % 4 === 0 && b.length <= 400 && b.every((v) => typeof v === "number" && Number.isFinite(v));
  return {
    id: r.id,
    folder: String(r.folder ?? "").slice(0, MAX_FOLDER) || "Other",
    exchange: r.exchange === "BSE" ? "BSE" : "NSE",
    symbol: r.symbol,
    tf: r.tf === "W" || r.tf === "M" ? r.tf : "D",
    day: r.day,
    note: String(r.note ?? "").slice(0, MAX_NOTE),
    shared: r.shared === true,
    best: num(r.best),
    worst: num(r.worst),
    seen: num(r.seen) ?? 0,
    pic: ok ? { at: num(r.pic!.at) ?? 0, b } : null,
  };
}

/** A shared example belongs to the admins; anything else a member can read is their own. */
export const canEdit = (e: BookEntry, isAdmin: boolean) => isAdmin || !e.shared;

export const bookUrl = (e: BookEntry) => `/chart/${e.exchange}/${encodeURIComponent(e.symbol)}?${e.tf === "D" ? "" : `tf=${e.tf}&`}book=${e.id}`;

const COLUMNS = "id, folder, exchange, symbol, tf, day, note, shared, best, worst, seen, pic";
const LOCAL_KEY = "lb_model_book";

/** The database's words, as a member should read them. */
function why(message: string): Error {
  if (/relation .* does not exist|schema cache|could not find the table/i.test(message)) return new Error("Model Book isn't switched on yet");
  if (/Model Book full/i.test(message)) return new Error("Your Model Book is full (100 charts). Remove one to add another.");
  return new Error("Couldn't reach your Model Book. Please try again.");
}

function readLocal(): BookEntry[] {
  try {
    const saved = window.localStorage.getItem(LOCAL_KEY);
    return saved === null ? SAMPLE : (JSON.parse(saved) as unknown[]).map(cleanEntry).filter((e) => e !== null);
  } catch {
    return SAMPLE;
  }
}
function writeLocal(list: BookEntry[]) {
  try {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
  } catch {
    // private mode: not kept
  }
}

export async function listBook(demo: boolean): Promise<BookEntry[]> {
  if (demo) return readLocal();
  const { data, error } = await createClient().from("model_book").select(COLUMNS).order("created_at", { ascending: false }).limit(500);
  if (error) throw why(error.message);
  return (data ?? []).map(cleanEntry).filter((e) => e !== null);
}

/** Big movers (supabase/big-movers.sql): the scanner's shelf, the same for every member. Shaped like a saved chart,
 *  with how it went and how it behaved kept apart so studying one doesn't give the ending away. */
export type Mover = BookEntry & { won: boolean; after: string };
export const MOVER = "mover:";
const MOVER_COLUMNS = "id, exchange, symbol, day, won, note, after, best, worst, seen, pic";

export function cleanMover(raw: unknown): Mover | null {
  const r = raw as (Partial<Mover> & { id?: unknown }) | null;
  const e = r && cleanEntry({ ...r, id: `${MOVER}${String(r.id)}`, folder: "Big movers", tf: "D", shared: true });
  return e ? { ...e, won: r.won === true, after: String(r.after ?? "") } : null;
}

/** Newest first; empty until the table exists. */
export async function listMovers(demo: boolean): Promise<Mover[]> {
  if (demo) return SAMPLE_MOVERS;
  const { data, error } = await createClient().from("big_movers").select(MOVER_COLUMNS).order("day", { ascending: false }).order("symbol").limit(400);
  return error ? [] : (data ?? []).map(cleanMover).filter((m) => m !== null);
}

export async function readBook(demo: boolean, id: string): Promise<BookEntry | null> {
  if (id.startsWith(MOVER)) {
    if (demo) return SAMPLE_MOVERS.find((m) => m.id === id) ?? null;
    const { data, error } = await createClient().from("big_movers").select(MOVER_COLUMNS).eq("id", id.slice(MOVER.length)).maybeSingle();
    if (error) throw why(error.message);
    return cleanMover(data);
  }
  if (demo) return readLocal().find((e) => e.id === id) ?? null;
  const { data, error } = await createClient().from("model_book").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw why(error.message);
  return cleanEntry(data);
}

/** The folders already used, for the save form. */
export async function bookFolders(demo: boolean): Promise<string[]> {
  if (demo) return [...new Set(readLocal().map((e) => e.folder))];
  const { data } = await createClient().from("model_book").select("folder").limit(500);
  return [...new Set((data ?? []).map((r) => String(r.folder)))];
}

export async function addToBook(demo: boolean, entry: NewEntry): Promise<void> {
  if (demo) return writeLocal([{ ...entry, id: crypto.randomUUID() }, ...readLocal()]);
  const { error } = await createClient().from("model_book").insert(entry);
  if (error) throw why(error.message);
}

export async function changeBook(demo: boolean, id: string, change: Partial<Pick<BookEntry, "folder" | "note" | "shared" | "best" | "worst" | "seen" | "pic">>): Promise<void> {
  if (id.startsWith(MOVER)) return; // the scanner's, not a member's to change
  if (demo) return writeLocal(readLocal().map((e) => (e.id === id ? { ...e, ...change } : e)));
  const { error } = await createClient().from("model_book").update(change).eq("id", id);
  if (error) throw why(error.message);
}

export async function removeFromBook(demo: boolean, id: string): Promise<void> {
  if (demo) return writeLocal(readLocal().filter((e) => e.id !== id));
  const { error } = await createClient().from("model_book").delete().eq("id", id);
  if (error) throw why(error.message);
}

/** Demo: made-up candles, a base and then a move of `drift` a candle. */
function samplePic(seed: number, drift: number): BookPic {
  let price = 400;
  const raw: number[][] = [];
  for (let i = 0; i < 90; i++) {
    const wave = Math.sin(i * 1.3 + seed) + Math.sin(i * 0.47 + seed * 2);
    const open = price;
    price += wave * (i < 60 ? 9 - i * 0.1 : 5) + (i < 60 ? 0.6 : drift);
    raw.push([open, Math.max(open, price) + 5, Math.min(open, price) - 5, price]);
  }
  const all = raw.flat();
  const low = Math.min(...all);
  const high = Math.max(...all);
  return { at: 59, b: all.map((v) => Math.round(((v - low) / (high - low)) * 999)) };
}
const SAMPLE: BookEntry[] = [
  { id: "sample-1", folder: "GD Breakout", exchange: "NSE", symbol: "ANGELONE", tf: "D", day: "2026-06-16", note: "Six weeks tight above the 50 EMA, volume dried up, then the breakout on 3 times normal volume.", shared: false, best: 38.4, worst: -3.1, seen: 60, pic: samplePic(1, 9) },
  { id: "sample-2", folder: "VCP", exchange: "NSE", symbol: "HAL", tf: "D", day: "2026-05-11", note: "Three pullbacks, each smaller than the last. RS line at a new high before price.", shared: true, best: 52.7, worst: -1.8, seen: 60, pic: samplePic(4, 12) },
  { id: "sample-3", folder: "Mistakes", exchange: "NSE", symbol: "TITAN", tf: "D", day: "2026-07-20", note: "Bought far above the 10 EMA after four up days. Wait for the pullback.", shared: false, best: 2.2, worst: -14.6, seen: 60, pic: samplePic(7, -6) },
];
const SAMPLE_MOVERS: Mover[] = ([
  ["HAL", "2026-05-11", true, 62.4, -4.2, 11],
  ["TITAN", "2026-05-06", false, 6.1, -12.8, -5],
  ["ANGELONE", "2026-04-22", true, 47.9, -6.5, 8],
  ["ABB", "2026-04-15", false, 3.4, -9.7, -3],
] as const).map(([symbol, day, won, best, worst, drift], i) => ({
  id: `${MOVER}sample-${i + 1}`, folder: "Big movers", exchange: "NSE", symbol, tf: "D", day, shared: true, won, best, worst, seen: 60,
  note: "Candle: +6.2%, closed 88% up its range, volume 2.9× usual. Above the 10, 20, 50 EMA. Super channel rising, +1.1 bands from its middle. Strength 91 of 99, 4% under its 52-week high.",
  after: won ? "Top after 41 sessions; deepest dip on the way 9%; first close under the 20 EMA on session 17." : "",
  pic: samplePic(i + 2, drift),
}));
