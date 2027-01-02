/**
 * THE CHECK OF A SERMON AFTER AN IMPORT (2026-12-28; documentation/SCRIPTORIUM.md "Check") — a stop of the one review queue
 * (`review/ReviewQueue.tsx`), made for one thumb on a phone: subjects, board, places to listen to, what is not from me. What is asked is
 * worked out from what is not answered yet (`checkModel.ts`), so one may stop anywhere and go on there. An answer is one save, with the way
 * back for a moment; "Change" stays in place.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { BoardWorld } from '../../../../cogita/boards/boardWorld';
import { proposedState } from '../../../../cogita/boards/proposal';
import { thingAt } from '../../../../cogita/boards/ui/things';
import { useBoardBase, useSaid, useWritings, storeHolding, type BoardBase } from '../../../../cogita/boards/bases';
import { BoardPlace, type BoardPlaceProps } from '../../../../cogita/boards/ui/BoardPlace';
import { Find, useChange, wordsKey, wordsWrites } from '../../../../cogita/boards/ui/ChangeItem';
import { useT } from '../../../../core/i18n';
import { str, type EntryData, type LibEntry } from '../../../../library/libraryKinds';
import { openedLibraryWrites } from '../../../../library/library';
import type { LibraryStore } from '../../../../library/libraryStore';
import { Icon } from '../../../../ui/icons';
import { Loading } from '../../../../ui/Loading';
import { Segment } from '../../../../ui/Segment';
import { TexText } from '../../../../ui/tex/Tex';
import { timeText } from '../../../sermon';
import { usePageBus } from '../../page/pagePlayer';
import { PlayerBusContext, usePlayerBus, usePlayerNow } from '../../playerBus';
import { SermonPlayer, tracksOf, type OpenFile, type PlayerHandle } from '../../SermonPlayer';
import type { Sermon } from '../../sermonModel';
import type { SermonDesk } from '../../useSermonDesk';
import { readCues, timedWords } from '../cues';
import { heardAmong, transcriptTimes } from '../misheard';
import { boardsOfText, issuesOfText, passagesOf, type SaidPassage } from '../passages';
import { trailTo } from '../walk';
import { boardFits, heardWrites, namedBy, passageWrites, pieceWrites, subjectsFit, subjectsWrites, baseWrites, type Written } from './checkAnswers';
import { CHECK_STEPS, sermonCheck, sheetOf, type CheckStep, type ListenPoint, type MinePoint, type SermonCheck as Asked, type Sheet } from './checkModel';
import { sendWithBack, writtenBases } from './send';
import { afterIt, markOf, markWrites } from './standing';
import './check.css';

type Send = (parts: readonly Written<LibraryStore>[]) => Promise<boolean>;

export default function SermonCheck({ desk, sermon, rest, restLeft, next: onward }: { /** The address of the next stop of the queue. */ next: string | null; desk: SermonDesk; sermon: Sermon; /** What else of this sermon waits (fields of an import, notes): after the four steps. */ rest: ReactNode; restLeft: number }) {
  const t = useT();
  const writings = useWritings();
  const mine = useMemo(() => writings.filter((s) => openedLibraryWrites(s.libraryId)), [writings]);
  const sig = writings.map((s) => s.revision).join();
  const text = useMemo(() => sheetOf(desk.store.get(sermon.id) ?? sermon.text, writings), [desk.store, sermon, writings, sig]); // eslint-disable-line react-hooks/exhaustive-deps
  const deliveries = useMemo(() => sermon.deliveries.map((d) => sheetOf(desk.store.get(d.id) ?? d, writings)), [desk.store, sermon, writings, sig]); // eslint-disable-line react-hooks/exhaustive-deps
  const ids = useMemo(() => [...boardsOfText(text.data).map((b) => b.board), ...issuesOfText(text.data).map((i) => i.issue), ...deliveries.flatMap((d) => passagesOf(d.data).flatMap((p) => [...p.on.map((o) => o.board), ...p.issues.map((i) => i.issue)]))], [text, deliveries]);
  const base = useBoardBase(ids);
  const said = useSaid(writings, base?.world ?? null, base?.moves ?? null);
  const dataOf = useCallback((id: string): EntryData | undefined => base?.lib.entry(id)?.data, [base]);
  const asked = useMemo(() => sermonCheck({ text, deliveries, world: base?.world ?? null, dataOf, moves: base?.moves ?? null, said }), [text, deliveries, base, dataOf, said]);

  /* the player stays the same from place to place, so the browser lets the next one start by itself */
  const [chosen, setChosen] = useState<string | null>(null);
  const entries = useMemo(() => deliveries.map((d): LibEntry => ({ ...d.entry, data: d.data })), [deliveries]);
  const pb = usePageBus(entries, chosen, setChosen);
  const openFile = useMemo<OpenFile>(() => { const id = pb.delivery?.id; const store = id === undefined ? undefined : storeHolding(writings, id); return (ref) => store?.openFile(ref) ?? Promise.resolve(null); }, [writings, pb.delivery?.id]);

  const [open, setOpen] = useState<CheckStep | 'rest' | null>(null);
  const [answered, setAnswered] = useState(false);
  /* only after a tap may a place begin by itself */
  const started = useRef(false);
  const [later, setLater] = useState<ReadonlySet<string>>(new Set());
  const listen = asked.listen.filter((x) => !later.has(x.key));
  const own = asked.mine.filter((x) => !later.has(x.key));
  const leftOf = (s: CheckStep | 'rest'): number => (s === 'rest' ? restLeft : s === 'listen' ? listen.length : s === 'mine' ? own.length : asked.left[s]);
  const steps: readonly (CheckStep | 'rest')[] = restLeft > 0 ? [...CHECK_STEPS, 'rest'] : CHECK_STEPS;
  const next = steps.find((s) => leftOf(s) > 0 && !(base === null && s !== 'listen' && s !== 'rest')) ?? null;
  /* a step that was opened stays until its last answer */
  const step = open !== null && steps.includes(open) && (leftOf(open) > 0 || !answered) ? open : next;
  useEffect(() => { if (step !== 'listen') pb.bus.pause(); }, [step, pb.bus]);
  /* on a phone the question stands at the top of the screen, not below the head of the page */
  const top = useRef<HTMLDivElement>(null);
  const ready = base !== undefined;
  useEffect(() => { if (ready && window.matchMedia('(max-width: 48rem)').matches) top.current?.scrollIntoView({ block: 'start' }); }, [step, ready]);
  const bases = writtenBases();
  /* one line for the last answer, not a message over the buttons of the next one */
  const [back, setBack] = useState<{ readonly run: () => Promise<boolean>; readonly step: CheckStep | 'rest' | null } | null>(null);
  const put = (x: string) => setLater((s) => new Set([...s, x]));
  const on = async (parts: readonly Written<LibraryStore>[]): Promise<boolean> => { const undo = await sendWithBack(parts); if (undo === null) return false; setBack({ run: undo, step }); setAnswered(true); return true; };
  const undo = () => { const last = back; setBack(null); setAnswered(false); setOpen(last?.step ?? null); void last?.run(); };
  const rename = (to: readonly Row[]): Promise<boolean> => {
    const own = to.flatMap((r) => { const key = base == null ? null : wordsKey(base.lib, r.issue); return key === null || r.name.trim() === '' || r.name.trim() === base!.world.issues.get(r.issue)?.name ? [] : [{ id: r.issue, key, words: r.name.trim() }]; });
    const waits = own.filter((x) => proposedState(dataOf(x.id)) !== null);
    return on([...subjectsWrites(text, to, mine, bases, new Map(waits.map((x) => [x.id, { [x.key]: x.words }]))), ...own.filter((x) => !waits.includes(x)).flatMap((x) => wordsWrites(base!, x.id, x.words))]);
  };

  if (base === undefined) return <Loading label={t('common.loading')} />;
  const readOnly = base !== null && !bases.some((s) => s.libraryId === base.lib.libraryId);
  const point = listen[0];
  return (
    <PlayerBusContext.Provider value={pb.bus}>
      <div className="sc" ref={top} data-check-step={step ?? 'done'}>
        <ol className="sc-steps" aria-label={t('sermonCheck.steps')}>
          {steps.map((s) => (
            <li key={s}><button type="button" className="sc-step" aria-current={step === s ? 'step' : undefined} onClick={() => { setAnswered(false); setOpen(s); }} data-check-to={s}>
              <span>{t(`sermonCheck.step.${s}`)}</span>{leftOf(s) === 0 ? <Icon name="check" /> : <b>{leftOf(s)}</b>}
            </button></li>
          ))}
        </ol>
        {back !== null && <p className="sc-saved" role="status"><Icon name="check" /> {t('sermonCheck.saved')} <button type="button" className="wk-link-btn" onClick={undo} data-check-undo="">{t('sermonCheck.undo')}</button></p>}
        {base === null && ids.length > 0 && <p className="wk-note">{t('sermonCheck.noBase')}</p>}
        {readOnly && <p className="wk-note">{t('sermonCheck.readOnly')}</p>}
        {step === null && <p className="sc-done" role="status">{later.size > 0 ? t('sermonCheck.laterLeft', { count: later.size }) : t('sermonCheck.done')}</p>}
        {step === null && onward !== null && <p><a className="wk-btn" href={onward} data-check-next="">{t('sermonCheck.nextSermon')}</a></p>}
        {step === 'subjects' && base !== null && <Subjects asked={asked} base={base} onFits={() => on(subjectsFit(asked, text, mine, bases))} onChange={rename} />}
        {step === 'board' && base !== null && <Board asked={asked} base={base} said={said} delivery={pb.delivery?.id ?? null} sheet={deliveries.find((d) => d.entry.id === pb.delivery?.id)} stores={mine} send={on} onFits={() => on(boardFits(asked, text, deliveries, mine, bases))} />}
        {step === 'listen' && point === undefined && <p className="sc-done">{t('sermonCheck.nothing')}</p>}
        {step === 'listen' && point !== undefined && (
          <Listen key={point.key} point={point} n={asked.listen.indexOf(point) + 1} count={asked.listen.length} sheet={deliveries.find((d) => d.entry.id === point.delivery)!} base={base} dataOf={dataOf} player={pb.player}
            started={started} stores={mine} bases={bases} send={on} onLater={() => { setAnswered(true); put(point.key); }} />
        )}
        {step === 'mine' && base !== null && (own[0] === undefined ? <p className="sc-done">{t('sermonCheck.nothing')}</p>
          : <Mine key={own[0].key} point={own[0]} n={asked.mine.indexOf(own[0]) + 1} count={asked.mine.length} base={base} bases={bases} send={on} onLater={() => { setAnswered(true); put(own[0]!.key); }} />)}
        {step === 'rest' && rest}
        {pb.delivery !== null && tracksOf(pb.delivery.data).length > 0 && (
          <div className={step === 'listen' && point !== undefined ? 'sc-player' : 'sc-player is-away'}>
            <SermonPlayer key={pb.delivery.id} data={pb.delivery.data} player={pb.player} openFile={openFile} onTime={pb.onTime} onPlaying={pb.onPlaying} />
          </div>
        )}
      </div>
    </PlayerBusContext.Provider>
  );
}

/* -- 1 ------------------------------------------------------------------------------------------------------------------------------------- */

interface Row { readonly issue: string; readonly role: 'main' | 'side'; readonly name: string }
function Subjects({ asked, base, onFits, onChange }: { asked: Asked; base: BoardBase; onFits: () => Promise<boolean>; onChange: (to: readonly Row[]) => Promise<boolean> }) {
  const t = useT();
  const { issues } = base.world;
  const name = (id: string): string => issues.get(id)?.name ?? '…';
  const [rows, setRows] = useState<readonly Row[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const not = useMemo(() => (rows ?? []).map((r) => r.issue), [rows]);
  const run = (what: () => Promise<boolean>) => { setBusy(true); void what().finally(() => setBusy(false)); };
  if (rows === null) {
    const list = (role: 'main' | 'side') => asked.issues.filter((i) => i.role === role);
    return (
      <section className="sc-body">
        <h4>{t('sermonCheck.subjects.title')}</h4>
        {asked.issues.length === 0 && <p>{t('sermonCheck.subjects.none')}</p>}
        <ul className="sc-list">{list('main').map((i) => <li key={i.issue}><strong><TexText text={name(i.issue)} /></strong>{i.proposed && <New />}</li>)}</ul>
        {list('side').length > 0 && <><p className="bd-muted">{t('sermonCheck.subjects.side')}</p><ul className="sc-list">{list('side').map((i) => <li key={i.issue}><TexText text={name(i.issue)} />{i.proposed && <New />}</li>)}</ul></>}
        {asked.moreIssues.length > 0 && <p className="bd-muted">{t('sermonCheck.subjects.more', { list: asked.moreIssues.map(name).join(', ') })}</p>}
        <p className="sc-answers">
          <button type="button" className="wk-btn" disabled={busy} onClick={() => run(onFits)} data-check-fits="">{t('sermonCheck.fits')}</button>
          <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => setRows(asked.issues.map((i) => ({ issue: i.issue, role: i.role, name: name(i.issue) })))} data-check-change="">{t('sermonCheck.change')}</button>
        </p>
      </section>
    );
  }
  const set = (i: number, to: Partial<Row>) => setRows(rows.map((r, n) => (n === i ? { ...r, ...to } : r)));
  return (
    <section className="sc-body">
      <h4>{t('sermonCheck.subjects.title')}</h4>
      <ul className="sc-list">{rows.map((r, i) => (
        <li key={r.issue} className="sc-edit">
          <input className="wk-input" value={r.name} onChange={(e) => set(i, { name: e.target.value })} aria-label={t('common.name')} />
          <Segment now={r.role} busy={busy} options={[{ value: 'main', label: t('sermonCheck.subjects.isMain') }, { value: 'side', label: t('sermonCheck.subjects.isSide') }]} onPick={(role) => set(i, { role })} />
          <button type="button" className="wk-icon-btn" onClick={() => setRows(rows.filter((_x, n) => n !== i))} aria-label={t('common.remove')}><Icon name="x" /></button>
        </li>
      ))}</ul>
      {adding ? <Find base={base} not={not} like="" what="issue" busy={busy} onPick={(id) => { setRows([...rows, { issue: id, role: 'side', name: name(id) }]); setAdding(false); }} /> : <p><button type="button" className="wk-link-btn" onClick={() => setAdding(true)}>{t('sermonCheck.subjects.add')}</button></p>}
      <p className="sc-answers">
        <button type="button" className="wk-btn" disabled={busy} onClick={() => run(() => onChange(rows))} data-check-save="">{t('common.save')}</button>
        <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => setRows(null)}>{t('common.cancel')}</button>
      </p>
    </section>
  );
}
const New = () => { const t = useT(); return <span className="ui-tag">{t('sermonCheck.new')}</span>; };

/* -- 2 ------------------------------------------------------------------------------------------------------------------------------------- */

function Board({ asked, base, said, delivery, sheet, stores, send, onFits }: { asked: Asked; base: BoardBase; said: ReturnType<typeof useSaid>; delivery: string | null; /** The delivery that is open. */ sheet: Sheet | undefined; stores: readonly LibraryStore[]; send: Send; onFits: () => Promise<boolean> }) {
  const t = useT();
  const roots = asked.roots.length > 0 ? asked.roots : asked.boards.slice(0, 1);
  const [trail, setTrail] = useState<BoardPlaceProps['trail'] | null>(null);
  const [mark, setMark] = useState<string | null>(null);
  const [hint, setHint] = useState(false);
  const [busy, setBusy] = useState(false);
  const change = useChange(base, said);
  const at = trail ?? (roots[0] === undefined ? null : [{ board: roots[0] }]);
  const passages0 = (delivery === null ? undefined : said?.get(delivery)?.passages) ?? [];
  const beside: BoardPlaceProps['change'] = (board, item) => <>{sheet !== undefined && passages0.length > 0 && <Stays key={`${board} ${item}`} base={base} passages={passages0} sheet={sheet} stores={stores} board={board} item={item} send={send} />}{change?.(board, item)}</>;
  const { boards, cards, passages } = asked.news;
  return (
    <section className="sc-body">
      <h4>{t('sermonCheck.board.title')}</h4>
      {roots.length > 1 && <p className="bd-chips">{roots.map((id) => <button key={id} type="button" className="ui-tag" aria-pressed={at?.[0]?.board === id} onClick={() => { setTrail([{ board: id }]); setMark(null); }}>{base.world.board(id)?.name}</button>)}</p>}
      {at !== null && <BoardPlace world={base.world} said={said} here={delivery} trail={at} onTrail={(next, by, item) => { setMark(item ?? null); setTrail(by === 'jump' ? trailTo(at, next[next.length - 1]!.board, roots, base.world.board) : next); }} mark={mark} small change={beside} />}
      <p className="bd-muted">{t('sermonCheck.board.news', { boards: t('sermonCheck.board.boards', { count: boards.length }), cards: t('sermonCheck.board.cards', { count: cards.length }), passages: t('sermonCheck.board.passages', { count: passages }) })}</p>
      {hint && <p role="status">{t('sermonCheck.board.hint')}</p>}
      <p className="sc-answers">
        <button type="button" className="wk-btn" disabled={busy || asked.left.board === 0} onClick={() => { setBusy(true); void onFits().finally(() => setBusy(false)); }} data-check-fits="">{t('sermonCheck.fits')}</button>
        {change !== undefined && <button type="button" className="wk-btn wk-btn-quiet" aria-pressed={hint} onClick={() => setHint(!hint)} data-check-change="">{t('sermonCheck.change')}</button>}
      </p>
    </section>
  );
}

/** What becomes of a thing once it has been spoken of: it stays, stands back or goes, and from which passage on. Each choice is saved at once. */
function Stays({ base, passages, sheet, stores, board, item, send }: { base: BoardBase; passages: readonly SaidPassage[]; sheet: Sheet; stores: readonly LibraryStore[]; board: string; item: string; send: Send }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const at = thingAt(base.world, board, item)?.at;
  if (at === undefined) return null;
  const now = markOf(passages, at);
  const put = (to: typeof now) => { setBusy(true); void send(markWrites(sheet, stores, at, now, to, base.moves)).finally(() => setBusy(false)); };
  const first = now?.passage ?? afterIt(passages, at, base.world.board);
  return (
    <div className="sc-stays" data-check-stays={now?.how ?? 'there'}>
      <p className="bd-muted">{t('sermonCheck.stays.title')}</p>
      <Segment now={now?.how ?? 'there'} busy={busy} options={(['there', 'back', 'gone'] as const).map((value) => ({ value, label: t(`sermonCheck.stays.${value}`) }))} onPick={(how) => { if (how === 'there') put(null); else if (first !== null) put({ passage: first, how }); }} />
      {now !== null && (
        <label className="sc-move"><span>{t('sermonCheck.stays.from')}</span>
          <select value={now.passage} disabled={busy} onChange={(e) => put({ passage: e.target.value, how: now.how })}>
            {passages.map((p) => <option key={p.id} value={p.id}>{timeText(Math.floor(p.from))} {(p.own || p.caption || p.quote).slice(0, 48)}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}

/* -- 3 ------------------------------------------------------------------------------------------------------------------------------------- */

const LEAD = 2;
function Listen({ point, n, count, sheet, base, dataOf, player, started, stores, bases, send, onLater }: {
  point: ListenPoint; n: number; count: number; sheet: Sheet; base: BoardBase | null; dataOf: (id: string) => EntryData | undefined; player: PlayerHandle;
  started: { current: boolean }; stores: readonly LibraryStore[]; bases: readonly LibraryStore[]; send: Send; onLater: () => void;
}) {
  const t = useT();
  const now = usePlayerNow();
  const [busy, setBusy] = useState(false);
  const [change, setChange] = useState(false);
  const [words, setWords] = useState('');
  const [range, setRange] = useState({ from: point.from, to: point.to });
  const [core, setCore] = useState<Readonly<Record<string, 'core' | 'support'>>>({});
  const [target, setTarget] = useState<string | null>(null);
  const bus = usePlayerBus();
  const root = useRef<HTMLElement>(null);
  const play = useCallback((r: { from: number; to: number }) => bus?.play(point.delivery, Math.max(0, r.from - LEAD), r.to + 0.5), [bus, point.delivery]);
  /* the first place waits for a tap; after an answer the next one is heard at once */
  useEffect(() => { if (started.current) play(point); root.current?.focus({ preventScroll: true }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const run = (parts: () => readonly Written<LibraryStore>[]) => { setBusy(true); void send(parts()).then((ok) => { if (!ok) setBusy(false); }); };
  const here = now.delivery === point.delivery && now.playing;
  const playNow = () => { started.current = true; play(range); };

  const passage = point.kind === 'passage' ? point.passage : null;
  const yes = (more?: Record<string, unknown>) => run(() => passageWrites(sheet, passage!.id, more === undefined ? { yes: true } : { yes: true, change: more }, base === null ? [] : namedBy(changed(passage!, target), base.world, base.moves, dataOf), stores, bases));
  return (
    <section className="sc-body" ref={root} tabIndex={-1} aria-label={t(`sermonCheck.listen.${point.kind}`)} data-listen={point.kind} data-listen-key={point.key}>
      <p className="bd-muted">{t(`sermonCheck.listen.${point.kind}`)} · {t('boards.bar.piece', { n, count })}</p>
      <button type="button" className="sc-play" onClick={playNow} aria-pressed={here} data-check-play="">
        <Icon name={here ? 'reply' : 'play'} /> <span>{here ? t('sermonCheck.listen.again') : t('sermonCheck.listen.play', { time: timeText(Math.floor(range.from)) })}</span>
      </button>
      <Spoken data={sheet.data} range={range} heard={point.kind === 'heard' ? point.one.heard : point.kind === 'context' ? str(point.note, 'quote') : ''} player={player} live={here} fallback={point.kind === 'passage' ? point.passage.quote : point.kind === 'heard' ? point.one.heard : str(point.note, 'quote')} />
      {point.kind === 'heard' && (
        <>
          {point.one.text !== '' && <p>{point.one.text}</p>}
          <div className="sc-answers">
            {point.one.likely !== '' && <button type="button" className="wk-btn" disabled={busy} onClick={() => run(() => heardWrites(sheet, stores, point.one.id, { how: 'likely' })?.writes ?? [])} data-check-answer="likely">„{point.one.likely}“</button>}
            <button type="button" className={point.one.likely === '' ? 'wk-btn' : 'wk-btn wk-btn-quiet'} disabled={busy} onClick={() => run(() => heardWrites(sheet, stores, point.one.id, { how: 'heard' })?.writes ?? [])} data-check-answer="heard">„{point.one.heard}“</button>
            <button type="button" className="wk-btn wk-btn-quiet" aria-expanded={change} onClick={() => setChange(!change)} data-check-answer="other">{t('sermonCheck.listen.otherWords')}</button>
          </div>
          {change && <OwnWords words={words} setWords={setWords} busy={busy} says={t('sermonCheck.listen.whatSaid')} onSave={() => run(() => heardWrites(sheet, stores, point.one.id, { how: 'other', words })?.writes ?? [])} />}
        </>
      )}
      {passage !== null && (
        <>
          <p><strong>{passage.doubt}</strong></p>
          <Names passage={changed(passage, target)} base={base} />
          <div className="sc-answers">
            <button type="button" className="wk-btn" disabled={busy} onClick={() => yes(change && point.kind === 'passage' ? changeOf(point.raw, range, core, target) : undefined)} data-check-answer="yes">{change ? t('common.save') : t('sermonCheck.fits')}</button>
            <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => run(() => pieceWrites(sheet.entry, stores, new Map([[`passages:${passage.id}`, { yes: false }]])))} data-check-answer="no">{t('sermonCheck.listen.notSo')}</button>
            <button type="button" className="wk-btn wk-btn-quiet" aria-expanded={change} onClick={() => setChange(!change)} data-check-change="">{t('sermonCheck.change')}</button>
          </div>
          {change && (
            <div className="sc-change">
              {(['from', 'to'] as const).map((k) => (
                <p key={k} className="sc-move">
                  <span>{t(`common.${k}`)}</span>
                  <button type="button" className="wk-icon-btn" onClick={() => setRange(moved(range, k, range[k] - 0.5))} aria-label={t(`sermonCheck.listen.${k}Earlier`)}><Icon name="minus" /></button>
                  <output>{timeText(Math.floor(range[k]))}<small>,{Math.floor((range[k] % 1) * 10)}</small></output>
                  <button type="button" className="wk-icon-btn" onClick={() => setRange(moved(range, k, range[k] + 0.5))} aria-label={t(`sermonCheck.listen.${k}Later`)}><Icon name="plus" /></button>
                  <button type="button" className="wk-btn wk-btn-quiet wk-btn-small" onClick={() => { const at = player.now(); if (at !== null) setRange(moved(range, k, at)); }} data-check-here={k}>{t('sermonCheck.listen.here')}</button>
                </p>
              ))}
              {passage.issues.map((i) => (
                <p key={i.issue} className="sc-move"><span>{base?.world.issues.get(base.moves.id(i.issue))?.name ?? '…'}</span>
                  <Segment now={core[i.issue] ?? i.role} busy={busy} options={[{ value: 'core', label: t('sermonCheck.listen.core') }, { value: 'support', label: t('sermonCheck.listen.support') }]} onPick={(role) => setCore({ ...core, [i.issue]: role })} />
                </p>
              ))}
              {base !== null && passage.on[0] !== undefined && <Target base={base} passage={passage} now={target} onPick={setTarget} />}
            </div>
          )}
        </>
      )}
      {point.kind === 'context' && (
        <>
          {str(point.note, 'was') !== '' && <p><span className="bd-muted">{t('sermonCheck.listen.sounds')}</span> {str(point.note, 'was')}</p>}
          <p><span className="bd-muted">{t('sermonCheck.listen.meant')}</span> {str(point.note, 'right')}</p>
          <div className="sc-answers">
            <button type="button" className="wk-btn" disabled={busy} onClick={() => run(() => pieceWrites(sheet.entry, stores, new Map([[`corrections:${str(point.note, 'id')}`, { yes: true }]])))} data-check-answer="yes">{t('sermonCheck.listen.keepNote')}</button>
            <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => run(() => pieceWrites(sheet.entry, stores, new Map([[`corrections:${str(point.note, 'id')}`, { yes: false }]])))} data-check-answer="no">{t('sermonCheck.listen.noNote')}</button>
            <button type="button" className="wk-btn wk-btn-quiet" aria-expanded={change} onClick={() => { setWords(str(point.note, 'right')); setChange(!change); }} data-check-change="">{t('sermonCheck.change')}</button>
          </div>
          {change && <OwnWords words={words} setWords={setWords} busy={busy} says={t('sermonCheck.listen.meant')} onSave={() => run(() => pieceWrites(sheet.entry, stores, new Map([[`corrections:${str(point.note, 'id')}`, { yes: true, change: { right: words.trim() } }]])))} />}
        </>
      )}
      <p><button type="button" className="wk-link-btn" onClick={onLater} data-check-later="">{t('sermonCheck.later')}</button></p>
    </section>
  );
}

const thingWords = (world: BoardWorld, board: string, item: string): string => thingAt(world, board, item)?.words ?? '';
const moved = (r: { from: number; to: number }, k: 'from' | 'to', to: number): { from: number; to: number } => {
  const at = Math.round(to * 10) / 10;
  return k === 'from' ? { ...r, from: Math.max(0, Math.min(at, r.to - 0.5)) } : { ...r, to: Math.max(r.from + 0.5, at) };
};
/** The first place a passage points at, on another element of the same board. */
const changed = (p: SaidPassage, target: string | null): SaidPassage => (target === null || p.on[0] === undefined ? p : { ...p, on: [{ board: p.on[0].board, item: target }, ...p.on.slice(1)] });
function changeOf(raw: EntryData, range: { from: number; to: number }, core: Readonly<Record<string, 'core' | 'support'>>, target: string | null): Record<string, unknown> {
  const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null) : []);
  return {
    ...range,
    ...(Object.keys(core).length === 0 ? {} : { issues: list(raw.issues).map((i) => { const role = core[String(Array.isArray(i.issue) ? i.issue[0] : i.issue)]; return role === undefined ? i : { ...i, role }; }) }),
    ...(target === null ? {} : { on: list(raw.on).map((o, i) => (i === 0 ? { ...o, item: target } : o)) })
  };
}

/** What the passage is said to be about. */
function Names({ passage, base }: { passage: SaidPassage; base: BoardBase | null }) {
  if (base === null) return null;
  const { world, moves } = base;
  const names = [...new Set([...passage.on.map((o) => { const at = moves.item(o.board, o.item); return thingWords(world, at.board, at.item); }), ...passage.issues.map((i) => world.issues.get(moves.id(i.issue))?.name ?? '')])].filter((x) => x !== '');
  return <p className="bd-chips">{names.map((n) => <span key={n} className="ui-tag">{n}</span>)}</p>;
}
function Target({ base, passage, now, onPick }: { base: BoardBase; passage: SaidPassage; now: string | null; onPick: (item: string) => void }) {
  const t = useT();
  const at = base.moves.item(passage.on[0]!.board, passage.on[0]!.item);
  const board = base.world.board(at.board);
  if (board === undefined) return null;
  return (
    <label className="sc-move"><span>{board.name}</span>
      <select value={now ?? at.item} onChange={(e) => onPick(e.target.value)} aria-label={t('sermonCheck.listen.about')}>
        {at.item.includes('/') && <option value={at.item}>{thingWords(base.world, at.board, at.item)}</option>}
        {board.items.map((x) => <option key={x.id} value={x.id}>{thingWords(base.world, board.id, x.id)}</option>)}
      </select>
    </label>
  );
}

/** The words around the place; the one that is being spoken is marked. */
function Spoken({ data, range, heard, player, live, fallback }: { data: EntryData; range: { from: number; to: number }; heard: string; player: PlayerHandle; live: boolean; fallback: string }) {
  const transcript = str(data, 'transcript');
  const cues = str(data, 'cues');
  const all = useMemo(() => { const timed = timedWords(readCues(cues)); const own = transcriptTimes(transcript, timed); return own.times.length > 0 ? own.words.map((w, i) => ({ word: w.word, ...own.times[i]! })) : timed.map((w) => ({ word: w.word, at: w.at, end: w.end })); }, [transcript, cues]);
  const shown = useMemo(() => { const a = (range.from - LEAD) * 1000; const b = (range.to + LEAD) * 1000; return all.filter((w) => w.end > a && w.at < b).slice(0, 160); }, [all, range]);
  const [now, setNow] = useState(-1);
  useEffect(() => {
    if (!live) return undefined;
    let id = 0;
    const tick = () => { const s = player.now(); if (s !== null) { const ms = s * 1000; let i = -1; while (i + 1 < shown.length && shown[i + 1]!.at <= ms) i += 1; setNow(i); } id = requestAnimationFrame(tick); };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [live, player, shown]);
  if (shown.length === 0) return fallback === '' ? null : <blockquote className="sc-words">{fallback}</blockquote>;
  const hit = heardAmong(shown, heard, range.from * 1000);
  return <blockquote className="sc-words" data-spoken={shown.length}>{shown.map((w, i) => { const cls = [i === now && live ? 'is-now' : '', i >= hit.from && i < hit.to ? 'is-asked' : '', w.end <= range.from * 1000 || w.at >= range.to * 1000 ? 'is-around' : ''].filter((x) => x !== '').join(' '); return <span key={i}>{cls === '' ? <span>{w.word}</span> : <span className={cls}>{w.word}</span>} </span>; })}</blockquote>;
}

function OwnWords({ words, setWords, busy, says, onSave }: { words: string; setWords: (v: string) => void; busy: boolean; says: string; onSave: () => void }) {
  const t = useT();
  return (
    <form className="sc-own" onSubmit={(e) => { e.preventDefault(); if (words.trim() !== '') onSave(); }}>
      <label className="wk-field"><span>{says}</span><textarea className="wk-input" rows={2} value={words} autoFocus onChange={(e) => setWords(e.target.value)} /></label>
      <button type="submit" className="wk-btn" disabled={busy || words.trim() === ''} data-check-own="">{t('common.save')}</button>
    </form>
  );
}

/* -- 4 ------------------------------------------------------------------------------------------------------------------------------------- */

export function Mine({ point, n, count, base, bases, send, onLater }: { point: MinePoint; n: number; count: number; base: BoardBase; bases: readonly LibraryStore[]; send: Send; onLater: () => void }) {
  const t = useT();
  const { world, lib } = base;
  const card = world.card(point.card)!;
  const [busy, setBusy] = useState(false);
  const [own, setOwn] = useState(point.gap);
  const [words, setWords] = useState(point.gap ? '' : card.text);
  const run = (answer: { yes: boolean; words?: EntryData }) => { setBusy(true); void send(baseWrites(bases, new Map([[point.card, answer]]))).then((ok) => { if (!ok) setBusy(false); }); };
  const mine = () => {
    const key = wordsKey(lib, point.card);
    const role = lib.kind(lib.entity(point.card)?.kinds[0] ?? '')?.boards?.role;
    if (key !== null) run({ yes: true, words: { [key]: words.trim(), ...(point.gap && role !== undefined ? { [role]: '' } : {}) } });
  };
  const stands = [...new Set(world.standsOn(point.card).map((s) => world.board(s.board)?.name ?? ''))].filter((x) => x !== '');
  return (
    <section className="sc-body" data-mine={point.gap ? 'gap' : 'card'} data-mine-card={point.card}>
      <p className="bd-muted">{t(point.gap ? 'sermonCheck.mine.gap' : 'sermonCheck.mine.card')} · {t('boards.bar.piece', { n, count })}</p>
      <p className="sc-card"><TexText text={card.text} /></p>
      {card.explains !== '' && card.explains.split('\n\n').map((x, i) => <p key={i}><TexText text={x} /></p>)}
      {stands.length > 0 && <p className="bd-muted">{t('sermonCheck.mine.stands', { list: stands.join(', ') })}</p>}
      {point.gap && <OwnWords words={words} setWords={setWords} busy={busy} says={t('sermonCheck.mine.myWords')} onSave={mine} />}
      <div className="sc-answers">
        {!point.gap && <button type="button" className="wk-btn" disabled={busy} onClick={() => run({ yes: true })} data-check-answer="yes">{t('sermonCheck.mine.mine')}</button>}
        <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => run({ yes: false })} data-check-answer="no">{t(point.gap ? 'sermonCheck.mine.noGap' : 'sermonCheck.mine.notMine')}</button>
        {!point.gap && <button type="button" className="wk-btn wk-btn-quiet" aria-expanded={own} onClick={() => setOwn(!own)} data-check-answer="own">{t('sermonCheck.mine.differently')}</button>}
      </div>
      {!point.gap && own && <OwnWords words={words} setWords={setWords} busy={busy} says={t('sermonCheck.mine.myWords')} onSave={mine} />}
      <p><button type="button" className="wk-link-btn" onClick={onLater} data-check-later="">{t('sermonCheck.later')}</button></p>
    </section>
  );
}
