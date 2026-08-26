// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { ReactNode } from 'react';

/**
 * A deliberately small Markdown renderer for published legal documents.
 *
 * # Why not a library
 *
 * This renders exactly one class of input: the legal documents in `content/`, which we write. A
 * general Markdown library would bring a parser, a sanitiser and a supply chain to a site that
 * signs transactions, in order to support syntax these documents do not use. The subset below is
 * what the documents actually contain — headings, paragraphs, bold, inline code, bullet lists,
 * one pipe table, horizontal rules and HTML comments — and anything outside it renders as plain
 * text rather than as markup.
 *
 * **No raw HTML is ever emitted from the source.** There is no `dangerouslySetInnerHTML` here.
 * Every node below is a real React element, so a stray `<script>` in a document would appear on
 * the page as the literal characters `<script>` — which is the correct outcome for a file that is
 * published verbatim.
 *
 * # Why a document is rendered rather than retyped
 *
 * `content/excluded-jurisdictions.md` is read by the geoblock and published to visitors. If the
 * page were hand-copied JSX, the promise and the enforcement would be two files that agree only
 * as long as somebody remembers. Rendering the file itself removes that class of drift entirely.
 */

/** Inline: `**bold**` and `` `code` ``. Everything else is literal text. */
function inline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;

  while ((m = pattern.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith('**')) {
      out.push(
        <strong key={`${keyPrefix}-b${i}`} className="font-semibold text-[var(--px-ink)]">
          {tok.slice(2, -2)}
        </strong>,
      );
    } else {
      out.push(
        <code key={`${keyPrefix}-c${i}`} className="rounded-[2px] bg-[var(--px-elevated)] px-1 py-0.5 text-[0.9em]">
          {tok.slice(1, -1)}
        </code>,
      );
    }
    last = m.index + tok.length;
    i += 1;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const P = 'text-[1.0625rem] leading-[1.68] text-[var(--px-muted)]';

export function LegalMarkdown({ source }: { source: string }) {
  const lines = source.split('\n');
  const blocks: ReactNode[] = [];

  let para: string[] = [];
  let list: string[] = [];
  let table: string[][] = [];
  let key = 0;

  const flushPara = () => {
    if (!para.length) return;
    const text = para.join(' ');
    blocks.push(
      <p key={`p${key++}`} className={`${P} mt-4`}>
        {inline(text, `p${key}`)}
      </p>,
    );
    para = [];
  };

  const flushList = () => {
    if (!list.length) return;
    blocks.push(
      <ul key={`u${key++}`} className={`${P} mt-4 list-disc space-y-1.5 pl-6`}>
        {list.map((item, n) => (
          <li key={n}>{inline(item, `u${key}-${n}`)}</li>
        ))}
      </ul>,
    );
    list = [];
  };

  const flushTable = () => {
    if (!table.length) return;
    const [head, ...body] = table;
    if (!head) return;
    blocks.push(
      <div key={`t${key++}`} className="mt-5 overflow-x-auto rounded-[2px] border border-[var(--px-border)]">
        <table className="w-full border-collapse text-left text-[0.875rem]">
          <thead>
            <tr className="border-b border-[var(--px-border)] bg-[var(--px-elevated)] text-[var(--px-faint)]">
              {head.map((h, n) => (
                <th key={n} className="p-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((row, n) => (
              <tr key={n} className="border-b border-[var(--px-border)] last:border-0">
                {row.map((cell, c) => (
                  <td key={c} className="p-3 font-mono text-[var(--px-muted)]">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>,
    );
    table = [];
  };

  const flushAll = () => {
    flushPara();
    flushList();
    flushTable();
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const t = line.trim();

    // HTML comments carry machine-readable notes to maintainers, not content for readers.
    if (t.startsWith('<!--')) continue;

    if (!t) {
      flushAll();
      continue;
    }

    // Table rows. The separator row (|---|---|) is structure, not data.
    if (t.startsWith('|') && t.endsWith('|')) {
      flushPara();
      flushList();
      const cells = t.slice(1, -1).split('|').map((c) => c.trim());
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
      table.push(cells);
      continue;
    }
    flushTable();

    if (t === '---') {
      flushAll();
      blocks.push(<hr key={`h${key++}`} className="mt-8 border-[var(--px-border)]" />);
      continue;
    }

    const heading = /^(#{1,4})\s+(.*)$/.exec(t);
    if (heading) {
      flushAll();
      const level = (heading[1] ?? '').length;
      const text = heading[2] ?? '';
      if (level === 1) {
        blocks.push(
          <h1
            key={`h${key++}`}
            className="text-3xl font-semibold tracking-tight text-[var(--px-ink)] sm:text-4xl"
          >
            {text}
          </h1>,
        );
      } else if (level === 2) {
        blocks.push(
          <h2 key={`h${key++}`} className="mt-10 text-xl font-semibold text-[var(--px-ink)]">
            {inline(text, `h${key}`)}
          </h2>,
        );
      } else {
        blocks.push(
          <h3 key={`h${key++}`} className="mt-7 text-base font-semibold text-[var(--px-ink)]">
            {inline(text, `h${key}`)}
          </h3>,
        );
      }
      continue;
    }

    if (/^[-*]\s+/.test(t)) {
      flushPara();
      list.push(t.replace(/^[-*]\s+/, ''));
      continue;
    }
    flushList();

    para.push(t);
  }

  flushAll();

  return <div className="legal-doc">{blocks}</div>;
}
