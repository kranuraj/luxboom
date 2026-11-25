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

/** Splits a string of emojis into single emojis (keeps combined ones like ❤️ or 🇮🇳 whole). */
function split(s: string): string[] {
  const seg = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
  return seg ? [...seg.segment(s)].map((x) => x.segment) : Array.from(s);
}

export function EmojiPicker({ onPick, onClose }: { onPick: (emoji: string) => void; onClose: () => void }) {
  const [group, setGroup] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const all = useMemo(() => GROUPS.map((g) => ({ name: g.name, list: split(g.emojis) })), []);

  useEffect(() => {
    box.current?.querySelector<HTMLButtonElement>(".ep-grid button")?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="ep-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className="ep" role="dialog" aria-label="Choose an emoji">
        <div className="ep-tabs" role="tablist" aria-label="Emoji groups">
          {all.map((g, k) => (
            <button key={g.name} type="button" role="tab" aria-selected={group === k} onClick={() => setGroup(k)}>
              {g.name}
            </button>
          ))}
        </div>
        <div className="ep-grid" role="listbox" aria-label={all[group].name}>
          {all[group].list.map((e, k) => (
            <button key={`${e}${k}`} type="button" role="option" aria-selected="false" aria-label={e} onClick={() => onPick(e)}>
              {e}
            </button>
          ))}
        </div>
        <p className="ep-hint">Pick one, then tap the chart to place it.</p>
      </div>
    </div>
  );
}
