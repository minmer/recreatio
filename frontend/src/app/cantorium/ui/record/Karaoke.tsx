/**
 * 2026-12-25 — THE KARAOKE LINE (documentation/CANTORIUM.md "Live help while singing", order §8): the notes of the voice being sung
 * as bars in pitch over time, with their syllables, and the live pitch line of the singer over them; the view scrolls with the
 * playhead (at a third of the width). Used while recording (the armed track's voice) and in practice (where a note's bar takes the
 * colour of its result after each phrase).
 *
 * The live line comes from the writer's light tracker (`engine/liveFeed.ts`): it may drop frames when the page is busy — the line
 * then has a gap — while the recording itself never loses audio. Drawn on a canvas in animation frames; the voice's colours are
 * read from the element (`--ct-voice`, `--ct-voice-soft`, `ui/voices.ts`), the rest from the page's tokens. Browser view.
 */

import { useEffect, useRef } from 'react';
import { useT } from '../../../core/i18n';
import type { TimedNote } from '../../../music/score/score';

/** One live pitch point in session time. */
export interface LivePoint {
  readonly s: number;
  /** Cents on the MIDI scale (6000 = C4), NaN where there is no pitch. */
  readonly cents: number;
}

/** The live line, appended to by the caller (frames older than the view are dropped by `trimLine`). */
export interface LiveLine {
  points: LivePoint[];
}

export type NoteMark = 'hit' | 'near' | 'miss';

const KEEP_S = 40;
/** A leap between two live frames larger than this (a fifth) breaks the line. */
const LEAP_CENTS = 700;

/** Drop what lies far behind the playhead. */
function trimLine(line: LiveLine, now: number): void {
  if (line.points.length > 4000 || (line.points[0] !== undefined && now - line.points[0].s > KEEP_S)) {
    line.points = line.points.filter((p) => now - p.s <= KEEP_S / 2);
  }
}

interface Colours { voice: string; soft: string; ink: string; muted: string; line: string; ground: string; ok: string; warn: string; danger: string; font: string }

export function Karaoke({ notes, now, line, marks, windowS = 8, voiceClass, label }: {
  notes: readonly TimedNote[];
  /** The session time to draw at (the playhead). */
  now: () => number;
  line: LiveLine;
  /** Practice: the result of each scored note by its id. */
  marks?: { readonly current: ReadonlyMap<string, NoteMark> };
  windowS?: number;
  /** The voice's colour class (`ui/voices.ts` `voiceClass`). */
  voiceClass: string;
  label: string;
}) {
  const t = useT();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const nowRef = useRef(now);
  nowRef.current = now;

  useEffect(() => {
    const el = canvas.current;
    if (el === null) return undefined;
    let c: Colours = { voice: '#2a6', soft: '#cfe', ink: '#222', muted: '#777', line: '#ddd', ground: '#fafafa', ok: '#2a6', warn: '#c80', danger: '#c33', font: 'sans-serif' };
    let dpr = 1;
    const read = () => {
      const cs = getComputedStyle(el);
      const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
      c = {
        voice: v('--ct-voice', c.voice), soft: v('--ct-voice-soft', c.soft), ink: v('--wk-ink', c.ink), muted: v('--wk-muted', c.muted),
        line: v('--wk-line', c.line), ground: v('--wk-surface', c.ground), ok: v('--wk-ok', c.ok), warn: v('--wk-warn', c.warn), danger: v('--wk-danger', c.danger),
        font: v('--wk-font', c.font)
      };
      const r = el.getBoundingClientRect();
      dpr = window.devicePixelRatio || 1;
      el.width = Math.max(1, Math.round(r.width * dpr));
      el.height = Math.max(1, Math.round(r.height * dpr));
    };
    read();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(read);
    watch?.observe(el);
    const dark = new MutationObserver(read);
    dark.observe(document.documentElement, { attributes: true, attributeFilter: ['data-mode', 'data-scheme'] });

    /* The pitch range: the voice's notes with a margin, else the singer's line, else two octaves around C4. */
    let lo = Infinity, hi = -Infinity;
    for (const n of notes) if (n.unpitched !== true) { lo = Math.min(lo, n.midi * 100); hi = Math.max(hi, n.midi * 100); }
    const fixed = Number.isFinite(lo);
    if (!fixed) { lo = 4800; hi = 7200; }

    let frame = 0;
    const draw = () => {
      const g = el.getContext('2d');
      const w = el.width, h = el.height;
      if (g !== null && w > 1 && h > 1) {
        const at = nowRef.current();
        trimLine(line, at);
        let rlo = lo, rhi = hi;
        if (!fixed) for (const p of line.points) if (Number.isFinite(p.cents) && at - p.s < windowS) { rlo = Math.min(rlo, p.cents); rhi = Math.max(rhi, p.cents); }
        const top = rhi + 400, bottom = rlo - 400;
        const t0 = at - windowS / 3;
        const xOf = (s: number) => ((s - t0) / windowS) * w;
        const yOf = (cents: number) => ((top - cents) / (top - bottom)) * h;
        const semi = h / ((top - bottom) / 100);
        g.clearRect(0, 0, w, h);
        g.fillStyle = c.ground;
        g.fillRect(0, 0, w, h);
        /* Semitone lines, the Cs stronger. */
        for (let m = Math.ceil(bottom / 100); m <= Math.floor(top / 100); m += 1) {
          g.fillStyle = c.line;
          g.globalAlpha = m % 12 === 0 ? 0.9 : 0.35;
          g.fillRect(0, Math.round(yOf(m * 100)), w, 1);
        }
        g.globalAlpha = 1;
        /* The target notes with their syllables. */
        const size = Math.max(10 * dpr, Math.min(15 * dpr, semi * 0.9));
        g.font = `${Math.round(size)}px ${c.font}`;
        g.textBaseline = 'top';
        for (const n of notes) {
          if (n.end < t0 || n.start > t0 + windowS || n.unpitched === true) continue;
          const x = xOf(n.start), x2 = xOf(n.end), y = yOf(n.midi * 100 + 50);
          const mark = marks?.current.get(n.id);
          g.fillStyle = mark === 'hit' ? c.ok : mark === 'near' ? c.warn : mark === 'miss' ? c.danger : c.soft;
          g.globalAlpha = mark === undefined ? 1 : 0.55;
          g.fillRect(x, y, Math.max(2, x2 - x - 1), Math.max(3, semi));
          g.globalAlpha = 1;
          g.strokeStyle = c.voice;
          g.lineWidth = dpr;
          g.strokeRect(x + 0.5, y + 0.5, Math.max(2, x2 - x - 1), Math.max(3, semi));
          if (n.lyric !== undefined && n.lyric !== '') {
            g.fillStyle = c.ink;
            g.fillText(n.syllabic === 'begin' || n.syllabic === 'middle' ? `${n.lyric}-` : n.lyric, x + 2 * dpr, y + Math.max(3, semi) + 2 * dpr);
          }
        }
        /* The live pitch line (gaps where frames were dropped or nothing was sung, and at a leap of more than a fifth between two
           frames — an onset or a tracking slip, never a sung line). */
        g.strokeStyle = c.voice;
        g.lineWidth = 2.5 * dpr;
        g.lineJoin = 'round';
        g.beginPath();
        let prev: LivePoint | null = null;
        for (const p of line.points) {
          if (p.s < t0 - 0.2 || p.s > at + 0.05) { prev = null; continue; }
          if (!Number.isFinite(p.cents)) { prev = null; continue; }
          const x = xOf(p.s), y = yOf(p.cents);
          if (prev === null || p.s - prev.s > 0.08 || Math.abs(p.cents - prev.cents) > LEAP_CENTS) g.moveTo(x, y); else g.lineTo(x, y);
          prev = p;
        }
        g.stroke();
        /* The playhead. */
        g.fillStyle = c.ink;
        g.globalAlpha = 0.6;
        g.fillRect(Math.round(xOf(at)), 0, Math.max(1, dpr), h);
        g.globalAlpha = 1;
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); watch?.disconnect(); dark.disconnect(); };
  }, [notes, line, marks, windowS]);

  return (
    <div className={`ct-karaoke ${voiceClass}`} data-ct="karaoke">
      <canvas ref={canvas} className="ct-karaoke-canvas" role="img" aria-label={label} />
      {notes.length === 0 && <span className="ct-karaoke-note ct-muted">{t('cantoriumRecord.karaoke.noNotes')}</span>}
    </div>
  );
}
