/** IM GEWÖHNLICHEN EDITOR (2026-12-20): der Weg zum Kazanie — beschreiben, ordnen, veröffentlichen — neben dem Text oder dem Wygłoszenie. */

import { useT } from '../../core/i18n';
import type { OpenLibrary } from '../../library/library';
import { ids } from '../../library/libraryKinds';
import type { Entry, LibraryStore } from '../../library/libraryStore';
import { sermonPath, sermonsPath } from './modes';
import { uncheckedIn } from './publish';
import { audienceLabel, isSermon, kindLabel, sermonOf } from './sermonModel';

export function SermonBox({ store, library, entry }: { store: LibraryStore; library: OpenLibrary; entry: Entry }) {
  const t = useT();
  const text = entry.kind === 'text' ? entry : ids(entry.data, 'texts').map((id) => store.own(id)).find((e) => e !== undefined);
  if (text === undefined) return null;
  const at = (mode: 'describe' | 'publish') => sermonsPath(library.libraryId, mode, text.id);
  if (!isSermon(text, store)) return library.writes ? <p className="sm-box"><a className="wk-link" href={at('describe')}>{t('sermons.box.make')}</a></p> : null;
  const s = sermonOf(text, store);
  return (
    <section className="lib-box sm-box">
      <h2 className="wk-h2">{t('sermons.box.title')}</h2>
      <p className="lib-meta">{[...s.kinds.map(kindLabel), ...s.audience.map(audienceLabel), ...s.topics].join(' · ') || t('sermons.missing.kinds')}</p>
      {uncheckedIn(s) > 0 && <p><span className="sm-proposal">{t('sermons.proposal.count', { count: uncheckedIn(s) })}</span></p>}
      <p><a className="wk-link" href={sermonPath(library.libraryId, text.id)}>{t('sermonPage.box.open')}</a> · <a className="wk-link" href={at('describe')}>{t('sermons.modes.describe')}</a> · <a className="wk-link" href={at('publish')}>{t('sermons.modes.publish')}</a></p>
    </section>
  );
}
