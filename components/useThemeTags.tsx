"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ThemeFilter } from "@/components/ThemeFilter";
import { ThemeTagButton } from "@/components/ThemeTagButton";
import { replaceUrl } from "@/lib/back";
import { useKept } from "@/lib/kept";
import { goodPick, inPick, livePick, loadThemeIndex, NO_THEMES, type ThemeIndex, type ThemePick } from "@/lib/theme-tags";

const ThemePanel = dynamic(() => import("@/components/ThemePanel").then((m) => m.ThemePanel), { ssr: false });

const nameOf = (index: ThemeIndex | null, id: number) => index?.list.find((t) => t.id === id)?.name ?? "";

/**
 * Themes on a screener tab: the tags beside each stock, the Themes filter and the list a tag opens.
 * `on`: the tab is showing, for NSE, and this person may see themes.
 */
export function useThemeTags({ demo, on, keep }: { demo: boolean; on: boolean; keep: string }) {
  const [index, setIndex] = useState<ThemeIndex | null>(null);
  const [kept, setPick] = useKept<ThemePick>(`${keep}.themes`, NO_THEMES, { ok: goodPick });
  const [open, setOpen] = useState<{ id: number; symbol?: string } | null>(null);

  useEffect(() => {
    if (!on || index) return;
    let live = true;
    loadThemeIndex(demo).then(
      (i) => live && setIndex(i),
      () => {}, // no tags this time; the list itself still works
    );
    return () => {
      live = false;
    };
  }, [on, demo, index]);

  const ready = on && index != null && index.list.length > 0;
  const pick = useMemo(() => livePick(kept, ready ? index : null), [kept, ready, index]);

  // The open theme is part of the address, so Back from a chart (same page on phones) shows it again.
  useEffect(() => {
    if (!on) return;
    const [id, symbol] = (new URL(window.location.href).searchParams.get("theme") ?? "").split(":");
    if (/^\d+$/.test(id)) setOpen({ id: Number(id), symbol: symbol || undefined });
  }, [on]);
  const show = useCallback((next: { id: number; symbol?: string } | null) => {
    setOpen(next);
    const url = new URL(window.location.href);
    if (next) url.searchParams.set("theme", next.symbol ? `${next.id}:${next.symbol}` : String(next.id));
    else url.searchParams.delete("theme");
    replaceUrl(`${url.pathname}${url.search}`);
  }, []);
  const close = useCallback(() => show(null), [show]);

  const tagsOf = (symbol: string) => (ready ? index.of.get(symbol) : undefined);
  return {
    ready,
    index: ready ? index : null,
    pick,
    picked: pick.inc.length + pick.exc.length > 0,
    passes: useCallback((symbol: string) => inPick(index?.of.get(symbol), pick), [index, pick]),
    /** Opens a theme's stocks. */
    show: useCallback((id: number) => show({ id }), [show]),
    /** The filter in words, for a shared picture. */
    label: pick.inc.length + pick.exc.length ? [...pick.inc.map((id) => nameOf(index, id)), ...pick.exc.map((id) => `not ${nameOf(index, id)}`)].join(", ") : "",
    /** The strongest theme is Emerging or Leading. */
    strong: useCallback((symbol: string) => ["leading", "emerging"].includes(index?.of.get(symbol)?.[0]?.state ?? ""), [index]),
    clear: useCallback(() => setPick(NO_THEMES), [setPick]),
    tag: (symbol: string): ReactNode => <ThemeTagButton tags={tagsOf(symbol)} onOpen={(id) => show({ id, symbol })} />,
    filter: (onChanged?: () => void): ReactNode =>
      ready ? (
        <ThemeFilter
          themes={index.list}
          pick={pick}
          onChange={(p) => {
            setPick(p);
            onChanged?.();
          }}
        />
      ) : null,
    panel: on && open ? <ThemePanel demo={demo} themeId={open.id} symbol={open.symbol} onTheme={(id) => show({ id, symbol: open.symbol })} onClose={close} /> : null,
  };
}
