"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { chartChoice, openChartWindow } from "@/components/ChartPicker";
import { dropOver, useBackCloses } from "@/lib/back";
import { saveList } from "@/lib/chart/list";
import { chartUrl, tradingViewUrl } from "@/lib/chart/url";
import type { Exchange } from "@/lib/types";

const StockSearch = dynamic(() => import("@/components/chart/StockSearch").then((m) => m.StockSearch), { ssr: false });

const EVENT = "lb:find-stock";
export const findStock = () => window.dispatchEvent(new Event(EVENT));

const nothing = () => undefined;

/** The chart's stock search, over the page: any stock, straight to its chart. */
export function StockFinder({ demo, exchange }: { demo: boolean; exchange: Exchange }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const from = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const show = () => {
      from.current = document.activeElement as HTMLElement | null;
      setOpen(true);
    };
    window.addEventListener(EVENT, show);
    return () => window.removeEventListener(EVENT, show);
  }, []);
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      from.current?.focus?.({ preventScroll: true });
    };
  }, [open]);
  useBackCloses("find", open, () => setOpen(false));
  if (!open) return null;
  return (
    <StockSearch
      demo={demo}
      exchange={exchange}
      symbol=""
      startTab="all"
      onPeek={nothing}
      onClose={() => setOpen(false)}
      onPick={async (item, list) => {
        if (list) saveList(list.label, list.items);
        if (chartChoice() === "tv") {
          setOpen(false);
          return openChartWindow(tradingViewUrl(item.exchange, item.symbol));
        }
        // In this same page, where nothing can block it: a scripted new tab can be stopped by a pop-up blocker.
        // The chart takes the search's step, so Back from it is the page the search was opened on.
        const to = chartUrl(item.exchange, item.symbol);
        if (dropOver()) router.replace(to);
        else router.push(to);
        setOpen(false);
      }}
    />
  );
}
