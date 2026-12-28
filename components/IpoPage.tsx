"use client";

import "./ipo-page.css";
import { ChevronLeft, Copy, FileText } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ShareDialog, type ShareRequest } from "@/components/ShareDialog";
import { StockLogo } from "@/components/StockLogo";
import { band, comingDay, type Ipo, type Stage } from "@/lib/calendar";
import { shortDate } from "@/lib/dates";
import { crore, type Health, healthOf, type IpoScore, leastOf, peOf, prospectusUrl, returnOf, rupees, times } from "@/lib/ipo";

const SAMPLE_SCORE: IpoScore = { score: 9, final: true, of: 47, up: 47, move: 28.6, fell: 0 };

/** The demand score, worked out on the server; null when there is nothing to say. */
function useScore(symbol: string, demo: boolean) {
  const [got, setGot] = useState<IpoScore | null>(null);
  useEffect(() => {
    let on = true;
    const read = demo ? Promise.resolve(symbol === "SAMPLEFOOD" ? SAMPLE_SCORE : symbol === "SAMPLEAERO" ? { waits: true as const } : null) : import("@/lib/ask").then((m) => m.ipoScore(symbol));
    read.then(
      (s) => on && setGot(s),
      () => {},
    );
    return () => {
      on = false;
    };
  }, [symbol, demo]);
  return got;
}

function Card({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="ip-card" aria-label={title}>
      <h3>{title}</h3>
      {children}
      {note && <p className="ip-note">{note}</p>}
    </section>
  );
}

function Score({ s, sme }: { s: IpoScore; sme: boolean }) {
  const board = sme ? "SME" : "main-board";
  return (
    <section className="ip-card ip-score" aria-label="Demand score">
      <h3>Demand score</h3>
      {s.waits ? (
        <p className="ip-say">Comes on the last day of bidding, when large investors place most of their bids.</p>
      ) : (
        <>
          <p className="ip-big">
            <strong>{s.score}</strong>
            <span>out of 10{s.final ? "" : " so far"}</span>
          </p>
          <div className="ip-steps" aria-hidden="true">
            {Array.from({ length: 10 }, (_, i) => (
              <i key={i} data-on={i < s.score || undefined} />
            ))}
          </div>
          <p className="ip-say">
            {s.up} of {s.of} {board} IPOs like this in 2025 and 2026 closed their first day higher. The typical first-day move was {s.move > 0 ? "+" : "−"}
            {Math.abs(s.move)}%{s.fell ? `, and ${s.fell} fell more than 10%` : ""}.
          </p>
          <p className="ip-note">
            {s.final ? "" : "Bids are still coming in, so this can change. "}
            From the bids of institutions and large investors, against past IPOs. It speaks of the first day only and says nothing about the months after.
          </p>
        </>
      )}
    </section>
  );
}

/** The company's own figures as checks, each with what was found. */
function HealthCard({ h }: { h: Health }) {
  const mark = (got: number, of: number) => (got === of ? "Pass" : got ? "Partly" : "Fail");
  return (
    <section className="ip-card ip-health" aria-label="Company health">
      <h3>Company health</h3>
      {h.score === null ? (
        <p className="ip-say">Too few figures could be read to give a score.</p>
      ) : (
        <>
          <p className="ip-big">
            <strong>{h.score}</strong>
            <span>out of 10</span>
          </p>
          <div className="ip-steps" aria-hidden="true">
            {Array.from({ length: 10 }, (_, i) => (
              <i key={i} data-on={i < h.score! || undefined} />
            ))}
          </div>
        </>
      )}
      <ul className="ip-checks">
        {h.checks.map((c) => {
          const m = mark(c.got, c.of);
          return (
            <li key={c.name} data-mark={m}>
              <i aria-hidden="true">{m === "Pass" ? "✓" : m === "Partly" ? "–" : "✕"}</i>
              <span>
                {c.name}
                <small>{c.says}</small>
              </span>
              <strong>
                <span className="sr-only">{m}: </span>
                {c.got}/{c.of}
              </strong>
            </li>
          );
        })}
      </ul>
      <p className="ip-note">
        {h.skipped.length ? `Not counted, as no figure could be read: ${h.skipped.join(", ").toLowerCase()}. ` : ""}
        This describes the company from its prospectus. It does not predict the price: on past main-board IPOs these figures did not tell which ones rose.
      </p>
    </section>
  );
}

/** Three years side by side; a loss hangs in red with its sign. */
function Years({ label, y, v }: { label: string; y: number[]; v: number[] }) {
  const most = Math.max(...v.map(Math.abs)) || 1;
  return (
    <div className="ip-years">
      <h4>{label}</h4>
      <ul>
        {v.map((n, i) => (
          <li key={y[i]}>
            <span className={n < 0 ? "ip-n down" : "ip-n"}>{crore(n)}</span>
            <i className={n < 0 ? "loss" : undefined} style={{ height: `${Math.max(3, (Math.abs(n) / most) * 92)}px` }} aria-hidden="true" />
            <small>FY{String(y[i]).slice(2)}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

const WHO: ["q" | "n" | "r" | "t", string, string][] = [
  ["q", "Institutions", "Mutual funds, banks, foreign funds"],
  ["n", "Large investors", "Bids over ₹2 lakh"],
  ["r", "Small investors", "Bids up to ₹2 lakh"],
  ["t", "Whole issue", ""],
];

/** One IPO: its dates and terms, who is selling, the bids, and the company's figures. */
export function IpoPage({ i, stage, today, demo, back, onBack, canShare }: { i: Ipo; stage: Stage; today: string; demo: boolean; back: string; onBack: () => void; canShare: boolean }) {
  const score = useScore(i.symbol, demo);
  const [sharing, setSharing] = useState<ShareRequest | null>(null);
  const closeShare = useCallback(() => setSharing(null), []);
  const head = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    head.current?.focus({ preventScroll: true });
  }, []);
  const least = leastOf(i);
  const whole = i.size ? i.size[0] + i.size[1] : 0;
  const bids = i.bids && stage !== "soon" ? WHO.filter(([k]) => i.bids?.[k] != null && (!i.sme || k === "t")) : [];
  const f = i.fin;
  const pe = peOf(i);
  const health = i.fin ? healthOf(i) : null;
  const ronw = returnOf(i);
  const facts: [string, string, string?][] = [
    ["Price", band(i.price) || "Not given yet"],
    ["Smallest application", least ? rupees(least.cost) : "Not given yet", least ? `${least.shares.toLocaleString("en-IN")} shares${i.sme ? ", 2 lots" : ""}` : undefined],
    ["Bidding", `${shortDate(i.open)} – ${shortDate(i.close)}`, stage === "open" ? (i.close === today ? "Closes today" : "Open now") : undefined],
    ["Listing", i.lists ? comingDay(i.lists, today) : "Date awaited", i.lists && !i.sure ? "Expected" : undefined],
  ];
  const more: [string, string, string?][] = f
    ? [
        ...(pe ? [["Price to earnings", `${pe.toFixed(1)}×`, "At the top price, before the new shares"] as [string, string, string]] : []),
        ...(ronw !== null ? [["Return on net worth", `${ronw.toFixed(1).replace("-", "−")}%`] as [string, string]] : []),
        ...(f.worth !== null ? [["Net worth", crore(f.worth)] as [string, string]] : []),
        ...(f.debt !== null ? [["Borrowings", crore(f.debt)] as [string, string]] : []),
      ]
    : [];
  const share = () =>
    setSharing({
      type: "rs",
      date: today,
      exchange: "NSE",
      stocks: [],
      fileName: `luxboom-ipo-${i.symbol.toLowerCase()}-${today}.png`,
      alt: `The ${i.name} IPO report`,
      render: () =>
        import("@/lib/ipo-share-image").then((m) =>
          m.renderIpoImage({
            name: i.name,
            kind: [i.kind, i.sme ? "SME" : "Main board"].filter(Boolean).join(" · "),
            today,
            facts,
            health,
            score,
            sme: i.sme,
            bids: bids.map(([k, name]) => [name, i.bids![k]!]),
            bidsTitle: i.close >= today && stage === "open" ? "Bids so far" : "Bids",
            size: i.size ?? null,
            fin: f ?? null,
            more,
          }),
        ),
    });
  return (
    <div className="gn ip">
      <div className="ip-bar">
        <button type="button" className="gn-back" onClick={onBack}>
          <ChevronLeft size={20} strokeWidth={2.2} aria-hidden="true" />
          {back}
        </button>
        {canShare && (
          <button type="button" className="gn-back ip-copy" onClick={share}>
            <Copy size={17} strokeWidth={2} aria-hidden="true" />
            Copy as image
          </button>
        )}
      </div>
      <div className="ip-top">
        <StockLogo symbol={i.symbol} size={56} />
        <div>
          <h2 ref={head} tabIndex={-1}>{i.name}</h2>
          <p>{[i.kind, i.sme ? "SME" : "Main board"].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      <dl className="ip-facts">
        {facts.map(([k, v, n]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>
              {v}
              {n && <small>{n}</small>}
            </dd>
          </div>
        ))}
      </dl>
      {health && health.checks.length > 0 && <HealthCard h={health} />}
      <div className="ip-grid">
        {score && <Score s={score} sme={i.sme} />}
        {bids.length > 0 && (
          <Card
            title={i.close >= today && stage === "open" ? "Bids so far" : "Bids"}
            note={i.sme ? "Shares asked for, against shares on offer. NSE doesn't say what is set aside for each group on SME issues." : "Shares asked for, against shares on offer, on NSE and BSE. When it's far above 1×, many who apply get none."}
          >
            <ul className="ip-bids">
              {bids.map(([k, name, who]) => (
                <li key={k} data-all={k === "t" || undefined}>
                  <span>
                    {name}
                    {who && <small>{who}</small>}
                  </span>
                  <strong>{times(i.bids![k]!)}</strong>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {i.size && (
          <Card
            title="Where the money goes"
            note={i.size[0] && i.size[1] ? undefined : i.size[0] ? "All of it is new money for the company." : "None of it reaches the company: today's holders are selling."}
          >
            <p className="ip-big ip-size">
              <strong>{crore(whole)}</strong>
              <span>issue size</span>
            </p>
            {i.size[0] > 0 && i.size[1] > 0 && (
              <>
                <div className="ip-split" aria-hidden="true">
                  <i style={{ flexGrow: i.size[0] }} />
                  <i style={{ flexGrow: i.size[1] }} />
                </div>
                <ul className="ip-keys">
                  <li>
                    To the company <strong>{crore(i.size[0])}</strong>
                  </li>
                  <li>
                    To holders selling <strong>{crore(i.size[1])}</strong>
                  </li>
                </ul>
              </>
            )}
          </Card>
        )}
        {f && (
          <section className="ip-card ip-money" aria-label="Sales and profit">
            <h3>Sales and profit</h3>
            <div className="ip-two">
              <Years label="Sales" y={f.y} v={f.sales} />
              <Years label="Profit after tax" y={f.y} v={f.profit} />
            </div>
            {more.length > 0 && (
              <dl className="ip-more">
                {more.map(([k, v, n]) => (
                  <div key={k}>
                    <dt>
                      {k}
                      {n && <small>{n}</small>}
                    </dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="ip-note">Years to March, read from the prospectus by computer. Check the prospectus before you act on them.</p>
          </section>
        )}
      </div>
      {i.doc && (
        <a className="button ip-doc" href={prospectusUrl(i.symbol)} rel="noopener noreferrer">
          <FileText size={17} strokeWidth={1.9} aria-hidden="true" />
          Prospectus (NSE, zip)
        </a>
      )}
      {!f && <p className="gn-foot">{i.doc ? "The company's figures couldn't be read clearly, so they aren't shown. They are in the prospectus." : "The company's figures appear once NSE has the prospectus."}</p>}
      <p className="gn-foot">For information, not a recommendation to apply.</p>
      {canShare && <ShareDialog request={sharing} onClose={closeShare} />}
    </div>
  );
}
