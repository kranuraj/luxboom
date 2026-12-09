"use client";

import { Circle, Square, Video, VideoOff, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** Opens the recorder from anywhere (admin menus). */
export const openRecorder = () => window.dispatchEvent(new Event("lb:recorder"));

const MAX_MS = 5 * 60 * 1000;

/** The best format this browser records: MP4 where it can (plays everywhere), otherwise WebM. */
function pickType(audioOnly: boolean): string {
  const list = audioOnly
    ? ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"]
    : ["video/mp4;codecs=avc1,mp4a", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  for (const t of list) if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(t)) return t;
  return "";
}

const stamp = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
};
const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;

/** A short soft beep: recording has started. */
function beep() {
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.3);
    o.onended = () => void ctx.close();
  } catch {
    // no sound: recording still starts
  }
}

type PipWindow = Window & { document: Document };
type Dpip = { requestWindow: (o: { width: number; height: number }) => Promise<PipWindow> };

/**
 * Admins: a Loom-style recorder. A round front-camera bubble (can be switched off, and dragged anywhere).
 * Computers record this tab (or a screen) with the bubble and the microphone; phones, which can't record
 * the screen, record the camera (or just the voice) instead. A 3-2-1 countdown and a beep start it. The
 * Stop button is never in the video: on computers it sits in a small separate window, on phones the screen
 * isn't recorded. When it stops, the file downloads to the device; nothing is uploaded.
 */
export function Recorder() {
  const [open, setOpen] = useState(false);
  const [phase, setPhase] = useState<"ready" | "armed" | "count" | "recording">("ready");
  const [count, setCount] = useState(3);
  const [ms, setMs] = useState(0);
  const [camOn, setCamOn] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [pip, setPip] = useState<PipWindow | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const cam = useRef<MediaStream | null>(null);
  const mic = useRef<MediaStream | null>(null);
  const screen = useRef<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const started = useRef(0);
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const canScreen = typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getDisplayMedia) && !/Android|iPhone|iPad/i.test(navigator.userAgent);

  const stopAll = useCallback(() => {
    for (const s of [cam.current, mic.current, screen.current]) s?.getTracks().forEach((t) => t.stop());
    cam.current = mic.current = screen.current = null;
  }, []);

  const close = useCallback(() => {
    if (rec.current && rec.current.state !== "inactive") {
      rec.current.onstop = null;
      rec.current.stop();
    }
    rec.current = null;
    stopAll();
    setPip((w) => {
      w?.close();
      return null;
    });
    setOpen(false);
    setPhase("ready");
    setMs(0);
  }, [stopAll]);

  const stop = useCallback(() => {
    if (rec.current && rec.current.state !== "inactive") rec.current.stop();
  }, []);

  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener("lb:recorder", on);
    return () => window.removeEventListener("lb:recorder", on);
  }, []);

  // The microphone turns on when the recorder opens.
  useEffect(() => {
    if (!open) return;
    setErr(null);
    let live = true;
    navigator.mediaDevices
      ?.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .then((s) => {
        if (!live) return s.getTracks().forEach((t) => t.stop());
        mic.current = s;
      })
      .catch(() => setErr("Allow the microphone for this site, then try again."));
    return () => {
      live = false;
    };
  }, [open]);

  // The camera follows its switch (off: the light goes off too).
  useEffect(() => {
    if (!open || !camOn) {
      cam.current?.getTracks().forEach((t) => t.stop());
      cam.current = null;
      return;
    }
    let live = true;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } } })
      .then((s) => {
        if (!live) return s.getTracks().forEach((t) => t.stop());
        cam.current = s;
        if (video.current) video.current.srcObject = s;
      })
      .catch(() => setErr("Allow the camera for this site, or switch the camera off."));
    return () => {
      live = false;
    };
  }, [open, camOn]);

  useEffect(() => {
    if (phase !== "recording") return;
    const id = window.setInterval(() => {
      const t = Date.now() - started.current;
      setMs(t);
      if (t >= MAX_MS) stop(); // the 5-minute limit
    }, 250);
    return () => window.clearInterval(id);
  }, [phase, stop]);

  const begin = (stream: MediaStream, audioOnly: boolean) => {
    const type = pickType(audioOnly);
    const r = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 2_500_000 });
    chunks.current = [];
    r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    r.onstop = () => {
      const kind = (r.mimeType || type || "video/webm").split(";")[0];
      const blob = new Blob(chunks.current, { type: kind });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `luxboom-${stamp()}.${kind.includes("mp4") ? (audioOnly ? "m4a" : "mp4") : "webm"}`;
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

  const pending = useRef<{ stream: MediaStream; audioOnly: boolean } | null>(null);

  // 1. Record: computers first pick what to share (this tab is offered first). Nothing else is open yet,
  //    so the browser can't offer the wrong window.
  const start = async () => {
    if (!mic.current) return;
    setErr(null);
    if (canScreen) {
      try {
        const opts = { video: { frameRate: 30 }, audio: false, preferCurrentTab: true, selfBrowserSurface: "include", surfaceSwitching: "exclude", monitorTypeSurfaces: "include" } as DisplayMediaStreamOptions;
        screen.current = await navigator.mediaDevices.getDisplayMedia(opts);
      } catch {
        return; // picking a screen was cancelled
      }
      screen.current.getVideoTracks()[0].addEventListener("ended", () => (rec.current ? stop() : close()));
      pending.current = { stream: new MediaStream([...screen.current.getVideoTracks(), ...mic.current.getAudioTracks()]), audioOnly: false };
      setPhase("armed"); // 2. a second tap starts it (and may open the small Stop window)
      return;
    }
    pending.current = cam.current
      ? { stream: new MediaStream([...cam.current.getVideoTracks(), ...mic.current.getAudioTracks()]), audioOnly: false }
      : { stream: mic.current, audioOnly: true }; // camera off on a phone: the voice alone
    void go(null);
  };

  // 2. Computers: the small Stop window (a separate window, so never in the video), then 3-2-1 and a beep.
  const armedGo = async () => {
    let win: PipWindow | null = null;
    const dpip = (window as unknown as { documentPictureInPicture?: Dpip }).documentPictureInPicture;
    if (dpip) {
      try {
        win = await dpip.requestWindow({ width: 220, height: 64 });
      } catch {
        win = null;
      }
    }
    void go(win);
  };

  const go = async (win: PipWindow | null) => {
    const p = pending.current;
    if (!p) return;
    if (win) {
      win.addEventListener("pagehide", stop); // closing the small window stops too
      setPip(win);
    }
    setPhase("count");
    for (const n of [3, 2, 1]) {
      setCount(n);
      await new Promise((r) => setTimeout(r, 900));
    }
    setPhase("ready");
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); // the countdown is gone from the screen
    beep();
    begin(p.stream, p.audioOnly);
    pending.current = null;
  };

  if (!open) return null;
  const recording = phase === "recording";
  const stopButton = (
    <button type="button" className="rec-stopbtn" onClick={stop} aria-label="Stop and download">
      <Square size={12} fill="currentColor" aria-hidden="true" />
      Stop · {clock(ms)} / 5:00
    </button>
  );
  return (
    <>
      {phase === "count" && (
        <div className="rec-count" aria-live="assertive">
          <span key={count}>{count}</span>
        </div>
      )}
      {camOn && (
        <div
          className="rec"
          style={pos ? { left: pos.x, top: pos.y, right: "auto", bottom: "auto" } : undefined}
          onPointerDown={(e) => {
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
          <video ref={video} autoPlay playsInline muted />
        </div>
      )}
      {/* Before recording: the controls. While recording on a computer they sit in the small Stop window,
          so nothing of them is in the video; phones record the camera, so a Stop button on screen is fine. */}
      {phase === "armed" && (
        <div className="rec-bar">
          <button type="button" className="rec-go" onClick={armedGo} aria-label="Start recording now">
            <Circle size={13} fill="currentColor" aria-hidden="true" /> Start recording
          </button>
          <button type="button" className="rec-x" onClick={close} aria-label="Cancel">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      {phase === "ready" && !recording && (
        <div className="rec-bar">
          <button type="button" className="rec-cam" onClick={() => setCamOn((v) => !v)} aria-pressed={camOn} aria-label={camOn ? "Camera on" : "Camera off"} title={camOn ? "Switch the camera off" : "Switch the camera on"}>
            {camOn ? <Video size={16} aria-hidden="true" /> : <VideoOff size={16} aria-hidden="true" />}
          </button>
          <button type="button" className="rec-go" onClick={start} disabled={!!err && !mic.current} aria-label="Start recording">
            <Circle size={13} fill="currentColor" aria-hidden="true" /> Record
          </button>
          <button type="button" className="rec-x" onClick={close} aria-label="Close recorder">
            <X size={16} aria-hidden="true" />
          </button>
        </div>
      )}
      {recording && !pip && <div className="rec-bar rec-bar-live">{stopButton}</div>}
      {recording && pip && createPortal(<PipStyles>{stopButton}</PipStyles>, pip.document.body)}
      {err && phase === "ready" && <p className="rec-err">{err}</p>}
    </>
  );
}

/** The small Stop window has no stylesheet of its own. */
function PipStyles({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: "grid", placeItems: "center", height: "100vh", margin: 0, background: "#0e1116", fontFamily: "system-ui, sans-serif" }}>
      <style>{`body{margin:0}.rec-stopbtn{display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 16px;border:0;border-radius:999px;background:#fff;color:#0e1116;font:600 14px system-ui;cursor:pointer;font-variant-numeric:tabular-nums}.rec-stopbtn svg{color:#e5484d}`}</style>
      {children}
    </div>
  );
}
