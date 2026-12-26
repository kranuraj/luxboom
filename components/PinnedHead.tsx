"use client";

import { useEffect } from "react";

/**
 * Phones: the list scrolls with the page (so the browser can tuck its toolbar away), and the table
 * only scrolls sideways inside its box. A copy of the column labels sits pinned under the filters and
 * moves sideways with the table. The real labels stay in the table for screen readers.
 *
 * Sideways movement: where the browser supports scroll-driven animations, the copy is moved by the
 * table's own scroll position on the compositor, frame for frame with the rows (no lag). Older browsers
 * fall back to copying the scroll position on each scroll event.
 * Taps on a copied sort button are passed to the real one.
 */
const LINKED = typeof CSS !== "undefined" && CSS.supports?.("animation-timeline: --a") === true;

export function PinnedHead() {
  useEffect(() => {
    const phone = window.matchMedia("(max-width: 759px)");
    let detach: (() => void) | null = null;
    let current: HTMLElement | null = null;

    // Phones always; larger screens only when the table scrolls sideways in its own box (then its labels
    // can't stick to the page by themselves).
    const wanted = (box: HTMLElement | null) =>
      Boolean(box) && (phone.matches || ["auto", "scroll"].includes(getComputedStyle(box!).overflowX));

    const attach = () => {
      const found = document.querySelector<HTMLElement>(".table-scroll");
      const box = wanted(found) ? found : null;
      if (box === current && (box ? box.previousElementSibling?.classList.contains("pinned-head") : true)) return;
      detach?.();
      detach = null;
      current = box;
      const table = box?.querySelector<HTMLTableElement>("table");
      const thead = table?.querySelector("thead");
      const parent = box?.parentElement;
      if (!box || !table || !thead || !parent) return;

      const wrap = document.createElement("div");
      wrap.className = `pinned-head${LINKED ? " linked" : ""}${phone.matches ? "" : " wide"}`;
      wrap.setAttribute("aria-hidden", "true");
      if (LINKED) {
        // Attributes, not classes: React writes the whole class again when the list reloads, which would cut the link.
        box.toggleAttribute("data-linked", true);
        parent.toggleAttribute("data-linked-scope", true);
      }

      const build = () => {
        const copy = document.createElement("table");
        copy.className = table.className;
        for (const { name, value } of Array.from(table.attributes)) if (name.startsWith("data-")) copy.setAttribute(name, value);
        const cols = table.querySelector("colgroup");
        if (cols) copy.appendChild(cols.cloneNode(true));
        const head = thead.cloneNode(true) as HTMLElement;
        // The copy is for the eye only; its buttons forward taps to the real ones (see onTap).
        head.querySelectorAll("button").forEach((b) => b.setAttribute("tabindex", "-1"));
        copy.appendChild(head);
        copy.style.width = `${table.offsetWidth}px`;
        wrap.replaceChildren(copy);
        // Sits exactly over the real labels until the page scrolls; then stays pinned.
        wrap.style.marginBottom = `-${thead.offsetHeight}px`;
        // How far the table can scroll sideways: the length of the linked animation.
        wrap.style.setProperty("--scroll-max", `${Math.max(0, box.scrollWidth - box.clientWidth)}px`);
        if (!LINKED) wrap.scrollLeft = box.scrollLeft;
      };
      build();
      parent.insertBefore(wrap, box);

      const follow = () => {
        wrap.scrollLeft = box.scrollLeft;
      };
      if (!LINKED) box.addEventListener("scroll", follow, { passive: true });

      const onTap = (e: MouseEvent) => {
        const key = (e.target as HTMLElement).closest<HTMLElement>("[data-sort]")?.dataset.sort;
        if (key) thead.querySelector<HTMLButtonElement>(`[data-sort="${key}"]`)?.click();
      };
      wrap.addEventListener("click", onTap);

      const labels = new MutationObserver(build);
      labels.observe(thead, { subtree: true, childList: true, characterData: true, attributes: true });
      const size = new ResizeObserver(build);
      size.observe(table);
      size.observe(box);

      detach = () => {
        box.removeEventListener("scroll", follow);
        wrap.removeEventListener("click", onTap);
        labels.disconnect();
        size.disconnect();
        wrap.remove();
        box.removeAttribute("data-linked");
        parent.removeAttribute("data-linked-scope");
      };
    };

    // Tabs, filters and loading swap the table in and out: re-attach whenever it changes.
    const page = new MutationObserver(() => attach());
    page.observe(document.body, { childList: true, subtree: true });
    phone.addEventListener("change", attach);
    window.addEventListener("resize", attach);
    attach();
    return () => {
      page.disconnect();
      phone.removeEventListener("change", attach);
      window.removeEventListener("resize", attach);
      detach?.();
    };
  }, []);

  return null;
}
