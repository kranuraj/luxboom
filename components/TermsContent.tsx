import { Fragment, type ReactNode } from "react";

// Renders the Terms of use (and the Privacy notice) from their text. A small, safe subset of Markdown:
// "## " for a section, "- " for a list item, blank lines between paragraphs, **bold** and
// [text](https://…) or [text](/page) links. Everything else is plain text; nothing is ever inserted as HTML.

export type Terms = { version: number; body: string; updatedAt: string | null };

type Block = { kind: "h2"; text: string; id: string } | { kind: "p"; text: string } | { kind: "ul"; items: string[] };

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/^\d+\.\s*/, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function parseTerms(body: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: string[] | null = null;
  const flush = () => {
    if (para.length) blocks.push({ kind: "p", text: para.join(" ") });
    if (list) blocks.push({ kind: "ul", items: list });
    para = [];
    list = null;
  };
  for (const raw of body.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
    } else if (line.startsWith("## ")) {
      flush();
      const text = line.slice(3).trim();
      blocks.push({ kind: "h2", text, id: slug(text) });
    } else if (line.startsWith("- ")) {
      if (para.length) flush();
      (list ??= []).push(line.slice(2).trim());
    } else if (list) {
      list[list.length - 1] += ` ${line}`;
    } else {
      para.push(line);
    }
  }
  flush();
  return blocks;
}

/** **bold** and [text](https://…) or [text](/page) inside a line; everything else stays text. A link opens
 * in a new tab, so following one from the terms pop-up never leaves it. */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /\*\*([^*]+)\*\*|\[([^\]]+)\]\((https:\/\/[^\s)]+|\/(?!\/)[\w\-/#]*)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] != null) {
      out.push(<strong key={m.index}>{m[1]}</strong>);
    } else {
      out.push(
        <a key={m.index} href={m[3]} target="_blank" rel="noopener noreferrer">
          {m[2]}
        </a>,
      );
    }
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const updatedLabel = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(iso)) : null;

/** Version line (or `meta` in its place), an optional contents list, and the text itself. */
export function TermsContent({ terms, withContents = true, meta }: { terms: Terms; withContents?: boolean; meta?: string }) {
  const blocks = parseTerms(terms.body);
  const sections = blocks.filter((b): b is Extract<Block, { kind: "h2" }> => b.kind === "h2");
  const updated = updatedLabel(terms.updatedAt);
  // A paragraph before the first section is the summary.
  const firstSection = blocks.findIndex((b) => b.kind === "h2");
  const intro = firstSection === -1 ? blocks : blocks.slice(0, firstSection);
  const rest = firstSection === -1 ? [] : blocks.slice(firstSection);

  const render = (b: Block, i: number) =>
    b.kind === "h2" ? (
      <h2 key={i} id={b.id}>
        {b.text}
      </h2>
    ) : b.kind === "ul" ? (
      <ul key={i}>
        {b.items.map((item, j) => (
          <li key={j}>{inline(item)}</li>
        ))}
      </ul>
    ) : (
      <p key={i}>{inline(b.text)}</p>
    );

  return (
    <>
      <p className="terms-meta">
        {meta ?? `Version ${terms.version}${updated ? ` · Last updated ${updated}` : ""}`}
      </p>
      {intro.length > 0 && <div className="terms-summary">{intro.map(render)}</div>}
      {withContents && sections.length > 1 && (
        <nav className="terms-toc" aria-label="Contents">
          <ol>
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>{s.text.replace(/^\d+\.\s*/, "")}</a>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="terms-sections">
        {rest.map((b, i) => (
          <Fragment key={i}>{render(b, i)}</Fragment>
        ))}
      </div>
    </>
  );
}
