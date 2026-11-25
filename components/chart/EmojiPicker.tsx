"use client";

import { useEffect, useMemo, useRef, useState } from "react";

// Emojis to drop on the chart, grouped as on a phone keyboard, with trading ones first.
const GROUPS: { name: string; emojis: string }[] = [
  { name: "Trading", emojis: "🚀📈📉💰💵💸🪙💎🔥⚡🎯🏆📊🐂🐻🧠⏳⌛🔔🚨⚠️✅❌🟢🔴🟡🟠🔵🟣⬆️⬇️↗️↘️➡️⬅️🔝🆕🆗💯" },
  { name: "Faces", emojis: "😀😃😄😁😆😅🤣😂🙂🙃😉😊😇🥰😍🤩😘😋😛😜🤪😝🤑🤗🤭🤫🤔🤐🤨😐😑😶😏😒🙄😬😮‍💨🤥😌😔😪🤤😴😷🤒🤕🤢🤮🥵🥶🥴😵🤯🤠🥳😎🤓🧐😕😟🙁😮😯😲😳🥺😦😧😨😰😥😢😭😱😖😣😞😓😩😫🥱😤😡😠🤬😈👿💀☠️💩🤡👻👽🤖" },
  { name: "Hands", emojis: "👍👎👊✊🤛🤜👏🙌👐🤲🤝🙏✌️🤞🤟🤘👌🤌🤏👈👉👆👇☝️✋🤚🖐️🖖👋🤙💪🫡👀👁️" },
  { name: "Symbols", emojis: "❤️🧡💛💚💙💜🖤🤍🤎💔❗❓‼️⁉️💤💢💥💫💦💨🕳️💬💭🗯️♻️⚜️🔱📛🔰⭕✳️❇️🔆🔅〽️©️®️™️🔟🔢#️⃣*️⃣🔼🔽⏫⏬⏸️⏹️⏺️▶️◀️🔀🔁🔂" },
  { name: "Objects", emojis: "📌📍📎🖇️📏📐✂️🗂️📁📅📆🗓️📇📋📒📓📔📕📗📘📙📚📖🔖🔗🧷🔒🔓🔑🗝️🔨🛠️⚙️🧲💡🔦🕯️🧯🛢️💳🧾📦📫📬📮✏️✒️🖊️🖋️🖍️📝💼📢📣⏰⏱️⏲️🕰️" },
  { name: "Nature", emojis: "🌞🌝🌚🌕🌑🌓⭐🌟✨☄️🌈☀️⛅☁️🌧️⛈️🌩️❄️☃️🌊💧🌱🌲🌳🌴🌵🌾🍀🍁🍂🍃🌸🌹🌻🌼🐶🐱🐭🐹🐰🦊🐼🐨🐯🦁🐮🐷🐸🐵🐔🐧🐦🦅🦉🐺🐗🐴🦄🐝🦋🐌🐢🐍🦖🐙🦈🐳🐋🐬" },
  { name: "Flags", emojis: "🏁🚩🎌🏴🏳️🇮🇳🇺🇸🇬🇧🇯🇵🇨🇳🇩🇪🇫🇷🇪🇺🇸🇬🇦🇪" },
];

const ICONS = ["🚀", "😀", "👍", "❤️", "📌", "🌞", "🏁"];
const RECENT_KEY = "lb_recent_emoji";

/** Splits a string of emojis into single emojis (keeps combined ones like ❤️ or 🇮🇳 whole). */
function split(s: string): string[] {
  const seg = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
  return seg ? [...seg.segment(s)].map((x) => x.segment) : Array.from(s);
}
function readRecent(): string[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((e): e is string => typeof e === "string" && e.length <= 16).slice(0, 24) : [];
  } catch {
    return [];
  }
}

/** TradingView's emoji panel: opens beside the tool bar, one long list that scrolls down, a
 *  heading per group, and group icons at the top that jump to it. */
export function EmojiPicker({ onPick, onClose }: { onPick: (emoji: string) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [recent] = useState(readRecent);
  const all = useMemo(
    () => [...(recent.length ? [{ name: "Recently used", icon: "🕘", list: recent }] : []), ...GROUPS.map((g, k) => ({ name: g.name, icon: ICONS[k], list: split(g.emojis) }))],
    [recent],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement;
      if (!box.current?.contains(t) && !t.closest?.("[data-emoji-tool]")) onClose();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown, true);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown, true);
    };
  }, [onClose]);

  const pick = (e: string) => {
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify([e, ...readRecent().filter((x) => x !== e)].slice(0, 24)));
    } catch {
      // private mode
    }
    onPick(e);
  };
  const jump = (k: number) => {
    const el = list.current?.querySelector<HTMLElement>(`[data-group="${k}"]`);
    if (el && list.current) list.current.scrollTo({ top: el.offsetTop - list.current.offsetTop, behavior: "smooth" });
    setActive(k);
  };
  const onScroll = () => {
    const l = list.current;
    if (!l) return;
    const heads = [...l.querySelectorAll<HTMLElement>("[data-group]")];
    let k = 0;
    for (const h of heads) if (h.offsetTop - l.offsetTop <= l.scrollTop + 8) k = Number(h.dataset.group);
    setActive(k);
  };

  return (
    <div ref={box} className="ep-side" role="dialog" aria-label="Emojis">
      <div className="ep-tabs" role="tablist" aria-label="Emoji groups">
        {all.map((g, k) => (
          <button key={g.name} type="button" role="tab" aria-selected={active === k} aria-label={g.name} title={g.name} onClick={() => jump(k)}>
            {g.icon}
          </button>
        ))}
      </div>
      <div ref={list} className="ep-list" onScroll={onScroll}>
        {all.map((g, k) => (
          <section key={g.name} aria-label={g.name}>
            <h3 data-group={k}>{g.name}</h3>
            <div className="ep-grid">
              {g.list.map((e, n) => (
                <button key={`${e}${n}`} type="button" aria-label={e} title={e} onClick={() => pick(e)}>
                  {e}
                </button>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
