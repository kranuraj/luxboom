"use client";

// Last resort when the root layout itself fails: no stylesheet, so the few styles are inline.
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en-IN">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#fff", color: "#0b0b0c" }}>
        <main style={{ maxWidth: 420, margin: "18vh auto", padding: "0 16px" }}>
          <h1 style={{ fontSize: 24, margin: "0 0 8px" }}>Something went wrong</h1>
          <p style={{ color: "#626a78", lineHeight: 1.5 }}>
            LuxBoom couldn&apos;t load this page. Try again, and if it keeps happening, message the LuxBoom team on TradingView.
          </p>
          <button type="button" onClick={reset} style={{ font: "inherit", padding: "10px 16px", borderRadius: 10, border: "1px solid #0b0b0c", background: "#0b0b0c", color: "#fff" }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
