/**
 * 2026-12-23 — PHASE 0, P0.3 Schritt 6 (documentation/PEOPLE-AND-GROUPS.md §12.2): DER MENSCH ERNEUERT SEINEN LINK SELBST.
 *
 * <b>Warum.</b> Lag der Schlüssel eines Platzes unter dem Schlüssel des Bereichs, konnte jeder Leser ihn öffnen und
 * darin den persönlichen Link lesen (S1). Seit Phase 0 bekommt diesen Umschlag nur noch, wer den Bereich führt — aber
 * ein Link, den jemand schon gelesen hat, bleibt gelesen. Ein NEUER Link macht ihn wertlos.
 *
 * <b>Wer es tut: der Browser des Menschen, beim nächsten Besuch</b> — einmal. Er hält den Platzschlüssel, versiegelt
 * ihn unter einem neuen Linkgeheimnis (`rotateSeat`, wie nach einer Berichtigung, 0046) und behält den neuen Link. Der
 * alte endet sofort; der Mensch verliert nichts, sein Gerät hat den neuen. Ein anderes Gerät mit dem alten Link braucht
 * danach einen neuen von der Leitung (die Liste „seit 30 Tagen nicht erneuert" nennt ihn ihr).
 *
 * 2026-12-31 (0171, DECISIONS.md R30) — NUR NOCH BEI EINEM DIENST VOR 0171: danach sagt er nie „fällig". Von selbst endet kein Link mehr; wer seinen
 * erneuern will, tut es selbst (`LinkCare.tsx`).
 *
 * <b>Ob es nötig ist, sagt der Dienst</b> (`POST /seat/{token}/renewal`): nur wenn der Schlüssel je unter dem Bereich
 * lag und der Link seitdem nie neu wurde. Ein Dienst von vorher kennt die Frage nicht — dann geschieht nichts.
 */

import { call } from '../core/session';
import { identityFirst, takeLink } from './ownLink';

/** Einmal je Tab und Platz — zwei Bauteile desselben Platzes erneuern nicht zweimal. */
const asked = new Set<string>();

/** Muss dieser Link neu? Ohne Antwort (ein Dienst von vorher, kein Netz): nein. */
export const renewalDue = (token: string): Promise<boolean> =>
  call<{ due?: boolean }>(`/seat/${encodeURIComponent(token)}/renewal`, { method: 'POST', credentials: 'omit' })
    .then((r) => r.due === true, () => false);

/**
 * DEN LINK ERNEUERN, WENN ER FÄLLIG IST — mit dem schon geöffneten Platzschlüssel. Gibt den neuen Token zurück, oder
 * `null`, wenn nichts geschah. Eine Identität (die Unterschrift in Rozmowy), die noch unter einem Linkschlüssel liegt,
 * wird vorher unter den Platzschlüssel gelegt (`seatIdentity`) — sonst ginge sie mit dem alten Link verloren; geht das
 * nicht, bleibt der Link, wie er ist.
 */
export async function renewWhenDue(token: string, seatId: string, seatKey: Uint8Array): Promise<string | null> {
  if (asked.has(token)) return null;
  asked.add(token);
  if (!(await renewalDue(token))) return null;

  try {
    await identityFirst(token, seatId, seatKey);
    const next = await takeLink(token, seatId, seatKey, { way: 'rotate', why: 'renewed' });
    asked.add(next.token);
    return next.token;
  } catch {
    return null;
  }
}
