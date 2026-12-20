/**
 * DAS TRANSKRIPT MIT ZEITEN (2026-12-20) — was ein Programm zum Abschreiben liefert (SRT, VTT, „[12:30] …", Whisper-JSON),
 * wird ein Text, den man liest und ändert: Absätze, jeder mit der Zeit, zu der er beginnt.
 *
 * <code>
 *   [0:00] Dzisiaj słyszymy, jak Jezus …
 *
 *   [0:42] Głód, o którym mówi Ewangelia …
 * </code>
 *
 * Gespeichert ist genau dieser Text (`transcript` am Wygłoszenie, Zapis wie überall) — ein altes Transkript ohne Zeiten bleibt
 * gültig. Die Zeit führt zur Stelle im Nagranie; eine Berichtigung findet ihren Absatz über ihren Wortlaut, sonst über die Zeit.
 */

import { secondsOf, timeText } from '../sermon';

export interface Segment {
  /** Sekunden — `null`: der Absatz nennt keine Zeit. */
  readonly at: number | null;
  /** Der Absatz im Zapis, ohne die Zeit. */
  readonly text: string;
}

const STAMP = String.raw`\d{1,3}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?`;
const LEAD = new RegExp(String.raw`^\s*(?:\[(${STAMP})\]|\((${STAMP})\)|(${STAMP})(?=\s))\s*[-–—:]?\s*`, 'u');
const seconds = (stamp: string): number | null => secondsOf(stamp.replace(/[.,]\d+$/, ''));

/** Der gespeicherte Text als Absätze. Eine Zeile mit Zeit beginnt immer einen neuen. */
export function segmentsOf(transcript: string): Segment[] {
  const out: { at: number | null; lines: string[] }[] = [];
  let open = false;
  for (const line of transcript.replace(/\r\n?/g, '\n').split('\n')) {
    if (line.trim() === '') { open = false; continue; }
    const m = LEAD.exec(line);
    const at = m === null ? null : seconds(m[1] ?? m[2] ?? m[3] ?? '');
    if (m !== null && at !== null) { out.push({ at, lines: [line.slice(m[0].length)] }); open = true; continue; }
    if (open) out[out.length - 1]!.lines.push(line);
    else { out.push({ at: null, lines: [line] }); open = true; }
  }
  return out.map((s) => ({ at: s.at, text: s.lines.join('\n').trim() })).filter((s) => s.text !== '' || s.at !== null);
}

/** Die Cues eines Untertitels (SRT, VTT) oder die Stücke eines Whisper-JSON — `null`: keines davon. */
function cuesOf(raw: string): { at: number; text: string }[] | null {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (/^\s*[{[]/.test(text)) {
    try {
      const doc = JSON.parse(text) as unknown;
      const list = Array.isArray(doc) ? doc : (doc as { segments?: unknown }).segments;
      if (!Array.isArray(list)) return null;
      const cues = list.flatMap((s) => {
        const o = s as { start?: unknown; text?: unknown };
        return typeof o.start === 'number' && typeof o.text === 'string' ? [{ at: Math.floor(o.start), text: o.text.trim() }] : [];
      });
      return cues.length === 0 ? null : cues;
    } catch { return null; }
  }
  const arrow = new RegExp(String.raw`^\s*(${STAMP})\s*-->\s*${STAMP}`);
  if (!text.split('\n').some((line) => arrow.test(line))) return null;
  const out: { at: number; text: string }[] = [];
  for (const block of text.split(/\n{2,}/)) {
    const lines = block.split('\n');
    const i = lines.findIndex((line) => arrow.test(line));
    if (i < 0) continue;
    const at = seconds(arrow.exec(lines[i]!)![1]!);
    const words = lines.slice(i + 1).map((l) => l.replace(/<[^>]+>/g, '').trim()).filter((l) => l !== '').join(' ');
    if (at !== null && words !== '') out.push({ at, text: words });
  }
  return out;
}

/** Untertitel zu Absätzen: ein Absatz endet mit einem Satz nach etwa 40 Sekunden, spätestens nach 90. */
function paragraphs(cues: readonly { at: number; text: string }[]): Segment[] {
  const out: { at: number; text: string }[] = [];
  for (const cue of cues) {
    const last = out[out.length - 1];
    const long = last === undefined ? 0 : cue.at - last.at;
    if (last === undefined || long >= 90 || (long >= 40 && /[.!?…]["”»)]?$/u.test(last.text))) out.push({ ...cue });
    else last.text = `${last.text} ${cue.text}`;
  }
  return out;
}

export const segmentsText = (segments: readonly Segment[]): string =>
  segments.map((s) => `${s.at === null ? '' : `[${timeText(s.at)}] `}${s.text}`).join('\n\n');

/** WAS EINGEFÜGT WIRD, wird das gespeicherte Transkript — gleich in welcher Gestalt es kam. Gewöhnlicher Text bleibt, wie er ist. */
export function transcriptFrom(raw: string): string {
  const cues = cuesOf(raw);
  if (cues !== null) return segmentsText(paragraphs(cues));
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  return text.split('\n').some((line) => LEAD.test(line)) ? segmentsText(segmentsOf(text)) : text;
}

export const fold = (text: string): string => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l') // i18n-ignore
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/**
 * WO EINE BERICHTIGUNG STEHT: der Absatz, der ihren Wortlaut trägt (bei mehreren der nächste an ihrer Zeit), sonst der letzte,
 * der vor ihrer Zeit beginnt; `null`: sie steht nirgends (dann oben, bei allen).
 */
export function placeOf(one: { readonly at: number | null; readonly quote: string }, segments: readonly Segment[]): number | null {
  const words = fold(one.quote);
  if (words !== '') {
    const hits = segments.flatMap((s, i) => (` ${fold(s.text)} `.includes(` ${words} `) ? [i] : []));
    if (hits.length === 1) return hits[0]!;
    if (hits.length > 1) return one.at === null ? hits[0]! : hits.reduce((best, i) => (Math.abs((segments[i]!.at ?? 0) - one.at!) < Math.abs((segments[best]!.at ?? 0) - one.at!) ? i : best));
  }
  if (one.at === null) return null;
  let found: number | null = null;
  segments.forEach((s, i) => { if (s.at !== null && s.at <= one.at!) found = i; });
  return found;
}
