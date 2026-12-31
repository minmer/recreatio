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
 * den Platz eines Kindes, und der trägt einen anderen Namen. Was mit dem Platz in Orbis gelernt wurde, kommt erst nach der Frage „Warst du das?" mit
 * (`orbis/store/placeAlong.ts`); mit „Nein" bleibt es beim Platz und kann von hier aus später mitkommen. Wer einmal Ja gesagt hat, wird nicht mehr
 * gefragt: was danach noch beim Platz ankam, kommt mit, sobald er wieder benutzt wird.
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { fromBase64Url } from '../core/crypto';
import { rich, useT } from '../core/i18n';
import type { Ring, SealedRole } from '../core/keys';
import { keysFor } from '../core/ringOf';
import { whoIsThere, WorkspaceError, type Who } from '../core/session';
import type { PlaceCame, PlaceLeft } from '../orbis/store/placeAlong';
import { useRoleNames } from '../roles/roleNames';
import { bindSeat, loadMySeats } from './seat';
import type { SeatView } from './seatContext';

const bold = { b: (s: string, key: number) => <strong key={key}>{s}</strong> };
const along = () => import('../orbis/store/placeAlong');
const same = (a: string, b: string): boolean => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

/** `look`: wird nachgesehen. `ask`: „Warst du das?". `stays`: Nein. `unread`: gerade nicht nachzusehen. `offer`: gehört dieser Person, mitgekommen ist nichts. */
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
  const [left, setLeft] = useState<PlaceLeft | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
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

  const bind = async () => {
    const person = others.find((p) => p.id === chosen);
    if (person === undefined || seat.seatKey === null) return;

    setBusy(true);
    setFailed(null);

    try {
      await bindSeat(seat.token, seat.seatId, seat.seatKey, person);
      setBound({ person, now: true });
      if (ring !== null && person.kind === 'person') ask(); else setStep('nothing');
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('seats.bind.failed'));
    } finally {
      setBusy(false);
    }
  };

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

  return (
    <>
    {linked}
    <form className="wk-form" onSubmit={(e) => { e.preventDefault(); void bind(); }} data-seat-bind="">
      {onSkip !== undefined && <p className="wk-lede">{t('seats.bind.ask')}</p>}
      <label className="wk-field">
        <span>{t('seats.bind.label')}</span>
        <select value={chosen} onChange={(e) => setPicked(e.target.value)}>
          {chosen === '' && <option value="">{t('seats.bind.choose')}</option>}
          {others.map((p) => <option key={p.id} value={p.id}>{called(p)}</option>)}
        </select>
      </label>

      <p className="wk-hint">{t('seats.bind.hint')}</p>

      {failed !== null && <p className="wk-error">{failed}</p>}

      <div className="wk-actions">
        <button type="submit" className="wk-btn" disabled={busy || chosen === ''}>
          {busy ? t('seats.bind.binding') : t('seats.bind.bind')}
        </button>
        {onSkip !== undefined && (
          <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={onSkip}>{t('seats.bind.skip')}</button>
        )}
      </div>
    </form>
    </>
  );
}
