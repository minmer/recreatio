/**
 * A PASSAGE FROM INSIDE THE APP — its address and its footnote, how others find it in their copy, and keeping that for them as an entry of its own
 * (`kinds.ts`). Everything is computed from the text that lies open here; what is kept are numbers and a handful of words.
 */
import { useEffect, useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { ringHere } from '../../core/ringOf';
import { WorkspaceError } from '../../core/session';
import { Loading } from '../../ui/Loading';
import { Modal } from '../../ui/Modal';
import { cite } from '../cite/cite';
import { copyKind, placeFor } from '../cite/copy';
import { libraryKindOf, loadLibraries, openLibraries, type OpenLibrary } from '../library';
import { newCiteState } from '../libraryCite';
import { str, type LibEntry, type Lookup } from '../libraryKinds';
import { LibraryStore, loadedStores, storeOf } from '../libraryStore';
import { passagePath } from './address';
import { dataOfHints, settlePassage } from './entry';
import { FindIt } from './FindIt';
import type { Hints } from './hintWords';
import { findInCopy, hintsFor } from './hints';
import { PASSAGE_KIND } from './kinds';
import { locatePassage } from './locate';
import { addressHere, homeOf, publicLibrary } from './made';
import { openText } from './open';
import { placeInCopy } from './place';
import { Share } from './Share';
import { formsIn } from './stream';

interface Known { readonly hints: Hints | null; readonly place: string; readonly counted: string }

export function PassageWindow({ look, work, locator, text, onClose }: { look: Lookup; work: LibEntry; locator: string; text: string; onClose: () => void }) {
  const t = useT();
  const [known, setKnown] = useState<Known | null>(null);
  const words = useMemo(() => { const f = formsIn(text); return { first: f.slice(0, 6), last: f.length > 6 ? f.slice(-6) : [] }; }, [text]);
  useEffect(() => {
    let alive = true;
    const home = loadedStores().find((s) => s.own(work.id) !== undefined) ?? (look instanceof LibraryStore ? look : loadedStores()[0]);
    const none: Known = { hints: null, place: locator, counted: '' };
    if (home === undefined) { setKnown(none); return undefined; }
    void openText({ entry: work, store: home, work, place: locator, ...words }, () => undefined).then((open) => {
      if (!alive) return;
      if (open === null) { setKnown(none); return; }
      const at = locatePassage(open.copy, { place: open.place, ...words }), blocks = at.state === 'here' || at.state === 'moved' ? at.blocks : [];
      const found = findInCopy(open.copy, text, blocks[0]) ?? (at.state === 'here' ? at.found : null);
      if (found === null) { setKnown(none); return; }
      const a = found.stream[found.from]!.block, b = found.stream[found.to]!.block;
      setKnown({ hints: hintsFor(open.copy, found), place: placeInCopy(open.copy, a, b, copyKind(work, look)), counted: placeInCopy(open.copy, a, b, 'ebook') });
    }, () => { if (alive) setKnown(none); });
    return () => { alive = false; };
  }, [look, work, locator, text, words]);

  const made = useMemo(() => (known === null ? null : addressHere(work, locator || known.counted, words.first.join(' '), words.last.join(' '))), [known, work, locator, words]);
  /* the place as the text says it, without what belongs to a device */
  const place = placeFor(work, locator || known?.place || '', look), exact = known === null || known.place === '' ? place : known.place;
  const footnote = useMemo(() => cite('notes', work, exact, look, newCiteState(), { own: true }), [work, exact, look]);
  return (
    <Modal title={t('passage.share.open')} onClose={onClose}>
      {made === null || known === null ? <Loading lines={4} label={t('passage.loading')} /> : (
        <div className="psg-box" data-passage-window="">
          <Share made={made} footnote={footnote} title={t('passage.share.title')} />
          {known.hints !== null && (
            <>
              <FindIt hints={known.hints} work={made.address.id} />
              <Keep work={work} to={made.address.id} locator={made.pageLeft ? made.address.place : exact} hints={known.hints} lang={str(work.data, 'language')} />
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

function Keep({ work, to, locator, hints, lang }: { work: LibEntry; to: string; locator: string; hints: Hints; lang: string }) {
  const t = useT();
  const [rows, setRows] = useState<readonly OpenLibrary[] | null>(null), [target, setTarget] = useState(''), [scene, setScene] = useState(''), [state, setState] = useState<{ busy?: boolean; error?: string; id?: string }>({});
  useEffect(() => {
    let alive = true;
    const ring = ringHere();
    if (ring === null) { setRows([]); return undefined; }
    /* this device may hold no list yet */
    void loadLibraries('kept').catch(() => loadLibraries()).then(({ libraries }) => openLibraries(ring, libraries)).then((all) => {
      if (!alive) return;
      const mine = all.filter((l) => l.writes && libraryKindOf(l) === 'books'), home = homeOf(to) ?? homeOf(work.id);
      setRows(mine);
      setTarget((mine.find((l) => l.libraryId === home) ?? mine[0])?.libraryId ?? '');
    }, () => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [to, work.id]);
  const save = async (): Promise<void> => {
    const ring = ringHere(), row = rows?.find((l) => l.libraryId === target);
    if (ring === null || row === undefined) return;
    setState({ busy: true });
    try {
      const store = storeOf(ring, row);
      await store.ready();
      const saved = await store.save({ kind: PASSAGE_KIND, data: settlePassage(dataOfHints(hints, { work: to, ...(locator === '' ? {} : { locator }), ...(scene.trim() === '' ? {} : { scene: scene.trim() }), ...(lang === '' ? {} : { lang }) })) });
      setState({ id: saved.id });
    } catch (e) { setState({ error: e instanceof WorkspaceError ? e.message : t('common.failed') }); }
  };
  if (rows === null) return null;
  if (rows.length === 0) return <p className="psg-quiet">{t('passage.save.nowhere')}</p>;
  return (
    <form className="psg-box psg-noprint" data-passage-keep="" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <h2 className="wk-h2">{t('passage.save.open')}</h2>
      <p className="psg-quiet">{t('passage.save.says')}</p>
      <label className="wk-field"><span>{t('passage.find.scene')}</span><textarea className="wk-input" rows={2} maxLength={400} value={scene} onChange={(e) => setScene(e.target.value)} /></label>
      <label className="wk-field"><span>{t('passage.save.where')}</span>
        <select className="wk-input" value={target} onChange={(e) => setTarget(e.target.value)}>{rows.map((l) => <option key={l.libraryId} value={l.libraryId}>{l.name}{publicLibrary(l.libraryId) ? t('passage.save.publicMark') : ''}</option>)}</select>
      </label>
      {state.error !== undefined && <p className="wk-error">{state.error}</p>}
      {state.id === undefined
        ? <div className="wk-actions"><button type="submit" className="wk-btn" disabled={state.busy === true}>{t('passage.save.do')}</button></div>
        : <p>{t('passage.save.done')}. <a className="wk-link" href={passagePath({ id: state.id, place: '', first: [], last: [], ...(publicLibrary(target) ? { in: target } : {}) })} data-passage-saved="">{t('passage.save.see')}</a></p>}
    </form>
  );
}
