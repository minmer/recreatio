/**
 * PEOPLE-AND-GROUPS.md §9, Abschnitt 7 — COGITA im Personenfenster: in welchen Bazy wiedzy ein Mensch lernt, in
 * welchem Bereich seine Antworten liegen, wann zuletzt — und der Weg auf seine Seite unter „Postępy". Nur Antworten
 * in Bereichen, die der Betrachter liest (R3); liegen weitere in einem Bereich, den er nicht liest: „hier ist etwas —
 * nicht für Dich geöffnet" (R5). Der Fortschritt selbst bleibt versiegelt, wo er ist: geöffnet wird er auf der Seite.
 */

import { areaPath } from '../areas/area';
import { fmtDate, useT } from '../core/i18n';
import { loadLibraries, openLibraries } from '../library/library';
import { closeSheet } from '../people/personStore';
import type { PersonRef } from '../people/refs';
import { PERSON_ORDER, registerPersonSection, resultOf, type SectionResult } from '../people/sections';
import { areasNow, dateOf, ringNow } from '../people/sheetData';
import { whereOfThing, type WhereItem } from '../people/where';
import { viewPath } from '../routes';

export interface LearnLine {
  libraryId: string;
  areaId: string;
  /** Wie `Progress.tsx` einen Uczący się nennt: `r:<Rolle>` oder `s:<Platz>`. */
  holder: string;
  at: Date | null;
}

export interface LearnShown extends LearnLine {
  library: string | null;
  area: string | null;
}

export const holderOfRef = (ref: PersonRef): string => (ref.kind === 'seat' ? `s:${ref.id}` : `r:${ref.id}`);

/** Rein — `app-people-check`: je Baza, Bereich und Eintrag eine Zeile, die jüngste zuerst. */
export function learnOf(items: readonly WhereItem[]): LearnLine[] {
  const by = new Map<string, LearnLine>();
  for (const item of items) {
    if (item.thing !== 'learn' || item.locked || item.id === null || item.areaId === null) continue;
    const holder = holderOfRef(item.ref);
    const key = `${item.id}|${item.areaId}|${holder}`;
    const at = dateOf(item.at);
    const was = by.get(key);
    if (was === undefined) by.set(key, { libraryId: item.id, areaId: item.areaId, holder, at });
    else if (at !== null && (was.at === null || at > was.at)) was.at = at;
  }
  return [...by.values()].sort((a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0));
}

/** Die Seite dieses Menschen unter „Postępy" seiner Baza, im Bereich seiner Antworten. */
export const learnerPath = (line: LearnLine): string => viewPath('learn', line.libraryId, 'postepy', line.areaId, 'osoba', line.holder);

async function named(lines: readonly LearnLine[]): Promise<LearnShown[]> {
  if (lines.length === 0) return [];
  const [ring, areas, list] = await Promise.all([ringNow(), areasNow(), loadLibraries().catch(() => ({ libraries: [] }))]);
  const wanted = new Set(lines.map((l) => l.libraryId));
  const rows = list.libraries.filter((l) => wanted.has(l.libraryId.toLowerCase()));
  const opened = ring === null ? [] : await openLibraries(ring, rows).catch(() => []);
  const nameOf = new Map(opened.map((l) => [l.libraryId.toLowerCase(), l.name]));
  return lines.map((l) => ({
    ...l,
    library: nameOf.get(l.libraryId) ?? null,
    area: areas.some((a) => a.areaId === l.areaId) ? areaPath(areas, l.areaId).short : null
  }));
}

function LearnView({ data }: { data: LearnShown[] }) {
  const t = useT();
  return (
    <ul className="wk-side-list" data-person-learn="">
      {data.map((l) => (
        <li key={`${l.libraryId}|${l.areaId}|${l.holder}`} data-learn={l.libraryId}>
          <span className="wk-side-main"><a className="wk-link" href={learnerPath(l)} onClick={closeSheet}>{l.library ?? t('people.cogita.unnamed')}</a></span>
          {l.area !== null && <span className="wk-side-quiet">{t('people.cogita.in', { area: l.area })}</span>}
          {l.at !== null && <span className="wk-side-quiet">{t('people.cogita.last', { when: fmtDate(l.at, { day: 'numeric', month: 'short', year: 'numeric' }, t.lang) })}</span>}
        </li>
      ))}
    </ul>
  );
}

registerPersonSection<LearnShown[]>({
  id: 'cogita',
  order: PERSON_ORDER.cogita,
  title: 'people.section.cogita',
  load: async (input): Promise<SectionResult<LearnShown[]>> => {
    const { locked } = whereOfThing(input.where, 'learn');
    return resultOf(await named(learnOf(input.where)), locked);
  },
  View: LearnView
});
