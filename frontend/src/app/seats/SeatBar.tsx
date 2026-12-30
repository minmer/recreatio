/**
 * Was zu einem geöffneten Platz gehört — gleich, auf welcher Seite er gilt.
 *
 * <b>Der Link öffnet jetzt die SEITE selbst</b> (`seatKeep.pageLink`), nicht
 * eine eingebaute Portalansicht unter ihr. Was die Portalansicht ausser den
 * persönlichen Abschnitten noch hatte — den eigenen Link zum Mitnehmen, das
 * Binden an ein Konto, die Auskunft, wenn der Link nicht aufgeht —, steht
 * deshalb hier und erscheint auf jeder Seite, auf der ein Platz offen ist.
 *
 * <code>
 *   SeatBar           oben auf der Seite: was nicht aufging und die Frage beim
 *                     ersten Öffnen (0046). 0098: die Durchsicht der Angaben steht
 *                     NICHT mehr hier, sondern im Baustein „Zgłoszenie osoby" — nur
 *                     wo er auf der Seite liegt, und an seiner Stelle
 *   SeatTools         das Binden an ein Konto
 *   PersonalSections  die eingebauten Abschnitte — wo die Seite keine eigenen hat
 *   MyLink, BindSeat  einzeln, für die Ansicht eines Platzes ohne Seite
 * </code>
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { fromBase64Url } from '../core/crypto';
import type { Ring, SealedRole } from '../core/keys';
import { keysFor } from '../core/ringOf';
import { useRoleNames } from '../roles/roleNames';
import { bindSeat } from './seat';
import { FirstOpen } from './FirstOpen';
import { useSeatStates, type SeatView } from './seatContext';
import { SeatChatSections } from '../chat/SeatChatView';
import { freshSeat, linkTo, seatsExactly, wasReplaced, whyReplaced } from './seatKeep';
import { whoIsThere, WorkspaceError, type Who } from '../core/session';
import { SeatSteps } from '../steps/StepList';
import { OwnSubmissions } from '../forms/Submission';
import { rich, useT } from '../core/i18n';
import type { PlaceCame } from '../orbis/store/placeAlong';

const bold = { b: (s: string, key: number) => <strong key={key}>{s}</strong> };

/* -- Oben auf der Seite ----------------------------------------------------- */

/**
 * WAS NICHT AUFGING — und nur das.
 *
 * <b>Hier standen einmal je geöffnetem Platz ein aufklappbarer Kasten</b> —
 * drei Links, drei Kästen über der Seite, bevor irgendetwas von ihr kam. Wer
 * gerade für wen handelt, sagt jetzt EINE Auswahl (`PersonPicker`); der
 * eigene Link und das Binden an ein Konto stehen bei dem, was der Mensch
 * geschickt hat (`PersonalSections`, „Zgłoszenie osoby").
 *
 * <b>Ein Link, der nicht aufgeht, sagt es</b> — hier, und nur für den, der
 * ihn gerade angeklickt hat. Ein behaltener Platz, der inzwischen abgelaufen
 * ist, schweigt: ihn hat niemand gerade gewollt.
 *
 * <b>Und davor steht, was der Link zuerst verlangt</b> (0046): beim ersten
 * Öffnen die Frage „Potwierdź, że to Ty“, danach einmal die Durchsicht aller
 * Angaben. Beides nur für die Links, die HIERHER gehören.
 */
export function SeatBar({ path }: { path: string }) {
  const states = useSeatStates();
  const fresh = freshSeat();
  const t = useT();

  const here = fresh !== null && fresh.under === path ? fresh : null;
  const state = here === null ? undefined : states.find((one) => one.token === here.token);

  /*
   * WESSEN LINK HIERHER GEFÜHRT HAT — der eben geöffnete und die, die genau
   * unter dieser Seite behalten sind. Plätze von anderen Seiten desselben
   * Hauses gelten hier auch, aber sie fragen und mahnen nicht hier.
   */
  const hereToken = here?.token ?? null;
  const mine = useMemo(
    () => new Set([...(hereToken === null ? [] : [hereToken]), ...seatsExactly(path)]),
    [hereToken, path]);

  const trouble = here === null ? null
    : here.keyless ? t('seats.bar.keyless')
    : state?.state === 'gone' ? `${t('seats.bar.gone')}${state.failed === null ? '' : ` ${state.failed}`}`
    : state?.state === 'locked' ? t('seats.bar.locked')
    : null;

  /* ERST BESTÄTIGEN (0046) — je Link, der darauf wartet. */
  const asking = states.filter((one) => one.state === 'verify' && one.challenge !== null && mine.has(one.token));

  return (
    <>
      {trouble !== null && <p className="wk-error">{trouble}</p>}

      {/*
        DER NEUE LINK, einmal gesagt. Er ersetzt den alten, weil sich die
        Angaben geändert haben — und wer ihn nicht mitnimmt, kommt von einem
        anderen Gerät nicht mehr herein.
      */}
      {here !== null && wasReplaced(here.token) && (
        <div className="wk-note">
          <p>{rich(t(whyReplaced() === 'renewed' ? 'seats.bar.renewed' : 'seats.bar.replaced'), bold)}</p>
          <MyLink token={here.token} under={here.under} />
        </div>
      )}

      {asking.map((one) => (
        <FirstOpen key={one.token} token={one.token} challenge={one.challenge!} onPassed={one.reload} />
      ))}

      {/*
        0098 — DIE ANGABEN STEHEN NUR, WO IHR BAUSTEIN LIEGT. Hier stand die
        Durchsicht („Sprawdź swoje dane") oben auf jeder Seite, zu der ein Link
        führte; jetzt zeigt sie der Baustein „Zgłoszenie osoby" an seiner Stelle.
      */}
    </>
  );
}

/**
 * Das Binden an ein Konto — klein, unter dem, was der Mensch geschickt hat.
 *
 * <b>Der eigene Link steht hier NICHT mehr.</b> Wer auf dieser Seite ist, ist
 * über seinen Link gekommen und hat ihn; ein aufklappbares „Twój link" unter
 * seinen Angaben war ein Kasten mehr ohne Anlass. Die Ansicht eines Platzes
 * ohne Seite (`SeatPortal`) behält ihn.
 */
export function SeatTools({ seat }: { seat: SeatView }) {
  const t = useT();
  return (
    <div className="wk-seat-tools">
      <BindSeat seat={seat} />
      {seat.expiresAt !== null && (
        <p className="wk-hint">
          {t('seats.bar.worksUntil', { date: new Date(seat.expiresAt).toLocaleDateString(t.locale,
            { day: 'numeric', month: 'long', year: 'numeric' }) })}
        </p>
      )}
    </div>
  );
}

/* -- Die eingebauten Abschnitte --------------------------------------------- */

/**
 * NUR WAS DA IST — die persönlichen Abschnitte, wenn die Seite keine eigenen
 * Bausteine dafür hat.
 *
 * Wählt die Kanzlei als Seite nach dem Absenden eine, auf der kein
 * „Zgłoszenie osoby" liegt, sähe der Mensch nach dem Klick auf seinen Link
 * nichts von dem, was er geschickt hat. Also erscheint es dann hier — und nur
 * auf DER Seite, zu der sein Link geführt hat, nicht auf jeder des Hauses.
 */
export function PersonalSections({ seat }: { seat: SeatView }) {
  const t = useT();
  return (
    <>
      {seat.submitted.length > 0 && (
        <Zone title={t('seats.portal.seedTitle')} who={t('seats.zone.submissionWho')}>
          {seat.opened.length === 0 ? (
            <p className="wk-empty">{t('seats.zone.noKey')}</p>
          ) : (
            <OwnSubmissions seat={seat} formId={null} show={null} />
          )}
          <SeatTools seat={seat} />
        </Zone>
      )}

      {/* WAS ER NOCH TUN MUSS (0047) — nur, wenn es überhaupt etwas gibt. */}
      {seat.forms.some((f) => f.extensions.length > 0 || f.steps.length > 0) && (
        <Zone title={t('seats.zone.steps')} who={t('seats.zone.stepsWho')}>
          <SeatSteps seat={seat} formId={null} />
        </Zone>
      )}

      {seat.shared.length > 0 && (
        <Zone title={t('seats.zone.shared')} who={t('seats.zone.sharedWho', { names: seat.sharedNames.join(', ') })}>
          <ul className="wk-tile-lines">
            {seat.shared.map((s, i) => (
              <li key={i}>
                <strong>{new Date(s.when).toLocaleDateString(t.locale, { day: 'numeric', month: 'long' })}</strong>
                {' — '}
                {s.what ?? t('seats.zone.sealed')}
              </li>
            ))}
          </ul>
        </Zone>
      )}

      {/* 0053 — die Rozmowa seiner Gruppe, wenn sie eine hat. */}
      <SeatChatSections seat={seat} frame={(title, who, body, key) => (
        <Zone key={key} title={title} who={who}>{body}</Zone>
      )} />
    </>
  );
}

/**
 * Ein Abschnitt, der sagt, WER ihn sieht.
 *
 * Die Zeile darunter ist nicht Zierde: sie ist das Einzige, woran ein Mensch
 * die Teile auseinanderhält.
 */
export function Zone({ title, who, children }: { title: string; who: string; children: ReactNode }) {
  return (
    <section className="wk-form">
      <h2 className="wk-h2">{title}</h2>
      <p className="wk-row-side">{who}</p>
      {children}
    </section>
  );
}

/* -- Der eigene Link -------------------------------------------------------- */

/**
 * DER EIGENE LINK, auf Verlangen.
 *
 * <b>Die Kehrseite des Aufräumens.</b> Solange der Schlüssel in der
 * Adresszeile stand, WAR sie der Link. Ihn herauszunehmen, ohne einen Weg
 * zurück anzubieten, hiesse: der Mensch hätte eine Adresse, die bei ihm geht
 * und bei niemandem sonst.
 *
 * <b>Zugeklappt</b> — ein Geheimnis, das ungefragt auf dem Bildschirm steht,
 * wäre genau das Problem, das gerade behoben wurde.
 */
export function MyLink({ token, under }: { token: string; under?: string | null }) {
  const [shown, setShown] = useState(false);
  const t = useT();

  const local = linkTo(token, under);
  if (local === null) return null;

  const full = `${window.location.origin}${window.location.pathname}${local}`;

  return (
    <details className="wk-fold" onToggle={(e) => setShown(e.currentTarget.open)}>
      <summary>{t('seats.link.title')}</summary>

      {shown && (
        <>
          <p className="wk-hint">{t('seats.link.hint')}</p>

          <textarea readOnly rows={3} className="wk-mono" value={full} />
        </>
      )}
    </details>
  );
}

/* -- An ein Konto binden ---------------------------------------------------- */

/**
 * Den Platz an eine eigene Person binden — dann geht es ohne Link.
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
 * 2026-12-30 — was mit dem Platz in Orbis gelernt wurde, kommt danach mit (`orbis/store/placeAlong.ts`); wie weit es ist, steht dabei.
 */
export function BindSeat({ seat, quiet = false, prefer = null, onSkip }: {
  seat: Pick<SeatView, 'token' | 'seatId' | 'seatKey'>;
  quiet?: boolean;
  prefer?: string | null;
  onSkip?: () => void;
}) {
  const [who, setWho] = useState<Who | null | undefined>(undefined);
  const [persons, setPersons] = useState<readonly SealedRole[]>([]);
  const [chosen, setChosen] = useState('');
  const [busy, setBusy] = useState(false);
  const [bound, setBound] = useState(false);
  const [ring, setRing] = useState<Ring | null>(null);
  const [came, setCame] = useState<PlaceCame | 'going'>('nothing');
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
      .then(({ graph, ring: mine }) => {
        if (!alive) return;
        setRing(mine);
        const wanted = prefer?.toLowerCase() ?? null;
        const people = graph.roles.filter((r) => r.kind === 'person' || r.id.toLowerCase() === wanted);
        const first = people.find((r) => r.id.toLowerCase() === wanted) ?? people[0];
        setPersons(people);
        setChosen((current) => (current === '' ? (first?.id ?? '') : current));
      })
      .catch(() => { if (alive) setPersons([]); });

    return () => { alive = false; };
  }, [who, prefer]);

  const bind = async () => {
    const person = persons.find((p) => p.id === chosen);
    if (person === undefined || seat.seatKey === null) return;

    setBusy(true);
    setFailed(null);

    try {
      await bindSeat(seat.token, seat.seatId, seat.seatKey, person);
      setBound(true);
      if (ring !== null && person.kind === 'person') {
        setCame('going');
        void import('../orbis/store/placeAlong')
          .then((m) => m.bringPlace(seat.token, { kind: 'role', roleId: person.id, wrapPublicKey: fromBase64Url(person.wrapPublicKey), wrapPrivate: () => ring.wrapPrivate(person.id) }))
          .then(setCame, () => setCame('later'));
      }
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('seats.bind.failed'));
    } finally {
      setBusy(false);
    }
  };

  if (bound) {
    return (
      <p className="wk-done" role="status" data-seat-bound={came}>
        {t('seats.bind.done')}{came === 'nothing' ? '' : ` ${t(`seats.bind.orbis.${came}`)}`}
      </p>
    );
  }

  if (seat.seatKey === null || who === undefined) return null;

  if (who === null) {
    return quiet ? null : (
      <p className="wk-hint">{t('seats.bind.haveAccount')}</p>
    );
  }

  if (persons.length === 0) {
    return (
      <p className="wk-hint">{rich(t('seats.bind.needPerson'), bold)}</p>
    );
  }

  return (
    <form className="wk-form" onSubmit={(e) => { e.preventDefault(); void bind(); }}>
      {onSkip !== undefined && <p className="wk-lede">{t('seats.bind.ask')}</p>}
      <label className="wk-field">
        <span>{t('seats.bind.label')}</span>
        <select value={chosen} onChange={(e) => setChosen(e.target.value)}>
          {persons.map((p) => (
            <option key={p.id} value={p.id}>{names.get(p.id) ?? t('seats.bind.person', { id: p.id.slice(0, 8) })}</option>
          ))}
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
  );
}
