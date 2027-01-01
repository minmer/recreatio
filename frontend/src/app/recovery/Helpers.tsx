/**
 * "HELPERS" IN THE ACCOUNT: who can get me back in, and whom I help (0174). Choosing helpers is behind the trial switch; whoever already has some, or helps
 * somebody, sees their part without it.
 */
import { useCallback, useEffect, useState } from 'react';

import { useT } from '../core/i18n';
import { WorkspaceError, type Who } from '../core/session';
import { useTrial } from '../core/trials';
import { Icon } from '../ui/icons';
import { Loading } from '../ui/Loading';
import { PageHeader } from '../ui/PageHeader';
import { QrCode } from '../ui/QrCode';
import { dayOf, Failed, inFours, Password, Record, useDoing } from './bits';
import {
  agreeTo, askFor, chooseHelpers, cleanDigits, dropHelper, endHelpers, HELPERS_AT_LEAST, invite, leaveHelping, loadRecovery, openCard, openHelpers, DIGITS, WAIT, withdraw,
  type Helper, type HelpingRow, type RecoveryState
} from './flow';
import { NewPassword } from './NewPassword';
import { invitePath } from './paths';
import { recordIsWhole } from './record';

interface Helping { readonly row: HelpingRow; readonly person: string; readonly genuine: boolean; readonly names: Readonly<Record<string, string>>; readonly whole: boolean }
interface All { readonly state: RecoveryState; readonly helpers: readonly Helper[]; readonly helping: readonly Helping[]; readonly whole: boolean }

async function load(who: Who): Promise<All> {
  const state = await loadRecovery();
  const [helpers, helping, whole] = await Promise.all([
    openHelpers(who, state.helpers),
    Promise.all(state.helping.map(async (row) => {
      const card = await openCard(who, row).catch(() => null);
      return { row, person: card?.person ?? '', genuine: card?.genuine ?? false, names: card?.helpers ?? {}, whole: await recordIsWhole(row.personId, row.record) };
    })),
    recordIsWhole(state.personId, state.record)
  ]);
  return { state, helpers, helping, whole };
}

export default function Helpers({ who, name, digits }: { readonly who: Who; readonly name: string; readonly digits: string }) {
  const t = useT(), tried = useTrial('recovery');
  const [all, setAll] = useState<All | null>(null), [failed, setFailed] = useState<string | null>(null);
  const again = useCallback(async () => { try { setAll(await load(who)); setFailed(null); } catch (e) { setFailed(e instanceof WorkspaceError ? e.message : t('recovery.err.failed')); } }, [who, t]);
  useEffect(() => { void again(); }, [again]);
  return (
    <div className="wk-narrow ui-page" data-recovery-page="">
      <PageHeader title={t('recovery.title')} />
      <Failed text={failed} />
      {all === null ? failed === null && <Loading /> : <>
        {all.helping.length > 0 && <section aria-labelledby="rec-helping"><h2 className="wk-h2" id="rec-helping">{t('recovery.helping.title')}</h2>
          {all.helping.map((one) => <HelpingOne key={one.row.helperId} who={who} one={one} digits={digits} onDone={again} />)}</section>}
        {(tried || all.state.set !== null || all.helpers.length > 0) && <Mine who={who} name={name} all={all} onDone={again} />}
        {!tried && all.state.set === null && all.helpers.length === 0 && all.helping.length === 0 && <p>{t('recovery.notYet')}</p>}
      </>}
    </div>
  );
}

function Mine({ who, name, all, onDone }: { readonly who: Who; readonly name: string; readonly all: All; readonly onDone: () => Promise<void> }) {
  const t = useT();
  const { busy, failed, run } = useDoing();
  const { state, helpers } = all;
  const nameOf = (id: string) => helpers.find((h) => h.row.id === id)?.name ?? t('recovery.somebody');
  const [keys, setKeys] = useState(false), [fresh, setFresh] = useState(''), [from, setFrom] = useState(name), [link, setLink] = useState<{ readonly id: string; readonly url: string } | null>(null);
  const [out, setOut] = useState<ReadonlySet<string>>(new Set()), [days, setDays] = useState<number>(state.set?.waitDays ?? WAIT.first), [password, setPassword] = useState('');
  const ready = helpers.filter((h) => h.genuine && !h.row.gone), chosen = ready.filter((h) => !out.has(h.row.id));
  const pairs = state.sameGroup.filter((p) => p.every((id) => chosen.some((h) => h.row.id === id)));
  const standing = helpers.filter((h) => h.row.active && !h.row.gone).length;
  const changed = state.set === null || days !== state.set.waitDays || chosen.some((h) => !h.row.active) || chosen.length !== helpers.filter((h) => h.row.active).length;

  if (who.ownKeys !== true && !keys) return (
    <section aria-labelledby="rec-mine" data-recovery-mine="keys"><h2 className="wk-h2" id="rec-mine">{t('recovery.mine.title')}</h2><p>{t('recovery.mine.ownKeys')}</p><NewPassword who={who} open onDone={() => setKeys(true)} /></section>
  );
  return (
    <section aria-labelledby="rec-mine" data-recovery-mine={state.set === null ? 'none' : standing}>
      <h2 className="wk-h2" id="rec-mine">{t('recovery.mine.title')}</h2>
      <p>{t('recovery.mine.why')}</p>
      <p className="wk-warn">{t('recovery.mine.two')}</p>
      {state.set !== null && <p role="status">{t('recovery.mine.stands', { count: standing, days: state.set.waitDays })}</p>}
      {state.set !== null && standing < HELPERS_AT_LEAST && <p className="wk-warn">{t(standing < 2 ? 'recovery.mine.tooFew' : 'recovery.mine.oneGone')}</p>}

      {helpers.length > 0 && <div className="wk-box">{helpers.map((h, i) => (
        <div className={`wk-line${i === 0 ? ' wk-line-first' : ''}`} key={h.row.id} data-recovery-helper={h.row.id}>
          <label className="wk-line-text">
            <span className="wk-line-title">{h.genuine && !h.row.gone && <input type="checkbox" checked={!out.has(h.row.id)} onChange={(e) => { const next = new Set(out); if (e.target.checked) next.delete(h.row.id); else next.add(h.row.id); setOut(next); }} />} {h.name}</span>
            <span className="wk-line-sub">{t(h.row.gone ? 'recovery.mine.gone' : h.row.acceptedAt === null ? 'recovery.mine.asked' : !h.genuine ? 'recovery.mine.false' : h.row.active ? 'recovery.mine.helps' : 'recovery.mine.accepted')}</span>
          </label>
          {h.row.acceptedAt === null && <button type="button" className="wk-btn wk-btn-line wk-btn-small" onClick={() => setLink({ id: h.row.id, url: invitePath(h.secret) })}>{t('recovery.mine.show')}</button>}
          {!h.row.active && <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={busy} onClick={() => { void run(async () => { await dropHelper(h.row.id); await onDone(); }); }}>{t('recovery.mine.drop')}</button>}
        </div>
      ))}</div>}

      {link !== null && <div className="wk-box" data-recovery-link={link.url}>
        <p>{t('recovery.mine.link', { name: nameOf(link.id) })}</p>
        <input readOnly value={link.url} aria-label={t('recovery.mine.linkLabel')} onFocus={(e) => e.currentTarget.select()} />
        <QrCode value={link.url} size={180} marginSize={2} />
      </div>}

      <form onSubmit={(e) => { e.preventDefault(); if (fresh.trim() !== '' && from.trim() !== '') void run(async () => { const made = await invite(who, fresh.trim(), from.trim()); setFresh(''); await onDone(); setLink({ id: made.id, url: invitePath(made.secret) }); }); }}>
        <label className="wk-field"><span>{t('recovery.mine.name')}</span><input value={fresh} maxLength={80} onChange={(e) => setFresh(e.target.value)} /></label>
        <label className="wk-field"><span>{t('recovery.mine.from')}</span><input value={from} maxLength={80} onChange={(e) => setFrom(e.target.value)} /></label>
        <div className="wk-actions"><button type="submit" className="wk-btn wk-btn-line" disabled={busy || fresh.trim() === '' || from.trim() === ''}><Icon name="plus" />{t('recovery.mine.invite')}</button></div>
      </form>

      {chosen.length < HELPERS_AT_LEAST ? <p>{t('recovery.mine.three')}</p> : (
        <form data-recovery-choose="" onSubmit={(e) => { e.preventDefault(); if (password !== '' && !busy) void run(async () => { await chooseHelpers(who, chosen, days, from.trim() || name, password); setPassword(''); setOut(new Set()); await onDone(); }); }}>
          {chosen.some((h) => !h.row.active) && <p>{t('recovery.mine.askThem')}</p>}
          {pairs.map(([a, b]) => <p className="wk-warn" key={a + b} data-recovery-same-group="">{t('recovery.mine.sameGroup', { one: nameOf(a), two: nameOf(b) })}</p>)}
          <label className="wk-field"><span>{t('recovery.mine.wait')}</span>
            <select value={days} onChange={(e) => setDays(Number(e.target.value))}>{[7, 10, 14, 21, 30].map((n) => <option key={n} value={n}>{t('recovery.mine.days', { count: n })}</option>)}</select></label>
          <p>{t('recovery.mine.waitSays')}</p>
          {changed && <><Password label={t('recovery.mine.password')} value={password} onChange={setPassword} />
            {state.set !== null && <p>{t('recovery.mine.changes')}</p>}
            <div className="wk-actions"><button type="submit" className="wk-btn" disabled={busy || password === ''}>{t('recovery.mine.save', { names: chosen.map((h) => h.name).join(', ') })}</button></div></>}
        </form>
      )}
      <Failed text={failed} />
      {state.set !== null && <details className="wk-fold"><summary>{t('recovery.mine.end')}</summary><form onSubmit={(e) => { e.preventDefault(); if (password !== '') void run(async () => { await endHelpers(who, password); setPassword(''); await onDone(); }); }}>
        <p>{t('recovery.mine.endSays')}</p><Password label={t('recovery.mine.password')} value={password} onChange={setPassword} />
        <div className="wk-actions"><button type="submit" className="wk-btn wk-btn-line" disabled={busy || password === ''}>{t('recovery.mine.endGo')}</button></div></form></details>}
      <Record lines={state.record} whole={all.whole} nameOf={nameOf} />
    </section>
  );
}

function HelpingOne({ who, one, digits, onDone }: { readonly who: Who; readonly one: Helping; readonly digits: string; readonly onDone: () => Promise<void> }) {
  const t = useT();
  const { busy, failed, run } = useDoing();
  /* From a QR code only the first twelve: the last four are typed from the new device, by somebody who sees it. */
  const [typed, setTyped] = useState(digits.slice(0, DIGITS - 4)), [password, setPassword] = useState(''), [met, setMet] = useState(false), [leaving, setLeaving] = useState(false);
  const { row } = one, number = cleanDigits(typed).slice(0, DIGITS), person = one.person === '' ? t('recovery.somebody') : one.person;
  const nameOf = (id: string) => (id === row.helperId ? t('recovery.you') : one.names[id] ?? t('recovery.somebody'));
  const agreed = row.request?.agreed.includes(row.helperId) === true;
  return (
    <div className="wk-box" data-recovery-person={row.helperId}>
      <h3 className="wk-h3">{person}</h3>
      {!row.active && <p>{t('recovery.helping.notYet')}</p>}
      {row.active && !one.genuine && <p className="wk-error" role="alert">{t('recovery.err.notTheirs')}</p>}
      {row.active && one.genuine && <>
        {row.request !== null && <p role="status">{t('recovery.helping.open', { name: nameOf(row.request.byHelperId), asked: dayOf(row.request.askedAt), until: dayOf(row.request.effectiveAt), agreed: row.request.agreed.length, needed: row.request.needed })}</p>}
        {agreed ? <><p className="wk-done">{t('recovery.helping.agreed')}</p><button type="button" className="wk-link-btn" disabled={busy} data-recovery-withdraw="" onClick={() => { void run(async () => { await withdraw(row.request!.id); await onDone(); }); }}>{t('recovery.helping.withdraw')}</button></> : (
          <details className="wk-fold" open={digits !== '' || row.request !== null || undefined}>
            <summary>{t(row.request === null ? 'recovery.helping.forgot' : 'recovery.helping.agree', { name: person })}</summary>
            <form onSubmit={(e) => { e.preventDefault(); if (number.length === DIGITS && met && password !== '' && !busy) void run(async () => { await (row.request === null ? askFor(who, row, number, password) : agreeTo(who, row, number, password)); setTyped(''); setPassword(''); setMet(false); await onDone(); }); }}>
              <p>{t('recovery.helping.type', { name: person })}</p>
              <label className="wk-field"><span>{t('recovery.helping.digits')}</span><input inputMode="numeric" autoComplete="off" value={inFours(number)} onChange={(e) => setTyped(e.target.value)} /></label>
              <label><input type="checkbox" checked={met} onChange={(e) => setMet(e.target.checked)} /> {t('recovery.helping.met', { name: person })}</label>
              <Password label={t('recovery.mine.password')} value={password} onChange={setPassword} />
              <div className="wk-actions"><button type="submit" className="wk-btn" disabled={busy || number.length !== DIGITS || !met || password === ''}>{t(busy ? 'recovery.helping.busy' : row.request === null ? 'recovery.helping.start' : 'recovery.helping.yes')}</button></div>
            </form>
          </details>
        )}
        <Record lines={row.record} whole={one.whole} nameOf={nameOf} />
      </>}
      <Failed text={failed} />
      {leaving ? <div className="wk-actions"><span>{t('recovery.helping.leaveSure', { name: person })}</span><button type="button" className="wk-btn wk-btn-small" disabled={busy} onClick={() => { void run(async () => { await leaveHelping(row.helperId); await onDone(); }); }}>{t('recovery.helping.leave')}</button></div>
        : <button type="button" className="wk-link-btn" onClick={() => setLeaving(true)}>{t('recovery.helping.leave')}</button>}
    </div>
  );
}
