/**
 * Das Formular auf einer öffentlichen Seite — der Weg von aussen herein.
 *
 * <b>Der Dienst liest nichts davon.</b> Jeder Wert bekommt hier einen eigenen
 * Schlüssel, wird damit versiegelt, und der Schlüssel wird unter der
 * öffentlichen Annahmehälfte des Bereichs verpackt. Aufmachen kann es nur, wer
 * die private Hälfte hat — und die liegt unter dem Schlüssel des Amtes.
 *
 * <b>Die Fragen sind versiegelt.</b> Lesbar werden sie, wenn der Bereich seine
 * Epoche offengelegt hat. Ein Feld, dessen Bereich das nicht getan hat,
 * verschwindet NICHT — es steht als „zapieczętowane" da. Wer ein Formular
 * ausfüllt, muss sehen, dass darin etwas ist, das er nicht lesen kann.
 *
 * <b>Die Klausel steht darüber, nicht darunter.</b> Wer personenbezogene Daten
 * erhebt, muss sagen, wer sie verarbeitet, BEVOR jemand etwas eingegeben hat.
 * Fehlt sie, sammelt dieses Formular nichts — es sagt, was fehlt.
 *
 * <b>Und wer sich anmeldet, bekommt eine Adresse</b> (0027): der Browser
 * würfelt sich vor dem Absenden einen eigenen Platz, und danach steht der Link
 * genau einmal da. Ohne Schalter — ein Formular, das nach Namen und
 * Geburtsdatum fragt und nichts zurückgibt, wäre die schlechtere
 * Voreinstellung. Die Quittung bleibt für den einen Fall, in dem es keinen
 * Platz geben kann: wenn der Bereich gar keine Annahme hat.
 */

import { useEffect, useState } from 'react';

import { rich, useT } from '../core/i18n';
import { whoIsThere, WorkspaceError, type Who } from '../core/session';
import { PEOPLE_TAB, formPath } from '../routes';
import { seatPath } from '../seats/seat';
import { filledNow, loadSteps } from '../steps/steps';
import { Loading } from '../ui/Loading';
import { ControllerClause } from '../areas/ControllerClause';
import { deskChanged } from './entryDesk';
import type { EntrySubject } from './entrySubject';
import { ExtensionEntry, ExtensionSheet } from './ExtensionSheet';
import { fullNameOf, type OpenField } from './form';
import { missingIn } from './formDesign';
import { FormFlow, isRequired } from './FormFlow';
import { InfoBar, MoreInfo, type InfoItem } from './FormInfo';
import { peselBirth, peselValid } from './pesel';
import { REPEAT_LABEL, repeatOf, roundLabel, roundOf, type Repeat } from './rounds';
import { paperNeeded, SignSheetButton, signsShown } from './SignSheet';
import type { Subject } from './subject';
import { OwnSubmissions } from './Submission';
import { submitForm, type Answer } from './submissions';
import { useFormCard, type FormCardProps } from './useFormCard';
import { later } from '../ui/later';

/* Das Binden an ein Konto nach dem Absenden — aus dem Bündel der Plätze, erst wenn es gebraucht wird. */
const BindSeat = later(() => import('../seats/BindSeat').then((m) => m.BindSeat), null);

export function FormCard(props: FormCardProps) {
  const { seat: givenSeat, partId, title, portalUnder: under } = props;
  const {
    account, answers, attached, busy, byId, chosen, claim, failed, fields, forOther, form, landed, layout, leads, link,
    openSeats, outcome, pageDecides, pageRole, pageSeat, person, sent, sentAt, setAnswers, setAttached, setBusy,
    setChosen, setClaim, setFailed, setForOther, setLanded, setLink, setSent, setSentAt, subject, subjects
  } = useFormCard(props);
  const t = useT();
  const b = { b: (s: string, k: number) => <strong key={k}>{s}</strong> };

  /* 2026-11-20 — „Dodaj kolejną osobę": unter dem schon ausgefüllten Formular ein leeres, für einen neuen Platz. */
  const [another, setAnother] = useState(false);
  const [copied, setCopied] = useState(false);

  /*
   * 2026-12-23 — DER EBEN ENTSTANDENE PLATZ, solange sein Schlüssel noch in diesem Tab liegt: unter dem Link die
   * Frage, ob er mit dem Konto verbunden werden soll (`prefer`: die oben gewählte Person). `null`: keine Frage, oder
   * „Nie teraz".
   */
  const [toBind, setToBind] = useState<{ seatId: string; key: Uint8Array; prefer: string | null } | null>(null);

  if (form === undefined) return <Loading label={t('common.loading')} />;

  if (form === null) {
    return <p className="wk-card-muted">{failed ?? t('forms.card.noForm')}</p>;
  }

  /*
   * 0104 — AUF DER SEITE EINES MENSCHEN (oben gewählt — „Wybór na stronie",
   * oder aus der „Lista osób" gekommen): ein Unterformular zeigt SEINEN
   * Eintrag. Was der Koordinator ausfüllt, schreibt er hier; was die Person
   * ausfüllt, liest er. Vorher stand hier die Liste aller 84 Menschen.
   */
  if (form.extendsId !== null && subject !== null && subject.formId === form.extendsId && givenSeat === undefined) {
    return <SubjectSubform subject={subject} partId={partId} title={title} writable={form.audience === 'office'} repeat={repeatOf(form.repeat)} />;
  }

  /*
   * WAS NUR DER KOORDINATOR AUSFÜLLT (0047) — an dieser Stelle seine Liste,
   * für alle anderen nichts als der Satz, dass es das gibt.
   */
  if (form.audience === 'office' && form.extendsId !== null) {
    return <OfficeOnly partId={partId} baseId={form.extendsId} title={title} repeat={repeatOf(form.repeat)} />;
  }

  /* 0077 — eine WIEDERKEHRENDE Ergänzung: der Mensch füllt sie je Zeitraum aus, hier für den laufenden. */
  const repeat = repeatOf(form.repeat);
  const round = roundOf(repeat);

  /*
   * EINE ERGÄNZUNG, die der Mensch ausfüllt (0047): zu SEINER Einsendung,
   * über SEINEN Platz. Welcher, sagt der Aufrufer oder die Wahl oben.
   */
  const extension = form.audience === 'person' && form.extendsId !== null;
  const extSeat = !extension ? null
    : givenSeat ?? (person?.chosen?.kind === 'seat' ? person.chosen.seat : null)
      ?? (openSeats.length === 1 ? openSeats[0] : null);
  const extBase = extSeat?.forms.find((f) => f.formId === form.extendsId) ?? null;
  const extLatest = extBase?.extensions.find((e) => e.moduleId === partId);
  const extDone = extLatest !== undefined && extLatest.registrationId !== null && filledNow(repeat, extLatest)
    ? extLatest.registrationId : null;

  if (extension) {
    const head = title !== '' && <h2 className="wk-card-title">{title}</h2>;

    if (extSeat === null || extSeat.seatKey === null) {
      return (
        <>
          {head}
          <p className="wk-card-muted">
            {person !== null && openSeats.length > 1 ? t('forms.card.extNoSeatPick') : t('forms.card.extNoSeat')}
          </p>
        </>
      );
    }

    if (extBase === null) {
      return (
        <>
          {head}
          <p className="wk-card-muted">
            {t('forms.card.extNoBase')}
          </p>
        </>
      );
    }

    if (extDone !== null || sent) {
      return (
        <>
          {head}
          <p className="wk-done">
            {form.after?.title ?? (repeat === 'once' ? t('forms.card.extDone') : t('forms.card.extDoneRound', { round: roundLabel(repeat, round) }))}
          </p>
          {form.after?.text != null && <AfterText text={form.after.text} />}
          <OwnSubmissions seat={extSeat} formId={partId} show={null} />
        </>
      );
    }
  }

  /*
   * OHNE Klausel wird nichts gesammelt. Das ist keine Vorsicht, sondern die
   * Bedingung: Art. 13 verlangt, dass der Mensch VORHER weiss, wer seine Daten
   * verarbeitet. Ein Formular, das das nicht sagen kann, darf nicht fragen.
   */
  const nameless = form.controller === null;

  /*
   * FRAGEN, DIE NIEMAND LESEN KANN — einmal gesagt, nicht bei jeder.
   *
   * Sechsmal „Tego pola nie da się odczytać" untereinander sieht aus wie ein
   * kaputtes Formular, und niemand erfährt, was zu tun ist. Es liegt fast
   * immer daran, dass die Fragen noch unter einem Bereich liegen, der nicht
   * jawny ist — und reparieren kann es nur, wer das Formular führt.
   */
  const unreadable = fields.filter((f) => f.label === null).length;
  const blind = fields.length > 0 && unreadable === fields.length;

  /*
   * DAS PORTAL GIBT ES IMMER, und das ist eine Entscheidung gegen einen
   * Schalter.
   *
   * Ein Formular, das nach Namen und Geburtsdatum fragt und dafür nichts
   * zurückgibt, ist die schlechtere Voreinstellung — und ein Kästchen, das man
   * dafür erst finden müsste, wäre eines, das die meisten nie finden. Die
   * Quittung bleibt für den einen Fall, in dem es keinen Platz geben kann:
   * wenn der Bereich gar keine Annahme hat.
   *
   * <b>Wohin es hängt, entscheidet der Dienst</b> (`Form.Above`): eine Ebene
   * über dem Formular. Der Browser müsste dafür seinen eigenen Pfad kennen, und
   * `PageParts` gibt ihn bewusst nicht weiter.
   */

  /*
   * Woraus der Name auf dem Platz kommt: der Nachname, sonst der Vorname (0038).
   */
  const nameField = fields.find((f) => f.identityRole === 'surname')
    ?? fields.find((f) => f.identityRole === 'given_name');

  /** Wer gerade gemeint ist — oder niemand. */
  const forWhom: Subject | null = pageDecides
    ? (pageRole === null ? null : { roleId: pageRole.id, name: pageRole.name, isMine: pageRole.isMine })
    : subjects.find((one) => one.roleId === chosen) ?? null;

  /*
   * 2026-11-20 — SCHON AUSGEFÜLLT: wer mit seinem Link (oder einem in diesem
   * Browser behaltenen Platz) auf die Seite kommt, sieht sein Ausgefülltes zum
   * Berichtigen — nicht ein leeres Formular, das eine zweite Einsendung machte.
   * Darunter „Dodaj kolejną osobę": ein leeres, und der Neue bekommt einen eigenen Link.
   */
  const filledSeats = extension ? [] : (pageDecides ? (pageSeat === null ? [] : [pageSeat]) : openSeats)
    .filter((one) => one.seatKey !== null && one.submitted.some((v) => v.formId === partId));
  /* Für einen neuen Menschen hängt nichts am Platz aus dem Link. */
  const toSeat = another ? null : pageSeat;

  /* Was auf das Blatt zum Unterschreiben kommt: die sichtbaren Fragen mit ihren Antworten. */
  const signValues = () => new Map(fields.filter((f) => !outcome.hidden.has(f.fieldId)).map((f) => [f.fieldId, answers[f.fieldId] ?? '']));

  const startAnother = () => {
    setAnswers({});
    setSent(false);
    setLink(null);
    setClaim(null);
    setLanded(null);
    setAttached(null);
    setFailed(null);
    setToBind(null);
    setAnother(true);
  };

  if (!sent && !another && filledSeats.length > 0) {
    return (
      <>
        {title !== '' && <h2 className="wk-card-title">{title}</h2>}
        <p className="wk-card-text">{rich(t('forms.card.filledHint'), b)}</p>
        {filledSeats.map((one) => (
          <section key={one.token} className={filledSeats.length > 1 ? 'wk-seat-one' : undefined}>
            {filledSeats.length > 1 && <h3 className="wk-seat-who">{one.recipientName ?? t('forms.card.yourEntry')}</h3>}
            <OwnSubmissions seat={one} formId={partId} show={null} />
          </section>
        ))}
        {!form.closed && (
          <div className="wk-actions">
            <button type="button" className="wk-btn wk-btn-line" onClick={startAnother}>{t('forms.card.addAnother')}</button>
          </div>
        )}
      </>
    );
  }

  if (sent) {
    return (
      <>
        {title !== '' && <h2 className="wk-card-title">{title}</h2>}
        <p className="wk-done">{form.after?.title ?? t('forms.card.sent')}</p>
        {form.after?.text != null && <AfterText text={form.after.text} />}

        {/*
          0083 — AUF PAPIER UNTERSCHREIBEN, wenn das Formular es für DIESE
          Antworten verlangt (etwa: die Zustimmung der Eltern ist angekreuzt).
          Gedruckt wird, was eben hinausging.
        */}
        {paperNeeded(form.after, (id) => (outcome.hidden.has(id) ? undefined : answers[id]), { fields, signs: signsShown(layout, outcome.hidden) }) && (
          <div className="wk-paper-note">
            <p>
              {rich(form.after?.signer != null ? t('forms.card.paperAfterSigner', { signer: form.after.signer }) : t('forms.card.paperAfter'), b)}
            </p>
            <SignSheetButton
              formId={partId}
              values={signValues()}
              submittedAt={sentAt}
            />
          </div>
        )}

        {attached !== null && (
          <p className="wk-hint">
            {rich(t('forms.card.attached', { name: attached }), b)}
          </p>
        )}

        {link !== null ? (
          <>
            {forOther ? (
              <p className="wk-hint">
                {rich(t('forms.card.linkOther'), b)}
              </p>
            ) : (
              <p className="wk-hint">
                {rich(t('forms.card.linkOwn'), b)}
              </p>
            )}

            <textarea
              readOnly rows={3} className="wk-mono"
              value={`${window.location.origin}${window.location.pathname}${seatPath(link, landed, form.after?.at)}`}
            />

            <div className="wk-actions">
              <a
                className="wk-btn"
                href={seatPath(link, landed, form.after?.at)}
              >
                {forOther ? t('forms.card.openTheirPage') : t('forms.card.openMyPage')}
              </a>
              <button type="button" className="wk-btn wk-btn-line" data-copy-link=""
                onClick={() => { void navigator.clipboard?.writeText(`${window.location.origin}${window.location.pathname}${seatPath(link, landed, form.after?.at)}`).then(() => setCopied(true), () => undefined); }}>
                {copied ? t('common.copied') : t('common.copy')}
              </button>
            </div>

            {/* 2026-12-23 — angemeldet: fragen, ob der Link mit dem Konto verbunden werden soll; gebunden wird erst auf Antwort. */}
            {toBind !== null && !forOther && (
              <BindSeat
                seat={{ token: link.token, seatId: toBind.seatId, seatKey: toBind.key }}
                quiet prefer={toBind.prefer} onSkip={() => setToBind(null)}
              />
            )}
          </>
        ) : (
          <>
            <p className="wk-hint">
              {t('forms.card.keepClaim')}
            </p>
            {claim !== null && <textarea readOnly rows={2} value={claim} className="wk-mono" />}
          </>
        )}

        {/* 2026-11-20 — gleich die nächste Person (Geschwister, ein zweites Kind): ein leeres Formular, ein eigener Link. */}
        {!extension && !form.closed && (
          <div className="wk-actions">
            <button type="button" className="wk-btn wk-btn-line" onClick={startAnother}>{t('forms.card.addAnother')}</button>
          </div>
        )}
      </>
    );
  }

  /* Was fehlt — nur, was sichtbar ist; eine verborgene Frage hält niemanden auf. */
  const missing = missingIn(layout, isRequired(byId, outcome), answers, outcome)
    .map((id) => byId.get(id))
    .filter((f): f is OpenField => f !== undefined);

  /* 0083 — ein PESEL mit falscher Prüfziffer geht nicht hinaus: der Versicherer schickte die Liste zurück. */
  const wrong = fields.filter((f) => f.kind === 'pesel' && !outcome.hidden.has(f.fieldId)
    && (answers[f.fieldId] ?? '').trim() !== '' && !peselValid(answers[f.fieldId] ?? ''));

  const send = async () => {
    setBusy(true);
    setFailed(null);

    try {
      /* Nur, was zu sehen war: eine Antwort in einer verborgenen Frage geht nicht hinaus. */
      const given: Answer[] = fields
        .filter((f) => !outcome.hidden.has(f.fieldId))
        .map((f) => ({ fieldId: f.fieldId, value: answers[f.fieldId] ?? '' }))
        .filter((a) => a.value.trim() !== '');

      /*
       * DIE ERGÄNZUNG (0047): an denselben Platz, zu seiner Einsendung — kein
       * neuer Link, keine Quittung. Danach sieht er sie wie seine erste.
       */
      if (extension) {
        if (extSeat === null || extSeat.seatKey === null || extBase === null) return;

        await submitForm(partId, given, {
          areas: form.areas, fields: form.fields,
          seat: { token: extSeat.token, key: extSeat.seatKey },
          baseRegistrationId: extBase.registrationId,
          round
        });

        setSentAt(new Date().toISOString());
        setSent(true);
        extSeat.reload();
        return;
      }

      /*
       * Der Platz gehört dem Bereich, in den dieses Formular schreibt. Fragen
       * mehrerer Bereiche kommen vor (die Anmeldung an die Pfarrei, die
       * Gesundheitsangabe an die Leitung) — das Portal hängt am ERSTEN, und
       * zwar an dem des Namensfeldes, wenn es eines gibt. Sonst hinge es
       * irgendwo.
       */
      const home = nameField?.areaId ?? form.fields[0]?.areaId;

      /*
       * FÜR EINEN PLATZ AUS DEM LINK: an denselben Platz. Sein Schlüssel
       * versiegelt die Werte ein zweites Mal — so liest er sie später dort,
       * wo er seine erste Einsendung liest.
       */
      if (toSeat !== null && toSeat.seatKey !== null) {
        await submitForm(partId, given, {
          areas: form.areas, fields: form.fields,
          seat: { token: toSeat.token, key: toSeat.seatKey }
        });

        setAttached(person?.chosen?.name ?? t('forms.card.chosenPerson'));
        setSentAt(new Date().toISOString());
        setSent(true);
        toSeat.reload();
        return;
      }

      const done = await submitForm(partId, given, {
        areas: form.areas,
        fields: form.fields,
        /*
         * Nur wo es eine Annahme GIBT. `form.areas` führt genau die Bereiche,
         * die eine haben — ein Platz ohne sie wäre einer, den die Kanzlei nie
         * öffnen könnte, und der Dienst lehnte ihn ohnehin ab.
         */
        selfSeat: home !== undefined && form.areas.some((a) => a.areaId === home)
          ? {
              areaId: home,
              epoch: form.fields.find((f) => f.areaId === home)?.epoch ?? 1,
              /*
               * Der Name des Gemeinten geht VOR dem, was im Feld steht:
               * gewählt zu haben ist genauer als getippt zu haben. 0097: er
               * geht versiegelt an den Platz (`submitForm`), nie offen.
               */
              /*
               * IMIĘ I NAZWISKO, nicht das erste Namensfeld: bei getrennten
               * Feldern stand hier sonst der Nachname allein — im Kalender der
               * Kanzlei, an jeder Bitte um Mitnahme.
               */
              recipientName: forWhom?.name
                ?? fullNameOf(fields, (fieldId) => answers[fieldId])
                ?? undefined,
              underPath: under === '' ? undefined : under
            }
          : undefined
      });

      /*
       * DEN PLATZ AN DAS KONTO BINDEN — NUR AUF FRAGE (2026-12-23, Eigentümer).
       *
       * <b>Jetzt, solange es geht.</b> Der Platzschlüssel liegt im Speicher
       * dieses Tabs; danach käme man nur über den Link wieder heran. Darum
       * steht unter dem Link gleich die Frage, ob der Link mit dem Konto
       * verbunden werden soll (`BindSeat`), die gewählte Person vorgewählt.
       * Gebunden wird erst auf „Przypisz" — nie von selbst, auch nicht nach
       * der Wahl „Kogo dotyczy": die füllt nur die Felder.
       */
      setToBind(done.seat !== null && done.link !== null
        ? { seatId: done.seat.seatId, key: done.seat.key, prefer: forWhom?.roleId ?? null }
        : null);

      setClaim(done.claim);
      setLink(done.link);
      setLanded(done.under);
      setForOther(forWhom === null && pageDecides && person !== null && person.options.some((one) => one.kind === 'role'));
      setSentAt(new Date().toISOString());
      setSent(true);
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('forms.card.sendFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {title !== '' && <h2 className="wk-card-title">{title}</h2>}

      {/*
        EINE Klausel für das ganze Formular (0042) — 0129: mit Kontakt, Inspektor, Organ und Betreiber.
        2026-12-04 — mit den übrigen Hinweisen (Versiegelung, „du betreust es") hinter Knöpfen: oben steht nur, was man ausfüllt.
      */}
      <InfoBar items={[
        ...(form.controller !== null ? [{ id: 'controller', icon: 'shield', label: t('forms.card.info.controller'), body: <ControllerClause controller={form.controller} context="collect" report={{ kind: 'form', id: partId }} /> } satisfies InfoItem] : []),
        ...(!nameless && !form.closed && !blind ? [{ id: 'sealed', icon: 'lock', label: t('forms.card.info.sealed'), body: <p>{t('forms.card.sealedHint')}</p> } satisfies InfoItem] : []),
        ...(leads !== null && !extension ? [{
          id: 'leads', icon: 'users', label: t('forms.card.info.leads'), body: (
            <p className="wk-form-leads">
              {t('forms.card.leads')}{' '}
              <a className="wk-link" href={formPath(partId, PEOPLE_TAB)}>{t('forms.card.peopleList')}</a>
              {leads.map((one) => (
                <span key={one.moduleId}>
                  {' · '}
                  <a className="wk-link" href={formPath(one.moduleId)}>
                    {one.name}{repeatOf(one.repeat) !== 'once' && ` (${REPEAT_LABEL[repeatOf(one.repeat)]})`}
                  </a>
                </span>
              ))}
              {t('forms.card.leadsAdd')}
            </p>
          )
        } satisfies InfoItem] : [])
      ]} />

      {/*
        GESCHLOSSEN (0042): das Formular bleibt stehen und sagt es, statt
        Fragen zu zeigen, deren Antworten niemand mehr annimmt.
      */}
      {form.closed && (
        <p className="wk-note">{t('forms.card.closed')}</p>
      )}

      {nameless && (
        <p className="wk-error">
          {t('forms.card.noController')}
        </p>
      )}

      {/*
        FÜR WEN — und zwar VOR den Fragen.

        Wer erst unten sieht, dass er das Falsche ausgefüllt hat, hat es
        schon ausgefüllt. Die Auswahl steht deshalb oben, und der häufigste
        Fall („ich für mich“) steht zuoberst in der Liste.

        Es gibt sie nur für Angemeldete, die überhaupt mehr als nichts
        halten. Alle anderen füllen den Bogen aus wie immer.
      */}
      {/*
        Die Wahl oben gilt — hier nur, WER es ist, und der Weg zu „jemand
        anderes". Er steht HIER und nicht nur oben: die Auswahl oben zeigt
        sich nicht, solange es genau eine Wahl gibt (die eigene Person), und
        „Zmienisz to u góry strony" zeigte dann ins Leere.
      */}
      {another && (
        <p className="wk-card-text wk-form-whom">
          {rich(t('forms.card.anotherHint'), b)}{' '}
          {filledSeats.length > 0 && (
            <button type="button" className="wk-link-btn" onClick={() => { setAnother(false); setAnswers({}); }}>{t('forms.card.backToFilled')}</button>
          )}
        </p>
      )}

      {!another && !extension && pageDecides && person !== null && (person.chosen !== null || person.options.length > 0) && !nameless && !form.closed && !blind && (
        <div className="wk-hint wk-form-whom">
          {person.chosen === null ? (
            <MoreInfo className="" more={t('forms.card.forOtherMore')}>
              {rich(t('forms.card.forOtherShort'), b)}{' '}
              {(() => {
                const back = person.options.find((one) => one.kind === 'role' && one.isMine) ?? person.options[0];
                return back === undefined ? null : (
                  <button type="button" className="wk-link-btn" onClick={() => person.choose(back.id)}>{t('forms.card.backTo', { name: back.name })}</button>
                );
              })()}
            </MoreInfo>
          ) : (
            <p>
              {person.chosen.kind === 'seat'
                ? rich(t('forms.card.forSeat', { name: person.chosen.name }), b)
                : rich(t('forms.card.forRole', { name: person.chosen.name }), b)}
              {' '}
              <button type="button" className="wk-link-btn" onClick={() => person.choose(null)}>{t('forms.card.fillForOther')}</button>
            </p>
          )}
        </div>
      )}

      {extension && extSeat !== null && (
        <p className="wk-hint">
          {rich(t('forms.card.extFor', { name: extSeat.recipientName ?? t('forms.card.yourEntry') }), b)}
        </p>
      )}

      {!extension && !pageDecides && subjects.length > 0 && !nameless && !form.closed && !blind && (
        <div className="wk-form-whompick">
          <label className="wk-field">
          <span>{form.forKind === 'person' ? t('forms.card.whomPerson')
            : form.forKind === 'group' ? t('forms.card.whomGroup') : t('forms.card.whomRole')}</span>

          <select
            value={chosen ?? ''}
            onChange={(e) => setChosen(e.target.value === '' ? null : e.target.value)}
          >
            <option value="">{t('forms.card.typeMyself')}</option>
            {subjects.map((one) => (
              <option key={one.roleId} value={one.roleId}>
                {one.name ?? t('forms.card.noName')}{one.isMine && ` ${t('forms.card.me')}`}
              </option>
            ))}
          </select>
          </label>
          <MoreInfo more={t('forms.card.whomHint')}>{t('forms.card.whomShort')}</MoreInfo>
        </div>
      )}

      {/*
        WARUM es zu ist — nach dem, was dieser Browser versucht hat. Vorher
        stand hier für jeden derselbe Satz („prowadzący naprawi to…"), auch
        für den, der nur seine Schlüssel nicht im Tab hatte, und auch dort, wo
        das Formular mit Absicht nur für die Menschen seines Bereichs ist.
      */}
      {unreadable > 0 && !form.closed && (
        <p className="wk-warn">
          {blind ? t('forms.card.unreadableAll') : t('forms.card.unreadableSome', { count: unreadable })}
          {' '}{t('forms.card.unreadableWhy')}{' '}
          {account === 'locked'
            ? t('forms.card.unreadableLocked')
            : account === 'open'
              ? t('forms.card.unreadableNoAccess')
              : t('forms.card.unreadableSignIn')}
          {' '}{t('forms.card.unreadablePublic')}
        </p>
      )}

      {!nameless && !form.closed && !blind && (
        <form className="wk-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <FormFlow
            items={layout}
            fields={byId}
            answers={answers}
            outcome={outcome}
            onAnswer={(fieldId, value) => setAnswers((before) => {
              const next = { ...before, [fieldId]: value };
              /* 0083 — aus einem gültigen PESEL folgt das Geburtsdatum, wenn es noch leer ist. */
              const born = byId.get(fieldId)?.kind === 'pesel' && peselValid(value) ? peselBirth(value) : null;
              const bornField = born === null ? undefined : fields.find((f) => f.identityRole === 'born' && f.kind === 'date');
              if (bornField !== undefined && born !== null && (next[bornField.fieldId] ?? '').trim() === '') next[bornField.fieldId] = born;
              return next;
            })}
          />

          {/*
            0087 — DIE ZUSTIMMUNG AUF PAPIER, AM ENDE DES FORMULARS: kein Häkchen,
            das das Kind statt der Eltern setzt, sondern das Blatt zum
            Unterschreiben — schon jetzt zu drucken, und nach dem Absenden wieder.
            2026-10-24 — ERST, WENN DAS FORMULAR AUSGEFÜLLT IST (wie „Wyślij"):
            ein Blatt ohne den Namen des Elternteils oder sein Telefon unterschreibt
            niemand sinnvoll. Der Hinweis steht schon vorher da — gedruckt wird erst dann.
          */}
          {paperNeeded(form.after, (id) => (outcome.hidden.has(id) ? undefined : answers[id]), { fields, signs: signsShown(layout, outcome.hidden) }) && (
            <div className="wk-paper-note wk-paper-end">
              {missing.length === 0 && wrong.length === 0 ? (
                <p>
                  {rich(form.after?.signer != null ? t('forms.card.paperReadySigner', { signer: form.after.signer }) : t('forms.card.paperReady'), b)}
                </p>
              ) : (
                <p>
                  {rich(form.after?.signer != null ? t('forms.card.paperLaterSigner', { signer: form.after.signer }) : t('forms.card.paperLater'), b)}
                </p>
              )}
              <SignSheetButton
                formId={partId}
                values={signValues()}
                submittedAt={null}
                className="wk-btn wk-btn-quiet"
                label={t('forms.card.printConsent')}
                disabled={missing.length > 0 || wrong.length > 0}
              />
            </div>
          )}

          {failed !== null && <p className="wk-error">{failed}</p>}

          <div className="wk-actions">
            <button type="submit" className="wk-btn" disabled={busy || missing.length > 0 || wrong.length > 0}>
              {busy ? t('forms.card.sending') : t('forms.card.send')}
            </button>

            {missing.length > 0 && (
              <span className="wk-blocker">
                {t('forms.card.missing', { list: missing.map((f) => outcome.labels.get(f.fieldId) ?? f.label ?? t('forms.card.sealed')).join(', ') })}
              </span>
            )}
            {wrong.length > 0 && (
              <span className="wk-blocker">
                {t('forms.card.fix', { list: wrong.map((f) => outcome.labels.get(f.fieldId) ?? f.label ?? 'PESEL').join(', ') })}
              </span>
            )}
          </div>

        </form>
      )}
    </>
  );
}

/**
 * Die Stelle eines Formulars, das NUR der Koordinator ausfüllt (0047).
 *
 * Wer angemeldet ist und es führt, bekommt hier seine Liste — alle Menschen
 * des erweiterten Formulars, je mit seinen Notizen. Alle anderen sehen einen
 * Satz: ein leerer Kasten sähe kaputt aus.
 *
 * <b>„Alle anderen" sind auch die Angemeldeten, die es nicht führen.</b> Für
 * sie stand hier die Absage des Dienstes in Rot („Ani tego adresu nie
 * prowadzisz…") — ein Fehler, wo keiner ist: sie haben nichts falsch gemacht,
 * die Stelle ist nur nicht ihre. Gefragt wird deshalb vorher, mit derselben
 * Auskunft, die auch die Kanzlei benutzt (`loadSteps`).
 */
function OfficeOnly({ partId, baseId, title, repeat }: { partId: string; baseId: string; title: string; repeat: Repeat }) {
  const [who, setWho] = useState<Who | null | undefined>(undefined);
  const [leads, setLeads] = useState<boolean | undefined>(undefined);
  const t = useT();

  useEffect(() => {
    let alive = true;

    void (async () => {
      const found = await whoIsThere().catch(() => null);
      const may = found === null ? false : await loadSteps(partId).then(() => true, () => false);

      if (alive) { setWho(found); setLeads(may); }
    })();

    return () => { alive = false; };
  }, [partId]);

  return (
    <>
      {title !== '' && <h2 className="wk-card-title">{title}</h2>}
      {who === undefined || leads === undefined ? (
        <Loading label={t('common.loading')} />
      ) : who === null ? (
        <p className="wk-card-muted">{t('forms.card.officeSignIn')}</p>
      ) : !leads ? (
        <p className="wk-card-muted">{t('forms.card.office')}</p>
      ) : (
        <ExtensionSheet extensionId={partId} baseId={baseId} audience="office" who={who} repeat={repeat} name={title} />
      )}
    </>
  );
}

/** 0104 — ein Unterformular, für den oben gewählten Menschen: sein Eintrag, im laufenden Zeitraum. */
function SubjectSubform({ subject, partId, title, writable, repeat }: {
  subject: EntrySubject;
  partId: string;
  title: string;
  writable: boolean;
  repeat: Repeat;
}) {
  const t = useT();
  const head = title !== '' && <h2 className="wk-card-title">{title}</h2>;
  const chosen = subject.chosen;
  if (subject.desk === null || subject.ring == null) return <>{head}<p className="wk-card-muted">{t('forms.card.subjectAfterPick')}</p></>;
  if (chosen === null) return <>{head}<p className="wk-card-muted">{t('forms.card.subjectPick')}</p></>;
  const data = subject.desk.extData.get(partId);
  if (data === undefined) return <>{head}<p className="wk-card-muted">{t('forms.card.subjectNoKey')}</p></>;
  const round = roundOf(repeat);
  const entry = data.registrations.find((r) => r.baseId === chosen.s.registrationId && (r.round ?? '') === round);

  return (
    <div data-subject-subform={partId}>
      {head}
      <p className="wk-entry-who">
        <strong>{chosen.name}</strong>
        {repeat !== 'once' && <span className="wk-row-side"> · {roundLabel(repeat, round)}</span>}
        {!writable && <span className="wk-row-side"> · {t('forms.card.personFills')}</span>}
      </p>
      <ExtensionEntry key={chosen.s.registrationId} extensionId={partId} ext={data} baseRegistrationId={chosen.s.registrationId}
        entry={entry} editable={writable} round={round} onSaved={() => deskChanged(subject.formId)} />
    </div>
  );
}

/** 0083 — der eigene Text nach dem Absenden: Zeile für Zeile, wie eingegeben. */
function AfterText({ text }: { text: string }) {
  return (
    <div className="wk-after-text">
      {text.split(/\n{2,}/).map((para, i) => (
        <p key={i}>{para.split('\n').map((line, j) => <span key={j}>{j > 0 && <br />}{line}</span>)}</p>
      ))}
    </div>
  );
}

export default FormCard;
