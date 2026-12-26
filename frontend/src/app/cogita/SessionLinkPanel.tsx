/**
 * 2026-12-23 (P0.6, PEOPLE-AND-GROUPS.md §14.6) — DER LINK BEIM GASTGEBER: bis wann Link und Code gelten, „Zakończ link" (sie enden
 * jetzt, die Sitzung geht für ihre Mitglieder weiter) und „Nowy link" (neues Geheimnis, neuer Code, neue Zeit). Die Wahl der Zeit beim
 * Anlegen steht im Formular (`SessionForm.tsx`, `LifetimeSelect`). Gerechnet wird in `sessionLink.ts`.
 *
 * Ein Dienst von vorher schickt kein `joinUntil`: dann zeigt das Feld nichts und bietet nichts an.
 */

import { useEffect, useState } from 'react';

import { call } from '../core/session';
import { fmtDate, useT, type T } from '../core/i18n';
import { askText } from '../ui/dialogs';
import { QrCode } from '../ui/QrCode';
import { rememberSecret } from './live';
import { clampJoinMinutes, DEFAULT_JOIN_MINUTES, hashOfSecret, JOIN_MINUTES, linkRound, linkState, roundSecret, type LinkKeys, type LinkRow } from './sessionLink';
import { useBusy } from './ui';

/** Eine Zeit zur Wahl, in Worten („30 min", „2 Stunden (Vorgabe)"). */
export function lifetimeLabel(t: T, minutes: number): string {
  const said = minutes < 60 ? t('cogitaViewsStats.sess.link.minutes', { count: minutes }) : t('cogitaViewsStats.sess.link.hours', { count: minutes / 60 });
  return minutes === DEFAULT_JOIN_MINUTES ? t('cogitaViewsStats.sess.link.byDefault', { label: said }) : said;
}

/** Die Wahl der Zeit (beim Anlegen und für einen neuen Link). */
export function LifetimeSelect({ value, onChange, label, data }: { value: number | undefined; onChange: (minutes: number) => void; label: string; data?: string }) {
  const t = useT();
  return (
    <label className="wk-field"><span>{label}</span>
      <select value={clampJoinMinutes(value)} onChange={(e) => onChange(clampJoinMinutes(Number(e.target.value)))} data-sess-join-minutes={data ?? ''}>
        {JOIN_MINUTES.map((m) => <option key={m} value={m}>{lifetimeLabel(t, m)}</option>)}
      </select>
    </label>
  );
}

/** Link und Code enden jetzt. */
export const endLink = (sessionId: string): Promise<LinkRow> =>
  call<LinkRow>(`/cogita/session/${encodeURIComponent(sessionId)}/link/end`, { method: 'POST', body: '{}' });

/**
 * Ein neuer Link: die nächste Runde. Hat die Sitzung einen Link, rechnet dieses Gerät das Geheimnis der Runde aus dem Bereichsschlüssel
 * (`sessionLink.ts`) und merkt es sich; ohne diesen Schlüssel geht es hier nicht. Ein neuer Code entsteht beim Dienst.
 */
export async function newLink(row: LinkRow, keys: LinkKeys | null, minutes: number, t: T): Promise<LinkRow> {
  const round = linkRound(row) + 1;
  let joinHash: string | null = null;
  let secret: string | null = null;
  if (row.joinHash !== undefined && row.joinHash !== null) {
    secret = keys === null ? null : await roundSecret(row.sessionId, round, keys);
    if (secret === null) throw new Error(t('cogitaViewsStats.sess.link.noAreaKey'));
    joinHash = await hashOfSecret(secret);
  }
  const made = await call<LinkRow>(`/cogita/session/${encodeURIComponent(row.sessionId)}/link/new`, {
    method: 'POST', body: JSON.stringify({ round, joinHash, joinMinutes: clampJoinMinutes(minutes) })
  });
  /* Auch ein Teil der App, der das Geheimnis noch nicht nach der Runde rechnet, zeigt auf diesem Gerät dann den neuen Link. */
  if (secret !== null) rememberSecret(row.sessionId, secret);
  return made;
}

/** Die Uhr dieses Felds: alle 15 s — so wird aus „gilt bis 10:30" pünktlich „endete um 10:30". */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

/** Ist der Link jetzt lebendig (oder sagt ein Dienst von vorher nichts dazu)? Dann zeigt die Seite QR, Link und Code. */
export function useLinkLives(row: LinkRow): boolean {
  const state = linkState(row, useNow());
  return state.kind !== 'ended';
}

/** 2026-12-26 — how to join: the code and the QR code, at the teacher's desk and on the big screen while everybody is coming. */
export function JoinHere({ code, link, size }: { code: string | null; link: string | null; size: number }) {
  const t = useT();
  return (
    <>
      {code !== null && <p><span className="cg-muted">{t('cogitaViewsStats.sess.codeLabel')}</span> <strong className="cg-live-code">{code}</strong></p>}
      {link !== null && <div className="cg-qr" data-join-qr=""><QrCode value={link} size={size} /></div>}
    </>
  );
}

/** Das Feld des Gastgebers unter QR und Code. `onRow`: die Zeile nach „Zakończ" oder „Nowy". */
export function SessionLinkPanel({ row, keys, onRow }: { row: LinkRow; keys: LinkKeys | null; onRow: (row: LinkRow) => void }) {
  const t = useT();
  const now = useNow();
  const { busy, failed, run } = useBusy();
  const [minutes, setMinutes] = useState(DEFAULT_JOIN_MINUTES);
  const state = linkState(row, now);
  if (state.kind === 'none' || state.kind === 'unknown') return null;
  const time = (d: Date) => fmtDate(d, { hour: '2-digit', minute: '2-digit' }, t.lang);
  const make = () => void run(async () => {
    if (state.kind === 'open' && !(await askText(t('cogitaViewsStats.sess.link.newAsk')))) return;
    onRow(await newLink(row, keys, minutes, t));
  });
  return (
    <div className="cg-card" data-sess-link={state.kind} data-sess-link-round={linkRound(row)}>
      {state.kind === 'open'
        ? <p data-sess-link-until={state.until === null ? '' : state.until.toISOString()}>{state.until === null ? t('cogitaViewsStats.sess.link.noEndYet') : t('cogitaViewsStats.sess.link.until', { time: time(state.until) })}</p>
        : <p className="wk-warn" data-sess-link-ended={state.at.toISOString()}>{t('cogitaViewsStats.sess.link.ended', { time: time(state.at) })}</p>}
      <div className="cg-row">
        {state.kind === 'open' && (
          <button type="button" className="wk-link-btn" disabled={busy} data-sess-link-end="" onClick={() => void run(async () => {
            if (await askText(t('cogitaViewsStats.sess.link.endAsk'))) onRow(await endLink(row.sessionId));
          })}>{t('cogitaViewsStats.sess.link.end')}</button>
        )}
        <LifetimeSelect value={minutes} onChange={setMinutes} label={t('cogitaViewsStats.sess.link.newFor')} data="new" />
        <button type="button" className="wk-btn" disabled={busy} data-sess-link-new="" onClick={make}>{t('cogitaViewsStats.sess.link.new')}</button>
      </div>
      {failed !== null && <p className="wk-error">{failed}</p>}
    </div>
  );
}
