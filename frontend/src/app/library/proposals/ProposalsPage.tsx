/**
 * "WHAT COULD BE PUT IN ORDER" — `#/workspace/library/propozycje`, for whoever leads the group of a library. Nothing is opened before somebody presses the
 * button, and nothing is written at any time (`model.ts`): an answer is a note on this device. It stands beside the Library and not in it, so that not even
 * the ordinary opening of a collection (its copy for the assistant, the index of a world) starts from here.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { loadAreas, type AreaRow } from '../../areas/area';
import { useT } from '../../core/i18n';
import type { Me } from '../../core/me';
import { saveBlob } from '../../core/platform';
import { whoNow } from '../../core/session';
import { viewPath } from '../../routes';
import { Loading } from '../../ui/Loading';
import { loadLibraries, openLibraries, type OpenLibrary } from '../library';
import { hitHref } from '../refLabels';
import type { Hit } from '../refIndex';
import type { LibraryStore } from '../libraryStore';
import { answersIn, asJson, asText, type FileFrom } from './file';
import { ANSWERS, keepMarks, readMarks, withMark, type Answer, type Marks } from './marks';
import type { GroupId, Member, Proposal, Shelf } from './model';
import { leadsIt, openShelf } from './open';
import { lookThrough, type Found } from './run';
import { PARTS, saysOf, titleOf, wayWords } from './words';
import './proposals.css';

const FIRST = 20, MEMBERS = 5;
type Show = 'all' | 'none' | Answer;
type Now = { readonly at: 'rest' | 'done' | 'stopped' } | { readonly at: 'opening'; readonly n: number; readonly of: number } | { readonly at: 'looking'; readonly group: GroupId; readonly n: number; readonly of: number };

export function ProposalsPage({ me }: { readonly me: Me }) {
  const t = useT(), account = whoNow()?.accountId ?? '';
  const [rows, setRows] = useState<{ readonly libraries: readonly OpenLibrary[]; readonly areas: readonly AreaRow[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState<Now>({ at: 'rest' });
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [found, setFound] = useState<readonly Found[]>([]);
  const [marks, setMarks] = useState<Marks>(() => readMarks(account));
  const [full, setFull] = useState(false);
  const [show, setShow] = useState<Show>('all');
  const [took, setTook] = useState<number | null | undefined>(undefined);
  const stop = useRef(true);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [{ libraries }, { areas }] = await Promise.all([loadLibraries(), loadAreas()]);
        const open = await openLibraries(me.ring, libraries);
        if (alive) setRows({ libraries: open, areas });
      } catch { if (alive) setFailed(true); }
    })();
    return () => { alive = false; stop.current = true; };
  }, [me.ring]);

  const run = async () => {
    if (rows === null) return;
    /* its own word for "stop": a second run must not wake the first one up again */
    const mine = { current: false };
    stop.current = false;
    const stopped = () => mine.current || (mine.current = stop.current);
    setFound([]);
    setShelf(null);
    let since = 0;
    /* a number that changes sixty times a second helps nobody */
    const tell = (next: Now) => { if (stopped() || performance.now() - since < 150) return; since = performance.now(); setNow(next); };
    setNow({ at: 'opening', n: 0, of: rows.libraries.length });
    const all = await openShelf(me.ring, rows.libraries, rows.areas, stopped, (n, of) => tell({ at: 'opening', n, of }));
    if (!stopped()) {
      setShelf(all);
      await lookThrough(all, stopped, (one) => setFound((was) => (was.some((f) => f.group === one.group) ? was.map((f) => (f.group === one.group ? one : f)) : [...was, one])), (group, n, of) => tell({ at: 'looking', group, n, of }));
    }
    setNow({ at: mine.current ? 'stopped' : 'done' });
  };

  const put = (next: Marks) => { setMarks(next); setFull(!keepMarks(account, next)); };
  const home = useMemo(() => new Map(shelf?.collections.map((c) => [c.id, c]) ?? []), [shelf]);
  const file = (): FileFrom => ({ found, marks, nameOf: (id) => home.get(id)?.name ?? '', leads: (id) => home.get(id)?.leads === true, closed: shelf?.closed ?? [], made: new Date() });
  const save = (kind: 'json' | 'txt') => saveBlob(new Blob([kind === 'json' ? asJson(file()) : asText(file())], { type: kind === 'json' ? 'application/json' : 'text/plain;charset=utf-8' }), `${t('proposals.file.name')}-${new Date().toISOString().slice(0, 10)}.${kind}`);
  const bring = async (one: File | undefined) => { if (one === undefined) return; const got = answersIn(await one.text()); setTook(got === null ? null : Object.keys(got).length); if (got !== null) put({ ...marks, ...got }); };

  if (failed) return <p className="wk-error">{t('proposals.failed')}</p>;
  if (rows === null) return <Loading label={t('common.loading')} />;
  const leads = rows.libraries.some((l) => leadsIt(l, rows.areas)), busy = now.at === 'opening' || now.at === 'looking', ideas = found.flatMap((f) => (f.group === 'stays' ? [] : f.list));
  return (
    <div className="ui-page prp" data-proposals={now.at}>
      <p><a className="wk-link" href={viewPath('library')}>← {t('library.view.allLibraries')}</a></p>
      <h1 className="wk-h1">{t('proposals.title')}</h1>
      <p className="wk-lede">{t('proposals.lead')}</p>
      <p className="wk-note">{t('proposals.eyes')}</p>
      {!leads ? <p className="wk-empty" data-proposals-none="">{t('proposals.noneLed')}</p> : <>
        <div className="wk-actions">
          {busy ? <button type="button" className="wk-btn wk-btn-quiet" data-proposals-stop="" onClick={() => { stop.current = true; }}>{t('proposals.stop')}</button>
            : <button type="button" className={now.at === 'rest' ? 'wk-btn' : 'wk-btn wk-btn-quiet'} data-proposals-start="" onClick={() => { void run(); }}>{t(now.at === 'rest' ? 'proposals.start' : 'proposals.again')}</button>}
          <span role="status" data-proposals-says="">{now.at === 'opening' ? t('proposals.opening', { n: now.n, of: now.of }) : now.at === 'looking' ? t(now.of === 0 ? 'proposals.looking' : 'proposals.lookingAt', { group: t(`proposals.group.${now.group}.title`), n: now.n, of: now.of })
            : now.at === 'stopped' ? t('proposals.stopped') : now.at === 'done' ? t('proposals.ready', { count: ideas.length }) : ''}</span>
        </div>
        {shelf !== null && shelf.closed.length > 0 && <p className="wk-note">{t('proposals.closed', { names: shelf.closed.join(', ') })}</p>}
      </>}
      {ideas.length > 0 && <>
        <p className="prp-quiet">{t('proposals.answer.says')}</p>
        <div className="prp-filter" role="group" aria-label={t('proposals.show')}>
          {(['all', 'none', ...ANSWERS] as const).map((x) => <button key={x} type="button" className="prp-chip" aria-pressed={show === x} data-proposals-show={x} onClick={() => setShow(x)}>{t(`proposals.answer.${x}`)}</button>)}
        </div>
      </>}
      {full && <p className="wk-note">{t('proposals.answer.full')}</p>}
      {shelf !== null && found.map((f) => <Group key={f.group} found={f} shelf={shelf} marks={marks} show={show} onMark={(id, a) => put(withMark(marks, id, a))} />)}
      {found.length > 0 && !busy && (
        <section className="wk-box" aria-labelledby="prp-file">
          <h2 className="wk-h2" id="prp-file">{t('proposals.file.title')}</h2>
          <p>{t('proposals.file.says')}</p>
          <div className="wk-actions">
            <button type="button" className="wk-btn wk-btn-quiet" data-proposals-json="" onClick={() => { void save('json'); }}>{t('proposals.file.json')}</button>
            <button type="button" className="wk-btn wk-btn-quiet" data-proposals-text="" onClick={() => { void save('txt'); }}>{t('proposals.file.text')}</button>
          </div>
          <label className="wk-field"><span>{t('proposals.file.back')}</span><input type="file" accept=".json,application/json" data-proposals-back="" onChange={(e) => { const one = e.target.files?.[0]; e.target.value = ''; void bring(one); }} /></label>
          {took !== undefined && <p role="status" data-proposals-took={took ?? 'wrong'}>{took === null ? t('proposals.file.wrong') : t('proposals.file.took', { count: took })}</p>}
          {Object.keys(marks).length > 0 && <p><button type="button" className="wk-link-btn" data-proposals-forget="" onClick={() => put({})}>{t('proposals.answer.forget')}</button></p>}
        </section>
      )}
    </div>
  );
}

function Group({ found, shelf, marks, show, onMark }: { readonly found: Found; readonly shelf: Shelf; readonly marks: Marks; readonly show: Show; readonly onMark: (id: string, answer: Answer | null) => void }) {
  const t = useT(), [most, setMost] = useState(FIRST), stays = found.group === 'stays';
  const list = stays || show === 'all' ? found.list : found.list.filter((p) => (show === 'none' ? marks[p.id] === undefined : marks[p.id] === show));
  return (
    <section aria-labelledby={`prp-${found.group}`} data-proposals-group={found.group} data-proposals-count={found.list.length}>
      <h2 className="wk-h2" id={`prp-${found.group}`}>{t(`proposals.group.${found.group}.title`)}{!stays && <> <span className="lib-count">{found.list.length}</span></>}</h2>
      <p className="prp-quiet">{t(`proposals.group.${found.group}.says`)}</p>
      {!found.whole && <p className="wk-note">{t('proposals.partly')}</p>}
      {found.later === true && <p className="wk-note" role="status">{t('proposals.similarLater')}</p>}
      {list.length === 0 && found.later !== true && <p className="wk-empty">{t(found.list.length === 0 ? 'proposals.nothing' : 'proposals.nothingLeft')}</p>}
      <ul className="prp-list">{list.slice(0, most).map((p) => <Idea key={p.id} p={p} shelf={shelf} mark={marks[p.id] ?? null} onMark={onMark} />)}</ul>
      {list.length > most && <p><button type="button" className="wk-link-btn" data-proposals-more="" onClick={() => setMost(most + 50)}>{t('proposals.more', { count: list.length - most })}</button></p>}
    </section>
  );
}

function Idea({ p, shelf, mark, onMark }: { readonly p: Proposal; readonly shelf: Shelf; readonly mark: Answer | null; readonly onMark: (id: string, answer: Answer | null) => void }) {
  const t = useT(), [most, setMost] = useState(MEMBERS), says = saysOf(p);
  return (
    <li data-proposal={p.kind} data-proposal-id={p.id}>
      <h3>{titleOf(p)}{!p.sure && <span className="prp-quiet"> ({t('proposals.guess')})</span>}</h3>
      {says !== '' && <p className="prp-quiet">{says}</p>}
      {p.members.length > 0 && <ul className="prp-members" aria-label={t('proposals.members')}>{p.members.slice(0, most).map((m) => <One key={m.id} m={m} shelf={shelf} />)}</ul>}
      {p.members.length > most && <p><button type="button" className="wk-link-btn" onClick={() => setMost(most + 50)}>{t('proposals.more', { count: p.members.length - most })}</button></p>}
      {p.ways.length > 0 && <>
        <details>
          <summary>{t('proposals.ways')}</summary>
          {p.ways.map((way) => { const x = wayWords(way, p); return <div key={way} className="prp-way" data-proposal-way={way}><strong>{x.name}</strong><dl>{PARTS.map((part) => <Part key={part} name={t(`proposals.part.${part}`)} says={x[part]} />)}</dl></div>; })}
        </details>
        <div className="prp-answer" role="group" aria-label={t('proposals.answer.label')}>
          {ANSWERS.map((a) => <button key={a} type="button" className="prp-chip" aria-pressed={mark === a} data-proposal-answer={a} onClick={() => onMark(p.id, mark === a ? null : a)}>{t(`proposals.answer.${a}`)}</button>)}
        </div>
      </>}
    </li>
  );
}
const Part = ({ name, says }: { readonly name: string; readonly says: string }) => <><dt>{name}</dt><dd>{says}</dd></>;

function One({ m, shelf }: { readonly m: Member; readonly shelf: Shelf }) {
  const t = useT(), home = shelf.homeOf(m.id), entry = shelf.get(m.id) as Hit<LibraryStore>['from'] | undefined;
  const more = [m.place, m.words === undefined ? '' : `“${m.words}”`, home?.name, m.count === undefined || m.count === 0 ? '' : String(m.count), home?.leads === false ? t('proposals.theirs') : ''].filter((x) => x !== undefined && x !== '').join(' · '); // i18n-ignore
  return <li>{entry === undefined || home === undefined ? m.title : <a href={hitHref(entry, home.store as LibraryStore)}>{m.title}</a>} <span className="prp-quiet">{more}</span></li>;
}
export default ProposalsPage;
