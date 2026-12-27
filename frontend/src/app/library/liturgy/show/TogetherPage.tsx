/**
 * 2026-12-27 — `#/razem` („Together", documentation/LITURGY.md): with a link or the short code the page of whoever follows, without an account; in the tab
 * that started it the page of the leader. Both read the same stream; the leader writes the place.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

import { fromBase64Url } from '../../../core/crypto';
import { fmtDate, useT } from '../../../core/i18n';
import { connect, participantId, ticketFromAddress, ticketOf, type Credentials, type SessionEvent } from '../../../cogita/live';
import { askText } from '../../../ui/dialogs';
import { Icon } from '../../../ui/icons';
import { Loading } from '../../../ui/Loading';
import { Modal } from '../../../ui/Modal';
import { QrCode } from '../../../ui/QrCode';
import { Switch } from '../../../ui/Switch';
import { useWakeLock } from '../../../ui/wakeLock';
import { DocView } from './DocView';
import { ShowScreen } from './ShowScreen';
import { placeIn, samePlace, START, stepAfter, type Place, type ShowDoc } from './steps';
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

interface Look { readonly size: number; readonly dark: boolean | null; readonly explain: boolean }
const LOOK = 'recreatio.together.look';
const SIZES = [0.85, 1, 1.15, 1.35, 1.6, 1.9, 2.3];
const sizeOf = (look: Look) => ({ '--doc-size': SIZES[look.size] }) as CSSProperties;
function readLook(): Look {
  try { const l = JSON.parse(localStorage.getItem(LOOK) ?? '{}') as Partial<Look>; return { size: SIZES[l.size ?? 1] === undefined ? 1 : l.size ?? 1, dark: typeof l.dark === 'boolean' ? l.dark : null, explain: l.explain === true }; } catch { return { size: 1, dark: null, explain: false }; }
}

function FollowPage({ ticket, screen, onOther }: { ticket: Ticket; screen: boolean; onOther: () => void }) {
  const t = useT();
  const cred = useMemo<Credentials>(() => ({ join: ticket.join, participant: participantId(ticket.sessionId) }), [ticket]);
  const stream = useStream(ticket.sessionId, cred, ticket.key, true);
  const [look, setLook] = useState(readLook), [open, setOpen] = useState(false);
  const change = (next: Partial<Look>) => setLook((was) => { const now = { ...was, ...next }; try { localStorage.setItem(LOOK, JSON.stringify(now)); } catch { /* this time only */ } return now; });
  useWakeLock(stream.phase === 'here');
  const over = stream.phase === 'over';
  useEffect(() => { if (over) dropTicket(ticket.sessionId); }, [over, ticket.sessionId]);
  /* Dark or light only here, only as long as this page stands. */
  useEffect(() => {
    if (look.dark === null || screen) return undefined;
    const root = document.documentElement, was = root.dataset.mode;
    root.dataset.mode = look.dark ? 'dark' : 'light';
    return () => { if (was === undefined) delete root.dataset.mode; else root.dataset.mode = was; };
  }, [look.dark, screen]);

  if (over) return <div className="lit-follow" data-together-over=""><p className="wk-note" role="status">{t('liturgy.together.over')}</p><button type="button" className="wk-btn wk-btn-quiet" onClick={() => { window.history.replaceState(null, '', `#/${TOGETHER}`); onOther(); }}>{t('liturgy.together.other')}</button></div>;
  if (stream.phase === 'full') return <p className="wk-note" role="status" data-together-full="">{t('liturgy.together.full')}</p>;
  if (stream.doc === null) return <Loading label={t('liturgy.together.opening')} />;
  const place = stream.now === null ? START : stream.now.place;
  if (screen) return <ShowScreen doc={stream.doc} place={place} mark={stream.now?.mark === true} paused={stream.now?.paused === true} />;
  const dark = look.dark ?? document.documentElement.dataset.mode === 'dark';
  return (
    <div className="lit-follow lit-together" data-together-follow="" style={sizeOf(look)}>
      <div className="lit-together-bar">
        <strong>{stream.doc.title}</strong>
        {stream.lost && <span className="lit-meta" role="status">{t('liturgy.together.lost')}</span>}
        <button type="button" className="wk-btn wk-btn-quiet" aria-label={t('liturgy.together.smaller')} disabled={look.size === 0} onClick={() => change({ size: look.size - 1 })}><Icon name="minus" /></button>
        <button type="button" className="wk-btn wk-btn-quiet" aria-label={t('liturgy.together.larger')} disabled={look.size === SIZES.length - 1} onClick={() => change({ size: look.size + 1 })}><Icon name="plus" /></button>
        <button type="button" className="wk-btn wk-btn-quiet" aria-expanded={open} aria-label={t('liturgy.together.look')} onClick={() => setOpen(!open)}><Icon name="settings" /></button>
      </div>
      {open && <div className="lit-together-look">
        <Switch on={look.explain} onChange={(explain) => change({ explain })} label={t('liturgy.together.explain')} note={t('liturgy.together.explainNote')} />
        <Switch on={dark} onChange={(on) => change({ dark: on })} label={t('liturgy.together.dark')} />
      </div>}
      {stream.now?.paused === true && <p className="wk-note" role="status">{t('liturgy.together.paused')}</p>}
      <DocView doc={stream.doc} place={placeIn(stream.doc, place)} mark={stream.now?.mark === true} explain={look.explain} />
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
  const doc = stream.doc;
  useWakeLock(stream.phase === 'here');
  const change = useCallback((next: Partial<Now>) => { const to = { ...nowRef.current, ...next }; nowRef.current = to; setOwn(to); send(to); }, [send]);
  const step = useCallback((by: 1 | -1) => { if (doc === null) return; const to = stepAfter(doc, placeIn(doc, nowRef.current.place), by); if (to !== null) change({ place: to }); }, [doc, change]);
  const tap = useCallback((place: Place) => { if (!samePlace(place, nowRef.current.place) || !nowRef.current.mark) change({ place, mark: true }); }, [change]);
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
      <Switch on={!now.mark} onChange={(only) => change({ mark: !only })} label={t('liturgy.together.onlyPage')} note={t('liturgy.together.onlyPageNote')} />
      {(failed || stream.lost) && <p className="wk-warn" role="status">{t('liturgy.together.notSent')}</p>}
      {error !== null && <p className="wk-error" role="alert">{error}</p>}
      {doc === null ? <Loading label={t('liturgy.together.opening')} /> : <DocView doc={doc} place={placeIn(doc, now.place)} mark={now.mark} onLine={tap} />}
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
