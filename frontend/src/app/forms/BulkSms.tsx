/**
 * AN ALLE AUF EINMAL (2026-12-26) — die Nachricht der Liste an viele, über eine Zeit verteilt. Nur in der SMS-App des
 * Telefons: sie sendet selbst (`SmsBatches.java`), auch wenn sie zu ist, und führt Buch über JEDEN Empfänger.
 *
 * <b>Niemand fällt still heraus.</b> Vor dem Senden wird für jeden die fertige Nachricht gebaut (mit seinem Link). Wo
 * das nicht geht — ein Platzhalter ohne Antwort, kein Link —, steht der Mensch mit dem Grund da, und erst ein zweiter
 * Knopf sendet an die übrigen. Ebenso, wer keine der gewählten Nummern hat und wer dieselbe Nachricht schon bekam.
 */

import { useEffect, useMemo, useState } from 'react';

import { newId } from '../core/ids';
import { t as tr, useT } from '../core/i18n';
import { whoIsThere, WorkspaceError } from '../core/session';
import { nameIndex } from '../phone/contactStore';
import { chooseLine, contactsOf, useLineRules, usePhoneLines } from '../phone/lines';
import { Phone, type BatchRequest, type PhoneStatus } from '../phone/native';
import { smsParts } from '../phone/numbers';
import { aheadWhen, localInput } from '../phone/smsShared';
import { viewPath } from '../routes';
import { toast } from '../ui/dialogs';
import { Modal } from '../ui/Modal';
import type { DeskRow, Numbered } from './entryDesk';
import type { OpenField } from './form';
import { atNight, chosenPhones, endOf, SPREADS } from './smsKinds';

interface Target { readonly key: string; readonly row: DeskRow; readonly one: Numbered; readonly label: string }
type Item = BatchRequest['items'][number];
type Why = 'hole' | 'twice' | 'before' | 'error';
interface Left { readonly target: Target; readonly why: Why; readonly note: string }

/** Ein Platzhalter, der stehen blieb — so geht keine Nachricht an viele hinaus. */
const HOLE = /\{([^{}\n]+)\}/;

/** Wem dieses Formular schon genau diesen Text schickte (oder eben schickt): „Nummer|Text". */
async function alreadySent(source: string): Promise<ReadonlySet<string>> {
  const out = new Set<string>();
  const { batches } = await Phone.batches();
  for (const b of batches.filter((x) => x.source === source)) {
    for (const i of (await Phone.batch({ id: b.id })).items) {
      if (i.state === 'waiting' || i.state === 'sending' || i.state === 'sent' || i.state === 'delivered' || i.state === 'unsure') out.add(`${i.to}|${i.body}`);
    }
  }
  return out;
}

export default function BulkSms({ source, name, rows, off, fields, labelOf, draft, bodyFor, onClose, onStarted }: {
  /** Das Formular — unter dieser Herkunft findet es seine Wysyłki wieder. */
  source: string;
  name: string;
  rows: readonly DeskRow[];
  off: ReadonlySet<string>;
  fields: readonly OpenField[];
  labelOf: (one: Numbered) => string;
  /** Die Nachricht für einen, ohne Link — zum Zählen und Zeigen. */
  draft: (row: DeskRow) => string;
  /** Die fertige Nachricht, mit Link und Bestätigung — holt oder macht sie. */
  bodyFor: (row: DeskRow, one: Numbered) => Promise<string>;
  onClose: () => void;
  onStarted: () => void;
}) {
  const t = useT();
  const people = useMemo(() => rows.filter((r) => !r.s.hidden && r.s.withdrawnAt === null), [rows]);
  const targets = useMemo<readonly Target[]>(() => people.flatMap((row) => chosenPhones(row, off, fields)
    .map((one) => ({ key: `${row.s.registrationId}|${one.dial}`, row, one, label: labelOf(one) }))), [people, off, fields, labelOf]);
  const without = people.filter((r) => chosenPhones(r, off, fields).length === 0);

  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const chosen = targets.filter((x) => !skipped.has(x.key));
  const [status, setStatus] = useState<PhoneStatus | null>(null);
  const [subId, setSubId] = useState<number | null>(null);
  const [later, setLater] = useState(false);
  const [when, setWhen] = useState(() => localInput(Date.now() + 3_600_000));
  const [spread, setSpread] = useState<number>(60);
  const [done, setDone] = useState<number | null>(null);
  const [ready, setReady] = useState<{ readonly items: readonly Item[]; readonly left: readonly Left[] } | null>(null);
  const [again, setAgain] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  /* Dieselbe Kennung für jeden Versuch dieses Fensters: ein zweiter Tipp legt keine zweite Wysyłka an. */
  const [id] = useState(newId);

  useEffect(() => { void Phone.status().then(setStatus).catch(() => undefined); }, []);

  const sims = status?.sims ?? [];
  const sub = subId ?? status?.defaultSubId ?? sims[0]?.subId ?? -1;
  /* 2026-12-26 — mit zwei Karten geht jede von der Nummer hinaus, die für diesen Menschen gewählt ist (oder für seine Gruppe). */
  const lines = usePhoneLines();
  const { groupRules, threadRules } = useLineRules();
  const ownSub = async (): Promise<(to: string) => number | undefined> => {
    if (subId !== null || lines.length < 2) return () => undefined;
    const who = await whoIsThere();
    const contacts = nameIndex(who === null ? [] : await contactsOf(who));
    return (to) => {
      const choice = chooseLine({ peers: [to], lines, contacts, groupRules, threadRules });
      return choice.why === 'thread' || choice.why === 'group' ? choice.line?.subId : undefined;
    };
  };
  const start = later ? new Date(when).getTime() : Date.now();
  const startOk = !later || (Number.isFinite(start) && start > Date.now() && start < Date.now() + 60 * 86_400_000);
  const parts = useMemo(() => Math.max(1, ...people.slice(0, 200).map((r) => smsParts(draft(r)).parts)), [people, draft]);
  const end = startOk ? endOf(start, spread, chosen.length, parts) : start;
  const busy = done !== null;

  const start_ = async (items: readonly Item[]) => {
    setDone(items.length);
    try {
      await Phone.batchAdd({
        id, name, source, startAt: later ? start : Date.now(), windowMs: spread * 60_000, subId: sub, items,
        texts: { progress: tr('phoneSend.notice.progress'), done: tr('phoneSend.notice.done'), problems: tr('phoneSend.notice.problems') }
      });
      toast(t('phoneSend.bulk.started', { count: items.length }), { action: { label: t('phoneSend.bulk.show'), run: () => { window.location.hash = viewPath('sms', 'wysylka', id); } } });
      onStarted();
    } catch (e) {
      setFailed(e instanceof Error && e.message !== '' ? e.message : t('phoneSend.bulk.failed'));
      setDone(null);
    }
  };

  const prepare = async () => {
    setFailed(null);
    setDone(0);
    const items: Item[] = [];
    const left: Left[] = [];
    try {
      const before = await alreadySent(source);
      const subFor = await ownSub();
      const here = new Set<string>();
      for (const [i, target] of chosen.entries()) {
        setDone(i);
        let body: string;
        try {
          body = await bodyFor(target.row, target.one);
        } catch (e) {
          left.push({ target, why: 'error', note: e instanceof WorkspaceError ? e.message : t('phoneSend.bulk.noBody') });
          continue;
        }
        const hole = HOLE.exec(body);
        if (hole !== null) { left.push({ target, why: 'hole', note: t('phoneSend.bulk.hole', { hole: hole[0] }) }); continue; }
        const same = `${target.one.dial}|${body}`;
        if (here.has(same)) { left.push({ target, why: 'twice', note: t('phoneSend.bulk.twice') }); continue; }
        here.add(same);
        const from = subFor(target.one.dial);
        const item: Item = { key: target.key, to: target.one.dial, name: target.row.name, label: target.label, body, ...(from === undefined ? {} : { subId: from }) };
        if (before.has(same) && !again) { left.push({ target, why: 'before', note: t('phoneSend.bulk.before') }); continue; }
        items.push(item);
      }
    } catch (e) {
      setFailed(e instanceof Error && e.message !== '' ? e.message : t('phoneSend.bulk.failed'));
      setDone(null);
      return;
    }
    if (left.length === 0 && items.length > 0) { await start_(items); return; }
    setReady({ items, left });
    setDone(null);
  };

  const toggle = (keys: readonly string[], on: boolean) => setSkipped((had) => {
    const next = new Set(had);
    for (const k of keys) if (on) next.delete(k); else next.add(k);
    return next;
  });

  if (ready !== null) {
    const { items, left } = ready;
    return (
      <Modal title={t('phoneSend.bulk.title')} onClose={onClose}>
        <p className="wk-warn">{t('phoneSend.bulk.left', { count: left.length })}</p>
        <ul className="wk-bulk-list">
          {left.map((x) => <li key={x.target.key}><span><strong>{x.target.row.name}</strong> <small>{x.target.one.shown}</small></span><small>{x.note}</small></li>)}
        </ul>
        {left.some((x) => x.why === 'before') && (
          <label className="wk-check"><input type="checkbox" checked={again} disabled={busy} onChange={(e) => setAgain(e.target.checked)} /><span>{t('phoneSend.bulk.again')}</span></label>
        )}
        {failed !== null && <p className="wk-error">{failed}</p>}
        <div className="wk-actions">
          {again
            ? <button type="button" className="wk-btn" disabled={busy} onClick={() => { setReady(null); void prepare(); }}>{t('phoneSend.bulk.prepareAgain')}</button>
            : <button type="button" className="wk-btn" disabled={busy || items.length === 0} onClick={() => void start_(items)}>{t('phoneSend.bulk.sendRest', { count: items.length })}</button>}
          <button type="button" className="wk-link-btn" disabled={busy} onClick={() => { setAgain(false); setReady(null); }}>{t('common.back')}</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={t('phoneSend.bulk.title')} onClose={busy ? () => undefined : onClose}>
      {status !== null && !status.defaultSms && <p className="wk-warn">{t('phoneSms.compose.notDefault')}</p>}

      <details className="wk-fold">
        <summary>{t('phoneSend.bulk.to', { count: chosen.length })}</summary>
        <div className="wk-actions">
          <button type="button" className="wk-link-btn" disabled={busy} onClick={() => toggle(targets.map((x) => x.key), true)}>{t('phoneSend.bulk.all')}</button>
          <button type="button" className="wk-link-btn" disabled={busy} onClick={() => toggle(targets.map((x) => x.key), false)}>{t('phoneSend.bulk.none')}</button>
        </div>
        <ul className="wk-bulk-list">
          {targets.map((x) => (
            <li key={x.key}>
              <label className="wk-check">
                <input type="checkbox" checked={!skipped.has(x.key)} disabled={busy} onChange={(e) => toggle([x.key], e.target.checked)} />
                <span><strong>{x.row.name}</strong> <small>{x.one.shown} · {x.label}</small></span>
              </label>
            </li>
          ))}
        </ul>
      </details>
      {without.length > 0 && (
        <details className="wk-fold">
          <summary>{t('phoneSend.bulk.without', { count: without.length })}</summary>
          <ul className="wk-bulk-list">{without.map((r) => <li key={r.s.registrationId}>{r.name}</li>)}</ul>
        </details>
      )}

      <label className="wk-field">
        <span>{t('phoneSend.bulk.spread')}</span>
        <select value={spread} disabled={busy} onChange={(e) => setSpread(Number(e.target.value))}>
          {SPREADS.map((m) => (
            <option key={m} value={m}>
              {m === 0 ? t('phoneSend.bulk.fast') : m < 60 ? t('phoneSend.bulk.minutes', { count: m }) : t('phoneSend.bulk.hours', { count: m / 60 })}
            </option>
          ))}
        </select>
        <small>{t('phoneSend.bulk.random')}</small>
      </label>

      <div className="wk-field" role="radiogroup" aria-label={t('phoneSend.bulk.start')}>
        <span>{t('phoneSend.bulk.start')}</span>
        <label className="wk-check"><input type="radio" checked={!later} disabled={busy} onChange={() => setLater(false)} /><span>{t('phoneSend.bulk.now')}</span></label>
        <label className="wk-check"><input type="radio" checked={later} disabled={busy} onChange={() => setLater(true)} /><span>{t('phoneSend.bulk.at')}</span></label>
        {later && <input type="datetime-local" aria-label={t('phoneChat.plan.exact')} value={when} disabled={busy} onChange={(e) => setWhen(e.target.value)} />}
      </div>

      {sims.length > 1 && (
        <label className="wk-field">
          <span>{t('phoneSend.bulk.from')}</span>
          <select value={subId ?? ''} disabled={busy} onChange={(e) => setSubId(e.target.value === '' ? null : Number(e.target.value))}>
            <option value="">{t('phoneSend.bulk.fromOwn', { name: sims.find((s) => s.subId === sub)?.name ?? '' })}</option>
            {sims.map((s) => <option key={s.subId} value={s.subId}>{s.name}{s.number !== null && s.number !== '' ? ` · ${s.number}` : ''}</option>)}
          </select>
        </label>
      )}

      {chosen.length > 0 && startOk && (
        <p>
          {t('phoneSend.bulk.sum', { count: chosen.length, end: aheadWhen(end) })}
          {parts > 1 ? ` ${t('phoneSend.bulk.parts', { count: parts })}` : ''}
        </p>
      )}
      {chosen.length > 0 && startOk && atNight(start, end) && <p className="wk-warn">{t('phoneSend.bulk.night')}</p>}
      {!startOk && <p className="wk-warn">{t('phoneChat.plan.future')}</p>}
      {failed !== null && <p className="wk-error">{failed}</p>}

      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={busy || chosen.length === 0 || !startOk || status?.defaultSms !== true} onClick={() => void prepare()}>
          {busy ? t('phoneSend.bulk.preparing', { done: done + 1, total: chosen.length }) : t('phoneSend.bulk.send', { count: chosen.length })}
        </button>
        <button type="button" className="wk-link-btn" disabled={busy} onClick={onClose}>{t('common.cancel')}</button>
      </div>
    </Modal>
  );
}
