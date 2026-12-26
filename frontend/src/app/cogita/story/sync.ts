/**
 * 2026-12-13 — TEXT UND TON IM GLEICHSCHRITT (documentation/cogita-stories/SPEC.md §3, DESIGN.md §2.4): die Zeitspannen einer Folie
 * ("sync": [{ "t": [0.0, 2.4], "text": "…" }, …]) oder einer WebVTT-Datei ("syncFile") — gelesen, geprüft und dem Text der Folie
 * zugeordnet. Rein und ohne Importe (nur die Form eines Orts, `library/placeLink.ts`, selbst ohne Importe; auch `layers/layers.ts` liest hierüber die Spannen eines Odcinek, ohne Kreis).
 * <code>
 *   readSync     duldsam: eine Spanne ohne gültige Zeiten oder ohne Text fällt weg; Zeiten als Sekunden oder "m:ss.mmm" / "h:mm:ss.mmm"
 *   parseVtt     WEBVTT-Kopf, Hinweise (NOTE/STYLE/REGION) übersprungen, Kennungen erlaubt, Tags (<v Jan>, <b>, <00:01.000>) entfernt
 *   matchSync    die Spannen der Reihe nach im Text gesucht — ohne Leerraum, Satzzeichen und Gross-/Kleinschreibung; eine Spanne, die
 *                nicht passt, wird gemeldet (`unmatched`) und hält das Spielen nie auf
 *   syncIssues   Reihenfolge (jede beginnt nicht vor der vorigen, endet nicht vor ihrem Anfang) und das Ende des Mediums
 * </code>
 */

import { maskPlaces } from '../../library/placeLink';

/** Eine Zeitspanne der Aufnahme und der Text, der in ihr gesprochen wird (ein Satz oder ein Wort). */
export interface SyncSpan {
  /** [Anfang, Ende] in Sekunden der Aufnahme (bei einer langen Datei: der ganzen Datei). */
  readonly t: readonly [number, number];
  readonly text: string;
}

const round = (x: number): number => Math.round(x * 1000) / 1000;

/** 2.4 | "2.4" | "0:02.400" | "00:00:02.400" | "1:02:03" → Sekunden; `null`: keine Zeit. */
export function readSyncTime(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? round(v) : null;
  if (typeof v !== 'string') return null;
  const s = v.trim().replace(',', '.');
  if (/^\d+(\.\d+)?$/.test(s)) return round(Number(s));
  const m = /^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/.exec(s);
  if (m === null) return null;
  const h = m[1] === undefined ? 0 : Number(m[1]);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  if (sec >= 60 || (m[1] !== undefined && min >= 60)) return null;
  return round(h * 3600 + min * 60 + sec);
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Die Spannen aus dem Gespeicherten oder dem Import — duldsam (Reihenfolge und Dauer prüft `syncIssues`). */
export function readSync(raw: unknown): SyncSpan[] {
  if (!Array.isArray(raw)) return [];
  const out: SyncSpan[] = [];
  for (const o of raw) {
    if (!isObj(o)) continue;
    const text = typeof o.text === 'string' ? o.text.trim() : '';
    const pair = Array.isArray(o.t) ? o.t : [o.from ?? o.start, o.to ?? o.end];
    const a = readSyncTime(pair[0]);
    const b = readSyncTime(pair[1]);
    if (text === '' || a === null || b === null) continue;
    out.push({ t: [a, b], text });
  }
  return out;
}

/** Wie Spannen gespeichert werden (Sekunden als Zahlen). */
export const syncJson = (spans: readonly SyncSpan[]): Record<string, unknown>[] => spans.map((s) => ({ t: [s.t[0], s.t[1]], text: s.text }));

/* -- WebVTT --------------------------------------------------------------------------------------------------------------------- */

export type VttErrorReason = 'header' | 'time' | 'empty';

export interface VttError {
  /** Zeile (ab 1). */
  readonly line: number;
  readonly reason: VttErrorReason;
}

export interface VttResult {
  readonly cues: readonly SyncSpan[];
  readonly errors: readonly VttError[];
}

const VTT_TIME = /^((?:\d+:)?\d{1,2}:\d{1,2}(?:[.,]\d{1,3})?)\s+-->\s+((?:\d+:)?\d{1,2}:\d{1,2}(?:[.,]\d{1,3})?)(?:\s.*)?$/;

/** Tags einer Zeile weg (`<v Jan>`, `<b>`, `<00:00:01.000>`), Entitäten der Grundform zurück. */
const cueText = (s: string): string => s.replace(/<[^>]*>/g, '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();

/**
 * EINE WebVTT-DATEI LESEN. Ein fehlender Kopf "WEBVTT" ist ein Fehler (die Spannen werden trotzdem gelesen); eine Zeile mit "-->",
 * deren Zeiten sich nicht lesen lassen, ein Fehler `time`; ein Abschnitt mit Zeiten ohne Text `empty`. Ohne Fehler: `errors` leer.
 */
export function parseVtt(text: string): VttResult {
  const lines = text.replace(/^﻿/, '').split(/\r\n|\r|\n/);
  const errors: VttError[] = [];
  const cues: SyncSpan[] = [];
  if (!/^WEBVTT(?:\s|$)/.test(lines[0] ?? '')) errors.push({ line: 1, reason: 'header' });
  let i = /^WEBVTT/.test(lines[0] ?? '') ? 1 : 0;
  while (i < lines.length) {
    /* Ein Block bis zur nächsten Leerzeile. */
    while (i < lines.length && lines[i]!.trim() === '') i += 1;
    if (i >= lines.length) break;
    const start = i;
    const block: string[] = [];
    while (i < lines.length && lines[i]!.trim() !== '') { block.push(lines[i]!); i += 1; }
    const head = block[0]!.trim();
    if (/^(NOTE|STYLE|REGION)(\s|$)/.test(head)) continue;
    const timeAt = block.findIndex((l) => l.includes('-->'));
    if (timeAt < 0) continue;
    const m = VTT_TIME.exec(block[timeAt]!.trim());
    const a = m === null ? null : readSyncTime(m[1]);
    const b = m === null ? null : readSyncTime(m[2]);
    if (a === null || b === null) { errors.push({ line: start + timeAt + 1, reason: 'time' }); continue; }
    const said = block.slice(timeAt + 1).map(cueText).filter((x) => x !== '').join(' ');
    if (said === '') { errors.push({ line: start + timeAt + 1, reason: 'empty' }); continue; }
    cues.push({ t: [a, b], text: said });
  }
  return { cues, errors };
}

const two = (n: number): string => String(n).padStart(2, '0');
/** 2.4 → "00:00:02.400". */
export function vttTime(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${two(h)}:${two(m)}:${two(s)}.${String(ms % 1000).padStart(3, '0')}`;
}

/** Spannen als WebVTT (für einen Export, der die Datei wieder ins Paket legt). */
export const syncToVtt = (spans: readonly SyncSpan[]): string =>
  ['WEBVTT', '', ...spans.flatMap((s) => [`${vttTime(s.t[0])} --> ${vttTime(s.t[1])}`, s.text, ''])].join('\n');

/* -- Zuordnung zum Text der Folie ----------------------------------------------------------------------------------------------- */

/** Eine zugeordnete Spanne: ihr Index und wo sie im Text steht (`from` einschliesslich, `to` ausschliesslich — Zeichen des Originals). */
export interface SyncPlace {
  readonly span: number;
  readonly from: number;
  readonly to: number;
}

export interface SyncMatching {
  readonly matched: readonly SyncPlace[];
  /** Spannen, deren Text sich (in dieser Reihenfolge) nicht im Text fand — der Import warnt je eine. */
  readonly unmatched: readonly number[];
}

const WORDISH = /[\p{L}\p{N}]/u;

/** Nur Buchstaben und Ziffern, klein — und zu jedem Zeichen die Stelle im Original. 2026-12-26: von `[[Kock|map:…]]` zählt nur das Wort. */
function folded(text: string): { s: string; at: number[] } {
  let s = '';
  const at: number[] = [];
  let i = 0;
  for (const ch of maskPlaces(text)) {
    if (WORDISH.test(ch)) {
      const low = ch.toLowerCase();
      for (let k = 0; k < low.length; k += 1) at.push(i);
      s += low;
    }
    i += ch.length;
  }
  return { s, at };
}

/**
 * DIE SPANNEN IM TEXT: der Reihe nach, jede ab dem Ende der vorigen gefundenen gesucht (Leerraum, Satzzeichen und Gross-/Kleinschreibung
 * zählen nicht). Eine nicht gefundene Spanne verschiebt nichts — die nächste wird ab derselben Stelle gesucht.
 */
export function matchSync(text: string, spans: readonly Pick<SyncSpan, 'text'>[]): SyncMatching {
  const hay = folded(text);
  const matched: SyncPlace[] = [];
  const unmatched: number[] = [];
  let cursor = 0;
  spans.forEach((sp, index) => {
    const needle = folded(sp.text).s;
    const pos = needle === '' ? -1 : hay.s.indexOf(needle, cursor);
    if (pos < 0) { unmatched.push(index); return; }
    const last = pos + needle.length - 1;
    const lastChar = hay.at[last]!;
    /* Das Ende hinter das letzte Zeichen (ein Zeichen ausserhalb der BMP hat zwei Einheiten). */
    const cp = text.codePointAt(lastChar) ?? 0;
    matched.push({ span: index, from: hay.at[pos]!, to: lastChar + (cp > 0xffff ? 2 : 1) });
    cursor = pos + needle.length;
  });
  return { matched, unmatched };
}

/* -- Prüfen und Abspielen ------------------------------------------------------------------------------------------------------- */

export type SyncIssueReason = 'order' | 'reversed' | 'pastEnd';

export interface SyncIssue {
  readonly span: number;
  readonly reason: SyncIssueReason;
}

/**
 * WAS AN DEN ZEITEN NICHT STIMMT: `reversed` — eine Spanne endet vor ihrem Anfang; `order` — sie beginnt vor der vorigen; `pastEnd` —
 * sie endet hinter dem Ende des Mediums (`duration`, Sekunden; `null`: unbekannt — dann nicht geprüft). Eine Zehntelsekunde Spiel.
 */
export function syncIssues(spans: readonly SyncSpan[], duration: number | null): SyncIssue[] {
  const out: SyncIssue[] = [];
  spans.forEach((s, i) => {
    if (s.t[1] < s.t[0]) out.push({ span: i, reason: 'reversed' });
    if (i > 0 && s.t[0] < spans[i - 1]!.t[0]) out.push({ span: i, reason: 'order' });
    if (duration !== null && s.t[1] > duration + 0.1) out.push({ span: i, reason: 'pastEnd' });
  });
  return out;
}

/** Welche Spanne zur Sekunde `at` läuft (die letzte, die begonnen hat und noch nicht zu Ende ist) — `-1`: keine. */
export function spanAt(spans: readonly SyncSpan[], at: number): number {
  let hit = -1;
  spans.forEach((s, i) => { if (s.t[0] <= at && at < s.t[1]) hit = i; });
  return hit;
}

/** Die Spannen, die in [from, to) einer langen Aufnahme liegen (eine VTT für die ganze Folge → die einer Folie). */
export const spansWithin = (spans: readonly SyncSpan[], from: number, to: number | null): SyncSpan[] =>
  spans.filter((s) => s.t[0] >= from - 0.05 && (to === null || s.t[0] < to));
