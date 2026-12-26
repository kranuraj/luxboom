import { ChevronRight } from "lucide-react";
import type { ReactNode } from "react";

/** A card with its heading and, on the right, the way to the whole thing. */
export function TodayCard({ title, more, onMore, className = "", children }: { title: string; more?: string; onMore?: () => void; className?: string; children: ReactNode }) {
  return (
    <section className={`td-card ${className}`} aria-label={title}>
      <div className="td-head">
        <h2>{title}</h2>
        {onMore && (
          <button type="button" className="td-more" onClick={onMore} aria-label={`${title}: ${more}`}>
            {more}
            <ChevronRight size={14} strokeWidth={2} aria-hidden="true" />
          </button>
        )}
      </div>
      {children}
    </section>
  );
}
