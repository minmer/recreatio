/**
 * PEOPLE-AND-GROUPS.md §13.1 (Entscheidung 1), BB4 — DIE EIGENEN NOTIZEN ÜBER MENSCHEN, als reines Dokument: „derselbe
 * Mensch", „nicht derselbe", eine Notiz, rückgängig. Es liegt versiegelt im eigenen Bereich („Tylko ja") dessen, der es
 * schreibt (`notes.ts`); niemand sonst öffnet es — auch keiner der beiden Menschen. Die Einträge bleiben getrennt: das
 * Dokument sagt nur, welche dieser Browser zusammen zeigt.
 *
 * Rein — `app-people-check`.
 */

import { refKey, type PersonRef, type PersonRefKind } from './refs';

export const NOTES_KIND = 'people-notes';

export type Verdict = 'same' | 'different';

/** Ein Paar zweier Einträge (`refKey`, `a < b`), wie der Schreibende es entschied. */
export interface NotePair {
  a: string;
  b: string;
  verdict: Verdict;
  note: string | null;
  at: string;
}

/** Eine Notiz zu einem Eintrag. */
export interface PersonNote {
  ref: string;
  text: string;
  at: string;
}

export interface PeopleNotes {
  kind: typeof NOTES_KIND;
  v: 1;
  pairs: NotePair[];
  notes: PersonNote[];
}

export const emptyNotes = (): PeopleNotes => ({ kind: NOTES_KIND, v: 1, pairs: [], notes: [] });

const REF = /^(person|seat|link):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Höchstens so lang ist eine Notiz (das Dokument bleibt klein; der Dienst nimmt 2 MB). */
export const NOTE_MAX = 2000;

/** Was im Bereich lag, als Dokument — was nicht passt, fällt weg; etwas ganz anderes ist „keine Notizen". */
export function notesOf(raw: unknown): PeopleNotes | null {
  const doc = raw as Partial<PeopleNotes> | null;
  if (doc === null || typeof doc !== 'object' || doc.kind !== NOTES_KIND) return null;
  const pairs = Array.isArray(doc.pairs) ? doc.pairs.filter((p): p is NotePair => p !== null && typeof p === 'object'
    && REF.test(p.a) && REF.test(p.b) && p.a < p.b && (p.verdict === 'same' || p.verdict === 'different') && typeof p.at === 'string') : [];
  const notes = Array.isArray(doc.notes) ? doc.notes.filter((n): n is PersonNote => n !== null && typeof n === 'object'
    && REF.test(n.ref) && typeof n.text === 'string' && n.text.trim() !== '' && typeof n.at === 'string') : [];
  return { kind: NOTES_KIND, v: 1, pairs: pairs.map((p) => ({ ...p, note: typeof p.note === 'string' && p.note !== '' ? p.note : null })), notes };
}

export const refOfKey = (key: string): PersonRef | null => {
  if (!REF.test(key)) return null;
  const at = key.indexOf(':');
  return { kind: key.slice(0, at) as PersonRefKind, id: key.slice(at + 1) };
};

const ordered = (x: string, y: string): [string, string] => (x < y ? [x, y] : [y, x]);

export function pairOf(doc: PeopleNotes, x: PersonRef, y: PersonRef): NotePair | null {
  const [a, b] = ordered(refKey(x), refKey(y));
  return doc.pairs.find((p) => p.a === a && p.b === b) ?? null;
}

/** „Derselbe" / „nicht derselbe" — ein neues Wort ersetzt das alte. */
export function setVerdict(doc: PeopleNotes, x: PersonRef, y: PersonRef, verdict: Verdict, at: string, note: string | null = null): PeopleNotes {
  const [a, b] = ordered(refKey(x), refKey(y));
  if (a === b) return doc;
  return { ...doc, pairs: [...doc.pairs.filter((p) => !(p.a === a && p.b === b)), { a, b, verdict, note: note?.slice(0, NOTE_MAX) || null, at }] };
}

/** Rückgängig: das Paar geht ganz (ein „nicht derselbe" darf wieder vorgeschlagen werden). */
export function undoPair(doc: PeopleNotes, x: PersonRef, y: PersonRef): PeopleNotes {
  const [a, b] = ordered(refKey(x), refKey(y));
  return { ...doc, pairs: doc.pairs.filter((p) => !(p.a === a && p.b === b)) };
}

/** Die Notiz zu einem Eintrag — leer: sie geht. */
export function setNote(doc: PeopleNotes, ref: PersonRef, text: string, at: string): PeopleNotes {
  const key = refKey(ref);
  const clean = text.trim().slice(0, NOTE_MAX);
  const rest = doc.notes.filter((n) => n.ref !== key);
  return { ...doc, notes: clean === '' ? rest : [...rest, { ref: key, text: clean, at }] };
}

/**
 * Die Notiz eines Menschen, der aus mehreren Einträgen besteht: lagen schon Notizen an zweien (vor dem Verbinden),
 * werden sie zusammen gezeigt, die älteste zuerst — nichts geht verloren.
 */
export function noteWithin(doc: PeopleNotes, refs: readonly PersonRef[]): string {
  const keys = new Set(refs.map(refKey));
  return doc.notes.filter((n) => keys.has(n.ref)).sort((x, y) => x.at.localeCompare(y.at)).map((n) => n.text).join('\n\n');
}

/** Die Notiz für den ganzen Menschen speichern: eine, am ersten Eintrag; die Notizen der anderen Einträge gehen in ihr auf. */
/** Fuge 4 — eine alte Notiz, wie die Sammlung `notes` sie übernimmt: an wen, was, wann (älteste zuerst). */
export interface OldNoteText {
  ref: PersonRef;
  text: string;
  at: string;
}

export function oldTextsOf(doc: PeopleNotes): OldNoteText[] {
  const out: OldNoteText[] = [];
  for (const note of doc.notes) {
    const ref = refOfKey(note.ref);
    if (ref !== null) out.push({ ref, text: note.text, at: note.at });
  }
  return out.sort((a, b) => a.at.localeCompare(b.at) || refKey(a.ref).localeCompare(refKey(b.ref)));
}

/**
 * Die alte Notiz an `ref` weg — nur wenn sie noch `text` sagt (wenn gegeben): was übernommen wurde, verschwindet, nichts
 * anderes. Ohne solche Notiz bleibt das Dokument dasselbe Objekt (dann wird nichts gespeichert).
 */
export function withoutOldText(doc: PeopleNotes, ref: PersonRef, text?: string): PeopleNotes {
  const key = refKey(ref);
  const note = doc.notes.find((n) => n.ref === key);
  if (note === undefined || (text !== undefined && note.text !== text.trim())) return doc;
  return { ...doc, notes: doc.notes.filter((n) => n.ref !== key) };
}

export function setNoteWithin(doc: PeopleNotes, refs: readonly PersonRef[], text: string, at: string): PeopleNotes {
  const first = refs[0];
  if (first === undefined) return doc;
  const keys = new Set(refs.map(refKey));
  return setNote({ ...doc, notes: doc.notes.filter((n) => !keys.has(n.ref)) }, first, text, at);
}

/**
 * Alle Einträge, die über „derselbe" mit diesen verbunden sind (auch über einen dritten) — die gegebenen zuerst, in
 * ihrer Reihenfolge.
 */
export function connectedRefs(doc: PeopleNotes, refs: readonly PersonRef[]): PersonRef[] {
  const seen = new Set(refs.map(refKey));
  const out = [...refs];
  const queue = [...seen];
  while (queue.length > 0) {
    const key = queue.shift()!;
    for (const p of doc.pairs) {
      if (p.verdict !== 'same') continue;
      const other = p.a === key ? p.b : p.b === key ? p.a : null;
      if (other === null || seen.has(other)) continue;
      const ref = refOfKey(other);
      if (ref === null) continue;
      seen.add(other);
      out.push(ref);
      queue.push(other);
    }
  }
  return out;
}

/** Die „derselbe"-Paare innerhalb dieser Einträge — für „verbunden von Dir am …, rückgängig". */
export const pairsWithin = (doc: PeopleNotes, refs: readonly PersonRef[], verdict: Verdict): NotePair[] => {
  const keys = new Set(refs.map(refKey));
  return doc.pairs.filter((p) => p.verdict === verdict && (verdict === 'same' ? keys.has(p.a) && keys.has(p.b) : keys.has(p.a) || keys.has(p.b)));
};

/** Ein Name, wie er verglichen wird: gleich bis auf Gross- und Kleinschreibung und Leerzeichen. */
export const normalName = (name: string | null | undefined): string =>
  (name ?? '').normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase();

export interface Candidate {
  ref: PersonRef;
  name: string;
  areaId: string | null;
}

/**
 * „Derselbe Mensch?" — die Einträge, die so heissen wie dieser, die noch nicht dazugehören und über die noch nichts
 * entschieden ist. Je Eintrag einmal.
 */
export function suggestionsOf(doc: PeopleNotes, refs: readonly PersonRef[], name: string | null, candidates: readonly Candidate[]): Candidate[] {
  const wanted = normalName(name);
  if (wanted === '') return [];
  const mine = new Set(refs.map(refKey));
  const out = new Map<string, Candidate>();
  for (const c of candidates) {
    const key = refKey(c.ref);
    if (mine.has(key) || out.has(key) || normalName(c.name) !== wanted) continue;
    if (refs.some((r) => pairOf(doc, r, c.ref) !== null)) continue;
    out.set(key, c);
  }
  return [...out.values()];
}
