/**
 * 2026-11-22 (Eigentümer, „Gute Welten", I6) — UWAGI ERLEDIGEN MIT DEM IMPORT: wer eine Welt nach den Rückmeldungen verbessert
 * (MCP `get_feedback`), schreibt in dieselbe Datei, welche er erledigt hat:
 * <code>
 *   "feedback": [{ "id": "<Kennung der Uwaga>", "state": "done", "note": "was geändert wurde" }]
 * </code>
 * Die Vorschau nennt jede (vorgeschlagen angenommen, abwählbar — `importReview.ts` `resolves`); gespeichert wird sie mit dem
 * Import in DEMSELBEN Zapis (alle oder keiner): Zustand, Notiz, Zeitpunkt. Eine unbekannte Kennung ist eine Warnung, kein
 * Fehler. MCP bleibt nur lesend — erledigt wird erst, wenn der Eigentümer den Import bestätigt. `"state": "open"` öffnet eine
 * erledigte wieder (selten). Nur in einem Kurs (`recreatio.cogita.course`).
 *
 * 2026-12-10 (Eigentümer: „was die KI erledigt hat, wird markiert oder gelöscht — beides möglich") — `"state": "remove"` LÖSCHT
 * die Uwaga im selben Zapis (eine Löschung der Vorschau, abwählbar wie jede). Und: eine offene Uwaga an einem Element, das die
 * Datei ändert oder löscht, ohne dass die Datei sie nennt, ist eine Warnung (`feedbackLeftOpen`) — die KI soll jede Uwaga, die sie
 * bearbeitet hat, markieren oder löschen.
 */

import { t } from '../core/i18n';
import { FEEDBACK_LABEL, FEEDBACK_TEXT_MAX, readFeedback } from './feedback';
import type { ImportPlan, ImportRemoval } from './json';
import type { CogitaLibrary } from './store';
import { isObject, trimmed as str } from '../core/jsonKit';

interface FeedbackPlan {
  readonly docs: ImportPlan['docs'];
  /** 2026-12-10 — Uwagi, die die Datei löscht (`"state": "remove"`). */
  readonly removals: readonly ImportRemoval[];
  readonly warnings: readonly string[];
  /** Eine Zeile der Vorschau (leer: nichts zu erledigen). */
  readonly line: string;
  /** 2026-12-10 — die Kennungen, die die Datei nennt (gleich welcher Zustand). */
  readonly named: ReadonlySet<string>;
}

const EMPTY_FEEDBACK_PLAN: FeedbackPlan = { docs: [], removals: [], warnings: [], line: '', named: new Set() };

/** Was ein Dokument an Uwagi erledigt — als geänderte Dokumente `feedback` des Plans. `now`: der Zeitpunkt (ISO). */
export function feedbackResolutions(lib: CogitaLibrary, doc: Readonly<Record<string, unknown>>, course: boolean, now: string = new Date().toISOString()): FeedbackPlan {
  const raw = doc.feedback;
  if (raw === undefined) return EMPTY_FEEDBACK_PLAN;
  if (!course) return { ...EMPTY_FEEDBACK_PLAN, warnings: [t('cogitaData.feedbackImport.onlyCourse')] };
  if (!Array.isArray(raw)) return { ...EMPTY_FEEDBACK_PLAN, warnings: [t('cogitaData.feedbackImport.notList')] };
  const docs: ImportPlan['docs'][number][] = [];
  const removals: ImportRemoval[] = [];
  const warnings: string[] = [];
  const seen = new Set<string>();
  const named = new Set<string>();
  let reopened = 0;
  for (const one of raw) {
    const id = isObject(one) ? str(one.id).replace(/^@/, '') : '';
    if (id === '') { warnings.push(t('cogitaData.feedbackImport.noId')); continue; }
    if (seen.has(id.toLowerCase())) continue;
    seen.add(id.toLowerCase());
    const before = lib.docs('feedback').find((d) => d.id.toLowerCase() === id.toLowerCase());
    const read = before === undefined ? null : readFeedback(before.id, before.data);
    if (before === undefined || read === null) { warnings.push(t('cogitaData.feedbackImport.unknown', { id })); continue; }
    named.add(before.id);
    const asked = str((one as Record<string, unknown>).state);
    if (asked === 'remove') { removals.push({ id: before.id, target: 'doc', kind: 'feedback', title: feedbackTitle(before.data) }); continue; }
    const state = asked === 'open' ? 'open' : 'done';
    const note = str((one as Record<string, unknown>).note).slice(0, FEEDBACK_TEXT_MAX);
    if (read.state === state && (note === '' || note === (read.note ?? ''))) continue;
    if (state === 'open') reopened += 1;
    const data: Record<string, unknown> = { ...before.data, state };
    if (note !== '') data.note = note;
    if (state === 'done') data.doneAt = now; else delete data.doneAt;
    docs.push({ id: before.id, kind: 'feedback', data, isNew: false });
  }
  const done = docs.length - reopened;
  const parts = [docs.length === 0 ? '' : t('cogitaData.feedbackImport.line', { count: done, reopened }), removals.length === 0 ? '' : t('cogitaData.feedbackImport.removed', { count: removals.length })].filter(Boolean);
  return { docs, removals, warnings, line: parts.join(' · '), named };
}

/**
 * 2026-12-10 — OFFENE UWAGI, DIE DIE DATEI ÜBERGEHT: an einem Element, das sie ändert oder löscht (`touched`), ohne dass sie die
 * Uwaga nennt. Eine Warnung mit den Kennungen — die KI markiert sie ("done") oder löscht sie ("remove").
 */
export function feedbackLeftOpen(lib: CogitaLibrary, touched: ReadonlySet<string>, named: ReadonlySet<string>): string[] {
  const open: string[] = [];
  for (const d of lib.docs('feedback')) {
    if (named.has(d.id)) continue;
    const read = readFeedback(d.id, d.data);
    if (read === null || read.state !== 'open') continue;
    const on = read.target.entity;
    if (on !== undefined && touched.has(on)) open.push(d.id);
  }
  if (open.length === 0) return [];
  return [t('cogitaData.feedbackImport.leftOpen', { count: open.length, list: open.slice(0, 12).join(', ') + (open.length > 12 ? ', …' : '') })];
}

/** Wie eine Uwaga in der Durchsicht heisst: ihre Art und worauf sie zeigt. */
export function feedbackTitle(data: Readonly<Record<string, unknown>>): string {
  const read = readFeedback('', data);
  if (read === null) return t('cogitaData.feedbackImport.titlePlain');
  return t('cogitaData.feedbackImport.title', { category: FEEDBACK_LABEL[read.category], label: read.target.label || '—' });
}
