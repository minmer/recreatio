/**
 * 2026-11-12 (Prompt 25) — WEGE ZU EINER FRAGE auf der Weltkarte (die Regeln: `wmPaths.ts`). Seit der einen Karte steht der Weg als
 * Feld der Karte selbst (`regions/RegionsView.tsx`, Titel, Schritte, Abschluss); hier bleiben seine Handlungen:
 * <code>
 *   PathActions   nur die eine Handlung — „Odkryj" (geführt wie „Prowadź mnie tutaj"; sind die Schritte gegangen, der Abschluss)
 *                 oder, erledigt, „Powtórz" (umrandet); danach „Głębiej", wenn es einen tieferen Weg gibt
 * </code>
 * 2026-11-12 (Eigentümer: „alles steht auf der Karte, es soll nicht ausgeschrieben werden").
 */

import type { T } from '../../core/i18n';
import { pathStatus, stepsDone, type PathCtx, type PathStatus, type QPath } from './wmPaths';
import './worldmap.css';

/** Das Zeichen des Standes: leer · halb · Haken. */
function StatusMark({ status, t }: { status: PathStatus; t: T }) {
  return <span className={`cg-wm-qmark is-${status}`} title={t(`cogitaWorld.paths.status.${status}`)} aria-label={t(`cogitaWorld.paths.status.${status}`)} data-world-path-status={status} />;
}

export function PathActions({ path, pctx, t, canLearn, onGo, onCheck, onRepeat, deeper, onOpen }: {
  path: QPath;
  pctx: PathCtx;
  t: T;
  canLearn: boolean;
  /** „Odkryj": geführt den Weg entlang. */
  onGo: () => void;
  /** Den Abschluss beginnen (null: kein Abschluss). */
  onCheck: (() => void) | null;
  /** Erledigt: die Karten des Weges wiederholen (null: nichts zu wiederholen). */
  onRepeat: (() => void) | null;
  /** Der tiefere Weg, wenn es ihn gibt. */
  deeper: QPath | null;
  onOpen: (id: string) => void;
}) {
  const status = pathStatus(pctx, path);
  const ready = stepsDone(pctx, path);
  return (
    <div className="cg-wm-qpanel" data-world-panel="path" data-world-path={path.id} data-world-path-state={status}>
      <p className="rg-state"><StatusMark status={status} t={t} /> {t(`cogitaWorld.paths.status.${status}`)}</p>
      {canLearn && (
        <div className="wk-actions cg-wm-qactions">
          {status !== 'done' && (ready && onCheck !== null
            ? <button type="button" className="wk-btn cg-wm-go" onClick={onCheck} data-world-path-check="">{t('cogitaWorld.paths.checkNow')}</button>
            : <button type="button" className="wk-btn cg-wm-go" onClick={onGo} data-world-path-go="">{t('cogitaWorld.paths.go')}</button>)}
          {status === 'done' && onRepeat !== null && <button type="button" className="wk-btn wk-btn-line" onClick={onRepeat} data-world-path-repeat="">{t('cogitaWorld.panel.review')}</button>}
          {status === 'done' && deeper !== null && (
            <button type="button" className="wk-btn" onClick={() => onOpen(deeper.id)} data-world-path-deeper={deeper.id}>{t('cogitaWorld.paths.deeper', { name: deeper.title })}</button>
          )}
        </div>
      )}
    </div>
  );
}
