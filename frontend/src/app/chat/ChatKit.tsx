/**
 * DIE ROZMOWA WIE EIN MESSENGER (0062).
 *
 * Blasen links und rechts, Tage dazwischen, Uhrzeit und Häkchen IN der Blase.
 * An jeder Nachricht ein Menü — rechte Maustaste, langes Drücken, oder das
 * kleine ⌄ beim Darüberfahren — mit Reaktionen, Antworten, Kopieren,
 * Weitergeben, Merken, Anheften, Bearbeiten, Löschen; nach rechts wischen
 * antwortet. Unten das Feld wie in Telegram oder WhatsApp: Emoji, 📎, und ein
 * Knopf, der Mikrofon ist, solange nichts dasteht, und Senden, sobald etwas
 * dasteht. Planen: rechte Maustaste oder langes Drücken auf Senden.
 *
 * <b>Nur das Gesicht.</b> Was eine Rozmowa holt, versiegelt und unterschreibt,
 * bleibt in ihrer Datei (`ChatPage`, `PageChatView`, `SeatChatView`): drei
 * Wege zum Dienst, ein Aussehen.
 */

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { authorOf as roleOrSeatOf, type Opened, type SealedMessage } from './chat';
import { ICON_PATHS, type IconName } from '../ui/icons';
import { appLang, fmtDate, fmtNumber, localeOf, tIn, useT, type Lang } from '../core/i18n';
import { PersonName } from '../people/PersonName';
import type { PersonHint, PersonRef } from '../people/refs';

/*
 * 0095 — WER SPRICHT, für die Gruppen im Verlauf, die Farbe und das Bild: die
 * PERSON, nicht nur die Rolle — zwei Menschen, die beide durch „Rada" schreiben,
 * sind zwei Absender.
 */
export const authorOf = (message: SealedMessage): string =>
  message.authorPersonId != null && message.authorPersonId !== message.authorRoleId
    ? `${roleOrSeatOf(message)}|${message.authorPersonId}`
    : roleOrSeatOf(message);

export interface Shown {
  readonly message: SealedMessage;
  readonly opened: Opened | null;
}

export const cls = (...parts: readonly (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');
export const failure = (e: unknown, fallback: string) => (e instanceof Error && e.message !== '' ? e.message : fallback);

/* -- Zeichen ------------------------------------------------------------------ */

/* Strichzeichnungen im Raster 24 × 24 (nach Feather/Lucide) — die eine Sammlung der Anwendung (ui/icons.tsx). */
const PATHS = ICON_PATHS;

export function Icon({ name, label }: { name: IconName; label?: string }) {
  return (
    <svg className="ch-i" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden={label === undefined ? true : undefined}
      role={label === undefined ? undefined : 'img'} aria-label={label}>
      {PATHS[name]}
    </svg>
  );
}

/* -- Gesichter --------------------------------------------------------------------- */

/** Ein Farbton je Kennung — dieselbe Person hat überall dieselbe Farbe. */
export const hueOf = (seed: string): number => {
  let h = 7;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
};

const initialsOf = (name: string): string => {
  const words = name.replace(/\(.*?\)/g, ' ').trim().split(/\s+/).filter((w) => /\p{L}|\p{N}/u.test(w));
  if (words.length === 0) return '?';
  const first = (w: string) => Array.from(w.replace(/^[^\p{L}\p{N}]+/u, ''))[0] ?? '';
  const out = words.length === 1 ? Array.from(words[0]).slice(0, 2).join('') : first(words[0]) + first(words[words.length - 1]);
  return out.toLocaleUpperCase();
};

export function Avatar({ seed, name, icon, size = 'md' }: { seed: string; name: string; icon?: IconName; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={cls('ch-ava', `is-${size}`, icon !== undefined && 'is-icon')} style={{ '--ch-h': hueOf(seed) } as CSSProperties} aria-hidden="true">
      {icon !== undefined ? <Icon name={icon} /> : initialsOf(name)}
    </span>
  );
}

/* -- Zeit und Grösse ------------------------------------------------------------------ */

/** Markierte kopieren: mit „wer und wann" (`yes`) oder nur den Text (`no`) — gemerkt am Konto, für Rozmowy und SMS (2026-10-26). */
export const COPY_WHO_PREF = 'msg.copyWho';

export const clock = (at: string, lang?: Lang) => fmtDate(new Date(at), { hour: '2-digit', minute: '2-digit' }, lang);
export const full = (at: string, lang?: Lang) => fmtDate(new Date(at), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }, lang);
export const dayKey = (at: string) => new Date(at).toDateString();
const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const capital = (s: string, lang: Lang) => s.charAt(0).toLocaleUpperCase(localeOf(lang)) + s.slice(1);

/** Die Tagesmarke im Verlauf: Dzisiaj, Wczoraj, der Wochentag, sonst das Datum. */
export function dayLabel(at: string, now = new Date(), lang: Lang = appLang()): string {
  const d = new Date(at);
  const days = Math.round((midnight(now) - midnight(d)) / 86_400_000);
  if (days === 0) return tIn(lang, 'common.today');
  if (days === 1) return tIn(lang, 'common.yesterday');
  if (days > 1 && days < 7) return capital(fmtDate(d, { weekday: 'long' }, lang), lang);
  return fmtDate(d, { day: 'numeric', month: 'long', ...(d.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) }, lang);
}

/** Die Zeit in der Liste der Rozmowy: heute die Uhrzeit, dann „wczoraj", der Wochentag, das Datum. */
export function listTime(at: string, now = new Date(), lang: Lang = appLang()): string {
  const d = new Date(at);
  const days = Math.round((midnight(now) - midnight(d)) / 86_400_000);
  if (days === 0) return clock(at, lang);
  if (days === 1) return tIn(lang, 'chat.time.yesterday');
  if (days > 1 && days < 7) return fmtDate(d, { weekday: 'short' }, lang);
  return fmtDate(d, { day: '2-digit', month: '2-digit', year: '2-digit' }, lang);
}

export const whenLong = (at: string, lang?: Lang) => fmtDate(new Date(at), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, lang);

export const sizeOf = (bytes: number) => bytes < 1024 * 1024
  ? `${Math.max(1, Math.round(bytes / 1024))} KB`
  : `${fmtNumber(bytes / 1024 / 1024, { maximumFractionDigits: 1 })} MB`;

export const coarsePointer = () => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches === true;

/* -- Menüs ------------------------------------------------------------------------------ */

export interface MenuItem {
  readonly label: string;
  readonly icon?: IconName;
  readonly onSelect: () => void;
  readonly danger?: boolean;
  readonly checked?: boolean;
  readonly disabled?: boolean;
  /** 2026-12-26 — hier beginnt eine neue Gruppe: eine Linie davor, mit einem Text auch ihre Überschrift ('' : nur die Linie). */
  readonly above?: string;
}

/** Wo ein Menü aufgeht: an einem Punkt (rechte Maustaste) oder an einem Knopf. */
export type Anchor = { readonly x: number; readonly y: number } | { readonly rect: DOMRect; readonly above?: boolean };

const TOKENS = ['--wk-ground', '--wk-surface', '--wk-ink', '--wk-muted', '--wk-line', '--wk-accent', '--wk-on-accent', '--wk-danger', '--wk-soft', '--ch-mine-mix', '--ch-name-l'];

/**
 * DIE FARBEN DORT, WO DAS MENÜ AUFGEHT. Es steht am Rand des Dokuments (ein
 * Portal — in einer Kachel mit Breitenabfrage wäre „fest" sonst die Kachel);
 * dort gälten die Farben der App, und im dunklen Slajd ginge ein helles auf.
 */
function themeOf(from: Element | null | undefined): CSSProperties {
  if (from === null || from === undefined) return {};
  const style = getComputedStyle(from);
  const out: Record<string, string> = {};
  for (const token of TOKENS) {
    const value = style.getPropertyValue(token).trim();
    if (value !== '') out[token] = value;
  }
  if (style.colorScheme !== '') out.colorScheme = style.colorScheme;
  return out as CSSProperties;
}

export function PopMenu({ anchor, from, items = [], label, onClose, children, kind = 'menu' }: {
  anchor: Anchor;
  from?: Element | null;
  items?: readonly MenuItem[];
  label: string;
  onClose: () => void;
  children?: ReactNode;
  kind?: 'menu' | 'emoji';
}) {
  const box = useRef<HTMLDivElement | null>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [spot, setSpot] = useState<{ left: number; top: number; x: number; y: number } | null>(null);
  const [theme] = useState(() => themeOf(from));
  const focusFirst = useRef(() => box.current?.querySelector<HTMLElement>('[role^=menuitem]:not(:disabled), button:not(:disabled)')?.focus({ preventScroll: true }));

  useLayoutEffect(() => {
    const el = box.current;
    if (el === null) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const m = 8;
    let left: number;
    let top: number;
    /* Where it grows from (MOTION-ORDER M3): the middle of its button — or the point of the right click / long press. */
    let cx: number;
    let cy: number;
    if ('x' in anchor) {
      left = anchor.x + w > vw - m ? anchor.x - w : anchor.x;
      top = anchor.y + h > vh - m ? anchor.y - h : anchor.y;
      cx = anchor.x;
      cy = anchor.y;
    } else {
      const r = anchor.rect;
      left = r.right - w < m ? r.left : r.right - w;
      top = anchor.above === true ? r.top - h - 6 : r.bottom + 6;
      if (anchor.above !== true && top + h > vh - m) top = r.top - h - 6;
      if (anchor.above === true && top < m) top = r.bottom + 6;
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
    }
    left = Math.max(m, Math.min(left, vw - w - m));
    top = Math.max(m, Math.min(top, vh - h - m));
    /* Measured in the menu, from the side it really opened on (below: above its top edge; above: below its bottom edge). */
    setSpot({ left, top, x: cx - left, y: cy - top });
  }, [anchor]);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    focusFirst.current();

    const down = (e: PointerEvent) => {
      const target = e.target as Node;
      if (box.current?.contains(target) || from?.contains(target)) return;
      close.current();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      close.current();
    };
    /*
     * Wer rollt, geht weg — gemeint ist die HAND (Rad, Finger), nicht `scroll`:
     * der Verlauf rollt auch von selbst nach unten, wenn eine Nachricht kommt,
     * und das Menü verschwände dann unter dem Zeiger.
     */
    const away = (e: Event) => {
      if (e.target instanceof Node && box.current?.contains(e.target)) return;
      close.current();
    };

    /* Der Finger, der das Menü mit langem Drücken öffnete, liegt noch auf: erst ein neuer zählt. */
    let fresh = false;
    const touched = () => { fresh = true; };
    const swiped = (e: Event) => { if (fresh) away(e); };

    /* Nur eine andere BREITE schliesst — die Tastatur des Telefons ändert bloss die Höhe. */
    const wide = window.innerWidth;
    const resized = () => { if (window.innerWidth !== wide) close.current(); };

    document.addEventListener('pointerdown', down, true);
    document.addEventListener('keydown', key, true);
    document.addEventListener('wheel', away, { capture: true, passive: true });
    document.addEventListener('touchstart', touched, { capture: true, passive: true });
    document.addEventListener('touchmove', swiped, { capture: true, passive: true });
    window.addEventListener('resize', resized);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('wheel', away, true);
      document.removeEventListener('touchstart', touched, true);
      document.removeEventListener('touchmove', swiped, true);
      window.removeEventListener('resize', resized);
      const now = document.activeElement;
      if ((now === null || now === document.body) && before !== null && document.contains(before)) before.focus({ preventScroll: true });
    };
  }, [from]);

  /*
    2026-12-26 — der erste Eintrag bekommt den Fokus erst, wenn das Menü zu sehen ist: beim Einhängen steht es noch unsichtbar (sein Platz
    wird gemessen), und ein unsichtbares Element nimmt keinen — die Pfeiltasten gingen ins Leere. Aus einem Feld (die Tastatur des Telefons
    ist offen) nimmt es ihn nicht weg.
  */
  const placed = spot !== null;
  useEffect(() => {
    const now = document.activeElement;
    if (placed && (now === null || now === document.body || now === from || from?.contains(now) === true)) focusFirst.current();
  }, [placed, from]);

  /* Pfeiltasten wandern, Tab verlässt das Menü. */
  const walk = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab') { close.current(); return; }
    const all = Array.from(box.current?.querySelectorAll<HTMLElement>('[role^=menuitem]:not(:disabled)') ?? []);
    if (all.length === 0) return;
    const i = all.indexOf(document.activeElement as HTMLElement);
    const step = kind === 'emoji' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') ? (e.key === 'ArrowRight' ? 1 : -1)
      : e.key === 'ArrowDown' ? (kind === 'emoji' ? 8 : 1) : e.key === 'ArrowUp' ? (kind === 'emoji' ? -8 : -1) : 0;
    let next = -1;
    if (step !== 0) next = ((i < 0 ? 0 : i + step) % all.length + all.length) % all.length;
    if (e.key === 'Home') next = 0;
    if (e.key === 'End') next = all.length - 1;
    if (next >= 0) { e.preventDefault(); all[next].focus(); }
  };

  return createPortal(
    <div
      ref={box}
      className={cls('ch-layer', 'ch-pop', 'mo-menu', kind === 'emoji' && 'is-emoji')}
      role="menu"
      aria-label={label}
      /* `.mo-menu` (ui/moves.css, M3): 0.94 → 1 with fading, 180 ms, out of `--mo-x/--mo-y` — set before the first frame is drawn. */
      style={{
        ...theme, left: spot?.left ?? 0, top: spot?.top ?? 0, visibility: spot === null ? 'hidden' : 'visible',
        ...(spot === null ? {} : { '--mo-x': `${spot.x}px`, '--mo-y': `${spot.y}px` })
      } as CSSProperties}
      onKeyDown={walk}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
      {items.map((item) => (
        <Fragment key={item.label}>
          {item.above !== undefined && <hr className="ch-pop-line" />}
          {item.above !== undefined && item.above !== '' && <p className="ch-pop-head" role="presentation">{item.above}</p>}
          <button
            type="button"
            role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
            aria-checked={item.checked}
            className={cls('ch-pop-item', item.danger === true && 'is-danger')}
            disabled={item.disabled}
            onClick={() => { close.current(); item.onSelect(); }}
          >
            <span className="ch-pop-ic">{item.icon !== undefined && <Icon name={item.icon} />}</span>
            <span className="ch-pop-label">{item.label}</span>
            {item.checked === true && <span className="ch-pop-check"><Icon name="check" /></span>}
          </button>
        </Fragment>
      ))}
    </div>,
    document.body
  );
}

/** Ein Menü an einem Knopf — auf, zu, und wieder zu, wenn man den Knopf noch einmal drückt. */
export function useButtonMenu() {
  const [open, setOpen] = useState<{ rect: DOMRect; from: Element } | null>(null);
  const toggle = (el: Element) => setOpen((was) => (was === null ? { rect: el.getBoundingClientRect(), from: el } : null));
  return { open, toggle, close: () => setOpen(null) };
}

/* -- Der Kopf ------------------------------------------------------------------------------ */

/**
 * DER KOPF EINER ROZMOWA: zurück, Bild, Name, darunter wer schreibt oder wie
 * viele dabei sind; rechts die Lupe und ⋮. Auf einer Seite (`compact`) ohne
 * Namen — den trägt dort schon die Kachel.
 *
 * 2026-12-25 — `person`: spricht man mit EINEM Menschen (eine Person, ein Platz aus einem Formular), öffnet der Name sein
 * Fenster (PEOPLE-AND-GROUPS.md §9), wie im Kopf einer SMS.
 */
export function ChatHeader({ back, title, person, avatar, subtitle, menu, search, onSearch, quiet = false, heading = 'h1', compact = false }: {
  back?: string;
  title?: string;
  person?: { refs: ReadonlyArray<PersonRef | null | undefined>; hint?: PersonHint };
  avatar?: ReactNode;
  subtitle?: ReactNode;
  menu: readonly MenuItem[];
  search: string;
  onSearch: (text: string) => void;
  quiet?: boolean;
  heading?: 'h1' | 'h2' | 'p';
  compact?: boolean;
}) {
  const t = useT();
  const [searching, setSearching] = useState(search !== '');
  const more = useButtonMenu();
  const Title = heading;
  const stop = () => { onSearch(''); setSearching(false); };

  if (searching) {
    return (
      <header className={cls('ch-head', 'is-search', compact && 'is-compact')}>
        <span className="ch-head-ic"><Icon name="search" /></span>
        <input
          className="ch-search"
          autoFocus
          value={search}
          placeholder={t('chat.head.searchHint')}
          aria-label={t('chat.head.search')}
          onChange={(e) => onSearch(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); stop(); } }}
        />
        <button type="button" className="ch-icon-btn" aria-label={t('chat.head.closeSearch')} onClick={stop}><Icon name="x" /></button>
      </header>
    );
  }

  const bell = quiet ? <span className="ch-quiet" title={t('chat.head.quietTitle')}><Icon name="bell-off" label={t('chat.head.quiet')} /></span> : null;

  return (
    <header className={cls('ch-head', compact && 'is-compact')}>
      {back !== undefined && (
        <a className="ch-icon-btn ch-back" href={back} aria-label={t('chat.head.back')} title={t('chat.head.chats')}><Icon name="back" /></a>
      )}
      {avatar}
      <div className="ch-head-text">
        {title !== undefined && (
          <Title className="ch-head-title">
            {person !== undefined ? <PersonName refs={person.refs} hint={person.hint}>{title}</PersonName> : <span>{title}</span>}
            {bell}
          </Title>
        )}
        {(subtitle !== undefined || (title === undefined && quiet)) && (
          <span className="ch-head-sub">{title === undefined && bell}{subtitle}</span>
        )}
      </div>
      <button type="button" className="ch-icon-btn" aria-label={t('chat.head.search')} title={t('common.search')} onClick={() => setSearching(true)}>
        <Icon name="search" />
      </button>
      {menu.length > 0 && <button
        type="button"
        className="ch-icon-btn"
        aria-label={t('chat.head.moreOptions')}
        title={t('common.more')}
        aria-haspopup="menu"
        aria-expanded={more.open !== null}
        onClick={(e) => more.toggle(e.currentTarget)}
      >
        <Icon name="more" />
      </button>}
      {more.open !== null && (
        <PopMenu anchor={{ rect: more.open.rect }} from={more.open.from} label={t('chat.head.options')} items={menu} onClose={more.close} />
      )}
    </header>
  );
}

export const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
