/**
 * 2026-12-28 (documentation/MUSIC.md, „Shown and shared") — A PIECE OR A SCORE OF THE LIBRARY ON THE SCREEN: the same three buttons as every text, its own screen
 * address (`…/<entry>/ekran`), and on the page of a score whether it may be shown to people one invites (`library_live`, kept by the service alone).
 */
import { useEffect, useMemo, useState } from 'react';

import { useT } from '../../../core/i18n';
import type { Me } from '../../../core/me';
import { viewPath } from '../../../routes';
import { Switch } from '../../../ui/Switch';
import type { OpenLibrary } from '../../library';
import { itemsOf, str, type LibEntry } from '../../libraryKinds';
import { loadedStores, type Entry, type LibraryStore } from '../../libraryStore';
import { roomOfStore, storeById } from '../rooms';
import { LIVE_DEVICES } from '../schema';
import { grantLive, liveIn } from './share';
import { ShowActions } from './ShowActions';
import { ShowScreen } from './ShowScreen';
import { sheetsOf, shownOf, sourceOfWork } from './sheets';
import { useOwnBook } from './ownSheets';
import { partOf, type ShowSource } from './source';

const everything = (): LibEntry[] => loadedStores().flatMap((s) => [...s.all()]);
const wordsOf = (e: LibEntry) => {
  const home = storeById((e as Entry).libraryId), one = home === undefined ? null : partOf(str(e.data, 'id'), roomOfStore(home).room.index);
  return one === null ? null : { part: one.part, editions: one.editions, language: one.resource.language };
};
const sourceFor = (entry: LibEntry, store: LibraryStore): ShowSource => sourceOfWork(entry, store.libraryId, everything(), store, wordsOf);
/** Is there anything to show: words, or a page of sheet music. */
const something = (s: ShowSource): boolean => s.doc.parts.some((p) => p.steps.length > 0) || shownOf(sheetsOf(s.music ?? [], everything())).length > 0;

export function WorkActions({ me, entry, store, library }: { me: Me; entry: Entry; store: LibraryStore; library: OpenLibrary }) {
  const now = loadedStores().map((s) => s.revision).join(' ');
  const source = useMemo(() => sourceFor(entry, store), [entry, store, now]), any = useMemo(() => something(source), [source]);
  return <>
    {any && <ShowActions me={me} store={store} writes={library.writes} href={viewPath('library', library.libraryId, entry.id, 'ekran')} source={() => source} />}
    {str(entry.data, 'workType') === 'score' && itemsOf(entry.data, 'files').length > 0 && <ScoreLive entry={entry} library={library} />}
  </>;
}
export function WorkScreen({ entry, store, library }: { entry: Entry; store: LibraryStore; library: OpenLibrary }) {
  const t = useT(), now = loadedStores().map((s) => s.revision).join(' '), back = viewPath('library', library.libraryId, entry.id);
  const { doc, book } = useOwnBook(useMemo(() => sourceFor(entry, store), [entry, store, now]));
  if (doc === null || (book === null && doc.parts.every((p) => p.steps.length === 0))) return <><p className="wk-note">{t('liturgy.together.nothing')}</p><a href={back}>{t('liturgy.back')}</a></>;
  return <ShowScreen key={book === null ? 'words' : 'both'} doc={doc} book={book} onClose={() => { window.location.hash = back.replace(/^#/, ''); }} />;
}

/** The counterpart of `EditionLive` (OwnHand.tsx) for sheet music. */
function ScoreLive({ entry, library }: { entry: Entry; library: OpenLibrary }) {
  const t = useT();
  const [devices, setDevices] = useState<number | null | undefined>(undefined), [count, setCount] = useState(String(LIVE_DEVICES)), [busy, setBusy] = useState(false), [failed, setFailed] = useState<string | null>(null);
  useEffect(() => { let here = true; liveIn(library.libraryId).then((all) => { if (!here) return; const n = all.get(entry.id.toLowerCase()) ?? null; setDevices(n); if (n !== null) setCount(String(n)); }, () => undefined); return () => { here = false; }; }, [entry.id, library.libraryId]);
  if (devices === undefined || (devices === null && !library.writes)) return null;
  const wanted = Math.round(Number(count)), fits = Number.isFinite(wanted) && wanted >= 1 && wanted <= 500;
  const give = async (n: number | null) => { setBusy(true); setFailed(null); try { await grantLive(library.libraryId, entry.id, n); setDevices(n); } catch (e) { setFailed(e instanceof Error ? e.message : t('common.failed')); } finally { setBusy(false); } };
  return (
    <section className="lit-own" data-score-live={devices === null ? 'off' : 'on'}>
      <Switch on={devices !== null} disabled={busy || !library.writes} onChange={(on) => void give(on ? (fits ? wanted : LIVE_DEVICES) : null)} label={t('liturgy.live.score')} note={t('liturgy.live.note')} />
      {devices !== null && <div className="lit-controls">
        <label className="wk-field"><span>{t('liturgy.live.devices')}</span><input type="number" min={1} max={500} value={count} disabled={busy || !library.writes} onChange={(e) => setCount(e.target.value)} /></label>
        {library.writes && <button type="button" className="wk-btn wk-btn-quiet" disabled={busy || !fits || wanted === devices} onClick={() => void give(wanted)}>{t('liturgy.live.save')}</button>}
      </div>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </section>
  );
}
