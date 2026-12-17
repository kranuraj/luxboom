"use client";

import { Bell, Pause, Pencil, Play, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { CONDITIONS, conditionKind, deleteAlert, describe, clearLog, MAX_ALERTS, saveAlert, setAlertActive, type Alert, type AlertCondition, type AlertInput, type AlertLog, type AlertTarget, type Level } from "@/lib/alerts";
import { toast } from "@/lib/toast";
import { disablePush, enablePush, pushState, type PushState } from "@/lib/push";

// TradingView's alerts: the Create alert dialog and the Alerts panel (Alerts and Log tabs).

/** What a new alert starts from: the stock, its last price and, when made from a drawing, that line. */
export type AlertSeed = {
  exchange: string;
  symbol: string;
  price: number;
  /** A drawn line, or a rectangle / channel's two edges. */
  line?: Level;
  channel?: { upper: Level; lower: Level };
  drawingKey?: string;
  edit?: Alert;
};

type Source = "value" | "line" | "ema10" | "ema20" | "ema50" | "ema200";
const EMAS = [10, 20, 50, 200];
const inMonth = () => {
  const d = new Date();
  d.setMonth(d.getMonth() + 1);
  return d.toISOString().slice(0, 10);
};
const round = (v: number) => Math.round(v * 100) / 100;

export function AlertDialog({ demo, seed, onClose, onSaved }: { demo: boolean; seed: AlertSeed; onClose: () => void; onSaved: (a: Alert) => void }) {
  const e = seed.edit;
  const t0 = e?.target;
  const [scope, setScope] = useState<"stock" | "watchlist">(e?.scope ?? "stock");
  const [cond, setCond] = useState<AlertCondition>(e?.condition ?? (seed.channel ? "entering" : "crossing"));
  const [source, setSource] = useState<Source>(t0?.type === "ema" ? (`ema${t0.period}` as Source) : t0?.type === "line" || (!e && seed.line?.type === "line") ? "line" : "value");
  const [value, setValue] = useState(String(t0?.type === "value" ? t0.value : seed.line?.type === "value" ? round(seed.line.value) : round(seed.price)));
  const [upper, setUpper] = useState(String(t0?.type === "channel" && t0.upper.type === "value" ? t0.upper.value : seed.channel?.upper.type === "value" ? round(seed.channel.upper.value) : round(seed.price * 1.05)));
  const [lower, setLower] = useState(String(t0?.type === "channel" && t0.lower.type === "value" ? t0.lower.value : seed.channel?.lower.type === "value" ? round(seed.channel.lower.value) : round(seed.price * 0.95)));
  const [amount, setAmount] = useState(String(t0?.type === "move" ? t0.amount : 5));
  const [bars, setBars] = useState(String(t0?.type === "move" ? t0.bars : 1));
  const [trigger, setTrigger] = useState<"once" | "daily">(e?.trigger ?? "once");
  const [expires, setExpires] = useState(e?.expires_at ? e.expires_at.slice(0, 10) : inMonth());
  const [message, setMessage] = useState(e?.message ?? "");
  const [busy, setBusy] = useState(false);
  const kind = conditionKind(cond);
  const lineSeed = seed.line?.type === "line" ? seed.line : t0?.type === "line" ? t0 : null;
  const channelSeed = seed.channel ?? (t0?.type === "channel" ? t0 : null);
  const channelFromDrawing = Boolean(channelSeed && (channelSeed.upper.type === "line" || channelSeed.lower.type === "line"));

  const target = (): AlertTarget | null => {
    const n = (s: string) => (Number.isFinite(Number(s)) && s.trim() !== "" ? Number(s) : null);
    if (kind === "move") {
      const a = n(amount), b = n(bars);
      return a !== null && a > 0 && b !== null && b >= 1 ? { type: "move", amount: a, bars: Math.round(b) } : null;
    }
    if (kind === "channel") {
      if (channelFromDrawing && channelSeed) return { type: "channel", upper: channelSeed.upper, lower: channelSeed.lower };
      const u = n(upper), l = n(lower);
      return u !== null && l !== null ? { type: "channel", upper: { type: "value", value: Math.max(u, l) }, lower: { type: "value", value: Math.min(u, l) } } : null;
    }
    if (source === "line" && lineSeed) return lineSeed;
    if (source.startsWith("ema")) return { type: "ema", period: Number(source.slice(3)) };
    const v = n(value);
    return v !== null && v > 0 ? { type: "value", value: v } : null;
  };

  const save = async () => {
    const t = target();
    if (!t) return toast("Check the numbers in the alert.", { tone: "error" });
    const input: AlertInput = {
      scope,
      exchange: scope === "stock" ? seed.exchange : null,
      symbol: scope === "stock" ? seed.symbol : null,
      condition: cond,
      target: t,
      trigger,
      expires_at: expires ? new Date(`${expires}T23:59:59+05:30`).toISOString() : null,
      message: message.trim().slice(0, 500) || null,
      drawing_key: scope === "stock" && (source === "line" || channelFromDrawing) ? (seed.drawingKey ?? e?.drawing_key ?? null) : null,
    };
    setBusy(true);
    try {
      const a = await saveAlert(demo, input, e?.id);
      toast(e ? "Alert changed" : "Alert created");
      // Notifications (also with the site / app closed), asked once when the first alert is made.
      if (typeof Notification !== "undefined" && Notification.permission === "default") {
        if (demo) void Notification.requestPermission().catch(() => undefined);
        else void enablePush().catch(() => undefined);
      }
      onSaved(a);
      onClose();
    } catch (err) {
      toast((err as Error).message, { tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut
    <div className="sd-back" onClick={onClose}>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- only stops clicks reaching the backdrop, or a mouse shortcut with a keyboard control inside */}
      <aside className="sd al-dialog" role="dialog" aria-modal="true" aria-labelledby="al-title" onClick={(ev) => ev.stopPropagation()} onKeyDown={(ev) => ev.key === "Escape" && onClose()}>
        <header className="sd-head">
          <h2 id="al-title">{e ? "Edit alert" : "Create alert"} on {scope === "watchlist" ? "your watch list" : seed.symbol}</h2>
          {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a dialog moves focus to its first control when it opens */}
          <button type="button" className="sd-close" aria-label="Close" autoFocus onClick={onClose}>
            <X size={18} strokeWidth={2} aria-hidden="true" />
          </button>
        </header>
        <div className="sd-body al-form">
          <label className="al-field">
            <span>Symbol</span>
            <select className="sd-select" value={scope} onChange={(ev) => setScope(ev.target.value as "stock" | "watchlist")}>
              <option value="stock">{seed.symbol}</option>
              <option value="watchlist">Every stock on my watch list</option>
            </select>
          </label>
          <label className="al-field">
            <span>Condition</span>
            <select className="sd-select" value={cond} onChange={(ev) => setCond(ev.target.value as AlertCondition)}>
              {CONDITIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  Price {c.label.toLowerCase()}
                </option>
              ))}
            </select>
          </label>
          {kind === "level" && (
            <>
              <label className="al-field">
                <span>Compared with</span>
                <select className="sd-select" value={source} onChange={(ev) => setSource(ev.target.value as Source)}>
                  <option value="value">Value</option>
                  {lineSeed && scope === "stock" && <option value="line">The drawn line</option>}
                  {EMAS.map((p) => (
                    <option key={p} value={`ema${p}`}>
                      EMA {p}
                    </option>
                  ))}
                </select>
              </label>
              {source === "value" && (
                <label className="al-field">
                  <span>Value</span>
                  <input className="sd-select" type="number" inputMode="decimal" step="any" value={value} onChange={(ev) => setValue(ev.target.value)} />
                </label>
              )}
            </>
          )}
          {kind === "channel" &&
            (channelFromDrawing && scope === "stock" ? (
              <p className="sd-note">Uses the drawing&apos;s two edges.</p>
            ) : (
              <>
                <label className="al-field">
                  <span>Upper bound</span>
                  <input className="sd-select" type="number" inputMode="decimal" step="any" value={upper} onChange={(ev) => setUpper(ev.target.value)} />
                </label>
                <label className="al-field">
                  <span>Lower bound</span>
                  <input className="sd-select" type="number" inputMode="decimal" step="any" value={lower} onChange={(ev) => setLower(ev.target.value)} />
                </label>
              </>
            ))}
          {kind === "move" && (
            <>
              <label className="al-field">
                <span>By {cond.endsWith("_pct") ? "(%)" : "(price)"}</span>
                <input className="sd-select" type="number" inputMode="decimal" step="any" min="0" value={amount} onChange={(ev) => setAmount(ev.target.value)} />
              </label>
              <label className="al-field">
                <span>Within (days)</span>
                <input className="sd-select" type="number" inputMode="numeric" min="1" max="250" value={bars} onChange={(ev) => setBars(ev.target.value)} />
              </label>
            </>
          )}
          <div className="al-field">
            <span>Trigger</span>
            <div className="cs-seg" role="radiogroup" aria-label="Trigger">
              <button type="button" role="radio" aria-checked={trigger === "once"} onClick={() => setTrigger("once")}>
                Only once
              </button>
              <button type="button" role="radio" aria-checked={trigger === "daily"} onClick={() => setTrigger("daily")}>
                Once per day
              </button>
            </div>
          </div>
          <label className="al-field">
            <span>Expiration</span>
            <input className="sd-select" type="date" value={expires} min={new Date().toISOString().slice(0, 10)} onChange={(ev) => setExpires(ev.target.value)} />
          </label>
          <label className="al-field al-msg">
            <span>Message</span>
            <textarea className="sd-select" rows={2} maxLength={500} placeholder="Optional note shown with the alert" value={message} onChange={(ev) => setMessage(ev.target.value)} />
          </label>
          <p className="sd-note">Checked after each scan, on the latest price. Up to {MAX_ALERTS} active alerts; a watch list alert counts as one.</p>
        </div>
        <footer className="sd-foot">
          <button type="button" className="button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="button primary" disabled={busy} onClick={() => void save()}>
            {e ? "Save" : "Create"}
          </button>
        </footer>
      </aside>
    </div>
  );
}

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

/** The Alerts panel: Alerts (pause, edit, delete) and Log. */
export function AlertsPanel({
  demo,
  alerts,
  log,
  onChanged,
  onEdit,
  onGo,
}: {
  demo: boolean;
  alerts: Alert[];
  log: AlertLog[];
  onChanged: () => void;
  onEdit: (a: Alert) => void;
  onGo: (exchange: string, symbol: string) => void;
}) {
  const [tab, setTab] = useState<"alerts" | "log">("alerts");
  const active = alerts.filter((a) => a.active).length;
  const unseen = log.filter((l) => !l.seen).length;
  useEffect(() => {
    if (tab === "log" && unseen) onChanged();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);
  const run = async (f: () => Promise<void>) => {
    try {
      await f();
    } catch (err) {
      toast((err as Error).message, { tone: "error" });
    }
    onChanged();
  };
  const [push, setPush] = useState<PushState | null>(null);
  useEffect(() => {
    if (!demo) void pushState().then(setPush).catch(() => setPush("unsupported"));
  }, [demo]);
  const flipPush = async () => {
    try {
      const next = push === "on" ? await disablePush() : await enablePush();
      setPush(next);
      if (next === "on") toast("Notifications on for this device");
      else if (next === "blocked") toast("Notifications are blocked. Allow them for this site in your browser or phone settings.", { tone: "error" });
    } catch (err) {
      toast((err as Error).message, { tone: "error" });
    }
  };
  const expired = (a: Alert) => Boolean(a.expires_at && new Date(a.expires_at) < new Date());
  return (
    <div className="ot-wrap al-panel">
      <div className="ot-tabs" role="tablist" aria-label="Alerts">
        <button type="button" role="tab" aria-selected={tab === "alerts"} onClick={() => setTab("alerts")}>
          Alerts ({active}/{MAX_ALERTS})
        </button>
        <button type="button" role="tab" aria-selected={tab === "log"} onClick={() => setTab("log")}>
          Log{unseen ? ` (${unseen} new)` : ""}
        </button>
      </div>
      {push && push !== "unsupported" && (
        <div className="al-push">
          <span>{push === "on" ? "Notifications on for this device, also when LuxBoom is closed." : push === "blocked" ? "Notifications are blocked for this site." : "Get alerts on this device even when LuxBoom is closed."}</span>
          {push !== "blocked" && (
            <button type="button" className="sd-reset" onClick={() => void flipPush()}>
              {push === "on" ? "Turn off" : "Turn on"}
            </button>
          )}
        </div>
      )}
      {tab === "alerts" ? (
        alerts.length ? (
          <ul className="al-list">
            {alerts.map((a) => (
              <li key={a.id} className="al-item" data-off={!a.active || undefined}>
                <button type="button" className="al-main" onClick={() => a.exchange && a.symbol && onGo(a.exchange, a.symbol)}>
                  <strong>{describe(a)}</strong>
                  <small>
                    {a.active ? (a.trigger === "once" ? "Only once" : "Once per day") : expired(a) ? "Expired" : a.last_fired && a.trigger === "once" ? `Went off ${a.last_fired}` : "Paused"}
                    {a.expires_at ? ` · until ${new Date(a.expires_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""}
                    {a.message ? ` · ${a.message}` : ""}
                  </small>
                </button>
                <button type="button" className="ot-eye" title={a.active ? "Pause" : "Restart"} aria-label={`${a.active ? "Pause" : "Restart"} ${describe(a)}`} onClick={() => void run(() => setAlertActive(demo, a.id, !a.active))}>
                  {a.active ? <Pause size={15} strokeWidth={1.8} /> : <Play size={15} strokeWidth={1.8} />}
                </button>
                <button type="button" className="ot-eye" title="Edit" aria-label={`Edit ${describe(a)}`} onClick={() => onEdit(a)}>
                  <Pencil size={15} strokeWidth={1.8} />
                </button>
                <button type="button" className="ot-eye" title="Delete" aria-label={`Delete ${describe(a)}`} onClick={() => void run(() => deleteAlert(demo, a.id))}>
                  <Trash2 size={15} strokeWidth={1.8} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="ot-hint">
            <Bell size={14} strokeWidth={1.8} aria-hidden="true" /> No alerts yet. Use the Alert button on the chart, or select a line and pick the bell.
          </p>
        )
      ) : log.length ? (
        <>
          <ul className="al-list">
            {log.map((l) => (
              <li key={l.id} className="al-item" data-new={!l.seen || undefined}>
                <button type="button" className="al-main" onClick={() => onGo(l.exchange, l.symbol)}>
                  <strong>{l.message}</strong>
                  <small>{when(l.fired_at)}</small>
                </button>
                <button type="button" className="ot-eye" title="Delete" aria-label={`Delete log entry ${l.message}`} onClick={() => void run(() => clearLog(demo, l.id))}>
                  <Trash2 size={15} strokeWidth={1.8} />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="sd-reset al-clear" onClick={() => void run(() => clearLog(demo))}>
            Clear log
          </button>
        </>
      ) : (
        <p className="ot-hint">Nothing has gone off yet. Alerts that fire show here for 90 days.</p>
      )}
    </div>
  );
}
