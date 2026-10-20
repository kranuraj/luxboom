import { Fragment } from "react";
import { isStacked } from "@/lib/ema";

/** The four EMAs in value order, highest first. Green when fully stacked 10 › 20 › 50 › 200. */
export function EmaOrder({ order }: { order: number[] }) {
  if (order.length === 0) return <span className="ema" aria-label="EMA order unavailable">—</span>;
  const stacked = isStacked(order);
  return (
    <span
      className={stacked ? "ema stacked" : "ema"}
      aria-label={`EMA order ${order.join(" above ")}${stacked ? ", fully stacked" : ""}`}
      title={stacked ? "Stacked: 10 › 20 › 50 › 200" : `EMA order: ${order.join(" › ")}`}
    >
      {order.map((n, i) => (
        <Fragment key={n}>
          {i > 0 && (
            <i className="ema-sep" aria-hidden="true">
              ›
            </i>
          )}
          <span aria-hidden="true">{n}</span>
        </Fragment>
      ))}
    </span>
  );
}
