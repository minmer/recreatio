/**
 * Die eigene Einsendung — nachlesen, bestätigen und berichtigen.
 *
 * <b>Sie steht in einer eigenen Datei, weil drei Stellen sie zeichnen:</b> das
 * Portal in seiner eingebauten Gestalt, der Baustein `seat-submission`, den
 * eine Kanzlei selbst auf die Seite legt (0028), und die Durchsicht oben auf
 * der Seite nach dem ersten Öffnen (0046). Dreimal dasselbe zu schreiben
 * hiesse, dass eine Fassung die Verbesserung der anderen nicht mitbekommt.
 *
 * <b>Die Angabe gehört dem Menschen.</b> Ihn für einen Tippfehler in die
 * Kanzlei zu schicken hiesse: sie gehört dem Amt. Also steht der Knopf hier,
 * und die Änderung geht denselben Weg wie die erste Einsendung — ein frischer
 * Schlüssel je Wert, einmal für das Amt verpackt und einmal für ihn selbst.
 *
 * <b>Ob er eine Antwort ändern darf, sagt die FRAGE</b> (0044), nicht die Seite,
 * auf der sie steht — und der Dienst prüft es.
 *
 * <b>Bestätigt wird die GANZE Einsendung auf einmal</b> (0046), nicht jede
 * Nummer für sich: der Mensch sieht alles, was er angegeben hat, und sagt
 * einmal „Wszystko się zgadza". Vorher stand neben jeder Nummer „To mój
 * numer" — und wer eine Nummer bestätigt hatte, hatte die Adresse darunter
 * nie angesehen.
 *
 * <b>Wer etwas ändert, bekommt einen neuen Link</b> (0046). Der alte ist
 * vielleicht an eine Nummer gegangen, die gerade berichtigt wurde — wer ihn
 * dort findet, soll damit nicht mehr hineinkommen.
 */

import { useState } from 'react';

import { fromBase64Url } from '../core/crypto';
import { consentGiven, consentText } from './form';
import { reviseSubmission } from './revisions';
import { type OwnAnswer } from './submissions';
import { loadPublicIntake } from './intake';
import { Phones } from './Phones';
import { takeLink } from '../seats/ownLink';
import { seatPath, type SubmittedValue } from '../seats/seat';
import { confirmSubmission } from '../seats/seatCheck';
import type { SeatView } from '../seats/seatContext';
import { underOf } from '../seats/seatKeep';
import { fmtDate, rich, useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { SignSheetButton } from './SignSheet';

/**
 * Welche eigenen Einsendungen ein Portal zeigt — und von jeder welche Antworten.
 *
 * <b>Je Einsendung ein Abschnitt.</b> Ein Platz kann mehrere tragen: zwei
 * Formulare, oder dasselbe zweimal.
 *
 * @param formId Nur Einsendungen aus diesem Formular; `null` heisst: aus allen
 *   (die eingebaute Gestalt des Portals, und ein Baustein, der noch keines nennt).
 * @param show Welche Fragen; `null` heisst: alle.
 */
export function OwnSubmissions({ seat, formId, show }: {
  seat: SeatView;
  formId: string | null;
  show: ReadonlySet<string> | null;
}) {
  const t = useT();
  const shown = (v: { formId: string; fieldId: string }) =>
    (formId === null || v.formId === formId) && (show === null || show.has(v.fieldId));

  const mine = seat.submitted.filter(shown);
  const registrations = [...new Set(mine.map((v) => v.registrationId))];

  if (registrations.length === 0) {
    return <p className="wk-empty">{t('forms.own.nothing')}</p>;
  }

  return (
    <>
      {registrations.map((registrationId) => {
        const these = mine.filter((v) => v.registrationId === registrationId);
        /* 0083 — das Blatt zum Unterschreiben, wenn das Formular für diese Antworten Papier verlangt. Aus ALLEN Antworten, nicht nur den gezeigten. */
        const all = new Map(seat.opened.filter((o) => o.registrationId === registrationId && o.value !== null).map((o) => [o.fieldId, o.value!]));
        const block = (
          <>
            <Submission
              key={registrationId}
              seat={seat}
              values={these}
              open={seat.opened.filter((o) => o.registrationId === registrationId && shown(o))}
            />
            {these[0] !== undefined && (
              <div className="wk-actions">
                <SignSheetButton formId={these[0].formId} values={all} submittedAt={these[0].submittedAt} className="wk-btn wk-btn-quiet" />
              </div>
            )}
          </>
        );

        if (registrations.length === 1) return <section key={registrationId}>{block}</section>;

        return (
          <section className="wk-seat-one" key={registrationId}>
            <h3 className="wk-seat-who">
              {t('forms.own.entryOf', { date: fmtDate(new Date(these[0].submittedAt), { day: 'numeric', month: 'long', year: 'numeric' }, t.lang) })}
            </h3>
            {block}
          </section>
        );
      })}
    </>
  );
}

/**
 * DURCHSEHEN, BEVOR ES WEITERGEHT (0046) — oben auf der Seite, solange eine
 * Einsendung dieses Platzes noch nicht bestätigt ist.
 *
 * <b>Alle Angaben, nicht die, die der Baustein darunter zeigt.</b> Die Kanzlei
 * kann auf ihrer Seite nur einen Teil zeigen lassen — bestätigt wird aber das
 * Ganze, und vor allem die Kontakte, auf die sie ihre Nachrichten schickt.
 */
export function ReviewSubmissions({ seat, who, formId = null }: {
  seat: SeatView;
  who: string | null;
  /** 0098 — nur die Einsendungen dieses Formulars (der Baustein „Zgłoszenie osoby" zeigt eines). */
  formId?: string | null;
}) {
  const t = useT();
  if (seat.seatKey === null) return null;

  const waiting = [...new Set(seat.submitted
    .filter((v) => v.confirmedAt === null && (formId === null || v.formId === formId))
    .map((v) => v.registrationId))];

  if (waiting.length === 0) return null;

  return (
    <section className="wk-review" aria-labelledby={`review-${seat.seatId}`}>
      <h2 className="wk-h2" id={`review-${seat.seatId}`}>
        {who === null ? t('forms.own.reviewTitle') : t('forms.own.reviewTitleWho', { who })}
      </h2>
      <p className="wk-card-text">
        {rich(t('forms.own.reviewHint'), { b: (s, k) => <strong key={k}>{s}</strong> })}
      </p>

      {waiting.map((registrationId) => (
        <Submission
          key={registrationId}
          seat={seat}
          values={seat.submitted.filter((v) => v.registrationId === registrationId)}
          open={seat.opened.filter((o) => o.registrationId === registrationId)}
          review
        />
      ))}
    </section>
  );
}

/**
 * EINE Einsendung — was er eingetragen hat, und der Weg, es zu ändern.
 *
 * @param review Die Durchsicht nach dem ersten Öffnen: mit „Wszystko się
 *   zgadza". In einem Baustein steht die Bestätigung nicht — dort ist oft nur
 *   ein Teil der Angaben zu sehen, und bestätigt wird das Ganze.
 */
export function Submission({ seat, values, open, review = false }: {
  seat: SeatView;
  values: readonly SubmittedValue[];
  open: readonly OwnAnswer[];
  review?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const t = useT();

  const { seatKey } = seat;
  const registrationId = values[0]?.registrationId;
  const confirmedAt = values[0]?.confirmedAt ?? null;

  const rowOf = (fieldId: string) => values.find((v) => v.fieldId === fieldId);

  /* Was er selbst ändern darf — die Frage sagt es (0044), und nur mit dem Schlüssel aus dem Link. */
  const editable = seatKey === null ? [] : open.filter((one) => rowOf(one.fieldId)?.selfEdit === true);
  const fixed = open.filter((one) => !editable.includes(one));

  const start = () => {
    const from: Record<string, string> = {};
    for (const one of editable) from[one.fieldId] = one.value ?? '';

    setDraft(from);
    setFailed(null);
    setEditing(true);
  };

  const changed = editable.filter((one) => (draft[one.fieldId] ?? '') !== (one.value ?? ''));

  /*
   * 0093 — EIN NEUER LINK NUR, WO ER HINGEHT. Der neue Link (0046) ist für eine
   * geänderte Nummer oder Adresse da: der alte könnte bei der falschen gelandet
   * sein. Wer nur seine Ziele oder eine Bemerkung berichtigt, behält seinen Link
   * — sonst ginge jedes Mal der aus der SMS kaputt.
   */
  const reaches = (fieldId: string) => { const kind = rowOf(fieldId)?.kind; return kind === 'phone' || kind === 'email'; };
  const rotates = changed.some((one) => reaches(one.fieldId));
  const mayRotate = editable.some((one) => reaches(one.fieldId));

  /**
   * „Wszystko się zgadza" — einmal für die ganze Einsendung.
   *
   * <b>Danach wird neu geladen</b>, statt den Zustand hier zu erraten: was
   * gilt, sagt der Dienst.
   */
  const confirm = async () => {
    if (registrationId === undefined) return;
    setBusy(true);
    setFailed(null);

    try {
      await confirmSubmission(seat.token, registrationId);
      seat.reload();
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('forms.own.confirmFailed'));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (seatKey === null || registrationId === undefined) return;

    setBusy(true);
    setFailed(null);

    try {
      /*
       * Die öffentliche Annahmehälfte holt sich die Seite selbst — sie kennt
       * den Bereich aus der eigenen Einsendung.
       */
      const intake = await loadPublicIntake(values[0].areaId);

      await reviseSubmission(
        seat.token, registrationId,
        changed.map((one) => ({ fieldId: one.fieldId, value: draft[one.fieldId] ?? '' })),
        { intakePublic: fromBase64Url(intake.publicKey), seatKey });

      setEditing(false);

      /* Nichts geändert, wohin ein Link geht: der Link bleibt (0093). */
      if (!rotates) { seat.reload(); return; }

      /*
       * DER NEUE LINK (0046). Gespeichert ist schon — schlägt nur das hier
       * fehl, bleibt der alte Link gültig, und die Änderung steht trotzdem.
       */
      try {
        /* 0171 — kept here before the service is asked: a lost answer loses no link (`ownLink.ts`). */
        const under = underOf(seat.token);
        const next = await takeLink(seat.token, seat.seatId, seatKey, { way: 'rotate', why: 'saved' });

        /* Über die Adresse, wie jeder Link: sie legt den neuen Schlüssel ab und öffnet die Seite neu. */
        window.location.hash = seatPath(next, under);
        return;
      } catch {
        seat.reload();
      }
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('forms.ext.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  /** Eine Zeile zum Lesen — die Frage, die Antwort, und bei einer Nummer, ob ein SMS-Link sie bestätigt hat. */
  const line = (one: OwnAnswer) => {
    const row = rowOf(one.fieldId);

    return (
      <div key={one.fieldId}>
        <dt className="wk-row-side">{one.label ?? t('forms.ext.sealedQuestion')}</dt>
        <dd>
          {/* 0083 — eine Zustimmung: ja oder nein, und der Wortlaut, dem zugestimmt wurde. */}
          {row?.kind === 'consent'
            ? (one.value === null ? t('forms.card.sealed') : consentGiven(one.value)
              ? <>{t('forms.own.consentYes')} <span className="wk-consent-text">{consentText(one.value)}</span></>
              : t('forms.own.consentNo'))
            : one.value ?? t('forms.card.sealed')}

          {/*
            NUR, WAS EIN GEKLICKTER LINK BELEGT (0030/0031): dass unter DIESER
            Nummer jemand erreichbar war. Ein eigener Knopf je Nummer steht hier
            nicht mehr — bestätigt wird das Ganze.
          */}
          {row !== undefined && row.kind === 'phone' && row.verifiedAt !== null && row.verifiedWay === 'sms' && (
            <span className="wk-chip-ok" title={t('forms.own.smsOkTitle')}>
              {' '}{t('forms.own.smsOk')}
            </span>
          )}
        </dd>
      </div>
    );
  };

  if (!editing) {
    return (
      <>
        <dl className="wk-card-lines">{open.map(line)}</dl>

        {failed !== null && <p className="wk-error">{failed}</p>}

        {review && confirmedAt === null && seatKey !== null ? (
          <>
            <div className="wk-actions">
              <button type="button" className="wk-btn" disabled={busy} onClick={() => void confirm()}>
                {busy ? t('common.saving') : t('forms.own.allRight')}
              </button>
              {editable.length > 0 && (
                <button type="button" className="wk-link-btn" disabled={busy} onClick={start}>
                  {t('forms.own.fix')}
                </button>
              )}
            </div>
            {mayRotate && (
              <p className="wk-hint">
                {t('forms.own.rotateHint')}
              </p>
            )}
          </>
        ) : (
          <>
            {confirmedAt !== null && !review && (
              <p className="wk-hint">
                {t('forms.own.confirmed', { date: fmtDate(new Date(confirmedAt), { day: 'numeric', month: 'long', year: 'numeric' }, t.lang) })}
              </p>
            )}

            {editable.length > 0 && (
              <div className="wk-actions">
                <button type="button" className="wk-btn" onClick={start}>{t('forms.own.fix')}</button>
              </div>
            )}
          </>
        )}
      </>
    );
  }

  return (
    <>
      {editable.map((one) => {
        const kind = rowOf(one.fieldId)?.kind;
        const value = draft[one.fieldId] ?? '';
        const set = (next: string) => setDraft({ ...draft, [one.fieldId]: next });

        return (
          <label className="wk-field" key={one.fieldId}>
            <span>{one.label ?? t('forms.ext.sealedQuestion')}</span>

            {/*
              Wie im Formular: eine Nummer wird zum Plättchen, eine Auswahl
              bleibt eine Auswahl, ein längerer Text ein längerer Text.
            */}
            {kind === 'consent' ? (
              /*
               * 0083 — EINE ZUSTIMMUNG LÄSST SICH ZURÜCKNEHMEN, so leicht, wie sie
               * gegeben wurde (RODO Art. 7 Abs. 3) — und wiedergeben, mit dem
               * Wortlaut von damals. Eine nie gegebene gibt man im Formular.
               */
              <span className="wk-check">
                <input
                  type="checkbox" checked={consentGiven(value)} disabled={busy || !consentGiven(one.value)}
                  onChange={(e) => set(e.target.checked ? one.value ?? '' : '')}
                />
                <span>{consentGiven(value) ? t('forms.own.consentOn') : t('forms.own.consentOff')}{consentGiven(one.value) ? '' : ` ${t('forms.own.consentInForm')}`}</span>
              </span>
            ) : kind === 'phone' ? (
              <Phones value={value} disabled={busy} onChange={set} />
            ) : kind === 'choice' && one.options.length > 0 ? (
              <select value={value} disabled={busy} onChange={(e) => set(e.target.value)}>
                <option value="">—</option>
                {/* Was dasteht, bleibt wählbar — auch wenn die Liste es nicht mehr führt. */}
                {value !== '' && !one.options.includes(value) && <option value={value}>{value}</option>}
                {one.options.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            ) : kind === 'text' ? (
              <textarea rows={4} value={value} disabled={busy} onChange={(e) => set(e.target.value)} />
            ) : (
              <input
                type={kind === 'date' ? 'date' : kind === 'number' ? 'number'
                  : kind === 'email' ? 'email' : 'text'}
                value={value}
                disabled={busy}
                onChange={(e) => set(e.target.value)}
              />
            )}
          </label>
        );
      })}

      {/* Was er nicht selbst ändern darf, steht daneben — und sagt, wer es kann. */}
      {fixed.length > 0 && (
        <>
          <dl className="wk-card-lines">{fixed.map(line)}</dl>
          <p className="wk-hint">{t('forms.own.fixedHint')}</p>
        </>
      )}

      {failed !== null && <p className="wk-error">{failed}</p>}

      <p className="wk-hint">
        {t('forms.own.sealedHint')}
        {rotates && <> {rich(t('forms.own.rotateNow'), { b: (s, k) => <strong key={k}>{s}</strong> })}</>}
      </p>

      <div className="wk-actions">
        <button
          type="button" className="wk-btn"
          disabled={busy || changed.length === 0}
          onClick={() => void save()}
        >
          {busy ? t('common.saving') : changed.length > 0 ? t('forms.own.saveCount', { count: changed.length }) : t('common.save')}
        </button>

        <button
          type="button" className="wk-link-btn" disabled={busy}
          onClick={() => setEditing(false)}
        >
          {t('common.cancel')}
        </button>
      </div>
    </>
  );
}
