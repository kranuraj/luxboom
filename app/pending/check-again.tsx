"use client";

/** Reloads the page, which re-checks access: approved members go straight on to the screener. */
export function CheckAgain() {
  return (
    <button type="button" className="button primary" onClick={() => window.location.reload()}>
      Check again
    </button>
  );
}
