import Link from "next/link";
import { DISCLAIMER } from "@/lib/terms";

/** The footer on every page: the short disclaimer and a link to the Terms of use. */
export function SiteFooter({ className }: { className?: string }) {
  return (
    <footer className={className ? `footer ${className}` : "footer"}>
      <span>{DISCLAIMER}</span>
      <span className="footer-links">
        <Link href="/terms">Terms of use</Link>
        <span aria-hidden="true">·</span>
        <span>© LuxBro</span>
      </span>
    </footer>
  );
}
