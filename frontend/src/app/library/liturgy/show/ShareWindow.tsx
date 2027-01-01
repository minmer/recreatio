/**
 * 2026-12-28 (documentation/LITURGY.md, „Share by link") — THE WINDOW OF A LINK. One question at a time: do I lead or does everybody go at their own pace, for how
 * long, and which sheet music goes along. What is still closed is named with its collection; whoever writes there opens it here with one press, nobody opens it
 * unasked. Below it the links that are open now, each with its end.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { fmtDate, fmtNumber, useT } from '../../../core/i18n';
import type { Me } from '../../../core/me';
import { DEFAULT_JOIN_MINUTES } from '../../../cogita/sessionLink';
import { LifetimeSelect } from '../../../cogita/SessionLinkPanel';
import { hostOf } from '../../../cogita/sessionCore';
import { askText } from '../../../ui/dialogs';
import { QrCode } from '../../../ui/QrCode';
import { Segment } from '../../../ui/Segment';
import { Switch } from '../../../ui/Switch';
import { loadedStores, type LibraryStore } from '../../libraryStore';
import { storeById } from '../rooms';
import { LIVE_DEVICES } from '../schema';
import { DAYS, makePages, MOST_MB, myLinks, openItems, standing, type Item, type MyLink, type Standing } from './share';
import { sheetsOf, shownOf, withSheets, type SheetRef } from './sheets';
import type { ShowSource } from './source';
import { endTogether, leading, startTogether, TOGETHER, type Started } from './together';
import { heldBack } from '../../rights/goesOut';
import './together.css';

export interface ShareProps { readonly me: Me; readonly store: LibraryStore; readonly writes: boolean; readonly source: () => ShowSource | null; readonly storeFor?: (libraryId: string) => LibraryStore | undefined }
type Step = { readonly what: 'pages'; readonly title: string; readonly page: number; readonly of: number } | { readonly what: 'send'; readonly sent: number; readonly all: number } | { readonly what: 'wait' };
/** More sheets than these are not taken along unasked (a whole songbook). */
const BY_ITSELF = 8;
const said = (e: unknown, or: string): string => (e instanceof Error && e.message !== '' ? e.message : or);

export function ShareWindow({ me, store, writes, source, storeFor }: ShareProps) {
  const t = useT();
  const [made] = useState(source);
  const homeOf = useCallback((id: string) => (id === store.libraryId ? store : storeFor?.(id) ?? storeById(id)), [store, storeFor]);
  const refs = useMemo(() => (made?.music === undefined ? [] : sheetsOf(made.music, loadedStores().flatMap((s) => [...s.all()]))), [made]), shown = useMemo(() => shownOf(refs), [refs]);
  const [way, setWay] = useState<'own' | 'led'>('own'), [days, setDays] = useState<number>(7), [minutes, setMinutes] = useState(DEFAULT_JOIN_MINUTES);
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set(shown.length > BY_ITSELF ? [] : shown.map((r) => r.key))), [words, setWords] = useState(true);
  const [raw, setRaw] = useState<ReadonlySet<string>>(new Set()), [cannot, setCannot] = useState<readonly SheetRef[]>([]);
  const [now, setNow] = useState<Standing | null>(null), [step, setStep] = useState<Step | null>(null), [failed, setFailed] = useState<string | null>(null), [done, setDone] = useState<Started | null>(null), [turn, setTurn] = useState(0);
  const running = useRef<AbortController | null>(null);
  useEffect(() => () => running.current?.abort(), []);
  const look = useCallback(() => (made === null ? Promise.resolve(null) : standing(made.from, shown, homeOf)), [made, shown, homeOf]);
  useEffect(() => { let here = true; look().then((s) => { if (here) setNow(s); }, (e: unknown) => { if (here) setFailed(said(e, t('common.failed'))); }); return () => { here = false; }; }, [look, t]);

  if (made === null) return <p className="wk-note">{t('liturgy.together.nothing')}</p>;
  if (done !== null) return <Done of={done} />;

  const hasWords = made.doc.parts.some((p) => p.steps.length > 0), withWords = hasWords && (words || shown.length === 0);
  /* May this item go out in this way? A link for days needs somebody who writes in its collection. */
  const may = (i: Item) => (i.open || i.mine) && i.entryId !== null && (way === 'led' || i.mine);
  const scoreOf = (r: SheetRef) => now?.items.find((i) => i.kind === 'score' && i.entryId === r.entry);
  const free = (r: SheetRef) => { const i = scoreOf(r); return i !== undefined && may(i); };
  const going = shown.filter((r) => picked.has(r.key) && free(r));
  const needed = (now?.items ?? []).filter((i) => (i.kind === 'edition' ? withWords : going.some((r) => r.entry === i.entryId)));
  const stopped = needed.filter((i) => !may(i)), closed = needed.filter((i) => !i.open && may(i));
  const here = leading(), empty = !withWords && going.length === 0, busy = step !== null;
  const devices = needed.length === 0 ? LIVE_DEVICES : Math.min(...needed.map((i) => i.devices));
  const pick = (key: string, on: boolean) => setPicked((was) => { const next = new Set(was); if (on) next.add(key); else next.delete(key); return next; });
  const nameOf = (r: SheetRef) => [r.title, r.label].filter((x) => x !== '').join(' · ');

  const go = async () => {
    const control = new AbortController();
    running.current = control;
    setFailed(null); setCannot([]); setStep({ what: 'wait' });
    try {
      /* What a record keeps back goes to nobody's screen, also when the edition said yes to showing it. */
      const held = heldBack([...needed.flatMap((i) => (i.entryId === null ? [] : [{ libraryId: i.libraryId, entry: i.entryId }])), ...(withWords ? [...(now?.own ?? []).map((entry) => ({ entry })), ...(made.music ?? []).flatMap((x) => (x.text === undefined ? [] : [{ libraryId: x.libraryId, text: x.text }]))] : [])], 'live');
      if (held.length > 0) throw new Error(t('rights.out.notShown', { count: held.length, list: held.join(', ') }));
      if (closed.length > 0) { await openItems(closed, homeOf); setNow(await look()); }
      const ready = await makePages(going, raw, homeOf, (title, page, of) => setStep({ what: 'pages', title, page, of }), control.signal);
      if (ready.cannot.length > 0) { setCannot(ready.cannot); setStep(null); return; }
      setStep({ what: 'wait' });
      const texts = new Set<string>([...(withWords ? now?.own ?? [] : []), ...needed.flatMap((i) => (i.entryId === null ? [] : [i.entryId]))]);
      let areaId = store.areaId, epoch: number, key: Uint8Array;
      if (writes) ({ epoch, key } = await store.writeKeyNow());
      else {
        /* A collection I only read: the session belongs to my own area. */
        const [{ personalArea }, { myEpochKeys }] = await Promise.all([import('../../../cogita/holders'), import('../../../areas/area')]);
        const own = await personalArea(), keys = own === null ? new Map<number, Uint8Array>() : await myEpochKeys(me.ring, own);
        if (own === null || keys.size === 0) throw new Error(t('liturgy.together.noArea'));
        areaId = own; epoch = Math.max(...keys.keys()); key = keys.get(epoch)!;
      }
      const full = withSheets(made.doc, going), parts = (withWords ? full.parts : full.parts.map((p) => ({ ...p, steps: [] }))).filter((p) => p.steps.length > 0 || p.sheets !== undefined);
      const link = await startTogether({ doc: { ...full, parts }, sheets: ready.sheets, texts: [...texts], areaId, areaKey: key, epoch, hostRoleId: hostOf(me).id, ...(way === 'own' ? { days } : { minutes }), devices, from: window.location.hash, told: (sent, all) => setStep(all === 0 ? { what: 'wait' } : { what: 'send', sent, all }), signal: control.signal });
      if (way === 'led') { window.location.hash = `#/${TOGETHER}`; return; }
      setDone(link); setStep(null);
    } catch (e) { if (!control.signal.aborted) setFailed(said(e, t('common.failed'))); setStep(null); setTurn((n) => n + 1); }
  };

  return (
    <div className="lit-share" data-share={now === null ? 'asking' : stopped.length > 0 ? 'stopped' : closed.length > 0 ? 'closed' : 'open'}>
      <Segment now={way} busy={busy} options={[{ value: 'own', label: t('liturgy.share.own') }, { value: 'led', label: t('liturgy.share.led') }]} onPick={(v) => { setWay(v); setFailed(null); }} />
      <p>{t(way === 'own' ? 'liturgy.share.ownNote' : 'liturgy.share.ledNote')}</p>
      {way === 'own'
        ? <label className="wk-field"><span>{t('liturgy.together.howLong')}</span><select value={days} disabled={busy} data-share-days="" onChange={(e) => setDays(Number(e.target.value))}>{DAYS.map((d) => <option key={d} value={d}>{t(`liturgy.share.days.${d}`)}</option>)}</select></label>
        : <LifetimeSelect value={minutes} onChange={setMinutes} label={t('liturgy.together.howLong')} data="together" />}
      <p className="lit-meta">{t('liturgy.share.most', { count: devices })}</p>
      {refs.length > 0 && <fieldset className="wk-field" disabled={busy}>
        <legend>{t('liturgy.share.what')}</legend>
        <ul className="lit-share-list" data-share-sheets={shown.length}>
          {hasWords && shown.length > 0 && <li><Switch on={words} onChange={setWords} disabled={busy} label={t('liturgy.share.words')} /></li>}
          {shown.map((r) => { const i = scoreOf(r), ok = now === null || free(r); return <li key={r.key}><Switch on={picked.has(r.key) && ok} disabled={busy || !ok} onChange={(on) => pick(r.key, on)} label={nameOf(r)} {...(ok || i === undefined ? {} : { note: t(i.open ? 'liturgy.share.ownWho' : 'liturgy.share.who', { collection: i.collection }) })} /></li>; })}
          {refs.filter((r) => r.kind === 'none').map((r) => <li key={r.key} className="lit-meta">{t('liturgy.share.noPages', { name: nameOf(r) })}</li>)}
        </ul>
        {shown.length > BY_ITSELF && <p><button type="button" className="wk-link-btn" onClick={() => setPicked(new Set(shown.map((r) => r.key)))}>{t('liturgy.share.all')}</button> · <button type="button" className="wk-link-btn" onClick={() => setPicked(new Set())}>{t('liturgy.share.none')}</button></p>}
        {shown.length > 0 && <p className="lit-meta">{t('liturgy.share.limit', { most: MOST_MB })}</p>}
      </fieldset>}

      {cannot.length > 0 && <div className="wk-note" role="alert" data-share-cannot="">
        <p>{t('liturgy.share.cannot', { count: cannot.length })}</p>
        <ul className="lit-share-list">{cannot.map((r) => <li key={r.key}><Switch on={raw.has(r.key)} onChange={(on) => setRaw((was) => { const next = new Set(was); if (on) next.add(r.key); else next.delete(r.key); return next; })} label={t('liturgy.share.asFile', { name: nameOf(r) })} note={t('liturgy.share.asFileNote')} /></li>)}</ul>
        <button type="button" className="wk-btn wk-btn-quiet" onClick={() => { setPicked((was) => new Set([...was].filter((k) => !cannot.some((c) => c.key === k && !raw.has(k))))); setCannot([]); }}>{t('liturgy.share.takeOver')}</button>
      </div>}

      {now !== null && cannot.length === 0 && (stopped.length > 0
        ? <div className="wk-note" data-share-stopped="">
          <p>{t(stopped.some((i) => !i.open) ? 'liturgy.share.stopped' : 'liturgy.share.stoppedOwn')}</p>
          <ul className="lit-share-list">{stopped.map((i) => <li key={`${i.libraryId}/${i.id}`}><strong>{i.title}</strong><br />{t(i.open ? 'liturgy.share.ownWho' : 'liturgy.share.who', { collection: i.collection })}</li>)}</ul>
          <p>{t('liturgy.share.screenStays')}</p>
        </div>
        : <>
          {closed.length > 0 && <div className="wk-note" data-share-closed={closed.length}>
            <p>{t('liturgy.share.closed')}</p>
            <ul className="lit-share-list">{closed.map((i) => <li key={`${i.libraryId}/${i.id}`}><strong>{i.title}</strong> · {t(i.kind === 'score' ? 'liturgy.share.aScore' : 'liturgy.share.anEdition', { collection: i.collection })}</li>)}</ul>
            <p>{t('liturgy.share.closedMeans')}</p>
          </div>}
          {way === 'led' && here !== null && <p className="wk-note"><a href={`#/${TOGETHER}`}>{t('liturgy.together.runs', { title: here.title })}</a></p>}
          {!busy && <button type="button" className="wk-btn" disabled={empty || (way === 'led' && here !== null)} data-share-go="" onClick={() => void go()}>{t(closed.length > 0 ? 'liturgy.share.openAndGo' : way === 'own' ? 'liturgy.share.go' : 'liturgy.together.start')}</button>}
        </>)}
      {step !== null && <div role="status" data-share-step={step.what}>
        <p>{step.what === 'pages' ? (step.of === 0 ? t('liturgy.share.opening', { title: step.title }) : t('liturgy.share.making', { title: step.title, page: step.page, of: step.of })) : step.what === 'send' ? t('liturgy.share.sending', { percent: Math.round((100 * step.sent) / step.all) }) : t('liturgy.share.wait')}</p>
        {step.what === 'send' && <progress max={step.all} value={step.sent} aria-label={t('liturgy.share.wait')} />}
        <button type="button" className="wk-btn wk-btn-quiet" onClick={() => running.current?.abort()}>{t('common.cancel')}</button>
      </div>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <MyLinks key={turn} me={me} />
    </div>
  );
}

/** The link, to be shown and to be sent. */
function LinkBox({ link }: { link: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return <>
    <QrCode value={link} size={220} />
    <button type="button" className="wk-btn wk-btn-quiet" data-share-copy={link} onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true), () => undefined)}>{t(copied ? 'liturgy.together.copied' : 'liturgy.together.copy')}</button>
  </>;
}
const day = (t: ReturnType<typeof useT>, until: Date): string => fmtDate(until, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }, t.lang);
function Done({ of }: { of: Started }) {
  const t = useT();
  return (
    <div className="lit-share-done" data-share-done="">
      <p>{t('liturgy.together.inviteText')}{of.until !== null && <> {t('liturgy.share.openUntil', { date: day(t, of.until) })}</>}</p>
      <LinkBox link={of.link} />
      <p className="lit-meta">{t('liturgy.share.whoever')}</p>
    </div>
  );
}

/** What is open now, from every place: the link again, and its end. */
function MyLinks({ me }: { me: Me }) {
  const t = useT();
  const [rows, setRows] = useState<readonly MyLink[]>([]), [open, setOpen] = useState<string | null>(null), [failed, setFailed] = useState<string | null>(null);
  const load = useCallback(() => myLinks(me).then(setRows), [me]);
  useEffect(() => { void load().catch(() => undefined); }, [load]);
  if (rows.length === 0) return null;
  const end = async (row: MyLink) => {
    if (!(await askText(t(row.own ? 'liturgy.share.endAsk' : 'liturgy.together.endAsk')))) return;
    try { setFailed(null); await endTogether(row.sessionId); await load(); } catch (e) { setFailed(said(e, t('common.failed'))); }
  };
  return (
    <section className="lit-share-links" data-share-links={rows.length}>
      <h3>{t('liturgy.share.mine')}</h3>
      <ul className="lit-share-list">
        {rows.map((r) => <li key={r.sessionId}>
          <strong>{r.title}</strong> <span className="lit-meta">{[t(r.own ? 'liturgy.share.own' : 'liturgy.share.led'), r.until === null ? '' : t('liturgy.share.until', { date: day(t, r.until) }), r.bytes < 50_000 ? '' : t('liturgy.share.size', { size: fmtNumber(r.bytes / 1024 / 1024, { minimumFractionDigits: 1, maximumFractionDigits: 1 }, t.lang) })].filter((x) => x !== '').join(' · ')}</span>
          <div className="wk-actions">
            {r.link !== null && <button type="button" className="wk-link-btn" aria-expanded={open === r.sessionId} onClick={() => setOpen(open === r.sessionId ? null : r.sessionId)}>{t(open === r.sessionId ? 'liturgy.share.hide' : 'liturgy.share.again')}</button>}
            <button type="button" className="wk-link-btn" data-share-end={r.sessionId} onClick={() => void end(r)}>{t('liturgy.together.end')}</button>
          </div>
          {open === r.sessionId && r.link !== null && <div className="lit-share-done"><LinkBox link={r.link} /></div>}
        </li>)}
      </ul>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </section>
  );
}
