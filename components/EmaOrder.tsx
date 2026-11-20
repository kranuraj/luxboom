import { Fragment } from "react";
import { isNearStacked, isReversed, isStacked } from "@/lib/ema";

/** The four EMAs in value order, highest first. Green when fully stacked 10 › 20 › 50 › 200, light red when fully reversed 200 › 50 › 20 › 10. */
export function EmaOrder({ order }: { order: number[] }) {
  if (order.length === 0)
    return (
      <span className="ema">
        <span aria-hidden="true">—</span>
        <span className="sr-only">EMA order unavailable</span>
      </span>
    );
  const stacked = isStacked(order);
  const reversed = isReversed(order);
  const near = isNearStacked(order);
  return (
    <span
      className={stacked ? "ema stacked" : near ? "ema near" : reversed ? "ema reversed" : "ema"}
      title={stacked ? "Stacked: 10 › 20 › 50 › 200" : near ? "Nearly stacked: 20 › 10 › 50 › 200" : reversed ? "Reversed: 200 › 50 › 20 › 10" : `EMA order: ${order.join(" › ")}`}
    >
      <span className="sr-only">{`EMA order ${order.join(" above ")}${stacked ? ", fully stacked" : reversed ? ", fully reversed" : ""}`}</span>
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
