/**
 * ORBIS — one slide (content/content.ts): text in the markup of the app, a drawing, a sealed picture. Props only: no
 * knowledge base, no context needed. References `[[word|lex:term]]` and quotations `![words|bib:entry, place]` are looked
 * up through `lookup`.
 */

import { useEffect, useId, useMemo, useState } from 'react';

import { slideDrawingText, WithSlideDrawing } from '../../cogita/SlideDrawing';
import '../../cogita/cogita.css';
import { useT } from '../../core/i18n';
import type { LibEntry, Lookup } from '../../library/libraryKinds';
import { parseMarkup } from '../../library/libraryMarkup';
import { Blocks, countNotes, MarkupLinks, NoteList, type MarkupLinkTo } from '../../library/markupView';
import type { Slide } from '../content/content';
import { wordsOf } from './wordsOf';
import './slideFace.css';

/** What the slide refers to. Everything is optional: without it the words as written stay. */
export interface SlideLookup {
  /** An entry of a Lexicon, `lex:term`; `undefined`: not readable. */
  readonly term?: (ref: string) => { readonly title: string } | undefined;
  readonly openTerm?: (ref: string) => void;
  /** A passage of the Bibliotheca: where it is from, and its words where the slide writes none. */
  readonly quote?: (ref: string, place: string) => { readonly origin: string; readonly text?: string } | undefined;
  /** Where the quoted words are from, with the way to them. Without it the line under a quotation is only read. */
  readonly openQuote?: (ref: string, place: string) => void;
}

export interface SlideFaceProps {
  readonly slide: Slide;
  readonly language: string;
  /** The world's language. */
  readonly fallback: string;
  /** Unique among the slides on screen (a drawing keeps its values under it). */
  readonly identity: string;
  readonly pictureUrl?: (file: string, mime: string) => Promise<string>;
  readonly lookup?: SlideLookup;
}

type Part =
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'quote'; readonly words: string; readonly ref: string; readonly place: string };

const QUOTE = /^!\[(?:([^|\]]*)\|)?@?([a-z][\w-]*:[\w.:-]*)(?:\s*,\s*([^\]]*))?\]$/;
/* `[[word|lex:term]]` → the app's `[[word|@lex:term]]`; `map:` is a place and stays. */
const TERM = /\[\[([^\]|]+)\|(?!map:)([a-z][\w-]*:[\w.:-]+)\]\]/g;

/** The text of a slide: runs of markup and the quotations between them. */
export function slideParts(source: string): Part[] {
  const out: Part[] = [];
  let lines: string[] = [];
  let fenced = false;
  const flush = () => {
    const text = lines.join('\n').trim();
    if (text !== '') out.push({ kind: 'text', text });
    lines = [];
  };
  for (const line of source.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const quote = fenced ? null : QUOTE.exec(line.trim());
    if (quote === null) { lines.push(fenced ? line : line.replace(TERM, '[[$1|@$2]]')); continue; }
    flush();
    out.push({ kind: 'quote', words: (quote[1] ?? '').trim(), ref: quote[2]!, place: (quote[3] ?? '').trim() });
  }
  flush();
  return out;
}

function Picture({ image, alt, pictureUrl }: { image: NonNullable<Slide['image']>; alt: string; pictureUrl?: SlideFaceProps['pictureUrl'] }) {
  const t = useT();
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    setUrl(undefined);
    if (pictureUrl !== undefined) pictureUrl(image.file, image.mime).then((u) => { if (live) setUrl(u); }, () => { if (live) setUrl(null); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [image.file, image.mime]);
  if (typeof url === 'string') return <img className="orbis-slide-picture" src={url} alt={alt} />;
  return (
    <div className="orbis-slide-picture is-waiting" role="img" aria-label={alt}>
      <span>{alt}</span>
      <span className="orbis-slide-status">{url === null || pictureUrl === undefined ? t('orbisQuestions.slide.pictureFailed') : t('orbisQuestions.slide.pictureOpening')}</span>
    </div>
  );
}

export function SlideFace({ slide, language, fallback, identity, pictureUrl, lookup }: SlideFaceProps) {
  const t = useT();
  const prefix = `orbis${useId().replace(/[^A-Za-z0-9]/g, '')}-`;
  const text = wordsOf(slide.text, language, fallback);
  const parts = useMemo(() => slideParts(text), [text]);
  const look: Lookup = {
    get: (id) => (lookup?.term?.(id) === undefined ? undefined : { id, kind: 'orbis-term', data: {} } satisfies LibEntry),
    byKey: () => undefined,
    title: (entry) => lookup?.term?.(entry.id)?.title ?? ''
  };
  const links: MarkupLinkTo = lookup?.openTerm === undefined ? {} : { open: (entry) => lookup.openTerm!(entry.id) };
  const blocks = parts.map((p) => parseMarkup(p.kind === 'text' ? p.text : p.words !== '' ? p.words : lookup?.quote?.(p.ref, p.place)?.text ?? ''));
  const notes = countNotes(blocks, look);
  const drawing = slide.drawing === undefined ? null : slideDrawingText(slide.drawing, null);
  return (
    <article className="orbis-slide" lang={language}>
      <WithSlideDrawing text={drawing} identity={identity} broken={t('orbisQuestions.slide.drawingBroken')}>
        <MarkupLinks.Provider value={links}>
          <div className="cg-markup">
            {parts.map((p, i) => {
              const body = <Blocks blocks={blocks[i]!} look={look} notes={notes} prefix={prefix} />;
              if (p.kind === 'text') return <div key={i}>{body}</div>;
              /* the name of a source says its place itself, where the library knows it */
              const source = lookup?.quote?.(p.ref, p.place)?.origin, origin = [source ?? t('orbisQuestions.slide.unknownSource'), source?.includes(p.place) === true ? '' : p.place].filter(Boolean).join(', ');
              return (
                <figure key={i} className="orbis-slide-quote">
                  {blocks[i]!.length > 0 && <blockquote>{body}</blockquote>}
                  <figcaption>— {source === undefined || lookup?.openQuote === undefined ? origin : <button type="button" className="wk-link-btn" onClick={() => lookup.openQuote!(p.ref, p.place)}>{origin}</button>}</figcaption>
                </figure>
              );
            })}
            <NoteList notes={notes} prefix={prefix} />
          </div>
        </MarkupLinks.Provider>
        {slide.image !== undefined && <Picture image={slide.image} alt={wordsOf(slide.image.alt, language, fallback)} pictureUrl={pictureUrl} />}
      </WithSlideDrawing>
    </article>
  );
}
