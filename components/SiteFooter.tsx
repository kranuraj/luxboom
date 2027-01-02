"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
import { DISCLAIMER } from "@/lib/terms";

const LINKS: [string, string][] = [
  ["/terms", "Terms of use"],
  ["/privacy", "Privacy"],
  ["/help", "Help"],
];

/** The footer on every page: the short disclaimer and links to the terms, privacy notice and help (not to the page you're on). */
export function SiteFooter({ className }: { className?: string }) {
  const path = usePathname();
  return (
    <footer className={className ? `footer ${className}` : "footer"}>
      <span>{DISCLAIMER}</span>
      <span className="footer-links">
        {LINKS.filter(([href]) => href !== path).map(([href, label]) => (
          <Fragment key={href}>
            {/* Rarely opened: not fetched ahead. */}
            <Link href={href} prefetch={false}>{label}</Link>
            <span aria-hidden="true">·</span>
          </Fragment>
        ))}
        <span>© 2026 LuxBoom</span>
      </span>
    </footer>
  );
}
