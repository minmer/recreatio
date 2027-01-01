/**
 * Das zentrale Register der Adressen — für den Neubau.
 *
 * <b>Warum ein Register und nicht freier Text.</b> Steht ein Wort hier, kann
 * keine Organisation, keine Gruppe und kein Ereignis es mehr als Namen tragen.
 * Genau das macht `#/<wort>` auflösbar, OHNE den Dienst zu fragen — der
 * Browser weiß aus der Adresse allein, was er zu laden hat, und ob dafür
 * jemand angemeldet sein muss.
 *
 * <b>Die Regel: der Teil steht vor dem einzelnen Ding.</b> Nicht `#/schola`,
 * sondern `#/workspace/groups/schola`. Ohne den Teil davor teilen sich alle
 * Module EINEN Namensraum, und eine Gruppe, die `account` heißen möchte,
 * verschluckte ein Modul.
 *
 * <b>Kein `#/new` mehr.</b> Der Neubau ist nicht mehr der Parallelbau neben
 * dem Altbestand — er ist die Plattform. Er liegt deshalb direkt hinter der
 * Raute. Die Raute selbst bleibt: GitHub Pages liefert für `/workspace` keine
 * Datei aus, weil es die Route nicht kennt; hinter der Raute bleibt es für den
 * Server ein Aufruf der Startseite.
 */

import { t, texts } from './core/i18n';

interface RouteDef {
  /**
   * Benennt dieser Teil einzelne Dinge?
   *
   * `false` heißt NICHT „hat keine Unterseiten", sondern „das nächste Segment
   * ist kein Name eines Dings". `#/workspace/groups` ist eine Ansicht des
   * Arbeitsplatzes und keine Gruppe namens `groups`.
   */
  readonly slugged: boolean;

  /** Muss bekannt sein, WER hier ist, bevor das erste Bild entsteht? */
  readonly needsIdentity: boolean;
}

/**
 * Die Teile. Bewusst eine feste Liste: ein Tippfehler wird zum
 * Übersetzungsfehler statt zu einer stillschweigend leeren Seite.
 *
 * Heute steht nur der Arbeitsplatz darin. Er ist das erste Stück des Neubaus,
 * und alles Weitere hängt an ihm — Organisationen, Gruppen, Ereignisse kommen
 * als eigene Teile dazu, wenn sie gebaut sind. Ein Register, das Adressen
 * enthält, die es noch nicht gibt, ist ein Register, dem man nicht glaubt.
 */
export const ROUTES = {
  /**
   * Der Arbeitsplatz — was DIESER Mensch hier zu tun hat.
   *
   * Es gibt nur einen: deinen. Ein Name dahinter wäre der Arbeitsplatz eines
   * anderen, und den gibt es nicht zu sehen.
   */
  workspace: { slugged: false, needsIdentity: true },

  /**
   * Ein individueller Platz — `#/seat/<token>/<key>`.
   *
   * <b>Ohne Konto</b>, und das ist der ganze Zweck: ein Firmkandidat ist
   * vierzehn und hat keines. Der Link IST der Ausweis.
   *
   * <b>Beide Teile stehen hinter der Raute.</b> Der Server einer statischen
   * Seite sieht davon nichts; in seinem Protokoll steht, dass jemand die
   * Startseite geholt hat. Der Browser schickt danach NUR das Token an den
   * Dienst — der Schlüssel bleibt hier und öffnet den Platz.
   */
  seat: { slugged: true, needsIdentity: false },

  /**
   * Eine bestätigte Nummer — `#/verify/<token>` (0030).
   *
   * <b>Ohne Konto, und mit genau einem Handgriff:</b> die Kanzlei schickt den
   * Link per SMS, der Mensch tippt darauf, und damit steht fest, dass er unter
   * dieser Nummer erreichbar war. Mehr beweist auch eine Code-SMS nicht — und
   * sie könnte der Dienst gar nicht schicken, weil er die Nummer nicht liest.
   *
   * <b>Hinter der Raute</b>, wie der Platz: der Server einer statischen Seite
   * sieht das Geheimnis nie.
   */
  verify: { slugged: true, needsIdentity: false },

  /**
   * Ein Link mit Zugang — `#/dolacz/<geheimnis>` (0065).
   *
   * <b>Mit Konto</b>: wer ihn einlöst, hängt seine Person an die Linkrolle.
   * Wer nicht angemeldet ist, bekommt zuerst die Anmeldung — die Adresse
   * bleibt stehen, und danach steht das Zaproszenie da.
   */
  dolacz: { slugged: true, needsIdentity: true },

  /**
   * Ein Baustein einer öffentlichen Seite als WIDGET — für fremde Seiten
   * (WordPress), in einem iframe: `#/widget/<baustein>/<pfad der seite>`.
   * Ohne Konto, ohne Kopfleiste; ein Klick führt auf recreatio.pl.
   */
  widget: { slugged: true, needsIdentity: false },

  /**
   * Ein Plik przez link (0117) — `#/plik/<geheimnis>`: eine Datei aus einer SMS,
   * ohne Konto. Das Geheimnis steht hinter der Raute; der Dienst bekommt nur die
   * Kennung, die aus ihm folgt, und nie den Schlüssel.
   */
  plik: { slugged: true, needsIdentity: false },

  /**
   * 0127 — Połącz z asystentem AI: . Hierher schickt ein Assistent
   * (ChatGPT) über OAuth; mit Konto — der Mensch wählt seine Links für den Assistenten.
   */
  'polacz-ai': { slugged: true, needsIdentity: true },

  /** 0174 — `#/pomoc/<secret>`: somebody asks me to help them back into their account if they forget the password. The secret stays behind the #. */
  pomoc: { slugged: true, needsIdentity: true },

  /**
   * 2026-12-10 — Plik dla asystenta AI: `#/ai-plik/<geheimnis>` (MCP `start_upload`). Ohne Konto: der Mensch schickt eine
   * grosse JSON-Datei, die `check_import` prüfen soll, aus seinem Browser (`aiAccess/AiUpload.tsx`).
   */
  'ai-plik': { slugged: true, needsIdentity: false },

  /*
   * 0130 — ZGŁOŚ: `#/zglos` (ein Adressfeld), `#/zglos/<art>/<kennung>` (eine
   * Sache) und `#/zglos/stan` (was aus einer Meldung wurde). Ohne Konto: melden
   * kann jeder, was er lesen kann; die Meldung geht an den Betreiber.
   */
  zglos: { slugged: true, needsIdentity: false },

  /*
   * 0137, 2026-12-29 — MY GROUPS: `#/moje?dostep=T` is where a personal link leads, the list of one's groups; `#/moje/<area>` is the entrance
   * of one group (`/terminy`, `/rozmowa`, `/nauka`, `/osoby` inside it). With or without an account (`groupspace/GroupSpace.tsx`).
   */
  moje: { slugged: false, needsIdentity: false },

  /*
   * 2026-12-02 (0146) — ZAWODY: `#/zawody?sesja=…&j=…&k=…&e=…` (der QR der Leinwand) oder `#/zawody` (den Code tippen).
   * Ohne Konto: wer mitmacht, ist das Geheimnis seines Geräts (`cogita/contest/ContestPlay.tsx`).
   */
  zawody: { slugged: false, needsIdentity: false },

  /*
   * 2026-12-27 (0161) — TOGETHER: `#/razem?sesja=…&j=…&k=…&e=…` (QR; `&screen=1` the big screen) or `#/razem` (the short code; in the tab that
   * leads one: the leader's page). Without an account (`library/liturgy/show/TogetherPage.tsx`).
   */
  razem: { slugged: false, needsIdentity: false },

  /* 2026-12-27 — A SONG FOR EVERYBODY WHO MAY READ IT: `#/piesn/<collection>/<recording>?glosy=…` (`library/voices/SongPage.tsx`), without an account. */
  piesn: { slugged: true, needsIdentity: false },

  /* 2026-12-27 (0164) — HOW THE MAP LOADS on people's devices: anonymous numbers, for everybody (`telemetry/TelemetryPage.tsx`). */
  telemetria: { slugged: false, needsIdentity: false },

  /* 2026-12-31 — THE LASTING ADDRESS OF A PASSAGE: `#/passage/<id>/<place>/<words>` (`library/passage/`), without an account. */
  passage: { slugged: true, needsIdentity: false }
} as const satisfies Readonly<Record<string, RouteDef>>;

export type Route = keyof typeof ROUTES;

/*
 * Bis 2026-10-16 stand hier `PAGES`: die Seiten, die der Neubau statt des
 * Altbestands ausliefern sollte — der Spiegel von `app.slug` im Browser, und
 * jede neue Seite kostete einen Bau. Mit dem Altbestand ist die Liste fort:
 * jedes Wort, das kein Teil ist, ist eine Seite, und ob es sie gibt, sagt das
 * Register. Damit kein Wurzelname einen Teil verdeckt, sperrt der Dienst die
 * Namen der Teile (`Slug.IsReserved`).
 */

/**
 * Der Name, unter dem die Plattform zu Hause ist.
 *
 * <b>Alles andere ist eine EIGENE Domain</b> — cogita.pl zum Beispiel, die eine
 * Seite zeigt, die auf recreatio.pl verwaltet wird. Dort gilt die Adresszeile
 * nicht: der Name selbst sagt, welche Seite gemeint ist, und den fragt der
 * Browser beim Dienst nach (`site.ts`).
 *
 * Steht hier und nicht in `site.ts`, weil `parsePath` und `App` es vor allem
 * anderen brauchen — und diese Datei bringt nichts mit.
 */
export const PRIMARY_HOST = 'recreatio.pl';

/**
 * Der eigene Name dieser Seite — oder `null`, wenn wir zu Hause sind.
 *
 * Die Entwicklung zählt nicht als fremd: dort läuft alles unter localhost, und
 * eine Adresszeile, die dann plötzlich nach einer Domain fragt, machte jeden
 * Entwicklungslauf zu einer Fehlersuche.
 */
export function foreignHost(): string | null {
  if (typeof window === 'undefined') return null;

  const host = window.location.hostname.toLowerCase();

  if (host === PRIMARY_HOST || host === `www.${PRIMARY_HOST}`) return null;
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return null;

  return host;
}

/** Der Teil zu einem Wort, oder `null`, wenn das Wort keiner ist. */
export function routeOf(word: string): Route | null {
  // `hasOwnProperty` und nicht `in`: sonst wäre `#/constructor` ein Teil.
  return Object.prototype.hasOwnProperty.call(ROUTES, word) ? (word as Route) : null;
}

/**
 * Ein individueller Platz, aus der Adresse gelesen.
 *
 * Zwei Teile, und sie tun Verschiedenes: `token` geht an den Dienst und sagt,
 * WELCHER Platz gemeint ist; `key` geht nie hinaus und öffnet ihn. Beide stehen
 * hinter der Raute — der Server einer statischen Seite sieht davon nichts.
 */
interface Seat {
  readonly token: string;
  /** `null`, wenn der Link ohne zweiten Teil ankam — dann bleibt der Inhalt zu. */
  readonly key: string | null;
}

export interface Address {
  readonly route: Route;
  /** Das einzelne Ding — `null`, wenn keines benannt ist. */
  readonly slug: string | null;
  /** Was danach kommt: `#/workspace/groups/schola` ergibt `['schola']`. */
  readonly tail: readonly string[];

  /**
   * Eine öffentliche Seite (`#/parish`), oder `null`.
   *
   * Steht hier etwas, ist `route` bedeutungslos: die Adresse gehört keinem Teil
   * des Arbeitsplatzes, sondern der Welt draussen.
   */
  readonly page: string | null;

  /**
   * Ein Platz — `#/lo13/portal/<token>/<key>` oder `#/seat/<token>/<key>`.
   *
   * Die erste Form gehört einer Seite: der Schüler liest die Adresse seiner
   * Schule und dahinter seinen Platz, und das ist die Ordnung, die er erwartet.
   * Die zweite bleibt für Plätze, die unter keiner Seite hängen.
   */
  readonly seat: Seat | null;
}

/**
 * `recreatio.pl` ohne alles.
 *
 * <b>Die Wurzel ist eine SEITE</b>, nicht der Arbeitsplatz: im Register steht
 * sie als leerer Pfad und zeigt als Alias auf `start`. Wer hier ankommt, ist
 * meistens ein Besucher — und der bekommt die Seite, nicht ein Anmeldeformular.
 */
const HOME: Address = { route: 'workspace', slug: null, tail: [], page: '', seat: null };

/**
 * Das Wort, hinter dem ein Platz beginnt.
 *
 * Es ist im Register gesperrt (`Slug.IsReserved`), damit niemand eine
 * Unterseite so nennt — sie verdeckte sonst jeden Schülerlink, und zwar
 * lautlos, denn beide Adressen sähen gleich aus.
 */
const PORTAL = 'portal';

/** Die Schlüssel hinter `?` in der Raute dieses Fensters (`?do=…&tekst=…`) — der Weg davor zählt nicht. */
export function hashQuery(): URLSearchParams {
  const hash = window.location.hash;
  const at = hash.indexOf('?');
  return new URLSearchParams(at < 0 ? '' : hash.slice(at + 1));
}

/** Die Adresse zerlegen. Nimmt die Raute mitsamt allem davor. */
export function parsePath(hash: string): Address {
  const marker = hash.indexOf('#');
  const afterHash = marker >= 0 ? hash.slice(marker + 1) : hash;

  // Alles ab `?` oder `&` gehört nicht mehr zum Pfad. Ein Geheimnis im
  // Fragment darf davon nichts abbekommen. 0086: ein Anker (`#/seite#zapisy`) auch nicht.
  const path = afterHash.split(/[?&#]/)[0];

  const segments: string[] = [];
  for (const raw of path.split('/')) {
    if (raw.length === 0) continue;
    try {
      segments.push(decodeURIComponent(raw));
    } catch {
      // Eine kaputte Kodierung ist kein Absturz — das Segment gilt roh.
      segments.push(raw);
    }
  }

  if (segments.length === 0) return HOME;

  const route = routeOf(segments[0]);

  /*
   * Was kein Teil ist, ist eine öffentliche Seite: `#/parish` ist keine Ansicht
   * des Arbeitsplatzes, und niemand muss dafür angemeldet sein. Der ganze Pfad
   * gehört ihr — `#/parish/proby` ist EINE Adresse und nicht eine Adresse mit
   * einem Anhängsel. Ob es sie gibt, sagt das Register; eine, die es nicht
   * gibt, sagt das selbst.
   */
  if (route === null) {
    /*
     * `lo13/portal/<token>/<key>` ist KEINE Unterseite von lo13, sondern der
     * Platz eines Menschen. Die Seite davor bleibt stehen — sie sagt ihm, wo er
     * ist —, aber geladen wird der Platz.
     */
    const at = segments.indexOf(PORTAL);

    if (at > 0) {
      return {
        route: 'workspace', slug: null, tail: [],
        page: segments.slice(0, at).join('/'),
        seat: { token: segments[at + 1] ?? '', key: segments[at + 2] ?? null }
      };
    }

    return { route: 'workspace', slug: null, tail: [], page: segments.join('/'), seat: null };
  }

  const rest = segments.slice(1);
  const slugged = ROUTES[route].slugged;

  return {
    route,
    slug: slugged ? (rest[0] ?? null) : null,
    tail: slugged ? rest.slice(1) : rest,
    page: null,

    /*
     * Die allgemeine Form, für Plätze ohne Seite darüber. Sie ergibt DENSELBEN
     * Befund wie die seitenlokale — damit die Anwendung genau eine Stelle hat,
     * an der sie einen Platz erkennt.
     */
    seat: route === 'seat' ? { token: rest[0] ?? '', key: rest[1] ?? null } : null
  };
}

/** Die Adresse eines Teils. */
export function path(route: Route, slug?: string | null, ...tail: readonly string[]): string {
  if (slug !== undefined && slug !== null && slug !== '' && !ROUTES[route].slugged) {
    throw new Error(t('app.routes.noSlug', { route, slug }));
  }

  const words = [route, slug ?? '', ...tail]
    .filter((word) => word.length > 0)
    .map(encodeURIComponent);

  return `#/${words.join('/')}`;
}

/**
 * Die Form eines Pfades im Register — dieselbe wie `ck_slug_path` und
 * `Slug.Shape()` im Dienst.
 *
 * Steht hier und nicht in einer Ansicht: zwei Fassungen derselben Prüfung laufen
 * auseinander, und die lockerere gewinnt dann still, bis die Datenbank ablehnt.
 */
export const PATH_SHAPE = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/;

/** Die Adresse einer öffentlichen Seite. */
export const pagePath = (path: string): string =>
  `#/${path.split('/').map(encodeURIComponent).join('/')}`;

/**
 * Der Pfad unter einer EIGENEN Domain — und zwar der lokale.
 *
 * <b>Unter cogita.pl heisst `cogita/kursy` schlicht `#/kursy`.</b> Welche
 * Wurzel dieser Name bedeutet, weiss nur das Register; der Browser schickt
 * deshalb bloss das Stück hinter der Raute mit und lässt den Dienst davorsetzen.
 *
 * Der Grund ist nicht Schönheit, sondern Haltbarkeit: schrieben die Verweise
 * einer Seite den ganzen Pfad, wäre derselbe Link auf recreatio.pl richtig und
 * auf cogita.pl falsch — eine Seite unter zwei Namen hätte zwei Sorten Links,
 * von denen immer eine bricht.
 *
 * `parsePath` taugt hier nicht: dort ist das erste Wort ein Teil oder eine
 * Seite, hier ist es der Anfang eines lokalen Pfades.
 */
export function localPath(hash: string): string {
  const marker = hash.indexOf('#');
  const afterHash = marker >= 0 ? hash.slice(marker + 1) : hash;

  // Alles ab `?` oder `&` gehört nicht mehr zum Pfad.
  return afterHash.split(/[?&]/)[0]
    .split('/')
    .filter((raw) => raw.length > 0)
    .map((raw) => {
      try { return decodeURIComponent(raw); } catch { return raw; }
    })
    .join('/');
}

/** Muss vor dem ersten Bild bekannt sein, wer hier ist? */
export function needsIdentity(address: Address): boolean {
  // Eine öffentliche Seite wartet auf niemanden: sie wird ohne Konto
  // ausgeliefert, und ein Anmeldeformular davor wäre schlicht falsch.
  if (address.page !== null) return false;

  return ROUTES[address.route].needsIdentity;
}

/* -- Die Ansichten des Arbeitsplatzes ---------------------------------------
 *
 * Eine Kachel, die sich öffnet, ist eine ADRESSE und kein Zustand im Speicher:
 * `#/workspace/pages` lässt sich verschicken, neu laden und mit dem Zurück-Pfeil
 * des Browsers verlassen. Als `useState` wäre der Zurück-Pfeil des Browsers die
 * Abmeldung — er verliesse den Arbeitsplatz statt die Kachel.
 *
 * Der Pfeil in der Ansicht führt deshalb auf `#/workspace` und nicht auf
 * `history.back()`: wer über einen Link hereinkommt, hat kein Zurück.
 */
export const VIEWS = texts({
  /*
   * Die Bereiche stehen VOR dem Kalender, weil sie unter ihm liegen: ein
   * Kalender gehört einem Bereich, und ein Bereich ist ein benannter Schlüssel
   * mit seinen Epochen — kein Anhängsel einer Organisation. Wer den Kalender
   * zuerst sucht, findet hier, woran er hängt.
   */
  areas: 'app.view.areas',

  /*
   * 2026-12-25 (Paket 6) — OSOBY: die Menschen dieses Kontos in einer Liste (`people/PeopleView.tsx`);
   * `people/<eintrag>` öffnet sein Fenster (Strg K führt dorthin).
   */
  people: 'app.view.people',

  /*
   * 0137 — WSPÓLNOTY: ein Baum von Bereichen mit Positionen und Personen, geführt eingerichtet
   * (`communities/`). Über den Bereichen, nicht statt ihrer: jede Einheit IST ein Bereich.
   */
  wspolnoty: 'app.view.wspolnoty',

  /*
   * 0054 — DER EIGENE KALENDER: alles, was ich sehe, und meine eigenen
   * Termine. Die Messen mit ihren Intentionen haben ihre eigene Kanzlei
   * (`masses`) — dort tippt man Zettel ab, hier plant man seinen Tag.
   */
  calendar: 'app.view.calendar',
  tasks: 'app.view.tasks',
  masses: 'app.view.masses',

  /*
   * Was man sich für eine Zeit nehmen kann (0039) — das Treffen mit dem
   * Priester und das Haus in Hortus Dei. Neben dem Kalender, weil ihre
   * Angebote dort stehen; nicht in ihm, weil hier Menschen etwas halten und
   * dort nur Zeiten stehen.
   */
  bookings: 'app.view.bookings',
  chat: 'app.view.chat',

  /*
   * 2026-10-17 — DAS TELEFON (Ausgabe „sms" der App, `phone/`): die SMS neben
   * den Rozmowy und nicht in ihnen, und das eigene Adressbuch. Im Menü nur,
   * wo es das Telefon gibt (oder gab: dann im Browser das Archiv).
   */
  sms: 'app.view.sms',
  contacts: 'app.view.contacts',
  /* 2026-10-18 — LAMPY (`lamps/`): Sygnały per Bluetooth LE vom Telefon, und vom Pilot lernen. */
  lamps: 'app.view.lamps',

  /*
   * 2026-10-16 — FORMULARZE: ein Ort für Formulare, ihre Zgłoszenia und
   * Menschen. Vorher lagen sie unter „Moduły" (`modules/form/<id>`) — der
   * Name eines Bausteins, nicht dessen, was man dort tut. Die alte Adresse
   * führt hierher (`Workspace.tsx`); „Moduły" bleibt für alle Arten (Ustawienia).
   */
  forms: 'app.view.forms',

  /*
   * 0064 — DIE BIBLIOTHEK: seit 2026-10-23 nur Quellen — Werke, Zitate,
   * Personen. Vor den Bausteinen, weil Seiten aus ihr zeigen
   * (Zitatsammlung) — und weil Skryptorium und Cogita auf ihr aufbauen.
   */
  library: 'app.view.library',

  /*
   * 2026-10-23 (0124) — DAS SKRYPTORIUM: die eigenen Texte, ihre
   * Wygłoszenia, Projekte und Rodzaje tekstów. Zwischen Bibliothek und
   * Nauka: es zitiert aus der einen und verweist auf die andere.
   */
  scriptorium: 'app.view.scriptorium',

  /*
   * 2026-12-25 (0160) — DAS CANTORIUM: das Aufnahmestudio für gesungene Stimmen —
   * Sitzungen zu einem Stück, Spuren, Takes, Vorschläge, Mischung. Neben dem
   * Skryptorium, aus dessen Partituren es aufnimmt (`documentation/CANTORIUM.md`).
   */
  cantorium: 'app.view.cantorium',

  /*
   * 2026-10-24 — WIEDZA: die Bazy wiedzy zum Sammeln, Ordnen, Verbinden und
   * Erkunden (`knowledge/<baza>/wpisy|dodaj|schematy`) — ohne je etwas lernen
   * zu müssen. Dieselben Bazy wie in der Nauka (`cogita/parts.ts`).
   */
  knowledge: 'app.view.knowledge',

  /*
   * 0109 — NAUKA: was jetzt dran ist, Sitzungen, das Lernen ohne Netz — und
   * 0110 die Bazy wiedzy selbst (`learn/<baza>/<reiter>`): neben der
   * Bibliothek, nicht in ihr. Sie verweisen auf Bibliotheken und andere Bazy
   * wiedzy, auch in anderen Bereichen. 2026-10-24: hier nur noch das Lernen —
   * die Einträge und Schematy stehen in der Wiedza.
   */
  learn: 'app.view.learn',

  /*
   * ORBIS (documentation/orbis/ORBIS-ORDER.md): worlds for learning, the fifth part of Cogita.
   */
  orbis: 'app.view.orbis',

  /*
   * 2026-11-22 — EINE KLASSE (`klasa/<klasse>/<baza>`): hierher führt ihr QR-Code — beitreten (mit Konto, ohne Konto) und
   * lernen. Auch ohne Anmeldung (`App.tsx`): der Code ist der Weg hinein.
   */
  klasa: 'app.view.klasa',

  /*
   * 0071 — DIE KARTOTEKA: Adressen eines Gebiets (der Pfarrei), die Familien
   * darin und die Kolęda Jahr für Jahr. Die Adressen in Teilen, die Familien
   * versiegelt.
   */
  registry: 'app.view.registry',
  /*
   * Bausteine stehen VOR den Seiten, weil sie unter ihnen liegen: eine
   * Seite zeigt Bausteine, sie besitzt sie nicht (0036). Wer den Bogen
   * sucht, findet hier das Ding — nicht die Stelle, an der es zufaellig
   * haengt.
   */
  modules: 'app.view.modules',
  pages: 'app.view.pages',
  addresses: 'app.view.addresses',
  roles: 'app.view.roles',

  /*
   * Das Konto selbst — und die eine Entscheidung, die daran hängt: wie lange
   * der Schlüssel lebt. Sie steht NICHT bei „Obszary": dort geht es um
   * Schlüssel, die Inhalte öffnen, hier um den, der das Konto öffnet.
   */
  account: 'app.view.account',

  /*
   * 0129–0131 — SPRAWY: was ein Mensch entscheiden muss und nicht übersehen
   * darf — gemeldete Inhalte (der Betreiber), eigene Inhalte, die nach einer
   * Meldung gesperrt sind (mit Widerspruch), Bitten um einen Platz in einer Liste
   * von Wydarzenia. Was den Administrator danych betrifft, entscheidet sich in den
   * Ustawienia des Bereichs; hier steht, wohin.
   */
  sprawy: 'app.view.sprawy',

  /*
   * THE ONE IMPORT PAGE (documentation/orbis/ORBIS-ORDER.md §7, `importPage/`): `#/workspace/import`. Not in the menu; reached by
   * Ctrl K, from "More" on the start page of every part and from a refused document.
   */
  import: 'importPage.title',

  /*
   * 0094 — EIN WIDOK: die Seite des Warsztat, wie ein Widok sie beschreibt
   * (`#/workspace/widok/<kennung>`). Ohne Kennung der zuletzt offene.
   */
  widok: 'app.view.widok'
});

export type View = keyof typeof VIEWS;

/**
 * Wo im Arbeitsplatz wir stehen.
 *
 * <b>`trail` ist der Weg INNERHALB einer Ansicht</b> — der geöffnete Bereich,
 * die geöffnete Seite. Er steht in der ADRESSE und nicht im Speicher, aus
 * demselben Grund wie die Ansicht selbst: ein Bereich, den man aufgeschlagen
 * hat, lässt sich so verschicken und neu laden, und der Zurück-Pfeil des
 * Browsers schliesst ihn, statt den Arbeitsplatz zu verlassen.
 *
 * <b>Er wird hier NICHT gedeutet.</b> Was seine Segmente bedeuten, weiss nur
 * die Ansicht: für „Obszary" ist es eine Kennung, für „Strony" ein Pfad im
 * Register. Das Register der Adressen ist nicht der Ort, an dem das
 * entschieden wird.
 */
export type Spot =
  | { readonly kind: 'tiles' }
  | { readonly kind: 'view'; readonly view: View; readonly trail: readonly string[] }
  | { readonly kind: 'stray'; readonly word: string };

export function spotOf(address: Address): Spot {
  const first = address.tail[0];
  if (first === undefined) return { kind: 'tiles' };
  if (first === UMBRELLA) return umbrellaSpot(address.tail.slice(1));

  // `hasOwnProperty` und nicht `in`: sonst wäre `#/workspace/constructor` eine Ansicht.
  return Object.prototype.hasOwnProperty.call(VIEWS, first)
    ? { kind: 'view', view: first as View, trail: address.tail.slice(1) }
    : { kind: 'stray', word: first };
}

/**
 * Die Adresse einer Ansicht — und, wenn etwas darin offen ist, von WAS.
 *
 * `viewPath('areas')` ist die Liste, `viewPath('areas', id)` ein einzelner
 * Bereich. Beides sind Adressen, und damit lässt sich beides verschicken.
 */
export const viewPath = (view: View, ...trail: readonly string[]): string =>
  path('workspace', null, view, ...trail.filter((one) => one !== ''));

/* -- Cogita and its five parts -------------------------------------------- */

/**
 * The parts of Cogita and their second address, `#/workspace/cogita/<part>/…`. The view ids stay (they are stored in
 * links, settings and QR codes); this is a second name for the same place. `viewPath` keeps building the old form —
 * only the navigation (menu, the way above, Ctrl K, the start page) builds the new one, with `partPath`.
 */
const UMBRELLA = 'cogita';
export const PART_STEPS: Partial<Record<View, readonly string[]>> = {
  library: ['bibliotheca'],
  knowledge: ['lexicon'],
  learn: ['lexicon', 'earlier'],
  orbis: ['orbis'],
  scriptorium: ['scriptorium'],
  cantorium: ['cantorium']
};

/** Is this view one of the parts of Cogita? */
export const isPart = (view: View): boolean => PART_STEPS[view] !== undefined;

/** The new form of an address of a part; any other view keeps its own. */
export const partPath = (view: View, ...trail: readonly string[]): string => {
  const steps = PART_STEPS[view];
  return steps === undefined ? viewPath(view, ...trail) : path('workspace', null, UMBRELLA, ...steps, ...trail.filter((one) => one !== ''));
};

/** `cogita/…` as the view it names; `cogita` alone or a part nobody knows is the start of the workspace. */
function umbrellaSpot(rest: readonly string[]): Spot {
  /* The longest match first: `lexicon/earlier` before `lexicon`. */
  const found = (Object.entries(PART_STEPS) as [View, readonly string[]][])
    .filter(([, steps]) => steps.every((step, at) => rest[at] === step))
    .sort((a, b) => b[1].length - a[1].length)[0];
  return found === undefined ? { kind: 'tiles' } : { kind: 'view', view: found[0], trail: rest.slice(found[1].length) };
}

/**
 * The earlier worlds read their own address from the address bar (the kept camera of a map, `cogita/worlds/cameraKept.ts`),
 * so `cogita/lexicon/earlier/…` is put back into the form they know before anything reads it. `null`: nothing to change.
 */
export function canonicalHash(hash: string): string | null {
  const found = /^#\/?workspace\/cogita\/lexicon\/earlier(?=$|[/?&#])/.exec(hash);
  return found === null ? null : `#/workspace/learn${hash.slice(found[0].length)}`;
}

/**
 * DIE WURZEL IM ARBEITSPLATZ — `recreatio.pl` selbst.
 *
 * Im Register heisst sie nichts (der leere Pfad), und genau deshalb hatte sie
 * hier keine Adresse: `viewPath('pages', '')` ist die Seitenliste, und „Edytuj
 * stronę" an der Zeile „recreatio.pl" führte zurück auf die Liste. Ein Schritt
 * `~` steht für sie — in einem Pfad des Registers kann er nie vorkommen.
 */
export const ROOT_STEP = '~';

/** Die Schritte zur Bearbeitung einer Seite: `viewPath('pages', ...pageSteps(path))` — auch für die Wurzel. */
export const pageSteps = (pagePath: string): readonly string[] =>
  pagePath === '' ? [ROOT_STEP] : pagePath.split('/');

/**
 * Ein Formular gleich auf seiner LISTE aufschlagen: `viewPath('modules',
 * 'form', id, PEOPLE_TAB)`. Der Zusatz gilt einmal — die Bausteinansicht nimmt
 * ihn und schreibt die Adresse wieder ohne ihn hin.
 */
export const PEOPLE_TAB = 'osoby';

/**
 * 0103 — WOHIN EINE MELDUNG ÜBER NEUE MENSCHEN FÜHRT: zu DEM Formular, in das
 * eingesandt wurde — auch zu einem Unterformular, nicht zu seinem
 * Hauptformular —, gleich auf seiner Liste (nicht auf dem Reiter, der zuletzt
 * offen war). Die Glocke, der Widok obszaru, die Liste der Formulare und die
 * Meldungen des Telefons nehmen alle diese Adresse.
 */
export const formNewsPath = (moduleId: string): string => formPath(moduleId, PEOPLE_TAB);

/** Die Adresse der Kacheln — das Ziel jedes Zurück-Pfeils. */
export const tilesPath = (): string => path('workspace');

/**
 * EINE ADRESSE JE DING (2026-10-16) — ein Formular wohnt unter `forms`, jeder
 * andere Baustein unter `modules/<art>`. Wer eine Adresse baut, nimmt diese
 * drei; `viewPath('modules', 'form', …)` gibt es nicht mehr.
 */
export const formsPath = (...trail: readonly string[]): string => viewPath('forms', ...trail);
export const formPath = (moduleId: string, ...trail: readonly string[]): string => viewPath('forms', moduleId, ...trail);
export const modulePath = (kind: string, moduleId?: string, ...trail: readonly string[]): string =>
  kind === 'form'
    ? (moduleId === undefined ? formsPath() : formPath(moduleId, ...trail))
    : viewPath('modules', kind, ...(moduleId === undefined ? [] : [moduleId]), ...trail);

