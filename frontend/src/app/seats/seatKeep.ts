/**
 * Der Schlüssel eines Platzes — aus der Adresszeile heraus und in den Browser.
 *
 * <b>Warum nicht in ein Cookie.</b> Ein Cookie geht bei JEDEM Aufruf an den
 * Dienst. Der Platzschlüssel ist genau das, womit sich die Einsendung eines
 * Menschen öffnen lässt; ihn in ein Cookie zu legen hiesse, ihn dem Dienst bei
 * jedem Bild mitzuschicken — und damit wäre die ganze Bauweise dahin. Der
 * Dienst speichert Hüllen, die er nicht öffnen kann; ein Cookie machte ihn zu
 * dem, der den Schlüssel hat.
 *
 * <b>Der Weg, den das Haus schon kennt.</b> Für den PasswordKey steht er in
 * `kept.ts`: was bleiben soll, bleibt im `localStorage` dieses Browsers, und
 * der Dienst bekommt davon nichts. Hier gilt dasselbe, nur einfacher — ein
 * Platz hat keine Sitzung, unter der sich eine zweite Hälfte verwahren liesse.
 *
 * <b>Und es ist besser als vorher, nicht schlechter.</b> Bisher stand der
 * Schlüssel in der Adresszeile: im Verlauf, in jedem Lesezeichen, in jedem
 * Bildschirmfoto, in jedem „schau mal" über die Schulter. Ein Wert im
 * `localStorage` steht an keiner dieser Stellen — und an den Dienst geht er
 * weiterhin nie.
 *
 * <b>Wozu es sonst noch gut ist.</b> Solange er hier liegt, gilt er auf der
 * ganzen Adresse: wer seinen Link einmal geöffnet hat, sieht sein Eigenes auch
 * auf einer anderen Seite derselben Pfarrei, ohne den Link noch einmal
 * herauszusuchen.
 */

import { fromBase64Url, toBase64Url } from '../core/crypto';

/** Die Fassung steht im Namen: ändert sich die Form, beginnt sie von vorn. */
const SLOT = 'recreatio:seat:v1';

/**
 * Wie viele Plätze ein Browser behält, bevor der älteste weicht. 2026-12-31 — 40 instead of 12: a link lies nowhere else any more, so none may be lost
 * because somebody opened others. A page still asks only for the ones used last (`ASKED`).
 */
const KEEP = 40;
const ASKED = 12;

interface Held {
  readonly token: string;

  /** Base64URL — hier liegt kein Byte-Feld, sondern Text. */
  readonly key: string;

  /**
   * Zu WELCHER Seite dieser Platz gehört — die, an der sein Link hing.
   *
   * <b>Damit eine Seite ihren Platz findet, ohne zu fragen.</b> Sonst
   * müsste jede öffentliche Seite für jeden behaltenen Platz beim Dienst
   * nachschlagen, wohin er gehört — zwölf Aufrufe, um meistens nichts zu
   * finden. Im Link steht es ohnehin: `#/<seite>?miejsce=…` (und in alten
   * Links alles vor `portal`).
   */
  readonly under: string | null;

  /** Wann er zuletzt gebraucht wurde. Der älteste weicht zuerst. */
  readonly at: number;

  /** 0171 — which place it opens, once it was open here (`noteSeat`). */
  readonly seatId?: string;

  /** 0171 — it came from this account (`accountSeats.ts`) and leaves this browser with it. A link that was opened here stays, as always. */
  readonly account?: string;

  /** 0171 — another link took its place. No page asks for it any more; its key stays, because an identity of before may lie under it (`keysHere`). */
  readonly ended?: true;

  /** 0171 — it was handed over and waits: the person has not said yet that they take it (`LinkArrival.tsx`). */
  readonly waits?: true;
}

/**
 * Which account is signed in here, as far as this tab has made sure. What came from an account is only given out to that one: on a shared computer
 * whose session has run out, nobody finds the places of whoever was there before.
 */
let signedIn: string | null = null;
export const accountHere = (accountId: string | null): void => { signedIn = accountId; };

/** The places a page may use: not the ended ones, and not those of an account that is not here. */
const usable = (): readonly Held[] => read().filter((one) => one.ended !== true && (one.account === undefined || one.account === signedIn));

/**
 * Jeder Zugriff ist eingefasst.
 *
 * `localStorage` wirft, wenn der Browser ihn abgeschaltet hat oder die Seite
 * in einem privaten Fenster läuft. Ein Platz, der dann nicht bleibt, ist kein
 * Absturz — er gilt für dieses eine Bild, wie vorher auch.
 */
function read(): readonly Held[] {
  try {
    const raw = window.localStorage.getItem(SLOT);
    if (raw === null) return [];

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter((one): one is Held =>
      typeof one === 'object' && one !== null
      && typeof (one as Held).token === 'string'
      && typeof (one as Held).key === 'string');
  } catch {
    return [];
  }
}

function write(held: readonly Held[]): void {
  try {
    /* Der zuletzt gebrauchte zuerst, und nur so viele wie vereinbart. */
    /* 0171 — an ended one gives way before any that opens something. */
    const keep = [...held].sort((a, b) => Number(a.ended ?? false) - Number(b.ended ?? false) || b.at - a.at).slice(0, KEEP);
    window.localStorage.setItem(SLOT, JSON.stringify(keep));
  } catch {
    // Kein Platz, kein Speicher, kein Drama.
  }
}

/**
 * Den Schlüssel zu diesem Platz behalten — oder seinen Zeitstempel auffrischen.
 *
 * <b>`under` nur, wenn es bekannt ist.</b> Wer aus dem Link kommt, weiss es;
 * wer den Platz später noch einmal öffnet, nicht unbedingt — und dann soll
 * das, was schon dasteht, nicht mit `null` überschrieben werden.
 */
export function remember(token: string, key: Uint8Array, under?: string | null, account?: string): void {
  const held = read();
  const was = held.find((one) => one.token === token);

  /* From an account: only if it was not this browser's own before. Opened by hand (`under` is known then): from now on its own. Used again: as it was. */
  const from = account !== undefined ? (was !== undefined && was.account === undefined ? undefined : account) : under === undefined ? was?.account : undefined;

  const mine: Held = {
    token,
    key: toBase64Url(key),
    under: under === undefined ? was?.under ?? null : under,
    at: Date.now(),
    ...(was?.seatId === undefined ? {} : { seatId: was.seatId }),
    ...(from === undefined ? {} : { account: from })
  };

  write([mine, ...held.filter((one) => one.token !== token)]);
}

/**
 * DIE PLÄTZE, DIE ZU DIESER SEITE GEHÖREN — ALLE, nicht einer.
 *
 * <b>Es war einer, und das war zu wenig.</b> Wer zwei Links geöffnet hat —
 * die eigenen Kinder, zwei Gruppen, zwei Rollen in derselben Pfarrei —, sah
 * danach nur noch den zuletzt geöffneten. Der andere Schlüssel lag weiter
 * im Browser; die Seite fragte bloss nicht nach ihm.
 *
 * <b>Erst genau, dann grosszügig.</b> Die, die genau unter dieser Seite
 * stehen, kommen zuerst; danach die übrigen desselben Hauses, der zuletzt
 * gebrauchte vorn — denn „mein Eigenes auch auf einer anderen Seite der
 * Pfarrei" ist der ganze Zweck.
 *
 * <b>Aber nicht über Häuser hinweg.</b> Der Platz eines Schülers darf sich
 * nicht auf der Seite einer fremden Pfarrei auftun: derselbe Browser, zwei
 * Welten. Der erste Schritt der Adresse trennt sie.
 */
export function seatsFor(path: string): readonly string[] {
  const held = [...usable()].sort((a, b) => b.at - a.at);
  const house = path.split('/')[0];

  const exact = held.filter((one) => one.under === path);
  const same = house === undefined || house === ''
    ? []
    : held.filter((one) => one.under !== null && one.under !== path && one.under.split('/')[0] === house);

  return [...exact, ...same].slice(0, ASKED).map((one) => one.token);
}

/**
 * Den Schlüssel zu diesem Platz — oder `null`.
 *
 * Ein Abruf frischt den Zeitstempel auf: wer seinen Platz benutzt, soll ihn
 * nicht verlieren, weil er zwölf andere Links angeklickt hat.
 */
export function recall(token: string): Uint8Array | null {
  const held = read();
  const mine = held.find((one) => one.token === token);
  if (mine === undefined || !usable().some((one) => one.token === token)) return null;

  try {
    const key = fromBase64Url(mine.key);
    write(held.map((one) => (one.token === token ? { ...one, at: Date.now() } : one)));
    return key;
  } catch {
    /* Unlesbar abgelegt — dann ist er fort, und das sagt der Aufrufer. */
    forget(token);
    return null;
  }
}

/**
 * Vergessen.
 *
 * <b>Es nimmt niemandem etwas weg ausser diesem Browser.</b> Der Platz steht
 * weiter; wer den Link noch hat, kommt wieder hinein. Das ist der Unterschied
 * zum Zurücknehmen durch die Kanzlei (`revokeSeat`), und beide sind nötig.
 */
export function forget(token: string): void {
  write(read().filter((one) => one.token !== token));
}

/** Welche Plätze dieser Browser gerade hält — der zuletzt gebrauchte zuerst, and not more than a page may ask for (`allSeats`: every one). */
export const heldSeats = (): readonly string[] => allSeats().slice(0, ASKED);
export const allSeats = (): readonly string[] =>
  [...usable()].sort((a, b) => b.at - a.at).map((one) => one.token);

/** 0171 — which place a kept link opened; and the kept links of a place (one of them may have ended). */
export function noteSeat(token: string, seatId: string): void {
  const held = read(), mine = held.find((one) => one.token === token);
  if (mine === undefined || mine.seatId === seatId.toLowerCase()) return;
  write(held.map((one) => (one === mine ? { ...one, seatId: seatId.toLowerCase() } : one)));
}
export const tokensOf = (seatId: string): readonly string[] => read().filter((one) => one.ended !== true && one.seatId === seatId.toLowerCase()).map((one) => one.token);

const mark = (token: string, as: Pick<Held, 'ended' | 'waits'>): void => write(read().map((one) => (one.token === token ? { ...one, ...as } : one)));
/** 0171 — another link took its place; it is handed over and waits. Opening it anew (`remember`) forgets both, and the service is asked again. */
export const noteEnded = (token: string): void => mark(token, { ended: true });
export const noteWaits = (token: string): void => mark(token, { waits: true });
/** The one that waits to be taken over and belongs to this page. */
export const waitingAt = (path: string): string | null => usable().find((one) => one.waits === true && one.under === path)?.token ?? null;

/** The links this tab has asked about. */
const passed = new Set<string>();
export const passLink = (token: string): void => { passed.add(token); };

/**
 * 0171 — THE LINK TO ASK ABOUT BEFORE THE PAGE IS DRAWN (`LinkGate.tsx`): the one that was opened just now, or one that waits here from the last time.
 * `seat`: the one in the address of the view of a place (`#/seat/…`). `null`: nothing to ask.
 */
export function linkToAsk(path: string, seat: string | null): string | null {
  const one = seat ?? (fresh !== null && !fresh.keyless && fresh.under === path ? fresh.token : path === '' ? null : waitingAt(path));
  return one === null || passed.has(one) ? null : one;
}

/** The page an address names, as `under` keeps it. */
export function pathOfHash(hash: string): string {
  const raw = hash.replace(/^#/, '').split(/[?&#]/)[0]!;
  return raw.split('/').filter((one) => one !== '').map((one) => { try { return decodeURIComponent(one); } catch { return one; } }).join('/');
}

/** Every key of a link this browser has, the newest first: under one of them an identity from before 2026-11-25 may lie (`seatChat.ts`). */
export const keysHere = (): Uint8Array[] => [...read()].sort((a, b) => b.at - a.at).flatMap((one) => { try { return [fromBase64Url(one.key)]; } catch { return []; } });
export const accountOf = (token: string): string | null => read().find((one) => one.token === token)?.account ?? null;

/** 0171 — what came from an account leaves with it: signed out, or another one signed in (`stays`). */
export function forgetAccountSeats(stays: string | null): boolean {
  const held = read(), left = held.filter((one) => one.account === undefined || one.account === stays);
  if (left.length === held.length) return false;
  for (const one of held) if (!left.includes(one)) dropNext(one.token);
  write(left);
  return true;
}

/** … and a place the account holds no longer. Only what is known to belong to a place (`noteSeat`). */
export function forgetAccountSeatsBut(accountId: string, seats: readonly string[]): boolean {
  const mine = new Set(seats.map((id) => id.toLowerCase())), held = read();
  const left = held.filter((one) => one.account !== accountId || one.ended === true || one.seatId === undefined || mine.has(one.seatId));
  if (left.length === held.length) return false;
  write(left);
  return true;
}

/** Der Schlüssel des Links eines behaltenen Platzes, als Text — für seine eigene Ansicht (`#/seat/<token>/<key>`). */
export const keyTextOf = (token: string): string | null => read().find((one) => one.token === token)?.key ?? null;

/**
 * 0095 — EIN NEUER PLATZ IN DIESEM BROWSER, ohne dass ein Link geöffnet wurde
 * (eine Person, die sich über einen Link vorgestellt hat): die Seite liest ihre
 * Plätze neu (`PublicPage`), und die Wahl oben findet ihn.
 */
export const SEATS_EVENT = 'recreatio:seats';
export const announceSeats = (): void => { window.dispatchEvent(new Event(SEATS_EVENT)); };

/* -- Der Weg aus der Adresse heraus ---------------------------------------- */

/**
 * Das Wort, hinter dem ein Platz an JEDER Seite hängt: `#/<seite>?miejsce=<token>.<key>`.
 *
 * <b>Vorher war der Platz eine eigene Unterseite</b> — `…/candidate/portal/<token>/<key>`
 * —, und der Link öffnete nicht die Seite, die die Kanzlei gewählt hatte,
 * sondern eine eingebaute Ansicht UNTER ihr. Jetzt öffnet er die Seite
 * selbst: mit ihren Bausteinen, und die persönlichen darunter zeigen, was
 * diesem Menschen gehört.
 *
 * <b>Hinter der Raute, hinter einem `?`.</b> Beides geht nie an einen Server;
 * `parsePath` liest den Pfad nur bis zum `?`. So lässt sich der Schlüssel an
 * jede Adresse hängen, ohne dass sie dadurch eine andere Seite würde.
 */
const PARAM = 'miejsce';

/**
 * 0086 — DER ZUSATZ ZUR ADRESSE, den die Kanzlei gewählt hat (`portalAt`):
 * seine Parameter (`s=3`, `part=…`) und sein Anker (`zapisy`). Was sich als
 * Platz ausgäbe, fällt weg — der Platz kommt aus dem Link selbst.
 */
export function splitAt(at: string | null | undefined): { readonly params: readonly string[]; readonly anchor: string } {
  const text = (at ?? '').trim();
  const hash = text.indexOf('#');
  const query = hash < 0 ? text : text.slice(0, hash);
  const anchor = hash < 0 ? '' : text.slice(hash + 1).trim();
  const params = query.replace(/^\?/, '').split('&')
    .filter((one) => one !== '' && one.toLowerCase() !== PARAM && !one.toLowerCase().startsWith(`${PARAM}=`));
  return { params, anchor };
}

/**
 * Die Adresse einer Seite MIT einem Platz — was verschickt wird. 0086: mit dem
 * Zusatz der Kanzlei (`?s=3`, `#zapisy`) — der Platz kommt hinter dessen
 * Parameter, der Anker ans Ende: `#/<seite>?s=3&miejsce=…#zapisy`.
 */
/** 0171 — the same page without anybody's place: for a message to many. */
export function pageAddress(under: string, at?: string | null): string {
  const { params, anchor } = splitAt(at);
  return `#/${under.split('/').map(encodeURIComponent).join('/')}${params.length === 0 ? '' : `?${params.join('&')}`}${anchor === '' ? '' : `#${anchor}`}`;
}

export function pageLink(under: string, token: string, keyText: string, at?: string | null): string {
  const { params, anchor } = splitAt(at);
  const seat = `${PARAM}=${encodeURIComponent(token)}.${encodeURIComponent(keyText)}`;
  return `#/${under.split('/').map(encodeURIComponent).join('/')}?${[...params, seat].join('&')}${anchor === '' ? '' : `#${anchor}`}`;
}

/**
 * Welcher Platz gerade ÜBER EINEN LINK hereinkam — damit die Seite sagen kann,
 * wenn er nicht aufgeht. Ein behaltener Platz, der nicht aufgeht, bleibt still;
 * einer, den jemand gerade angeklickt hat, darf das nicht.
 */
interface FreshSeat {
  readonly token: string;
  readonly under: string | null;

  /** Der Link trug keinen Schlüssel — etwa ein altes Lesezeichen `…/portal/<token>`. */
  readonly keyless: boolean;
}

let fresh: FreshSeat | null = null;

export const freshSeat = (): FreshSeat | null => fresh;

/** 0171 — the link that led here has another one in its place now: the page stands where it stood, with that one. */
export function freshNow(from: string, to: string): void {
  if (fresh !== null && fresh.token === from) fresh = { ...fresh, token: to, keyless: false };
}

/**
 * Trägt diese Adresse einen Platzschlüssel? Dann wegräumen — und sagen, wie die
 * Adresse ohne ihn heisst.
 *
 * <b>`null` heisst: hier war keiner</b>, und dann bleibt die Adresse, wie sie
 * ist. Jede andere Antwort ist die aufgeräumte Fassung, die der Aufrufer an
 * die Stelle der alten setzt.
 *
 * <b>Drei Formen, eine Richtung.</b>
 *
 * <code>
 *   #/<seite>?miejsce=<token>.<key>     die Seite, mit dem Platz          (neu)
 *   #/<seite>/portal/<token>[/<key>]    dieselbe Seite — alte Links gelten weiter
 *   #/seat/<token>/<key>                ein Platz ohne Seite — seine eigene Ansicht
 * </code>
 *
 * Die ersten beiden enden auf der SEITE; der Schlüssel liegt danach im
 * Browser und gilt dort wie auf jeder anderen Seite desselben Hauses.
 */
export function keepFromAddress(hash: string): string | null {
  const marker = hash.indexOf('#');
  const whole = marker >= 0 ? hash.slice(marker + 1) : hash;

  /* 0086 — ein Anker hinter allem (`…?miejsce=…#zapisy`) gehört der Seite und bleibt stehen. */
  const second = whole.indexOf('#');
  const after = second >= 0 ? whole.slice(0, second) : whole;
  const anchor = second >= 0 ? whole.slice(second) : '';

  const cut = after.search(/[?&]/);
  const raw = cut >= 0 ? after.slice(0, cut) : after;
  const params = cut >= 0 ? after.slice(cut + 1).split('&').filter((one) => one !== '') : [];
  const segments = raw.split('/').filter((one) => one.length > 0);

  const decoded = (one: string) => { try { return decodeURIComponent(one); } catch { return one; } };
  const pathOf = (parts: readonly string[]) => parts.map(decoded).join('/');

  /** Behalten, was geht — und merken, dass es gerade über einen Link kam. */
  const keep = (opened: string, keyText: string | undefined, under: string | null) => {
    let keyless = true, token = opened;

    /* 0171 — the old message once more, on the device that made a link of its own out of it: that one opens. */
    const newer = successorOf(opened);
    if (newer !== null) {
      token = newer.token;
      keyText = newer.key;
    }

    if (keyText !== undefined && keyText !== '') {
      try {
        remember(token, fromBase64Url(decoded(keyText)), under);
        keyless = false;
      } catch {
        /* Kein lesbarer Schlüssel — dann steht er auch nicht in der Adresse herum. */
      }
    }

    fresh = { token, under, keyless };
  };

  /* 1. `?miejsce=<token>.<key>` — an jeder Seite. */
  const carried = params.find((one) => one.startsWith(`${PARAM}=`));

  if (carried !== undefined) {
    const [token, keyText] = decoded(carried.slice(PARAM.length + 1)).split('.');
    const under = pathOf(segments);

    if (token !== undefined && token !== '') keep(token, keyText, under === '' ? null : under);

    const rest = params.filter((one) => one !== carried);
    return `#/${raw.replace(/^\/+/, '')}${rest.length > 0 ? `?${rest.join('&')}` : ''}${anchor}`;
  }

  const at = segments[0] === 'seat' ? 0 : segments.indexOf('portal');
  if (at < 0) return null;

  const token = segments[at + 1];
  const keyText = segments[at + 2];

  if (token === undefined || token === '') return null;

  /* 3. `#/seat/<token>/<key>` — ohne Seite; seine Ansicht braucht das Token im Pfad. */
  if (at === 0) {
    const newer = successorOf(decoded(token));
    if ((keyText === undefined || keyText === '') && newer === null) return null;
    keep(decoded(token), keyText, null);
    return `#/seat/${newer?.token ?? token}`;
  }

  /*
   * 2. `…/<seite>/portal/<token>[/<key>]` — ein Link von vorher, oder das
   * Lesezeichen, das nach dem Aufräumen stehen blieb. Er öffnet jetzt die
   * Seite selbst, wie jeder neue.
   */
  const page = segments.slice(0, at);
  keep(token, keyText, pathOf(page));
  return `#/${page.join('/')}${anchor}`;
}

/* -- 0171: which link took the place of which (`ownLink.ts`) ------------------------------------------------------------------------- */

const NEXT = 'recreatio:seat:next:v1';

/** `done`: the service said yes, and the link lies with the others (`key` is empty here then). Without it: kept before it was asked, and maybe in force already. */
export interface NextLink { readonly from: string; readonly token: string; readonly key: string; readonly under: string | null; readonly at: number; readonly done: boolean }

function readNext(): readonly NextLink[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(NEXT) ?? '[]');
    return !Array.isArray(parsed) ? [] : parsed.filter((one): one is NextLink => typeof one === 'object' && one !== null
      && typeof (one as NextLink).from === 'string' && typeof (one as NextLink).token === 'string' && typeof (one as NextLink).key === 'string');
  } catch { return []; }
}

export const nextOf = (from: string): NextLink | null => readNext().find((one) => one.from === from) ?? null;

/** Kept, and read back: `false` — this browser keeps nothing, so nothing may be changed for it. */
export function keepNext(next: NextLink): boolean {
  try {
    window.localStorage.setItem(NEXT, JSON.stringify([next, ...readNext().filter((one) => one.from !== next.from)].slice(0, KEEP * 2)));
  } catch { return false; }
  return nextOf(next.from)?.key === next.key;
}
export function dropNext(from: string): void {
  try { window.localStorage.setItem(NEXT, JSON.stringify(readNext().filter((one) => one.from !== from))); } catch { /* nothing was kept */ }
}

/** The link in force now, in place of this one, as far as this browser knows and holds it. */
export function successorOf(token: string): { readonly token: string; readonly key: string } | null {
  let at = token;
  for (let i = 0; i < KEEP * 2; i += 1) {
    const next = nextOf(at);
    if (next === null || !next.done) break;
    at = next.token;
  }
  const key = at === token ? null : keyTextOf(at);
  return key === null ? null : { token: at, key };
}

/* -- Und wieder hinein ----------------------------------------------------- */

/**
 * Der GANZE Link zu diesem Platz — mit Schlüssel, zum Weitergeben.
 *
 * <b>Das ist die Kehrseite des Aufräumens, und ohne sie wäre es ein Verlust.</b>
 * Solange der Schlüssel in der Adresszeile stand, WAR die Adresszeile der Link:
 * kopieren, aufs Telefon schicken, als Lesezeichen ablegen. Nimmt man ihn
 * heraus, ohne einen Weg zurück anzubieten, sitzt der Mensch vor einer Adresse,
 * die bei ihm funktioniert und bei niemandem sonst — und merkt es erst, wenn
 * der andere eine leere Seite sieht.
 *
 * <b>Also gibt der Browser ihn auf Verlangen wieder her.</b> Er hat ihn ja; er
 * zeigt ihn nur nicht ungefragt.
 *
 * `null` heisst: dieser Browser hält ihn nicht. Dann gibt es hier keinen Link
 * mehr, und das ist die Wahrheit — der alte gilt weiter, aber er steht woanders.
 */
export function linkTo(token: string, under?: string | null): string | null {
  const key = recall(token);
  if (key === null) return null;

  /* Die mitgegebene Seite gilt; sonst die, die beim Platz steht. */
  const where = under === undefined
    ? read().find((one) => one.token === token)?.under ?? null
    : under;

  /* Dieselbe Form wie `seat.seatPath` — beide bauen auf `pageLink`. */
  return where === null || where === ''
    ? `#/seat/${encodeURIComponent(token)}/${encodeURIComponent(toBase64Url(key))}`
    : pageLink(where, token, toBase64Url(key));
}

/** Die Plätze, die GENAU zu dieser Seite gehören — der Link hat hierher geführt. */
export const seatsExactly = (path: string): readonly string[] =>
  usable().filter((one) => one.under === path).map((one) => one.token);

/** Unter welcher Seite dieser Platz behalten ist — für die Adresse eines neuen Links. */
export const underOf = (token: string): string | null =>
  read().find((one) => one.token === token)?.under ?? null;

/*
 * EIN LINK, DER EBEN ERSETZT WURDE (0046) — damit die Seite es EINMAL sagt.
 * Nur für diesen Tab: nach dem Neuladen gibt es nichts mehr zu erklären.
 */
let replaced: string | null = null;

/**
 * 2026-12-23 (P0.3 Schritt 6) — WARUM er neu ist: nach einer Berichtigung (`saved`, 0046) oder weil der Browser ihn
 * beim Besuch erneuert hat (`renewed`, `seatRenew`). Die Seite sagt es dann mit anderen Worten.
 */
export type ReplacedWhy = 'saved' | 'renewed' | 'own';
let replacedWhy: ReplacedWhy = 'saved';

export const markReplaced = (token: string, why: ReplacedWhy = 'saved'): void => { replaced = token; replacedWhy = why; };
export const wasReplaced = (token: string): boolean => replaced === token;
export const whyReplaced = (): ReplacedWhy => replacedWhy;
