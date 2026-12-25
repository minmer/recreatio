/**
 * PLATZHALTER, SOLANGE GELADEN WIRD — statt des Wortes „Wczytywanie…".
 *
 * Drei blasse Zeilen nehmen ungefähr den Platz ein, den das Geladene braucht:
 * das Bild springt nicht, wenn es kommt. Vorgelesen wird trotzdem ein Satz.
 *
 * 2026-12-24 (MOTION-ORDER M7) — FORMEN: der Platzhalter hat die Gestalt dessen, was kommt, und dieselbe Höhe; mit `Swap` (ui/swap.tsx)
 * erscheint er erst nach 200 ms, bleibt dann mindestens 300 ms, und der Inhalt blendet sich über ihm ein.
 * <code>
 *   lines      (wie bisher) bis zu drei Zeilen
 *   question   ein Block für die Frage und `rows` Antwortzeilen (4) — die Masse einer Karte (cg-face)
 *   story      ein Bildblock (16:9) und Textzeilen — eine Seite einer Geschichte
 *   list       `rows` Zeilen (3) genau wie `.wk-line`: Zeichen, Titel, Unterzeile — gleich hoch wie die echten Zeilen
 *   card       ein Bildblock (4:3) und zwei Zeilen — eine Karte mit Bild
 *   lab        eine Bühne und eine Reihe Werkzeuge — das Labor
 * </code>
 * Die Flächen stehen still: ein Platzhalter ist keine Bewegung (keine Schleife ausser M6, MOTION-ORDER §1).
 */

import type { ReactNode } from 'react';
import { useT } from '../core/i18n';

export type LoadingShape = 'lines' | 'question' | 'story' | 'list' | 'card' | 'lab';

const bar = (cls: string, key?: number | string) => <span key={key} className={`ui-ph-text${cls}`} aria-hidden="true">{'\u00a0'}</span>;

function shapeOf(shape: LoadingShape, lines: number, rows: number | undefined, extra: ReactNode) {
  switch (shape) {
    case 'question':
      return (
        <div className="ui-ph-question" aria-hidden="true">
          <div className="ui-ph-qhead">{bar(' is-short')}</div>
          <div className="ui-ph-face">
            <div className="ui-ph-prompt">{bar(' is-long')}</div>
            <div className="ui-ph-options">
              {Array.from({ length: Math.max(1, Math.min(rows ?? 4, 8)) }, (_, i) => <span key={i} className="ui-ph-option">{bar(i % 2 === 0 ? ' is-mid' : ' is-short')}</span>)}
            </div>
            {extra}
          </div>
        </div>
      );
    case 'story':
      return (
        <div className="ui-ph-story" aria-hidden="true">
          <span className="ui-ph-block is-wide" />
          <div className="ui-ph-lines">{[' is-long', ' is-long', ' is-mid', ' is-short'].map((c, i) => bar(c, i))}</div>
        </div>
      );
    case 'list':
      /* `rows={0}`: last time the list was empty — the placeholder is its one quiet line (`.wk-box-empty`). */
      if (rows === 0) return <p className="wk-box-empty ui-ph-empty" aria-hidden="true">{bar(' is-long')}</p>;
      return (
        <div className="ui-ph-list" aria-hidden="true">
          {Array.from({ length: Math.max(1, Math.min(rows ?? 3, 12)) }, (_, i) => (
            <div key={i} className="wk-line ui-ph-line">
              <span className="wk-line-ic ui-ph-ic" />
              <span className="wk-line-text">
                <span className="wk-line-title">{bar(i % 2 === 0 ? ' is-mid' : ' is-long')}</span>
                <span className="wk-line-sub">{bar(' is-short')}</span>
              </span>
            </div>
          ))}
        </div>
      );
    case 'card':
      return (
        <div className="ui-ph-card" aria-hidden="true">
          <span className="ui-ph-block is-photo" />
          <div className="ui-ph-lines">{bar(' is-mid')}{bar(' is-short')}</div>
        </div>
      );
    case 'lab':
      return (
        <div className="ui-ph-lab" aria-hidden="true">
          <span className="ui-ph-block is-stage" />
          <div className="ui-ph-tools">{Array.from({ length: 5 }, (_, i) => <span key={i} className="ui-ph-tool" />)}</div>
        </div>
      );
    default:
      return <>{Array.from({ length: Math.max(1, Math.min(lines, 3)) }, (_, i) => <span key={i} className="ui-loading-line" />)}</>;
  }
}

export function Loading({ label, lines = 3, shape = 'lines', rows, extra, className }: {
  label?: string;
  lines?: number;
  /** 2026-12-24 (M7) — die Gestalt dessen, was kommt. */
  shape?: LoadingShape;
  /** Wie viele Antwortzeilen (question) oder Zeilen (list). */
  rows?: number;
  /** More of the shape, drawn by its owner with the real classes: a question's rows below its options (a run's skip line, its foot). */
  extra?: ReactNode;
  className?: string;
}) {
  const t = useT();
  const said = label ?? (shape === 'lines' ? t('common.loading') : t(`uiWork.shape.${shape}`));
  return (
    <div className={`ui-loading${shape === 'lines' ? '' : ` ui-ph is-${shape}`}${className === undefined ? '' : ` ${className}`}`} role="status" aria-live="polite" data-loading={shape}>
      {shapeOf(shape, lines, rows, extra)}
      <span className="ui-loading-label">{said}</span>
    </div>
  );
}

export default Loading;
