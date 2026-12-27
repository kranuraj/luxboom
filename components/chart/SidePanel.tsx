"use client";

import { AlarmClock, Blend, Bookmark, Layers, Check, Coins, ChevronDown, Circle, Diamond, GripVertical, ListPlus, Pencil, Plus, Trash2, Undo2, Video, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { StockLogo } from "@/components/StockLogo";
import { toast } from "@/lib/toast";
import { IndicatorIcon, type IndicatorId } from "./IndicatorIcon";
import { WatchStar } from "@/components/WatchStar";
import { WatchFailed } from "@/components/WatchFailed";
import { loadSearchLists, type SearchItem, type SearchLists, type SearchTab } from "@/lib/chart/search-data";
import type { Exchange } from "@/lib/types";
import {
  activeList,
  addItem,
  canAdd,
  createList,
  deleteList,
  MEMBER_LIMIT,
  moveItem,
  removeItem,
  renameList,
  setActiveList,
  totalItems,
  useWatchlists,
  type WatchItem,
} from "@/lib/watchlist";
import { FlagTag } from "@/components/FlagTag";

// The chart's right side, as on TradingView: a strip of icons on the far right (the watch list, then
// the screener's lists) and, beside it, the panel of the one picked. Click a stock to switch to it.

export type PanelId = "watch" | "markets" | "tree" | "alerts" | Exclude<SearchTab, "all">;
type Go = (item: WatchItem, listName: string, items: WatchItem[]) => void;

// Named as on the Stocks page.
export const PANELS: { id: PanelId; label: string }[] = [
  { id: "watch", label: "Watch list" },
  { id: "gd", label: "Green Dot" },
  { id: "gdb", label: "Breakout" },
  { id: "rt", label: "Retest" },
  { id: "rs", label: "Strength" },
  { id: "markets", label: "Markets" },
];

/** The same plain line icons as the screener's tabs; a bookmark for the watch list. */
export function PanelIcon({ id, size = 18 }: { id: PanelId; size?: number }) {
  const p = { size, strokeWidth: 1.8, "aria-hidden": true } as const;
  if (id === "watch") return <Bookmark {...p} />;
  if (id === "gd") return <Circle {...p} size={size - 1} />;
  if (id === "gdb") return <Diamond {...p} />;
  if (id === "rt") return <Undo2 {...p} className="retest-icon" />;
  if (id === "markets") return <Coins {...p} />;
  return <Blend {...p} />;
}

type Props = {
  demo: boolean;
  exchange: string;
  current: WatchItem;
  open: PanelId | null;
  onOpen: (id: PanelId | null) => void;
  onGo: Go;
  /** The open panel's stocks, for the up / down arrow keys. */
  onList?: (name: string, items: WatchItem[]) => void;
  /** The indicators, switched on and off in one click from the bottom of the strip. */
  indicators?: IndicatorSwitch[];
  /** The Object tree (its own icon under the lists, after a divider). */
  tree?: React.ReactNode;
  /** The Alerts panel and how many alerts went off unseen. */
  alerts?: React.ReactNode;
  alertsNew?: number;
  /** Admins: opens the video recorder. */
  onRecord?: () => void;
};

export type IndicatorSwitch = { id: IndicatorId; label: string; on: boolean; disabled?: boolean; toggle: () => void };

/** Desktop: the icon strip and the open panel. */
export function SidePanel({ demo, exchange, current, open, onOpen, onGo, onList, indicators = [], tree, alerts, alertsNew = 0, onRecord }: Props) {
  return (
    <div className="sp">
      {open && (
        <aside className="sp-panel" aria-label={open === "tree" ? "Object tree" : open === "alerts" ? "Alerts" : PANELS.find((p) => p.id === open)?.label}>
          {open === "alerts" ? (
            <>
              <div className="sp-head">
                <h2 className="sp-title">Alerts</h2>
              </div>
              {alerts}
            </>
          ) : open === "tree" ? (
            <>
              <div className="sp-head">
                <h2 className="sp-title">Object tree</h2>
              </div>
              {tree}
            </>
          ) : open === "watch" ? (
            <WatchPanel demo={demo} exchange={exchange} current={current} onGo={onGo} onList={onList} />
          ) : open === "markets" ? (
            <MarketsGroup current={current} onGo={onGo} />
          ) : <TabPanel demo={demo} exchange={exchange} tab={open} current={current} onGo={onGo} onList={onList} />}
        </aside>
      )}
      <nav className="sp-rail" aria-label="Stock lists">
        {PANELS.map((p) => (
          <button key={p.id} type="button" className="sp-rail-btn" aria-pressed={open === p.id} aria-label={p.label} title={p.label} onClick={() => onOpen(open === p.id ? null : p.id)}>
            <PanelIcon id={p.id} />
          </button>
        ))}
        {tree && (
          <>
            <span className="sp-rail-div" aria-hidden="true" />
            <button type="button" className="sp-rail-btn" aria-pressed={open === "tree"} aria-label="Object tree" title="Object tree" onClick={() => onOpen(open === "tree" ? null : "tree")}>
              <Layers size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </>
        )}
        {alerts && (
          <button type="button" className="sp-rail-btn sp-alerts" aria-pressed={open === "alerts"} aria-label={alertsNew ? `Alerts, ${alertsNew} new` : "Alerts"} title="Alerts" onClick={() => onOpen(open === "alerts" ? null : "alerts")}>
            <AlarmClock size={18} strokeWidth={1.8} aria-hidden="true" />
            {alertsNew > 0 && <span className="tb-badge sp-badge">{alertsNew > 9 ? "9+" : alertsNew}</span>}
          </button>
        )}
        {onRecord && (
          <button type="button" className="sp-rail-btn" aria-label="Record a video" title="Record a video" onClick={onRecord}>
            <Video size={18} strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
        {indicators.length > 0 && (
          <div className="sp-inds" role="group" aria-label="Indicators">
            {indicators.map((i) => (
              <button
                key={i.id}
                type="button"
                className="sp-rail-btn sp-ind"
                aria-pressed={i.on}
                aria-label={`${i.label}: ${i.on ? "on" : "off"}`}
                title={`${i.label}: ${i.on ? "on, click to hide" : "off, click to show"}`}
                disabled={i.disabled}
                onClick={() => {
                  i.toggle();
                  toast(`${i.label} ${i.on ? "hidden" : "shown"}`);
                }}
              >
                <IndicatorIcon id={i.id} size={18} />
              </button>
            ))}
          </div>
        )}
      </nav>
    </div>
  );
}

function useSearchLists(demo: boolean, exchange: string) {
  const [lists, setLists] = useState<SearchLists | null>(null);
  useEffect(() => {
    let live = true;
    loadSearchLists(demo, exchange as Exchange).then(
      (l) => live && setLists(l),
      () => live && setLists({ all: [], gd: [], gdb: [], rt: [], rs: [] }),
    );
    return () => {
      live = false;
    };
  }, [demo, exchange]);
  return lists;
}

const same = (a: WatchItem, b: WatchItem) => a.exchange === b.exchange && a.symbol === b.symbol;

/** One of the screener's lists, as it is today. */
export function TabPanel({ demo, exchange, tab, current, onGo, onList }: { demo: boolean; exchange: string; tab: Exclude<SearchTab, "all">; current: WatchItem; onGo: Go; onList?: Props["onList"] }) {
  const lists = useSearchLists(demo, exchange);
  const items = lists?.[tab] ?? null;
  const label = PANELS.find((p) => p.id === tab)!.label;
  useEffect(() => onList?.(label, items ?? []), [onList, label, items]);
  return (
    <>
      <header className="sp-head">
        <h2 className="sp-title">
          <PanelIcon id={tab} size={14} /> {label}
        </h2>
        {items && <span className="sp-count">{items.length}</span>}
      </header>
      {!items ? (
        <p className="sp-empty">Loading…</p>
      ) : items.length === 0 ? (
        <p className="sp-empty">No stocks in {label} today.</p>
      ) : (
        <ul className="sp-list">
          {items.map((i) => (
            <li key={`${i.exchange}:${i.symbol}`} className="sp-row" aria-current={same(i, current) ? "true" : undefined}>
              <button type="button" className="sp-go" data-chart={`${i.exchange}:${i.symbol}`} ref={same(i, current) ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined} onClick={() => onGo(i, label, items)}>
                <StockLogo symbol={i.symbol} />
                <span className="sp-sym" title={i.tag ? `${i.name} · ${i.tag}` : i.name}>
                  {i.symbol}
                </span>
                <FlagTag exchange={i.exchange} symbol={i.symbol} />
              </button>
              <WatchStar demo={demo} exchange={i.exchange} symbol={i.symbol} size={14} className="watch-star sp-star" />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** The member's watch list: switch, add, remove, reorder, rename (admins: several lists). */
export function WatchPanel({ demo, exchange, current, onGo, onList }: { demo: boolean; exchange: string; current: WatchItem; onGo: Go; onList?: Props["onList"] }) {
  const s = useWatchlists(demo);
  const list = activeList(s);
  const search = useSearchLists(demo, exchange);
  const names = useMemo(() => new Map((search?.all ?? []).map((i) => [`${i.exchange}:${i.symbol}`, i.name])), [search]);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState("");
  const [adding, setAdding] = useState(false);
  const [q, setQ] = useState("");
  const [listsOpen, setListsOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dragFrom = useRef<number | null>(null);

  const items = useMemo(() => list?.items ?? [], [list]);
  useEffect(() => onList?.(list?.name ?? "Watch list", items), [onList, list?.name, items]);
  const has = (i: WatchItem) => items.some((x) => same(x, i));
  const matches = useMemo(() => {
    const t = q.trim().toUpperCase();
    if (!t || !search) return [];
    return search.all
      .filter((i) => i.symbol.includes(t) || i.name.toUpperCase().includes(t))
      .sort((a, b) => Number(b.symbol.startsWith(t)) - Number(a.symbol.startsWith(t)))
      .slice(0, 8);
  }, [q, search]);
  const add = (i: SearchItem | WatchItem) => {
    void addItem({ exchange: i.exchange, symbol: i.symbol });
    setQ("");
  };

  return (
    <>
      <header className="sp-head">
        {renaming && list ? (
          <form
            className="sp-rename"
            onSubmit={(e) => {
              e.preventDefault();
              void renameList(list.id, name);
              setRenaming(false);
            }}
          >
            {/* eslint-disable-next-line jsx-a11y/no-autofocus -- a dialog moves focus to its first control when it opens */}
            <input autoFocus maxLength={40} value={name} aria-label="Watch list name" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setRenaming(false)} onBlur={() => { void renameList(list.id, name); setRenaming(false); }} />
            <button type="submit" className="sp-icon" aria-label="Save name">
              <Check size={15} strokeWidth={2} aria-hidden="true" />
            </button>
          </form>
        ) : (
          <>
            <button
              type="button"
              className="sp-title sp-title-btn"
              aria-haspopup={s.isAdmin ? "menu" : undefined}
              aria-expanded={s.isAdmin ? listsOpen : undefined}
              title={s.isAdmin ? "Switch watch list" : "Rename"}
              onClick={() => {
                if (s.isAdmin) setListsOpen(!listsOpen);
                else if (list) {
                  setName(list.name);
                  setRenaming(true);
                }
              }}
            >
              <Bookmark size={15} strokeWidth={1.8} aria-hidden="true" />
              <span>{list?.name ?? "Watch list"}</span>
              {s.isAdmin && <ChevronDown size={14} strokeWidth={2} aria-hidden="true" />}
            </button>
            {list && (
              <button type="button" className="sp-icon" aria-label="Rename watch list" title="Rename" onClick={() => { setName(list.name); setRenaming(true); }}>
                <Pencil size={14} strokeWidth={1.9} aria-hidden="true" />
              </button>
            )}
            <button type="button" className="sp-icon" aria-label="Add a stock" title="Add a stock" aria-pressed={adding} disabled={!canAdd(s)} onClick={() => setAdding(!adding)}>
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </>
        )}
      </header>

      {listsOpen && s.isAdmin && (
        <div className="sp-lists" role="menu" aria-label="Watch lists">
          {s.lists.map((l) => (
            <button key={l.id} type="button" role="menuitemradio" aria-checked={l.id === list?.id} onClick={() => { setActiveList(l.id); setListsOpen(false); setConfirmDelete(false); }}>
              <span>{l.name}</span>
              <span className="sp-count">{l.items.length}</span>
            </button>
          ))}
          <button type="button" role="menuitem" className="sp-new" onClick={() => { void createList(`Watchlist ${s.lists.length + 1}`).then((l) => { if (l) { setName(l.name); setRenaming(true); } }); setListsOpen(false); }}>
            <ListPlus size={15} strokeWidth={1.9} aria-hidden="true" /> New watch list
          </button>
          {list && (
            <button
              type="button"
              role="menuitem"
              className="sp-danger"
              onClick={() => {
                if (!confirmDelete) return setConfirmDelete(true);
                void deleteList(list.id);
                setConfirmDelete(false);
                setListsOpen(false);
              }}
            >
              <Trash2 size={15} strokeWidth={1.9} aria-hidden="true" /> {confirmDelete ? `Click again to delete “${list.name}”` : "Delete this list"}
            </button>
          )}
        </div>
      )}

      {adding && (
        <div className="sp-add">
          <input
            // eslint-disable-next-line jsx-a11y/no-autofocus -- a dialog moves focus to its first control when it opens
            autoFocus
            value={q}
            placeholder="Symbol or company"
            aria-label="Find a stock to add"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && matches[0]) add(matches[0]);
              if (e.key === "Escape") setAdding(false);
            }}
          />
          {!has(current) && (
            <button type="button" className="sp-add-current" onClick={() => add(current)}>
              <Plus size={14} strokeWidth={2} aria-hidden="true" /> {current.symbol} (this chart)
            </button>
          )}
          {matches.length > 0 && (
            <ul className="sp-matches" role="listbox" aria-label="Matching stocks">
              {matches.map((m) => (
                <li key={`${m.exchange}:${m.symbol}`}>
                  <button type="button" role="option" aria-selected="false" disabled={has(m)} onClick={() => add(m)}>
                    <StockLogo symbol={m.symbol} size={20} />
                    <span className="sp-sym">{m.symbol}</span>
                    <span className="sp-tag">{has(m) ? "Added" : m.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}


      {!s.ready ? (
        <p className="sp-empty">Loading…</p>
      ) : s.failed ? (
        <WatchFailed className="sp-empty" />
      ) : items.length === 0 ? (
        <p className="sp-empty">
          No stocks yet. Tap ☆ beside a stock on any list, on this chart&apos;s name, or use +.
        </p>
      ) : (
        <ul className="sp-list" aria-label={list?.name}>
          {items.map((i, k) => (
            <li
              key={`${i.exchange}:${i.symbol}`}
              className="sp-row"
              aria-current={same(i, current) ? "true" : undefined}
              draggable
              onDragStart={(e) => {
                dragFrom.current = k;
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/x-lb-watch", String(k));
              }}
              onDragOver={(e) => {
                if (dragFrom.current !== null) e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (list && dragFrom.current !== null) void moveItem(list.id, dragFrom.current, k);
                dragFrom.current = null;
              }}
            >
              <span className="sp-grip" aria-hidden="true">
                <GripVertical size={13} strokeWidth={1.8} />
              </span>
              <button type="button" className="sp-go" data-chart={`${i.exchange}:${i.symbol}`} ref={same(i, current) ? (el) => el?.scrollIntoView({ block: "nearest" }) : undefined} onClick={() => onGo(i, list?.name ?? "Watch list", items)}>
                <StockLogo symbol={i.symbol} />
                <span className="sp-sym" title={names.get(`${i.exchange}:${i.symbol}`)}>
                  {i.symbol}
                </span>
                <FlagTag exchange={i.exchange} symbol={i.symbol} />
              </button>
              <button type="button" className="sp-icon sp-remove" aria-label={`Remove ${i.symbol}`} title="Remove" onClick={() => void removeItem(i)}>
                <X size={14} strokeWidth={2} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!s.isAdmin && s.ready && (
        <p className="sp-foot">
          {totalItems(s)} / {MEMBER_LIMIT} stocks
        </p>
      )}
    </>
  );
}

/** Markets: Bitcoin and gold, live (Binance's public prices, in US dollars), under the watch list. */
const MARKET_ITEMS: (WatchItem & { label: string; name: string })[] = [
  { exchange: "MKT", symbol: "BTC", label: "BTC/USD", name: "Bitcoin (via USDC)" },
  { exchange: "MKT", symbol: "BTCUSDT", label: "BTC/USDT", name: "Bitcoin in Tether" },
  { exchange: "MKT", symbol: "ETHUSDT", label: "ETH/USDT", name: "Ethereum" },
  { exchange: "MKT", symbol: "XAU", label: "XAU/USD", name: "Gold (via PAXG)" },
  { exchange: "MKT", symbol: "EURUSDT", label: "EUR/USDT", name: "Euro in Tether" },
];

export function MarketsGroup({ current, onGo }: { current: WatchItem; onGo: Go }) {
  return (
    <>
      <header className="sp-head">
        <h2 className="sp-title">
          Markets <span className="sp-live">Live</span>
        </h2>
      </header>
      <ul className="sp-list">
        {MARKET_ITEMS.map((i) => (
          <li key={i.symbol} className="sp-row" aria-current={same(i, current) ? "true" : undefined}>
            <button type="button" className="sp-go" data-chart={`${i.exchange}:${i.symbol}`} onClick={() => onGo(i, "Markets", MARKET_ITEMS)}>
              <StockLogo symbol={i.symbol} />
              <span className="sp-sym" title={`${i.name} · ${i.label}`}>
                {i.label}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="sp-note">Prices from Binance. BTC/USD is priced in USDC (a US-dollar coin), BTC/USDT in Tether; gold follows XAU/USD through PAXG.</p>
    </>
  );
}
