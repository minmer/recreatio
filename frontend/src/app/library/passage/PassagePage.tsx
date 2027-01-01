/**
 * `#/passage/<id>/<place>[/<words>]` — THE PAGE OF ONE PASSAGE, for everybody the link reaches: exactly from where it is, the words where this reader may
 * read them, and how to find it in one's own copy. It is always the same passage: found by its place, and by its words when the place has moved;
 * where the words were changed it says so. What cannot be opened, for whatever reason, says one and the same (`open.ts`).
 */
import { useEffect, useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { ringHere } from '../../core/ringOf';
import { hashQuery, viewPath, type Address } from '../../routes';
import { timeText } from '../../scriptorium/sermon';
import { later } from '../../ui/later';
import { Loading } from '../../ui/Loading';
import { TexMacrosContext, useTexApi } from '../../ui/tex/Tex';
import { hasTex } from '../../core/tex';
import { useTrial } from '../../core/trials';
import { cite } from '../cite/cite';
import { copyKind } from '../cite/copy';
import { loadLibraries, type LibraryRow } from '../library';
import { newCiteState, type Seg } from '../libraryCite';
import { parseMarkup } from '../libraryMarkup';
import { ids, str, workTitle, type LibEntry } from '../libraryKinds';
import type { LadderProps } from '../fetch/Ladder';
import { storeOf, type Entry } from '../libraryStore';
import { Blocks, countNotes, NoteList, QuoteBody, Segs } from '../markupView';
import { SourceFlow } from '../SourceBlocks';
import { readPassagePath, type MadeAddress, type PassageAddress } from './address';
import { editionsIn, hintsOfEntry, sceneOf, settlePassage, type EditionPages } from './entry';
import { FindIt } from './FindIt';
import { ForVisitors } from './ForVisitors';
import type { Hints } from './hintWords';
import { hintsFor } from './hints';
import { PASSAGE_KIND } from './kinds';
import { locatePassage, type Where } from './locate';
import { openText, ownText, resolvePassage, type OpenText, type Target } from './open';
import { countedHere, placeInCopy } from './place';
import { maySee, setMaySee } from './see';
import { shortened } from '../rights/decide';
import { seeHere } from '../rights/forPassages';
import { Share } from './Share';
import './passage.css';

const Edit = later(() => import('./EditHints').then((m) => m.EditHints));
setMaySee(seeHere);
const OF_THE_BOOK = new Set(['bible', 'numbered', 'aquinas', 'decimal', 'sections']);

export function PassagePage({ address }: { address: Address }) {
  const t = useT();
  const key = `${address.slug ?? ''}/${address.tail.join('/')}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const asked = useMemo(() => readPassagePath(address.slug, address.tail, hashQuery().get('in')), [key]);
  const [round, setRound] = useState(0);
  const [got, setGot] = useState<Awaited<ReturnType<typeof resolvePassage>> | null>(null);
  useEffect(() => {
    let alive = true;
    setGot(null);
    if (asked === null) { setGot({ state: 'closed' }); return undefined; }
    void resolvePassage(asked).then((r) => { if (alive) setGot(r); }, () => { if (alive) setGot({ state: 'closed' }); });
    return () => { alive = false; };
  }, [asked, round]);

  if (got === null) return <Loading label={t('passage.loading')} />;
  if (got.state !== 'found' && got.state === 'offline') return <Told title={t('passage.offline.title')} says={t('passage.offline.says')} again={() => setRound((n) => n + 1)} />;
  if (got.state !== 'found' || asked === null) return <Told title={t('passage.closed.title')} says={t('passage.closed.says')} />;
  return <Passage key={`${got.target.entry.id}-${round}`} asked={asked} target={got.target} />;
}

function Told({ title, says, again }: { title: string; says: string; again?: () => void }) {
  const t = useT();
  return (
    <div className="psg-page" data-passage-told="">
      <h1 className="wk-h2">{title}</h1>
      <p>{says}</p>
      {again !== undefined && <p><button type="button" className="wk-btn" onClick={again}>{t('passage.again')}</button></p>}
    </div>
  );
}

/** The passage in other editions: from the open libraries, and from websites when this reader taps for it. */
const Ladder = later(() => import('../fetch/Ladder').then((m) => m.Ladder));
const NOT_SHOWN: readonly string[] = [];

interface Shown { readonly where: Where; readonly hints: Hints | null; readonly place: string; readonly counted: boolean; readonly text: OpenText | null }
/** What is found in an open text: where it stands, what helps to find it, how it is cited. */
function lookInto(target: Target, copy: OpenText['copy'], place: string, whole: boolean, look: Target['store']): Omit<Shown, 'text'> {
  const where = locatePassage(copy, { place, first: target.first, last: target.last });
  if (!('blocks' in where)) return { where, hints: null, place: target.place, counted: false };
  const kind = target.work === undefined ? undefined : copyKind(target.work, look), blocks = where.blocks;
  const said = where.state === 'here' && OF_THE_BOOK.has(copy.scheme) && place !== '' ? place : placeInCopy(copy, blocks[0]!, blocks[blocks.length - 1]!, kind) || target.place;
  return { where, hints: where.found === null || !whole ? null : hintsFor(copy, where.found), place: said, counted: (kind === 'ebook' || kind === 'web') && /\bak\./u.test(said) && !/\bak\./u.test(copy.blocks[blocks[0]!]?.loc ?? '') };
}

function Passage({ asked, target }: { asked: PassageAddress; target: Target }) {
  const t = useT();
  const { entry: named, store, work } = target;
  const [entry, setEntry] = useState<LibEntry>(named);
  const trial = useTrial('sources');
  const own = useMemo(() => (work === undefined && (entry.kind === 'text' || entry.kind === 'delivery') ? ownText(entry, target.place) : null), [entry, target, work]);
  const [open, setOpen] = useState<OpenText | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    let alive = true;
    if (own !== null || work === undefined) { setOpen(null); return undefined; }
    void openText(target, (now) => { if (alive) setOpen((was) => (was?.whole === true ? was : now)); }).then((all) => { if (alive) setOpen(all); }, () => { if (alive) setOpen(null); });
    return () => { alive = false; };
  }, [target, own, work]);

  const shown = useMemo((): Shown | null => {
    if (own !== null) return { ...lookInto(target, own.copy, own.place, true, store), text: null };
    if (open === null || open === undefined) return null;
    const now = lookInto(target, open.copy, open.place, open.whole, store);
    /* only a part is here: it may stand elsewhere */
    return now.where.state === 'here' || open.whole ? { ...now, text: open } : null;
  }, [own, open, target, store]);

  const blocks = shown !== null && 'blocks' in shown.where ? shown.where.blocks : [];
  const stored = entry.kind === PASSAGE_KIND ? hintsOfEntry(entry.data) : null;
  const time = own === null || blocks.length === 0 ? null : own.times[blocks[0]!] ?? null;
  const place = own !== null ? (entry.kind === 'delivery' ? (time === null ? '' : timeText(time)) : '') : shown?.place || target.place;
  const footnote = useMemo((): Seg[] => cite('notes', entry.kind === PASSAGE_KIND ? work : entry, entry.kind === 'quote' && str(entry.data, 'locator') !== '' ? '' : place, store, newCiteState(), { own: true }), [entry, work, place, store]);
  const hints: Hints = { ...(shown?.hints ?? {}), ...(stored ?? {}), ...(shown?.hints?.page === undefined ? {} : { page: shown.hints.page }) };
  const helps = own === null && (hints.first !== undefined || hints.chapter !== undefined || hints.percent !== undefined);
  const copy = shown?.text?.copy, chapters = copy === undefined ? [] : [...new Set(blocks.flatMap((i) => copy.parts[copy.partOf[i] ?? -1]?.key ?? []))];
  const visitor = ringHere() === null, opened = shown !== null && blocks.length > 0, touched = chapters.join('\n');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const seen = useMemo(() => maySee({ work: shown?.text?.work ?? work ?? entry, opened, visitor, homes: shown?.text?.at === undefined ? [store] : [shown.text.at, store], chapters }), [shown, work, entry, opened, visitor, store, touched]);
  /* A quotation longer than a short one: a stranger gets its beginning, unless the source may go to everybody. */
  const begins = useMemo(() => {
    const short = visitor && entry.kind === 'quote' ? shortened(str(entry.data, 'text')) : null;
    return short === null || maySee({ work: work ?? entry, opened: true, visitor, homes: [store], quotation: true }) === 'text' ? null : short;
  }, [visitor, entry, work, store]);
  const made: MadeAddress = { address: asked, narrow: false, pageLeft: false };

  const ring = ringHere(), libraryId = (entry as Entry).libraryId, mayWrite = trial && entry.kind === PASSAGE_KIND && ring !== null;
  const [row, setRow] = useState<LibraryRow | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    if (mayWrite) void loadLibraries('kept').catch(() => loadLibraries()).then(({ libraries }) => { if (alive) setRow(libraries.find((l) => l.libraryId === libraryId && l.writes)); }, () => undefined);
    return () => { alive = false; };
  }, [mayWrite, libraryId]);
  const writes = mayWrite && row !== undefined;
  const save = async (data: LibEntry['data']): Promise<boolean> => {
    if (ring === null || row === undefined) return false;
    try {
      const home = storeOf(ring, row);
      await home.ready();
      setEntry(await home.save({ id: entry.id, kind: entry.kind, ...(entry.key === undefined ? {} : { key: entry.key }), data: settlePassage(data) }));
      return true;
    } catch { return false; }
  };
  const confirm = (edition: EditionPages): Promise<boolean> => {
    const others = (Array.isArray(entry.data.editions) ? entry.data.editions as { name?: unknown }[] : []).filter((e) => e.name !== edition.name);
    return save({ ...entry.data, editions: [...others, { ...edition, page: edition.page ?? undefined }] });
  };
  const ladder = useMemo((): LadderProps | null => {
    if (own !== null || work === undefined || target.place === '') return null;
    if (str(work.data, 'workType') === 'bible') return { place: target.place, psalms: str(work.data, 'psalms'), quoted: workTitle(work.data) };
    const author = ids(work.data, 'authors').map((id) => store.get(id)).find((p) => p !== undefined);
    const at = hints.chapter?.number === undefined ? target.place : `${hints.chapter.volume === undefined ? '' : `t. ${hints.chapter.volume}, `}rozdz. ${hints.chapter.number}`; // i18n-ignore — a place, as places are written
    return { place: at, work: { title: str(work.data, 'title'), author: author === undefined ? '' : str(author.data, 'surname'), first: hints.first ?? '', last: hints.last ?? '' } };
  }, [own, work, target.place, store, hints.chapter, hints.first, hints.last]);
  if (seen === 'nothing') return <Told title={t('passage.closed.title')} says={t('passage.closed.says')} />;
  const waiting = own === null && work !== undefined && shown === null && open !== null;
  return (
    <article className="psg-page" data-passage={entry.id} data-passage-state={shown?.where.state ?? 'far'} aria-busy={own === null && work !== undefined && open !== null && open?.whole !== true}>
      <header className="psg-box">
        <h1 className="wk-h2" data-passage-title=""><Segs segs={footnote} /></h1>
        {shown?.counted === true && <p className="psg-quiet">{countedHere()}</p>}
      </header>
      {waiting && <Loading lines={3} label={t('passage.loading')} />}
      {shown !== null && <Notice where={shown.where} />}
      {seen !== 'hints' && seen !== 'link' && blocks.length > 0 && (
        <section className="psg-box" data-passage-words="">
          <h2 className="lib-box-h">{t('passage.here')}</h2>
          {own !== null ? <OwnWords look={store} markup={own.markup} blocks={blocks} kind={entry.kind} /> : <Words text={shown!.text!} blocks={seen === 'short' ? blocks.slice(0, 1) : blocks} />}
          {seen === 'short' && blocks.length > 1 && <p className="psg-quiet">{t('passage.text.short')}</p>}
          {ring !== null && shown?.text?.at !== undefined && <p className="psg-noprint"><a className="wk-link" href={viewPath('library', shown.text.at.libraryId, shown.text.work.id, 'tekst', ...(place === '' ? [] : [place]))}>{t('passage.openText')}</a></p>}
        </section>
      )}
      {seen === 'hints' && blocks.length > 0 && <p className="psg-quiet" data-passage-kept="">{t('passage.text.kept')}</p>}
      {trial && ring !== null && blocks.length > 0 && shown?.text != null && <ForVisitors text={shown.text} chapters={chapters} />}
      {own === null && !waiting && shown === null && blocks.length === 0 && entry.kind !== 'quote' && <p className="psg-quiet" data-passage-away="">{t('passage.text.away')}{!helps && <> {t('passage.text.next')}</>}</p>}
      {(blocks.length === 0 || seen === 'hints') && entry.kind === 'quote' && !waiting && seen !== 'link' && <blockquote className="psg-words" data-passage-words=""><QuoteBody text={begins ?? str(entry.data, 'text')} /></blockquote>}
      {begins !== null && (blocks.length === 0 || seen === 'hints') && <p className="wk-note" data-passage-begins="">{t('passage.text.begins')}</p>}
      {helps && seen !== 'link' && <FindIt hints={hints} work={work?.id ?? entry.id} scene={sceneOf(entry.data)} editions={editionsIn(entry.data)} {...(writes ? { onConfirm: confirm } : {})} />}
      {seen !== 'link' && ladder !== null && <Ladder {...ladder} shown={blocks.length > 0 && work !== undefined ? [work.id] : NOT_SHOWN} />}
      {writes && !editing && <p className="psg-noprint"><button type="button" className="wk-btn wk-btn-quiet" onClick={() => setEditing(true)} data-passage-edit="">{t('passage.edit.open')}</button></p>}
      {writes && editing && <Edit store={store} entry={entry} onSave={save} onClose={() => setEditing(false)} />}
      <Share made={made} footnote={footnote} title={t('passage.share.title')} page />
    </article>
  );
}

function Notice({ where }: { where: Where }) {
  const t = useT();
  const said = 'blocks' in where ? [where.state === 'here' ? '' : t(`passage.${where.state}`), where.wholeVerse ? t('passage.wholeVerse') : ''] : [t(`passage.${where.state}`)];
  return <>{said.filter((x) => x !== '').map((x) => <p key={x} className="wk-note" data-passage-notice="">{x}</p>)}</>;
}

function Words({ text, blocks }: { text: OpenText; blocks: readonly number[] }) {
  const tex = useMemo(() => blocks.some((i) => hasTex(text.copy.blocks[i]?.text ?? '')), [text, blocks]);
  useTexApi(tex);
  return <TexMacrosContext.Provider value={text.copy.edition.macros ?? {}}><div className="psg-words src-flow"><SourceFlow blocks={text.copy.blocks} shown={blocks} prefix="psg-" /></div></TexMacrosContext.Provider>;
}

function OwnWords({ look, markup, blocks, kind }: { look: Target['store']; markup: readonly string[]; blocks: readonly number[]; kind: string }) {
  const tree = useMemo(() => (kind === 'delivery' ? null : parseMarkup(blocks.map((i) => markup[i] ?? '').join('\n\n'))), [markup, blocks, kind]);
  const notes = useMemo(() => countNotes(tree === null ? [] : [tree], look), [tree, look]);
  return tree === null
    ? <div className="psg-words">{blocks.map((i) => <p key={i}>{markup[i]}</p>)}</div>
    : <div className="psg-words cg-markup"><Blocks blocks={tree} look={look} notes={notes} prefix="psg-" /><NoteList notes={notes} prefix="psg-" /></div>;
}
