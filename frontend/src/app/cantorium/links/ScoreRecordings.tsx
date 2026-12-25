/**
 * 2026-12-25 — "RECORDINGS IN THE CANTORIUM" ON A SCORE'S PAGE (documentation/CANTORIUM.md "Links between the parts"). The Library
 * stores no link back: the sessions that recorded against this score work are found in the studios this account may read
 * (`store/refs.ts` `recordingsOf`), each with its tracks and takes, whether it recorded against the score file that is current now,
 * and a link into the session. Loaded lazily by the Library's editor (`library/LibraryEditor.tsx`), so the Library's bundle does
 * not carry the Cantorium; an old service without studios, or none readable, shows nothing.
 */

import { useEffect, useState } from 'react';
import { useT } from '../../core/i18n';
import { useMe, useWho } from '../../core/me';
import { viewPath } from '../../routes';
import { recordingsOf, onCurrentScore, type StudioRef } from '../store/refs';
import { readableStudios, studioStore } from '../store/studio';

export default function ScoreRecordings({ entryId, current }: {
  entryId: string;
  /** The score's current file (the item marked current, else the last MusicXML), or null when it has none. */
  current: { readonly fileId: string } | null;
}) {
  const t = useT();
  const me = useMe(useWho());
  const [refs, setRefs] = useState<readonly StudioRef[] | null>(null);

  useEffect(() => {
    if (me === null || me === undefined) return undefined;
    let alive = true;
    void (async () => {
      try {
        const rows = await readableStudios(me.ring);
        const stores = rows.map((row) => studioStore(me.ring, row));
        await Promise.all(stores.map((s) => s.sync().catch(() => undefined)));
        if (alive) setRefs(recordingsOf(stores, entryId));
      } catch {
        if (alive) setRefs([]);
      }
    })();
    return () => { alive = false; };
  }, [me, entryId]);

  if (refs === null || refs.length === 0) return null;
  return (
    <section className="lib-music" data-cantorium-recordings="">
      <h2 className="lib-box-h">{t('cantoriumLinks.title')}<span className="lib-count"> {refs.length}</span></h2>
      <ol className="lib-music-list">
        {refs.map((ref) => (
          <li key={`${ref.libraryId}/${ref.session}`} className="lib-music-row">
            <div className="lib-music-line">
              <a className="lib-music-label" href={viewPath('cantorium', ref.libraryId, ref.session, 'nagrywanie')}>{ref.title || t('cantoriumLinks.untitled')}</a>
              {(ref.work !== undefined || ref.number !== undefined) && <span className="lib-music-name">{[ref.work, ref.number].filter(Boolean).join(' · ')}</span>}
              <span className="lib-music-name">{t('cantoriumLinks.counts', { tracks: ref.tracks, takes: ref.takes })}</span>
              {current !== null && (onCurrentScore(ref, current)
                ? <span className="lib-badge">{t('cantoriumLinks.onCurrent')}</span>
                : <span className="lib-badge">{ref.version === undefined ? t('cantoriumLinks.onOlder') : t('cantoriumLinks.onVersion', { version: ref.version })}</span>)}
              {ref.published.length > 0 && <span className="lib-music-name">{t('cantoriumLinks.published', { count: ref.published.length })}</span>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
