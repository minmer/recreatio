/**
 * PEOPLE-AND-GROUPS.md §10.1 BB2 — DIE ABSCHNITTE des Personen- und des Gruppenfensters.
 *
 * Das Fenster kennt keinen einzigen Abschnitt. Jedes Modul bringt seine eigenen mit (`forms/personSection.tsx`,
 * `chat/personSection.tsx`, …) und meldet sie hier an; `sectionsAll.ts` lädt sie mit dem Fenster. Wie
 * `pages/pageSubject.tsx` (`SUBJECT_KINDS`) und `pages/parts/registry.ts`.
 *
 * Ein Abschnitt lädt zuerst (`load`) und sagt, was er hat:
 * - `none` — nichts: er erscheint nicht;
 * - `locked` — es gibt etwas, aber nicht für diesen Betrachter: „Hier ist etwas — nicht für Dich geöffnet", nie ein
 *   Fehler (§9). Ohne Zahl: R5 erlaubt nur „hier ist etwas", in etwas, das der Betrachter schon sieht;
 * - `shown` — die Daten für seine Ansicht (`View`), dazu ob daneben noch etwas verschlossen bleibt.
 */

import type { ComponentType } from 'react';

import type { PersonHint, PersonRef } from './refs';
import type { WhereItem } from './where';

export type SectionResult<D> =
  | { state: 'none' }
  | { state: 'locked' }
  | { state: 'shown'; data: D; locked: boolean };

/** Was jeder Abschnitt bekommt: die Einträge, wo sie vorkommen (ein Aufruf je Kennung, R7), und der Klick. */
export interface PersonInput {
  refs: PersonRef[];
  where: WhereItem[];
  hint: PersonHint;
}

export interface GroupInput {
  areaId: string;
  name?: string | null;
}

export interface Section<I, D> {
  /**
   * Fest und eindeutig: `who`, `last-contact`, `mine`, `contact`, `groups`, `meeting`, `bookings`, `forms`, `steps`, `chats`,
   * `cogita`, `came-in`, `notes`.
   */
  id: string;
  /** Die feste Reihenfolge (§9): kleiner zuerst. */
  order: number;
  /** Der Schlüssel der Überschrift (`t()`). */
  title: string;
  load(input: I, signal: AbortSignal): Promise<SectionResult<D>>;
  View: ComponentType<{ data: D; input: I }>;
  /**
   * Gehört nur dem Betrachter (`who`, `mine`): geöffnet aus einer Klasse, einer Live-Stunde oder einer Präsentation
   * (`hint.from`) bleibt er zu, bis er angetippt wird — die Leinwand zeigt ihn nie von selbst.
   */
  private?: boolean;
}

export type PersonSection<D = unknown> = Section<PersonInput, D>;
export type GroupSection<D = unknown> = Section<GroupInput, D>;

/**
 * §9, gemeinsames Ziel Fuge 6 — die Reihenfolge des Personenfensters: wer · letzter Kontakt · meine Notizen und
 * Verbindungen · Kontakt · Gruppen · Termine · Buchungen · Formulareinträge · Aufgaben · Gespräche · Lernen · wie er kam · derselbe
 * Mensch. Ein Modul nimmt seine Zahl von hier, damit keine zwei sich streiten.
 */
export const PERSON_ORDER = {
  who: 10,
  lastContact: 20,
  mine: 30,
  contact: 40,
  groups: 50,
  meeting: 60,
  bookings: 65,
  forms: 70,
  steps: 80,
  chats: 90,
  cogita: 100,
  cameIn: 110,
  notes: 120
} as const;

/** Fuge 6 — die zwei Plätze, die ein anderes Modul füllt (Cogita): `who` oben, `mine` nach dem letzten Kontakt. */
export type PersonPlace = 'who' | 'mine';

const PLACE_TITLE: Record<PersonPlace, string> = { who: 'people.section.who', mine: 'people.section.mine' };

/** §9 — die Reihenfolge des Gruppenfensters (Teil 3). */
export const GROUP_ORDER = {
  people: 10,
  subgroups: 20,
  things: 30,
  /** P5 — aus welchem Bauplan, und was von seinen Dingen noch fehlt. */
  blueprint: 35,
  history: 40
} as const;

const person = new Map<string, PersonSection<unknown>>();
const group = new Map<string, GroupSection<unknown>>();

function put<T extends { id: string }>(into: Map<string, T>, section: T) {
  /* Zweimal dieselbe Kennung ist ein Fehler im Code, kein Zustand: der zweite ersetzt den ersten nicht stillschweigend. */
  if (into.has(section.id) && into.get(section.id) !== section) throw new Error(`section ${section.id} registered twice`);
  into.set(section.id, section);
}

export function registerPersonSection<D>(section: PersonSection<D>): void {
  put(person, section as PersonSection<unknown>);
}

/**
 * Einen der zwei Plätze füllen. Er bekommt alles, was „derselbe Mensch" verbindet (`input.refs`), und bleibt zu, wenn
 * das Fenster aus einer Klasse, einer Live-Stunde oder einer Präsentation kommt. Wer ihn füllt, wählt nur Laden und
 * Ansicht; Kennung, Platz und Überschrift stehen fest.
 */
export function registerPersonPlace<D>(place: PersonPlace, fill: Pick<PersonSection<D>, 'load' | 'View'> & { title?: string }): void {
  put(person, { id: place, order: PERSON_ORDER[place], title: fill.title ?? PLACE_TITLE[place], load: fill.load, View: fill.View, private: true } as PersonSection<unknown>);
}

/** Bleibt der Abschnitt zu, bis er angetippt wird? Nur ein eigener Platz, und nur aus Klasse, Live-Stunde, Präsentation. */
export const foldedAtFirst = (section: Pick<PersonSection<unknown>, 'private'>, hint: PersonHint): boolean =>
  section.private === true && hint.from !== undefined && hint.from !== null;

export function registerGroupSection<D>(section: GroupSection<D>): void {
  put(group, section as GroupSection<unknown>);
}

const byOrder = <T extends { order: number; id: string }>(a: T, b: T) => a.order - b.order || a.id.localeCompare(b.id);

export const personSections = (): PersonSection<unknown>[] => [...person.values()].sort(byOrder);
export const groupSections = (): GroupSection<unknown>[] => [...group.values()].sort(byOrder);

/** Für die Prüfung: alles vergessen. */
export function clearSections(): void {
  person.clear();
  group.clear();
}

/** Was das Fenster aus einem Abschnitt macht: sein Ergebnis — oder „gerade nicht zu laden" (das Netz, nie das Recht). */
export type SectionLoaded<D> = SectionResult<D> | { state: 'failed' };

/**
 * Einen Abschnitt laden, ohne dass sein Fehler das Fenster trifft. Ein Nein des Dienstes kommt als `locked` oder
 * `none` aus dem Modul selbst; was hier noch scheitert, ist das Netz: eine leise Zeile, keine Fehlermeldung.
 */
/** So lange darf ein Abschnitt laden; danach heisst er „gerade nicht zu laden" — das Fenster wartet nie ohne Ende. */
export const SECTION_LIMIT_MS = 20_000;

export async function loadSection<I, D>(section: Section<I, D>, input: I, signal: AbortSignal, limitMs: number = SECTION_LIMIT_MS): Promise<SectionLoaded<D>> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const late = new Promise<SectionLoaded<D>>((resolve) => { timer = setTimeout(() => resolve({ state: 'failed' }), limitMs); });
    return await Promise.race([section.load(input, signal), late]);
  } catch {
    return { state: 'failed' };
  } finally {
    clearTimeout(timer);
  }
}

/** Eine Hilfe für die Module: aus einer Liste und „daneben ist noch etwas" das Ergebnis. */
export function resultOf<T>(shown: T[], locked: boolean): SectionResult<T[]> {
  if (shown.length > 0) return { state: 'shown', data: shown, locked };
  if (locked) return { state: 'locked' };
  return { state: 'none' };
}
