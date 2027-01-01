/**
 * Anmelden — der Browser-Teil.
 *
 * <b>Das Passwort verlässt diesen Rechner nicht.</b> Aus ihm entsteht hier mit Argon2id (64 MiB) ein Schlüssel, und
 * was an den Dienst geht, hängt von der Art ab:
 *
 * <code>
 *   erste Art         PasswordKey = Argon2id(password_salt)  → geht an den Dienst; master_key_sealed liegt darunter
 *   eigene (0154)     OwnKey      = Argon2id(own_salt)       → bleibt hier
 *                     SignInKey   = HKDF(OwnKey, sign-in)    → geht an den Dienst, öffnet nichts
 *                     OpenKey     = HKDF(OwnKey, open)       → bleibt hier; own_master_sealed liegt darunter
 * </code>
 *
 * Bei der ersten Art hält der Dienst also bei jeder Anmeldung den Schlüssel zum Hauptschlüssel; bei den eigenen
 * nicht. Lässt der Schalter des Dienstes ein Konto zu (`mayMove`), zieht dieser Browser es bei der nächsten
 * Anmeldung mit dem Passwort um (`moveIn`). Ein Gerät, das sich einmal mit eigenen Schlüsseln angemeldet hat, schickt
 * für diesen Namen keinen PasswordKey mehr (`hadOwn`).
 *
 * <b>Dieselben Zahlen wie im Kernel.</b> 64 MiB, 3 Durchgänge, 32 Byte. Weichen
 * sie ab, entsteht ein anderer Schlüssel, und die Anmeldung scheitert mit einer
 * Meldung, die auf ein falsches Passwort zeigt — obwohl das Passwort stimmt.
 * Deshalb stehen sie hier als benannte Werte und nicht in einem Aufruf.
 */

import { forgetHeld, forgetOnLeaving } from './leaving';
import { aad, deriveRoleReadKey, Field, fromBase64Url, KEY_SIZE, newRolePair, seal, toBase64Url } from './crypto';
import { newId } from './ids';
import { announceForget, borrow, serve, type Held, type HeldKey, type Way } from './keyring';
import { device, knownDevice, openKept, sealKept, type Device } from './kept';
import { openMasterKey, openOwnMaster, sealOwnMaster, signInKeyOf } from './keys';
import { fmtDate, t, texts } from './i18n';
import { began, laneNow, type Lane } from './lanes';
import { noteReach } from './reach';
import { step } from './steps';

export type { HeldKey, Way } from './keyring';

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
   * Die Hülle des Hauptschlüssels, unter dem PasswordKey versiegelt (erste Art). `null`: das Konto hat keine erste Art
   * (mit eigenen Schlüsseln angelegt, oder die erste Art ist geschlossen).
   *
   * Für diesen Browser der Anfang der Kette, an deren Ende ein lesbarer Rollenname steht. Sie kommt nur mit einer
   * gültigen Sitzung.
   */
  readonly masterKeySealed: string | null;

  /** 0154 — derselbe Hauptschlüssel unter dem OpenKey. Ein Dienst von vorher schickt es nicht. */
  readonly ownMasterSealed?: string | null;
  /** 0154 — das Konto hat eigene Schlüssel (`core/ownKeys.ts`). */
  readonly ownKeys?: boolean;
  /** 0154 — der Schalter lässt dieses Konto umziehen, und es hat noch keine eigenen Schlüssel. */
  readonly mayMove?: boolean;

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

/** 2026-12-29 — what the service calls a failure it did not expect (`ServiceFault.cs`, `code`), in the language of the app. */
const FAULTS = texts({
  dbTimeout: 'core.session.fault.dbTimeout', dbBusy: 'core.session.fault.dbBusy', dbFull: 'core.session.fault.dbFull',
  dbUnreachable: 'core.session.fault.dbUnreachable', memory: 'core.session.fault.memory'
});
const faultText = (code: unknown, trace: string): string => {
  const known = typeof code === 'string' && Object.prototype.hasOwnProperty.call(FAULTS, code) ? FAULTS[code as keyof typeof FAULTS] : null;
  return known === null ? t('core.session.serviceError', { code: trace }) : `${known} ${t('core.session.fault.code', { code: trace })}`;
};

/** 2026-12-30 — the page, or the address, lies in the bin (`PageBin.cs`): said in the language of the app, wherever it comes from. */
const knownText = (said: object): string | null => {
  const { code, until, binned, living, verdict } = said as { code?: unknown; until?: unknown; binned?: unknown; living?: unknown; verdict?: unknown };
  /* A personal link connected with an account the operator blocked (`Seat.Blocked.cs`). */
  if (verdict === 'link-of-blocked-account') return t('core.session.blockedLink');
  if (code === 'in-bin') return t('core.session.bin.page');
  /* 0170 — the group asks its questions first (`EntryGate.cs`), and this way in does not. */
  if (code === 'needsEntry') return t('core.session.needsEntry');
  if (code === 'gives') return t('core.session.gives');
  if (code === 'oldLink') return t('core.session.oldLink');
  if (code === 'behindGroup') return t('core.session.behindGroup');
  if (code === 'adminOnly') return t('core.session.adminOnly');
  if (code === 'tied') return t('core.session.tied');
  if (code === 'partStays') return t('core.session.partStays');
  if (code === 'nameInside') return t('core.session.nameInside');
  if (code === 'module-in-bin' && typeof binned === 'number') {
    return t('core.session.bin.module', { count: binned }) + (typeof living === 'number' && living > 0 ? ` ${t('core.session.bin.moduleToo', { count: living })}` : '');
  }
  if (code !== 'address-in-bin') return null;
  if (typeof until !== 'string') return t('core.session.bin.addressLate');
  return t('core.session.bin.address', { date: fmtDate(new Date(until), { day: 'numeric', month: 'long', year: 'numeric' }) });
};

/** 0170 — "no new conversation" (`ContactRules.cs`): the neutral sentence for the other one, the plain one for whoever made the rule. */
const ruleText = (said: object): string | null => {
  const { code } = said as { code?: unknown };
  return code === 'undelivered' ? t('core.session.undelivered') : code === 'contact-rule' ? t('core.session.contactRule') : null;
};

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
 * -- 2026-12-30: before something is written (`agreement/start.ts`) ---------------------------------
 *
 * Handed in and not imported, like the links and the copies. Every changing request asks here first; `undefined`: it goes at once.
 * Otherwise it waits (a person reads the terms and accepts), and fails with the sentence of the refusal if they do not.
 */
export type WritingGate = (method: string, path: string, lane: Lane) => Promise<void> | undefined;
let writingGate: WritingGate | null = null;
export function carryWriting(gate: WritingGate | null): void { writingGate = gate; }

let unasked = 0;
/** What the app writes by itself in the middle of something else (the map of a large world, the private group of a learner): nobody is asked for it. */
export async function withoutAsking<T>(run: () => Promise<T>): Promise<T> {
  unasked += 1;
  try { return await run(); } finally { unasked -= 1; }
}

const gateFor = (method: string, path: string, lane: Lane): Promise<void> | undefined => (writingGate === null || unasked > 0 ? undefined : writingGate(method, path, lane));

/** For the few requests that do not go through `call` (a file with its progress): the same question before them. */
export const beforeWriting = (method: string, path: string): Promise<void> | undefined => gateFor(method, path, laneNow());

/*
 * DIESELBE FRAGE ZWEIMAL ZUGLEICH (die Liste der Rozmowy und die offene Rozmowa fragen beide nach den Bereichen) geht einmal
 * hinaus. Nur, solange niemand schrieb: eine Antwort, die vor einem Schreiben losging, gilt nicht für die Frage danach.
 */
const asking = new Map<string, { readonly writes: number; readonly at: number; readonly text: Promise<string> }>();
const HANGS = 7_500;
let writes = 0;

/**
 * Der eine Weg zum Dienst.
 *
 * Auch für alles ausserhalb der Anmeldung: `credentials`, die Fehlerform des
 * Dienstes (`{error}`) und die Unterscheidung „Dienst antwortet nicht" von
 * „Dienst sagt nein" stehen hier EINMAL. Ein zweiter `fetch` daneben hätte
 * seine eigene Meinung zu allen dreien.
 *
 * `read` (2026-12-27): eine sehr grosse Antwort liest der Aufrufer selbst aus dem Text, in Stücken (`library/keptRows.ts`).
 */
export async function call<T>(path: string, init: RequestInit = {}, extra: Readonly<Record<string, string>> = {}, read?: (text: string) => Promise<T>): Promise<T> {
  const reads = init.method === undefined || init.method === 'GET';
  /* Nur das Konto selbst hat Abschriften: kein Link, kein Platz, keine Frage mit eigenem Kopf oder eigener Geduld. */
  if (!reads || linkProofs !== null || Object.keys(init).length > 0 || Object.keys(extra).length > 0) {
    if (!reads) writes += 1;
    const lane = laneNow();
    const over = began(lane);
    try {
      const answer = await ask(path, init, extra, lane);
      return read === undefined ? (await answer.json()) as T : await read(await answer.text());
    } finally {
      over();
      if (!reads) { writes += 1; copies?.wrote(path); }
    }
  }

  const running = asking.get(path);
  /* 2026-12-27 — a long answer keeps the page busy while it is read: under the name of what was asked (no ids, no question). */
  const open = (text: string): T | Promise<T> => (read === undefined ? step(readName(path), () => JSON.parse(text) as T) : read(text));
  /* 2026-12-31 — a question of a link that hangs is asked anew: whoever tries again must not wait for the same one. */
  if (running !== undefined && running.writes === writes && !(path.startsWith('/seat/') && Date.now() - running.at > HANGS)) return open(await running.text);

  const mine = { writes, at: Date.now(), text: readText(path) };
  asking.set(path, mine);
  const done = () => { if (asking.get(path) === mine) asking.delete(path); };
  mine.text.then(done, done);
  return open(await mine.text);
}

/** `/workspace/library/<id>/entries?since=…` → `read-library-entries`: only the words of the address, for `core/steps.ts`. */
const readName = (path: string): string => ['read', ...path.split('?')[0]!.split('/').filter((w) => /^[a-z][a-z-]{1,24}$/.test(w) && w !== 'workspace').slice(0, 4)].join('-');

/** Eine Frage des Kontos: die Antwort als Text — behalten, wo `copies` es vorsieht; ohne Dienst die Abschrift. */
async function readText(path: string): Promise<string> {
  const keeper = copies !== null && copies.covers(path) ? copies : null;
  const askedAt = Date.now();
  const lane = laneNow();
  const over = began(lane);
  try {
    const text = await (await ask(path, {}, {}, lane)).text();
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
  } finally {
    over();
  }
}

/** Ein Nein des Dienstes, mit seiner Zahl (für die Abschriften: „nicht mehr für dich"). */
class Refused extends WorkspaceError {
  constructor(message: string, readonly status: number, verdict: string | null = null, detail: unknown = null) {
    super(message, verdict, detail);
  }
}

/** 2026-12-26 — `lane` (`core/lanes.ts`): was im Voraus oder von selbst gefragt wird, lässt dem den Vortritt, worauf jemand wartet. */
async function ask(path: string, init: RequestInit, extra: Readonly<Record<string, string>>, lane: Lane): Promise<Response> {
  const agreeing = init.method === undefined || init.method === 'GET' ? undefined : gateFor(init.method, path, lane);
  if (agreeing !== undefined) await agreeing;
  let response: Response;
  try {
    const links = linkProofs === null ? [] : await linkProofs().catch(() => [] as readonly string[]);

    response = await fetch(`${API}${path}`, {
      // Die Sitzung reist im Keks — ohne das schickt der Browser ihn bei einer
      // fremden Herkunft nicht mit.
      credentials: 'include',
      ...(lane === 'now' ? {} : { priority: 'low' as const }),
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
      if (response.status >= 500 && typeof trace === 'string' && trace !== '') throw new WorkspaceError(faultText((said as { code?: unknown }).code, trace), null, said);
      throw new Refused(knownText(said) ?? ruleText(said) ?? String((said as { error: unknown }).error), response.status, typeof verdict === 'string' ? verdict : null, said);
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
  const salts = await saltsOf(loginId);
  if (salts.own !== null) return signInWithKey(loginId, { key: await derivePasswordKey(password, salts.own), way: 'own' });

  /* Dieses Gerät kennt den Namen mit eigenen Schlüsseln, und der Dienst bietet nur noch die erste Art an: kein PasswordKey. */
  if (hadOwn(loginId)) throw new WorkspaceError(t('core.session.ownExpected'));

  const key = await derivePasswordKey(password, salts.first);
  const who = await login(loginId, { passwordKeyBase64Url: toBase64Url(key) });
  const moved = who.mayMove === true ? await moveIn(who, key, password) : null;
  return settle(moved?.who ?? who, moved?.held ?? { key, way: 'first' });
}

/**
 * Mit einem schon gerechneten Schlüssel anmelden — nach dem Passwort (`signIn`) oder, 2026-10-28, mit dem
 * Schlüssel, den die Anmeldung OHNE NETZ in diesem Tab gerechnet hat (`away.ts`): kommt das Netz zurück und
 * die Sitzung ist abgelaufen, fragt niemand ein zweites Mal nach dem Passwort. Ein blosses Feld ist ein PasswordKey.
 */
export async function signInWithKey(loginId: string, given: Uint8Array | HeldKey): Promise<Who> {
  const held: HeldKey = given instanceof Uint8Array ? { key: given, way: 'first' } : given;
  if (held.way === 'first' && hadOwn(loginId)) throw new WorkspaceError(t('core.session.ownExpected'));
  const who = await login(loginId, held.way === 'own'
    ? { signInKeyBase64Url: toBase64Url(await signInKeyOf(held.key)) }
    : { passwordKeyBase64Url: toBase64Url(held.key) });
  return settle(who, held);
}

async function login(loginId: string, proof: { passwordKeyBase64Url: string } | { signInKeyBase64Url: string }): Promise<Who> {
  try {
    return await call<Who>('/auth/login', { method: 'POST', body: JSON.stringify({ loginId, ...proof }) });
  } catch (e) {
    /* 2026-12-30 — blocked by the operator after a report; the service says so only to the right password. */
    throw e instanceof WorkspaceError && e.verdict === 'account-blocked' ? new WorkspaceError(t('core.session.blocked'), e.verdict) : e;
  }
}

/** Nach jeder Anmeldung, jedem Anlegen und jedem Umzug: der Schlüssel dieses Tabs, die Marke des Geräts, die Verwahrung. */
async function settle(who: Who, held: HeldKey): Promise<Who> {
  // Ab jetzt handelt das Konto — nicht mehr die Links dieses Browsers.
  carryLinks(null);

  // Der Name, wie der DIENST ihn schreibt: er ist dort kleingeschrieben, und
  // unter ihm fragen die anderen Tabs.
  remember(who.loginId, held);
  fresh = who;
  if (held.way === 'own') markOwn(who.loginId);

  // Eine misslungene Verwahrung ist kein misslungenes Anmelden.
  try { await keepIfWanted(who, held); } catch { /* dann eben beim nächsten Mal */ }

  return who;
}

/**
 * 0154 — DER UMZUG, solange dieser Tab das getippte Passwort hat: ein frisches `own_salt`, der OwnKey (der zweite
 * Argon2id-Lauf), derselbe Hauptschlüssel unter dem OpenKey (versiegelt, zur Probe geöffnet, verglichen), und
 * `POST /auth/own-keys` mit dem PasswordKey als Nachweis. Vorher wird nichts gespeichert: bricht es ab, gilt die erste
 * Art weiter (`null`). War ein anderes Gerät schneller (409), übernimmt dieser Tab, was dort steht.
 */
async function moveIn(who: Who, passwordKey: Uint8Array, password: string): Promise<{ readonly who: Who; readonly held: HeldKey } | null> {
  if (who.masterKeySealed === null) return null;
  let master: Uint8Array | null = null;
  try {
    master = await openMasterKey(who.accountId, passwordKey, who.masterKeySealed);
    const ownSalt = crypto.getRandomValues(new Uint8Array(ARGON.saltBytes));
    const ownKey = await derivePasswordKey(password, ownSalt);
    const ownMasterSealed = await sealOwnMaster(who.accountId, ownKey, master);
    try {
      const moved = await call<Who>('/auth/own-keys', {
        method: 'POST',
        body: JSON.stringify({
          passwordKeyBase64Url: toBase64Url(passwordKey), ownSaltBase64Url: toBase64Url(ownSalt),
          signInKeyBase64Url: toBase64Url(await signInKeyOf(ownKey)), ownMasterSealedBase64Url: ownMasterSealed
        })
      });
      return { who: moved, held: { key: ownKey, way: 'own' } };
    } catch (e) {
      const said = e instanceof WorkspaceError ? e.detail as { ownSaltBase64Url?: unknown; ownMasterSealed?: unknown } | null : null;
      if (said === null || typeof said.ownSaltBase64Url !== 'string' || typeof said.ownMasterSealed !== 'string') return null;
      const theirs = await derivePasswordKey(password, fromBase64Url(said.ownSaltBase64Url));
      (await openOwnMaster(who.accountId, theirs, said.ownMasterSealed)).fill(0);
      return { who: { ...who, ownMasterSealed: said.ownMasterSealed, ownKeys: true, mayMove: false }, held: { key: theirs, way: 'own' } };
    }
  } catch {
    return null;
  } finally {
    master?.fill(0);
  }
}

/*
 * -- 0154: die Marke eines Geräts ---------------------------------------------------------------------------------------
 *
 * Ein Gerät, das sich mit eigenen Schlüsseln angemeldet hat, merkt sich das je Name (kein Geheimnis). Bietet der Dienst
 * für diesen Namen später nur die erste Art an, lehnt der Browser ab, statt den PasswordKey zu schicken.
 */
const markSlot = (loginId: string) => `recreatio:own-keys:${loginId.trim().toLowerCase()}`;

function hadOwn(loginId: string): boolean {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(markSlot(loginId)) === '1'; } catch { return false; }
}

function markOwn(loginId: string): void {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(markSlot(loginId), '1'); } catch { /* dann ohne Marke */ }
}

/** Was `/auth/salt` sagt: das Salz der ersten Art (bei einem unbekannten Namen ein Scheinsalz), das der eigenen, und ob der Schalter den Namen zulässt. */
async function saltsOf(loginId: string): Promise<{ readonly first: Uint8Array; readonly own: Uint8Array | null; readonly ownAllowed: boolean }> {
  const said = await call<{ passwordSaltBase64Url: string; ownSaltBase64Url?: string | null; ownAllowed?: boolean }>(
    `/auth/salt?loginId=${encodeURIComponent(loginId)}`
  );
  return {
    first: fromBase64Url(said.passwordSaltBase64Url),
    own: typeof said.ownSaltBase64Url === 'string' ? fromBase64Url(said.ownSaltBase64Url) : null,
    ownAllowed: said.ownAllowed === true
  };
}

/**
 * 2026-10-28 — ANMELDEN OHNE NETZ (`away.ts`): dieselbe Rechnung wie beim Anmelden — Argon2id aus Passwort und
 * Salz —, nur dass das Salz und der Beweis (die Hülle des Hauptschlüssels) vom Gerät kommen statt vom Dienst.
 * Öffnet sich die Hülle, stimmt das Passwort; dann hält dieser Tab den PasswordKey wie nach jeder Anmeldung,
 * und `signInWithKey` meldet ihn beim Dienst an, sobald es Netz gibt. Wirft, wenn das Passwort nicht stimmt.
 */
export async function unlockAway(
  loginId: string, password: string, salt: Uint8Array, open: (key: Uint8Array) => Promise<Uint8Array>, way: Way = 'first'
): Promise<Uint8Array> {
  const key = await derivePasswordKey(password, salt);
  const master = await open(key);
  remember(loginId, { key, way });
  return master;
}

/** Der Schlüssel, den dieser Tab für genau dieses Konto hält — ohne zu fragen, ohne Dienst. */
export const heldKeyOf = (loginId: string): HeldKey | null => (held !== null && held.loginId === loginId ? { key: held.key, way: held.way } : null);

/** Die Salze eines Kontos — offen, wie beim Anmelden (`/auth/salt`): `own` nur, wenn es eigene Schlüssel hat. */
export async function accountSalts(loginId: string): Promise<{ readonly first: Uint8Array; readonly own: Uint8Array | null }> {
  const { first, own } = await saltsOf(loginId);
  return { first, own };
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
/* Another tab signed out: the key goes, and with it everything this tab has opened. */
serve(() => held, () => { held = null; forgetHeld(); });

const remember = (loginId: string, key: HeldKey): void => { held = { loginId, key: key.key, way: key.way }; };

/**
 * 0154 — das Konto, wie der Dienst es diesem Tab zuletzt bei Anmeldung, Anlegen oder Umzug nannte. Ein `who` von
 * vorher (die Sitzung vor dem Umzug) kennt die Hülle unter dem OpenKey noch nicht; dann steht sie hier.
 */
let fresh: Who | null = null;

/** Die Hülle, die zu dieser Art gehört — aus `who`, aus der letzten Antwort dieses Tabs, oder neu gefragt. */
async function envelopeOf(who: Who, way: Way, anew = false): Promise<string | null> {
  const pick = (one: Who | null): string | null => {
    if (one === null || one.accountId !== who.accountId) return null;
    const sealed = way === 'own' ? one.ownMasterSealed : one.masterKeySealed;
    return typeof sealed === 'string' && sealed !== '' ? sealed : null;
  };
  const have = anew ? null : pick(fresh) ?? pick(who);
  if (have !== null) return have;
  const now = await call<Who>('/session').catch(() => null);
  if (now !== null && now.accountId === who.accountId) fresh = now;
  return pick(now);
}

/** Den Hauptschlüssel mit einem gehaltenen Schlüssel öffnen. Wirft, wenn es nicht geht. */
export async function openMasterWith(who: Who, key: HeldKey): Promise<Uint8Array> {
  const sealed = await envelopeOf(who, key.way);
  if (sealed === null) throw new WorkspaceError(t('core.session.noEnvelope'));
  const openIt = (envelope: string) => (key.way === 'own' ? openOwnMaster(who.accountId, key.key, envelope) : openMasterKey(who.accountId, key.key, envelope));
  try { return await openIt(sealed); } catch (e) {
    /* 0174 — the password was changed in another tab: what this one remembers is the envelope of before. Asked once more, then it is a wrong key. */
    const now = await envelopeOf(who, key.way, true);
    if (now === null || now === sealed) throw e;
    return openIt(now);
  }
}

/** Der Hauptschlüssel dieses Kontos — `null`: dieser Tab hat keinen Schlüssel (dann wird nach dem Passwort gefragt). Wirft, wenn er nicht aufgeht. */
export async function masterKeyFor(who: Who): Promise<Uint8Array | null> {
  const key = await heldKeyFor(who);
  return key === null ? null : openMasterWith(who, key);
}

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

  await sendKept(who, on, held);
  return true;
}

/** Ablegen — aber nur, wenn dieses Konto es angeordnet hat. */
async function keepIfWanted(who: Who, key: HeldKey): Promise<void> {
  if (!keepsKey(who)) return;

  const on = await device();
  if (on === null) return; // Der Browser lässt nichts ablegen. Dann eben nicht.

  await sendKept(who, on, key);
}

/** Unter dem Geräteschlüssel versiegelt an den Dienst — die eine Stelle für beide Wege oben. */
async function sendKept(who: Who, on: Device, key: HeldKey): Promise<void> {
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
async function restoreKept(who: Who): Promise<HeldKey | null> {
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
 * Der Schlüssel des Kontos und seine Art — aus diesem Tab, von einem anderen, oder aus der Verwahrung.
 *
 * <b>Zuerst dieser Tab</b>, dann die anderen und die Verwahrung zugleich: ein
 * offener Tab antwortet in Mikrosekunden, die Verwahrung nach einer Runde zum
 * Dienst — und die ist beim Start schon unterwegs (`askKeptAhead`).
 *
 * <b>Der Name wird mitgegeben und geprüft.</b> Sonst bekäme man den Schlüssel
 * eines Tabs, in dem gerade jemand anderes angemeldet ist.
 */
export function heldKeyFor(who: Who): Promise<HeldKey | null> {
  if (held !== null && held.loginId === who.loginId) return Promise.resolve({ key: held.key, way: held.way });
  if (seeking !== null && seeking.loginId === who.loginId) return seeking.key;
  /*
   * 2026-12-20 — beide Wege zugleich, der erste Fund gilt: ein anderer Tab hat eine Viertelsekunde Zeit zu antworten, und die ging
   * bei jedem Start verloren, bevor die Verwahrung gefragt wurde. Wer zugleich fragt, wartet auf dieselbe Antwort.
   */
  const mine = { loginId: who.loginId, key: firstOf([borrow(who.loginId), restoreKept(who)]).then((found): HeldKey | null => {
    if (held !== null && held.loginId === who.loginId) return { key: held.key, way: held.way };
    if (found !== null && seeking === mine) remember(who.loginId, found);
    return found;
  }).finally(() => { if (seeking === mine) seeking = null; }) };
  seeking = mine;
  return mine.key;
}

let seeking: { readonly loginId: string; readonly key: Promise<HeldKey | null> } | null = null;

/** Der erste, der etwas hat — `null` erst, wenn keiner etwas hat. */
function firstOf(ways: readonly Promise<HeldKey | null>[]): Promise<HeldKey | null> {
  return new Promise((resolve) => {
    let left = ways.length;
    const none = (): void => { left -= 1; if (left === 0) resolve(null); };
    for (const way of ways) way.then((found) => { if (found !== null) resolve(found); else none(); }, none);
  });
}

/**
 * Der Schlüssel aus dem Passwort, in der Art, die dieses Konto hat — der teure Teil, an einer Stelle. Hat das Konto
 * eigene Schlüssel, der OwnKey; sonst der PasswordKey (und nie, wenn dieses Gerät den Namen mit eigenen kennt).
 */
async function keyFor(who: Who, password: string): Promise<HeldKey> {
  const salts = await saltsOf(who.loginId);
  if (salts.own !== null) return { key: await derivePasswordKey(password, salts.own), way: 'own' };
  if (who.ownKeys === true || hadOwn(who.loginId)) throw new WorkspaceError(t('core.session.ownExpected'));
  return { key: await derivePasswordKey(password, salts.first), way: 'first' };
}

/**
 * Nach einem Neuladen die Schlüssel zurückholen, ohne sich neu anzumelden.
 *
 * Geprüft wird hier, ob sich der Hauptschlüssel öffnet — ein falsches Passwort sagt es gleich, statt eine Ansicht
 * voller verschlossener Namen zu zeigen. Lässt der Schalter das Konto umziehen, geschieht es hier (`moveIn`).
 */
export async function unlock(who: Who, password: string): Promise<HeldKey> {
  let key = await keyFor(who, password);
  (await openMasterWith(who, key).catch(() => { throw new WorkspaceError(t('core.session.wrongPassword')); })).fill(0);

  let now = who;
  if (key.way === 'first' && who.mayMove === true) {
    const moved = await moveIn(who, key.key, password);
    if (moved !== null) { now = moved.who; key = moved.held; fresh = moved.who; markOwn(who.loginId); }
  }
  remember(who.loginId, key);

  /*
   * Und gleich verwahren, wenn das Konto es will. Ohne das stünde man nach dem
   * nächsten Neustart wieder vor demselben Feld — und hätte beim vorletzten Mal
   * schon alles getan, was nötig gewesen wäre.
   */
  try { await keepIfWanted(now, key); } catch { /* Öffnen hat trotzdem geklappt */ }

  return key;
}

/**
 * Ein Konto anlegen.
 *
 * Das Salz entsteht HIER, zufällig, und reist mit dem Schlüssel: der Dienst
 * speichert genau das, womit gerechnet wurde. Jedes andere — ein vom Dienst
 * gewürfeltes, das Scheinsalz von `/auth/salt` — ergäbe bei der nächsten
 * Anmeldung einen anderen Schlüssel, und die scheiterte, immer.
 *
 * 0154 — lässt der Schalter den Namen zu, entsteht das Konto mit eigenen Schlüsseln (`registerOwn`).
 */
export async function register(loginId: string, password: string): Promise<Who> {
  if ((await saltsOf(loginId)).ownAllowed) return registerOwn(loginId, password);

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

  return settle(who, { key, way: 'first' });
}

/**
 * 0154 — EIN KONTO MIT EIGENEN SCHLÜSSELN: alles entsteht hier — die Kennung des Kontos, der Hauptschlüssel (nur
 * seine Hülle unter dem OpenKey geht hinaus) und die Wurzelrolle (zwei RSA-4096-Paare, die privaten Hälften unter dem
 * Schlüssel, der aus dem Hauptschlüssel folgt, wie bei der ersten Art). Der Dienst bekommt nichts, was etwas öffnet.
 */
async function registerOwn(loginId: string, password: string): Promise<Who> {
  const ownSalt = crypto.getRandomValues(new Uint8Array(ARGON.saltBytes));
  const ownKey = await derivePasswordKey(password, ownSalt);
  const accountId = newId();
  const rootId = newId();
  const master = crypto.getRandomValues(new Uint8Array(KEY_SIZE));
  const rootKey = await deriveRoleReadKey(master, rootId);
  try {
    const pair = await newRolePair();
    const [wrapSealed, signSealed] = await Promise.all([
      seal(rootKey, aad('kernel', 'role', rootId, Field.RoleWrapPrivate, 1), pair.wrapPrivateKey),
      seal(rootKey, aad('kernel', 'role', rootId, Field.RoleSignPrivate, 1), pair.signPrivateKey)
    ]);
    pair.wrapPrivateKey.fill(0);
    pair.signPrivateKey.fill(0);
    const who = await call<Who>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        loginId, accountId,
        ownSaltBase64Url: toBase64Url(ownSalt),
        signInKeyBase64Url: toBase64Url(await signInKeyOf(ownKey)),
        ownMasterSealedBase64Url: await sealOwnMaster(accountId, ownKey, master),
        root: {
          roleId: rootId,
          wrapPublicKeyBase64Url: toBase64Url(pair.wrapPublicKey), signPublicKeyBase64Url: toBase64Url(pair.signPublicKey),
          wrapPrivateSealedBase64Url: toBase64Url(wrapSealed), signPrivateSealedBase64Url: toBase64Url(signSealed)
        }
      })
    });
    return await settle(who, { key: ownKey, way: 'own' });
  } finally {
    master.fill(0);
    rootKey.fill(0);
  }
}

/* -- Das Konto löschen ----------------------------------------------------- */

/** Was das Löschen mitnähme — die Vorschau des Dienstes (`AccountDeletion.cs`). */
export interface DeletionPreview {
  readonly loginId: string;
  readonly persons: number;
  readonly messages: number;
  readonly devices: number;
  /** 2026-12-25 (0151) — entries in my own notes that go with the account (an older service sends nothing). */
  readonly notes?: number;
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
 * Schlüssel neu (den PasswordKey, oder bei eigenen Schlüsseln den SignInKey), und der Dienst prüft ihn wie beim
 * Anmelden. Ein offen liegengelassenes Telefon löscht kein Konto.
 *
 * Danach ist hier nichts mehr zu halten: der Schlüssel im Speicher geht, und
 * die übrigen Tabs lassen ihn auch fallen. Der Öffner in der Ablage bleibt —
 * er gehört dem Gerät, nicht dem Konto, und andere Konten auf diesem Gerät
 * brauchen ihn noch.
 */
export async function deleteAccount(who: Who, typedLoginId: string, password: string): Promise<void> {
  const key = await keyFor(who, password);
  const proof = key.way === 'own' ? await signInKeyOf(key.key) : key.key;
  try {
    await call<{ ok: boolean }>('/auth/account/delete', {
      method: 'POST',
      body: JSON.stringify({
        loginId: typedLoginId,
        ...(key.way === 'own' ? { signInKeyBase64Url: toBase64Url(proof) } : { passwordKeyBase64Url: toBase64Url(proof) })
      })
    });
  } finally {
    proof.fill(0);
    if (proof !== key.key) key.key.fill(0);
  }

  const was = held;
  held = null;
  if (was !== null) announceForget(was.loginId);
}

/* -- 0174: a new password, and getting back in with helpers (`recovery/`) ------------------------------------------------------- */

/** The same slow computation for something that is not a password (the twelve digits of a new device). */
export const argon2idBytes = (text: string, salt: Uint8Array): Promise<Uint8Array> => derivePasswordKey(text, salt);

/** What proves the typed password to the service: never the key of the first way for an account that has keys of its own. */
export async function passwordProof(who: Who, password: string): Promise<{ readonly signInKeyBase64Url: string } | { readonly passwordKeyBase64Url: string }> {
  const key = await keyFor(who, password);
  return key.way === 'own' ? { signInKeyBase64Url: toBase64Url(await signInKeyOf(key.key)) } : { passwordKeyBase64Url: toBase64Url(key.key) };
}

/** Everything a new password needs: a fresh salt, the key for signing in, the same master key sealed anew. The service can open none of it. */
export async function newPasswordFor(accountId: string, master: Uint8Array, password: string): Promise<{
  readonly held: HeldKey; readonly body: { readonly ownSaltBase64Url: string; readonly signInKeyBase64Url: string; readonly ownMasterSealedBase64Url: string };
}> {
  const salt = crypto.getRandomValues(new Uint8Array(ARGON.saltBytes)), ownKey = await derivePasswordKey(password, salt);
  const sealed = await sealOwnMaster(accountId, ownKey, master);
  return {
    held: { key: ownKey, way: 'own' },
    body: { ownSaltBase64Url: toBase64Url(salt), signInKeyBase64Url: toBase64Url(await signInKeyOf(ownKey)), ownMasterSealedBase64Url: sealed }
  };
}

export const settleSession = (who: Who, held: HeldKey): Promise<Who> => settle(who, held);

/** With the old password. Every other session ends; the other tabs of this browser ask this one for the new key. */
export async function changePassword(who: Who, old: string, next: string): Promise<Who> {
  const had = await keyFor(who, old);
  const master = await openMasterWith(who, had).catch(() => { throw new WorkspaceError(t('core.session.wrongPassword')); });
  try {
    const fresh = await newPasswordFor(who.accountId, master, next);
    const proof = had.way === 'own' ? { oldSignInKeyBase64Url: toBase64Url(await signInKeyOf(had.key)) } : { oldPasswordKeyBase64Url: toBase64Url(had.key) };
    const now = await call<Who>('/auth/password', { method: 'POST', body: JSON.stringify({ ...proof, ...fresh.body }) });
    announceForget(who.loginId);
    return await settle(now, fresh.held);
  } finally { master.fill(0); had.key.fill(0); }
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

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  asking.clear();
});
