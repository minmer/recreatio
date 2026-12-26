/**
 * WYSYŁANIE (2026-12-26) — alles, was hinaussoll und nicht (oder noch nicht) hinaus ist, an einer Stelle:
 *
 * <code>
 *   #/workspace/sms/wysylka           nicht gesendete (ganz zu lesen: noch einmal, bearbeiten, nicht senden) ·
 *                                     geplante · die Wysyłki
 *   #/workspace/sms/wysylka/<kennung>  eine Wysyłka: jeder Empfänger mit seinem Stand
 * </code>
 *
 * Eine Wysyłka (viele SMS aus einem Formular, über eine Zeit verteilt) führt das Telefon selbst (`SmsBatches.java`),
 * auch wenn die App zu ist. Hier steht zu JEDEM Empfänger, was daraus wurde: gesendet (das Netz hat sie angenommen),
 * doręczona (das Telefon des Empfängers hat sie bestätigt), nicht gesendet, unklar.
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { useCrumbs } from '../shell/crumbTrail';
import { viewPath } from '../routes';
import { useT } from '../core/i18n';
import { ask, toast } from '../ui/dialogs';
import { cls, Icon } from '../chat/ChatKit';
import type { IconName } from '../ui/icons';
import { Loading } from '../ui/Loading';
import { PageHeader } from '../ui/PageHeader';
import { Phone, type Batch, type BatchHold, type BatchItem, type BatchState, type BatchSummary, type NativeMessage, type ScheduledEntry } from './native';
import { phoneShown } from './numbers';
import { failedItem, onBatches, OUTGOING, tallyOf, tallyText, useBatches, useUnsentList } from './outgoingState';
import { aheadWhen, shortWhen, timeOf } from './smsShared';
import { editAgain, giveUp, sendAgain } from './unsent';
import './phone.css';

const failedToast = (e: unknown, fallback: string) => toast(e instanceof Error && e.message !== '' ? e.message : fallback, { kind: 'error' });

/* -- Die Leiste über den Gesprächen ------------------------------------------------------------- */

/** Eine fertige Wysyłka steht noch einen Tag da: „Wszystkie wysłane" will man gesehen haben. */
const SHOW_DONE_MS = 24 * 3600_000;

/** Nur, wenn es etwas zu sagen gibt: nicht gesendete, eine laufende Wysyłka, eine mit Fehlern, eine eben fertige. */
export function OutgoingBar({ unsent }: { unsent: number }) {
  const t = useT();
  const { batches, hold } = useBatches();
  const shown = batches.filter((b) => {
    const x = tallyOf(b);
    return x.ahead > 0 || Date.now() - b.createdAt < SHOW_DONE_MS;
  });
  if (unsent === 0 && shown.length === 0) return null;
  return (
    <div className="ph-out" role="status">
      {unsent > 0 && (
        <a className="ph-out-line is-bad" href={viewPath('sms', OUTGOING)}>
          <Icon name="alert" /><span>{t('phoneSend.bar.unsent', { count: unsent })}</span><Icon name="next" />
        </a>
      )}
      {shown.map((b) => <BatchLine key={b.id} batch={b} hold={hold} />)}
    </div>
  );
}

/** Eine Wysyłka in einer Zeile — in der Leiste, auf der Seite, im Formular. */
export function BatchLine({ batch, hold }: { batch: BatchSummary; hold: BatchHold | null }) {
  const t = useT();
  const x = tallyOf(batch);
  const bad = x.bad + x.unsure > 0;
  const icon: IconName = x.ahead > 0 ? (batch.paused ? 'pause' : 'clock') : bad ? 'alert' : 'check';
  return (
    <a className={cls('ph-out-line', bad && 'is-bad')} href={viewPath('sms', OUTGOING, batch.id)}>
      <Icon name={icon} />
      <span>
        <strong>{batch.name !== '' ? batch.name : t('phoneSend.batch.unnamed')}</strong> · {tallyText(x)}
        {x.ahead > 0 && <small>{whenText(batch, hold, t)}</small>}
      </span>
      <Icon name="next" />
    </a>
  );
}

function whenText(batch: BatchSummary, hold: BatchHold | null, t: ReturnType<typeof useT>): string {
  if (batch.paused) return t('phoneSend.batch.paused');
  if (hold !== null) return t(`phoneSend.hold.${hold}`);
  if (batch.lastAt === null) return t('phoneSend.batch.finishing');
  if (batch.nextAt !== null && batch.nextAt > Date.now() + 60_000 && tallyOf(batch).sent === 0) {
    return t('phoneSend.batch.fromTo', { from: aheadWhen(batch.nextAt), to: aheadWhen(Math.max(batch.lastAt, Date.now())) });
  }
  return t('phoneSend.batch.until', { to: aheadWhen(Math.max(batch.lastAt, Date.now())) });
}

/* -- Die Seite ------------------------------------------------------------------------------------ */

export function OutgoingView({ trail }: { trail: readonly string[] }) {
  return trail[0] === undefined ? <Everything /> : <BatchPage key={trail[0]} id={trail[0]} />;
}

function Section({ title, empty, children }: { title: string; empty?: string; children?: ReactNode }) {
  return (
    <section className="ph-out-section">
      <h2 className="wk-h2">{title}</h2>
      {empty !== undefined ? <p className="wk-empty">{empty}</p> : children}
    </section>
  );
}

/** Wie die Empfänger heissen (Adressbuch des Telefons). */
function useWho(numbers: readonly string[]): (list: readonly string[]) => string {
  const t = useT();
  const [names, setNames] = useState<Readonly<Record<string, string>>>({});
  const key = [...new Set(numbers)].sort().join('|');
  useEffect(() => {
    if (key === '') return undefined;
    let alive = true;
    void Phone.lookup({ numbers: key.split('|') }).then((r) => { if (alive) setNames(r.names); }).catch(() => undefined);
    return () => { alive = false; };
  }, [key]);
  return (list) => (list.length === 0 ? t('phoneSms.noNumber') : list.map((n) => names[n] ?? phoneShown(n)).join(', '));
}

function Everything() {
  const t = useT();
  const { unsent, planned, reload } = useUnsentList();
  const { batches, hold } = useBatches();
  useCrumbs([{ label: t('phoneSend.title'), href: null }]);
  useEffect(() => {
    let handle: { remove: () => Promise<void> } | null = null;
    let alive = true;
    void Phone.addListener('smsChanged', () => { if (alive) reload(); }).then((h) => { if (alive) handle = h; else void h.remove(); }).catch(() => undefined);
    return () => { alive = false; void handle?.remove(); };
  }, [reload]);
  const who = useWho([...(unsent ?? []).flatMap((m) => m.peers), ...planned.flatMap((p) => p.to)]);

  return (
    <div className="ph-out-page">
      <PageHeader title={t('phoneSend.title')} />
      <Section title={t('phoneSend.unsent.title')} empty={unsent !== null && unsent.length === 0 ? t('phoneSend.unsent.none') : undefined}>
        {unsent === null ? <Loading label={t('common.loading')} lines={2} />
          : <ul className="ph-out-list">{unsent.map((m) => <Unsent key={m.id} m={m} name={who(m.peers)} onDone={reload} />)}</ul>}
      </Section>
      {planned.length > 0 && (
        <Section title={t('phoneSend.planned.title')}>
          <ul className="ph-out-list">{planned.map((p) => <Planned key={p.id} p={p} name={who(p.to)} onDone={reload} />)}</ul>
        </Section>
      )}
      <Section title={t('phoneSend.batch.title')} empty={batches.length === 0 ? t('phoneSend.batch.none') : undefined}>
        <div className="ph-out">{batches.map((b) => <BatchLine key={b.id} batch={b} hold={hold} />)}</div>
      </Section>
    </div>
  );
}

/** Heute nur die Uhrzeit, sonst der Tag und die Uhrzeit. */
const pastWhen = (at: number): string => (shortWhen(at) === timeOf(at) ? timeOf(at) : `${shortWhen(at)} ${timeOf(at)}`);

/** Eine nicht gesendete, ganz zu lesen — mit den drei Handgriffen. */
function Unsent({ m, name, onDone }: { m: NativeMessage; name: string; onDone: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const act = (todo: () => Promise<unknown>) => { setBusy(true); void todo().finally(() => { setBusy(false); onDone(); }); };
  const sms = m.kind === 'sms' && m.peers.length > 0;
  return (
    <li className="ph-out-item" data-unsent={m.id}>
      <header><a className="wk-link" href={viewPath('sms', m.threadId)}>{name}</a><time>{pastWhen(m.date)}</time></header>
      <p className="ph-out-text">{m.body !== '' ? m.body : t('phoneSend.unsent.media')}</p>
      <div className="wk-actions">
        {sms && <button type="button" className="wk-btn wk-btn-small" disabled={busy} onClick={() => act(() => sendAgain(m))}>{t('phoneSms.mms.resend')}</button>}
        {sms && <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={busy} onClick={() => act(() => editAgain(m))}>{t('common.edit')}</button>}
        <button type="button" className="wk-link-btn wk-danger-link" disabled={busy} onClick={() => act(() => giveUp(m))}>{t('phoneSend.unsent.drop')}</button>
      </div>
    </li>
  );
}

function Planned({ p, name, onDone }: { p: ScheduledEntry; name: string; onDone: () => void }) {
  const t = useT();
  const failed = p.state === 'failed';
  const cancel = async () => {
    if (failed) { await Phone.forgetScheduled({ id: p.id }).catch(() => undefined); onDone(); return; }
    if (!await ask({ title: t('phoneSms.thread.cancelAsk'), confirm: t('phoneSms.thread.cancel'), danger: true })) return;
    const { removed } = await Phone.unschedule({ id: p.id });
    if (!removed) toast(t('phoneSms.thread.onItsWay'));
    onDone();
  };
  return (
    <li className="ph-out-item">
      <header>
        <a className="wk-link" href={viewPath('sms', p.threadId)}>{name}</a>
        <span className={failed ? 'ph-out-bad' : undefined}>{failed ? t('phoneSms.planned.failed') : p.state === 'sending' ? t('phoneSms.planned.sending') : aheadWhen(p.sendAt)}</span>
      </header>
      <p className="ph-out-text">{p.body}</p>
      {p.state !== 'sending' && !(failed && p.outboxId !== undefined) && (
        <div className="wk-actions">
          <button type="button" className="wk-link-btn wk-danger-link" onClick={() => void cancel().catch((e: unknown) => failedToast(e, t('common.failed')))}>
            {failed ? t('phoneSms.planned.hide') : t('phoneSms.thread.cancel')}
          </button>
        </div>
      )}
    </li>
  );
}

/* -- Eine Wysyłka --------------------------------------------------------------------------------- */

const BAD: readonly BatchState[] = ['failed', 'undelivered', 'unsure'];
const AHEAD: readonly BatchState[] = ['sending', 'waiting'];

/** Woran es lag (die Kennzahl des Telefons) — was man selbst ändern kann, steht in Worten da. */
function reasonOf(i: BatchItem, t: ReturnType<typeof useT>): string | null {
  if (i.state === 'undelivered') return t('phoneSend.item.undeliveredWhy');
  if (i.state === 'unsure') return t('phoneSend.item.unsureWhy');
  if (i.state !== 'failed') return i.state === 'waiting' && i.tries > 0 ? t('phoneSend.item.again', { count: i.tries }) : null;
  if (i.code === 2) return t('phoneSend.item.radio');
  if (i.code === 4) return t('phoneSend.item.signal');
  if (i.code === 7 || i.code === 8) return t('phoneSend.item.short');
  return t('phoneSend.item.code', { code: i.code ?? '?' });
}

const stateTime = (i: BatchItem): string | null =>
  i.state === 'waiting' ? aheadWhen(i.at)
    : i.state === 'delivered' && i.deliveredAt !== undefined ? timeOf(i.deliveredAt)
    : i.sentAt !== undefined && (i.state === 'sent' || i.state === 'delivered') ? timeOf(i.sentAt) : null;

function BatchPage({ id }: { id: string }) {
  const t = useT();
  const [batch, setBatch] = useState<Batch | null>(null);
  const [gone, setGone] = useState(false);
  const { hold } = useBatches();
  useCrumbs([{ label: t('phoneSend.title'), href: viewPath('sms', OUTGOING) }, { label: batch?.name || t('phoneSend.batch.unnamed'), href: null }]);
  const load = useCallback(() => {
    void Phone.batch({ id }).then(setBatch).catch(() => setGone(true));
  }, [id]);
  useEffect(() => { load(); return onBatches(load); }, [load]);

  if (gone) return <p className="wk-empty">{t('phoneSend.batch.gone')}</p>;
  if (batch === null) return <Loading label={t('common.loading')} />;

  const x = tallyOf(batch);
  const failed = batch.items.filter(failedItem);
  const act = (todo: () => Promise<unknown>) => { void todo().then(load, (e: unknown) => failedToast(e, t('common.failed'))); };
  const cancelRest = async () => {
    if (!await ask({ title: t('phoneSend.batch.cancelAsk', { count: x.ahead }), body: t('phoneSend.batch.cancelBody'), confirm: t('phoneSend.batch.cancel'), danger: true })) return;
    const { cancelled } = await Phone.batchCancel({ id });
    toast(t('phoneSend.batch.cancelled', { count: cancelled }));
  };
  const again = async (which: readonly BatchItem[]) => {
    if (which.some((i) => i.state === 'unsure')
      && !await ask({ title: t('phoneSend.item.unsureAsk'), body: t('phoneSend.item.unsureAskBody'), confirm: t('phoneSms.mms.resend') })) return;
    await Phone.batchRetry({ id, which: which.map((i) => i.n) });
  };
  const forget = async () => {
    if (!await ask({ title: t('phoneSend.batch.forgetAsk'), body: t('phoneSend.batch.forgetBody'), confirm: t('common.delete'), danger: true })) return;
    const { forgotten } = await Phone.batchForget({ id });
    if (forgotten) window.location.hash = viewPath('sms', OUTGOING);
  };

  const groups: readonly { readonly key: string; readonly items: readonly BatchItem[] }[] = [
    { key: 'bad', items: batch.items.filter((i) => BAD.includes(i.state)) },
    { key: 'ahead', items: batch.items.filter((i) => AHEAD.includes(i.state)) },
    { key: 'done', items: batch.items.filter((i) => !BAD.includes(i.state) && !AHEAD.includes(i.state)) }
  ];

  return (
    <div className="ph-out-page" data-batch={id}>
      <PageHeader title={batch.name || t('phoneSend.batch.unnamed')} meta={tallyText(x)} />
      <progress className="ph-progress" value={x.total - x.ahead} max={x.total} aria-label={t('phoneSend.batch.progress')} />
      <p className={x.ahead === 0 && x.bad + x.unsure === 0 ? 'ph-out-ok' : 'ph-out-note'} role="status">
        {x.ahead > 0 ? whenText(batch, hold, t)
          : x.bad + x.unsure > 0 ? t('phoneSend.batch.endedBad', { count: x.bad + x.unsure })
          : x.cancelled + x.manual > 0 ? t('phoneSend.batch.ended')
          : t('phoneSend.batch.allSent', { count: x.total })}
      </p>
      <div className="wk-actions">
        {failed.length > 0 && <button type="button" className="wk-btn" onClick={() => act(() => again(failed))}>{t('phoneSend.batch.retry', { count: failed.length })}</button>}
        {x.ahead > 0 && (
          <button type="button" className="wk-btn wk-btn-line" onClick={() => act(() => Phone.batchPause({ id, paused: !batch.paused }))}>
            <Icon name={batch.paused ? 'play' : 'pause'} />{t(batch.paused ? 'phoneSend.batch.resume' : 'phoneSend.batch.pause')}
          </button>
        )}
        {x.ahead > 0 && <button type="button" className="wk-link-btn wk-danger-link" onClick={() => act(cancelRest)}>{t('phoneSend.batch.cancel')}</button>}
        {x.ahead === 0 && <button type="button" className="wk-link-btn wk-danger-link" onClick={() => act(forget)}>{t('phoneSend.batch.forget')}</button>}
      </div>

      {groups.filter((g) => g.items.length > 0).map((g) => (
        <Section key={g.key} title={t(`phoneSend.group.${g.key}`, { count: g.items.length })}>
          <ul className="ph-out-list">
            {g.items.map((i) => (
              <li key={i.n} className="ph-out-item" data-state={i.state}>
                <header>
                  <span><strong>{i.name !== '' ? i.name : phoneShown(i.to)}</strong> <small>{phoneShown(i.to)}{i.label !== '' ? ` · ${i.label}` : ''}</small></span>
                  <span className={BAD.includes(i.state) ? 'ph-out-bad' : undefined}>{t(`phoneSend.state.${i.state}`)}{stateTime(i) !== null ? ` · ${stateTime(i)}` : ''}</span>
                </header>
                {reasonOf(i, t) !== null && <p className="ph-out-note">{reasonOf(i, t)}</p>}
                <details><summary>{t('phoneSend.item.text')}</summary><p className="ph-out-text">{i.body}</p></details>
                {(BAD.includes(i.state) || i.state === 'cancelled') && (
                  <button type="button" className="wk-link-btn" onClick={() => act(() => again([i]))}>{t('phoneSms.mms.resend')}</button>
                )}
                {i.state === 'waiting' && (
                  <button type="button" className="wk-link-btn wk-danger-link" onClick={() => act(() => Phone.batchCancel({ id, n: i.n }))}>{t('phoneSend.unsent.drop')}</button>
                )}
              </li>
            ))}
          </ul>
        </Section>
      ))}
      <p className="ph-out-note">{t('phoneSend.batch.meaning')}</p>
    </div>
  );
}
