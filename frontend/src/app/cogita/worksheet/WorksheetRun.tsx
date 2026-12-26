/**
 * 2026-12-11 — EIN ARKUSZ ZUM LÖSEN (documentation/cogita-layers/DESIGN.md §4.4, D15–D19), zuerst fürs Telefon: der Überblick (Phasen
 * in der Farbe ihres Zwecks, erledigte Aufgaben, „Dalej"), dann eine Aufgabe nach der anderen —
 * <code>
 *   Formel        aus Bausteinen gelegt (eine Frage der Art `build`, D18)
 *   Zwischenwerte je einzeln geprüft (Zahl + Einheit, Toleranz, gleichwertige Einheiten, gültige Ziffern — `check.ts`)
 *   Endwert       zuletzt; nach einem Fehler die Hilfe der Basis für genau diesen Schritt (`ContextQuestion`)
 *   Selbstkontrolle  auf Papier gelöst: nur das Ergebnis eingeben, dann mit der Musterlösung und den Zwischenwerten vergleichen (D19)
 * </code>
 * Antworten zählen für die Gruppe ihrer Frage wie jede andere (`via` = `worksheet:<id>`); erledigte Aufgaben stehen in der Stelle
 * `worksheet:<id>` des Lernenden (wachsen nur, gehen mit auf andere Geräte). `present` (Zajęcia): gezeigt, nichts gemerkt.
 *
 * 2026-12-13 — DER ARBEITSRAUM (documentation/cogita-workspaces/DESIGN.md §8 P1): derselbe Eingang (Export, Props, `FullFrame`) für
 * jeden Gastgeber (Arkusze, Zajęcia, Wybór nauki); darin `run/WorkspaceShell.tsx` mit Auftrag, Aufgaben (Graph, zu Aufgaben mit
 * Gründen), Material, Methoden, Heft und Ergebnis. Ein alter Arkusz sieht und läuft wie bisher; jede Antwort steht jetzt sofort in
 * der Stelle (wer mitten in einer Aufgabe geht, verliert nichts). `WorkspaceRun` = derselbe Lauf mit Reiter und Aufgabe im Weg.
 */

import { FullFrame } from '../../ui/FullFrame';
import type { Learner } from '../learn';
import type { Worksheet } from '../layers/layers';
import type { OnWhere } from '../follow/pupilWhere';
import type { RunAt } from './run/taskRunModel';
import { WorkspaceShell } from './run/WorkspaceShell';
import './worksheet.css';

export { PhaseHead, PurposeLegend, SharedData } from './run/sheetBits';

export interface WorksheetRunProps {
  readonly worksheet: Worksheet;
  /** Nur diese Phase (Zajęcia, `SessionItem` `phase`); fehlt: alle der Reihe nach. */
  readonly phase?: string;
  /** `learn`: ein Lernender löst (Antworten werden gemerkt); `present`: auf der Leinwand der Zajęcia gezeigt, nichts gemerkt. */
  readonly mode: 'learn' | 'present';
  readonly learner?: Learner | null;
  readonly onClose?: () => void;
  readonly backLabel?: string;
  /**
   * 2026-12-24 (MAP-USE-ORDER §8.2) — A FREE WORKSHOP (a finished laboratory, `isWorkshop(stage)` in `worldmap/model/labStage.ts`): the
   * same workbench with its objects and tools, without tasks and without recording evidence — no answer, no position of the worksheet,
   * no stage; the solved tasks can be looked at. What is built there is kept apart from the worksheet's own bench. Only with `learn`.
   */
  readonly workshop?: boolean;
  /** 2026-12-26 (COGITA-ORDER F5) — where the learner is: the task to do next, how many are done; never an answer. */
  readonly onWhere?: OnWhere;
}

/** 2026-12-13 (Wybór nauki) — ein Arkusz ist überall im ganzen Fenster zu haben (`FullFrame`); der Stand bleibt beim Wechsel. */
export function WorksheetRun(props: WorksheetRunProps) {
  return (
    <FullFrame title={props.worksheet.name} button what="worksheet">
      <WorkspaceShell {...props} />
    </FullFrame>
  );
}

/** Derselbe Lauf, Reiter und Aufgabe im Weg (`arkusze/<id>/<reiter>/<aufgabe>` — zurück und neu laden führen an dieselbe Stelle). */
export function WorkspaceRun(props: WorksheetRunProps & { readonly at: RunAt; readonly onAt: (at: RunAt) => void }) {
  return (
    <FullFrame title={props.worksheet.name} button what="worksheet">
      <WorkspaceShell {...props} />
    </FullFrame>
  );
}
