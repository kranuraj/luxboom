"use client";

// Personal watch lists (supabase/watchlists.sql): one shared store for the screener's stars and the
// chart's panels, so a star tapped anywhere shows everywhere at once. Changes show straight away and
// save in the background; the demo keeps its lists in this browser.
import { useSyncExternalStore } from "react";
import { sharedMe } from "@/lib/client-data";
import { createClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";

export type WatchItem = { exchange: string; symbol: string };
export type WatchList = { id: string; name: string; items: WatchItem[] };
export type WatchState = { ready: boolean; lists: WatchList[]; activeId: string | null; isAdmin: boolean; error: string | null; /** The saved lists couldn't be read: they are not empty, just not here. */ failed: boolean };

/** Members' limit, all lists together (admins: none). */
export const MEMBER_LIMIT = 50;
const LOCAL_KEY = "lb_watchlists";
const ACTIVE_KEY = "lb_watchlist_active";

let state: WatchState = { ready: false, lists: [], activeId: null, isAdmin: false, error: null, failed: false };
let demoMode = false;
let started: Promise<void> | null = null;
const subs = new Set<() => void>();

function set(next: Partial<WatchState>) {
  state = { ...state, ...next };
  if (demoMode) {
    try {
      window.localStorage.setItem(LOCAL_KEY, JSON.stringify(state.lists));
    } catch {
      // private mode: this visit only
    }
  }
  for (const f of subs) f();
}

const key = (i: WatchItem) => `${i.exchange}:${i.symbol}`;
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

function clean(raw: unknown): WatchList[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((l): l is WatchList => Boolean(l) && typeof (l as WatchList).id === "string" && typeof (l as WatchList).name === "string" && Array.isArray((l as WatchList).items))
    .map((l) => ({
      id: l.id,
      name: l.name.slice(0, 40),
      items: l.items.filter((i) => typeof i?.exchange === "string" && typeof i?.symbol === "string").map((i) => ({ exchange: i.exchange, symbol: i.symbol })),
    }));
}

/** Loads the member's lists once per visit. */
export function startWatchlists(demo: boolean): Promise<void> {
  if (started) return started;
  demoMode = demo;
  started = (async () => {
    const me = await sharedMe(demo).catch(() => null);
    const isAdmin = Boolean(me?.isAdmin);
    let active: string | null = null;
    try {
      active = window.localStorage.getItem(ACTIVE_KEY);
    } catch {
      // private mode
    }
    if (demo) {
      let lists: WatchList[] = [];
      try {
        lists = clean(JSON.parse(window.localStorage.getItem(LOCAL_KEY) ?? "[]"));
      } catch {
        // start empty
      }
      set({ ready: true, lists, isAdmin, activeId: lists.find((l) => l.id === active)?.id ?? lists[0]?.id ?? null });
      return;
    }
    const supabase = createClient();
    const [ls, its] = await Promise.all([
      supabase.from("watchlists").select("id, name, position").order("position").order("created_at"),
      supabase.from("watchlist_items").select("list_id, exchange, symbol, position, added_at").order("position").order("added_at"),
    ]);
    if (ls.error || its.error) {
      set({ ready: true, isAdmin, error: (ls.error ?? its.error)!.message, failed: true });
      return;
    }
    const lists: WatchList[] = (ls.data ?? []).map((l) => ({
      id: l.id as string,
      name: l.name as string,
      items: (its.data ?? []).filter((i) => i.list_id === l.id).map((i) => ({ exchange: i.exchange as string, symbol: i.symbol as string })),
    }));
    set({ ready: true, lists, isAdmin, error: null, failed: false, activeId: lists.find((l) => l.id === active)?.id ?? lists[0]?.id ?? null });
  })().catch((e: Error) => set({ ready: true, error: e.message, failed: true }));
  return started;
}

/** Reads the lists again after a failed load. True once they are here. */
export async function retryWatchlists(): Promise<boolean> {
  if (state.failed) {
    set({ ready: false, failed: false });
    started = null;
    await startWatchlists(demoMode);
  }
  return !state.failed;
}

/** What the server rendered (nothing loaded): the browser's first paint must match it exactly. */
const SERVER_STATE: WatchState = { ready: false, lists: [], activeId: null, isAdmin: false, error: null, failed: false };

export function useWatchlists(demo: boolean): WatchState {
  if (typeof window !== "undefined") void startWatchlists(demo);
  return useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
    () => SERVER_STATE,
  );
}

export const activeList = (s: WatchState = state) => s.lists.find((l) => l.id === s.activeId) ?? s.lists[0] ?? null;
export const totalItems = (s: WatchState = state) => s.lists.reduce((n, l) => n + l.items.length, 0);
export const inWatchlist = (item: WatchItem, s: WatchState = state) => Boolean(activeList(s)?.items.some((i) => key(i) === key(item)));
export const canAdd = (s: WatchState = state) => s.isAdmin || totalItems(s) < MEMBER_LIMIT;

/** Runs a database change; on failure the change is undone and the reason shown. */
async function save(before: WatchList[], run: () => PromiseLike<{ error: { message: string } | null }>) {
  if (demoMode) return;
  const { error } = await run();
  if (error) {
    set({ lists: before, error: error.message });
    toast(/relation .* does not exist|schema cache/i.test(error.message) ? "Watch lists aren't switched on yet" : `Couldn't save: ${error.message}`, { tone: "error" });
    return false;
  }
  return true;
}
const db = () => createClient();

export function setActiveList(id: string) {
  set({ activeId: id });
  try {
    window.localStorage.setItem(ACTIVE_KEY, id);
  } catch {
    // private mode
  }
}

/** Makes the member's first list ("Watchlist") when they add their first stock. */
async function ensureList(): Promise<WatchList | null> {
  const cur = activeList();
  if (cur) return cur;
  return createList("Watchlist");
}

export async function createList(name: string): Promise<WatchList | null> {
  const n = name.trim().slice(0, 40) || "Watchlist";
  if (!state.isAdmin && state.lists.length >= 1) {
    toast("Members have one watch list", { tone: "error" });
    return null;
  }
  const list: WatchList = { id: newId(), name: n, items: [] };
  const before = state.lists;
  set({ lists: [...state.lists, list], error: null });
  setActiveList(list.id);
  await save(before, () => db().from("watchlists").insert({ id: list.id, name: n, position: before.length }));
  if (before.length) toast(`Created “${n}”`);
  return list;
}

export async function renameList(id: string, name: string) {
  const n = name.trim().slice(0, 40);
  if (!n) return;
  const before = state.lists;
  set({ lists: state.lists.map((l) => (l.id === id ? { ...l, name: n } : l)), error: null });
  if (before.find((l) => l.id === id)?.name === n) return;
  if ((await save(before, () => db().from("watchlists").update({ name: n }).eq("id", id))) !== false) toast(`Renamed to “${n}”`);
}

export async function deleteList(id: string) {
  const before = state.lists;
  const lists = state.lists.filter((l) => l.id !== id);
  set({ lists, activeId: state.activeId === id ? (lists[0]?.id ?? null) : state.activeId, error: null });
  const gone = before.find((l) => l.id === id);
  if ((await save(before, () => db().from("watchlists").delete().eq("id", id))) !== false) toast(`Deleted “${gone?.name ?? "watch list"}”`);
}

export async function addItem(item: WatchItem) {
  // Not loaded: adding now would start a second list beside the saved one.
  if (state.failed && !(await retryWatchlists())) {
    toast("Couldn't load your watch list. Check your connection and try again.", { tone: "error" });
    return;
  }
  if (!canAdd()) {
    toast(`Watch list full (${MEMBER_LIMIT} stocks). Remove one to add another.`, { tone: "error" });
    return;
  }
  const list = await ensureList();
  if (!list || list.items.some((i) => key(i) === key(item))) return;
  const before = state.lists;
  set({ lists: state.lists.map((l) => (l.id === list.id ? { ...l, items: [...l.items, item] } : l)), error: null });
  if ((await save(before, () => db().from("watchlist_items").insert({ list_id: list.id, exchange: item.exchange, symbol: item.symbol, position: list.items.length }))) !== false)
    toast(`Added ${item.symbol} to ${list.name}`);
}

export async function removeItem(item: WatchItem, listId = activeList()?.id) {
  if (!listId) return;
  const before = state.lists;
  set({ lists: state.lists.map((l) => (l.id === listId ? { ...l, items: l.items.filter((i) => key(i) !== key(item)) } : l)), error: null });
  const name = before.find((l) => l.id === listId)?.name ?? "watch list";
  if ((await save(before, () => db().from("watchlist_items").delete().eq("list_id", listId).eq("exchange", item.exchange).eq("symbol", item.symbol))) !== false)
    toast(`Removed ${item.symbol} from ${name}`, { action: { label: "Undo", run: () => void addItem(item) } });
}

export function toggleItem(item: WatchItem) {
  return inWatchlist(item) ? removeItem(item) : addItem(item);
}

/** Moves a stock to a new place in its list. */
export async function moveItem(listId: string, from: number, to: number) {
  const list = state.lists.find((l) => l.id === listId);
  if (!list || from === to) return;
  const items = [...list.items];
  const [m] = items.splice(from, 1);
  items.splice(to, 0, m);
  const before = state.lists;
  set({ lists: state.lists.map((l) => (l.id === listId ? { ...l, items } : l)) });
  if (demoMode) return;
  const rows = items.map((i, k) => ({ list_id: listId, exchange: i.exchange, symbol: i.symbol, position: k }));
  await save(before, () => db().from("watchlist_items").upsert(rows, { onConflict: "list_id,exchange,symbol" }));
}

export function clearWatchError() {
  set({ error: null });
}
