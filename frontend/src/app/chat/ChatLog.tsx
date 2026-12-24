/**
 * Der Verlauf: Blasen links und rechts, Tage dazwischen, an jeder Nachricht ihr Menü.
 */

import { type CSSProperties, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { useRemembered } from '../core/prefs';
import { call } from '../core/session';
import { Modal } from '../ui/Modal';
import { Attachments, kindOf, shelfFileOf } from './Attachments';
import type { Opened, SealedMessage } from './chat';
import type { Features, Mark } from './chatFeatures';
import { type Anchor, Avatar, COPY_WHO_PREF, Icon, type MenuItem, PopMenu, type Shown, authorOf, clock, cls, dayKey, dayLabel, failure, full, hueOf, useButtonMenu, whenLong } from './ChatKit';
import { DayChip, flashRow, SEEK_PAGES } from './DayJump';
import { later } from '../ui/later';
import { GalleryContext, shelfOf } from './sharedMedia';
import { MediaViewer } from './MediaViewer';
import { t as tApp, useT } from '../core/i18n';
import { PersonName } from '../people/PersonName';
import { personRef, type PersonHint, type PersonRef } from '../people/refs';

/* 0130 — das Fenster „Zgłoś" erst, wenn jemand meldet. */
const ReportDialog = later(() => import('../reports/ReportDialog').then((m) => m.ReportDialog), null);
/* 2026-12-06 — „Multimedia, pliki i linki" erst, wenn jemand es öffnet. */
const MediaShelf = later(() => import('./MediaShelf').then((m) => m.MediaShelf), null);

/** Was der Meldende an einer Nachricht sieht — der Betreiber hat dazu keinen Schlüssel. */
const quoteOf = (item: Shown, author: string): string => {
  const t = tApp;
  const files = item.opened?.attachments ?? [];
  return [
    `${author}, ${full(item.message.createdAt)}:`,
    item.opened?.text ?? '',
    files.length === 0 ? '' : t('chat.forward.attachmentsNamed', { names: files.map((a) => a.name).join(', ') })
  ].filter((line) => line.trim() !== '').join('\n');
};

/* -- Text ---------------------------------------------------------------------------- */

const URL_RE = /\bhttps?:\/\/[^\s<>"']*[^\s<>"'.,;:!?)\]]/g;

/** Verweise werden klickbar, die Suche wird markiert — alles andere bleibt Text (React maskiert). */
function Linked({ text, mark }: { text: string; mark: string }) {
  const out: ReactNode[] = [];
  const marked = (part: string, key: string) => {
    const needle = mark.trim().toLocaleLowerCase();
    if (needle === '') { out.push(part); return; }
    const hay = part.toLocaleLowerCase();
    let at = 0;
    for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, at)) {
      if (i > at) out.push(part.slice(at, i));
      out.push(<mark key={`${key}-${i}`} className="ch-hit">{part.slice(i, i + needle.length)}</mark>);
      at = i + needle.length;
    }
    if (at < part.length) out.push(part.slice(at));
  };
  let at = 0;
  for (const found of text.matchAll(URL_RE)) {
    const i = found.index ?? 0;
    if (i > at) marked(text.slice(at, i), `t${at}`);
    out.push(<a key={`u${i}`} href={found[0]} target="_blank" rel="noopener noreferrer">{found[0]}</a>);
    at = i + found[0].length;
  }
  if (at < text.length) marked(text.slice(at), `t${at}`);
  return <>{out}</>;
}

/** Nur ein bis drei Emoji — dann gross und ohne Blase, wie überall. */
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|‍|️|⃣)+$/u;

function bigEmoji(text: string): boolean {
  const bare = text.replace(/\s/g, '');
  if (bare === '' || bare.length > 24 || !EMOJI_ONLY.test(bare)) return false;
  const Segmenter = (Intl as { Segmenter?: new (l: string | undefined, o: { granularity: 'grapheme' }) => { segment: (s: string) => Iterable<unknown> } }).Segmenter;
  const count = Segmenter === undefined ? Array.from(bare).length / 2 : Array.from(new Segmenter(undefined, { granularity: 'grapheme' }).segment(bare)).length;
  return count <= 3;
}

/* -- Der Verlauf ------------------------------------------------------------------------------- */

/** Was ein Leser an einer Nachricht darf — sagt die Rozmowa, nicht der Verlauf. */
export interface MessageRules {
  readonly mine: (message: SealedMessage) => boolean;
  readonly author: (message: SealedMessage, opened: Opened | null) => string;
  /** Ein Zusatz am Namen — „z linku". */
  readonly note?: (message: SealedMessage) => string | null;
  readonly canEdit: (message: SealedMessage, opened: Opened | null) => boolean;
  readonly canDelete: (message: SealedMessage) => boolean;
  readonly canRestore: (message: SealedMessage) => boolean;
  readonly canPin: boolean;
  /** Mehr als zwei — dann stehen Namen und Bilder an den Blasen der anderen. */
  readonly group: boolean;
  /** Häkchen an den eigenen: gesendet ✓, gelesen ✓✓. */
  readonly receipts: boolean;
  /**
   * 0095 — NUR LESEN (ein Link ohne Person): an einer Nachricht nur „Kopiuj
   * tekst" — kein Antworten, keine Reaktion, kein Merken; dazu braucht es eine Person.
   */
  readonly readOnly?: boolean;
  /**
   * PEOPLE-AND-GROUPS.md §9 — der eigene Name des Verfassers (ohne die Rolle in Klammern) für das Personenfenster.
   * Fehlt die Regel (der Platz in seiner eigenen Ansicht, ein Link ohne Konto), bleibt der Name Text.
   */
  readonly person?: (message: SealedMessage, opened: Opened | null) => PersonHint | null;
}

/**
 * Wer hinter einer Nachricht steht: ein Platz — sonst die Person (0095). Die Rolle, durch die sie sprach, ist eine
 * Gruppe, kein Mensch: sie kommt nicht ins Personenfenster. Nur eine Nachricht von vor 0095 nennt allein die Rolle —
 * damals sprach man durch die eigene Person.
 */
const authorRefs = (message: SealedMessage): (PersonRef | null)[] =>
  message.authorSeatId !== null ? [personRef('seat', message.authorSeatId)]
    : [personRef('person', message.authorPersonId ?? message.authorRoleId)];

export interface MessageHandlers {
  readonly reply: (message: SealedMessage, opened: Opened, author: string) => void;
  readonly edit: (message: SealedMessage, opened: Opened) => void;
  readonly remove: (message: SealedMessage) => Promise<void>;
  readonly restore: (message: SealedMessage) => Promise<void>;
  readonly history: (message: SealedMessage) => void;
  readonly forward?: (opened: Opened) => void;

  /* 0066/0068/0070 — aus einer Nachricht wird etwas: eine Aufgabe, ein Termin; oder sie wandert in ein Thema. */
  readonly task?: (message: SealedMessage, opened: Opened) => void;
  readonly appointment?: (message: SealedMessage, opened: Opened) => void;
  readonly moveTopic?: (message: SealedMessage) => void;

  /** 0101 — die markierten zusammen in ein Thema; `done` hebt die Markierung auf, wenn es geklappt hat. */
  readonly collect?: (messages: readonly SealedMessage[], done: () => void) => void;
}

const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

const GROUP_GAP = 5 * 60_000;

const at = (message: SealedMessage) => new Date(message.createdAt).getTime();

interface OpenMenu {
  readonly anchor: Anchor;
  readonly from: Element | null;
  readonly item: Shown;
  readonly author: string;
}

export function ChatLog({ endpoint, items, features, matches, rules, on, more, onEarlier, empty, onFiles, unreadAfter = null, settled = true, loading, search = '', filter = 'all', shelf }: {
  endpoint: string;
  /** `undefined` — wird noch geholt. */
  items: readonly Shown[] | undefined;
  features: Features | null;
  matches: (id: string, opened: Opened | null) => boolean;
  rules: MessageRules;
  on: MessageHandlers;
  more: boolean;
  onEarlier: () => Promise<void>;
  empty: string;
  onFiles?: (files: File[]) => void;
  /** Bis wann gelesen war, als die Rozmowa aufging — davor steht „Nieprzeczytane". */
  unreadAfter?: string | null;
  /** 2026-12-20 — `false`: noch steht nur die Abschrift dieses Geräts da; sagt der Dienst, was neu ist, stellt sich der Verlauf noch einmal. */
  settled?: boolean;
  /** Was statt der Nachrichten steht, solange sie geholt werden (`ChatLoading.tsx`). */
  loading?: ReactNode;
  search?: string;
  filter?: string;
  /** 2026-12-06 — „Multimedia, pliki i linki" (Menü ⋮, `useChatChrome().shelf`): offen oder nicht. */
  shelf?: { readonly open: boolean; readonly onClose: () => void };
}) {
  const t = useT();
  const box = useRef<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement | null>(null);
  const stick = useRef(true);
  const loadingEarlier = useRef(false);
  const seen = useRef<{ first?: string; last?: string; height: number; count: number; placed: boolean; settled: boolean; view: string }>({ height: 0, count: 0, placed: false, settled: false, view: '' });
  const [away, setAway] = useState(false);
  const [fresh, setFresh] = useState(0);
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const [confirm, setConfirm] = useState<SealedMessage | null>(null);
  /* 0130 — welche Nachricht gerade gemeldet wird, mit dem Namen, wie ihn der Meldende sieht. */
  const [report, setReport] = useState<{ item: Shown; author: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [pinAt, setPinAt] = useState(0);
  const toastTimer = useRef<number | undefined>(undefined);
  /* 2026-10-26 — ein Tag, zu dem gesprungen wird (das Datum als Knopf), und ein Anstoss, solange noch Früheres lädt. */
  const seek = useRef<{ readonly start: number; pages: number; readonly asked: number } | null>(null);
  const [, kick] = useState(0);
  /* Beginnt oder endet das Markieren, rücken die Zeilen ein oder aus: diese Zeile bleibt, wo sie war. */
  const still = useRef<{ readonly id: string; readonly top: number } | null>(null);
  /* Kopieren mit „wer und wann" oder nur die Texte — gemerkt, dieselbe Wahl wie in den SMS. */
  const [copyWho, setCopyWho] = useRemembered(COPY_WHO_PREF, 'yes');
  const withWho = copyWho !== 'no';
  const copyMenu = useButtonMenu();

  const say = useCallback((text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2600);
  }, []);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const marks = useMemo(() => {
    const out = new Map<string, Mark[]>();
    for (const m of features?.marks ?? []) {
      const list = out.get(m.messageId);
      if (list === undefined) out.set(m.messageId, [m]); else list.push(m);
    }
    return out;
  }, [features]);

  /* Reagieren, merken, anheften: noch einmal dasselbe nimmt es zurück. */
  const mark = useCallback((id: string, kind: string, value: string) => {
    const had = (marks.get(id) ?? []).some((m) => (m.mine || kind === 'pin') && m.kind === kind && m.value === value);
    void call(`${endpoint}/marks`, { method: 'POST', body: JSON.stringify({ messageId: id, kind, value: had ? null : value }) })
      .then(() => {
        window.dispatchEvent(new Event('chat-feature-changed'));
        if (kind === 'star') say(had ? t('chat.log.unstarred') : t('chat.log.starred'));
        if (kind === 'pin') say(had ? t('chat.log.unpinned') : t('chat.log.pinned'));
      })
      .catch((e: unknown) => say(failure(e, t('common.failed'))));
  }, [endpoint, marks, say, t]);

  const all = items ?? [];
  const visible = all.filter(({ message, opened }) => matches(message.messageId, opened));
  const order = visible.map((v) => v.message.messageId);
  const view = `${search}|${filter}`;

  /*
   * 2026-12-06 — WAS IM GESPRÄCH GETEILT WURDE (`sharedMedia.ts`): Bilder und Filme für die Ansicht,
   * in der man zum nächsten wischt, dazu Dateien, Töne und Verweise für „Multimedia". Alles
   * Geladene (auch was die Suche gerade ausblendet), ohne Gelöschtes.
   */
  /* Die Namen über einen Verweis: die Regeln entstehen bei jedem Zeichnen neu, die Liste nur mit den Nachrichten. */
  const author = useRef(rules.author);
  author.current = rules.author;
  const media = useMemo(() => shelfOf((items ?? []).filter((one) => one.opened !== null && one.message.deletedAt === null).map(({ message, opened }) => ({
    messageKey: message.messageId,
    at: at(message),
    who: author.current(message, opened),
    files: (opened!.attachments ?? []).map((a) => shelfFileOf(endpoint, a)),
    links: [...opened!.text.matchAll(URL_RE)].map((found) => ({ href: found[0], text: found[0] }))
  }))), [items, endpoint]);
  const [viewing, setViewing] = useState<number | null>(null);
  const openGallery = useCallback((key: string) => {
    const index = media.media.findIndex((one) => one.key === key);
    if (index < 0) return false;
    setViewing(index);
    return true;
  }, [media]);

  /* Wer wem antwortet: der Name steht im Zitat, wenn die Nachricht geladen ist. */
  const byId = useMemo(() => new Map((items ?? []).map((one) => [one.message.messageId, one])), [items]);

  const pinned = all.filter(({ message }) => message.deletedAt === null && (marks.get(message.messageId) ?? []).some((m) => m.kind === 'pin')).reverse();
  const pin = pinned.length === 0 ? null : pinned[pinAt % pinned.length];

  /*
   * WO DER VERLAUF STEHT. Beim ersten Bild bei der ersten ungelesenen, sonst
   * unten. Frühere oben angefügt: dieselbe Stelle bleibt im Blick. Neue
   * unten: mit, wenn man unten war (oder selbst schrieb) — sonst zählt der
   * Knopf „↓" mit.
   *
   * Ohne Liste der Abhängigkeiten, also nach JEDEM Zeichnen: das Anfügen oben
   * braucht die Höhe von unmittelbar davor. Gesetzt wird nur, wenn sich die
   * erste oder letzte Nachricht änderte — beim nächsten Mal ist das vorbei.
   */
  useLayoutEffect(() => {
    const el = box.current;
    if (el === null) return;
    const was = seen.current;
    const first = visible[0]?.message.messageId;
    const last = visible[visible.length - 1]?.message.messageId;

    if (was.view !== view) {
      el.scrollTop = el.scrollHeight;
      stick.current = true;
    } else if (visible.length > 0 && (!was.placed || (settled && !was.settled && stick.current))) {
      const divider = el.querySelector<HTMLElement>('.ch-unread');
      if (divider !== null && divider.offsetTop > el.clientHeight / 2) {
        el.scrollTop = Math.max(0, divider.offsetTop - 16);
        stick.current = false;
      } else {
        el.scrollTop = el.scrollHeight;
      }
      was.placed = true;
    } else if (was.first !== undefined && first !== was.first && last === was.last) {
      el.scrollTop += el.scrollHeight - was.height;
    } else if (last !== undefined && last !== was.last) {
      const newest = visible[visible.length - 1];
      if (stick.current || rules.mine(newest.message)) {
        el.scrollTop = el.scrollHeight;
        stick.current = true;
        setFresh(0);
      } else {
        setFresh((n) => n + Math.max(1, visible.length - was.count));
      }
    }
    if (seek.current !== null) trySeek(el);
    seen.current = { first, last, height: el.scrollHeight, count: visible.length, placed: was.placed, settled: was.settled || (settled && visible.length > 0), view };
  });

  /*
   * 2026-10-26 — ZU EINEM TAG (das Datum als Knopf, `DayJump`): liegt er vor dem Geladenen,
   * erst Früheres nachladen; dann die erste Nachricht ab diesem Tag oben, unter dem klebenden
   * Datum — gab es an dem Tag keine, die nächste danach; liegt er nach der letzten, das Ende.
   */
  const trySeek = (el: HTMLElement) => {
    const wanted = seek.current;
    if (wanted === null || items === undefined) return;
    const oldest = visible[0] === undefined ? undefined : new Date(visible[0].message.createdAt).getTime();
    if (oldest !== undefined && oldest > wanted.start && more && wanted.pages < SEEK_PAGES && Date.now() - wanted.asked < 30_000) {
      if (loadingEarlier.current) {
        window.setTimeout(() => { if (seek.current === wanted) kick((n) => n + 1); }, 250);
      } else {
        wanted.pages++;
        earlier();
      }
      return;
    }
    seek.current = null;
    const target = visible.find((v) => new Date(v.message.createdAt).getTime() >= wanted.start);
    const row = target === undefined ? null : el.querySelector<HTMLElement>(`#message-${CSS.escape(target.message.messageId)}`);
    if (row === null) {
      el.scrollTop = el.scrollHeight;
      stick.current = true;
      return;
    }
    el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top - 52;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    setAway(!stick.current);
    flashRow(row);
  };
  const jumpToDay = (start: number) => {
    seek.current = { start, pages: 0, asked: Date.now() };
    if (box.current !== null) trySeek(box.current);
  };

  /* Bilder laden nach: wer unten war, bleibt unten. */
  useEffect(() => {
    const el = box.current;
    const content = inner.current;
    if (el === null || content === null || typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(() => {
      if (stick.current) el.scrollTop = el.scrollHeight;
      seen.current.height = el.scrollHeight;
    });
    watch.observe(content);
    return () => watch.disconnect();
  }, []);

  const earlier = useCallback(() => {
    if (loadingEarlier.current) return;
    loadingEarlier.current = true;
    void onEarlier().catch(() => undefined).finally(() => { loadingEarlier.current = false; });
  }, [onEarlier]);

  const onScroll = () => {
    const el = box.current;
    if (el === null) return;
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
    stick.current = gap < 80;
    setAway(gap > 240);
    if (stick.current) setFresh(0);
    if (el.scrollTop < 60 && more && seen.current.placed) earlier();
  };

  const toBottom = () => {
    const el = box.current;
    if (el === null) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    stick.current = true;
    setFresh(0);
  };

  /* Aus der Ansicht oder „Multimedia": zur Nachricht — erst, wenn beide zu sind und die Seite wieder rollt. */
  const showInChat = (id: string) => {
    setViewing(null);
    shelf?.onClose();
    window.setTimeout(() => jumpTo(id), 80);
  };

  const jumpTo = (id: string) => {
    const el = box.current;
    const row = el?.querySelector<HTMLElement>(`#message-${CSS.escape(id)}`);
    if (el == null || row == null) { say(t('chat.log.earlierMessage')); return; }
    el.scrollTo({ top: row.offsetTop - el.clientHeight / 2 + row.offsetHeight / 2, behavior: 'smooth' });
    flashRow(row);
  };

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); say(t('chat.log.copied')); } catch { say(t('chat.log.copyFailed')); }
  };

  /*
   * 0101 — MARKIEREN. Wer mit der Maus über mehrere Nachrichten zieht, markiert
   * NACHRICHTEN (nicht Text quer durch den Verlauf); „Zaznacz" im Menü (auch
   * nach langem Drücken) beginnt dasselbe. Danach schaltet ein Klick eine
   * Nachricht an oder ab; oben stehen die Zahl und was sich damit tun lässt —
   * „Do tematu" trägt sie in ein Thema zusammen. Esc oder ✕ hört auf.
   */
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const drag = useRef<{ from: string; base: ReadonlySet<string>; moved: boolean } | null>(null);
  const swallow = useRef(false);
  const picking = picked !== null;

  /* 2026-10-26 — die Zeile, die beim Ein- oder Ausrücken stehen bleibt: die gewählte, sonst die in der Mitte. */
  const keepStill = (id?: string) => {
    const el = box.current;
    if (el === null) return;
    const top = el.getBoundingClientRect().top;
    let row = id === undefined ? null : el.querySelector<HTMLElement>(`#message-${CSS.escape(id)}`);
    if (row === null) {
      const middle = top + el.clientHeight / 2;
      row = [...el.querySelectorAll<HTMLElement>('.ch-row[id^="message-"]')].find((r) => r.getBoundingClientRect().bottom >= middle) ?? null;
    }
    if (row !== null) still.current = { id: row.id.slice('message-'.length), top: row.getBoundingClientRect().top - top };
  };
  const startPicking = (ids: ReadonlySet<string>, at?: string) => { if (picked === null) keepStill(at); setPicked(ids); };
  /* Fertig markiert (Kopiuj, Do tematu, Esc, ✕): die Auswahl ist weg — und nichts springt. */
  const endPicking = () => { if (picked === null) return; keepStill(); setPicked(null); };
  useLayoutEffect(() => {
    const el = box.current;
    const wanted = still.current;
    still.current = null;
    if (el === null || wanted === null) return;
    const row = el.querySelector<HTMLElement>(`#message-${CSS.escape(wanted.id)}`);
    if (row === null) return;
    el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top - wanted.top;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }, [picking]);

  useEffect(() => {
    if (!picking) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { keepStill(); setPicked(null); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [picking]);
  const togglePick = (id: string) => {
    if (picked !== null && picked.size === 1 && picked.has(id)) keepStill();
    setPicked((was) => {
      const next = new Set(was ?? []);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next.size === 0 ? null : next;
    });
  };
  const rowOf = (target: EventTarget | null): string | null => {
    const row = target instanceof Element ? target.closest('.ch-row') : null;
    return row !== null && row.id.startsWith('message-') ? row.id.slice('message-'.length) : null;
  };
  const chosen = picked === null ? [] : visible.filter((v) => picked.has(v.message.messageId));
  /*
   * Die markierten kopieren — mit „wer und wann" oder nur die Texte —, danach ist die Auswahl fertig.
   * „Wann" ist die Uhrzeit; reichen die markierten über mehr als einen Tag, mit dem Tag davor.
   */
  const copyPicked = (who: boolean) => {
    const when = (at: string) => (new Set(chosen.map((v) => dayKey(v.message.createdAt))).size > 1 ? whenLong(at, t.lang) : clock(at, t.lang));
    const texts = chosen.filter((v) => v.opened !== null && v.message.deletedAt === null)
      .map((v) => (who ? `${rules.author(v.message, v.opened)}, ${when(v.message.createdAt)}: ${v.opened!.text || t('chat.log.attachment')}` : v.opened!.text || t('chat.log.attachment')));
    void copy(texts.join(who ? '\n' : '\n\n'));
    endPicking();
  };

  /* -- Die Zeilen: Tage, „Nieprzeczytane", Gruppen einer Person ----------------- */

  /*
   * 0101 — JE TAG EIN ABSCHNITT. Das Datum klebt oben, solange sein Tag zu
   * sehen ist — und nur so lange: lagen alle Daten in EINEM Behälter, klebten
   * sie übereinander („5 Wczoraj a": das breitere schaute unter dem schmaleren hervor).
   */
  const blocks: { key: string; nodes: ReactNode[] }[] = [];
  let rows: ReactNode[] = [];
  let unreadPlaced = false;
  const unreadAt = unreadAfter === null ? null : new Date(unreadAfter).getTime();
  visible.forEach((item, i) => {
    const { message } = item;
    const prev = visible[i - 1]?.message;
    const next = visible[i + 1]?.message;
    const mine = rules.mine(message);
    const newDay = prev === undefined || dayKey(prev.createdAt) !== dayKey(message.createdAt);
    if (newDay) {
      rows = [];
      blocks.push({ key: `d-${message.messageId}`, nodes: rows });
      rows.push(
        <div key={`d-${message.messageId}`} className="ch-day" role="separator">
          <DayChip at={new Date(message.createdAt).getTime()} onPick={jumpToDay}>{dayLabel(message.createdAt, undefined, t.lang)}</DayChip>
        </div>
      );
    }
    let divider = false;
    if (!unreadPlaced && unreadAt !== null && !mine && at(message) > unreadAt && search === '' && filter === 'all') {
      unreadPlaced = true;
      divider = true;
      rows.push(<div key="unread" className="ch-unread" role="separator"><span>{t('chat.log.unread')}</span></div>);
    }
    const start = newDay || divider || prev === undefined || authorOf(prev) !== authorOf(message) || at(message) - at(prev) > GROUP_GAP;
    const end = next === undefined || authorOf(next) !== authorOf(message) || at(next) - at(message) > GROUP_GAP
      || dayKey(next.createdAt) !== dayKey(message.createdAt);
    const author = rules.author(message, item.opened);
    const quoted = item.opened?.replyTo === undefined ? undefined : byId.get(item.opened.replyTo);

    rows.push(
      <MessageRow
        key={message.messageId}
        endpoint={endpoint}
        item={item}
        mine={mine}
        start={start}
        end={end}
        author={author}
        person={rules.person?.(message, item.opened) ?? null}
        note={rules.note?.(message) ?? null}
        group={rules.group}
        receipts={rules.receipts}
        marks={marks.get(message.messageId) ?? []}
        features={features}
        replyAuthor={quoted === undefined ? null : rules.author(quoted.message, quoted.opened)}
        search={search}
        picked={picked === null ? null : picked.has(message.messageId)}
        onMenu={(anchor, from) => { if (picked === null) setMenu({ anchor, from, item, author }); }}
        onJump={jumpTo}
        onReact={(emoji) => mark(message.messageId, 'reaction', emoji)}
        onHistory={() => on.history(message)}
        onSwipe={() => { if (rules.readOnly !== true && item.opened !== null && message.deletedAt === null) on.reply(message, item.opened, author); }}
      />
    );
  });

  return (
    <div
      className={cls('ch-log-wrap', dragging && 'is-dragging')}
      onDragOver={(e) => {
        if (onFiles === undefined || !Array.from(e.dataTransfer.types).includes('Files')) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDragging(false); }}
      onDrop={(e) => {
        if (onFiles === undefined) return;
        e.preventDefault();
        setDragging(false);
        const files = Array.from(e.dataTransfer.files);
        if (files.length > 0) onFiles(files);
      }}
    >
      {/* 0101 — was markiert ist, und was sich damit tun lässt. */}
      {picked !== null && (
        <div className="ch-pickbar" role="toolbar" aria-label={t('chat.log.pickedLabel')} data-pickbar="">
          <button type="button" className="ch-icon-btn" aria-label={t('chat.log.cancelPick')} title={t('chat.log.cancelEsc')} onClick={endPicking}>
            <Icon name="x" />
          </button>
          <strong className="ch-pickbar-count">{t('chat.log.picked', { count: chosen.length })}</strong>
          <span className="ch-pickbar-actions">
            {on.collect !== undefined && rules.readOnly !== true && (
              <button type="button" className="wk-btn wk-btn-small" disabled={chosen.length === 0} data-pick-collect=""
                onClick={() => on.collect!(chosen.map((v) => v.message), endPicking)}>
                <Icon name="hash" /> {t('chat.log.toTopic')}
              </button>
            )}
            <span className="ch-copy">
              <button type="button" className="wk-link-btn" disabled={chosen.length === 0} title={withWho ? t('chat.log.copyWithWho') : t('chat.log.copyTextOnly')}
                onClick={() => copyPicked(withWho)}>{t('common.copy')}</button>
              <button type="button" className="wk-link-btn ch-copy-how" aria-label={t('chat.log.howCopy')} aria-haspopup="menu" aria-expanded={copyMenu.open !== null}
                disabled={chosen.length === 0} onClick={(e) => copyMenu.toggle(e.currentTarget)}><Icon name="down" /></button>
            </span>
          </span>
          {copyMenu.open !== null && (
            <PopMenu anchor={{ rect: copyMenu.open.rect }} from={copyMenu.open.from} label={t('chat.log.howCopy')} onClose={copyMenu.close} items={[
              { label: t('chat.log.onlyText'), icon: 'copy', checked: !withWho, onSelect: () => { setCopyWho('no'); copyPicked(false); } },
              { label: t('chat.log.withWho'), icon: 'copy', checked: withWho, onSelect: () => { setCopyWho('yes'); copyPicked(true); } }
            ]}>
              <p className="ch-pop-head">{t('chat.log.copyRemembered')}</p>
            </PopMenu>
          )}
        </div>
      )}

      {pin !== null && (
        <button type="button" className="ch-pinbar" onClick={() => { jumpTo(pin.message.messageId); setPinAt((n) => n + 1); }}>
          <Icon name="pin" />
          <span className="ch-pinbar-text">
            <strong>{pinned.length > 1 ? t('chat.log.pinnedN', { n: (pinAt % pinned.length) + 1, count: pinned.length }) : t('chat.log.pinnedOne')}</strong>
            <span>{pin.opened?.text || (pin.opened?.attachments?.length ? t('chat.log.attachment') : t('chat.chrome.message'))}</span>
          </span>
        </button>
      )}

      <div className={cls('ch-log', picking && 'is-picking')} ref={box} onScroll={onScroll} data-chat-scroll="" role="log" aria-live="polite" aria-relevant="additions"
        onMouseDown={(e) => {
          swallow.current = false;
          if (e.button !== 0) { drag.current = null; return; }
          const id = rowOf(e.target);
          const control = e.target instanceof Element && e.target.closest('a, button, input, textarea, select, audio, video') !== null;
          drag.current = id === null || control ? null : { from: id, base: picked ?? new Set(), moved: false };
        }}
        onMouseMove={(e) => {
          const d = drag.current;
          if (d === null || (e.buttons & 1) === 0) return;
          const id = rowOf(e.target);
          if (id === null || (id === d.from && !d.moved)) return;
          const a = order.indexOf(d.from);
          const b = order.indexOf(id);
          if (a < 0 || b < 0) return;
          /* Über die eigene Blase hinaus: aus der Textauswahl wird eine Auswahl von Nachrichten. */
          d.moved = true;
          window.getSelection()?.removeAllRanges();
          e.preventDefault();
          if (picked === null) keepStill(d.from);
          setPicked(new Set([...d.base, ...order.slice(Math.min(a, b), Math.max(a, b) + 1)]));
        }}
        onMouseUp={() => { if (drag.current?.moved === true) swallow.current = true; drag.current = null; }}
        onClickCapture={(e) => {
          if (swallow.current) { swallow.current = false; e.preventDefault(); e.stopPropagation(); return; }
          if (picked === null) return;
          const id = rowOf(e.target);
          if (id === null) return;
          e.preventDefault();
          e.stopPropagation();
          togglePick(id);
        }}
        onContextMenuCapture={(e) => { if (picked !== null && rowOf(e.target) !== null) { e.preventDefault(); e.stopPropagation(); } }}
      >
        <div className="ch-log-in" ref={inner}>
          {more && all.length > 0 && (
            <button type="button" className="ch-earlier" onClick={earlier}>{t('chat.log.loadEarlier')}</button>
          )}
          {items === undefined && (loading ?? <p className="ch-empty">{t('common.loading')}</p>)}
          {items !== undefined && all.length === 0 && <p className="ch-empty">{empty}</p>}
          {items !== undefined && all.length > 0 && visible.length === 0 && (
            <p className="ch-empty">{search !== '' ? t('chat.log.noMatch', { search }) : t('chat.log.noSuch')}</p>
          )}
          <GalleryContext.Provider value={openGallery}>
            {blocks.map((b) => <section key={b.key} className="ch-dayblock">{b.nodes}</section>)}
          </GalleryContext.Provider>
        </div>
      </div>

      {viewing !== null && (
        <MediaViewer items={media.media} start={viewing} onClose={() => setViewing(null)} onShow={(entry) => showInChat(entry.messageKey)} />
      )}
      {shelf?.open === true && (
        <MediaShelf shelf={media} more={more} onEarlier={earlier} loaded={all.length} onShow={showInChat} onClose={shelf.onClose} />
      )}

      {(away || fresh > 0) && (
        <button type="button" className="ch-jump" aria-label={fresh > 0 ? t('chat.log.freshDown', { count: fresh }) : t('chat.log.down')} onClick={toBottom}>
          <Icon name="chevron" />
          {fresh > 0 && <span className="ch-jump-count">{fresh}</span>}
        </button>
      )}

      {dragging && <div className="ch-drop" aria-hidden="true"><Icon name="clip" /> {t('chat.log.drop')}</div>}
      {toast !== null && <p className="ch-toast" role="status">{toast}</p>}

      {menu !== null && (
        <MessageMenu
          menu={menu}
          marks={marks.get(menu.item.message.messageId) ?? []}
          rules={rules}
          on={on}
          onClose={() => setMenu(null)}
          onMark={mark}
          onCopy={(text) => void copy(text)}
          onDelete={setConfirm}
          onPick={(id) => startPicking(new Set([id]), id)}
          onRestore={(message) => { void on.restore(message).then(() => say(t('chat.log.restored'))).catch((e: unknown) => say(failure(e, t('chat.log.restoreFailed')))); }}
          onReport={(item, author) => setReport({ item, author })}
        />
      )}

      {report !== null && (
        <ReportDialog
          what={{ itemKind: 'message', itemId: report.item.message.messageId, quote: quoteOf(report.item, report.author) }}
          onClose={() => setReport(null)}
        />
      )}

      {confirm !== null && (
        <Modal title={t('chat.log.deleteAsk')} onClose={() => setConfirm(null)}>
          <p className="ch-confirm">
            {rules.mine(confirm)
              ? t('chat.log.deleteOwn')
              : t('chat.log.deleteModerator')}
          </p>
          <div className="wk-actions">
            <button type="button" className="wk-btn wk-btn-danger" onClick={() => {
              const target = confirm;
              setConfirm(null);
              void on.remove(target).then(() => say(t('chat.log.deleted'))).catch((e: unknown) => say(failure(e, t('chat.log.deleteFailed'))));
            }}>{t('common.delete')}</button>
            <button type="button" className="wk-link-btn" onClick={() => setConfirm(null)}>{t('common.cancel')}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function MessageMenu({ menu, marks, rules, on, onClose, onMark, onCopy, onDelete, onRestore, onPick, onReport }: {
  menu: OpenMenu;
  marks: readonly Mark[];
  rules: MessageRules;
  on: MessageHandlers;
  onClose: () => void;
  onMark: (id: string, kind: string, value: string) => void;
  onCopy: (text: string) => void;
  onDelete: (message: SealedMessage) => void;
  onRestore: (message: SealedMessage) => void;
  /** 0101 — Markieren beginnen, mit dieser Nachricht. */
  onPick: (id: string) => void;
  /** 0130 — eine Nachricht eines anderen dem Betreiber melden. */
  onReport: (item: Shown, author: string) => void;
}) {
  const t = useT();
  const { message, opened } = menu.item;
  const id = message.messageId;
  const gone = message.deletedAt !== null;
  const items: MenuItem[] = [];

  /* 0130 — melden kann, wer sie lesen kann: auch nur lesend, nie die eigene, nie eine schon gesperrte. */
  const reportable = !gone && opened !== null && message.blocked !== true && !rules.mine(message);

  if (!gone && opened !== null && rules.readOnly === true) {
    if (opened.text !== '') items.push({ label: t('chat.menu.copyText'), icon: 'copy', onSelect: () => onCopy(opened.text) });
    if (reportable) items.push({ label: t('chat.menu.report'), icon: 'alert', onSelect: () => onReport(menu.item, menu.author) });
  } else if (!gone && opened !== null) {
    items.push({ label: t('chat.menu.reply'), icon: 'reply', onSelect: () => on.reply(message, opened, menu.author) });
    items.push({ label: t('chat.menu.pick'), icon: 'check', onSelect: () => onPick(id) });
    if (opened.text !== '') items.push({ label: t('chat.menu.copyText'), icon: 'copy', onSelect: () => onCopy(opened.text) });
    if (on.forward !== undefined) {
      const forward = on.forward;
      items.push({ label: t('chat.menu.forward'), icon: 'forward', onSelect: () => forward(opened) });
    }
    const starred = marks.some((m) => m.mine && m.kind === 'star');
    items.push({ label: starred ? t('chat.menu.unstar') : t('chat.menu.star'), icon: 'star', onSelect: () => onMark(id, 'star', '1') });
    if (rules.canPin) {
      const pinned = marks.some((m) => m.kind === 'pin');
      items.push({ label: pinned ? t('chat.menu.unpin') : t('chat.menu.pin'), icon: 'pin', onSelect: () => onMark(id, 'pin', '1') });
    }
    if (rules.canEdit(message, opened)) items.push({ label: t('common.edit'), icon: 'edit', onSelect: () => on.edit(message, opened) });
    if (message.editedAt != null) items.push({ label: t('chat.menu.history'), icon: 'history', onSelect: () => on.history(message) });
    if (on.task !== undefined) {
      const task = on.task;
      items.push({ label: t('chat.menu.task'), icon: 'check', onSelect: () => task(message, opened) });
    }
    if (on.appointment !== undefined) {
      const appointment = on.appointment;
      items.push({ label: t('chat.menu.appointment'), icon: 'clock', onSelect: () => appointment(message, opened) });
    }
    if (on.moveTopic !== undefined) {
      const move = on.moveTopic;
      items.push({ label: t('chat.topic.moveTitle'), icon: 'hash', onSelect: () => move(message) });
    }
    if (reportable) items.push({ label: t('chat.menu.report'), icon: 'alert', onSelect: () => onReport(menu.item, menu.author) });
  }
  if (gone && rules.canRestore(message)) items.push({ label: t('chat.menu.restore'), icon: 'history', onSelect: () => onRestore(message) });
  if (!gone && rules.canDelete(message)) items.push({ label: t('common.delete'), icon: 'trash', danger: true, onSelect: () => onDelete(message) });
  if (items.length === 0) items.push({ label: t('chat.menu.nothing'), disabled: true, onSelect: () => undefined });

  return (
    <PopMenu anchor={menu.anchor} from={menu.from} label={t('chat.menu.label')} items={items} onClose={onClose}>
      {!gone && opened !== null && rules.readOnly !== true && (
        <div className="ch-pop-reacts" role="group" aria-label={t('chat.menu.reactions')}>
          {REACTIONS.map((emoji) => {
            const pressed = marks.some((m) => m.mine && m.kind === 'reaction' && m.value === emoji);
            return (
              <button key={emoji} type="button" role="menuitemcheckbox" aria-checked={pressed} aria-label={t('chat.menu.reaction', { emoji })}
                className={pressed ? 'is-on' : undefined} onClick={() => { onClose(); onMark(id, 'reaction', emoji); }}>
                {emoji}
              </button>
            );
          })}
        </div>
      )}
    </PopMenu>
  );
}

function MessageRow({ endpoint, item, mine, start, end, author, person = null, note, group, receipts, marks, features, replyAuthor, search, picked = null, onMenu, onJump, onReact, onHistory, onSwipe }: {
  endpoint: string;
  item: Shown;
  mine: boolean;
  start: boolean;
  end: boolean;
  author: string;
  /** Der Name im Personenfenster — `null`: der Name bleibt Text. */
  person?: PersonHint | null;
  note: string | null;
  group: boolean;
  receipts: boolean;
  marks: readonly Mark[];
  features: Features | null;
  replyAuthor: string | null;
  search: string;
  /** 0101 — `null`: es wird nicht markiert; sonst, ob diese markiert ist. */
  picked?: boolean | null;
  onMenu: (anchor: Anchor, from: Element | null) => void;
  onJump: (id: string) => void;
  onReact: (emoji: string) => void;
  onHistory: () => void;
  onSwipe: () => void;
}) {
  const t = useT();
  const { message, opened } = item;
  const gone = message.deletedAt !== null;
  const text = opened?.text ?? '';
  const files = opened?.attachments ?? [];
  const big = !gone && opened !== null && files.length === 0 && opened.replyTo === undefined && opened.forwarded !== true && opened.imported !== true && bigEmoji(text);
  const pinned = marks.some((m) => m.kind === 'pin');
  const starred = marks.some((m) => m.mine && m.kind === 'star');

  /* Reaktionen gezählt, meine hervorgehoben. */
  const reactions: { value: string; count: number; mine: boolean }[] = [];
  for (const m of marks) {
    if (m.kind !== 'reaction') continue;
    const had = reactions.find((r) => r.value === m.value);
    if (had === undefined) reactions.push({ value: m.value, count: 1, mine: m.mine });
    else { had.count += 1; had.mine ||= m.mine; }
  }

  /* Gelesen — von wem ausser dem Verfasser selbst, seit die Nachricht da ist. */
  const readBy = !mine || !receipts || gone ? 0 : (features?.receipts ?? []).filter((r) =>
    r.readAt !== null && new Date(r.readAt).getTime() >= at(message)
    && !(message.authorRoleId !== null && r.roleIds.includes(message.authorRoleId))
    && !(message.authorSeatId !== null && r.seatId === message.authorSeatId)).length;

  const meta = (live: boolean) => (
    <>
      {pinned && <Icon name="pin" />}
      {starred && <Icon name="star" />}
      {message.editedAt != null && !gone && (live
        ? <button type="button" className="ch-edited" title={t('chat.row.editedAt', { when: whenLong(message.editedAt, t.lang) })} onClick={onHistory}>{t('chat.row.edited')}</button>
        : <span className="ch-edited">{t('chat.row.edited')}</span>)}
      <time dateTime={message.createdAt} title={live ? full(message.createdAt) : undefined}>{clock(message.createdAt)}</time>
      {mine && receipts && !gone && (
        <span className={cls('ch-ticks', readBy > 0 && 'is-read')} title={readBy > 0 ? t('chat.row.readN', { count: readBy }) : t('chat.row.sent')}
          aria-label={live ? (readBy > 0 ? t('chat.row.readBy', { count: readBy }) : t('chat.row.sentLower')) : undefined}>
          {readBy > 0 ? '✓✓' : '✓'}
        </span>
      )}
    </>
  );
  const pad = <span className="ch-meta-pad" aria-hidden="true">{meta(false)}</span>;

  const visual = files.length > 0 && files.every((a) => kindOf(a) === 'image' || kindOf(a) === 'video');
  const metaOn = text !== '' || gone || opened === null ? 'text' : reactions.length > 0 ? 'reacts' : visual ? 'media' : 'block';

  /* -- Gesten: langes Drücken öffnet das Menü, nach rechts wischen antwortet. -- */
  const press = useRef<{ x: number; y: number; timer: number; sideways: boolean } | null>(null);
  const [shift, setShift] = useState(0);
  const end0 = () => {
    if (press.current !== null) window.clearTimeout(press.current.timer);
    press.current = null;
    setShift(0);
  };

  const openHere = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('a, audio, video, input, textarea') !== null) return;
    const selection = window.getSelection();
    if (selection !== null && selection.toString() !== '' && e.currentTarget.contains(selection.anchorNode)) return;
    e.preventDefault();
    onMenu({ x: e.clientX, y: e.clientY }, e.currentTarget);
  };

  return (
    <div
      id={`message-${message.messageId}`}
      data-at={message.createdAt}
      className={cls('ch-row', mine ? 'is-mine' : 'is-theirs', start && 'is-start', end && 'is-end', group && !mine && 'has-ava',
        picked !== null && 'is-picking', picked === true && 'is-picked')}
      aria-selected={picked === null ? undefined : picked}
      style={shift > 0 ? { transform: `translateX(${shift}px)` } : undefined}
      onPointerDown={(e) => {
        if (e.pointerType !== 'touch') return;
        const x = e.clientX;
        const y = e.clientY;
        const target = e.currentTarget;
        press.current = {
          x, y, sideways: false,
          timer: window.setTimeout(() => { if (press.current !== null && !press.current.sideways) onMenu({ x, y }, target); }, 480)
        };
      }}
      onPointerMove={(e) => {
        const p = press.current;
        if (p === null) return;
        const dx = e.clientX - p.x;
        const dy = e.clientY - p.y;
        if (Math.abs(dx) > 8 || Math.abs(dy) > 8) window.clearTimeout(p.timer);
        if (!p.sideways && dx > 12 && dx > Math.abs(dy) * 1.6) p.sideways = true;
        if (p.sideways) setShift(Math.max(0, Math.min(dx, 84)));
      }}
      onPointerUp={() => {
        if (shift > 56) onSwipe();
        end0();
      }}
      onPointerCancel={end0}
    >
      {picked !== null && <span className="ch-pick" aria-hidden="true">{picked && <Icon name="check" />}</span>}
      {group && !mine && (
        <span className="ch-ava-slot">{end && <Avatar seed={authorOf(message)} name={author} size="sm" />}</span>
      )}
      {shift > 0 && <span className="ch-swipe" style={{ opacity: Math.min(1, shift / 56) }}><Icon name="reply" /></span>}
      <div className={cls('ch-bubble', gone && 'is-gone', big && 'is-emoji', visual && text === '' && 'is-media')} onContextMenu={openHere}>
        {/* 0095 — die eigene trägt eine Zeile, wenn sie mehr sagt als „Ty" (durch eine Rolle, eine andere eigene Person). */}
        {group && (!mine || author !== t('chat.you')) && start && (
          <div className="ch-author" style={{ '--ch-h': hueOf(authorOf(message)) } as CSSProperties}>
            {person === null ? author : <PersonName refs={authorRefs(message)} hint={person}>{author}</PersonName>}{note !== null && <span className="ch-author-note"> · {note}</span>}
          </div>
        )}

        {gone ? (
          <div className="ch-text ch-gone">
            <Icon name="ban" /> {message.deletedBy === 'moderator' ? t('chat.row.deletedByModerator') : t('chat.row.deleted')}{pad}
          </div>
        ) : message.blocked === true ? (
          /* 0130 — nach einer Meldung gesperrt: der Dienst schickt keinen Inhalt. */
          <div className="ch-text ch-gone" data-message-blocked=""><Icon name="ban" /> {t('chat.row.blocked')}{pad}</div>
        ) : opened === null ? (
          <div className="ch-text ch-gone"><Icon name="lock" /> {t('chat.history.noKey')}{pad}</div>
        ) : (
          <>
            {opened.forwarded === true && <div className="ch-fwd"><Icon name="forward" /> {t('chat.row.forwarded')}</div>}
            {/* 2026-10-29 — aus einem JSON-Import (`chatJson.ts`): für jeden Leser sichtbar, wie „Przekazana". */}
            {opened.imported === true && <div className="ch-fwd" data-message-imported=""><Icon name="braces" /> {t('chat.row.imported')}</div>}
            {opened.replyTo !== undefined && (
              <button type="button" className="ch-quote" onClick={() => onJump(opened.replyTo!)}
                style={{ '--ch-h': hueOf(replyAuthor ?? 'x') } as CSSProperties}>
                <strong>{replyAuthor ?? t('chat.row.reply')}</strong>
                <span>{opened.replyText || t('chat.log.attachment')}</span>
              </button>
            )}
            {files.length > 0 && <Attachments endpoint={endpoint} list={files} />}
            {text !== '' && <div className="ch-text"><Linked text={text} mark={search} />{metaOn === 'text' && pad}</div>}
          </>
        )}

        {reactions.length > 0 && (
          <div className="ch-reacts">
            {reactions.map((r) => (
              <button key={r.value} type="button" className={cls('ch-react', r.mine && 'is-mine')} aria-pressed={r.mine}
                aria-label={t(r.mine ? 'chat.row.reactionMine' : 'chat.row.reactionCount', { emoji: r.value, count: r.count })} onClick={() => onReact(r.value)}>
                <span>{r.value}</span>{r.count > 1 && <span className="ch-react-n">{r.count}</span>}
              </button>
            ))}
            {metaOn === 'reacts' && pad}
          </div>
        )}

        <span className={cls('ch-meta', metaOn === 'block' && 'is-block', metaOn === 'media' && 'on-media')}>{meta(true)}</span>

        <button type="button" className="ch-more" aria-label={t('chat.menu.label')} aria-haspopup="menu"
          onClick={(e) => onMenu({ rect: e.currentTarget.getBoundingClientRect() }, e.currentTarget)}>
          <Icon name="chevron" />
        </button>
      </div>
    </div>
  );
}

/* -- Was nach einer Aktion an der Liste geändert wird --------------------------------------------- */

export const withEdit = (was: readonly Shown[], id: string, done: { version: number; editedAt: string; epoch: number; bodySealed: string }, text: string): Shown[] =>
  was.map((w) => (w.message.messageId === id && w.opened !== null
    ? { message: { ...w.message, version: done.version, editedAt: done.editedAt, epoch: done.epoch, bodySealed: done.bodySealed }, opened: { ...w.opened, text } }
    : w));

export const withDelete = (was: readonly Shown[], id: string, by: 'author' | 'moderator'): Shown[] =>
  was.map((w) => (w.message.messageId === id
    ? { message: { ...w.message, deletedAt: new Date().toISOString(), bodySealed: null, deletedBy: by }, opened: null }
    : w));

/** Die eigene letzte, die sich noch bearbeiten lässt — für den Pfeil nach oben im leeren Feld. */
export function lastEditable(list: readonly Shown[], can: (message: SealedMessage, opened: Opened | null) => boolean): Shown | null {
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const one = list[i];
    if (one.opened !== null && one.message.deletedAt === null && can(one.message, one.opened)) return one;
  }
  return null;
}
