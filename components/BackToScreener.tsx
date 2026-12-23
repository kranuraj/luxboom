"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { screenerHref } from "@/lib/kept";

/** The back link on the other pages: returns to the screener tab last open, not always the first one. */
export function BackToScreener({ label }: { label: string }) {
  const [href, setHref] = useState("/");
  useEffect(() => setHref(screenerHref()), []);
  return (
    <Link href={href} className="back-link">
      <ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true" />
      {label}
    </Link>
  );
}
