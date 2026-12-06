// Screener criteria: reads what the admin types, pastes or reads off a screenshot (Chartink, TradingView,
// Trendlyne style) into a small rule tree the scanner runs on our own candles (scanner/screeners.py).
// Anything it can't read is kept as a "skipped" part and shown, never guessed.
// Server-side only: the browser gets the rule tree's plain description, not this code.

export type Tf = "D" | "W" | "M";
export type Field = "open" | "high" | "low" | "close" | "volume";
export type Fn = "ema" | "sma" | "wma" | "rsi" | "adx" | "atr" | "max" | "min" | "avg" | "abs";
export type Num =
  | { k: "num"; v: number }
  | { k: "field"; f: Field; tf: Tf; ago: number }
  | { k: "fn"; fn: Fn; tf: Tf; ago: number; n: number; of?: Num }
  | { k: "bin"; o: "+" | "-" | "*" | "/"; l: Num; r: Num };
export type Cond =
  | { k: "cmp"; o: ">" | ">=" | "<" | "<=" | "="; l: Num; r: Num }
  | { k: "and" | "or"; parts: Cond[] }
  | { k: "skip"; text: string };

const FIELDS: Record<string, Field> = { open: "open", high: "high", low: "low", close: "close", price: "close", ltp: "close", volume: "volume", vol: "volume" };
const FNS: Record<string, Fn> = {
  ema: "ema", sma: "sma", ma: "sma", wma: "wma", rsi: "rsi", adx: "adx", atr: "atr",
  max: "max", min: "min", highest: "max", lowest: "min", avg: "avg", average: "avg", abs: "abs",
};
/** Functions whose only input is a length (they work on candles, not on one series). */
const CANDLE_FNS = new Set<Fn>(["rsi", "adx", "atr"]);
const TFS: Record<string, Tf> = { daily: "D", day: "D", days: "D", weekly: "W", week: "W", weeks: "W", monthly: "M", month: "M", months: "M" };

type Tok = { t: "num" | "word" | "op" | "(" | ")" | ","; v: string };

function tokens(src: string): Tok[] {
  const out: Tok[] = [];
  const s = src
    .toLowerCase()
    .replace(/[“”]/g, '"')
    .replace(/≥/g, ">=")
    .replace(/≤/g, "<=")
    .replace(/\bcrore?s?\b|\bcr\b/g, "")
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/%/g, "");
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) i++;
    else if (/\d|\./.test(c) && /[\d.]/.test(s.slice(i, i + 2).replace(/^\.$/, "x"))) {
      const m = /^\d*\.?\d+/.exec(s.slice(i))!;
      out.push({ t: "num", v: m[0] });
      i += m[0].length;
    } else if (/[a-z_]/.test(c)) {
      const m = /^[a-z_][a-z_0-9]*/.exec(s.slice(i))!;
      out.push({ t: "word", v: m[0] });
      i += m[0].length;
    } else if (/[<>=!]/.test(c)) {
      const m = /^(>=|<=|==|=>|=<|>|<|=)/.exec(s.slice(i));
      if (m) {
        out.push({ t: "op", v: { "==": "=", "=>": ">=", "=<": "<=" }[m[0]] ?? m[0] });
        i += m[0].length;
      } else i++;
    } else if ("+-*/".includes(c)) out.push({ t: "op", v: c }), i++;
    else if (c === "(" || c === "[") out.push({ t: "(", v: "(" }), i++;
    else if (c === ")" || c === "]") out.push({ t: ")", v: ")" }), i++;
    else if (c === ",") out.push({ t: ",", v: "," }), i++;
    else i++;
  }
  return out;
}

class Fail extends Error {}

/** One line or clause → a condition (or throws when it can't read it). */
function parseClause(src: string): Cond {
  const tk = tokens(src);
  let p = 0;
  const peek = (o = 0) => tk[p + o];
  const word = (w: string) => peek()?.t === "word" && peek().v === w;
  const eat = (t: Tok["t"], v?: string) => {
    const x = peek();
    if (!x || x.t !== t || (v !== undefined && x.v !== v)) throw new Fail();
    p++;
    return x;
  };
  const skipWords = (...ws: string[]) => {
    while (peek()?.t === "word" && ws.includes(peek().v)) p++;
  };

  // "20 days ago", "1 week ago", "latest", "daily", "weekly"…: the timeframe and how many bars back.
  const prefix = (): { tf: Tf | null; ago: number } => {
    let tf: Tf | null = null;
    let ago = 0;
    for (;;) {
      skipWords("latest", "today", "current", "the", "of");
      if (peek()?.t === "num" && peek(1)?.t === "word" && TFS[peek(1).v] && peek(2)?.t === "word" && peek(2).v === "ago") {
        ago = Number(peek().v);
        tf = tf ?? TFS[peek(1).v];
        p += 3;
      } else if (peek()?.t === "word" && (peek().v === "previous" || peek().v === "prev" || peek().v === "yesterday")) {
        ago = 1;
        p++;
      } else if (peek()?.t === "word" && TFS[peek().v] && peek(1)?.t !== "num") {
        tf = TFS[peek().v];
        p++;
      } else return { tf, ago };
    }
  };

  const atom = (outer: Tf): Num => {
    const x = peek();
    if (!x) throw new Fail();
    // "52 week high", "50-day low": the highest high / lowest low over that many bars.
    if (x.t === "num" && peek(1)?.t === "word" && TFS[peek(1).v] && peek(2)?.t === "word" && (FIELDS[peek(2).v] === "high" || FIELDS[peek(2).v] === "low")) {
      const n = Number(x.v);
      const btf = TFS[peek(1).v];
      const f = FIELDS[peek(2).v];
      p += 3;
      if (!Number.isInteger(n) || n < 1 || n > 500) throw new Fail();
      return { k: "fn", fn: f === "high" ? "max" : "min", tf: btf, ago: 0, n, of: { k: "field", f, tf: btf, ago: 0 } };
    }
    if (x.t === "num" && !(peek(1)?.t === "word" && TFS[peek(1).v])) {
      p++;
      return { k: "num", v: Number(x.v) };
    }
    if (x.t === "(") {
      p++;
      const v = sum(outer);
      eat(")");
      return v;
    }
    if (x.t === "op" && x.v === "-") {
      p++;
      return { k: "bin", o: "-", l: { k: "num", v: 0 }, r: atom(outer) };
    }
    const pre = prefix();
    let tf = pre.tf ?? outer;
    const w = eat("word").v;
    if (FIELDS[w]) return { k: "field", f: FIELDS[w], tf, ago: pre.ago };
    // "52 week high" / "52w low" / "52-week high"
    const fn = FNS[w];
    if (!fn) throw new Fail();
    let n = fn === "rsi" || fn === "adx" || fn === "atr" ? 14 : 20;
    let of: Num | undefined = fn === "abs" ? undefined : CANDLE_FNS.has(fn) ? undefined : { k: "field", f: "close", tf, ago: 0 };
    if (peek()?.t === "(") {
      p++;
      // Chartink: ema( close , 13 ); TradingView: EMA(13); max( 20 , high ).
      const args: Num[] = [];
      if (peek()?.t !== ")") {
        args.push(sum(tf));
        while (peek()?.t === ",") p++, args.push(sum(tf));
      }
      eat(")");
      const nums = args.filter((a) => a.k === "num") as { k: "num"; v: number }[];
      const series = args.find((a) => a.k !== "num");
      if (fn === "abs") {
        if (args.length !== 1) throw new Fail();
        return { k: "fn", fn, tf, ago: pre.ago, n: 0, of: args[0] };
      }
      if (nums.length) n = nums[nums.length === 1 ? 0 : fn === "max" || fn === "min" ? 0 : nums.length - 1].v;
      if (series && !CANDLE_FNS.has(fn)) {
        of = series;
        // "ema( weekly close , 13 )": the timeframe of what it averages.
        if (!pre.tf && series.k === "field") tf = series.tf;
      }
    } else if (peek()?.t === "num") {
      // "SMA 50", "RSI 14"
      n = Number(eat("num").v);
    }
    if (!Number.isInteger(n) || n < 1 || n > 500) throw new Fail();
    return { k: "fn", fn, tf, ago: pre.ago, n, of };
  };
  const product = (tf: Tf): Num => {
    let l = atom(tf);
    while (peek()?.t === "op" && (peek().v === "*" || peek().v === "/")) {
      const o = eat("op").v as "*" | "/";
      l = { k: "bin", o, l, r: atom(tf) };
    }
    return l;
  };
  function sum(tf: Tf): Num {
    let l = product(tf);
    while (peek()?.t === "op" && (peek().v === "+" || peek().v === "-")) {
      const o = eat("op").v as "+" | "-";
      l = { k: "bin", o, l, r: product(tf) };
    }
    return l;
  }
  const compare = (): Cond => {
    if (peek()?.t === "(") {
      // A bracketed group of conditions, or a bracketed sum: try conditions first.
      const save = p;
      try {
        p++;
        const c = orExpr();
        eat(")");
        return c;
      } catch {
        p = save;
      }
    }
    const l = sum("D");
    // "between a and b" / "a to b" / "from a to b"
    skipWords("is", "in", "range");
    if (word("between") || word("from")) {
      p++;
      const a = sum("D");
      if (!(word("and") || word("to"))) throw new Fail();
      p++;
      const b = sum("D");
      return { k: "and", parts: [{ k: "cmp", o: ">=", l, r: a }, { k: "cmp", o: "<=", l, r: b }] };
    }
    let o: string | null = null;
    if (peek()?.t === "op" && [">", ">=", "<", "<=", "="].includes(peek().v)) o = eat("op").v;
    else if (word("above") || word("greater") || word("over") || word("higher")) (o = ">"), p++, skipWords("than", "or", "equal", "to");
    else if (word("below") || word("less") || word("under") || word("lower")) (o = "<"), p++, skipWords("than", "or", "equal", "to");
    else if (word("crossed") || word("crosses")) throw new Fail();
    if (!o) {
      // TradingView's "RSI (14) 50 – 75" / "Price 50 - 15000"
      if (peek()?.t === "num" && peek(1)?.t === "op" && peek(1).v === "-" && peek(2)?.t === "num") {
        const a = Number(eat("num").v);
        p++;
        const b = Number(eat("num").v);
        return { k: "and", parts: [{ k: "cmp", o: ">=", l, r: { k: "num", v: a } }, { k: "cmp", o: "<=", l, r: { k: "num", v: b } }] };
      }
      throw new Fail();
    }
    return { k: "cmp", o: o as ">", l, r: sum("D") };
  };
  const andExpr = (): Cond => {
    const parts = [compare()];
    while (word("and")) p++, parts.push(compare());
    return parts.length === 1 ? parts[0] : { k: "and", parts };
  };
  function orExpr(): Cond {
    const parts = [andExpr()];
    while (word("or")) p++, parts.push(andExpr());
    return parts.length === 1 ? parts[0] : { k: "or", parts };
  }
  const c = orExpr();
  if (p !== tk.length) throw new Fail();
  return c;
}

/**
 * The whole criteria: one condition per line (or joined by "and"). Chartink's wrapper
 * ( {cash} ( … ) ) is dropped. Lines it can't read come back as "skip".
 */
export function parseRule(src: string): Cond {
  const text = src
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\r/g, "")
    .slice(0, 4000);
  const lines = text
    .split(/\n|;|•/)
    .map((l) => l.trim())
    .filter((l) => /[a-z]/i.test(l));
  const parts: Cond[] = [];
  for (const line of lines) {
    try {
      parts.push(parseClause(line));
      continue;
    } catch {
      // A long Chartink line: split on its top-level "and" and read each part on its own.
    }
    for (const bit of splitTopAnd(line)) {
      try {
        parts.push(parseClause(bit));
      } catch {
        parts.push({ k: "skip", text: bit.replace(/\s+/g, " ").trim().slice(0, 120) });
      }
    }
  }
  const flat = parts.flatMap((c) => (c.k === "and" ? c.parts : [c]));
  return { k: "and", parts: flat };
}

function splitTopAnd(line: string): string[] {
  let s = line.trim();
  // Drop wrapping brackets: "( a and b )".
  while (s.startsWith("(") && s.endsWith(")") && depthOk(s.slice(1, -1))) s = s.slice(1, -1).trim();
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  const low = s.toLowerCase();
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") depth++;
    else if (s[i] === ")") depth--;
    else if (depth === 0 && low.startsWith(" and ", i)) {
      out.push(s.slice(start, i));
      start = i + 5;
    }
  }
  out.push(s.slice(start));
  return out.map((x) => x.trim()).filter(Boolean);
}
function depthOk(s: string): boolean {
  let d = 0;
  for (const c of s) {
    if (c === "(") d++;
    else if (c === ")" && --d < 0) return false;
  }
  return d === 0;
}

// ── Plain words, for the preview and the cards ──

const TF_WORD: Record<Tf, string> = { D: "", W: "weekly ", M: "monthly " };
const AGO_UNIT: Record<Tf, string> = { D: "day", W: "week", M: "month" };
const FN_WORD: Record<Fn, string> = { ema: "EMA", sma: "SMA", wma: "WMA", rsi: "RSI", adx: "ADX", atr: "ATR", max: "highest", min: "lowest", avg: "average", abs: "abs" };

export function describeNum(n: Num): string {
  const ago = (tf: Tf, k: number) => (k ? ` ${k} ${AGO_UNIT[tf]}${k > 1 ? "s" : ""} ago` : "");
  switch (n.k) {
    case "num":
      return String(n.v);
    case "field":
      return `${TF_WORD[n.tf]}${n.f}${ago(n.tf, n.ago)}`;
    case "fn": {
      if (n.fn === "abs") return `|${describeNum(n.of!)}|`;
      const of = n.of && !(n.of.k === "field" && n.of.f === "close" && n.of.ago === 0) ? ` of ${describeNum(n.of)}` : "";
      return `${TF_WORD[n.tf]}${FN_WORD[n.fn]} ${n.n}${of}${ago(n.tf, n.ago)}`;
    }
    case "bin":
      return `(${describeNum(n.l)} ${n.o === "*" ? "×" : n.o === "/" ? "÷" : n.o === "-" ? "−" : "+"} ${describeNum(n.r)})`;
  }
}
const CMP_WORD = { ">": ">", ">=": "≥", "<": "<", "<=": "≤", "=": "=" };
export function describe(c: Cond): string[] {
  if (c.k === "and") return c.parts.flatMap((x) => (x.k === "or" ? [describe(x).join(" or ")] : describe(x)));
  if (c.k === "or") return [`(${c.parts.map((x) => describe(x).join(" and ")).join(") or (")})`];
  if (c.k === "skip") return [`Skipped (not understood): ${c.text}`];
  if (c.k === "cmp") return [`${describeNum(c.l)} ${CMP_WORD[c.o]} ${describeNum(c.r)}`];
  return [];
}
/** The parts LuxBoom couldn't read. */
export function skipped(c: Cond): string[] {
  if (c.k === "skip") return [c.text];
  if (c.k === "and" || c.k === "or") return c.parts.flatMap(skipped);
  return [];
}
