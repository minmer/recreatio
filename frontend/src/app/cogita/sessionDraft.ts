/**
 * 2026-12-06 (Eigentümer: „keine parallele Struktur — wie eine Sitzung entsteht, soll für alle Wege gleich sein") — EINE NEUE
 * SITZUNG, rein gerechnet (geprüft in `scripts/app-session-draft-check.mjs`).
 *
 * Jeder Weg, eine Sitzung anzulegen — „Neue Sitzung" in den Sitzungen, „Nowa sesja dla klasy", Zawody von der Karte, „Prowadź
 * tutaj", „Zadaj", ein Punkt einer Stundenplanung — füllt denselben Entwurf: die Art, den Titel, WO (eine Klasse oder ein
 * Bereich), wer mitmacht (die Klasse von selbst, ein Link, ein Code), sofort oder später, und je Art ihre Felder. Angelegt wird er
 * von EINER Funktion (`sessionCore.ts`), gezeigt von EINEM Formular (`SessionForm.tsx`).
 *
 * <code>
 *   kind      live | lesson | async | sync | story | game | contest | task   (die Art der Sitzung, `live.ts`)
 *   classId   die Klasse (ihr Bereich) — '' : keine; dann gilt areaId (der Bereich der Baza oder ein anderer)
 *   link/code Mitmachen per Link (QR) / per getipptem Code — für eine Klasse von selbst aus (ihre Schüler brauchen beides nicht)
 *   start     now: gleich zum Pult; later: angelegt, sie wartet (die Klasse sieht den Warteraum)
 *   until     die Frist (datetime-local) — im eigenen Tempo (async)
 *   revision  live, async, sync: welche Powtórka; flow: story, game, lesson: welche Erzählung; rules: live (Vorlage oder doc:<id>)
 * </code>
 */

import { readTogether, type Together } from './lesson/together';
import type { SessionKind } from './live';
import { clampJoinMinutes, readJoinMinutes } from './sessionLink';

/** Die Arten, die das Formular der Sitzungen anbietet (Zawody, Zadanie, die geführte Stunde und Einheiten haben ihren eigenen Eingang). */
export const FORM_KINDS = ['live', 'lesson', 'async', 'sync', 'story', 'game'] as const;
/** 2026-12-06 — die Arten, die eine Klasse auf ihrer Seite mitmacht (ein Punkt „Sitzung" einer Stundenplanung). */
export const CLASS_POINT_KINDS = ['live', 'async', 'story'] as const;

export interface SessionDraft {
  readonly kind: SessionKind;
  readonly title: string;
  readonly classId: string;
  readonly areaId: string;
  readonly link: boolean;
  readonly code: boolean;
  readonly start: 'now' | 'later';
  readonly until: string;
  readonly revision: string;
  readonly flow: string;
  readonly rules: string;
  /** 2026-12-21 — bei einer Stunde: Uhr und Weitergehen (`lesson/together.ts`); fehlt: die Vorgabe. */
  readonly together?: Together;
  /** 2026-12-23 (§14.6) — wie lange Link und Code leben, in Minuten (`sessionLink.ts` `JOIN_MINUTES`); fehlt: 2 h. */
  readonly joinMinutes?: number;
}

/** Die Vorlage der Regeln, wenn keine gewählt ist (wie bisher im Formular). */
export const DEFAULT_PRESET = 'balanced_duel';

export function newDraft(o: { readonly kind?: SessionKind; readonly areaId: string; readonly classId?: string; readonly revision?: string; readonly flow?: string; readonly title?: string }): SessionDraft {
  const classId = (o.classId ?? '').toLowerCase();
  return {
    kind: o.kind ?? 'live', title: o.title ?? '', classId, areaId: o.areaId,
    link: classId === '', code: classId === '', start: 'now', until: '',
    revision: o.revision ?? '', flow: o.flow ?? '', rules: DEFAULT_PRESET
  };
}

/** Mitmachen per Link oder Code geht nur, wo jemand von aussen mitmacht (im eigenen Tempo, an einem Gerät, eine Zadanie: nein). */
export const joinable = (kind: SessionKind): boolean => kind !== 'async' && kind !== 'sync' && kind !== 'task';
export const usesRevision = (kind: SessionKind): boolean => kind === 'live' || kind === 'async' || kind === 'sync';
export const usesFlow = (kind: SessionKind): boolean => kind === 'story' || kind === 'game' || kind === 'lesson';
export const usesRules = (kind: SessionKind): boolean => kind === 'live';
export const usesUntil = (kind: SessionKind): boolean => kind === 'async' || kind === 'task';

/** Eine Klasse wählen (oder keine): ohne Klasse sind Link und Code an, mit Klasse aus — die Klasse ist von selbst dabei. */
export function pickClass(d: SessionDraft, classId: string): SessionDraft {
  const id = classId.toLowerCase();
  return { ...d, classId: id, link: id === '', code: id === '' };
}

/** Der Bereich, in dem die Sitzung liegt: die Klasse, sonst der gewählte. */
export const areaOf = (d: SessionDraft): string => (d.classId !== '' ? d.classId : d.areaId);

/** Was der Dienst bekommt: Link und Code — nur, wo die Art es kennt. */
export function joinOf(d: SessionDraft): { readonly joinLink: boolean; readonly joinCode: boolean } {
  return joinable(d.kind) ? { joinLink: d.link, joinCode: d.code } : { joinLink: false, joinCode: false };
}

/** 2026-12-23 (§14.6) — wie lange Link und Code leben (Minuten, 15–240, ohne Wahl 120) — nur, wo es einen Link oder Code gibt. */
export function linkMinutesOf(d: SessionDraft): number | undefined {
  const j = joinOf(d);
  return j.joinLink || j.joinCode ? clampJoinMinutes(d.joinMinutes) : undefined;
}

/** Die Frist (ISO) — nur, wo die Art eine kennt. `toIso` rechnet die Zeit des Geräts um (im Browser `new Date(x).toISOString()`). */
export function endsOf(d: SessionDraft, toIso: (local: string) => string = (local) => new Date(local).toISOString()): string | null {
  return usesUntil(d.kind) && d.until.trim() !== '' ? toIso(d.until) : null;
}

export const titleOf = (d: SessionDraft, fallback: string): string => d.title.trim() || fallback;

/** Was fehlt, damit die Sitzung entstehen kann — `null`: nichts. */
export function draftProblem(d: SessionDraft): 'noFlow' | 'noArea' | null {
  if (areaOf(d) === '') return 'noArea';
  if (usesFlow(d.kind) && d.flow === '') return 'noFlow';
  return null;
}

/**
 * DIE EINSTELLUNG UND DIE OFFENE HÄLFTE einer Sitzung live / async / sync / story / game (die Stunde, die Zawody und die Zadanie
 * bauen ihre eigene): versiegelt `config`, offen `meta` (was eine Liste ohne Schlüssel wissen darf).
 */
export function plainConfig<R>(d: SessionDraft, rules: R, title: string, libraryId: string): { readonly config: { readonly title: string; readonly total: number; readonly rules: R; readonly revisionId?: string; readonly flowId?: string }; readonly meta: { readonly revision: string | null; readonly flow: string | null; readonly library: string } } {
  const revisionId = usesRevision(d.kind) && d.revision !== '' ? d.revision : undefined;
  const flowId = (d.kind === 'story' || d.kind === 'game') && d.flow !== '' ? d.flow : undefined;
  return {
    config: { title, total: 0, rules, ...(revisionId === undefined ? {} : { revisionId }), ...(flowId === undefined ? {} : { flowId }) },
    meta: { revision: revisionId ?? null, flow: flowId ?? null, library: libraryId }
  };
}

/* -- Gespeichert (ein Punkt einer Stundenplanung trägt einen Entwurf) ------------------------------------------------------- */

const KINDS: readonly SessionKind[] = ['live', 'async', 'sync', 'story', 'game', 'shared', 'lesson', 'task', 'contest'];
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Ein gespeicherter Entwurf — `null`: unlesbar. Die Klasse und der Bereich kommen beim Anlegen von dort, wo er gebraucht wird. */
export function readDraft(raw: unknown): SessionDraft | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const kind = KINDS.find((k) => k === o.kind);
  if (kind === undefined) return null;
  const together = readTogether(o.together);
  const joinMinutes = readJoinMinutes(o.joinMinutes);
  return {
    ...(together === undefined ? {} : { together }),
    ...(joinMinutes === undefined ? {} : { joinMinutes }),
    kind, title: str(o.title).slice(0, 120), classId: str(o.classId).toLowerCase(), areaId: str(o.areaId),
    link: o.link === true, code: o.code === true, start: o.start === 'later' ? 'later' : 'now', until: str(o.until),
    revision: str(o.revision), flow: str(o.flow), rules: str(o.rules) || DEFAULT_PRESET
  };
}

/** Ein Entwurf zum Speichern — ohne leere Felder. */
export function draftJson(d: SessionDraft): Record<string, unknown> {
  const out: Record<string, unknown> = { kind: d.kind };
  if (d.title.trim() !== '') out.title = d.title.trim();
  if (d.classId !== '') out.classId = d.classId;
  if (d.areaId !== '') out.areaId = d.areaId;
  if (d.link) out.link = true;
  if (d.code) out.code = true;
  if (d.start === 'later') out.start = 'later';
  if (d.until !== '') out.until = d.until;
  if (d.revision !== '') out.revision = d.revision;
  if (d.flow !== '') out.flow = d.flow;
  if (d.rules !== DEFAULT_PRESET) out.rules = d.rules;
  if (d.kind === 'lesson' && d.together !== undefined) out.together = d.together;
  if (d.joinMinutes !== undefined && readJoinMinutes(d.joinMinutes) !== undefined) out.joinMinutes = d.joinMinutes;
  return out;
}
