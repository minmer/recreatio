/**
 * Der Schlüssel des Kontos soll einen NEUSTART überstehen — ohne dass der Dienst ihn liest.
 *
 * <b>Was in der Hülle liegt</b> (0154): der 32-Byte-PasswordKey der ersten Art, wie bisher, oder `0x02 ‖ OwnKey`
 * (33 Byte) für die eigenen Schlüssel. Eine ältere Fassung, die 33 Byte bekommt, meldet sich damit nicht an und fragt
 * nach dem Passwort.
 *
 * <b>Zwei Hälften, und keine genügt allein.</b> Dieses Gerät behält einen
 * Zufallsschlüssel in seiner Ablage (`vault`: im Browser der `localStorage`,
 * in der App der Android Keystore); der Dienst behält den PasswordKey, unter
 * genau diesem Schlüssel versiegelt. Was wo liegt, entscheidet, was ein
 * Angreifer davon hat:
 *
 * <code>
 *   nur die Datenbank   Hüllen ohne Öffner                    nichts
 *   nur dieses Gerät    Öffner ohne Hülle*                    nichts
 *   beides zusammen     alles
 *
 *   * die Hülle gibt der Dienst nur gegen eine gültige Sitzung heraus
 * </code>
 *
 * <b>Warum die AAD auf das KONTO lautet und nicht auf das Gerät.</b> Auf einem
 * Rechner können zwei Menschen arbeiten; beide benutzen denselben
 * Geräteschlüssel, denn der gehört dem Browser. Nennte die AAD das Gerät,
 * hätten beide Hüllen dasselbe Etikett — und die eine ginge unter dem anderen
 * Konto auf. Der Kontoname trennt sie.
 *
 * <b>Was hier NICHT geschieht.</b> Der Schlüssel wird nicht im Klartext
 * abgelegt, weder hier noch dort. Was in der Ablage liegt, ist der Öffner —
 * für sich genommen wertlos, solange niemand angemeldet ist. In der App liegt
 * selbst er nur versiegelt, unter einem Schlüssel, der die Hardware nicht
 * verlässt (KeyVaultPlugin).
 *
 * Die strenge Betriebsart (`tab`) benutzt diese Datei gar nicht: dort lebt der
 * Schlüssel nur im Speicher, und beim Umschalten wirft der Dienst die Hüllen weg.
 */

import { aad, Field, fromBase64Url, KEY_SIZE, open, seal, toBase64Url } from './crypto';
import type { HeldKey } from './keyring';
import { vault } from './platform';

/** Die Fassung steht im Namen: ändert sich die Form, beginnt ein neues Gerät. */
const SLOT = 'recreatio:device:v1';

export interface Device {
  /** Sagt dem Dienst, WELCHE Hülle zu holen ist. Kein Geheimnis. */
  readonly id: string;
  /** Der Öffner. Verlässt dieses Gerät nie. */
  readonly key: Uint8Array;
}

/**
 * Das Etikett der Hülle.
 *
 * Auf das Konto, nicht auf das Gerät — siehe oben. `account_key` ist der Ort,
 * an dem sie liegt, und benennt damit die Sache, um die es geht.
 */
const keptAad = (accountId: string) =>
  aad('kernel', 'account_key', accountId, Field.AccountKeptKey, 1);

/**
 * Was in der Ablage dieses Geräts liegt — oder `null`.
 *
 * <b>Jeder Zugriff ist eingefasst.</b> Die Ablage kann gesperrt sein (privates
 * Fenster, abgeschaltete Seitendaten) oder ihren Schlüssel verloren haben (die
 * App neu installiert). Das ist kein Fehler, sondern eine Lage — und die
 * richtige Antwort darauf ist, den Schlüssel eben nicht aufzubewahren, nicht
 * ein Absturz.
 */
async function stored(): Promise<Device | null> {
  try {
    const raw = await vault.get(SLOT);
    if (raw === null) return null;

    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;

    const { id, key } = parsed as { id?: unknown; key?: unknown };
    if (typeof id !== 'string' || typeof key !== 'string' || id === '') return null;

    const opener = fromBase64Url(key);
    return opener.length === KEY_SIZE ? { id, key: opener } : null;
  } catch {
    return null;
  }
}

/**
 * Dieses Gerät — vorhanden oder neu gewürfelt.
 *
 * `null` heisst: dieser Browser lässt nichts ablegen. Dann bleibt es beim
 * Schlüssel im Speicher, und nach dem Neuladen wird nach dem Passwort gefragt.
 */
/**
 * Nur NACHSEHEN, ob dieses Gerät schon eines ist.
 *
 * Getrennt von <see cref="device"/>, weil Nachsehen nichts anlegen darf: wer
 * bloss prüft, ob etwas verwahrt liegt, soll dabei keine Gerätekennung in den
 * Speicher schreiben.
 */
export const knownDevice = (): Promise<Device | null> => stored();

export async function device(): Promise<Device | null> {
  const found = await stored();
  if (found !== null) return found;

  const made: Device = {
    id: crypto.randomUUID(),
    key: crypto.getRandomValues(new Uint8Array(KEY_SIZE))
  };

  return (await vault.put(SLOT, JSON.stringify({ id: made.id, key: toBase64Url(made.key) }))) ? made : null;
}

/** Das erste Byte vor einem OwnKey (0154). Ein PasswordKey steht ohne Vorsatz da, wie bisher. */
const OWN_MARK = 0x02;

/** Den Schlüssel versiegeln — fertig für den Dienst, der ihn nicht öffnet. */
export async function sealKept(accountId: string, on: Device, held: HeldKey): Promise<string> {
  const body = held.way === 'own' ? new Uint8Array([OWN_MARK, ...held.key]) : held.key;
  try {
    return toBase64Url(await seal(on.key, keptAad(accountId), body));
  } finally {
    if (body !== held.key) body.fill(0);
  }
}

/** Und zurück. Wirft, wenn die Hülle nicht zu diesem Gerät und Konto gehört oder ihr Inhalt keine bekannte Form hat. */
export async function openKept(accountId: string, on: Device, sealedText: string): Promise<HeldKey> {
  const body = await open(on.key, keptAad(accountId), fromBase64Url(sealedText));
  if (body.length === KEY_SIZE) return { key: body, way: 'first' };
  if (body.length === KEY_SIZE + 1 && body[0] === OWN_MARK) {
    const key = body.slice(1);
    body.fill(0);
    return { key, way: 'own' };
  }
  body.fill(0);
  throw new RangeError();
}
