"use client";

import { Circle, Square, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

/** Opens the recorder from anywhere (admin menus). */
export const openRecorder = () => window.dispatchEvent(new Event("lb:recorder"));

const MAX_MS = 5 * 60 * 1000;

/** The best format this browser records: MP4 where it can (plays everywhere), otherwise WebM. */
function pickType(): string {
  for (const t of ["video/mp4;codecs=avc1,mp4a", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"])
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) return t;
  return "";
}

const stamp = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
};
const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/**
 * Admins: a Loom-style recorder. A round front-camera bubble that can be dragged anywhere. Computers
 * record this tab (or a screen) with the bubble and the microphone; phones, which can't record the screen,
 * record the camera and microphone. When it stops, the video downloads to the device; nothing is uploaded.
 */
export function Recorder() {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<"ready" | "recording">("ready");
  const [ms, setMs] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const cam = useRef<MediaStream | null>(null);
  const screen = useRef<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const canScreen = typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getDisplayMedia) && !/Android|iPhone|iPad/i.test(navigator.userAgent);

  const stopAll = useCallback(() => {
    for (const s of [cam.current, screen.current]) s?.getTracks().forEach((t) => t.stop());
    cam.current = screen.current = null;
  }, []);

  const close = useCallback(() => {
    if (rec.current && rec.current.state !== "inactive") {
      rec.current.onstop = null;
      rec.current.stop();
    }
    rec.current = null;
    stopAll();
    setOpen(false);
    setPhase("ready");
    setMs(0);
  }, [stopAll]);

  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener("lb:recorder", on);
    return () => window.removeEventListener("lb:recorder", on);
  }, []);

  // The camera and microphone turn on when the recorder opens, so the bubble shows straight away.
  useEffect(() => {
    if (!open) return;
    setErr(null);
    let live = true;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: { echoCancellation: true, noiseSuppression: true } })
      .then((s) => {
        if (!live) return s.getTracks().forEach((t) => t.stop());
        cam.current = s;
        if (video.current) video.current.srcObject = s;
      })
      .catch(() => setErr("Allow the camera and microphone for this site, then try again."));
    return () => {
      live = false;
    };
  }, [open]);

  useEffect(() => {
    if (phase !== "recording") return;
    const id = window.setInterval(() => {
      const t = Date.now() - started.current;
      setMs(t);
      if (t >= MAX_MS) rec.current?.stop(); // the 5-minute limit
    }, 250);
    return () => window.clearInterval(id);
  }, [phase]);

  const start = async () => {
    if (!cam.current) return;
    setErr(null);
    let stream: MediaStream;
    if (canScreen) {
      try {
        // Chrome offers this tab first; the bubble is on the page, so it's in the video.
        const opts = { video: { frameRate: 30 }, audio: false, preferCurrentTab: true, selfBrowserSurface: "include" } as DisplayMediaStreamOptions;
        screen.current = await navigator.mediaDevices.getDisplayMedia(opts);
      } catch {
        return; // picking a screen was cancelled
      }
      stream = new MediaStream([...screen.current.getVideoTracks(), ...cam.current.getAudioTracks()]);
      // Stopping the share from the browser's own bar ends the recording too.
      screen.current.getVideoTracks()[0].addEventListener("ended", () => rec.current?.stop());
    } else {
      stream = cam.current;
    }
    const type = pickType();
    const r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 2_500_000 });
    chunks.current = [];
    r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    r.onstop = () => {
      const kind = (r.mimeType || type || "video/webm").split(";")[0];
      const blob = new Blob(chunks.current, { type: kind });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `luxboom-${stamp()}.${kind.includes("mp4") ? "mp4" : "webm"}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      close();
    };
    r.start(1000);
    rec.current = r;
    started.current = Date.now();
    setMs(0);
    setPhase("recording");
  };

  if (!open) return null;
  const left = pos?.x;
  const top = pos?.y;
  return (
    <div
      className="rec"
      data-phase={phase}
      style={left != null ? { left, top, right: "auto", bottom: "auto" } : undefined}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        const box = e.currentTarget.getBoundingClientRect();
        drag.current = { dx: e.clientX - box.left, dy: e.clientY - box.top };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const box = e.currentTarget.getBoundingClientRect();
        setPos({
          x: Math.min(Math.max(0, e.clientX - drag.current.dx), window.innerWidth - box.width),
          y: Math.min(Math.max(0, e.clientY - drag.current.dy), window.innerHeight - box.height),
        });
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <div className="rec-bubble">
        <video ref={video} autoPlay playsInline muted />
      </div>
      <div className="rec-bar">
        {phase === "ready" ? (
          <button type="button" className="rec-go" onClick={start} disabled={!!err} aria-label="Start recording">
            <Circle size={14} fill="currentColor" aria-hidden="true" /> Record
          </button>
        ) : (
          <button type="button" className="rec-stop" onClick={() => rec.current?.stop()} aria-label="Stop and download">
            <Square size={12} fill="currentColor" aria-hidden="true" /> {clock(ms)} / 5:00
          </button>
        )}
        <button type="button" className="rec-x" onClick={close} aria-label={phase === "recording" ? "Discard recording" : "Close recorder"}>
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      {err && <p className="rec-err">{err}</p>}
    </div>
  );
}
