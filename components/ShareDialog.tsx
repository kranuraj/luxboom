"use client";

import { Check, Copy, Download, Share2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { shortDate } from "@/lib/dates";
import { renderShareImage, type ShareStock } from "@/lib/share-image";
import { useModalFocus } from "@/lib/use-modal-focus";
import type { Exchange, SignalType } from "@/lib/types";

export type ShareRequest = {
  type: SignalType | "rs" | "themes" | "rt";
  date: string;
  exchange: Exchange;
  stocks: ShareStock[];
  title?: string;
  /** A different image (e.g. the Themes snapshot), with its file name and description. */
  render?: () => Promise<Blob>;
  fileName?: string;
  alt?: string;
};

/** Preview of the day's share image, with share, copy and download. */
export function ShareDialog({ request, onClose }: { request: ShareRequest | null; onClose: () => void }) {
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");
  const panel = useRef<HTMLDivElement>(null);
  useModalFocus(Boolean(request), panel);

  useEffect(() => {
    if (!request) return;
    let url = "";
    let live = true;
    setImage(null);
    setStatus("idle");
    (request.render ? request.render() : renderShareImage({ ...request, type: request.type === "themes" || request.type === "rt" ? "rs" : request.type }))
      .then((blob) => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setImage({ blob, url });
      })
      .catch(() => live && setStatus("error"));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [request]);

  useEffect(() => {
    if (!request) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [request, onClose]);

  if (!request) return null;

  const kind = request.type === "rs" ? "rs" : request.type === "dot" ? "gd" : "gd-breakout";
  const fileName = request.fileName ?? `luxboom-${request.exchange.toLowerCase()}-${kind}-${request.date}.png`;
  const file = image ? new File([image.blob], fileName, { type: "image/png" }) : null;
  const canShare = Boolean(file && typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] }));
  const canCopy = typeof window !== "undefined" && "ClipboardItem" in window;

  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file] });
    } catch {
      // Closed the share sheet: nothing to do.
    }
  };

  const copy = async () => {
    if (!image) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": image.blob })]);
      setStatus("copied");
      window.setTimeout(() => setStatus("idle"), 2000);
    } catch {
      setStatus("error");
    }
  };

  return (
    <div className="share-dialog" role="dialog" aria-modal="true" aria-labelledby="share-title">
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Escape closes it; a click on the backdrop is a mouse shortcut */}
      <div className="drawer-scrim" onClick={onClose} />
      <div className="share-panel" ref={panel} tabIndex={-1}>
        <div className="drawer-head">
          <h2 id="share-title">Share image</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="share-preview">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image.url} alt={request.alt ?? `${request.title ?? (request.type === "dot" ? "GD" : "GD Breakout")} stocks for ${shortDate(request.date)}`} />
          ) : (
            <div className="skeleton-row share-skeleton" aria-busy="true" />
          )}
        </div>
        <div className="share-buttons">
          {canShare && (
            <button type="button" className="button primary" onClick={share} disabled={!image}>
              <Share2 size={16} aria-hidden="true" />
              Share
            </button>
          )}
          {canCopy && (
            <button type="button" className={canShare ? "button" : "button primary"} onClick={copy} disabled={!image}>
              {status === "copied" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
              <span aria-live="polite">{status === "copied" ? "Copied" : "Copy image"}</span>
            </button>
          )}
          {image && (
            <a className="button" href={image.url} download={fileName}>
              <Download size={16} aria-hidden="true" />
              Download
            </a>
          )}
        </div>
        {status === "error" && (
          <p className="form-msg error" role="alert">
            Couldn&apos;t do that on this browser. Use Download instead.
          </p>
        )}
      </div>
    </div>
  );
}
