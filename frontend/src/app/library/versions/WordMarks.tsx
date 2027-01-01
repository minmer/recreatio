/**
 * VERSIONS — MARKING WORDS with a finger, a mouse or the keys. One tap marks a word, the next tap marks everything up to there, the third begins
 * anew. Keys: arrows go from word to word and from line to line, Shift takes the words along, Esc lets go.
 */
import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type MouseEvent } from 'react';

import { wordSpans } from '../words';
import type { VUnit } from './types';

/** First and last marked word, counted from 0. */
export type Marks = readonly [number, number] | null;
const SIGN: Readonly<Record<string, string>> = { mediant: '*', flex: '†', pause: '/' };

export function WordMarks({ text, units, marks, onMarks, label, unsure }: { text: string; units: readonly VUnit[]; marks: Marks; onMarks: (m: Marks) => void; label: string; unsure?: readonly string[] }) {
  const base = useId(), spans = useMemo(() => wordSpans(text), [text]);
  const [at, setAt] = useState(0), anchor = useRef(0), drag = useRef<number | null>(null), moved = useRef(false);
  const rows = useMemo(() => units.map((u) => ({ unit: u, words: spans.flatMap(([a], i) => (a >= u.at && a < u.to ? [i] : [])) })), [units, spans]);
  const from = (a: number, b: number): Marks => [Math.min(a, b), Math.max(a, b)];
  const wordOf = (target: EventTarget | null): number | null => { const el = (target as Element | null)?.closest?.('[data-w]'); return el === null || el === undefined ? null : Number(el.getAttribute('data-w')); };
  const go = (n: number, take: boolean) => {
    const to = Math.max(0, Math.min(spans.length - 1, n));
    if (!take) anchor.current = to; else if (marks === null) anchor.current = at;
    setAt(to); onMarks(from(anchor.current, to));
    document.getElementById(`${base}-${to}`)?.scrollIntoView({ block: 'nearest' });
  };
  const onKey = (e: KeyboardEvent) => {
    const row = rows.findIndex((r) => r.words.includes(at)), col = row < 0 ? 0 : rows[row]!.words.indexOf(at);
    const line = (d: number): number => { let r = row + d; while (rows[r] !== undefined && rows[r]!.words.length === 0) r += d; const w = rows[r]?.words; return w === undefined ? at : w[Math.min(col, w.length - 1)]!; };
    const to = e.key === 'ArrowRight' ? at + 1 : e.key === 'ArrowLeft' ? at - 1 : e.key === 'ArrowDown' ? line(1) : e.key === 'ArrowUp' ? line(-1)
      : e.key === 'Home' ? rows[row]?.words[0] ?? 0 : e.key === 'End' ? rows[row]?.words.slice(-1)[0] ?? 0 : null;
    if (e.key === 'Escape' && marks !== null) { e.preventDefault(); e.stopPropagation(); onMarks(null); return; }
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); go(at, e.shiftKey); return; }
    if (to === null || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault(); go(to, e.shiftKey);
  };
  const onDown = (e: PointerEvent) => {
    moved.current = false;
    const w = e.pointerType === 'mouse' && e.button === 0 && !e.shiftKey ? wordOf(e.target) : null;
    drag.current = w;
  };
  const onOver = (e: PointerEvent) => {
    if (drag.current === null || (e.buttons & 1) === 0) return;
    const w = wordOf(e.target);
    if (w === null || (w === drag.current && !moved.current)) return;
    moved.current = true; anchor.current = drag.current; setAt(w); onMarks(from(drag.current, w));
  };
  const onClick = (e: MouseEvent) => {
    drag.current = null;
    if (moved.current) { moved.current = false; return; }
    const w = wordOf(e.target);
    if (w === null) return;
    const second = marks !== null && marks[0] === marks[1] && marks[0] !== w;
    if (e.shiftKey || second) { const a = e.shiftKey ? anchor.current : marks![0]; anchor.current = a; setAt(w); onMarks(from(a, w)); return; }
    anchor.current = w; setAt(w); onMarks([w, w]);
  };
  const on = (i: number): boolean => marks !== null && marks[0] <= i && i <= marks[1];
  return (
    <div className="ver-marks" role="listbox" aria-multiselectable="true" aria-label={label} tabIndex={0} aria-activedescendant={`${base}-${at}`} onKeyDown={onKey} onPointerDown={onDown} onPointerOver={onOver} onClick={onClick}>
      {rows.map(({ unit, words }, r) => {
        let pos = unit.at;
        const end = unit.end === undefined ? undefined : SIGN[unit.end];
        return (
          <p key={unit.id ?? r} role="presentation" className={`ver-row${unit.end === 'verse' || unit.end === 'stanza' || unit.end === 'part' ? ' is-end' : ''}${unit.id !== undefined && unsure?.includes(unit.id) ? ' is-unsure' : ''}`}>
            {(unit.label ?? unit.verse) !== undefined && <span className="ver-label" aria-hidden="true">{unit.label ?? unit.verse}</span>}
            {words.map((i) => {
              const [a, b] = spans[i]!, before = text.slice(pos, a);
              pos = b;
              return <span key={i} role="presentation">{before}<span id={`${base}-${i}`} data-w={i} role="option" aria-selected={on(i)} className={`ver-w${on(i) ? ' is-on' : ''}${i === at ? ' is-at' : ''}`}>{text.slice(a, b)}</span></span>;
            })}
            {text.slice(pos, unit.to)}{end !== undefined && <span className="lit-mark" aria-hidden="true">{'\u00a0'}{end}</span>}
          </p>
        );
      })}
    </div>
  );
}
