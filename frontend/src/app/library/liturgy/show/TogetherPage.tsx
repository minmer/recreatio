/**
 * 2026-12-27 — `#/razem` („Together", documentation/LITURGY.md): with a link or the short code the page of whoever follows, without an account; in the tab
 * that started it the page of the leader. Both read the same stream; the leader writes the place. 2026-12-28 („Share by link"): a document without a leader
 * (`doc.own`) opens on `OwnPage` — read freely, with the same screen view; sheet music comes page by page (`sheetBook.ts`).
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';

import { fromBase64Url } from '../../../core/crypto';
import { fmtDate, useT } from '../../../core/i18n';
import { connect, participantId, ticketFromAddress, ticketOf, type Credentials, type SessionEvent } from '../../../cogita/live';
import { askText } from '../../../ui/dialogs';
import { Icon } from '../../../ui/icons';
import { Loading } from '../../../ui/Loading';
import { Modal } from '../../../ui/Modal';
import { QrCode } from '../../../ui/QrCode';
import { Segment } from '../../../ui/Segment';
import { Switch } from '../../../ui/Switch';
import { useWakeLock } from '../../../ui/wakeLock';
import { DocView } from './DocView';
import { partTitle, ShowScreen } from './ShowScreen';
import { linkBook, type SheetBook } from './sheetBook';
import { SheetPages, sheetName } from './SheetView';
import { placeIn, samePlace, START, whereAfter, type Place, type SheetPlace, type ShowDoc } from './steps';
import { CODE_LENGTH, endTogether, enterByCode, invited, justStarted, keepLead, leading, linkOf, placeSender, plainCode, readStream, spacedCode, TOGETHER, type Lead, type Now, type Ticket } from './together';

const TICKETS = 'recreatio:cogita:tickets';
/** Nothing of a session that is over stays on this device. */
function dropTicket(sessionId: string): void {
  try {
    const all = JSON.parse(sessionStorage.getItem(TICKETS) ?? '{}') as Record<string, unknown>;
    delete all[sessionId];
    sessionStorage.setItem(TICKETS, JSON.stringify(all));
    localStorage.removeItem(`recreatio:cogita:me:${sessionId}`);
  } catch { /* nothing kept */ }
}

interface Stream { readonly phase: 'loading' | 'here' | 'full' | 'over'; readonly doc: ShowDoc | null; readonly now: Now | null; readonly present: number | null; readonly until: Date | null; readonly lost: boolean }
const EMPTY: Stream = { phase: 'loading', doc: null, now: null, present: null, until: null, lost: false };

function useStream(sessionId: string, cred: Credentials, key: Uint8Array | null, quiet: boolean): Stream {
  const [stream, set] = useState<Stream>(EMPTY);
  useEffect(() => {
    let gone = false, timer: number | null = null, turn = Promise.resolve();
    let texts: SessionEvent[] = [];
    const over = () => {
      if (gone) return;
      gone = true;
      if (timer !== null) window.clearInterval(timer);
      texts = [];
      set({ ...EMPTY, phase: 'over' });
      line.close();
    };
    let until: Date | null = null;
    const line = connect(sessionId, cred, {
      onEvents: (events) => {
        /* One after the other: a place that opens faster than the text before it must not be overtaken by an older one. */
        turn = turn.then(async () => {
          if (gone || key === null) return;
          texts = [...texts, ...events.filter((e) => e.kind === 'text')];
          const read = await readStream([...(events.some((e) => e.kind === 'text') ? texts : []), ...events.filter((e) => e.kind === 'place')], key);
          if (!gone) set((was) => ({ ...was, phase: 'here', doc: read.doc ?? was.doc, now: read.now ?? was.now }));
        }).catch(() => undefined);
      },
      onState: (s) => {
        if (s.state === 'closed') { over(); return; }
        const end = typeof s.joinUntil === 'string' ? new Date(s.joinUntil) : null;
        if (end !== null && end.getTime() !== until?.getTime()) { until = end; set((was) => ({ ...was, until: end })); }
      },
      onPulse: (pulse) => { if (!gone) set((was) => ({ ...was, phase: was.phase === 'full' ? 'loading' : was.phase, lost: false, present: pulse?.present?.length ?? was.present })); },
      onRefused: (status) => { if (!gone && status === 429) set((was) => (was.phase === 'here' ? was : { ...was, phase: 'full' })); },
      onError: () => { if (!gone) set((was) => ({ ...was, lost: true })); },
      onGone: over
    }, 0, quiet ? { quiet: true } : {});
    /* Its time is over also where no message arrives: a device without a line forgets the text by itself. */
    timer = window.setInterval(() => { if (until !== null && Date.now() > until.getTime()) over(); }, 5000);
    return () => { gone = true; if (timer !== null) window.clearInterval(timer); line.close(); };
  }, [sessionId, cred, key, quiet]);
  return stream;
}

/** The sheet music of this link, closed with the page. */
function useLinkBook(doc: ShowDoc | null, sessionId: string, key: Uint8Array | null, cred: Credentials): SheetBook | null {
  const sheets = doc?.sheets;
  const book = useMemo(() => (sheets === undefined || sheets.length === 0 || key === null ? null : linkBook(sheets, sessionId, key, cred)), [sheets, sessionId, key, cred]);
  useEffect(() => () => book?.close(), [book]);
  return book;
}
const hasWords = (doc: ShowDoc): boolean => doc.parts.some((p) => p.steps.length > 0);

/** `#/razem`. */
export function TogetherPage() {
  const [hash, setHash] = useState(() => window.location.hash);
  const read = (hash: string): { ticket: Ticket | null; screen: boolean } => {
    const at = hash.indexOf('?'), params = new URLSearchParams(at < 0 ? '' : hash.slice(at + 1)), screen = params.get('screen') === '1';
    const fresh = ticketFromAddress(hash);
    /* The secret and the key leave the address line; they lie in this tab. */
    if (fresh !== null) { window.history.replaceState(null, '', `#/${TOGETHER}?sesja=${encodeURIComponent(fresh.sessionId)}${screen ? '&screen=1' : ''}`); return { ticket: fresh, screen }; }
    const id = params.get('sesja');
    return { ticket: id === null ? null : ticketOf(id), screen };
  };
  const [found, setFound] = useState(() => read(hash));
  /* Another link opened in the same tab. */
  const readRef = useRef(read);
  readRef.current = read;
  useEffect(() => { const on = () => { setHash(window.location.hash); setFound(readRef.current(window.location.hash)); }; window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  const lead = useMemo(() => (hash.includes('sesja=') ? null : leading()), [hash]);
  if (lead !== null && found.ticket === null) return <LeadPage lead={lead} />;
  if (found.ticket === null || found.ticket.key === null) return <CodeForm onTicket={(ticket) => setFound({ ticket, screen: false })} />;
  return <FollowPage key={`${found.ticket.sessionId} ${found.ticket.join ?? ''}`} ticket={found.ticket} screen={found.screen} onOther={() => setFound({ ticket: null, screen: false })} />;
}

function CodeForm({ onTicket }: { onTicket: (ticket: Ticket) => void }) {
  const t = useT();
  const [code, setCode] = useState(''), [busy, setBusy] = useState(false), [failed, setFailed] = useState<string | null>(null);
  const enter = async () => {
    setBusy(true); setFailed(null);
    try {
      const ticket = await enterByCode(code, participantId);
      window.history.replaceState(null, '', `#/${TOGETHER}?sesja=${encodeURIComponent(ticket.sessionId)}`);
      onTicket(ticket);
    } catch (e) { setFailed(e instanceof Error ? e.message : t('common.failed')); } finally { setBusy(false); }
  };
  return (
    <form className="wk-form" data-together-code="" onSubmit={(e) => { e.preventDefault(); void enter(); }}>
      <h1 className="wk-h2">{t('liturgy.together.codeTitle')}</h1>
      <label className="wk-field"><span>{t('liturgy.together.code')}</span>
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} autoFocus autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={20} />
      </label>
      <button type="submit" className="wk-btn" disabled={busy || plainCode(code).length !== CODE_LENGTH}>{t('liturgy.together.enter')}</button>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </form>
  );
}

/* -- Following -------------------------------------------------------------------------------------- */

interface Look { readonly size: number; readonly zoom: number; readonly dark: boolean | null; readonly explain: boolean }
const LOOK = 'recreatio.together.look';
const SIZES = [0.85, 1, 1.15, 1.35, 1.6, 1.9, 2.3];
const ZOOMS = [1, 1.25, 1.5, 2, 2.5, 3];
const sizeOf = (look: Look) => ({ '--doc-size': SIZES[look.size] }) as CSSProperties;
function readLook(): Look {
  try { const l = JSON.parse(localStorage.getItem(LOOK) ?? '{}') as Partial<Look>; return { size: SIZES[l.size ?? 1] === undefined ? 1 : l.size ?? 1, zoom: ZOOMS[l.zoom ?? 0] === undefined ? 0 : l.zoom ?? 0, dark: typeof l.dark === 'boolean' ? l.dark : null, explain: l.explain === true }; } catch { return { size: 1, zoom: 0, dark: null, explain: false }; }
}

function FollowPage({ ticket, screen, onOther }: { ticket: Ticket; screen: boolean; onOther: () => void }) {
  const t = useT();
  const cred = useMemo<Credentials>(() => ({ join: ticket.join, participant: participantId(ticket.sessionId) }), [ticket]);
  const stream = useStream(ticket.sessionId, cred, ticket.key, true);
  const [look, setLook] = useState(readLook), [open, setOpen] = useState(false);
  const book = useLinkBook(stream.doc, ticket.sessionId, ticket.key, cred);
  const change = (next: Partial<Look>) => setLook((was) => { const now = { ...was, ...next }; try { localStorage.setItem(LOOK, JSON.stringify(now)); } catch { /* this time only */ } return now; });
  useWakeLock(stream.phase === 'here');
  const over = stream.phase === 'over';
  useEffect(() => { if (over) dropTicket(ticket.sessionId); }, [over, ticket.sessionId]);
  const wasOwn = useRef(false);
  if (stream.doc !== null) wasOwn.current = stream.doc.own === true;
  /* Dark or light only here, only as long as this page stands. */
  useEffect(() => {
    if (look.dark === null || screen) return undefined;
    const root = document.documentElement, was = root.dataset.mode;
    root.dataset.mode = look.dark ? 'dark' : 'light';
    return () => { if (was === undefined) delete root.dataset.mode; else root.dataset.mode = was; };
  }, [look.dark, screen]);

  if (over) return <div className="lit-follow" data-together-over=""><p className="wk-note" role="status">{t(wasOwn.current ? 'liturgy.share.over' : 'liturgy.together.over')}</p><button type="button" className="wk-btn wk-btn-quiet" onClick={() => { window.history.replaceState(null, '', `#/${TOGETHER}`); onOther(); }}>{t('liturgy.together.other')}</button></div>;
  if (stream.phase === 'full') return <p className="wk-note" role="status" data-together-full="">{t('liturgy.together.full')}</p>;
  if (stream.doc === null) return <Loading label={t('liturgy.together.opening')} />;
  const place = stream.now === null ? START : stream.now.place, sheet = book === null ? null : stream.now?.sheet ?? null;
  const dark = look.dark ?? document.documentElement.dataset.mode === 'dark';
  /* What stands above the text: how it looks on this device. Sheet music has its own size. */
  const bar = (notes: boolean, more?: ReactNode) => <>
    <div className="lit-together-bar">
      <strong>{stream.doc!.title}</strong>
      {stream.lost && <span className="lit-meta" role="status">{t('liturgy.together.lost')}</span>}
      <button type="button" className="wk-btn wk-btn-quiet" aria-label={t(notes ? 'liturgy.sheet.smaller' : 'liturgy.together.smaller')} disabled={(notes ? look.zoom : look.size) === 0} onClick={() => change(notes ? { zoom: look.zoom - 1 } : { size: look.size - 1 })}><Icon name="minus" /></button>
      <button type="button" className="wk-btn wk-btn-quiet" aria-label={t(notes ? 'liturgy.sheet.larger' : 'liturgy.together.larger')} disabled={notes ? look.zoom === ZOOMS.length - 1 : look.size === SIZES.length - 1} onClick={() => change(notes ? { zoom: look.zoom + 1 } : { size: look.size + 1 })}><Icon name="plus" /></button>
      <button type="button" className="wk-btn wk-btn-quiet" aria-expanded={open} aria-label={t('liturgy.together.look')} onClick={() => setOpen(!open)}><Icon name="settings" /></button>
      {more}
    </div>
    {open && <div className="lit-together-look">
      <Switch on={look.explain} onChange={(explain) => change({ explain })} label={t('liturgy.together.explain')} note={t('liturgy.together.explainNote')} />
      <Switch on={dark} onChange={(on) => change({ dark: on })} label={t('liturgy.together.dark')} />
    </div>}
  </>;
  if (stream.doc.own === true) return <OwnPage doc={stream.doc} book={book} look={look} until={stream.until} bar={bar} screen={screen} />;
  if (screen) return <ShowScreen doc={stream.doc} place={place} mark={stream.now?.mark === true} paused={stream.now?.paused === true} book={book} sheet={sheet} />;
  return (
    <div className="lit-follow lit-together" data-together-follow="" style={sizeOf(look)}>
      {bar(sheet !== null)}
      {stream.now?.paused === true && <p className="wk-note" role="status">{t('liturgy.together.paused')}</p>}
      {sheet !== null && book !== null ? <SheetPages key={sheet.sheet} book={book} sheet={sheet.sheet} at={sheet.page} zoom={ZOOMS[look.zoom]} />
        : <DocView doc={stream.doc} place={placeIn(stream.doc, place)} mark={stream.now?.mark === true} explain={look.explain} />}
    </div>
  );
}

/** Nobody leads: the words or the sheet music, where one wants, and the same screen view as at home. */
function OwnPage({ doc, book, look, until, bar, screen }: { doc: ShowDoc; book: SheetBook | null; look: Look; until: Date | null; bar: (notes: boolean, more?: ReactNode) => ReactNode; screen: boolean }) {
  const t = useT();
  const words = hasWords(doc), [sheet, setSheet] = useState<number | null>(book === null || (words && doc.first !== 'sheet') ? null : 0), [part, setPart] = useState(0), [big, setBig] = useState(screen);
  const box = useRef<HTMLDivElement | null>(null);
  const toPart = (n: number) => {
    setPart(n);
    const own = doc.parts[n]?.sheets?.[0];
    if (sheet !== null && own !== undefined) { setSheet(own); return; }
    if (sheet !== null) setSheet(null);
    window.requestAnimationFrame(() => box.current?.querySelector(`[data-doc-part="${n}"]`)?.scrollIntoView({ block: 'start' }));
  };
  if (big) return <ShowScreen doc={doc} book={book} begin={{ ...START, part: sheet === null ? part : Math.max(0, doc.parts.findIndex((p) => p.sheets?.includes(sheet) === true)) }} beginSheet={sheet === null ? null : { sheet, page: 0 }} onClose={() => setBig(false)} />;
  return (
    <div ref={box} className="lit-follow lit-together" data-together-own="" style={sizeOf(look)}>
      {bar(sheet !== null, <button type="button" className="wk-btn" data-act="screen" onClick={() => setBig(true)}>{t('liturgy.show.open')}</button>)}
      <Which doc={doc} book={book} sheet={sheet} part={part} onSheet={setSheet} onPart={toPart} />
      {sheet !== null && book !== null ? <SheetPages key={sheet} book={book} sheet={sheet} zoom={ZOOMS[look.zoom]} /> : <DocView doc={doc} place={null} mark={false} explain={look.explain} />}
      {until !== null && <p className="lit-meta">{t('liturgy.share.openUntil', { date: fmtDate(until, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }, t.lang) })}</p>}
    </div>
  );
}
/** Words or sheet music, which sheet, which part — only what there is to choose. */
function Which({ doc, book, sheet, part, onSheet, onPart }: { doc: ShowDoc; book: SheetBook | null; sheet: number | null; part: number; onSheet: (sheet: number | null) => void; onPart?: (part: number) => void }) {
  const t = useT(), count = book?.names.length ?? 0;
  if (count === 0 && (doc.parts.length < 2 || onPart === undefined)) return null;
  return (
    <div className="lit-together-what">
      {count > 0 && hasWords(doc) && <Segment now={sheet === null ? 'words' : 'sheet'} busy={false} options={[{ value: 'words', label: t('liturgy.sheet.words') }, { value: 'sheet', label: t('liturgy.sheet.sheet') }]} onPick={(v) => onSheet(v === 'words' ? null : doc.parts[part]?.sheets?.[0] ?? 0)} />}
      {doc.parts.length > 1 && onPart !== undefined && <label className="wk-field"><span>{t('liturgy.sheet.part')}</span><select value={part} onChange={(e) => onPart(Number(e.target.value))}>{doc.parts.map((p, i) => <option key={i} value={i}>{partTitle(p, t)}</option>)}</select></label>}
      {sheet !== null && count > 1 && book !== null && <label className="wk-field"><span>{t('liturgy.sheet.which')}</span><select value={sheet} data-sheet-which="" onChange={(e) => onSheet(Number(e.target.value))}>{book.names.map((_, i) => <option key={i} value={i}>{sheetName(book, i)}</option>)}</select></label>}
    </div>
  );
}

/* -- Leading ---------------------------------------------------------------------------------------- */

const NOBODY: Credentials = {};
function LeadPage({ lead }: { lead: Lead }) {
  const t = useT();
  const key = useMemo(() => fromBase64Url(lead.key), [lead.key]);
  const stream = useStream(lead.sessionId, NOBODY, key, false);
  const [own, setOwn] = useState<Now | null>(null), [failed, setFailed] = useState(false), [invite, setInvite] = useState(() => justStarted(lead.sessionId)), [error, setError] = useState<string | null>(null), [ending, setEnding] = useState(false);
  const send = useMemo(() => placeSender(lead, setFailed), [lead]);
  const now: Now = own ?? stream.now ?? { place: START, mark: true, paused: false };
  const nowRef = useRef(now);
  nowRef.current = now;
  const doc = stream.doc, book = useLinkBook(doc, lead.sessionId, key, NOBODY), sheet = book === null ? null : now.sheet ?? null;
  useWakeLock(stream.phase === 'here');
  const change = useCallback((next: Partial<Now>) => { const to = { ...nowRef.current, ...next }; nowRef.current = to; setOwn(to); send(to); }, [send]);
  const step = useCallback((by: 1 | -1) => { if (doc === null) return; const to = whereAfter(doc, { place: placeIn(doc, nowRef.current.place), sheet: nowRef.current.sheet ?? null }, by); if (to !== null) change(to); }, [doc, change]);
  const tap = useCallback((place: Place) => { if (!samePlace(place, nowRef.current.place) || !nowRef.current.mark) change({ place, mark: true }); }, [change]);
  /** Another sheet belongs to another part: the words go along. */
  const toSheet = (n: number | null) => {
    if (doc === null) return;
    if (n === null) { change({ sheet: null }); return; }
    const at = nowRef.current.place, part = doc.parts[at.part]?.sheets?.includes(n) ? at.part : doc.parts.findIndex((p) => p.sheets?.includes(n) === true);
    const to: SheetPlace = { sheet: n, page: 0 };
    change(part < 0 || part === at.part ? { sheet: to } : { place: { part, step: 0, line: 0 }, sheet: to });
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || invite || (e.target instanceof HTMLElement && ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(e.target.tagName))) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ' || e.key === 'PageDown') step(1);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') step(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, [step, invite]);
  const back = lead.from === '' ? '#/' : lead.from;
  const over = stream.phase === 'over';
  useEffect(() => { if (over) keepLead(null); }, [over]);
  if (over) return <div data-together-over=""><p className="wk-note" role="status">{t('liturgy.together.ended')}</p><a className="wk-btn" href={back}>{t('liturgy.together.toText')}</a></div>;
  const end = async () => {
    if (!(await askText(t('liturgy.together.endAsk')))) return;
    setEnding(true); setError(null);
    try { await endTogether(lead.sessionId); window.location.hash = back; } catch (e) { setError(e instanceof Error ? e.message : t('common.failed')); setEnding(false); }
  };
  const time = stream.until === null ? null : fmtDate(stream.until, { hour: '2-digit', minute: '2-digit' }, t.lang);
  return (
    <div className="lit-together" data-together-lead="">
      <div className="lit-together-bar">
        <strong>{lead.title}</strong>
        <span className="lit-meta" data-together-present={stream.present ?? ''}>{t('liturgy.together.devices', { count: stream.present ?? 0 })}{time !== null && <> · {t('liturgy.together.until', { time })}</>}</span>
        <button type="button" className="wk-btn wk-btn-quiet" data-together-invite="" onClick={() => setInvite(true)}><Icon name="users" /> {t('liturgy.together.invite')}</button>
        <button type="button" className="wk-btn wk-btn-quiet" aria-pressed={now.paused} data-together-pause="" onClick={() => change({ paused: !now.paused })}>{t(now.paused ? 'liturgy.together.goOn' : 'liturgy.together.pause')}</button>
        <button type="button" className="wk-btn wk-btn-quiet" disabled={ending} data-together-end="" onClick={() => void end()}>{t('liturgy.together.end')}</button>
      </div>
      {doc !== null && <Which doc={doc} book={book} sheet={sheet?.sheet ?? null} part={now.place.part} onSheet={toSheet} />}
      {sheet === null && <Switch on={!now.mark} onChange={(only) => change({ mark: !only })} label={t('liturgy.together.onlyPage')} note={t('liturgy.together.onlyPageNote')} />}
      {(failed || stream.lost) && <p className="wk-warn" role="status">{t('liturgy.together.notSent')}</p>}
      {error !== null && <p className="wk-error" role="alert">{error}</p>}
      {doc === null ? <Loading label={t('liturgy.together.opening')} /> : sheet !== null && book !== null ? <SheetPages key={sheet.sheet} book={book} sheet={sheet.sheet} at={sheet.page} onPage={(page) => change({ sheet: { sheet: sheet.sheet, page } })} /> : <DocView doc={doc} place={placeIn(doc, now.place)} mark={now.mark} onLine={tap} />}
      <div className="lit-together-steps">
        <button type="button" className="wk-btn wk-btn-quiet" data-together-prev="" onClick={() => step(-1)}><Icon name="prev" /> {t('liturgy.together.previous')}</button>
        <button type="button" className="wk-btn" data-together-next="" onClick={() => step(1)}>{t('liturgy.together.next')} <Icon name="next" /></button>
      </div>
      {invite && <Invite lead={lead} time={time} onClose={() => { invited(); setInvite(false); }} />}
    </div>
  );
}

function Invite({ lead, time, onClose }: { lead: Lead; time: string | null; onClose: () => void }) {
  const t = useT();
  const link = linkOf(lead), [copied, setCopied] = useState(false);
  return (
    <Modal title={t('liturgy.together.invite')} onClose={onClose}>
      <div className="lit-together-invite">
        <p>{t('liturgy.together.inviteText')}{time !== null && <> {t('liturgy.together.openUntil', { time })}</>}</p>
        <QrCode value={link} size={220} />
        <button type="button" className="wk-btn wk-btn-quiet" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true), () => undefined)}>{t(copied ? 'liturgy.together.copied' : 'liturgy.together.copy')}</button>
        {lead.code !== null && <p>{t('liturgy.together.codeAt', { address: `${window.location.host}${window.location.pathname}#/${TOGETHER}` })}<br /><span className="lit-together-code" data-together-short="">{spacedCode(lead.code)}</span></p>}
        <a className="wk-btn" href={linkOf(lead, true)} target="_blank" rel="noopener" data-together-screen="">{t('liturgy.together.screen')}</a>
        <p className="lit-meta">{t('liturgy.together.screenNote')}</p>
      </div>
    </Modal>
  );
}
