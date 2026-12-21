/**
 * 2026-12-21 — A STRUCTURE BUILT FROM A TEXT'S SEGMENTS (a tower: one top, then pairs; or a list), drawn from the top down. Each
 * stone is its segment's first and last word; tapping it shows the words in the text and opens the tools of its level (▲ ▼ and ×).
 * A level is moved by its grip (a finger or the mouse, arrow keys) or by ▲ ▼. Under it the kit's readouts (how much of the passage it covers).
 */

import { useRef, useState } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { toNum, type Val } from '../expr';
import { feel } from '../scene/feel';
import { numberText } from '../scene/visual';
import type { TextStructureKind } from './textModel';
import type { TextRun, TextSeg } from './textRun';

export interface TextStructureProps {
  readonly run: TextRun;
  readonly kind: TextStructureKind;
  readonly locked: boolean;
  readonly excerpt: (g: TextSeg) => string;
  readonly tone: (g: TextSeg) => string;
  readonly letter: (g: TextSeg) => string;
  readonly onFlash: (segId: string) => void;
}

export function TextStructure({ run, kind, locked, excerpt, tone, letter, onFlash }: TextStructureProps) {
  const t = useT();
  const levels = run.state().builds[kind.id] ?? [];
  const rows = useRef<HTMLOListElement>(null);
  /* the level last touched: it stays the same one when it moves */
  const [open, setOpen] = useState<string | null>(null);
  const [held, setHeld] = useState<{ readonly from: number; readonly to: number } | null>(null);
  const rowAt = (y: number): number => {
    const all = [...(rows.current?.children ?? [])];
    const i = all.findIndex((r) => y < r.getBoundingClientRect().bottom);
    return i < 0 ? all.length - 1 : i;
  };
  const move = (a: number, b: number) => { if (run.moveLevel(kind.id, a, b)) feel('place'); };
  const readouts = run.world.kit.readouts.filter((r) => r.of === kind.id);
  const values: Record<string, Val> = readouts.length === 0 || levels.length === 0 ? {} : run.structureValues(kind.id);
  const stone = (sid: string, tools: boolean) => {
    const g = run.seg(sid);
    return g === undefined ? null : (
      <span key={sid} className={`tx-stone${tone(g)}`}>
        <button type="button" className="tx-stone-words" onClick={() => { onFlash(sid); setOpen(sid); }} data-tx-stone={sid}>
          {letter(g) !== '' && <span className="tx-letter" aria-hidden="true">{letter(g)}</span>}<span>{excerpt(g)}</span>
        </button>
        {tools && <button type="button" className="sc-insp-close" aria-label={t('textLab.unstack', { words: excerpt(g) })} onClick={() => run.unstack(kind.id, sid)}>×</button>}
      </span>
    );
  };
  return (
    <section className={`tx-build is-${kind.type}`} aria-label={kind.label} data-tx-build={kind.id}>
      <h4 className="lv-group-label">{kind.label}</h4>
      {levels.length === 0 && <p className="tx-small">{t('textLab.empty', { name: kind.label })}</p>}
      <ol ref={rows} className="tx-levels">
        {levels.map((l, i) => {
          const tools = !locked && open !== null && l.includes(open);
          return (
          <li key={l.join('|')} className={`tx-level${held?.from === i ? ' is-held' : ''}${held !== null && held.to === i && held.from !== i ? ' is-over' : ''}`} data-tx-level={i}>
            {!locked && levels.length > 1 && (
              <button type="button" className="tx-grip" aria-label={t('textLab.level', { n: i + 1 })}
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setHeld({ from: i, to: i }); }}
                onPointerMove={(e) => { if (held !== null) { const to = rowAt(e.clientY); if (to !== held.to) setHeld({ from: held.from, to }); } }}
                onPointerUp={() => { if (held !== null) move(held.from, held.to); setHeld(null); }}
                onPointerCancel={() => setHeld(null)}
                onKeyDown={(e) => { if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return; e.preventDefault(); move(i, e.key === 'ArrowUp' ? i - 1 : i + 1); }}><Icon name="dots" /></button>
            )}
            <span className="tx-stones">{l.map((sid) => stone(sid, tools))}</span>
            {tools && levels.length > 1 && (
              <span className="tx-move">
                <button type="button" disabled={i === 0} aria-label={t('textLab.up')} onClick={() => move(i, i - 1)}><Icon name="up" /></button>
                <button type="button" disabled={i === levels.length - 1} aria-label={t('textLab.down')} onClick={() => move(i, i + 1)}><Icon name="down" /></button>
              </span>
            )}
          </li>
          );
        })}
      </ol>
      {levels.length > 0 && readouts.length > 0 && <p className="tx-small">{readouts.map((r) => `${r.label}: ${numberText(toNum(values[r.id] ?? NaN), 2, r.unit)}`).join(' · ')}</p>}
    </section>
  );
}
