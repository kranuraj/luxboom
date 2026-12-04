// A recorder for phone gestures, switched on by opening a chart with ?debug=touch. It keeps the raw
// finger positions and, every frame, what the chart did, so a gesture on a real phone can be replayed
// and studied. Nothing is sent anywhere: the owner copies the log and pastes it in.

type Entry = (string | number)[];
const MAX = 6000;
let on = false;
const log: Entry[] = [];
let t0 = 0;

export function touchLogOn(): boolean {
  return on;
}

export function startTouchLog(box: HTMLElement, frame: () => Entry): () => void {
  on = true;
  t0 = performance.now();
  const ms = () => Math.round(performance.now() - t0);
  const touch = (e: TouchEvent) => {
    if (log.length >= MAX) return;
    const r = box.getBoundingClientRect();
    const pts = [...e.touches].map((t) => `${t.identifier}:${Math.round((t.clientX - r.left) * 10) / 10},${Math.round((t.clientY - r.top) * 10) / 10}`);
    log.push(["T", ms(), e.type.slice(5), e.cancelable ? 1 : 0, ...pts]);
  };
  let raf = 0;
  let active = 0;
  const tick = () => {
    raf = 0;
    if (log.length < MAX) log.push(["F", ms(), ...frame()]);
    // Frames are kept while fingers are down and for half a second after.
    if (active > 0 || performance.now() - lastUp < 500) raf = requestAnimationFrame(tick);
  };
  let lastUp = 0;
  const down = (e: TouchEvent) => {
    active = e.touches.length;
    touch(e);
    if (!raf) raf = requestAnimationFrame(tick);
  };
  const up = (e: TouchEvent) => {
    active = e.touches.length;
    lastUp = performance.now();
    touch(e);
  };
  // Window capture: sees every touch first, before any handler can stop it.
  window.addEventListener("touchstart", down, { capture: true, passive: true });
  window.addEventListener("touchmove", touch, { capture: true, passive: true });
  window.addEventListener("touchend", up, { capture: true, passive: true });
  window.addEventListener("touchcancel", up, { capture: true, passive: true });
  return () => {
    on = false;
    window.removeEventListener("touchstart", down, true);
    window.removeEventListener("touchmove", touch, true);
    window.removeEventListener("touchend", up, true);
    window.removeEventListener("touchcancel", up, true);
    cancelAnimationFrame(raf);
  };
}

export function touchLogText(): string {
  return JSON.stringify({ v: 1, ua: navigator.userAgent, dpr: devicePixelRatio, w: innerWidth, h: innerHeight, log });
}

export function clearTouchLog() {
  log.length = 0;
  t0 = performance.now();
}
