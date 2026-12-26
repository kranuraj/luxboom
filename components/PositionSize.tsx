"use client";

import { useEffect, useId, useState } from "react";
import { TodayCard } from "@/components/TodayCard";
import { useKept } from "@/lib/kept";
import { amount, sizeOf } from "@/lib/position";

const KEY = "lb_size"; // capital and risk, on this device only
const whole = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const some = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const HERE = { share: false };

function Field({ label, unit, value, onChange, tidy = false }: { label: string; unit?: "₹" | "%"; value: string; onChange: (v: string) => void; tidy?: boolean }) {
  const id = useId();
  return (
    <div className="ps-field">
      <label htmlFor={id}>{label}</label>
      <span className="ps-box">
        {unit === "₹" && <span aria-hidden="true">₹</span>}
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          maxLength={16}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => {
            const v = amount(value);
            if (tidy && v) onChange(some.format(v));
          }}
        />
        {unit === "%" && <span aria-hidden="true">%</span>}
      </span>
    </div>
  );
}

/** How many shares to buy so that a fall to the stop loss costs no more than the member set. */
export function PositionSize() {
  const [capital, setCapital] = useState("");
  const [risk, setRisk] = useState("1");
  const [buy, setBuy] = useKept("size.buy", "", HERE);
  const [stop, setStop] = useKept("size.stop", "", HERE);
  useEffect(() => {
    try {
      const had = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as { capital?: unknown; risk?: unknown } | null;
      if (typeof had?.capital === "string") setCapital(had.capital);
      if (typeof had?.risk === "string") setRisk(had.risk);
    } catch {
      // private mode: typed again next time
    }
  }, []);
  const keep = (next: { capital: string; risk: string }) => {
    setCapital(next.capital);
    setRisk(next.risk);
    try {
      window.localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // private mode
    }
  };
  const got = sizeOf({ capital: amount(capital), risk: amount(risk), buy: amount(buy), stop: amount(stop) });
  return (
    <TodayCard title="Position size" className="ps-card">
      <div className="ps-fields">
        <Field label="Your capital" unit="₹" value={capital} tidy onChange={(v) => keep({ capital: v, risk })} />
        <Field label="Risk per trade" unit="%" value={risk} onChange={(v) => keep({ capital, risk: v })} />
        <Field label="Buy price" unit="₹" value={buy} tidy onChange={setBuy} />
        <Field label="Stop loss" unit="₹" value={stop} tidy onChange={setStop} />
      </div>
      <div className="ps-out" role="status">
        {got && typeof got === "object" ? (
          <>
            <strong>{whole.format(got.shares)} {got.shares === 1 ? "share" : "shares"}</strong>
            <span>
              Costs ₹{whole.format(got.cost)}, {got.ofCapital < 1 ? "under 1" : Math.round(got.ofCapital)}% of your capital. You lose about ₹{whole.format(got.loss)} if the stop is hit.
              {got.capped && " Your capital sets the limit here."}
            </span>
          </>
        ) : (
          <span>{got ?? "Fill these in to see how many shares keep a loss within your limit."}</span>
        )}
      </div>
    </TodayCard>
  );
}
