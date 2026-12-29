/**
 * EIN TEXT MIT EIN WENIG GESTALT (0085) — für den Baustein „Tekst" und die
 * Texte einer Präsentation. So, wie man es ohnehin in ein Textfeld schreibt:
 *
 * <code>
 *   ## Zwischenüberschrift
 *   # Eine grosse Zeile (eine E-Mail, ein Satz, der zählt)
 *   > Eine kleine, leise Zeile (ein Hinweis darunter)
 *   [Napisz do nas](mailto:…) · [O nas](#/o-nas)     — eine Zeile nur aus Verweisen: eine Reihe
 *   Ein Absatz mit einem [Verweis](https://…) darin.
 * </code>
 *
 * <b>Ein Verweis darf nur dorthin, wohin ein Verweis darf</b> (`safeHref`):
 * ins Netz, auf eine Seite hier, eine Szene, eine E-Mail, ein Telefon. Alles
 * andere bleibt, wie es geschrieben ist.
 *
 * <b>2026-10-22 — EIN LESER:</b> das Innere einer Zeile liest derselbe Leser
 * wie die Texte der Bibliothek und das Wissen in Cogita (`libraryMarkup.ts`):
 * `**fett**`, `*kursiv*`, `[napis](adres)`, `\\*` für ein Zeichen, wie es
 * ist. Die Zeilen selbst (`## `, `# `, `> `) bleiben, wie sie waren — die
 * Seiten, die es gibt, stehen so. Verweise auf Einträge (`[@…]`,
 * `[[Wort|@…]]`) und Fussnoten (`^[…]`) zeigt der Baustein „Tekst" mit seiner
 * Bibliothek (`library/LibraryLines.tsx`); hier, ohne Bibliothek, bleibt von
 * `[[Wort|@…]]` das Wort, eine Fussnote steht in Klammern, ein Verweis sagt
 * „[odwołanie niedostępne]". 2026-12-26: ein Ort `[[Kock|map:51.64,22.44]]` öffnet auch hier seine Karte.
 */

import { Fragment, lazy, Suspense, type ReactNode } from 'react';

import { inlineWords, isTextColor, parseInline, safeHref, unreadable, type Inline } from '../library/inlineMarkup';
import { Glue, glue, Tex } from './tex/Tex';

/* The map behind a place comes only with a text that names one; until then its words stand there. */
const Place = lazy(() => import('./geo/PlaceLink').then((m) => ({ default: m.PlaceLink })));

const LINK = /\[([^\]\n]{1,200})\]\(([^)\s]{1,600})\)/g;
const ONLY_LINKS = /^(\s*\[[^\]\n]{1,200}\]\([^)\s]{1,600}\)\s*[·|,•]?\s*)+$/;

/** Steht im Text ein Verweis oder eine Fussnote? Dann zeichnet ihn der Leser mit der Bibliothek (`library/LibraryLines.tsx`). */
export const REFERENCES = /\[@|\|(?:map:\s*)?@[^\]]*\]\]|\^\[/;

/** Ein Verweis: in diesem Fenster, wenn er hierher führt — sonst in einem neuen. */
function Link({ href, children }: { href: string; children: ReactNode }) {
  const outside = /^https?:/i.test(href);
  return (
    <a className="wk-link" href={href} {...(outside ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {children}
    </a>
  );
}

/** Das Gelesene ohne Bibliothek: Fett, Kursiv, Verweise; von `[[Wort|@…]]` das Wort. */
function inlines(list: readonly Inline[]): ReactNode[] {
  /* 2026-11-01 — Satzzeichen nach einem Wzór im Satz bleiben bei ihm. */
  return glue(list, (x) => x.t === 'math' && !x.display, (x) => (x.t === 'text' ? x.v : null), (_x, v): Inline => ({ t: 'text', v })).map(({ item: one, punct }, i) => {
    switch (one.t) {
      case 'text': return <Fragment key={i}>{one.v}</Fragment>;
      case 'br': return <br key={i} />;
      case 'math': return <Glue key={i} punct={punct}><Tex tex={one.tex} display={one.display} /></Glue>;
      case 'b': return <strong key={i}>{inlines(one.c)}</strong>;
      case 'i': return <em key={i}>{inlines(one.c)}</em>;
      case 'color': return isTextColor(one.color) ? <span key={i} className={'lib-c lib-c-' + one.color} data-text-color={one.color}>{inlines(one.c)}</span> : <Fragment key={i}>{inlines(one.c)}</Fragment>;
      case 'link': return <Link key={i} href={one.href}>{inlines(one.c)}</Link>;
      case 'ref': return <Fragment key={i}>{inlines(one.c)}</Fragment>;
      /* 2026-12-26 — a place with its coordinates opens the map; one that is an entry (no library here) stays its words. */
      case 'place': return 'at' in one.to
        ? <Suspense key={i} fallback={<Fragment>{one.c.length === 0 ? one.to.name : inlines(one.c)}</Fragment>}><Place at={one.to.at} {...(one.to.zoom === undefined ? {} : { zoom: one.to.zoom })} name={one.to.name ?? inlineWords(one.c)}>{one.c.length === 0 ? one.to.name : inlines(one.c)}</Place></Suspense>
        : <Fragment key={i}>{inlines(one.c)}</Fragment>;
      case 'note': return <small key={i} className="wk-card-aside"> ({inlines(one.c)})</small>;
      case 'cite': return <small key={i} className="wk-card-aside"> {unreadable()}</small>;
      default: return null;
    }
  });
}

/** Ein Stück Text mit seinen Verweisen — gelesen vom einen Leser. */
export function inline(text: string): ReactNode[] {
  return inlines(parseInline(text));
}

type LineKind = 'gap' | 'sub' | 'lead' | 'quiet' | 'links' | 'text';

/** Was eine Zeile ist — und ihr Text ohne das Zeichen davor. */
export function lineKind(line: string): { readonly kind: LineKind; readonly text: string } {
  const t = line.trim();
  if (t === '') return { kind: 'gap', text: '' };
  const sub = /^#{2,3}\s+(.*)$/.exec(t);
  if (sub !== null) return { kind: 'sub', text: sub[1] };
  const lead = /^#\s+(.*)$/.exec(t);
  if (lead !== null) return { kind: 'lead', text: lead[1] };
  const quiet = /^>\s?(.*)$/.exec(t);
  if (quiet !== null) return { kind: 'quiet', text: quiet[1] };
  if (ONLY_LINKS.test(t)) return { kind: 'links', text: t };
  return { kind: 'text', text: t };
}

/** Die Verweise einer Zeile, die nur aus Verweisen besteht — als Reihe. */
export function linkRow(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  for (const match of text.matchAll(LINK)) {
    const href = safeHref(match[2]);
    out.push(href === null ? <span key={match.index}>{match[1]}</span> : <Link key={match.index} href={href}>{inline(match[1])}</Link>);
  }
  return out;
}

/**
 * Eine Zeile als Element — mit den Klassen der Karte (`wk-card-*`). Eine
 * leere Zeile zeigt nur, wer sie zeigen will (`gaps`): in einer Pointe trennt
 * sie zwei Gedankengruppen, in einem Fliesstext ist sie nichts.
 */
export function RichLine({ line, gaps = false }: { line: string; gaps?: boolean }) {
  const { kind, text } = lineKind(line);
  switch (kind) {
    case 'gap': return gaps ? <span className="wk-card-gap" aria-hidden="true" /> : null;
    case 'sub': return <h3 className="wk-card-sub">{inline(text)}</h3>;
    case 'lead': return <p className="wk-card-lead">{inline(text)}</p>;
    case 'quiet': return <p className="wk-card-quiet">{inline(text)}</p>;
    case 'links': return <p className="wk-card-links">{linkRow(text)}</p>;
    case 'text': return <p className="wk-card-text">{inline(text)}</p>;
  }
}
