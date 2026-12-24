/**
 * §9 Gruppenfenster, Dinge — DIE BEHÄLTER DIESER GRUPPE: Bazy wiedzy (dort führt die Klasse ihre Konsole),
 * Bibliotheken, Skryptoria, Liturgie im Bereich, mit dem Namen, den der Betrachter öffnet.
 */

import { t } from '../core/i18n';
import { libraryKindOf, loadLibraries, openLibraries } from '../library/library';
import { registerGroupThings, THING_ORDER } from '../people/things';
import { ringNow } from '../people/sheetData';
import { viewPath } from '../routes';
import type { IconName } from '../ui/icons';

const ICON: Record<string, IconName> = { knowledge: 'cap', writing: 'compose', books: 'book', liturgy: 'book' };

registerGroupThings({
  id: 'cogita',
  order: THING_ORDER.cogita,
  load: async (areaId) => {
    const [{ libraries }, ring] = await Promise.all([loadLibraries(), ringNow()]);
    const here = libraries.filter((l) => l.areaId.toLowerCase() === areaId.toLowerCase());
    if (here.length === 0 || ring === null) return [];
    const opened = await openLibraries(ring, here);
    return opened.map((l) => {
      const kind = libraryKindOf(l);
      const href = kind === 'knowledge' ? viewPath('learn', l.libraryId) : kind === 'writing' ? viewPath('scriptorium', l.libraryId) : viewPath('library', l.libraryId);
      return { key: `library:${l.libraryId}`, icon: ICON[kind] ?? 'book', label: l.name, href, note: t(`people.things.library.${kind}`) };
    });
  }
});
