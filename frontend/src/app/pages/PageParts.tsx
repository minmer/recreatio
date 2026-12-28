/**
 * Die Bausteine einer öffentlichen Seite — gezeichnet, nicht bearbeitet.
 *
 * <b>Diese Datei kennt keine einzige Bausteinart mehr.</b> Vorher stand hier
 * eine Verzweigung über zehn Namen, und in einem ihrer Zweige noch einmal eine
 * über drei; die Feldnamen, die sie las, standen in einer anderen Datei, und
 * nichts hielt die beiden zusammen. Jetzt steht hier das Raster, die Stelle im
 * Raster und die Frage „hast du etwas zu zeigen" — und jede Art beantwortet sie
 * selbst (`part.ts`, `parts/`).
 *
 * <b>Die Bildschirmgrösse wird hier entschieden</b> und nicht per Medienabfrage:
 * die Anordnung liegt je Grösse als Rechteck vor, und ein Rechteck lässt sich
 * nicht in CSS umrechnen, ohne es noch einmal zu beschreiben.
 *
 * <b>Ein leerer Baustein verschwindet für den Besucher</b> und bleibt für den,
 * der die Seite führt: der eine soll ihn füllen, dem anderen sagt er nichts.
 */

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

import {
  byReadingOrder, COLUMNS, frameFor, langOfLayout, snapColSpan, snapRowSpan, useBreakpoint
} from './layout';
import { useT } from '../core/i18n';
import { InLang } from './pageLang';
import { pack } from '../core/masonry';
import { Fullscreen } from '../ui/Modal';
import type { DraftPart } from './page';
import { partSize, text, type PartModule, type PartSize, type RawConfig } from './part';
import { usePageLogic } from './pageLogic';
import { slideLabelOf } from './slides/PageSlides';
import { partOf } from './parts/registry';
import { anchorInAddress, anchorOf } from './slides/slides';
import { BLOCKED_KIND as BLOCKED, reportPath } from '../reports/reportPath';

/**
 * 0063 — „#zapisy" IM RASTER. Ein Knopf im Tytuł oder ein Verweis im Text, der
 * auf einen Baustein zeigt, springt zu ihm — wie im Deck zum Slajd dieses
 * Namens. Ohne das wäre „#zapisy" eine neue Adresse der Seite, und die Weiche
 * der App führte ins Leere.
 */
function jumpWithin(event: React.MouseEvent<HTMLElement>) {
  const link = (event.target as HTMLElement).closest('a');
  const href = link?.getAttribute('href') ?? '';
  if (link === null || !href.startsWith('#') || href.startsWith('#/')) return;
  event.preventDefault();
  const name = decodeURIComponent(href.slice(1)).toLowerCase();
  const target = event.currentTarget.querySelector<HTMLElement>(`[data-anchor="${CSS.escape(name)}"]`);
  target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/*
 * OHNE die Adresse der Seite. Sie stand hier, weil der Messplan sie brauchte —
 * seit 0020 nennt er stattdessen einen KALENDER, der in seiner eigenen
 * Einstellung steht. Ein Baustein ist dasselbe, gleich wo er hängt.
 */
export function PageParts({ parts, gap: gapRem = 1 }: {
  parts: readonly DraftPart[];
  /** 2026-11-06 — der Abstand der Bausteine in rem (Entwurf der Seite, `pageStyle.ts`). */
  gap?: number;
}) {
  const t = useT();
  const breakpoint = useBreakpoint();
  const columns = COLUMNS[breakpoint];

  /*
   * WAS ETWAS ZU ZEIGEN HAT — und jede Art weiss es selbst.
   *
   * Eine unbekannte Art bleibt stehen: dass dort etwas ist, das diese Fassung
   * nicht zeichnen kann, ist eine Auskunft. Sie stillschweigend wegzulassen
   * hiesse, eine Seite zu zeigen, die vollständig aussieht und keine ist.
   */
  /*
   * DIE KARTE DER SEITE (0048): was für den oben Gewählten gerade nicht gilt,
   * steht nicht da — oder an seiner Stelle der Satz, den die Karte dafür hat.
   */
  const logic = usePageLogic();

  /* Was jemand aus einem Streifen aufgeklappt hat — es bleibt offen, bis er die Seite verlässt. */
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(new Set());

  /* 0054 — welcher Baustein gerade das ganze Fenster hat. */
  const [whole, setWhole] = useState<string | null>(null);

  /*
   * NACH DEM VOLLBILD STEHT DIE KACHEL NEU DA. Im ganzen Fenster wird
   * gehandelt (ein Termin eingetragen, eine Nachricht geschrieben); die
   * Kachel darunter ist ein zweites Bild desselben Bausteins und wüsste davon
   * nichts — sie zeigte den Stand von vorher, bis jemand die Seite neu lädt.
   */
  const [rounds, setRounds] = useState<Readonly<Record<string, number>>>({});
  const closeWhole = () => {
    if (whole !== null) setRounds((was) => ({ ...was, [whole]: (was[whole] ?? 0) + 1 }));
    setWhole(null);
  };

  /*
   * 0067 — aus einem Widget gekommen (`?part=<kennung>`): zu diesem Baustein
   * springen. 0086 — auch nach einem Anker (`#zapisy`): der Baustein, dessen
   * Überschrift so heisst — etwa im Link nach dem Absenden.
   */
  useEffect(() => {
    const anchor = anchorInAddress(window.location.hash);
    const wanted = /[?&]part=([0-9a-f-]{36})/i.exec(window.location.hash)?.[1]
      ?? (anchor === '' ? undefined : parts.find((part) => part.id.toLowerCase() === anchor
        || (typeof part.config.title === 'string' && anchorOf(part.config.title) === anchor))?.id);
    if (wanted === undefined) return undefined;
    const timer = window.setTimeout(() => document.getElementById(`part-${wanted}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 400);
    return () => window.clearTimeout(timer);
  }, [parts.length]);

  const hidden = logic?.outcome.hidden ?? new Set<string>();
  const messages = logic?.outcome.messages ?? new Map<string, string>();

  /* 0099 — in der Folge der GEZEIGTEN Grösse: am Telefon die, die im Editor für das Telefon gelegt wurde. */
  const shown = byReadingOrder(parts.filter((part) => {
    if (hidden.has(part.id) && !messages.has(part.id)) return false;
    const def = partOf(part.kind);
    return def === undefined || def.hasContent(part.config);
  }), breakpoint);

  /*
   * 0101 — JEDE SPALTE FÜR SICH (`masonry.pack`). Die Bausteine werden gemessen
   * und so hoch gestellt, wie es in IHREN Spalten geht; ein hoher daneben
   * zieht niemanden mehr mit. Am Ende wandern die letzten in Spalten, die
   * früher enden. Gemessen wird vor dem Zeichnen (useLayoutEffect) und wieder,
   * sobald sich eine Kachel ändert (ein Bild lädt, ein Streifen klappt auf).
   */
  const cards = useRef(new Map<string, HTMLElement>());
  const heights = useRef(new Map<string, number>()).current;
  const [, redraw] = useState(0);
  const remPx = typeof document === 'undefined' ? 16 : parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const gap = remPx * gapRem;

  /*
   * Gemessen wird HIER, im Effekt — nicht in einer Zustandsfunktion: die
   * läuft beim Zeichnen, wenn die Kacheln noch die alte Gestalt haben, und
   * zwei Messungen derselben Kachel stritten sich dann ohne Ende (#185).
   */
  /*
   * 2026-12-28 — A PAGE AS HIGH AS THE WINDOW: with a scroll bar a card with a picture is narrower and so lower, the page fits, the bar goes, the
   * card is wider and higher, the bar is back — without end (#185). A card that goes to and fro in one breath keeps its larger height.
   */
  const swings = useRef(new Map<string, { readonly was: number; readonly times: number }>()).current;
  const held = useRef(new Map<string, { readonly low: number; readonly high: number; readonly across: number }>()).current;
  const measure = () => {
    let changed = false;
    for (const [id, el] of cards.current) {
      let h = el.offsetHeight;
      const hold = held.get(id);
      if (hold !== undefined && hold.across === window.innerWidth && h >= hold.low && h <= hold.high) h = hold.high; else held.delete(id);
      const old = heights.get(id);
      if (old === h) continue;
      const swing = swings.get(id);
      const times = swing?.was === h ? swing.times + 1 : 0;
      if (times === 0 && swings.size === 0) window.requestAnimationFrame(() => swings.clear());
      if (old !== undefined) swings.set(id, { was: old, times });
      if (times >= 4 && old !== undefined) { h = Math.max(h, old); held.set(id, { low: Math.min(el.offsetHeight, old), high: h, across: window.innerWidth }); }
      if (heights.get(id) !== h) { heights.set(id, h); changed = true; }
    }
    if (changed) redraw((n) => n + 1);
  };
  useLayoutEffect(measure);
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(() => measure());
    for (const el of cards.current.values()) watch.observe(el);
    return () => watch.disconnect();
  });

  if (shown.length === 0) return null;

  const boxes = shown.map((part) => {
    const frame = frameFor(part, breakpoint);
    return { part, frame, colSpan: snapColSpan(frame.size.colSpan, columns), rowSpan: snapRowSpan(frame.size.rowSpan) };
  });
  /* Vor dem ersten Messen: so hoch, wie der Editor sie gelegt hat. */
  const guess = (rowSpan: number) => rowSpan * 5.25 * remPx + (rowSpan - 1) * gap;
  const layout = pack(boxes.map((b) => ({
    id: b.part.id, col: b.frame.position.col, span: b.colSpan, height: heights.get(b.part.id) ?? guess(b.rowSpan)
  })), columns, gap);
  const spot = new Map(layout.placed.map((p) => [p.id, p] as const));
  const across = (n: number) => `(100% - ${columns - 1} * var(--page-gap)) / ${columns} * ${n}`;

  return (
    <div className="wk-page-grid is-packed" style={{ '--page-cols': columns, '--page-gap': `${gapRem}rem`, height: `${Math.ceil(layout.height)}px` } as CSSProperties}
      onClick={jumpWithin}>
      {shown.map((part) => {
        const frame = frameFor(part, breakpoint);
        const placed = spot.get(part.id);

        /*
         * Einmal gerechnet und weitergereicht: der Messplan entscheidet an
         * DIESEN Zahlen, was er zeigt. Sie im Stil noch einmal auszurechnen
         * hiesse, zwei Stellen zu haben, die sich einig sein müssen.
         */
        const box = {
          colSpan: snapColSpan(frame.size.colSpan, columns),
          rowSpan: snapRowSpan(frame.size.rowSpan)
        };

        const def = partOf(part.kind);

        /*
         * AUFGEKLAPPT gilt der Streifen als Block: der Baustein zeigt dann,
         * was er als Block zeigt, und die Kachel wächst mit.
         */
        const open = unfolded.has(part.id);
        const size = partSize(open ? { colSpan: box.colSpan, rowSpan: Math.max(box.rowSpan, 3) } : box);
        const folded = def !== undefined && def.strip !== null && size.height === 'strip';
        const canFull = def !== undefined && def.fullFor(part.config) && !hidden.has(part.id);

        /* 2026-11-05 — ein Baustein mit eigener Sprache (`layout.lang`) spricht sie; sonst die der Seite. */
        return (
          <InLang key={part.id} lang={langOfLayout(part.layout)}>
          <article
            id={`part-${part.id}`}
            ref={(el) => { if (el === null) cards.current.delete(part.id); else cards.current.set(part.id, el); }}
            data-anchor={anchorOf(slideLabelOf(part))}
            className={`wk-card wk-card-${part.kind}${canFull ? ' has-full' : ''}`}
            data-w={size.width}
            data-h={size.height}
            style={{
              /* Auch, wenn ein Sprachrahmen `.wk-page-grid > .wk-card` unterbricht. */
              boxSizing: 'border-box',
              position: 'absolute',
              top: `${placed?.top ?? 0}px`,
              left: `calc(${across((placed?.col ?? frame.position.col) - 1)} + ${(placed?.col ?? frame.position.col) - 1} * var(--page-gap))`,
              width: `calc(${across(box.colSpan)} + ${box.colSpan - 1} * var(--page-gap))`,
              /* 2026-10-17 — am Telefon höchstens zwei Zeilen hoch, sonst so hoch wie der Inhalt: unter kurzen Texten standen leere Flächen. */
              minHeight: breakpoint === 'mobile'
                ? `min(${box.rowSpan} * 5.25rem + ${box.rowSpan - 1} * var(--page-gap), 10.5rem + var(--page-gap))`
                : `calc(${box.rowSpan} * 5.25rem + ${box.rowSpan - 1} * var(--page-gap))`
            }}
          >
            {hidden.has(part.id) ? (
              <p className="wk-card-muted">{messages.get(part.id)}</p>
            ) : part.kind === BLOCKED ? (
              /* 0130 — nach einer Meldung gesperrt: an seiner Stelle nur dieser Satz. */
              <p className="wk-blocked">{t('reports.blockedPart')}</p>
            ) : def === undefined ? (
              <p className="wk-card-unknown">{t('pages.parts.unknownKind', { kind: part.kind })}</p>
            ) : folded ? (
              <Folded
                def={def}
                raw={part.config}
                moduleId={part.moduleId ?? part.id}
                size={size}
                onOpen={() => setUnfolded((was) => new Set([...was, part.id]))}
              />
            ) : (
              <def.View
                key={rounds[part.id] ?? 0}
                raw={part.config}
                ctx={{ moduleId: part.moduleId ?? part.id, size, openWhole: canFull ? () => setWhole(part.id) : undefined }}
              />
            )}

            {canFull && (
              <button type="button" className="wk-card-full" aria-label={t('pages.parts.fullAria')} title={t('pages.parts.full')}
                onClick={() => setWhole(part.id)}>
                <FullIcon />
              </button>
            )}
          </article>
          </InLang>
        );
      })}

      {/*
        IM GANZEN FENSTER zeigt sich ein Baustein in seiner grössten Gestalt —
        der Messplan mit Kalender daneben, die Rozmowa mit langem Verlauf —,
        gleich, wie klein er auf der Seite steht. Die Kachel bleibt, wo sie war.
      */}
      {whole !== null && (() => {
        const part = shown.find((one) => one.id === whole);
        const def = part === undefined ? undefined : partOf(part.kind);
        if (part === undefined || def === undefined) return null;
        const full = partSize({ colSpan: 6, rowSpan: 5 });

        return (
          <InLang lang={langOfLayout(part.layout)}>
          <Fullscreen title={text(part.config, 'title') || def.label} onClose={closeWhole}>
            <article className={`wk-card wk-card-${part.kind} is-whole`} data-w={full.width} data-h={full.height}>
              <def.View raw={part.config} ctx={{ moduleId: part.moduleId ?? part.id, size: full, whole: true }} />
            </article>
            {/* 0130 — im ganzen Fenster, leise: diesen Teil melden. */}
            <p className="wk-full-report"><a className="wk-link" href={reportPath('part', part.id)} data-report="part">{t('pages.parts.report')}</a></p>
          </Fullscreen>
          </InLang>
        );
      })()}
    </div>
  );
}

/** Vier Ecken nach aussen — „grösser", ohne Emoji, auf jedem Gerät gleich. */
function FullIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      <path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

/**
 * EIN BAUSTEIN IM STREIFEN, DER DORT NICHT HINEINPASST — ein Formular, eine
 * Buchung, eine Rozmowa. Seine Überschrift und ein Knopf; aufgeklappt wird er
 * an Ort und Stelle, und die Kachel wächst mit.
 *
 * Kein Abschneiden: ein halbes Formular ist schlechter als ein Knopf, der
 * sagt, dass hier eines ist.
 *
 * 2026-10-27 — auch die Vorschau für Assistenten zeichnet ihn so (`preview/ModuleMatrix.tsx`).
 */
export function Folded({ def, raw, moduleId, size, onOpen }: {
  def: PartModule;
  raw: RawConfig;
  moduleId: string;
  size: PartSize;
  onOpen: () => void;
}) {
  const t = useT();
  const title = text(raw, 'title') || def.strip?.title || def.label;
  const Peek = def.Peek ?? null;

  return (
    <>
      <h2 className="wk-card-title">{title}</h2>
      {/* 0102 — was zugeklappt dasteht, z. B. „3 nowe wiadomości" an einer Rozmowa. */}
      {Peek !== null && <Peek raw={raw} moduleId={moduleId} />}
      <button type="button" className="wk-btn wk-card-open" onClick={onOpen} title={def.shows(raw, size)}>
        {def.strip?.open ?? t('pages.parts.show')}
      </button>
    </>
  );
}

