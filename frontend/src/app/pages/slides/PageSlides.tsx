/**
 * DIE BAUSTEINE EINER SEITE ALS SLAJDY (0062) — was `PageParts` im Raster ist,
 * hier als Folge.
 *
 * <b>Jeder Baustein ein Bildschirm</b>, in seiner grössten Gestalt (6 × 5):
 * auf einem Slajd ist Platz für alles, was er zeigen kann. Was er im Vollbild
 * zusätzlich anbietet (der Kalender das Eintragen), bleibt hinter seinem Knopf.
 *
 * <b>Dieselben Regeln wie im Raster:</b> ein leerer Baustein verschwindet, die
 * Karte der Seite (0048) blendet aus oder setzt ihren Satz an die Stelle.
 *
 * <b>Vorne der Titelslajd</b> — Titel und Vorspann der Seite, darunter, für wen
 * gehandelt wird (`PersonPicker`) und die Leiste der Links (`SeatBar`). Ohne
 * Titel und Vorspann stehen die beiden auf dem ersten Slajd — 0107 auch, wenn
 * die Folge keinen Titelslajd will (`DeckLook.titleSlide`).
 *
 * <b>0107 — wer neben wem.</b> Ein Baustein mit `slide.with` hat keinen eigenen
 * Slajd: er steht neben dem genannten auf dessen Slajd (das Bild neben dem
 * Text); einer auf der Bühne (0084) steht über allen. Bewegungen
 * (`slide.motion`) legen sich um seine Tafel (`MotionBox`).
 */

import { useContext, useState, type CSSProperties, type ReactNode } from 'react';

import { Fullscreen } from '../../ui/Modal';
import { MotionBox } from '../motion/MotionBox';
import type { DraftPart } from '../page';
import { partSize, text } from '../part';
import { usePageLogic } from '../pageLogic';
import { PreviewControlContext } from '../previewControl';
import { partLabel, partOf } from '../parts/registry';
import { SlideDeck, type DeckActor, type DeckSlide } from './SlideDeck';
import { COVER_KEY, readSlide, type SlideCompanion, type StageFrame } from './slides';
import { deckOf, type Look } from './slideLook';
import { BLOCKED_KIND } from '../../reports/reportPath';
import { useT } from '../../core/i18n';
import { InLang } from '../pageLang';
import { langOfLayout } from '../layout';

/** Diese Arten brauchen Breite — ein Kalender in 52 rem ist ein gequetschter Kalender. */
const WIDE = new Set(['calendar', 'masses', 'slots', 'chat', 'form', 'hero', 'shortinfos', 'plan', 'map', 'costs', 'people', 'gallery', 'writing', 'writings', 'sermons', 'sermon-showcase', 'quotes']);

/** Wie ein Slajd im Menü heisst: sein eigener Name, sonst der Titel des Bausteins, sonst seine Art. */
export const slideLabelOf = (part: DraftPart): string =>
  readSlide(part.layout).label || text(part.config, 'title') || partLabel(part.kind);

/**
 * 0107 — WIE DIE BAUSTEINE AUF DIE SLAJDY FALLEN: eigene Slajdy, Begleiter
 * (neben einem anderen) und die auf der Bühne. Ein Begleiter, dessen Slajd es
 * nicht (mehr) gibt, bekommt einen eigenen — er verschwindet nicht still.
 */
export function deckParts(parts: readonly DraftPart[]): {
  own: DraftPart[];
  stage: DraftPart[];
  beside: Map<string, { part: DraftPart; companion: SlideCompanion }[]>;
} {
  const stage = parts.filter((part) => readSlide(part.layout).stage !== null);
  const rest = parts.filter((part) => readSlide(part.layout).stage === null);
  const mains = new Set(rest.filter((part) => readSlide(part.layout).with === null).map((part) => part.id));
  const beside = new Map<string, { part: DraftPart; companion: SlideCompanion }[]>();
  const own: DraftPart[] = [];
  for (const part of rest) {
    const companion = readSlide(part.layout).with;
    if (companion !== null && mains.has(companion.slide) && companion.slide !== part.id) {
      beside.set(companion.slide, [...(beside.get(companion.slide) ?? []), { part, companion }]);
    } else own.push(part);
  }
  return { own, stage, beside };
}

export function PageSlides({ parts, look, title, lead, extra, after, embedded = false, control }: {
  parts: readonly DraftPart[];
  look: Look;
  title: string | null;
  lead: string | null;
  /** Für wen, und die Links — auf dem Titelslajd oder dem ersten. */
  extra?: ReactNode;
  /** Die eingebauten Abschnitte, wenn es keine persönlichen Bausteine gibt — als letzter Slajd. */
  after?: ReactNode;
  embedded?: boolean;
  control?: Parameters<typeof SlideDeck>[0]['control'];
}) {
  const t = useT();
  const logic = usePageLogic();
  /* 2026-10-27 — in der Vorschau für Assistenten hält sie die Bahn (`previewControl.ts`); sonst null. */
  const preview = useContext(PreviewControlContext);
  const [whole, setWhole] = useState<string | null>(null);
  const deck = deckOf(look);

  const hidden = logic?.outcome.hidden ?? new Set<string>();
  const messages = logic?.outcome.messages ?? new Map<string, string>();

  const shown = parts.filter((part) => {
    if (hidden.has(part.id) && !messages.has(part.id)) return false;
    const def = partOf(part.kind);
    return def === undefined || def.hasContent(part.config) || embedded;
  });

  const full = partSize({ colSpan: 6, rowSpan: 5 });
  const hasCover = deck.titleSlide && ((title ?? '').trim() !== '' || (lead ?? '').trim() !== '');
  const slides: DeckSlide[] = [];

  /* 0084 — wer auf der Bühne steht, bekommt keinen eigenen Slajd; 0107 — wer neben einem anderen steht, auch nicht. */
  const { own: ownSlides, stage: onStage, beside } = deckParts(shown);

  if (hasCover) {
    slides.push({
      key: COVER_KEY,
      label: (title ?? '').trim() || t('pagesSlides.deck.start'),
      layers: look.cover,
      content: (
        <div className="wk-deck-cover">
          {(title ?? '').trim() !== '' && <h1>{title}</h1>}
          {(lead ?? '').trim() !== '' && <p>{lead}</p>}
          {extra !== undefined && <div className="wk-deck-extra">{extra}</div>}
        </div>
      )
    });
  }

  /** Die Tafel eines Bausteins auf dem Slajd — mit seinen Bewegungen darum. */
  const card = (part: DraftPart, size = full): ReactNode => {
    const def = partOf(part.kind);
    const slide = readSlide(part.layout);
    const canFull = def !== undefined && def.fullFor(part.config) && !hidden.has(part.id);
    return (
      /* 2026-11-05 — ein Baustein mit eigener Sprache (`layout.lang`) spricht sie. */
      <InLang lang={langOfLayout(part.layout)}>
      <MotionBox motions={slide.motion} bare className="wk-deck-move">
        <article className={`wk-card wk-card-${part.kind} wk-deck-card${canFull ? ' has-full' : ''}`} data-w={size.width} data-h={size.height} data-part={part.id}>
          {hidden.has(part.id) ? (
            <p className="wk-card-muted">{messages.get(part.id)}</p>
          ) : part.kind === BLOCKED_KIND ? (
            /* 0130 — nach einer Meldung gesperrt. */
            <p className="wk-blocked">{t('reports.blockedPart')}</p>
          ) : def === undefined ? (
            <p className="wk-card-unknown">{t('pages.parts.unknownKind', { kind: part.kind })}</p>
          ) : (
            <def.View raw={part.config} ctx={{ moduleId: part.moduleId ?? part.id, size }} />
          )}
          {canFull && (
            <button type="button" className="wk-card-full" aria-label={t('pages.parts.fullAria')} title={t('pages.parts.full')}
              onClick={() => setWhole(part.id)}>
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
                <path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            </button>
          )}
        </article>
      </MotionBox>
      </InLang>
    );
  };

  ownSlides.forEach((part, index) => {
    const slide = readSlide(part.layout);
    const besides = beside.get(part.id) ?? [];
    const main = card(part);

    slides.push({
      key: part.id,
      label: slideLabelOf(part),
      layers: slide.layers,
      wide: WIDE.has(part.kind) || besides.length > 0,
      transition: slide.transition,
      enter: slide.enter,
      colors: slide.colors,
      layout: slide.layout,
      content: (
        <>
          {!hasCover && index === 0 && extra !== undefined && <div className="wk-deck-extra">{extra}</div>}
          {besides.length === 0 ? main : (
            /* 0107 — der Baustein und seine Begleiter in einer Reihe; auf einem hohen Schirm übereinander. */
            <div className="wk-deck-row">
              <div className="wk-deck-row-main">{main}</div>
              {besides.map(({ part: other, companion }) => (
                <div key={other.id} className={`wk-deck-row-side is-side-${companion.side} is-tall-${companion.tallSide}`}
                  style={{ '--share': `${companion.share}%` } as CSSProperties}>
                  {card(other, partSize({ colSpan: companion.share >= 50 ? 4 : 3, rowSpan: 5 }))}
                </div>
              ))}
            </div>
          )}
        </>
      )
    });
  });

  if (after !== undefined && after !== null) {
    slides.push({ key: 'personal', label: t('pagesSlides.deck.personal'), layers: [], content: <div className="wk-deck-card">{after}</div> });
  }

  if (!hasCover && ownSlides.length === 0 && extra !== undefined) {
    slides.push({ key: 'extra', label: t('pagesSlides.deck.start'), layers: look.cover, content: <div className="wk-deck-extra">{extra}</div> });
  }

  /*
   * 0084 — DIE BÜHNE. Jeder wandernde Baustein mit seinen Plätzen, nach der
   * Stelle des Slajds in der Folge. Ein Platz auf einem Slajd, den es nicht
   * (mehr) gibt, fällt still weg.
   */
  const indexOf = new Map(slides.map((slide, index) => [slide.key, index]));
  const actors: DeckActor[] = onStage.flatMap((part): DeckActor[] => {
    const def = partOf(part.kind);
    const look = readSlide(part.layout);
    const stage = look.stage!;
    const frames = new Map<number, StageFrame>();
    for (const [key, frame] of Object.entries(stage.frames)) {
      const at = indexOf.get(key);
      if (at !== undefined) frames.set(at, frame);
    }
    if (frames.size === 0 || def === undefined) return [];
    const width = Math.max(...[...frames.values()].map((f) => f.w));
    const size = partSize({ colSpan: width >= 60 ? 6 : width >= 45 ? 4 : width >= 30 ? 3 : 2, rowSpan: 3 });
    const view = <def.View raw={part.config} ctx={{ moduleId: part.moduleId ?? part.id, size }} />;
    return [{
      key: part.id,
      frames,
      bare: stage.bare,
      content: (
        <InLang lang={langOfLayout(part.layout)}>
        <MotionBox motions={look.motion} bare className="wk-deck-move">
          {stage.bare
            ? <div className={`wk-deck-actor-bare wk-card-${part.kind}`}>{view}</div>
            : <article className={`wk-card wk-card-${part.kind} wk-deck-card`} data-w={size.width} data-h={size.height}>{view}</article>}
        </MotionBox>
        </InLang>
      )
    }];
  });

  const opened = whole === null ? undefined : shown.find((one) => one.id === whole);
  const openedDef = opened === undefined ? undefined : partOf(opened.kind);

  /* 2026-11-05 — die Sprache der Seite (`look.lang`) — auch in der Vorschau des Editors. */
  return (
    <InLang lang={look.lang}>
      <SlideDeck slides={slides} actors={actors} theme={look.theme} deck={deck} title={title} embedded={embedded} control={control ?? preview?.deck} />

      {opened !== undefined && openedDef !== undefined && (
        <InLang lang={langOfLayout(opened.layout)}>
        <Fullscreen title={text(opened.config, 'title') || openedDef.label} onClose={() => setWhole(null)}>
          <article className={`wk-card wk-card-${opened.kind} is-whole`} data-w={full.width} data-h={full.height}>
            <openedDef.View raw={opened.config} ctx={{ moduleId: opened.moduleId ?? opened.id, size: full, whole: true }} />
          </article>
        </Fullscreen>
        </InLang>
      )}
    </InLang>
  );
}

export default PageSlides;
