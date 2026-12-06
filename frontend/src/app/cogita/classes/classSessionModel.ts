/**
 * 2026-12-06 (Eigentümer: „wähle ich eine Klasse und lege in den Sitzungen eine Sitzung für sie an, sind alle Schüler der Klasse
 * darin; starte ich sie, macht jeder auf dem Bildschirm seiner Klasse mit") — EINE SITZUNG FÜR EINE KLASSE, ohne Netz gerechnet
 * (geprüft in `scripts/app-class-session-check.mjs`).
 *
 * Eine Sitzung für eine Klasse ist eine gewöhnliche Sitzung (live, async, story) IM BEREICH DER KLASSE: wer den Schlüssel der Klasse
 * hält (die Uczniowie mit Konto über ihre Rolle, die Personen ohne Konto über die Rolle, die ihnen der Link der Klasse gab), rechnet
 * den Schlüssel der Sitzung selbst und darf mitmachen — ohne Code. Hier: welche Sitzungen die Seite der Klasse zeigt, und wie die
 * Lehrerin ihre Klasse in der Sitzung sieht.
 */

/**
 * Diese Arten macht die Klasse auf ihrer Seite mit — 2026-12-06 auch das Spiel und die Zawody (Eigentümer: „die Mitglieder der Klasse
 * sollen automatisch Teil dieser Sitzung sein"; die Zawody mit ihrem eigenen Beitritt je Gerät, `contest/ContestPlay.tsx`). Nicht
 * hier: eine Stunde mit Code (`classLesson`, auch eine Einheit), die geführte Stunde (`follow/`: sie legt sich von selbst über die
 * Seiten der Klasse), eine Zadanie (ein Auftrag, kein Mitmachen: sie zählt aus dem eigenen Fortschritt) und „an einem Gerät"
 * (`sync`: das Gerät der Lehrerin).
 */
export const CLASS_SESSION_KINDS: readonly string[] = ['live', 'async', 'story', 'game', 'contest'];

/** 2026-12-06 — Diese öffnen sich, sobald sie laufen (alle zugleich); im eigenen Tempo (async, story) bleibt es beim Tippen. */
export const AUTO_OPEN_KINDS: readonly string[] = ['live', 'lesson', 'game', 'contest'];

/**
 * 2026-12-06 — DAZU EINE STUNDE, die für die Klasse begonnen wurde (ein Punkt einer Stundenplanung, „Prowadź tutaj“, eine Einheit):
 * man kann ihr beitreten (Code/Link — anders als die geführte Stunde, `follow/`, und eine gespeicherte Planung; den Code selbst nennt
 * der Dienst nur dem Gastgeber, darum `joinable`) und sie wartet oder läuft. Bisher kam nur ein Konto über einen Link hinein — eine
 * Person ohne Konto nur mit dem Code an der Tafel.
 */
export const classLesson = (row: { readonly kind: string; readonly state: string; readonly joinable?: boolean }): boolean =>
  row.kind === 'lesson' && row.joinable === true && (row.state === 'lobby' || row.state === 'running');

/** So lange bleibt eine beendete Sitzung auf der Seite (mit dem eigenen Ergebnis), wenn man auf diesem Gerät dabei war. */
export const DONE_FOR_MS = 3 * 60 * 60 * 1000;

interface RowLike {
  readonly sessionId: string;
  readonly areaId: string;
  readonly libraryId: string | null;
  readonly kind: string;
  readonly state: string;
  readonly host: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly joinable?: boolean;
}

export type ClassSessionShow = 'open' | 'done';

/**
 * Welche Sitzungen die Seite der Klasse zeigt: die offenen (Warteraum, läuft, Pause) dieser Klasse und Baza — und eine beendete,
 * an der dieses Gerät teilnahm, noch `DONE_FOR_MS` lang (das Ergebnis), bis man sie wegklickt. Laufende zuerst, dann die ältesten.
 */
/** DIE EINE REGEL (2026-12-06): an dieser Sitzung im Bereich einer Klasse nimmt die Klasse von selbst teil. */
export const classTakes = (row: { readonly kind: string; readonly state: string; readonly joinable?: boolean }): boolean =>
  CLASS_SESSION_KINDS.includes(row.kind) || classLesson(row);

type Where = { readonly areaId: string; readonly libraryId: string };

/** 2026-12-06 — `where`: eine Klasse (ihre Seite) oder alle Klassen eines Kontos (die Wache über allen Seiten, `ClassSessionWatch`). */
export function classSessionsOf<R extends RowLike>(rows: readonly R[], where: Where | readonly Where[], now: number,
  took: (sessionId: string) => boolean, dismissed: (sessionId: string) => boolean): { readonly row: R; readonly show: ClassSessionShow }[] {
  const places = new Set((Array.isArray(where) ? where as readonly Where[] : [where as Where]).map((w) => `${w.areaId.toLowerCase()}|${w.libraryId.toLowerCase()}`));
  const out: { row: R; show: ClassSessionShow }[] = [];
  for (const row of rows) {
    if (!classTakes(row) || row.host) continue;
    if (!places.has(`${row.areaId.toLowerCase()}|${(row.libraryId ?? '').toLowerCase()}`)) continue;
    if (dismissed(row.sessionId)) continue;
    if (row.state === 'lobby' || row.state === 'running' || row.state === 'paused') { out.push({ row, show: 'open' }); continue; }
    if (row.state === 'finished' && took(row.sessionId) && now - Date.parse(row.updatedAt) <= DONE_FOR_MS) out.push({ row, show: 'done' });
  }
  const rank = (x: { row: R; show: ClassSessionShow }) => (x.show === 'done' ? 3 : x.row.state === 'running' ? 0 : x.row.state === 'lobby' ? 1 : 2);
  return out.sort((a, b) => rank(a) - rank(b) || a.row.createdAt.localeCompare(b.row.createdAt));
}

/** Eine Person der Klasse (aus „Uczniowie" der Konsole): ein Platz (Kennung des Platzes) oder ein Konto (Kennung seiner Person). */
export interface RosterPerson {
  readonly id: string;
  readonly name: string;
  readonly kind: 'seat' | 'account';
}

export interface RosterLine {
  readonly id: string;
  readonly name: string;
  readonly kind: 'seat' | 'account' | 'other';
  /** Hat sich angemeldet (die Seite der Klasse tut es von selbst). */
  readonly joined: boolean;
  /** Hat in den letzten Sekunden abgerufen (der Raum, `LiveRoom.cs`). */
  readonly present: boolean;
  /** Hat die jetzige Frage beantwortet (nur live). */
  readonly answeredNow: boolean;
  readonly answers: number;
  readonly right: number;
}

interface JoinLike { readonly participant: string; readonly name: string }
interface AnswerLike { readonly participant: string; readonly index: number; readonly correctness?: number }

/**
 * DIE KLASSE IN DER SITZUNG, für die Lehrerin: jede Person der Klasse — angemeldet, jetzt da, die jetzige Frage beantwortet, wie
 * viele Antworten (und richtige, wo die Antwort es sagt) —, dazu, wer ohne die Klasse dabei ist (Code, Link). Die Kennungen
 * vergleichen ohne Gross/klein; da und angemeldet zuerst, dann nach dem Namen.
 */
export function rosterOf(people: readonly RosterPerson[], joins: readonly JoinLike[], answers: readonly AnswerLike[],
  present: readonly string[], current: number | null): RosterLine[] {
  const low = (s: string) => s.toLowerCase();
  const joined = new Map<string, string>();
  for (const j of joins) joined.set(low(j.participant), j.name);
  const here = new Set(present.map(low));
  const count = new Map<string, { n: number; right: number; now: boolean }>();
  for (const a of answers) {
    const k = low(a.participant);
    const was = count.get(k) ?? { n: 0, right: 0, now: false };
    count.set(k, { n: was.n + 1, right: was.right + ((a.correctness ?? 0) >= 0.999 ? 1 : 0), now: was.now || (current !== null && a.index === current) });
  }
  const line = (id: string, name: string, kind: RosterLine['kind']): RosterLine => {
    const c = count.get(low(id));
    return { id, name, kind, joined: joined.has(low(id)), present: here.has(low(id)), answeredNow: c?.now ?? false, answers: c?.n ?? 0, right: c?.right ?? 0 };
  };
  const known = new Set(people.map((p) => low(p.id)));
  const lines = [
    ...people.map((p) => line(p.id, p.name, p.kind)),
    ...[...joined].filter(([id]) => !known.has(id)).map(([id, name]) => line(id, name, 'other'))
  ];
  const weight = (l: RosterLine) => (l.present ? 0 : l.joined ? 1 : 2);
  return lines.sort((a, b) => weight(a) - weight(b) || a.name.localeCompare(b.name, 'pl'));
}

/** Wie viele der Klasse da sind, angemeldet, und (live) die jetzige Frage beantwortet haben — ohne die „anderen". */
export function rosterCounts(lines: readonly RosterLine[]): { readonly total: number; readonly joined: number; readonly present: number; readonly answered: number } {
  const own = lines.filter((l) => l.kind !== 'other');
  return { total: own.length, joined: own.filter((l) => l.joined).length, present: own.filter((l) => l.present).length, answered: own.filter((l) => l.answeredNow).length };
}
