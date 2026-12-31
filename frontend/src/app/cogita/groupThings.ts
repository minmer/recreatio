/**
 * §9 Gruppenfenster, Dinge — DIE BEHÄLTER DIESER GRUPPE: Bazy wiedzy (dort führt die Klasse ihre Konsole),
 * Bibliotheken, Skryptoria, Liturgie im Bereich, mit dem Namen, den der Betrachter öffnet.
 *
 * 2026-12-29 — and the worlds of Orbis; for an account, a link and a seat. The parts for learning need an account: without one only the
 * page of a class can be opened (`classes/ClassPage.tsx`) and, 2026-12-30, the worlds of Orbis (D91); everything else stands there without a way.
 */

import { loadImportKeys } from '../areas/profile';
import { t } from '../core/i18n';
import type { Caller } from '../groupspace/caller';
import { libraryKindOf, libraryNameWith, loadLibraries, ORBIS_KIND, orbisRows, shownLibraryRow, type LibraryRow } from '../library/library';
import { seatsExactly } from '../seats/seatKeep';
import { heldLinks } from '../links/linkKeep';
import { registerGroupThings, THING_ORDER, type ThingKind, type ThingLine } from '../people/things';
import { partPath, viewPath } from '../routes';
import type { IconName } from '../ui/icons';
import { classAim, worldsIn } from './classes/classModel';
import { seatLibraries } from './classes/worldsOfClass';
import { loadDue } from './learn';

interface Shown { readonly kind: ThingKind; readonly icon: IconName; readonly note: string; readonly view: 'learn' | 'scriptorium' | 'library' | 'orbis' }
const SHOWN: Readonly<Record<string, Shown>> = {
  knowledge: { kind: 'base', icon: 'cap', note: 'people.things.library.knowledge', view: 'learn' },
  writing: { kind: 'text', icon: 'compose', note: 'people.things.library.writing', view: 'scriptorium' },
  books: { kind: 'books', icon: 'book', note: 'people.things.library.books', view: 'library' },
  liturgy: { kind: 'books', icon: 'book', note: 'people.things.library.liturgy', view: 'library' },
  orbis: { kind: 'world', icon: 'map', note: 'people.things.world', view: 'orbis' }
};

async function rowsOf(caller: Caller): Promise<readonly LibraryRow[]> {
  /* The same kinds as in the list of an account: a studio of the Cantorium, or a kind this browser does not know, is not shown as a library. */
  if (caller.kind === 'seat') return (await seatLibraries(caller.token)).filter((row) => (row.kind === ORBIS_KIND ? row.beneath !== true : shownLibraryRow(row)));
  const { libraries } = await loadLibraries();
  return [...libraries, ...orbisRows()];
}

/** Without an account only a class opens: the one this link or this seat was made for. */
function classWay(areaId: string, libraryId: string): string | null {
  const aim = classAim(areaId, libraryId);
  return seatsExactly(aim).length > 0 || heldLinks().some((l) => (l.aim ?? '').toLowerCase() === aim) ? `#/${aim}` : null;
}

registerGroupThings({
  id: 'cogita',
  order: THING_ORDER.cogita,
  load: async (areaId, { caller, whole }) => {
    const rows = await rowsOf(caller);
    /* 2026-12-30 — a world of another group that is attached to this one (a class, a course) stands here too. */
    const attached = new Set(caller.kind === 'account' && rows.some((l) => l.kind === ORBIS_KIND) ? worldsIn((await loadImportKeys(areaId).catch(() => ({ keys: [] }))).keys) : []);
    const here = rows.filter((l) => l.areaId.toLowerCase() === areaId.toLowerCase() || attached.has(l.libraryId.toLowerCase()));
    if (here.length === 0) return [];
    const due = new Map<string, number>();
    if (whole && caller.kind === 'account') {
      const persons = new Set(caller.me.roles.map((r) => r.id));
      for (const d of (await loadDue().catch(() => ({ due: [] }))).due) if (persons.has(d.holderRoleId)) due.set(d.libraryId.toLowerCase(), (due.get(d.libraryId.toLowerCase()) ?? 0) + d.dueCount);
    }
    return Promise.all(here.map(async (row): Promise<ThingLine> => {
      const shown = SHOWN[row.kind === 'orbis' ? 'orbis' : libraryKindOf(row)]!;
      const key = await caller.key(row.areaId, row.epoch);
      return {
        key: `library:${row.libraryId}`, kind: shown.kind, icon: shown.icon,
        label: key === undefined ? t(shown.note) : await libraryNameWith(key, row),
        href: shown.kind === 'world' ? partPath('orbis', row.libraryId) : caller.kind === 'account' ? viewPath(shown.view, row.libraryId) : shown.kind === 'base' ? classWay(row.areaId, row.libraryId) : null,
        note: t(shown.note),
        ...(shown.kind === 'base' || shown.kind === 'world' ? { learn: { due: due.get(row.libraryId.toLowerCase()) ?? null } } : {})
      };
    }));
  }
});
