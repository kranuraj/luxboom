"use client";

import { useEffect } from "react";

/**
 * Phones: the list scrolls with the page (so the browser can tuck its toolbar away), and the table
 * only scrolls sideways inside its box. A copy of the column labels sits pinned under the filters and
 * follows the table's sideways scroll. The real labels stay in the table for screen readers.
 */
export function PinnedHead() {
  useEffect(() => {
    const phone = window.matchMedia("(max-width: 759px)");
    let detach: (() => void) | null = null;
    let current: HTMLElement | null = null;

    const attach = () => {
      const box = phone.matches ? document.querySelector<HTMLElement>(".table-scroll") : null;
      if (box === current && (box ? box.previousElementSibling?.classList.contains("pinned-head") : true)) return;
      detach?.();
      detach = null;
      current = box;
      const table = box?.querySelector<HTMLTableElement>("table");
      const thead = table?.querySelector("thead");
      if (!box || !table || !thead) return;

      const wrap = document.createElement("div");
      wrap.className = "pinned-head";
      wrap.setAttribute("aria-hidden", "true");

      const build = () => {
        const copy = document.createElement("table");
        copy.className = table.className;
        for (const { name, value } of Array.from(table.attributes)) if (name.startsWith("data-")) copy.setAttribute(name, value);
        const cols = table.querySelector("colgroup");
        if (cols) copy.appendChild(cols.cloneNode(true));
        copy.appendChild(thead.cloneNode(true));
        copy.style.width = `${table.offsetWidth}px`;
        wrap.replaceChildren(copy);
        // Sits exactly over the real labels until the page scrolls; then stays pinned.
        wrap.style.marginBottom = `-${thead.offsetHeight}px`;
        wrap.scrollLeft = box.scrollLeft;
      };
      build();
      box.parentElement?.insertBefore(wrap, box);

      const follow = () => {
        wrap.scrollLeft = box.scrollLeft;
      };
      box.addEventListener("scroll", follow, { passive: true });
      const labels = new MutationObserver(build);
      labels.observe(thead, { subtree: true, childList: true, characterData: true, attributes: true });
      const size = new ResizeObserver(build);
      size.observe(table);

      detach = () => {
        box.removeEventListener("scroll", follow);
        labels.disconnect();
        size.disconnect();
        wrap.remove();
      };
    };

    // Tabs, filters and loading swap the table in and out: re-attach whenever it changes.
    const page = new MutationObserver(() => attach());
    page.observe(document.body, { childList: true, subtree: true });
    phone.addEventListener("change", attach);
    attach();
    return () => {
      page.disconnect();
      phone.removeEventListener("change", attach);
      detach?.();
    };
  }, []);

  return null;
}
