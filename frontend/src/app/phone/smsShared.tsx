/**
 * Was die Ansichten der SMS teilen: das Bild eines Menschen, wie Zeiten dastehen, die Suche.
 */

import type { CSSProperties, ReactNode } from 'react';

import { fmtDate, t, texts } from '../core/i18n';
import { PRIMARY_HOST } from '../routes';
import { fold } from '../shell/search';
import { initialsOf } from './numbers';
import { AddressLink, EmailLink, PhoneLink } from './PhoneLink';
import { findLinks } from './textLinks';

/** Der Farbton eines Menschen — aus seiner Nummer, auf jedem Gerät derselbe. */
const hueOf = (key: string): number => {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0) % 360;
};

/** Die Farbe als Mass für `.ph-avatar`. */
const hueStyle = (seed: string) => ({ '--ph-h': hueOf(seed) } as CSSProperties);

export function Avatar({ name, seed }: { name: string; seed: string }) {
  return <span className="ph-avatar" aria-hidden="true" style={hueStyle(seed)}>{initialsOf(name)}</span>;
}

const DAY = 86400_000;

/** „14:05" heute, „wt" in dieser Woche, „12 paź" in diesem Jahr, sonst „12.10.2025". */
export function shortWhen(at: number): string {
  const d = new Date(at);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return fmtDate(d, { hour: '2-digit', minute: '2-digit' });
  if (now.getTime() - at < 6 * DAY) return fmtDate(d, { weekday: 'short' });
  if (d.getFullYear() === now.getFullYear()) return fmtDate(d, { day: 'numeric', month: 'short' });
  return fmtDate(d, { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export const timeOf = (at: number): string => fmtDate(new Date(at), { hour: '2-digit', minute: '2-digit' });

/** Der Wert eines datetime-local-Feldes für eine Zeit („2026-10-18T18:00", Ortszeit). */
export const localInput = (at: number): string => new Date(at - new Date(at).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** Wann eine geplante hinausgeht: „dziś 18:00", „jutro 7:30", „pt. 18:00", „24 paź 18:00". */
export function aheadWhen(at: number): string {
  const d = new Date(at);
  const now = new Date();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const time = timeOf(at);
  if (d.toDateString() === now.toDateString()) return t('phone.when.today', { time });
  if (d.toDateString() === tomorrow.toDateString()) return t('phone.when.tomorrow', { time });
  if (at > now.getTime() && at - now.getTime() < 6 * DAY) return `${fmtDate(d, { weekday: 'short' })} ${time}`;
  return `${fmtDate(d, { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' })} ${time}`;
}

const HOME = `https://${PRIMARY_HOST}/#/`;

/** 2026-12-06 — die Verweise einer SMS für „Multimedia, pliki i linki" (ohne E-Mail und Nummern); einer auf recreatio.pl als `#/…`. */
export function linksOf(text: string): { href: string; text: string }[] {
  return findLinks(text).filter((f) => f.kind === 'url' || f.kind === 'web')
    .map((f) => ({ href: f.target.startsWith(HOME) ? f.target.slice(f.target.indexOf('#')) : f.target, text: f.text }));
}

/**
 * Was in einer SMS anklickbar ist (2026-12-04, `textLinks.ts`): Verweise — einer auf
 * recreatio.pl (ein Plik przez link) öffnet hier, ohne den Browser zu wechseln —, auch
 * `www.…` und `allegro.pl/…` ohne https; E-Mail-Adressen, Rufnummern in jeder üblichen
 * Schreibweise und Anschriften (je ein Menü: schreiben, anrufen oder Karte, kopieren — auch die
 * ganze Nachricht, 2026-12-26). `live` aus (beim
 * Markieren): nur Text. `mark`: das Gesuchte hervorgehoben (wie im Chat).
 */
export function Linked({ text, live = true, mark = '' }: { text: string; live?: boolean; mark?: string }) {
  const out: ReactNode[] = [];
  const needle = mark.trim().toLocaleLowerCase();
  const marked = (part: string, key: string) => {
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
  const stay = (e: { stopPropagation: () => void }) => e.stopPropagation();
  let at = 0;
  for (const found of findLinks(text)) {
    const i = found.start;
    if (i > at) marked(text.slice(at, i), `t${at}`);
    if (!live) marked(found.text, `l${i}`);
    else if (found.kind === 'phone') out.push(<PhoneLink key={i} text={found.text} number={found.target} whole={text} />);
    else if (found.kind === 'email') out.push(<EmailLink key={i} text={found.text} address={found.target} whole={text} />);
    else if (found.kind === 'address') out.push(<AddressLink key={i} text={found.text} address={found.target} whole={text} />);
    else if (found.target.startsWith(HOME)) out.push(<a key={i} href={found.target.slice(found.target.indexOf('#'))} onClick={stay}>{found.text}</a>);
    else out.push(<a key={i} href={found.target} target="_blank" rel="noopener noreferrer" onClick={stay}>{found.text}</a>);
    at = found.end;
  }
  if (at < text.length) marked(text.slice(at), `t${at}`);
  return <>{out}</>;
}

/** Die Höhe der Kopfleiste als Variable: die Suche klebt darunter, ein Gespräch füllt, was darunter bleibt. */
export const barStyle = (top: number): CSSProperties => ({ '--ph-top': `${top}px` } as CSSProperties);

/* -- Suchen: nach Menschen, Nummern oder im Text ------------------------------------------------ */

export type SearchMode = 'osoby' | 'numery' | 'tresc'; // i18n-ignore

export const SEARCH: Record<SearchMode, { readonly label: string; readonly placeholder: string }> = {
  osoby: texts({ label: 'phone.search.people', placeholder: 'phone.search.peoplePh' }),
  numery: texts({ label: 'phone.search.numbers', placeholder: 'phone.search.numbersPh' }),
  tresc: texts({ label: 'phone.search.messages', placeholder: 'phone.search.messagesPh' })
};

export const isMode = (value: string): value is SearchMode => value === 'osoby' || value === 'numery' || value === 'tresc';

/** Ein Stück um den Treffer — die Stelle, nicht der Anfang einer langen Nachricht. */
export function around(text: string, query: string): string {
  const at = fold(text).indexOf(fold(query));
  if (at < 0 || text.length <= 120) return text;
  const from = Math.max(0, at - 40);
  return `${from > 0 ? '…' : ''}${text.slice(from, from + 120)}${from + 120 < text.length ? '…' : ''}`;
}

/** Passt ein Gespräch zur Suche nach Menschen oder Nummern? (Die Suche im Text macht jede Ansicht selbst.) */
export function conversationMatches(mode: SearchMode, query: string, title: string, addresses: readonly string[]): boolean {
  const q = query.trim();
  if (q === '' || mode === 'tresc') return true;
  if (mode === 'numery') {
    const digits = q.replace(/\D/g, '');
    /* „mBank", „8080": Absender ohne Rufnummer — dann nach dem Text. */
    return digits === ''
      ? addresses.some((a) => fold(a).includes(fold(q)))
      : addresses.some((a) => a.replace(/\D/g, '').includes(digits));
  }
  return fold(title).includes(fold(q));
}
