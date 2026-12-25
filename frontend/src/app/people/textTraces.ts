/**
 * "YOU SPOKE ABOUT THEM IN …" (package 3) — the texts of the Scriptorium that point at this person (joint 2,
 * `library/pointsAt.ts` `textsAbout`), with their newest delivery. Computed from what this tab has open; the stores this
 * account reads but that are not open here are named as missing.
 */

import { t } from '../core/i18n';
import { viewPath } from '../routes';
import { addressOfPerson } from '../core/address';
import { registerTraces } from './traces';

const dayOf = (day: string): Date | null => (/^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T12:00:00`) : null);

const titleOf = (data: Readonly<Record<string, unknown>>): string =>
  (typeof data.title === 'string' && data.title.trim() !== '' ? data.title.trim() : t('people.trace.textUntitled'));

registerTraces({
  id: 'texts',
  load: async (refs) => {
    /* Loaded only when asked: the Library stays out of the window until then. */
    const { textsAbout } = await import('../library/pointsAt');
    const { texts, missing } = textsAbout(refs.map((r) => addressOfPerson(r)));
    return {
      lines: texts.flatMap((x) => {
        const at = dayOf(x.date);
        return at === null ? [] : [{ at, what: t('people.trace.text', { title: titleOf(x.text.data) }), open: viewPath('scriptorium', x.store.libraryId, x.text.id) }];
      }),
      missing: missing.map((s) => s.name || t('people.trace.textStore')),
      openMissing: async () => { const { openStores } = await import('../library/pointsAt'); await openStores(missing); }
    };
  }
});
