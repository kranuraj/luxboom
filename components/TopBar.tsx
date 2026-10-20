import Link from "next/link";
import { LogOut, Settings2, UserRound } from "lucide-react";
import { signOut } from "@/app/actions";
import { Wordmark } from "@/components/Marks";
import type { Exchange } from "@/lib/types";

type Props = {
  exchange?: Exchange;
  isAdmin: boolean;
  email: string | null;
  demo: boolean;
};

export function TopBar({ exchange, isAdmin, email, demo }: Props) {
  return (
    <header className="topbar">
      <div className="wrap topbar-inner">
        <Link href={exchange ? `/?ex=${exchange}` : "/"} className="wordmark" aria-label="LuxBoom home">
          <Wordmark />
        </Link>

        {exchange && (
          <nav className="segmented" aria-label="Exchange">
            {(["NSE", "BSE"] as const).map((ex) => (
              <Link key={ex} href={`/?ex=${ex}`} aria-current={ex === exchange ? "page" : undefined} replace scroll={false}>
                {ex}
              </Link>
            ))}
          </nav>
        )}

        <details className="menu">
          <summary aria-label="Account menu">
            <UserRound size={18} strokeWidth={1.75} />
          </summary>
          <div className="menu-panel">
            <div className="menu-email">{demo ? "Demo mode" : email ?? "Signed in"}</div>
            {isAdmin && (
              <Link href="/admin" className="menu-item">
                <Settings2 size={16} strokeWidth={1.75} />
                Admin
              </Link>
            )}
            {!demo && (
              <form action={signOut}>
                <button type="submit" className="menu-item">
                  <LogOut size={16} strokeWidth={1.75} />
                  Sign out
                </button>
              </form>
            )}
          </div>
        </details>
      </div>
    </header>
  );
}
