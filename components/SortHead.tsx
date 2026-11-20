import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { ReactNode } from "react";
import type { SortState } from "@/lib/sort";

/** A sortable column label, as on the GD tabs: tap for high to low, again for low to high, again to clear. */
export function SortHead<K extends string>({
  label,
  sortKey,
  sort,
  onSort,
  className,
  title,
}: {
  label: ReactNode;
  sortKey: K;
  sort: SortState<K>;
  onSort: (key: K) => void;
  className?: string;
  title?: string;
}) {
  const active = sort?.key === sortKey ? sort.dir : null;
  return (
    <th
      className={className ? `${className} sortable` : "sortable"}
      scope="col"
      role="columnheader"
      title={title}
      aria-sort={active === "desc" ? "descending" : active === "asc" ? "ascending" : "none"}
    >
      <button
        type="button"
        className={active ? "sort-head on" : "sort-head"}
        data-sort={sortKey}
        onClick={() => onSort(sortKey)}
        title={active === "desc" ? "High to low within each day. Tap for low to high" : active === "asc" ? "Low to high within each day. Tap to clear" : "Sort within each day"}
      >
        {label}
        {active === "desc" ? (
          <ArrowDown size={12} strokeWidth={2.5} aria-hidden="true" />
        ) : active === "asc" ? (
          <ArrowUp size={12} strokeWidth={2.5} aria-hidden="true" />
        ) : (
          <ArrowUpDown size={12} strokeWidth={2} aria-hidden="true" />
        )}
      </button>
    </th>
  );
}
