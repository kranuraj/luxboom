"use client";

import { Search, X } from "lucide-react";
import { findStock } from "@/components/StockFinder";
import { useBackCloses, wasOpen } from "@/lib/back";
import { useEffect, useState } from "react";

/**
 * Phones: the search button in the bottom bar. The search box stays hidden until it's tapped;
 * closing clears it, so nothing stays filtered out of sight.
 */
export function SearchToggle() {
  const [open, setOpen] = useState(false);

  useEffect(() => () => document.documentElement.classList.remove("search-open"), []);
  // Other parts of the page can fold the search away (e.g. a Themes result opening its card): follow along.
  useEffect(() => {
    const root = document.documentElement;
    const watch = new MutationObserver(() => setOpen(root.classList.contains("search-open")));
    watch.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => watch.disconnect();
  }, []);

  const toggle = () => {
    const root = document.documentElement;
    const input = document.querySelector<HTMLInputElement>(".filters .search input");
    // No list to search on this page (Today, the watch list): find any stock instead.
    if (!open && !document.querySelector(".filters .search input, .theme-tools .theme-search input")) return findStock();
    if (!open) {
      root.classList.add("search-open");
      setOpen(true);
      window.scrollTo({ top: 0 });
      requestAnimationFrame(() => input?.focus());
      return;
    }
    root.classList.remove("search-open");
    setOpen(false);
    if (input?.value) {
      // React reads the value through its own setter; set it the same way, then announce the change.
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, "");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
  };

  useBackCloses("search", open, () => {
    if (document.documentElement.classList.contains("search-open")) toggle();
  });
  // Back from a chart opened out of the search: the search, as it was left.
  useEffect(() => {
    if (wasOpen("search")) document.documentElement.classList.add("search-open");
  }, []);

  return (
    <button type="button" className="nav-search" aria-label={open ? "Close search" : "Search stocks"} aria-expanded={open} onClick={toggle}>
      {open ? <X size={20} strokeWidth={1.9} aria-hidden="true" /> : <Search size={20} strokeWidth={1.9} aria-hidden="true" />}
    </button>
  );
}
