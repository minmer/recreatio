/**
 * Anmelden — der Browser-Teil.
 *
 * <b>Das Passwort verlässt diesen Rechner nicht.</b> Aus ihm entsteht hier ein
 * `PasswordKey` (Argon2id, 64 MiB), und nur der geht an den Dienst. Der Dienst
 * kann das Passwort deshalb nicht kennen — und deshalb auch nicht verlieren.
 *
 * <b>Dieselben Zahlen wie im Kernel.</b> 64 MiB, 3 Durchgänge, 32 Byte. Weichen
 * sie ab, entsteht ein anderer Schlüssel, und die Anmeldung scheitert mit einer
 * Meldung, die auf ein falsches Passwort zeigt — obwohl das Passwort stimmt.
 * Deshalb stehen sie hier als benannte Werte und nicht in einem Aufruf.
 */

import { fromBase64Url, toBase64Url } from './crypto';
import { announceForget, borrow, serve, type Held } from './keyring';
import { device, knownDevice, openKept, sealKept, type Device } from './kept';
import { t } from './i18n';
import { noteReach } from './reach';

/**
 * Wo der Dienst liegt.
 *
 * <b>Die Regel: der Dienst einer Seite heisst `api.` + ihr eigener Name.</b>
 * recreatio.pl fragt api.recreatio.pl, parish.pl fragt api.parish.pl.
 *
 * Das ist keine Ordnungsliebe, sondern die Bedingung dafür, dass man sich auf
 * einer eigenen Domain ANMELDEN kann: nur so ist das Sitzungskeks dort ein
 * eigenes und kein fremdes — und fremde Kekse blockieren Safari und Firefox
 * heute schon. Ein gemeinsamer Dienst unter EINEM Namen könnte öffentliche
 * Seiten ausliefern, aber niemanden anmelden.
 *
 * <b>Abgeleitet wird zur Laufzeit, nicht beim Bauen.</b> Stünde der Name im
 * Bündel, bräuchte jede Domain ihren eigenen Bau — und zwei Bündel derselben
 * Quelle laufen auseinander, sobald eines davon einmal vergessen wird. So
 * liefert EIN Bau jede Domain.
 *
 * `www.` fällt weg: www.recreatio.pl und recreatio.pl sind dieselbe Seite und
 * fragen denselben Dienst.
 *
 * `VITE_APP_API` schlägt weiterhin alles. Dafür gibt es zwei Fälle: eine
 * Domain, die bloss öffentliche Seiten zeigt und den gemeinsamen Dienst
 * mitbenutzt — und der Tag, an dem Dienst und Seite unter einem Ursprung
 * liegen (`/api`), wo es weder CORS noch fremde Kekse gibt.
 */
function serviceOrigin(): string {
  const set = import.meta.env.VITE_APP_API;
  if (set) return set;

  // In der Entwicklung leitet der Entwicklungsserver `/api` weiter
  // (vite.config.ts): ein Ursprung, kein CORS, das Keks kommt zurück.
  if (import.meta.env.DEV) return '/api';

  // Ohne Fenster gibt es keinen eigenen Namen, von dem abzuleiten wäre.
  if (typeof window === 'undefined') return 'https://api.recreatio.pl';

  const host = window.location.hostname.toLowerCase().replace(/^www\./, '');

  /*
   * Ein gebautes Bündel, das lokal geöffnet wird (`vite preview`): `DEV` ist
   * dort falsch, und `https://api.localhost` gibt es nicht. Dieselbe Antwort
   * wie in der Entwicklung ist hier die einzige brauchbare.
   */
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return '/api';

  return `https://api.${host}`;
}

export const API = serviceOrigin().replace(/\/+$/, '');

/** Muss mit `Password` im Kernel übereinstimmen. */
const ARGON = { memoryKiB: 64 * 1024, iterations: 3, parallelism: 1, outputBytes: 32, saltBytes: 16 } as const;

/**
 * Wie dieses Konto es mit dem PasswordKey hält (0021).
 *
 *   kept  der Schlüssel überlebt den Neustart — versiegelt beim Dienst,
 *         zu öffnen nur mit dem Geräteschlüssel dieses Browsers
 *   tab   der Schlüssel lebt nur im Arbeitsspeicher
 */
export type KeyKeeping = 'kept' | 'tab';

export interface Who {
  readonly accountId: string;
  readonly loginId: string;

  /**
   * Die Hülle des Hauptschlüssels, unter dem PasswordKey versiegelt.
   *
   * Für den Dienst ein Byte-Feld; für diesen Browser der Anfang der Kette, an
   * deren Ende ein lesbarer Rollenname steht. Ohne das Passwort öffnet sie
   * niemand — deshalb darf sie mit der Sitzung mitkommen.
   */
  readonly masterKeySealed: string;

  /**
   * ABSICHTLICH fakultativ.
   *
   * Fehlt es, gilt die STRENGE Fassung — der Schlüssel wird dann nicht aufbewahrt. Das ist die
   * Richtung, in die ein Zweifel fallen muss: eine fehlende Angabe darf nicht
   * dazu führen, dass etwas abgelegt wird, was niemand angeordnet hat.
   */
  readonly keyKeeping?: KeyKeeping;
}

/** Nur ein ausdrückliches `kept` zählt — alles andere ist „nur im Tab". */
export const keepsKey = (who: Who): boolean => who.keyKeeping === 'kept';

/* Base64URL steht in `crypto.ts`: dort wird es am häufigsten gebraucht, und
   zwei Fassungen derselben Kodierung laufen irgendwann auseinander. */

/**
 * Der teure Lauf. Läuft in WebAssembly und ist auf einem Telefon spürbar —
 * das ist beabsichtigt: genau diese Kosten hat auch, wer rät.
 *
 * Wer ihn aufruft, sollte vorher etwas anzeigen. Eine Oberfläche, die eine
 * Sekunde nicht reagiert, sieht kaputt aus, egal wie gut der Grund ist.
 */
async function derivePasswordKey(password: string, salt: Uint8Array): Promise<Uint8Array> {
  /* 2026-10-17 — das WebAssembly erst beim Anmelden holen: eine öffentliche Seite braucht es nie. */
  const { argon2id } = await import('hash-wasm');
  const hex = await argon2id({
    password,
    salt,
    memorySize: ARGON.memoryKiB,
    iterations: ARGON.iterations,
    parallelism: ARGON.parallelism,
    hashLength: ARGON.outputBytes,
    outputType: 'hex'
  });

  const out = new Uint8Array(ARGON.outputBytes);
  for (let i = 0; i < ARGON.outputBytes; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Die Antwort des Dienstes, oder eine Meldung, die man zeigen kann.
 *
 * `verdict`: bei einem Nein zu einem Termin das Wort des Dienstes dafür
 * (`inviteneeded`, `full`, …) — damit die Seite sagen kann, dass in der
 * Zwischenzeit jemand anderes schneller war.
 */
export class WorkspaceError extends Error {
  /** 2026-11-03 — `detail`: die ganze Antwort des Dienstes (etwa `problems` je Eintrag eines Zapis, der nicht ging). */
  constructor(message: string, readonly verdict: string | null = null, readonly detail: unknown = null) {
    super(message);
  }
}

/** In der Entwicklung ist die Ursache fast immer, dass der Dienst nicht läuft. */
const unreachable = (): string => (import.meta.env.DEV ? t('core.session.unreachableDev') : t('core.session.unreachable'));

/**
 * 2026-10-28 — DER DIENST ANTWORTET NICHT (kein Netz, kein Dienst) — nicht dasselbe wie ein Nein des
 * Dienstes. Wer den Unterschied nicht braucht, fängt weiter `WorkspaceError`; der Rahmen der App braucht
 * ihn: ohne Netz ist niemand abgemeldet (`sessionNow`, `away.ts`).
 */
export class Unreachable extends WorkspaceError {
  constructor() {
    super(unreachable());
  }
}

/*
 * -- Ohne Konto: die Links mit Zugang handeln (`Caller` im Dienst) ------------
 *
 * <b>Ein Link ist eine Rolle</b>, und wer ihn in diesem Browser hält, darf,
 * was sie darf — auch schreiben, wenn der Link „pisze" sagt. Dafür reisen die
 * BEWEISE der Links im Kopf jeder Anfrage mit (nie das Geheimnis selbst), und
 * die Stellen des Dienstes, die einen Link handeln lassen, lesen sie dort.
 *
 * <b>Erst, wenn jemand als Link handelt</b> (`linkMe.ts` schaltet es ein) —
 * ein Besucher ohne Link schickt nichts, und eine Anmeldung schaltet es wieder
 * aus: mit Sitzung zählt beim Dienst ohnehin nur das Konto.
 *
 * <b>Hereingereicht und nicht importiert</b>: `linkAccess.ts` benutzt diese
 * Datei; andersherum wäre es ein Kreis.
 */
export const LINKS_HEADER = 'X-Recreatio-Links';

let linkProofs: (() => Promise<readonly string[]>) | null = null;

export function carryLinks(proofs: (() => Promise<readonly string[]>) | null): void {
  linkProofs = proofs;
}

/*
 * -- 2026-12-20: Abschriften der Antworten auf diesem Gerät (`copies.ts`) ---------------------------
 *
 * Hereingereicht und nicht importiert, wie die Links: `copies.ts` benutzt diese Datei. Hier steht nur, WANN etwas
 * behalten, hervorgeholt und vergessen wird — nie, solange der Dienst antwortet: dann gilt, was er sagt.
 */
export interface AnswerCopies {
  /** Wird die Antwort dieses Weges behalten? */
  covers(path: string): boolean;
  /** Eine Antwort ist da; `askedAt`: wann gefragt wurde. */
  keep(path: string, text: string, askedAt: number): void;
  /** Kein Dienst: was dieses Gerät von diesem Weg hat. */
  find(path: string): Promise<string | null>;
  /** Der Dienst sagt „nicht (mehr) für dich". */
  drop(path: string): void;
  /** Etwas wurde geschrieben. */
  wrote(path: string): void;
}

let copies: AnswerCopies | null = null;
export function carryCopies(keeper: AnswerCopies | null): void { copies = keeper; }

/*
 * DIESELBE FRAGE ZWEIMAL ZUGLEICH (die Liste der Rozmowy und die offene Rozmowa fragen beide nach den Bereichen) geht einmal
 * hinaus. Nur, solange niemand schrieb: eine Antwort, die vor einem Schreiben losging, gilt nicht für die Frage danach.
 */
const asking = new Map<string, { readonly writes: number; readonly text: Promise<string> }>();
let writes = 0;

/**
 * Der eine Weg zum Dienst.
 *
 * Auch für alles ausserhalb der Anmeldung: `credentials`, die Fehlerform des
 * Dienstes (`{error}`) und die Unterscheidung „Dienst antwortet nicht" von
 * „Dienst sagt nein" stehen hier EINMAL. Ein zweiter `fetch` daneben hätte
 * seine eigene Meinung zu allen dreien.
 */
export async function call<T>(path: string, init: RequestInit = {}, extra: Readonly<Record<string, string>> = {}): Promise<T> {
  const reads = init.method === undefined || init.method === 'GET';
  /* Nur das Konto selbst hat Abschriften: kein Link, kein Platz, keine Frage mit eigenem Kopf oder eigener Geduld. */
  if (!reads || linkProofs !== null || Object.keys(init).length > 0 || Object.keys(extra).length > 0) {
    if (!reads) writes += 1;
    try {
      return (await (await ask(path, init, extra)).json()) as T;
    } finally {
      if (!reads) { writes += 1; copies?.wrote(path); }
    }
  }

  const running = asking.get(path);
  if (running !== undefined && running.writes === writes) return JSON.parse(await running.text) as T;

  const mine = { writes, text: readText(path) };
  asking.set(path, mine);
  const done = () => { if (asking.get(path) === mine) asking.delete(path); };
  mine.text.then(done, done);
  return JSON.parse(await mine.text) as T;
}

/** Eine Frage des Kontos: die Antwort als Text — behalten, wo `copies` es vorsieht; ohne Dienst die Abschrift. */
async function readText(path: string): Promise<string> {
  const keeper = copies !== null && copies.covers(path) ? copies : null;
  const askedAt = Date.now();
  try {
    const text = await (await ask(path, {}, {})).text();
    keeper?.keep(path, text, askedAt);
    return text;
  } catch (e) {
    if (keeper === null) throw e;
    if (e instanceof Unreachable) {
      const had = await keeper.find(path).catch(() => null);
      if (had !== null) return had;
    } else if (e instanceof Refused && (e.status === 403 || e.status === 404 || e.status === 410)) {
      keeper.drop(path);
    }
    throw e;
  }
}

/** Ein Nein des Dienstes, mit seiner Zahl (für die Abschriften: „nicht mehr für dich"). */
class Refused extends WorkspaceError {
  constructor(message: string, readonly status: number, verdict: string | null = null, detail: unknown = null) {
    super(message, verdict, detail);
  }
}

async function ask(path: string, init: RequestInit, extra: Readonly<Record<string, string>>): Promise<Response> {
  let response: Response;
  try {
    const links = linkProofs === null ? [] : await linkProofs().catch(() => [] as readonly string[]);

    response = await fetch(`${API}${path}`, {
      // Die Sitzung reist im Keks — ohne das schickt der Browser ihn bei einer
      // fremden Herkunft nicht mit.
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': typeof init.body === 'string' ? 'application/json' : 'application/octet-stream' } : {}),
        ...(links.length > 0 ? { [LINKS_HEADER]: links.join(',') } : {}),
        /* 0109 — Köpfe einer Stelle (der Platz, das Geheimnis einer Sitzung). */
        ...extra
      },
      ...init
    });
  } catch {
    if (init.signal?.aborted !== true) noteReach(false);
    throw new Unreachable();
  }

  if (!response.ok) {
    const said = await response.json().catch(() => null);

    if (said !== null && typeof said === 'object' && 'error' in said) {
      const verdict = (said as { verdict?: unknown }).verdict;
      /* 2026-12-19 — ein unerwarteter Fehler des Dienstes (ApiErrorMiddleware) kommt mit traceId und polnischem Text:
         in der Sprache der App sagen, mit dem Code für die Suche im Protokoll. */
      const trace = (said as { traceId?: unknown }).traceId;
      noteReach(true);
      if (response.status >= 500 && typeof trace === 'string' && trace !== '') throw new WorkspaceError(t('core.session.serviceError', { code: trace }), null, said);
      throw new Refused(String((said as { error: unknown }).error), response.status, typeof verdict === 'string' ? verdict : null, said);
    }

    // Keine Antwort des Dienstes, sondern des Weiterleiters: der Dienst läuft
    // nicht. Ein nacktes „Nie udało się." liesse raten, woran es liegt.
    if (response.status >= 500) { noteReach(false); throw new Unreachable(); }
    noteReach(true);
    throw new Refused(t('core.session.failed'), response.status);
  }

  noteReach(true);
  return response;
}

/**
 * Ist gerade jemand angemeldet?
 *
 * <b>Ein Fehlschlag heisst NEIN.</b> Kein Netz, kein Dienst, keine Sitzung —
 * in jedem dieser Fälle ist die richtige Antwort dieselbe. Ein `catch`, das
 * jemanden zurückgäbe, wäre ein Zugang, der aus einem Netzfehler entsteht.
 */
export async function whoIsThere(): Promise<Who | null> {
  try {
    return await call<Who>('/session');
  } catch (e) {
    /* 2026-12-20 — kein Netz ist kein „niemand" für den, der in diesem Tab schon da ist (`knowWho`): seine Namen und sein Stand gehen weiter auf. */
    return e instanceof Unreachable ? known : null;
  }
}

let known: Who | null = null;
/** Der Rahmen der App sagt, wer da ist — für `whoIsThere` ohne Netz. Kein Zugang: der Dienst fragt weiter nach der Sitzung. */
export function knowWho(who: Who | null): void { known = who; }
/** Wer in diesem Tab da ist, ohne zu fragen — `null`: der Rahmen weiss es (noch) nicht. */
export const whoNow = (): Who | null => known;

/** Wie lange der Rahmen der App auf die Frage nach der Sitzung wartet, bevor er „ohne Netz" annimmt. */
const SESSION_PATIENCE = 8000;

/**
 * 2026-10-28 — ANGEMELDET, NIEMAND, ODER KEIN NETZ?
 *
 * `whoIsThere` wirft „kein Netz" und „niemand" zusammen — richtig für jede Stelle, an der beides dasselbe
 * heisst. Für den Rahmen der App heisst es das NICHT: wer ohne Netz die App öffnet oder weiterklickt, ist nicht
 * abgemeldet, und das Anmeldeformular (das ohne Netz nie gelingt) ist dort die falsche Antwort. Eine Frage,
 * die länger als `SESSION_PATIENCE` hängt (schlechtes Netz), zählt als „kein Netz"; die nächste fragt neu.
 */
export async function sessionNow(): Promise<{ readonly reached: true; readonly who: Who | null } | { readonly reached: false }> {
  const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(SESSION_PATIENCE) : undefined;
  try {
    return { reached: true, who: await call<Who>('/session', signal === undefined ? {} : { signal }) };
  } catch (e) {
    return e instanceof Unreachable ? { reached: false } : { reached: true, who: null };
  }
}

/**
 * Anmelden.
 *
 * Zwei Schritte, und der erste ist kein Umweg: das Salz gehört zum Konto und
 * muss geholt werden, BEVOR gerechnet werden kann. Es ist kein Geheimnis — es
 * ist das, was zwei gleiche Passwörter verschieden rechnen lässt.
 */
export async function signIn(loginId: string, password: string): Promise<Who> {
  return signInWithKey(loginId, await keyFor(loginId, password));
}

/**
 * Mit einem schon gerechneten PasswordKey anmelden — nach dem Passwort (`signIn`) oder, 2026-10-28, mit dem
 * Schlüssel, den die Anmeldung OHNE NETZ in diesem Tab gerechnet hat (`away.ts`): kommt das Netz zurück und
 * die Sitzung ist abgelaufen, fragt niemand ein zweites Mal nach dem Passwort.
 */
export async function signInWithKey(loginId: string, key: Uint8Array): Promise<Who> {
  const who = await call<Who>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ loginId, passwordKeyBase64Url: toBase64Url(key) })
  });

  // Ab jetzt handelt das Konto — nicht mehr die Links dieses Browsers.
  carryLinks(null);

  // Der Name, wie der DIENST ihn schreibt: er ist dort kleingeschrieben, und
  // unter ihm fragen die anderen Tabs.
  remember(who.loginId, key);

  // Eine misslungene Verwahrung ist kein misslungenes Anmelden.
  try { await keepIfWanted(who, key); } catch { /* dann eben beim nächsten Mal */ }

  return who;
}

/**
 * 2026-10-28 — ANMELDEN OHNE NETZ (`away.ts`): dieselbe Rechnung wie beim Anmelden — Argon2id aus Passwort und
 * Salz —, nur dass das Salz und der Beweis (die Hülle des Hauptschlüssels) vom Gerät kommen statt vom Dienst.
 * Öffnet sich die Hülle, stimmt das Passwort; dann hält dieser Tab den PasswordKey wie nach jeder Anmeldung,
 * und `signInWithKey` meldet ihn beim Dienst an, sobald es Netz gibt. Wirft, wenn das Passwort nicht stimmt.
 */
export async function unlockAway(loginId: string, password: string, salt: Uint8Array, open: (key: Uint8Array) => Promise<Uint8Array>): Promise<Uint8Array> {
  const key = await derivePasswordKey(password, salt);
  const master = await open(key);
  remember(loginId, key);
  return master;
}

/** Der PasswordKey, den dieser Tab für genau dieses Konto hält — ohne zu fragen, ohne Dienst. */
export const heldKeyOf = (loginId: string): Uint8Array | null => (held !== null && held.loginId === loginId ? held.key : null);

/** Das Salz eines Kontos — offen, wie beim Anmelden (`/auth/salt`). */
export async function passwordSalt(loginId: string): Promise<Uint8Array> {
  const { passwordSaltBase64Url } = await call<{ passwordSaltBase64Url: string }>(
    `/auth/salt?loginId=${encodeURIComponent(loginId)}`
  );
  return fromBase64Url(passwordSaltBase64Url);
}

/* -- Der PasswordKey bleibt im Speicher ------------------------------------
 *
 * <b>Im Arbeitsspeicher und auf keinem Datenträger.</b> Ohne ihn öffnet sich
 * kein Rollenname: er führt zum Hauptschlüssel, der Hauptschlüssel zu den
 * Rollenschlüsseln. Der Altbestand legte ihn in `sessionStorage` und schickte
 * ihn sogar an den Server; beides ist eine Abkürzung, die dieser Bau nicht
 * nimmt — was in einem Speicher liegt, überlebt den Tab und liest jedes Skript,
 * das je auf diese Seite gerät.
 *
 * <b>Geteilt wird er trotzdem — zwischen den TABS, nicht auf die Platte.</b>
 * Ein zweiter Tab derselben Herkunft fragt die offenen (`keyring.ts`); wer
 * einen hat, reicht ihn im Speicher herüber. Das ist der Unterschied, auf den
 * es ankommt: ein `sessionStorage` hätte hier gar nicht geholfen (er gilt je
 * Tab), und ein `localStorage` hätte den Schlüssel auf die Platte geschrieben.
 *
 * Was bleibt: schliesst der letzte Tab, ist der Schlüssel fort. Antwortet
 * niemand, wird nach dem Passwort gefragt — wie bisher.
 */
let held: Held | null = null;

/*
 * Dieser Tab beantwortet Anfragen der anderen. Der Schlüssel wird dabei nicht
 * kopiert abgelegt: `keyring.ts` fragt bei jedem Mal hier nach.
 */
serve(() => held, () => { held = null; });

const remember = (loginId: string, key: Uint8Array): void => { held = { loginId, key }; };

/* -- Aufbewahren, ohne dass der Dienst mitliest (0021) ----------------------
 *
 * Der PasswordKey wird unter dem GERÄTESCHLÜSSEL versiegelt (`kept.ts`) und
 * erst dann abgelegt. Der Dienst hält die Hülle und für sie keinen Schlüssel;
 * das Gerät hält den Öffner und bekommt die Hülle nur gegen eine gültige
 * Sitzung. Keine Hälfte genügt allein.
 */

/**
 * Den Schlüssel dieses Tabs SOFORT verwahren.
 *
 * Für den Augenblick direkt nach dem Einschalten: das `who` im Speicher trägt
 * dann noch die alte Betriebsart, und `keepIfWanted` würde deshalb ablehnen.
 * Hier wird nicht gefragt — der Mensch hat es gerade angeordnet.
 *
 * `false` heisst: dieser Tab hat keinen Schlüssel, oder der Browser lässt
 * nichts ablegen. Dann geschieht es beim nächsten Anmelden.
 */
export async function keepHeldKey(who: Who): Promise<boolean> {
  if (held === null) return false;

  const on = await device();
  if (on === null) return false;

  await sendKept(who, on, held.key);
  return true;
}

/** Ablegen — aber nur, wenn dieses Konto es angeordnet hat. */
async function keepIfWanted(who: Who, key: Uint8Array): Promise<void> {
  if (!keepsKey(who)) return;

  const on = await device();
  if (on === null) return; // Der Browser lässt nichts ablegen. Dann eben nicht.

  await sendKept(who, on, key);
}

/** Unter dem Geräteschlüssel versiegelt an den Dienst — die eine Stelle für beide Wege oben. */
async function sendKept(who: Who, on: Device, key: Uint8Array): Promise<void> {
  await call('/workspace/key', {
    method: 'POST',
    body: JSON.stringify({ deviceId: on.id, sealed: await sealKept(who.accountId, on, key) })
  });
}

/**
 * Zurückholen.
 *
 * Ein Fehlschlag ist hier kein Fehler: es gibt nichts, es passt nicht zu diesem
 * Gerät, oder die Sitzung reicht nicht. In allen drei Fällen ist die richtige
 * Antwort dieselbe — nach dem Passwort fragen.
 */
async function restoreKept(who: Who): Promise<Uint8Array | null> {
  if (!keepsKey(who)) return null;

  // `knownDevice` und nicht `device`: beim blossen Nachsehen soll keine
  // Gerätekennung entstehen.
  const on = await knownDevice();
  if (on === null) return null;

  try {
    const kept = await (askedAhead ?? keptHull(on));
    return await openKept(who.accountId, on, kept.sealed);
  } catch {
    return null;
  } finally {
    askedAhead = null;
  }
}

const keptHull = (on: Device): Promise<{ sealed: string }> => call<{ sealed: string }>(`/workspace/key?device=${encodeURIComponent(on.id)}`);

/**
 * 2026-12-20 — DIE HÜLLE GLEICH MIT DER SITZUNG ERFRAGEN, statt erst danach: an ihr hängt alles, was sich öffnen soll, und beim
 * Start der App warteten die Fragen aufeinander. Nur, wo dieses Gerät schon eines ist; ohne Sitzung sagt der Dienst nein.
 */
let askedAhead: Promise<{ sealed: string }> | null = null;
export async function askKeptAhead(): Promise<void> {
  if (held !== null || askedAhead !== null) return;
  const on = await knownDevice();
  if (on === null || held !== null || askedAhead !== null) return;
  const asked = keptHull(on);
  asked.catch(() => { if (askedAhead === asked) askedAhead = null; });
  askedAhead = asked;
}

/**
 * Der PasswordKey — aus diesem Tab, von einem anderen, oder aus der Verwahrung.
 *
 * <b>Zuerst dieser Tab</b>, dann die anderen und die Verwahrung zugleich: ein
 * offener Tab antwortet in Mikrosekunden, die Verwahrung nach einer Runde zum
 * Dienst — und die ist beim Start schon unterwegs (`askKeptAhead`).
 *
 * <b>Der Name wird mitgegeben und geprüft.</b> Sonst bekäme man den Schlüssel
 * eines Tabs, in dem gerade jemand anderes angemeldet ist.
 */
export function passwordKeyFor(who: Who): Promise<Uint8Array | null> {
  if (held !== null) return Promise.resolve(held.key);
  if (seeking !== null && seeking.loginId === who.loginId) return seeking.key;
  /*
   * 2026-12-20 — beide Wege zugleich, der erste Fund gilt: ein anderer Tab hat eine Viertelsekunde Zeit zu antworten, und die ging
   * bei jedem Start verloren, bevor die Verwahrung gefragt wurde. Wer zugleich fragt, wartet auf dieselbe Antwort.
   */
  const mine = { loginId: who.loginId, key: firstOf([borrow(who.loginId), restoreKept(who)]).then((found) => {
    if (held !== null) return held.key;
    if (found !== null && seeking === mine) remember(who.loginId, found);
    return found;
  }).finally(() => { if (seeking === mine) seeking = null; }) };
  seeking = mine;
  return mine.key;
}

let seeking: { readonly loginId: string; readonly key: Promise<Uint8Array | null> } | null = null;

/** Der erste, der etwas hat — `null` erst, wenn keiner etwas hat. */
function firstOf(ways: readonly Promise<Uint8Array | null>[]): Promise<Uint8Array | null> {
  return new Promise((resolve) => {
    let left = ways.length;
    const none = (): void => { left -= 1; if (left === 0) resolve(null); };
    for (const way of ways) way.then((found) => { if (found !== null) resolve(found); else none(); }, none);
  });
}

/** Das Salz holen und rechnen — der teure Teil, an einer Stelle. */
async function keyFor(loginId: string, password: string): Promise<Uint8Array> {
  return derivePasswordKey(password, await passwordSalt(loginId));
}

/**
 * Nach einem Neuladen die Schlüssel zurückholen, ohne sich neu anzumelden.
 *
 * Es wird NICHT geprüft, ob das Passwort stimmt — das entscheidet sich beim
 * ersten Öffnen einer Hülle (`keys.ts`). Ein zweiter Anmeldeaufruf nur zur
 * Prüfung wäre eine zweite Sitzung für nichts.
 */
export async function unlock(who: Who, password: string): Promise<Uint8Array> {
  const key = await keyFor(who.loginId, password);
  remember(who.loginId, key);

  /*
   * Und gleich verwahren, wenn das Konto es will. Ohne das stünde man nach dem
   * nächsten Neustart wieder vor demselben Feld — und hätte beim vorletzten Mal
   * schon alles getan, was nötig gewesen wäre.
   */
  try { await keepIfWanted(who, key); } catch { /* Öffnen hat trotzdem geklappt */ }

  return key;
}

/**
 * Ein Konto anlegen.
 *
 * Das Salz entsteht HIER, zufällig, und reist mit dem Schlüssel: der Dienst
 * speichert genau das, womit gerechnet wurde. Jedes andere — ein vom Dienst
 * gewürfeltes, das Scheinsalz von `/auth/salt` — ergäbe bei der nächsten
 * Anmeldung einen anderen Schlüssel, und die scheiterte, immer.
 */
export async function register(loginId: string, password: string): Promise<Who> {
  const salt = crypto.getRandomValues(new Uint8Array(ARGON.saltBytes));
  const key = await derivePasswordKey(password, salt);

  const who = await call<Who>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      loginId,
      passwordSaltBase64Url: toBase64Url(salt),
      passwordKeyBase64Url: toBase64Url(key)
    })
  });

  remember(who.loginId, key);

  try { await keepIfWanted(who, key); } catch { /* dann eben beim nächsten Mal */ }

  return who;
}

/* -- Das Konto löschen ----------------------------------------------------- */

/** Was das Löschen mitnähme — die Vorschau des Dienstes (`AccountDeletion.cs`). */
export interface DeletionPreview {
  readonly loginId: string;
  readonly persons: number;
  readonly messages: number;
  readonly devices: number;
  /** Ämter, die nur dieses Konto hält — die Namen öffnet der Browser selbst. */
  readonly offices: readonly string[];
  /** Bereiche, die mitgehen: der eigene Kalender, private Gruppen. */
  readonly deletedAreas: readonly { id: string; name: string; personal: boolean }[];
  /** Gemeinsame Bereiche, die danach niemand mehr öffnet. */
  readonly orphanedAreas: readonly { id: string; name: string }[];
  /** Seiten, die dieses Konto führt — sie bleiben online. */
  readonly pages: readonly string[];
  /**
   * 0129 — Administratoren danych, die mit dem Konto aufhören zu gelten (ihre Heimat
   * geht mit, oder die Bereiche selbst): Name und die Bereiche, für die sie standen.
   */
  readonly endingControllers?: readonly { readonly name: string; readonly areas: readonly string[] }[];
}

export const deletionPreview = (): Promise<DeletionPreview> =>
  call<DeletionPreview>('/auth/account/deletion');

/**
 * Das Konto löschen — endgültig.
 *
 * <b>Mit dem Passwort, nicht nur mit der Sitzung:</b> der Browser rechnet den
 * PasswordKey neu, und der Dienst prüft ihn wie beim Anmelden. Ein offen
 * liegengelassenes Telefon löscht kein Konto.
 *
 * Danach ist hier nichts mehr zu halten: der Schlüssel im Speicher geht, und
 * die übrigen Tabs lassen ihn auch fallen. Der Öffner in der Ablage bleibt —
 * er gehört dem Gerät, nicht dem Konto, und andere Konten auf diesem Gerät
 * brauchen ihn noch.
 */
export async function deleteAccount(who: Who, typedLoginId: string, password: string): Promise<void> {
  const key = await keyFor(who.loginId, password);
  try {
    await call<{ ok: boolean }>('/auth/account/delete', {
      method: 'POST',
      body: JSON.stringify({ loginId: typedLoginId, passwordKeyBase64Url: toBase64Url(key) })
    });
  } finally {
    key.fill(0);
  }

  const was = held;
  held = null;
  if (was !== null) announceForget(was.loginId);
}

export async function signOut(): Promise<void> {
  // Zuerst der Schlüssel, dann der Dienst: scheitert der Aufruf, soll trotzdem
  // nichts mehr im Speicher liegen.
  const was = held;
  held = null;

  /*
   * Und in den ÜBRIGEN Tabs auch nicht. Der Keks gilt für alle — wer sich hier
   * abmeldet, ist überall abgemeldet; ein Schlüssel, der daneben liegen bliebe,
   * überlebte die Sitzung, zu der er gehört.
   */
  if (was !== null) announceForget(was.loginId);

  /*
   * Die verwahrte Hülle geht VOR dem Abmelden weg — danach gäbe es keine
   * Sitzung mehr, mit der sie sich noch wegräumen liesse, und sie bliebe für
   * den nächsten liegen, der an dieses Gerät kommt.
   *
   * Der Öffner in der Ablage bleibt: ohne Hülle ist er wertlos, und beim
   * nächsten Anmelden wird er wieder gebraucht.
   */
  const on = await knownDevice();
  if (on !== null) {
    try { await call(`/workspace/key?device=${encodeURIComponent(on.id)}`, { method: 'DELETE' }); }
    catch { /* Bleibt sie liegen, ist sie beim nächsten Anmelden ohnehin überschrieben. */ }
  }

  try { await call<{ ok: boolean }>('/auth/logout', { method: 'POST' }); }
  catch { /* Abmelden scheitert nicht sichtbar: der Keks ist ohnehin fort. */ }
}
