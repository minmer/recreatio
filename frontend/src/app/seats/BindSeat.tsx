/**
 * EINEN PLATZ AN EINE EIGENE PERSON BINDEN.
 *
 * Der Platzschlüssel wird in DIESEM Browser unter dem Schlüssel der Person
 * verpackt; der Dienst bekommt die fertige Hülle.
 *
 * 2026-12-23 — auch gleich nach dem Absenden (`FormCard`), als FRAGE: „Połączyć
 * to zgłoszenie z kontem…?" mit „Przypisz" und „Nie teraz" (`onSkip`). Gebunden
 * wird nur auf die Antwort, nie von selbst (Eigentümer). Dort nur für
 * Angemeldete (`quiet`) — wer ohne Konto schickt, bekommt den Hinweis erst auf
 * seiner Seite. `prefer`: die Person (oder Rolle), die oben im Formular gewählt
 * war — vorgewählt, nicht gebunden.
 *
 * 2026-12-31 — VORGEWÄHLT IST SONST NUR, WER ES GEWISS IST: die einzige Person des Kontos, wenn der Platz auf ihren Namen lautet. Ein Elternteil bindet
 * den Platz eines Kindes, und der trägt einen anderen Namen.
 *
 * <b>Hat jemand mit dem Platz gelernt, wird VOR dem Verbinden gefragt: „Warst du das?"</b> (0171, DECISIONS.md R36) „Nein" verbindet nichts. „Ja" verbindet,
 * und was gelernt wurde, kommt mit (`orbis/store/placeAlong.ts`). Wer sich um den Platz eines anderen kümmert, sagt das: Dann wird verbunden, und das
 * Gelernte bleibt beim Platz; es kann von hier aus später mitkommen. Wer einmal Ja gesagt hat, wird nicht mehr gefragt: was danach noch beim Platz ankam,
 * kommt mit, sobald er wieder benutzt wird. Was Verbinden heisst, steht vor dem Druck da.
 *
 * <b>Ein alter Link, den vielleicht noch andere kennen, steht vor dem Verbinden da</b>, mit dem Knopf für einen neuen: Wer ihn hat, kann ein Konto
 * wieder wegnehmen. Gleich nach dem Verbinden wird es noch einmal angeboten.
 *
 * 2027-01-01 (Eigentümer) — <b>Nach dem Verbinden bittet die Seite, den eigenen Link zu speichern oder zu drucken</b>, und sagt in einem Satz, dass ohne
 * Passwort und Link niemand helfen kann, auch nicht, wer die Gruppe leitet. Bei einem alten Link kommt erst die Frage nach dem neuen: gespeichert wird der, der bleibt.
 */

import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';

import { fromBase64Url } from '../core/crypto';
import { rich, useT } from '../core/i18n';
import type { Ring, SealedRole } from '../core/keys';
import { keysFor } from '../core/ringOf';
import { whoIsThere, WorkspaceError, type Who } from '../core/session';
import type { PlaceCame, PlaceLeft } from '../orbis/store/placeAlong';
import { useRoleNames } from '../roles/roleNames';
import { OwnLinkBox } from './OwnLinkBox';
import { bindSeat, loadMySeats } from './seat';
import type { SeatView } from './seatContext';
import { linkTo, successorOf } from './seatKeep';

const bold = { b: (s: string, key: number) => <strong key={key}>{s}</strong> };
const PlaceAccess = lazy(() => import('./PlaceAccess'));
const along = () => import('../orbis/store/placeAlong');
const same = (a: string, b: string): boolean => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

/** Vor dem Verbinden: `look` wird nachgesehen, `ask` „Warst du das?", `no` Nein, `unread` gerade nicht nachzusehen. */
type Before = 'look' | 'ask' | 'no' | 'unread' | null;

/** Verbunden. `look`: wird nachgesehen. `ask`: „Warst du das?". `stays`: Nein. `unread`: gerade nicht nachzusehen. `offer`: gehört dieser Person, mitgekommen ist nichts. */
type Step = 'look' | 'ask' | 'stays' | 'unread' | 'offer' | 'going' | PlaceCame;

export function BindSeat({ seat, quiet = false, prefer = null, onSkip }: {
  /** `recipientName` fehlt: ein eben entstandener Platz; `null`: er nennt keinen Namen. */
  seat: Pick<SeatView, 'token' | 'seatId' | 'seatKey'> & { readonly recipientName?: string | null };
  quiet?: boolean;
  prefer?: string | null;
  onSkip?: () => void;
}) {
  const [who, setWho] = useState<Who | null | undefined>(undefined);
  const [persons, setPersons] = useState<readonly SealedRole[]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [ring, setRing] = useState<Ring | null>(null);
  /** An wen der Platz gebunden ist, und ob das eben hier geschah. */
  const [bound, setBound] = useState<{ readonly person: SealedRole; readonly now: boolean } | null>(null);
  const [step, setStep] = useState<Step>('look');
  const [before, setBefore] = useState<Before>(null);
  const [left, setLeft] = useState<PlaceLeft | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  /** Others may know the link in use; `renew`: its new one is being made, was made, or is not wanted now. */
  const [old, setOld] = useState<boolean | null>(null);
  const [renew, setRenew] = useState<'open' | 'made' | 'no' | null>(null);
  const names = useRoleNames(who);
  const t = useT();

  useEffect(() => {
    let alive = true;
    void whoIsThere().then((found) => { if (alive) setWho(found); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (who === null || who === undefined) return;
    let alive = true;

    void keysFor(who)
      .then(async ({ graph, ring: mine }) => {
        if (!alive) return;
        setRing(mine);
        const wanted = prefer?.toLowerCase() ?? null;
        setPersons(graph.roles.filter((r) => r.kind === 'person' || r.id.toLowerCase() === wanted));
        if (quiet || mine === null) return;
        /* Schon gebunden? Dann sagt er es, statt noch einmal zu fragen. */
        const known = (await loadMySeats()).seats.filter((one) => one.seatId.toLowerCase() === seat.seatId.toLowerCase());
        const person = graph.roles.find((r) => r.kind === 'person' && known.some((one) => one.roleId.toLowerCase() === r.id.toLowerCase()));
        if (person === undefined || !alive) return;
        setBound((had) => had ?? { person, now: false });
        const { saidYes, placeLeft } = await along();
        if (await saidYes(seat.seatId) === person.id.toLowerCase()) { if (alive) take(person, mine); return; }
        const got = await placeLeft(seat.token);
        if (alive) setStep((had) => (had !== 'look' ? had : got !== null && got.answers === 0 && !got.goals ? 'nothing' : 'offer'));
      })
      .catch(() => undefined);

    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [who, prefer, quiet, seat.seatId, seat.token]);

  const fresh = quiet || seat.recipientName === undefined;
  useEffect(() => {
    if (who == null || fresh || seat.seatKey === null) return undefined;
    let alive = true;
    void import('./ownLink').then((m) => m.linkState(seat.token)).then((said) => { if (alive) setOld(said.ready && said.state === 'known'); }, () => { if (alive) setOld(false); });
    return () => { alive = false; };
  }, [who, fresh, seat.token, seat.seatKey]);

  /** Wer vorgewählt ist, solange niemand gewählt hat; '' — niemand. */
  const certain = useMemo(() => {
    const wanted = persons.find((p) => p.id.toLowerCase() === prefer?.toLowerCase());
    if (wanted !== undefined) return wanted.id;
    const one = persons.length === 1 ? persons[0]! : null, name = one === null ? undefined : names.get(one.id);
    if (one === null) return '';
    return seat.recipientName === undefined || (seat.recipientName !== null && name !== undefined && same(name, seat.recipientName)) ? one.id : '';
  }, [persons, prefer, names, seat.recipientName]);
  /* Der Platz kann noch einer anderen Person dieses Kontos gehören (ein Elternteil und ein Kind). */
  const others = bound === null ? persons : persons.filter((p) => p.id !== bound.person.id);
  const chosen = picked ?? (bound === null ? certain : '');
  const called = (person: SealedRole): string => names.get(person.id) ?? t('seats.bind.person', { id: person.id.slice(0, 8) });

  const take = (person: SealedRole, keys: Ring): void => {
    setStep('going');
    void along()
      .then((m) => m.bringPlace(seat.token, { kind: 'role', roleId: person.id, wrapPublicKey: fromBase64Url(person.wrapPublicKey), wrapPrivate: () => keys.wrapPrivate(person.id) }))
      .then(setStep, () => setStep('later'));
  };
  const ask = (): void => {
    setStep('look');
    void along().then((m) => m.placeLeft(seat.token)).catch(() => null).then((got) => {
      setLeft(got);
      setStep(got === null ? 'unread' : got.answers === 0 && !got.goals ? 'nothing' : 'ask');
    });
  };

  const wanted = others.find((p) => p.id === chosen);

  /** The link in use, to be kept: after everything else is said, and after the question about a new one. */
  const keep = (): ReactNode => {
    if (!fresh && (old === null || (old && renew !== 'no'))) return null;
    const url = linkTo(successorOf(seat.token)?.token ?? seat.token);
    return url === null ? null : (
      <div className="wk-note wk-own-link" role="group" aria-label={t('seats.keep.title')} data-bind-keep="">
        <p><strong>{t('seats.keep.title')}</strong></p>
        <p>{t('seats.keep.nobody')}</p>
        <OwnLinkBox url={url} paper={seat.recipientName ?? t('seats.page.yourPlace')} />
      </div>
    );
  };

  /** Erst nachsehen, dann fragen, dann verbinden. Ein eben entstandener Platz hat nichts, wonach zu fragen wäre. */
  const bind = async () => {
    if (wanted === undefined) return;
    if (seat.recipientName === undefined || ring === null || wanted.kind !== 'person') { await connect('nothing'); return; }
    setBefore('look');
    const got = await along().then((m) => m.placeLeft(seat.token)).catch(() => null);
    setLeft(got);
    if (got === null) setBefore('unread');
    else if (got.answers > 0 || got.goals) setBefore('ask');
    else await connect('nothing');
  };

  /** `take`: das war ich. `stays`: der Platz von jemandem, um den ich mich kümmere. `nothing`: gelernt hat dort niemand. */
  const connect = async (then: 'take' | 'stays' | 'nothing') => {
    if (wanted === undefined || seat.seatKey === null) return;
    const person = wanted;

    setBusy(true);
    setFailed(null);

    try {
      await bindSeat(seat.token, seat.seatId, seat.seatKey, person, names.get(person.id) ?? null);
      setBefore(null);
      setPicked(null);
      setBound({ person, now: true });
      /* 0171 — the account's places are read again: this device learns the page the place belongs to, too. */
      void import('./accountSeats').then((m) => m.keepWithAccount(seat.token)).catch(() => undefined);
      if (then === 'take' && ring !== null) { void along().then((m) => { m.sayYes(seat.seatId, person.id); }); take(person, ring); } else setStep(then === 'take' ? 'offer' : then);
    } catch (e) {
      setBefore(null);
      setFailed(e instanceof WorkspaceError ? e.message : t('seats.bind.failed'));
    } finally {
      setBusy(false);
    }
  };

  /** `after`: verbunden ist schon; dann kann man es auch lassen. */
  const oldLink = (when: 'before' | 'after'): ReactNode => (renew === 'made' ? <p className="wk-done" role="status" data-bind-old="made">{t('seats.bind.old.made')}</p>
    : !old || renew === 'no' ? null : (
      <div className="wk-note wk-own-link" data-bind-old={when}>
        <p>{t(`seats.bind.old.${when}`)}</p>
        {renew === 'open' ? (
          <Suspense fallback={null}>
            <PlaceAccess seatId={seat.seatId} token={seat.token} seatKey={seat.seatKey} start="link" onMade={() => { setRenew('made'); setOld(false); }} />
          </Suspense>
        ) : (
          <div className="wk-actions">
            <button type="button" className="wk-btn wk-btn-line" onClick={() => setRenew('open')} data-bind-renew="">{t('seats.own.new')}</button>
            {when === 'after' && <button type="button" className="wk-btn wk-btn-line" onClick={() => setRenew('no')} data-bind-renew-no="">{t('seats.bind.skip')}</button>}
          </div>
        )}
      </div>
    ));

  let linked: ReactNode = null;
  if (bound !== null) {
    const { person, now } = bound, name = called(person), place = seat.recipientName ?? null;
    const says = step === 'going' || step === 'came' || step === 'later' || step === 'stays' || step === 'unread';
    linked = (
      <div data-seat-bound={step}>
        <p className="wk-done" role="status">
          {now ? t('seats.bind.done') : t('seats.bind.boundTo', { name })}{says ? ` ${t(`seats.bind.orbis.${step}`)}` : ''}
        </p>
        {step === 'ask' && left !== null && (
          <div className="wk-note" role="group" aria-label={t('seats.bind.orbis.ask.title')} data-place-ask={left.answers}>
            <p><strong>{t('seats.bind.orbis.ask.title')}</strong></p>
            <p>{left.answers === 0 ? t('seats.bind.orbis.ask.goals') : t('seats.bind.orbis.ask.answers', { count: left.answers })}{place === null ? '' : ` ${t('seats.bind.orbis.ask.place', { place })}`}</p>
            <p>{t('seats.bind.orbis.ask.who', { name })}</p>
            <div className="wk-actions">
              <button type="button" className="wk-btn" data-place-yes=""
                onClick={() => { if (ring === null) return; void along().then((m) => { m.sayYes(seat.seatId, person.id); }); take(person, ring); }}>
                {t('seats.bind.orbis.ask.yes')}
              </button>
              <button type="button" className="wk-btn wk-btn-line" data-place-no="" onClick={() => setStep('stays')}>{t('seats.bind.orbis.ask.no')}</button>
            </div>
          </div>
        )}
        {(step === 'offer' || step === 'stays' || step === 'unread') && ring !== null && (
          <div className="wk-actions">
            <button type="button" className="wk-btn wk-btn-line" data-place-take="" onClick={ask}>{t('seats.bind.orbis.take')}</button>
          </div>
        )}
        {/* Not while something is on its way: it goes through the link in use. */}
        {now && step !== 'look' && step !== 'ask' && step !== 'going' && <>{oldLink('after')}{keep()}</>}
      </div>
    );
  }
  if (bound !== null && (bound.now || others.length === 0)) return linked;

  if (seat.seatKey === null || who === undefined) return null;

  if (who === null) {
    return quiet ? null : (
      <p className="wk-hint">{t('seats.bind.haveAccount')}</p>
    );
  }

  if (others.length === 0) {
    return (
      <p className="wk-hint">{rich(t('seats.bind.needPerson'), bold)}</p>
    );
  }

  if (wanted !== undefined && (before === 'ask' || before === 'no' || before === 'unread')) {
    const again = <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => setBefore(null)} data-bind-back="">{t('common.back')}</button>;
    return (
      <>
        {linked}
        <div className="wk-note wk-own-link" role="group" aria-label={t('seats.bind.orbis.ask.title')} data-bind-first={before}>
          {before === 'ask' && left !== null ? (
            <>
              <p><strong>{t('seats.bind.orbis.ask.title')}</strong></p>
              <p>{left.answers === 0 ? t('seats.bind.orbis.ask.goals') : t('seats.bind.orbis.ask.answers', { count: left.answers })}{seat.recipientName == null ? '' : ` ${t('seats.bind.orbis.ask.place', { place: seat.recipientName })}`}</p>
              <p>{t('seats.bind.first.says', { name: called(wanted) })}</p>
              <p>{t('seats.bind.first.careSays')}</p>
              {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
              <div className="wk-actions">
                <button type="button" className="wk-btn" disabled={busy} onClick={() => void connect('take')} data-bind-yes="">{busy ? t('seats.bind.binding') : t('seats.bind.first.yes')}</button>
                <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => setBefore('no')} data-bind-no="">{t('seats.bind.first.no')}</button>
                <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => void connect('stays')} data-bind-care="">{t('seats.bind.first.care')}</button>
              </div>
            </>
          ) : (
            <>
              <p role="status">{t(before === 'no' ? 'seats.bind.first.nothing' : 'seats.bind.first.unread')}</p>
              <div className="wk-actions">{again}</div>
            </>
          )}
        </div>
      </>
    );
  }

  const waits = busy || before === 'look';
  return (
    <>
    {linked}
    {oldLink('before')}
    <form className="wk-form" onSubmit={(e) => { e.preventDefault(); void bind(); }} data-seat-bind="">
      {onSkip !== undefined && <p className="wk-lede">{t('seats.bind.ask')}</p>}
      <label className="wk-field">
        <span>{t('seats.bind.label')}</span>
        <select value={chosen} onChange={(e) => setPicked(e.target.value)}>
          {chosen === '' && <option value="">{t('seats.bind.choose')}</option>}
          {others.map((p) => <option key={p.id} value={p.id}>{called(p)}</option>)}
        </select>
      </label>

      <p data-bind-means="">{t('seats.bind.means')} {t('seats.noWay.you')}</p>

      {failed !== null && <p className="wk-error">{failed}</p>}

      <div className="wk-actions">
        <button type="submit" className="wk-btn" disabled={waits || chosen === ''}>
          {waits ? t('seats.bind.binding') : t('seats.bind.bind')}
        </button>
        {onSkip !== undefined && (
          <button type="button" className="wk-btn wk-btn-line" disabled={waits} onClick={onSkip}>{t('seats.bind.skip')}</button>
        )}
      </div>
    </form>
    </>
  );
}
