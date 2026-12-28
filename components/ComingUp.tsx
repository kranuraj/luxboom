"use client";

import "./today.css"; // the page and card colours
import "./gainers.css"; // the page's heading, as the gainers page
import "./coming-up.css";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { IpoPage } from "@/components/IpoPage";
import { pickChart } from "@/components/ChartPicker";
import { StockLogo } from "@/components/StockLogo";
import { TodayCard } from "@/components/TodayCard";
import { WatchStar } from "@/components/WatchStar";
import { band, comingDay, type Ipo, type ResultDay, resultsAhead, type Stage, stageOf } from "@/lib/calendar";
import { useBackCloses } from "@/lib/back";
import { publishList } from "@/lib/chart/list";
import { chartUrl } from "@/lib/chart/url";
import { healthOf } from "@/lib/ipo";
import { shortDate } from "@/lib/dates";
import { calendarOpensWith } from "@/lib/section";
import { useCalendar } from "@/lib/use-calendar";
import { activeList, useWatchlists, type WatchItem } from "@/lib/watchlist";

const SHOWN = 4;
const WEEK = 7;
const AHEAD = 14; // what the page holds

function mineOf(items: Pick<WatchItem, "exchange" | "symbol">[]) {
  const set = new Set(items.filter((i) => i.exchange === "NSE").map((i) => i.symbol));
  return (symbol: string) => set.has(symbol);
}

/** Companies reporting results in the next seven days, the member's own stocks first. */
export function ResultsCard({ demo, today, mine, onAll }: { demo: boolean; today: string; mine: Pick<WatchItem, "exchange" | "symbol">[]; onAll: () => void }) {
  const got = useCalendar(demo, today);
  if (got === null) return null;
  const isMine = mineOf(mine);
  const week = resultsAhead(got?.results ?? [], today, WEEK, isMine);
  // Four of them: the member's own, then the most traded; each in order of the day.
  const four = week.slice(0, SHOWN).sort((a, b) => Number(isMine(b.symbol)) - Number(isMine(a.symbol)) || a.day.localeCompare(b.day));
  const all = resultsAhead(got?.results ?? [], today, AHEAD, isMine).length;
  return (
    <TodayCard title="Results this week" className="cu-card" more={all ? `All ${all}` : undefined} onMore={all ? onAll : undefined}>
      {week.length ? (
        <ul className="td-rows">
          {four.map((r) => (
            <li key={r.symbol}>
              <Link className="td-row" href={chartUrl("NSE", r.symbol)} prefetch={false} onClick={(e) => pickChart(e, "NSE", r.symbol)}>
                <StockLogo symbol={r.symbol} size={36} />
                <span className="td-who">
                  <span className="td-name">{r.symbol}</span>
                  <span className="td-note">{isMine(r.symbol) ? "On your watch list" : r.name}</span>
                </span>
                <span className="cu-day">{comingDay(r.day, today)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="td-empty" data-wait={got ? undefined : ""}>{got ? "No results in the next 7 days." : "Loading…"}</p>
      )}
    </TodayCard>
  );
}

/** What comes next for it, and the line under that. */
function dates(i: Ipo, stage: Stage, today: string): [string, string] {
  const lists = i.lists ? `Lists about ${shortDate(i.lists)}` : "";
  if (stage === "soon") return [`Opens ${shortDate(i.open)}`, lists];
  if (stage === "open") return [i.close === today ? "Closes today" : `Open until ${shortDate(i.close)}`, lists];
  return [stage === "today" ? "Listing today" : i.lists ? comingDay(i.lists, today) : "Date awaited", i.sure || !i.lists ? "" : "Expected"];
}

function IpoRow({ i, stage, today, onOpen }: { i: Ipo; stage: Stage; today: string; onOpen: (symbol: string) => void }) {
  const [next, more] = dates(i, stage, today);
  // While it can still be applied for.
  const health = (stage === "open" || stage === "soon") && i.fin ? healthOf(i).score : null;
  return (
    <button type="button" className="td-row" onClick={() => onOpen(i.symbol)}>
      <StockLogo symbol={i.symbol} size={36} />
      <span className="td-who">
        <span className="td-name">{i.name}</span>
        <span className="td-note">{[band(i.price), i.sme && "SME"].filter(Boolean).join(" · ")}</span>
        {health != null && <span className="td-note">Health {health}/10</span>}
      </span>
      <span className={stage === "today" ? "cu-day cu-now" : "cu-day"}>
        {next}
        {more && <small>{more}</small>}
      </span>
      <ChevronRight className="cu-go" size={16} strokeWidth={2} aria-hidden="true" />
    </button>
  );
}

const staged = (ipos: Ipo[], today: string) => ipos.flatMap((i) => { const stage = stageOf(i, today); return stage ? [{ i, stage }] : []; });

/** IPOs listing today and next, with those still open or opening soon. */
export function IpoCard({ demo, today, onAll, onOpen }: { demo: boolean; today: string; onAll: () => void; onOpen: (symbol: string) => void }) {
  const got = useCalendar(demo, today);
  if (got === null) return null;
  const all = staged(got?.ipos ?? [], today);
  return (
    <TodayCard title="IPO listings" className="cu-card" more={all.length ? `All ${all.length}` : undefined} onMore={all.length ? onAll : undefined}>
      {all.length ? (
        <ul className="td-rows">
          {all.slice(0, SHOWN).map((x) => (
            <li key={x.i.symbol}><IpoRow {...x} today={today} onOpen={onOpen} /></li>
          ))}
        </ul>
      ) : (
        <p className="td-empty" data-wait={got ? undefined : ""}>{got ? "No IPOs waiting to list." : "Loading…"}</p>
      )}
    </TodayCard>
  );
}

const STAGES: [Stage, string][] = [
  ["today", "Listing today"],
  ["listing", "Waiting to list"],
  ["open", "Open now"],
  ["soon", "Opening soon"],
];

/** Everything ahead: two weeks of results day by day, and every IPO by where it stands. */
export function CalendarPage({ demo, today, onBack, canShare }: { demo: boolean; today: string; onBack: () => void; canShare: boolean }) {
  const got = useCalendar(demo, today);
  // One IPO, opened from Today (Back leads there) or from the list here (Back leads to the list, where it was).
  const [ipo, setIpo] = useState(() => calendarOpensWith.ipo);
  const [direct] = useState(() => calendarOpensWith.ipo !== null);
  useEffect(() => {
    calendarOpensWith.ipo = null;
  }, []);
  const place = useRef<number | null>(null);
  const openIpo = (symbol: string) => {
    place.current = window.scrollY;
    setIpo(symbol);
  };
  useBackCloses("ipo", ipo !== null && !direct, () => setIpo(null));
  useLayoutEffect(() => {
    if (ipo !== null || place.current === null) return;
    window.scrollTo(0, place.current);
    place.current = null;
  }, [ipo]);
  const [part, setPart] = useState(() => calendarOpensWith.part);
  const items = activeList(useWatchlists(demo))?.items;
  const days = useMemo(() => {
    const by = new Map<string, ResultDay[]>();
    for (const r of resultsAhead(got?.results ?? [], today, AHEAD, mineOf(items ?? []))) by.set(r.day, [...(by.get(r.day) ?? []), r]);
    return [...by].sort(([a], [b]) => (a < b ? -1 : 1));
  }, [got, today, items]);
  // The chart's next / previous follow this list when a stock is opened from it.
  useEffect(() => {
    if (part === "results") publishList("Results ahead", days.flatMap(([, rows]) => rows.map((r) => ({ exchange: "NSE", symbol: r.symbol }))));
  }, [days, part]);
  const ipos = staged(got?.ipos ?? [], today);
  const one = ipo === null ? undefined : ipos.find((x) => x.i.symbol === ipo);
  if (one) return <IpoPage {...one} today={today} demo={demo} back={direct ? "Today" : "IPOs"} onBack={direct ? onBack : () => setIpo(null)} canShare={canShare} />;
  return (
    <div className="gn">
      <button type="button" className="gn-back" onClick={onBack}>
        <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
        Today
      </button>
      <div className="gn-top">
        <div>
          <h2>{part === "results" ? "Results ahead" : "IPOs"}</h2>
          <p>{part === "results" ? "NSE · the next 14 days" : "NSE · listing and open to apply"}</p>
        </div>
        <div className="segmented" role="group" aria-label="Which dates">
          <button type="button" aria-pressed={part === "results"} onClick={() => setPart("results")}>Results</button>
          <button type="button" aria-pressed={part === "ipos"} onClick={() => setPart("ipos")}>IPOs</button>
        </div>
      </div>
      {got === undefined ? (
        <div className="skeleton-row" />
      ) : got === null ? (
        <p className="gn-none" role="alert">Couldn&apos;t load the dates just now. Please try again in a few minutes.</p>
      ) : part === "results" ? (
        days.length ? (
          <div className="cu-list">
            {days.map(([day, rows]) => (
              <Fragment key={day}>
                <h3>{comingDay(day, today)}</h3>
                <ul>
                  {rows.map((r) => (
                    <li key={r.symbol} className="cu-item">
                      <Link className="td-row" href={chartUrl("NSE", r.symbol)} prefetch={false} onClick={(e) => pickChart(e, "NSE", r.symbol)}>
                        <StockLogo symbol={r.symbol} size={36} />
                        <span className="td-who">
                          <span className="td-name">{r.symbol}</span>
                          <span className="td-note">{r.name}</span>
                        </span>
                      </Link>
                      <WatchStar demo={demo} exchange="NSE" symbol={r.symbol} />
                    </li>
                  ))}
                </ul>
              </Fragment>
            ))}
          </div>
        ) : (
          <p className="gn-none">No results in the next 14 days.</p>
        )
      ) : ipos.length ? (
        <div className="cu-list">
          {STAGES.map(([stage, label]) => {
            const here = ipos.filter((x) => x.stage === stage);
            return here.length ? (
              <Fragment key={stage}>
                <h3>{label}</h3>
                <ul>
                  {here.map((x) => (
                    <li key={x.i.symbol}><IpoRow {...x} today={today} onOpen={openIpo} /></li>
                  ))}
                </ul>
              </Fragment>
            ) : null;
          })}
        </div>
      ) : (
        <p className="gn-none">No IPOs waiting to list.</p>
      )}
      <p className="gn-foot">
        {part === "results"
          ? "Your watch list comes first, then the most traded stocks. Prices can jump either way after results. Companies can change the date."
          : "Listing days are expected (the third trading day after the issue closes) until NSE confirms them. For information, not a recommendation to apply."}
      </p>
    </div>
  );
}
