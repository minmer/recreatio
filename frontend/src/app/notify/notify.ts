/**
 * POWIADOMIENIA (0067) — was neu ist, für die ganze App, ohne den Akku
 * leerzusaugen.
 *
 * <b>Eine Frage für alles.</b> `/workspace/notifications` liefert in einem
 * Rutsch die Zahlen: ungelesene Nachrichten, neue Anmeldungen, eingelöste
 * Links, offene Aufgaben. Keine Inhalte — die liegen versiegelt.
 *
 * <b>Wie oft gefragt wird</b> (das Wichtigste an dieser Datei):
 *
 * <code>
 *   sichtbar                 alle 60 s (der Dienst darf auf 120 s strecken, wenn nichts offen ist)
 *   im Hintergrund           alle 5 min (der Browser drosselt ohnehin)
 *   Akku unter 20 %, ohne Strom   dreimal so selten
 *   ohne Netz                gar nicht — es geht weiter, sobald es wieder da ist
 *   nach einem Fehler        doppelt so lange, bis höchstens 15 min
 *   zurück in den Vordergrund  sofort, wenn die letzte Frage älter als 30 s ist
 *   der Wecker klingelt (0075)  sofort (App vorn, mit Firebase gebaut)
 * </code>
 *
 * <b>Mehrere Tabs fragen nicht mehrfach</b>: wer gefragt hat, sagt es den
 * anderen (BroadcastChannel), und die stellen ihre Uhr zurück.
 *
 * <b>Die App geschlossen</b>: dort fragt der Arbeiter des Systems
 * (`platform.background`, höchstens alle 15 min, nur mit Netz und genug Akku),
 * und Erinnerungen an Aufgaben liegen im Wecker des Systems (`notices.plan`).
 * Mit Firebase (0075) weckt der Dienst die App sofort — dann meldet sich das
 * Telefon gleich, nicht erst beim nächsten Takt.
 *
 * <b>Gemeldet wird auch, wenn die Seite vorn ist</b> (0075) — nur nicht die
 * Rozmowa, die gerade offen ist. In der App als Meldung des Systems, im
 * Browser als Hinweis auf der Seite (`onToast`).
 *
 * <b>„Przejrzane" gilt für das KONTO</b> (0090), nicht für den Browser: die
 * Marke liegt beim Dienst (`markSeen`, `markFormSeen`, `markLinksSeen`).
 * Was ein Gerät als gesehen meldet, ist auf allen anderen auch nicht mehr neu
 * — und was niemand gesehen hat, bleibt neu, statt nach drei Tagen zu
 * verschwinden.
 */

import { forgetOnLeaving } from '../core/leaving';
import { API, call, keepsKey, type Who } from '../core/session';
import { background, native, notices } from '../core/platform';
import type { ReminderNotice } from './notifyRich';
import { formNewsPath, viewPath, formsPath } from '../routes';
import { toBase64Url } from '../core/crypto';
import { openDigest } from './digestNames';
import { clearStuck, keepStuck } from './waitingKeys';
import { t } from '../core/i18n';

/*
 * 2026-10-17 — DER REICHE TEIL (Inhalte öffnen, Schlüssel übergeben) erst, wenn
 * er gebraucht wird: eine öffentliche Seite, die nur „3 nowe" an einer Rozmowa
 * zeigt, lud ihn mit (90 kB).
 */
const rich = () => import('./notifyRich');

export interface DigestChat {
  readonly chatId: string;
  readonly areaName: string;
  readonly kind: string;
  readonly unread: number;
  readonly lastMessageAt: string | null;
  /** 0097 — geöffnet von `openDigest`: der Name liegt versiegelt unter dem Schlüssel des Bereichs des Platzes. */
  readonly seatName: string | null;
  readonly seatId?: string | null;
  readonly seatNameSealed?: string | null;
  readonly seatNameEpoch?: number | null;
  readonly seatAreaId?: string | null;
  readonly quiet: boolean;
  /** 0094 — zu welchem Bereich. */
  readonly areaId: string;
}

export interface DigestForm {
  readonly moduleId: string;
  /** 0097 — geöffnet von `openDigest` (versiegelt unter dem Schlüssel seines Bereichs); ohne Schlüssel „Formularz". */
  readonly name: string;
  readonly nameSealed?: string | null;
  readonly nameEpoch?: number | null;
  readonly count: number;
  readonly lastAt: string;
  /** 0090 — seit wann hier neu gilt (die Marke des Formulars, sonst die allgemeine). */
  readonly since: string;
  /** 0094 — zu welchem Bereich. */
  readonly areaId: string | null;
  /** The group's form for asking to be let in (`groupspace/askKey.ts`): the way leads to the entrance, where one lets in. */
  readonly ask?: boolean;
}

/** 0094 — etwas, das auf die Kanzlei wartet: je Ding (Zasób, Formular) wie viel. */
export interface DigestWaiting {
  readonly count: number;
  readonly list: readonly {
    readonly id?: string; readonly resourceId?: string; readonly moduleId?: string; readonly name: string; readonly areaId: string | null; readonly count: number;
    /** 0097 — ein Formular: sein Name versiegelt (`openDigest` öffnet ihn). */
    readonly nameSealed?: string | null; readonly nameEpoch?: number | null;
  }[];
}

export interface Digest {
  readonly now: string;
  readonly since: string;
  /** 0090 — seit wann Links als neu gelten. */
  readonly linksSince: string;
  readonly total: number;
  readonly chats: {
    readonly unread: number; readonly loud: number; readonly list: readonly DigestChat[]; /** 0076 */ readonly newestAt?: string | null;
    /** 0081 — Rozmowy, in denen ein Mensch mit Link auf seinen Schlüssel wartet. */
    readonly waiting?: readonly string[];
  };
  readonly registrations: { readonly count: number; readonly list: readonly DigestForm[] };
  readonly links: number;
  readonly tasks: number;
  /** 0091 — Formulare, deren Menschen auf den Schlüssel ihrer Rolle warten. */
  readonly roles: { readonly waiting: readonly string[] };
  /** 0120 — virtuelle Bereiche, deren Obszary osób fehlen oder hinter der Regel sind (ein Dienst von vorher schickt es nicht). */
  readonly virtual?: { readonly waiting: readonly string[] };
  /** 2026-10-22 — Bereiche, deren Mitgliedschaften erneuert werden wollen (Area.Renew.cs). */
  readonly renewals?: { readonly waiting: readonly string[] };
  /** 0094 — Reservierungen, die auf ein Ja der Kanzlei warten. */
  readonly bookings: DigestWaiting;
  /** 0094 — Schritte der Kanzlei nach ihrer Frist. */
  readonly steps: DigestWaiting;
  /** 0109 — Powtórka czeka: je Bibliothek, wie viele Karten jetzt dran sind. */
  readonly learn: { readonly count: number; readonly list: readonly { readonly libraryId: string; readonly count: number; readonly dueAt: string }[] };
  /** 0129–0131 — Sprawy do decyzji (ein Dienst von vorher schickt es nicht). */
  readonly duties?: Duties;
  /** 0132 — Einträge von aussen (Anmeldungen …), die auf die Kanzlei warten — je Kalender, in dem dieses Konto schreibt. */
  readonly records?: { readonly count: number; readonly list: readonly { readonly calendarId: string; readonly title: string; readonly areaId: string; readonly count: number }[] };
  /** 0132 — Kalender mit Plänen, deren angelegte Termine bald enden (das letzte geplante Datum). */
  readonly plans?: { readonly list: readonly { readonly calendarId: string; readonly title: string; readonly areaId: string; readonly until: string }[] };
  readonly nextPollSeconds: number;
}

/** 0129–0131 — was ein Mensch entscheiden oder wissen muss (`Notify.Duties.cs`). */
export interface Duties {
  /** Was zählt: Bitten, Angebote, Meldungen, Bitten um einen Platz in einer Liste. */
  readonly count: number;
  readonly controllers: {
    /** Bitten an Administratoren mit Heimat in meinen Bereichen. */
    readonly asks: readonly { readonly attachmentId: string; readonly areaName: string | null; readonly controllerName: string; readonly homeAreaId: string }[];
    /** Angebote an Bereiche, die ich führe. */
    readonly offers: readonly { readonly attachmentId: string; readonly areaId: string; readonly areaName: string | null; readonly controllerName: string }[];
    /** Was aus meinen Bitten und Angeboten wurde. */
    readonly decided: readonly { readonly attachmentId: string; readonly areaId: string; readonly areaName: string | null; readonly controllerName: string; readonly state: 'live' | 'refused' }[];
    /** Bereiche, die ich führe und für die seit Kurzem niemand mehr geradesteht. */
    readonly nobody: readonly { readonly areaId: string; readonly areaName: string }[];
    /** Administratoren mit Heimat bei mir, denen etwas fehlt. */
    readonly missing: readonly { readonly controllerId: string; readonly name: string; readonly homeAreaId: string; readonly terms: boolean; readonly confirmed: boolean; readonly complete: boolean }[];
    /** Öffentliche Seiten, die ich führe und für die kein Bereich geradesteht. */
    readonly pages?: readonly { readonly path: string }[];
  };
  /** 0171 — places somebody took this account away from, and until when it can come back (`seats/ComeBack.tsx`; a service from before does not send it). */
  readonly takenAway?: readonly { readonly seatId: string; readonly areaName: string; readonly until: string }[];
  /** 0171 — whoever leads made a new link for a place this account is connected to (R36). */
  readonly leaderLinks?: readonly { readonly seatId: string; readonly areaName: string; readonly at: string }[];
  /** … somebody with an old link says that the place is theirs. */
  readonly claims?: readonly { readonly seatId: string; readonly areaName: string; readonly at: string }[];
  /** Der Betreiber: neue Meldungen und Widersprüche. */
  readonly reports: { readonly count: number; readonly isOperator: boolean; /** 0170 — of them "a child may be in danger" (an older service does not send it). */ readonly danger?: number };
  /** The operator: how many places the check of the signed record found (a service from before does not send it). */
  readonly record?: number;
  /** Was von mir nach einer Meldung gesperrt ist. */
  readonly takedowns: readonly {
    readonly id: string; readonly itemKind: string; readonly itemId: string; readonly state: 'blocked' | 'deleted'; readonly reason: string;
    readonly since: string; readonly path: string | null; readonly objectedAt: string | null; readonly objectUntil: string; readonly reportId: string;
  }[];
  /** Bitten um einen Platz in einer Liste, über die ich entscheide. */
  readonly listings: readonly { readonly areaId: string; readonly moduleId: string; readonly name: string; readonly path: string | null; readonly catalogue: boolean }[];
}

/* -- Einstellungen (je Gerät) ------------------------------------------------ */

export interface NotifySettings {
  /** Was sich auf dem Gerät melden darf (in der Glocke steht immer alles). */
  readonly chats: boolean;
  readonly forms: boolean;
  readonly links: boolean;
  /** Erinnerungen an Aufgaben (am Anfang/in der Mitte/pod koniec, wie an der Aufgabe eingestellt). */
  readonly reminders: boolean;
  /** Nur in der App: wie oft im Hintergrund nachgesehen wird (0 = nie). */
  readonly backgroundMinutes: 0 | 15 | 30 | 60 | 180;
  /**
   * 0076 — nur in der App: der INHALT in der Meldung (wer schreibt, was, ein
   * Antwortfeld; Namen aus Anmeldungen; Titel der Aufgaben). Geöffnet wird auf
   * diesem Telefon; Firebase sieht davon nichts. Aus: nur Zahlen, wie bisher.
   */
  readonly contents: boolean;
}

export const DEFAULT_SETTINGS: NotifySettings = {
  chats: true, forms: true, links: true, reminders: true, backgroundMinutes: 15, contents: true
};

const SETTINGS_SLOT = 'recreatio:notify:settings';
const DEVICE_SLOT = 'recreatio:notify:device';

export function loadSettings(): NotifySettings {
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_SLOT) ?? 'null') as Partial<NotifySettings> | null;
    return { ...DEFAULT_SETTINGS, ...(raw ?? {}) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(next: NotifySettings): void {
  try { localStorage.setItem(SETTINGS_SLOT, JSON.stringify(next)); } catch { /* privat: dann nur für diesen Tab */ }
  store.settings = next;
  emit();
}

/** Seit wann „neu" gilt — wie der Dienst es zuletzt sagte (die Marke des Kontos, 0090), sonst drei Tage. */
function seenSince(): string {
  return store.digest?.since ?? new Date(Date.now() - 3 * 86400_000).toISOString();
}

/** Die Frage nach den Zahlen: neu ist, was das KONTO nicht gesehen hat (0090). */
export const DIGEST_PATH = '/workspace/notifications';

/* -- Wie lange bis zur nächsten Frage ------------------------------------------ */

export interface PaceInput {
  readonly visible: boolean;
  readonly online: boolean;
  readonly lowBattery: boolean;
  readonly failures: number;
  /** Der Rat des Dienstes (60 oder 120 s). */
  readonly hint: number | null;
}

/**
 * DIE TAKTUNG — rein, damit sie sich prüfen lässt (`app-platform-check.mjs`).
 * `null`: gar nicht fragen (ohne Netz; es geht beim nächsten `online` weiter).
 */
export function nextDelay(pace: PaceInput): number | null {
  if (!pace.online) return null;
  let seconds = pace.visible ? Math.max(60, Math.min(pace.hint ?? 60, 300)) : 300;
  if (pace.lowBattery) seconds *= 3;
  if (pace.failures > 0) seconds = Math.min(900, seconds * 2 ** Math.min(pace.failures, 4));
  return Math.min(seconds, 900) * 1000;
}

/* -- Der gemeinsame Stand ------------------------------------------------------ */

interface Store {
  digest: Digest | null;
  settings: NotifySettings;
  lastAt: number;
  failures: number;
}

const store: Store = { digest: null, settings: loadSettings(), lastAt: 0, failures: 0 };
const listeners = new Set<() => void>();

/* Ein Bild je Änderung — `useSyncExternalStore` will dasselbe Objekt, solange sich nichts geändert hat. */
let snapshot: { digest: Digest | null; settings: NotifySettings } = { digest: store.digest, settings: store.settings };
const emit = () => {
  snapshot = { digest: store.digest, settings: store.settings };
  for (const fn of listeners) fn();
};

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export const current = (): { digest: Digest | null; settings: NotifySettings } => snapshot;

/* -- Der Takt ------------------------------------------------------------------ */

let timer: number | null = null;
let running = false;
let lowBattery = false;
const channel: BroadcastChannel | null = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('recreatio-notify');

/** Was zuletzt gemeldet wurde — damit nur NEUES klingelt. `null`: noch nichts (der erste Stand ist Altes). */
let told: Told | null = null;

/** 0075 — weckt Firebase dieses Telefon? Dann meldet bei verdeckter Seite der Wecker, nicht die Seite (sonst doppelt). */
let pushActive = false;

/** 0076 — wer angemeldet ist: damit öffnet die Seite den Inhalt der Meldungen (App, vorn). */
let richWho: Who | null = null;

const visible = () => typeof document === 'undefined' || document.visibilityState === 'visible';

function schedule(): void {
  if (timer !== null) { window.clearTimeout(timer); timer = null; }
  if (!running) return;
  const delay = nextDelay({
    visible: visible(), online: navigator.onLine, lowBattery, failures: store.failures,
    hint: store.digest?.nextPollSeconds ?? null
  });
  if (delay === null) return;
  timer = window.setTimeout(() => void refresh(), delay);
}

/** Jetzt fragen — und danach den Takt neu stellen. */
export async function refresh(): Promise<void> {
  if (!running) return;
  try {
    /* 0097 — die Namen kommen versiegelt; geöffnet wird hier, auf dem Gerät. */
    const digest = await openDigest(await call<Digest>(DIGEST_PATH));
    store.failures = 0;
    accept(digest, true);
  } catch {
    store.failures += 1;
  } finally {
    schedule();
  }
}

function accept(digest: Digest, mine: boolean): void {
  store.digest = digest;
  store.lastAt = Date.now();
  emit();
  if (mine) {
    channel?.postMessage({ digest });
    handOverKeys(digest);
    ring(digest);
    void background.seen({
      unread: digest.chats.loud, forms: digest.registrations.count, links: digest.links, since: digest.since,
      /* 0090 — welche Formulare noch Neues haben: die Meldungen der übrigen nimmt das Telefon weg (auch, was anderswo gesehen wurde). */
      formIds: digest.registrations.list.map((f) => f.moduleId),
      /* 0076 — welche Rozmowy noch Ungelesenes haben: die Meldungen der übrigen nimmt das Telefon weg. */
      chats: digest.chats.list.filter((c) => !c.quiet && c.unread > 0).map((c) => c.chatId)
    });
  } else if (told !== null) {
    /* Der andere Tab hat schon gemeldet — dasselbe klingelt hier nicht noch einmal. */
    told = toldOf(digest);
  }
}

/*
 * 0081 — DEN SCHLÜSSEL WEITERGEBEN, wo jemand mit Link wartet: nur der Tab, der
 * gefragt hat, und einer nach dem anderen.
 */
let handing = false;
function handOverKeys(digest: Digest): void {
  const waiting = digest.chats.waiting ?? [];
  const roles = digest.roles?.waiting ?? [];
  const areas = digest.virtual?.waiting ?? [];
  const renewals = digest.renewals?.waiting ?? [];
  /* What nobody waits for any more is not said any more. */
  keepStuck('chat:', waiting);
  keepStuck('role:', roles);
  if (waiting.length === 0 && roles.length === 0) clearStuck('locked');
  if ((waiting.length === 0 && roles.length === 0 && areas.length === 0 && renewals.length === 0) || richWho === null || handing) return;
  handing = true;
  const who = richWho;
  /* 0091 — und die Schlüssel der Rollen an die Menschen der Formulare, die darauf warten; 0120 — und ihre Obszary osób. */
  void rich()
    .then(async (r) => {
      await r.handOverWaiting(who, waiting).catch(() => 0);
      await r.handOverRoleWaiting(who, roles).catch(() => 0);
      await r.applyVirtualWaiting(who, areas).catch(() => 0);
      /* 2026-10-22 — und die Mitgliedschaften, die ein Jahr alt sind, neu unterschreiben. */
      await r.renewWaiting(who, renewals).catch(() => 0);
    })
    .catch(() => undefined)
    /* What could not be handed over is said in the alerts (`waitingKeys.ts`): they are drawn again. */
    .finally(() => { handing = false; emit(); });
}

/** Where due repetitions lead: the one base that has them, or the overview that lists them. */
export const learnPath = (list: Digest['learn']['list'] | undefined): string =>
  (list?.length === 1 ? viewPath('learn', list[0]!.libraryId, 'nauka') : viewPath('learn'));

/* -- Was klingelt ---------------------------------------------------------------- */

/** Was zuletzt gemeldet wurde: je Rozmowa die Zahl der Ungelesenen, dazu Anmeldungen und Links. */
export interface Told {
  readonly chats: Readonly<Record<string, number>>;
  readonly forms: number;
  readonly links: number;
}

export const toldOf = (digest: Digest): Told => ({
  chats: Object.fromEntries(digest.chats.list.map((c) => [c.chatId, c.unread])),
  forms: digest.registrations.count,
  links: digest.links
});

export interface Ringing {
  /** Rozmowy mit neuen Nachrichten — die neueste zuerst. */
  readonly chats: readonly DigestChat[];
  readonly forms: boolean;
  readonly links: boolean;
}

/**
 * WAS KLINGELT — rein, damit es sich prüfen lässt (`app-platform-check.mjs`).
 *
 * Neu ist, was über dem zuletzt Gemeldeten liegt, und zwar JE ROZMOWA: wer
 * eine Rozmowa liest, während in einer anderen etwas ankommt, dem sinkt die
 * Summe — die neue Nachricht klingelt trotzdem. Nie: beim ersten Stand (das
 * ist Altes), in stummen Rozmowy, in der Rozmowa, die gerade offen ist.
 */
export function whatRings(before: Told | null, digest: Digest, settings: NotifySettings, openChat: string | null): Ringing {
  if (before === null) return { chats: [], forms: false, links: false };
  const chats = !settings.chats ? [] : digest.chats.list
    .filter((c) => !c.quiet && c.chatId !== openChat && c.unread > (before.chats[c.chatId] ?? 0))
    .sort((a, b) => (b.lastMessageAt ?? '').localeCompare(a.lastMessageAt ?? ''));
  return {
    chats,
    forms: settings.forms && digest.registrations.count > before.forms,
    links: settings.links && digest.links > before.links
  };
}

/** Die Rozmowa, die gerade auf dem Bildschirm steht — `null`, wenn keine (oder die Seite verdeckt ist). */
export function openChatOf(hash: string, shown: boolean): string | null {
  if (!shown) return null;
  const base = `${viewPath('chat')}/`;
  if (!hash.startsWith(base)) return null;
  const id = hash.slice(base.length).split(/[/?&]/)[0];
  try { return decodeURIComponent(id) || null; } catch { return id || null; }
}

/* -- Hinweise auf der Seite (Browser, Seite vorn) ------------------------------------- */

export interface Toast {
  readonly id: number;
  readonly title: string;
  readonly body: string;
  readonly open?: string;
}

const toastListeners = new Set<(toast: Toast) => void>();
let toastCount = 0;

/** Wer Hinweise zeigt (die Glocke). Gibt das Abmelden zurück. */
export function onToast(fn: (toast: Toast) => void): () => void {
  toastListeners.add(fn);
  return () => { toastListeners.delete(fn); };
}

/**
 * MELDEN — in der App als Meldung des Systems (auch vorn: so klingelt ein
 * Telefon); im Browser bei verdeckter Seite ebenso, bei sichtbarer als Hinweis
 * auf der Seite. Ist die Seite verdeckt und weckt Firebase das Telefon, meldet
 * der Wecker (PushService) — nicht auch noch die Seite.
 */
function tell(notice: { title: string; body: string; tag: string; open: string }, channel: 'chat' | 'news'): void {
  const shown = visible();
  if (!shown && native && pushActive) return;
  if (notices.allowed() && (native || !shown)) { notices.show(notice, channel); return; }
  if (!shown) return;
  toastCount += 1;
  const toast: Toast = { id: toastCount, title: notice.title, body: notice.body, open: notice.open };
  for (const fn of toastListeners) fn(toast);
}

/**
 * KLINGELN — nur bei NEUEM, nur, was in den Einstellungen erlaubt ist. Die
 * Marke ist die der Rozmowa: eine zweite Meldung ersetzt die erste (auch die
 * aus der Liste der Rozmowy, ChatPage.tsx).
 */
function ring(digest: Digest): void {
  const openChat = openChatOf(window.location.hash, visible());
  const plan = whatRings(told, digest, store.settings, openChat);
  told = toldOf(digest);

  /*
   * 0076 — IN DER APP MIT INHALT: wer schreibt, was, ein Antwortfeld. Geöffnet
   * hier (die Seite hat den Schlüssel); was neu klingelt, entscheidet das
   * Telefon. Ist die Seite verdeckt und Firebase weckt, macht das der Läufer.
   */
  const anything = plan.chats.length > 0 || plan.forms || plan.links;
  if (anything && native && store.settings.contents && richWho !== null && (visible() || !pushActive)) {
    const who = richWho;
    void rich().then((r) => r.gatherNews(who, {
      since: seenSince(), skipChat: openChat, replyable: keepsKey(who), settings: store.settings
    })).then((news) => {
      if (news.state === 'open') return background.present(news);
      ringPlain(digest, plan);
      return undefined;
    }).catch(() => ringPlain(digest, plan));
    return;
  }
  ringPlain(digest, plan);
}

/** Ohne Inhalt: nur, wo es etwas gibt und wie viel (wie 0067). */
function ringPlain(digest: Digest, plan: Ringing): void {
  const [newest, ...others] = plan.chats;
  if (newest !== undefined) {
    const more = others.reduce((n, c) => n + c.unread, 0);
    tell({
      title: newest.unread === 1 ? t('notify.ring.newMessage') : t('notify.ring.newMessages', { count: newest.unread }),
      body: more === 0 ? chatLabel(newest) : t('notify.ring.moreElsewhere', { chat: chatLabel(newest), count: more }),
      tag: newest.chatId,
      open: viewPath('chat', newest.chatId)
    }, 'chat');
  }
  if (plan.forms) {
    const form = digest.registrations.list[0];
    tell({
      title: digest.registrations.count === 1 ? t('notify.ring.newEntry') : t('notify.ring.newEntries', { count: digest.registrations.count }),
      body: form === undefined ? t('notify.ring.someoneFilled') : form.name,
      tag: 'forms',
      open: form === undefined ? formsPath() : formNewsPath(form.moduleId)
    }, 'news');
  }
  if (plan.links) {
    tell({ title: t('notify.ring.joined'), body: t('notify.ring.joinedBody'), tag: 'links', open: viewPath('areas') }, 'news');
  }
  ringLearn(digest);
}

/**
 * 0109 — POWTÓRKA CZEKA [P03]: einmal am Tag, wenn etwas dran ist und
 * Erinnerungen erlaubt sind. Die Zahl kommt aus der einen offenen Zeit je
 * Bibliothek (`learn_due`) — der Dienst kennt keine Karte.
 */
const LEARN_DAY = 'recreatio:notify:learn-day';
function ringLearn(digest: Digest): void {
  const count = digest.learn?.count ?? 0;
  if (count <= 0 || !store.settings.reminders) return;
  const today = new Date().toISOString().slice(0, 10);
  try {
    if (localStorage.getItem(LEARN_DAY) === today) return;
    localStorage.setItem(LEARN_DAY, today);
  } catch {
    return;
  }
  tell({ title: t('notify.ring.learn'), body: t('notify.ring.learnBody', { count }), tag: 'learn', open: learnPath(digest.learn?.list) }, 'news');
}

/** Wie eine Rozmowa in einer Meldung heisst — der Name des Bereichs, bei einem Platz die Person. */
export const chatLabel = (c: DigestChat): string =>
  c.kind === 'seat' && c.seatName !== null ? t('notify.chat.seat', { name: c.seatName }) : c.kind === 'channel' ? t('notify.chat.channel', { name: c.areaName }) : c.areaName;

/* -- Gesehen (0090: für das Konto) ---------------------------------------------------- */

export type SeenKind = 'all' | 'form' | 'links';

/** Die Marke beim Dienst setzen. `before`: die vorige — was danach kam, war für dieses Konto neu. */
export const postSeen = (kind: SeenKind, subject: string | null = null, at: string | null = null): Promise<{ seenAt: string; before: string | null }> =>
  call('/workspace/notifications/seen', { method: 'POST', body: JSON.stringify({ kind, subject, at }) });

/** Die Zahlen hier gleich anpassen — der Dienst bestätigt beim nächsten Nachsehen. */
function settle(change: (digest: Digest) => Digest): void {
  if (store.digest === null) return;
  store.digest = change(store.digest);
  emit();
  told = told === null ? null : toldOf(store.digest);
  channel?.postMessage({ digest: store.digest });
}

const withForms = (digest: Digest, list: readonly DigestForm[]): Digest => {
  const count = list.reduce((n, f) => n + f.count, 0);
  return { ...digest, registrations: { count, list }, total: digest.chats.unread + count + digest.links };
};

/** Nach der Marke noch einmal nachsehen — aber nicht, wenn gerade niemand fragt (abgemeldet). */
const recheck = () => { if (running) void refresh(); };

/** „Gesehen": was jetzt in der Glocke steht, gilt nicht mehr als neu — für das KONTO, auf jedem Gerät (0090). */
export function markSeen(): void {
  const now = store.digest?.now ?? new Date().toISOString();
  settle((digest) => ({ ...withForms(digest, []), links: 0, total: digest.chats.unread }));
  void postSeen('all', null, now).then(recheck, () => undefined);
}

/**
 * Die Zgłoszenia EINES Formulars gesehen — die Kanzlei hat seine Liste
 * geöffnet. Gibt zurück, seit wann für dieses Konto etwas neu war (`null`:
 * weiss niemand): was danach kam, darf in der Liste „nowe" heissen.
 */
export async function markFormSeen(moduleId: string): Promise<string | null> {
  const row = store.digest?.registrations.list.find((f) => f.moduleId === moduleId);
  const fallback = row?.since ?? store.digest?.since ?? null;
  settle((digest) => withForms(digest, digest.registrations.list.filter((f) => f.moduleId !== moduleId)));
  try {
    const { before } = await postSeen('form', moduleId);
    recheck();
    /* Die allgemeine Marke kann später liegen als die des Formulars — dann gilt sie. */
    return before === null ? fallback : fallback !== null && Date.parse(fallback) > Date.parse(before) ? fallback : before;
  } catch {
    return fallback;
  }
}

/** Wer über Links hereinkam: gesehen (die Liste der Links ist offen). */
export function markLinksSeen(): void {
  if ((store.digest?.links ?? 0) === 0) return;
  settle((digest) => ({ ...digest, links: 0, total: digest.chats.unread + digest.registrations.count }));
  void postSeen('links').then(recheck, () => undefined);
}

/**
 * DEN TAKT STARTEN — einmal je Tab, solange jemand angemeldet ist. Die
 * Horcher stellen die Uhr nur um; sie fragen nie öfter, als `nextDelay` sagt.
 */
export function start(who: Who | null = null): () => void {
  if (running) return () => undefined;
  running = true;
  richWho = who;
  store.settings = loadSettings();

  /* 0076 — wer eine Rozmowa öffnet, braucht ihre Meldung nicht mehr. */
  const onHash = () => {
    const chatId = openChatOf(window.location.hash, true);
    if (chatId !== null) void background.dismiss(chatId);
  };
  window.addEventListener('hashchange', onHash);
  onHash();

  const onVisible = () => {
    if (visible() && Date.now() - store.lastAt > 30_000) void refresh();
    else schedule();
  };
  const onOnline = () => void refresh();
  const onMessage = (event: MessageEvent<{ digest?: Digest }>) => {
    if (event.data?.digest !== undefined) { accept(event.data.digest, false); schedule(); }
  };

  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', schedule);
  channel?.addEventListener('message', onMessage);

  /* 0075 — der Wecker, während die App vorn ist: sofort nachsehen. */
  const offCheck = background.onCheck(() => void refresh());

  /* Der Akku, wo der Browser ihn verrät (Chrome, Android-WebView). */
  const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean; addEventListener: (e: string, fn: () => void) => void; removeEventListener: (e: string, fn: () => void) => void }> };
  /* Der Akku-Manager ist ein einziges Objekt je Seite: ohne Abmelden häuften sich die Horcher bei jedem Anmelden. */
  let offBattery: () => void = () => undefined;
  let stopped = false;
  void nav.getBattery?.().then((battery) => {
    if (stopped) return;
    const check = () => { lowBattery = battery.level < 0.2 && !battery.charging; };
    check();
    battery.addEventListener('levelchange', check);
    battery.addEventListener('chargingchange', check);
    offBattery = () => {
      battery.removeEventListener('levelchange', check);
      battery.removeEventListener('chargingchange', check);
    };
  }).catch(() => undefined);

  void refresh();

  return () => {
    running = false;
    stopped = true;
    offBattery();
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', schedule);
    channel?.removeEventListener('message', onMessage);
    window.removeEventListener('hashchange', onHash);
    offCheck();
    richWho = null;
  };
}

/* -- Erinnerungen an Aufgaben ---------------------------------------------------- */

/**
 * Die Erinnerungen in den Wecker — ersetzt, was vorher geplant war. Die Liste
 * rechnet `notifyRich.remindersFor` (dieselbe, die der Läufer im Hintergrund
 * plant); in der App trägt die Meldung „Zrobione" (0076).
 */
export async function planReminders(list: readonly ReminderNotice[]): Promise<void> {
  if (!store.settings.reminders) { await notices.plan([]); return; }
  await notices.plan(list.map((r) => ({
    tag: r.tag, title: r.title, body: r.body, at: new Date(r.at), open: r.open, taskId: r.taskId, occurrenceAt: r.occurrenceAt
  })));
}

/* -- Das Gerät (nur in der App) ----------------------------------------------------- */

export interface DeviceRow {
  readonly deviceId: string;
  readonly label: string | null;
  readonly platform: string;
  readonly createdAt: string;
  readonly lastSeenAt: string | null;
  /** 0075 — hat der Dienst eine Firebase-Kennung dieses Geräts, wann ging zuletzt ein Wecker hin, was schlug fehl? */
  readonly push?: boolean;
  readonly pushAt?: string | null;
  readonly pushError?: string | null;
}

export interface DeviceList {
  readonly devices: readonly DeviceRow[];
  /** 0075 — schickt dieser Dienst überhaupt Push (ist Firebase eingerichtet)? */
  readonly push?: { readonly available: boolean };
}

export const loadDevices = (): Promise<DeviceList> => call('/workspace/notify-devices');
export const dropDevice = (deviceId: string): Promise<{ revoked: boolean }> =>
  call(`/workspace/notify-devices/${encodeURIComponent(deviceId)}`, { method: 'DELETE' });

/** Unter welcher Kennung der Dienst DIESES Gerät kennt (nur in der App). */
export function thisDevice(): { deviceId: string; token: string } | null {
  try { return JSON.parse(localStorage.getItem(DEVICE_SLOT) ?? 'null') as { deviceId: string; token: string } | null; } catch { return null; }
}

/** Weckt der Dienst dieses Gerät? Er schickt Push, und er hat die Kennung. */
const pushFor = (listed: DeviceList | null, deviceId: string): boolean =>
  listed?.push?.available === true && listed.devices.some((d) => d.deviceId === deviceId && d.push === true);

/**
 * DEN ARBEITER IM HINTERGRUND einschalten (oder umstellen, oder aus). Das
 * Gerät bekommt einmal einen Zufallswert; hier liegt nur, unter welcher
 * Kennung der Dienst ihn kennt.
 *
 * 0075 — läuft bei JEDEM Start der App: ist das Gerät beim Dienst nicht mehr
 * bekannt (anderswo „Odłącz", oder der Arbeiter bekam 401), meldet es sich
 * neu an; und die Firebase-Kennung geht wieder hin (sie kann sich ändern).
 */
export async function applyBackground(settings: NotifySettings): Promise<void> {
  if (!background.available) return;

  if (settings.backgroundMinutes === 0) {
    await stopBackground();
    return;
  }

  let device = thisDevice();
  const listed = await loadDevices().catch(() => null);
  if (device !== null && listed !== null && !listed.devices.some((d) => d.deviceId === device?.deviceId)) device = null;

  if (device === null) {
    const token = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
    const made = await call<{ deviceId: string }>('/workspace/notify-devices', {
      method: 'POST', body: JSON.stringify({ token, label: t('notify.deviceLabel'), platform: 'android' })
    });
    device = { deviceId: made.deviceId, token };
    localStorage.setItem(DEVICE_SLOT, JSON.stringify(device));
  }

  const done = await background.configure({
    api: API, token: device.token, intervalMinutes: Math.max(15, settings.backgroundMinutes),
    chats: settings.chats, forms: settings.forms, links: settings.links,
    contents: settings.contents, reminders: settings.reminders
  });

  pushActive = pushFor(listed, device.deviceId);
  /* Die Kennung geht im Hintergrund an den Dienst — kurz danach nachsehen, ob sie ankam. */
  if (done.push === true && listed?.push?.available === true && !pushActive) {
    const id = device.deviceId;
    window.setTimeout(() => {
      void loadDevices().then((again) => { pushActive = pushFor(again, id); }).catch(() => undefined);
    }, 10_000);
  }
}

export async function stopBackground(): Promise<void> {
  pushActive = false;
  await background.stop();
  try {
    const device = thisDevice();
    if (device !== null) await dropDevice(device.deviceId).catch(() => undefined);
    localStorage.removeItem(DEVICE_SLOT);
  } catch { /* nichts */ }
}

/** Beim Abmelden: kein Arbeiter, keine Wecker, keine Zahlen von gestern. */
export async function forgetNotifications(): Promise<void> {
  running = false;
  if (timer !== null) window.clearTimeout(timer);
  timer = null;
  store.digest = null;
  told = null;
  emit();
  await notices.plan([]).catch(() => undefined);
  await stopBackground();
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  store.digest = null; told = null; richWho = null; emit(); /* snapshot */
});
