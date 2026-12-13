/**
 * 2026-11-20 (Eigentümer: „an Folien, Fragen und Karten Kommentare hinterlassen — mit Arten (gut, verbessern, Sprache …) und einem
 * längeren Text —, die der MCP-Server liest, damit die KI, die die Welt baut, sie beim nächsten Update nutzt") — RÜCKMELDUNGEN.
 *
 * <b>Ein Dokument je Rückmeldung</b> (`feedback` in der Baza): worauf sie zeigt (eine Karte, eine Frage, eine Folie, ein Eintrag),
 * welche Art, der Text, wann, offen oder erledigt. Schreiben darf, wer in der Baza schreibt (wer sie baut und prüft). Kein Name,
 * keine Kennung eines Kontos: nur, was über den Inhalt gesagt ist.
 *
 * <b>Für die KI</b> steht jede offene Rückmeldung in der Abschrift des Dostęp dla AI (`aiSnapshot.ts` → `setup.feedback`) mit den
 * bleibenden Namen (`@…`) — dieselben, die ein Import benutzt; MCP: `get_feedback`. Nie im JSON des Kurses (Export/Import).
 */

import { texts } from '../core/i18n';
import type { Card } from './cardBasics';
import type { CogitaLibrary } from './store';
import { str } from '../core/jsonKit';

export const FEEDBACK_KINDS = ['good', 'wrong', 'answer', 'language', 'unclear', 'hard', 'easy', 'display', 'other'] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export const FEEDBACK_LABEL: Readonly<Record<FeedbackKind, string>> = texts({
  good: 'cogitaFeedback.kind.good', wrong: 'cogitaFeedback.kind.wrong', answer: 'cogitaFeedback.kind.answer', language: 'cogitaFeedback.kind.language',
  unclear: 'cogitaFeedback.kind.unclear', hard: 'cogitaFeedback.kind.hard', easy: 'cogitaFeedback.kind.easy', display: 'cogitaFeedback.kind.display', other: 'cogitaFeedback.kind.other'
});
/** Was die Art für die KI heisst (englisch, fest — nicht übersetzt: ein Schlüssel, den eine KI liest). */
const FEEDBACK_MEANS: Readonly<Record<FeedbackKind, string>> = {
  good: 'works well — keep it as it is',
  wrong: 'content is wrong (fact, answer key or explanation)',
  answer: 'the answer check is unfair (a right answer counted wrong, or a wrong one right)',
  language: 'language problem (grammar, spelling, wording, wrong language)',
  unclear: 'unclear — the question or slide is hard to understand',
  hard: 'too hard for this place in the course',
  easy: 'too easy or trivial',
  display: 'display problem (layout, formula, picture, graphic)',
  other: 'other'
};
const isFeedbackKind = (v: unknown): v is FeedbackKind => typeof v === 'string' && (FEEDBACK_KINDS as readonly string[]).includes(v);

/** 2026-12-13 — `step`: ein Schritt eines Ablaufs ohne eigenen Eintrag (eine Wahl, Kapitel, ein Schritt nur mit Bild/Ton/Film …). */
type FeedbackTargetKind = 'card' | 'question' | 'slide' | 'entry' | 'step';
const TARGET_KINDS: readonly FeedbackTargetKind[] = ['card', 'question', 'slide', 'entry', 'step'];

/** Worauf eine Rückmeldung zeigt: die Kennungen, die die Baza kennt, und wie es hiess (zum Lesen, falls es sich ändert). */
export interface FeedbackTarget {
  readonly kind: FeedbackTargetKind;
  /** Der Eintrag (eine Frage, eine Folie, ein Eintrag, aus dem eine Vorlage die Karte macht). */
  readonly entity?: string;
  /** Die Vorlage einer Karte (fehlt: eine Frage, die selbst ihre Karte ist). */
  readonly template?: string;
  /** Der Schlüssel der Karte (eine Fassung einer Frage, ein Paar einer Liste …). */
  readonly card?: string;
  /**
   * 2026-12-13 (Eigentümer: „auf jeder Folie kommentieren, ob sie gut gebaut ist") — WO im Ablauf: die Kennung des Ablaufs und des
   * Schrittes (Schritt-Kennungen bleiben bei einem neuen Import desselben JSON). Fehlt bei Rückmeldungen ausserhalb eines Ablaufs.
   */
  readonly flow?: string;
  readonly step?: string;
  /** Wie es dastand. */
  readonly label: string;
}

export interface Feedback {
  readonly id: string;
  readonly target: FeedbackTarget;
  readonly category: FeedbackKind;
  readonly text: string;
  readonly at: string;
  readonly state: 'open' | 'done';
  /** 2026-11-22 (I6) — was dafür geändert wurde (ein Import, der sie erledigt: `"feedback": [{"id", "state": "done", "note"}]`). */
  readonly note?: string;
  /** Wann sie erledigt wurde (ISO). */
  readonly doneAt?: string;
}

export const FEEDBACK_TEXT_MAX = 4000;

export function readFeedback(id: string, data: Readonly<Record<string, unknown>>): Feedback | null {
  const tg = typeof data.target === 'object' && data.target !== null ? data.target as Record<string, unknown> : null;
  if (tg === null || !isFeedbackKind(data.category)) return null;
  const kind = TARGET_KINDS.find((k) => k === tg.kind) ?? 'entry';
  const target: FeedbackTarget = {
    kind,
    ...(str(tg.entity) === '' ? {} : { entity: str(tg.entity) }),
    ...(str(tg.template) === '' ? {} : { template: str(tg.template) }),
    ...(str(tg.card) === '' ? {} : { card: str(tg.card) }),
    ...(str(tg.flow) === '' ? {} : { flow: str(tg.flow) }),
    ...(str(tg.step) === '' ? {} : { step: str(tg.step) }),
    label: str(tg.label).slice(0, 300)
  };
  return {
    id, target, category: data.category, text: str(data.text).slice(0, FEEDBACK_TEXT_MAX), at: str(data.at), state: data.state === 'done' ? 'done' : 'open',
    ...(str(data.note).trim() === '' ? {} : { note: str(data.note).slice(0, FEEDBACK_TEXT_MAX) }), ...(str(data.doneAt) === '' ? {} : { doneAt: str(data.doneAt) })
  };
}

export function feedbackData(f: Omit<Feedback, 'id'>): Record<string, unknown> {
  return {
    target: { ...f.target }, category: f.category, text: f.text.trim().slice(0, FEEDBACK_TEXT_MAX), at: f.at, state: f.state,
    ...(f.note === undefined || f.note.trim() === '' ? {} : { note: f.note.trim().slice(0, FEEDBACK_TEXT_MAX) }), ...(f.doneAt === undefined ? {} : { doneAt: f.doneAt })
  };
}

/** Eine Karte als Ziel: eine Frage (ohne Vorlage) oder eine Karte aus einer Vorlage. */
export function cardTarget(card: Card): FeedbackTarget {
  const label = (card.label ?? '').slice(0, 300);
  return card.template === undefined
    ? { kind: 'question', ...(card.entity === undefined ? {} : { entity: card.entity }), card: card.key, label }
    : { kind: 'card', ...(card.entity === undefined ? {} : { entity: card.entity }), template: card.template, card: card.key, label };
}

/**
 * Gehört eine Rückmeldung zu diesem Ziel? Dieselbe Karte — oder (bei einer Frage, einer Folie) derselbe Eintrag — oder (2026-12-13,
 * ein Schritt ohne Eintrag) derselbe Schritt desselben Ablaufs.
 */
export function sameTarget(a: FeedbackTarget, b: FeedbackTarget): boolean {
  if (a.card !== undefined && b.card !== undefined) return a.card === b.card;
  if (a.entity !== undefined || b.entity !== undefined) return a.entity !== undefined && a.entity === b.entity && (a.template ?? '') === (b.template ?? '');
  return a.flow !== undefined && a.step !== undefined && a.flow === b.flow && a.step === b.step;
}

/** 2026-12-13 — ein Ziel an seiner Stelle im Ablauf (`FeedbackPlace` in `FeedbackButton.tsx`); ein Ziel mit eigener Stelle bleibt. */
export function placedTarget(target: FeedbackTarget, place: { readonly flow: string; readonly step: string } | null): FeedbackTarget {
  if (place === null || target.flow !== undefined) return target;
  return { ...target, flow: place.flow, step: place.step };
}

export const feedbackOf = (lib: CogitaLibrary): Feedback[] =>
  lib.docs('feedback').map((d) => readFeedback(d.id, d.data)).filter((f): f is Feedback => f !== null).sort((a, b) => (a.at < b.at ? 1 : -1));

const flowNameOf = (lib: CogitaLibrary, id: string): string | null => {
  const name = lib.docs('flow').find((d) => d.id === id)?.data.name;
  return typeof name === 'string' && name !== '' ? name : null;
};

/**
 * FÜR DIE KI (Abschrift → MCP `get_feedback`): jede Rückmeldung mit bleibenden Namen (`named`: Kennung → Name ohne „@"), der Art
 * als Schlüssel und in Worten, offen zuerst. Ohne Rückmeldung: nichts.
 */
export function feedbackForAi(lib: CogitaLibrary, named: (id: string) => string): Record<string, unknown>[] {
  const all = feedbackOf(lib);
  return [...all.filter((f) => f.state === 'open'), ...all.filter((f) => f.state === 'done')].map((f) => ({
    id: f.id,
    state: f.state,
    category: f.category,
    means: FEEDBACK_MEANS[f.category],
    target: {
      kind: f.target.kind,
      ...(f.target.entity === undefined ? {} : { entity: `@${named(f.target.entity)}`, entityTitle: lib.entity(f.target.entity) === undefined ? null : lib.label(lib.entity(f.target.entity)!) }),
      ...(f.target.template === undefined ? {} : { template: `@${named(f.target.template)}`, templateName: lib.templates().find((x) => x.id === f.target.template)?.name ?? null }),
      ...(f.target.card === undefined ? {} : { card: f.target.card }),
      /* 2026-12-13 — wo im Ablauf: der Ablauf beim bleibenden Namen, der Schritt bei seiner Kennung (wie im JSON des Ablaufs). */
      ...(f.target.flow === undefined ? {} : { flow: `@${named(f.target.flow)}`, flowName: flowNameOf(lib, f.target.flow) }),
      ...(f.target.step === undefined ? {} : { step: f.target.step }),
      shownAs: f.target.label
    },
    text: f.text,
    at: f.at,
    /* 2026-11-22 (I6) — erledigt durch einen Import: was geändert wurde und wann. */
    ...(f.note === undefined ? {} : { note: f.note }),
    ...(f.doneAt === undefined ? {} : { doneAt: f.doneAt })
  }));
}

export const FEEDBACK_FORMAT = 'recreatio.cogita.feedback';

/** Wie die KI eine Rückmeldung erledigt (englisch, fest — wie `FEEDBACK_MEANS`: eine Anleitung, die eine KI liest). */
const FEEDBACK_HOW_TO_RESOLVE =
  'Improve the knowledge base according to the open feedback. Targets use the lasting names (@…) of the course JSON. ' +
  'In the course file you return ("format": "recreatio.cogita.course"), add "feedback": [{"id": "<feedback id>", "state": "done", "note": "what was changed"}] ' +
  'for every feedback you resolved, or "state": "remove" to delete feedback that is no longer relevant (answered, obsolete, about something you removed). ' +
  'Every feedback you acted on must be marked or deleted: the import preview warns about open feedback on entries the file changes or deletes but does not name. ' +
  'The owner confirms it with the import.';

/**
 * 2026-12-03 (Eigentümer: „Kommentare einer privaten Welt exportieren") — DIE RÜCKMELDUNGEN ALS DATEI, für eine Baza ohne
 * Dostęp dla AI: dieselben Zeilen wie `get_feedback` (`feedbackForAi`), mit der Anleitung, wie ein Import sie erledigt
 * (`feedbackImport.ts`). `withDone`: auch die erledigten. Nie im JSON des Kurses.
 */
export function feedbackExport(lib: CogitaLibrary, name: string, named: (id: string) => string, withDone: boolean, now: string = new Date().toISOString()): Record<string, unknown> {
  const rows = feedbackForAi(lib, named).filter((f) => withDone || f.state === 'open');
  return { format: FEEDBACK_FORMAT, version: 1, base: name, exportedAt: now, howToResolve: FEEDBACK_HOW_TO_RESOLVE, feedback: rows };
}

