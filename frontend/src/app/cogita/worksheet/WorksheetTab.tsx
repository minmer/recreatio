/**
 * 2026-12-11 — DER REITER „Arkusze" der Nauka (`…/learn/<baza>/arkusze[/<arkusz>[/druk[/klucz]|/edytuj]]`, documentation/cogita-layers
 * DESIGN.md §4.4): die Liste der Arkusze (mit dem eigenen Stand), der Lauf (`WorksheetRun`), der Druck und der Antwortschlüssel
 * (`WorksheetPrint`), für Schreibende der Editor (`WorksheetEditor`, `nowy` = ein neuer).
 * 2026-12-13 — im Lauf eines Arbeitsraums: `arkusze/<id>/<reiter>[/<aufgabe>]` (`run/taskRunModel.ts` `readRunAt`); `druk`, `edytuj`,
 * `nowy` bleiben für Druck und Editor.
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import type { Learner } from '../learn';
import { stepInside } from '../leaveTo';
import type { Worksheet } from '../layers/layers';
import { readWorkspace } from '../workspace/workspace';
import { useCtx } from '../ui';
import { WorksheetEditor } from './WorksheetEditor';
import { WorksheetPrint } from './WorksheetPrint';
import { WorkspaceRun } from './WorksheetRun';
import { readRunAt, runAtTail } from './run/taskRunModel';
import { WORKSHEET_POSITION } from './worksheetModel';
import './worksheet.css';

export interface WorksheetTabProps {
  /** Der Weg nach `arkusze`: `[]` die Liste, `[<arkusz>]` der Lauf, `[<arkusz>, 'druk']` der Druck, `[<arkusz>, 'druk', 'klucz']` der Antwortschlüssel. */
  readonly trail: readonly string[];
  readonly learner: Learner | null;
  readonly go: (...tail: string[]) => void;
}

/** Ein neuer Arkusz (`arkusze/nowy`) und das Ändern eines Arkusz (`arkusze/<id>/edytuj`). */
const NEW = 'nowy';
const EDIT = 'edytuj';

export function WorksheetTab({ trail, learner, go }: WorksheetTabProps) {
  const t = useT();
  const { lib, writes, href } = useCtx();
  /* 2026-12-13 (P7-3) — als Arbeitsräume gelesen: Lauf, Druck und Editor bekommen die neuen Schlüssel gleich mit (ein alter Arkusz liest sich gleich). */
  const sheets = useMemo(() => lib.docs('worksheet').map((e) => readWorkspace(e.id, e.data)), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const [, setTick] = useState(0);
  useEffect(() => (learner === null ? undefined : learner.subscribe(() => setTick((n) => n + 1))), [learner]);
  /* Ein Arkusz auch unter seinem bleibenden Namen (`arkusze/@ws-iss`). */
  const chosen = trail[0] === undefined ? undefined : sheets.find((w) => w.id === trail[0] || (w.ref !== undefined && `@${w.ref}`.toLowerCase() === trail[0]!.toLowerCase()));

  if (writes && trail[0] === NEW) return <WorksheetEditor worksheet={null} onSaved={(id) => go(id, EDIT)} onClose={() => go()} />;
  if (chosen !== undefined) {
    if (trail[1] === 'druk') return <WorksheetPrint worksheet={chosen} answers={trail[2] === 'klucz'} onBack={() => go(chosen.id)} />;
    if (trail[1] === EDIT && writes) return <WorksheetEditor key={chosen.id} worksheet={chosen} onSaved={(id) => go(id)} onClose={() => go()} />;
    /* 2026-12-13 — der Arbeitsraum: Reiter und Aufgabe im Weg (`arkusze/<id>/<reiter>/<aufgabe>`). */
    return <WorkspaceRun worksheet={chosen} mode="learn" learner={learner} onClose={() => go()} backLabel={t('cogitaLayers.worksheet.title')}
      at={readRunAt(trail.slice(1))} onAt={(at) => stepInside(href('arkusze', chosen.id, ...runAtTail(at)))} />;
  }
  return (
    <div className="cg ws-list" data-layer-tab="worksheets" data-worksheets={sheets.length}>
      <div className="cg-row-between">
        <h2 className="ws-title">{t('cogitaLayers.worksheet.title')}</h2>
        {writes && <button type="button" className="wk-btn" onClick={() => go(NEW)} data-worksheet-new=""><Icon name="plus" />{t('cogitaWorksheet.list.add')}</button>}
      </div>
      {sheets.length === 0 ? <p className="wk-empty">{t('cogitaLayers.worksheet.empty')}</p> : (
        <WorksheetList sheets={sheets} learner={learner} onOpen={(id) => go(id)} acts={(w) => (
          <>
            <button type="button" className="wk-link-btn" onClick={() => go(w.id, 'druk')}>{t('cogitaWorksheet.print.open')}</button>
            <button type="button" className="wk-link-btn" onClick={() => go(w.id, 'druk', 'klucz')}>{t('cogitaWorksheet.print.openKey')}</button>
            {writes && <button type="button" className="wk-link-btn" onClick={() => go(w.id, EDIT)} data-worksheet-edit={w.id}>{t('common.edit')}</button>}
          </>
        )} />
      )}
    </div>
  );
}

/**
 * 2026-12-13 — DIE ARKUSZE ALS KARTEN, im Reiter „Arkusze" und im Seitenbaustein „Wybór nauki": Name, Fach, Phasen in der Farbe
 * ihres Zwecks, der eigene Stand; `acts` darunter (Druck, Ändern — nur im Reiter).
 */
export function WorksheetList({ sheets, learner, onOpen, acts }: {
  sheets: readonly Worksheet[]; learner: Learner | null; onOpen: (id: string) => void; acts?: (w: Worksheet) => ReactNode;
}) {
  const t = useT();
  const [, setTick] = useState(0);
  useEffect(() => (learner === null ? undefined : learner.subscribe(() => setTick((n) => n + 1))), [learner]);
  return (
    <ul className="ws-cards">
      {sheets.map((w) => {
        const tasks = w.phases.reduce((n, p) => n + p.tasks.length, 0);
        const done = learner?.progress.positions.get(WORKSHEET_POSITION(w.id));
        return (
          <li key={w.id} className="cg-card ws-card" data-worksheet={w.id} data-done={done?.done === true || undefined}>
            <button type="button" className="ws-card-open" onClick={() => onOpen(w.id)} data-worksheet-open={w.id}>
              <strong>{w.name}</strong>
              {w.subject !== undefined && <span className="cg-muted">{w.subject}</span>}
              <span className="ws-card-meta">{t('cogitaWorksheet.list.meta', { phases: w.phases.length, count: tasks })}</span>
              {done !== undefined && <span className="ws-card-meta">{done.done === true ? `✓ ${t('cogitaWorksheet.run.finished')}` : t('cogitaWorksheet.list.progress', { done: done.visited.filter((v) => !v.startsWith('~')).length, count: tasks })}</span>}
              <span className="ws-purpose-bar" aria-hidden="true">{w.phases.map((p) => <span key={p.id} className={`ws-purpose-${p.purpose}`} />)}</span>
            </button>
            {acts !== undefined && <div className="ws-card-acts">{acts(w)}</div>}
          </li>
        );
      })}
    </ul>
  );
}
