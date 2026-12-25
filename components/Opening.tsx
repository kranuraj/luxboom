"use client";

import "./opening.css";
import { useEffect, useRef, useState } from "react";
import { ART_H, drawFilm, END, PACE, SCENES, setFont, STILL } from "@/lib/opening-film";

/** Set once the opening has played (or was skipped), so this device doesn't show it again. */
export const OPENING_COOKIE = "lb_opening";

const PHONE = "(max-width: 759px)";

const LINES = [
  ["Less searching.", "More of the right charts."],
  ["Fresh breakouts,", "every day."],
  ["See which themes", "are leading."],
  ["Charts that keep", "your work."],
];

/** Phones: the first opening on a device, over the sign-in page: the film with a line about each part, then it fades
 *  into the form by itself. A tap anywhere, Escape or Skip goes there at once; Skip is a link that works on
 *  its own, so nobody is stuck here if scripts fail. */
export function Opening() {
  const [here, setHere] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [scene, setScene] = useState(-1);
  const canvas = useRef<HTMLCanvasElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const finish = useRef(() => {});
  const dialog = useRef<HTMLDivElement>(null);

  // The page behind can't be reached or scrolled while this is up.
  useEffect(() => {
    if (!here || leaving || !window.matchMedia(PHONE).matches) return;
    const page = document.querySelector<HTMLElement>(".lx");
    page?.setAttribute("inert", "");
    document.documentElement.classList.add("op-on");
    dialog.current?.focus({ preventScroll: true });
    return () => {
      page?.removeAttribute("inert");
      document.documentElement.classList.remove("op-on");
    };
  }, [here, leaving]);

  useEffect(() => {
    // Phones only (opening.css hides it elsewhere): computers go straight to signing in.
    if (!window.matchMedia(PHONE).matches) return setHere(false);
    const cv = canvas.current;
    const c = cv?.getContext("2d");
    if (!here || !cv || !c) return;
    setFont(getComputedStyle(document.body).fontFamily);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let size = { w: 0, h: 0, scale: 1, top: 0, dpr: 1 };
    let t = still ? STILL : 0;
    let last = 0;
    let frame = 0;
    const paint = () => {
      c.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      drawFilm(c, t, size.w, size.h, size.scale, size.top);
      setScene(SCENES.findIndex((s) => t >= s.from && t < s.to));
    };
    const fit = () => {
      const w = cv.clientWidth;
      const h = cv.clientHeight;
      if (!w || !h) return; // on its way out
      const room = h - (words.current?.offsetHeight ?? 0);
      const scale = Math.max(0.2, Math.min(w / 390, room / ART_H, 1.5));
      size = { w, h, scale, top: Math.max(0, (room - ART_H * scale) / 2), dpr: Math.min(2, window.devicePixelRatio || 1) };
      cv.width = Math.round(w * size.dpr);
      cv.height = Math.round(h * size.dpr);
      paint();
    };
    const tick = (now: number) => {
      t += last ? Math.min(0.05, (now - last) / 1000) * PACE : 0; // back from another tab: carry on, don't jump
      last = now;
      if (t >= END) return finish.current();
      paint();
      frame = requestAnimationFrame(tick);
    };
    const ro = new ResizeObserver(fit);
    ro.observe(cv);
    fit();
    const wait = still ? window.setTimeout(() => finish.current(), 3500) : 0;
    if (!still) frame = requestAnimationFrame(tick);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(frame);
      clearTimeout(wait);
    };
  }, [here]);

  const goOn = () => {
    if (leaving) return;
    document.cookie = `${OPENING_COOKIE}=1; path=/; max-age=34560000; samesite=lax`;
    setLeaving(true);
    window.setTimeout(() => {
      setHere(false);
      // Computers: ready to type. Phones: the page first, not a keyboard over half of it.
      const typing = window.matchMedia("(pointer: fine)").matches;
      document.getElementById(typing ? "username" : "sign-in")?.focus({ preventScroll: true });
    }, 580);
  };

  useEffect(() => {
    finish.current = goOn;
  });

  if (!here) return null;
  return (
    <div ref={dialog} tabIndex={-1} className="op" data-leaving={leaving ? "" : undefined} role="dialog" aria-modal="true" aria-label="Welcome to LuxBoom" onClick={goOn} onKeyDown={(e) => e.key === "Escape" && goOn()}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="op-words" ref={words}>
        <p className="sr-only">Less searching. More of the right charts. Fresh breakouts every day, the themes that are leading, and charts that keep your work.</p>
        <div className="op-lines" aria-hidden="true">
          {LINES.map(([a, b], i) => (
            <p key={i} data-on={scene === i ? "" : undefined} data-tint={i % 4}>
              <span>{a}</span>
              <span>{b}</span>
            </p>
          ))}
        </div>
      </div>
      <a className="op-skip" href="?signin=1" onClick={(e) => e.preventDefault()}>
        Skip
      </a>
    </div>
  );
}
