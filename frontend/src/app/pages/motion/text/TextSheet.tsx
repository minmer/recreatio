/**
 * 2026-12-26 — ONE TEXT AS A SHEET ON THE TABLE (`textTable.ts`): its head always there — the name folds and unfolds it, two buttons
 * give it more or less room, the grip moves it — and below the head the text, which scrolls inside when it is longer than its room.
 * Everything the grip's drag does its arrow keys do too, and a tap on it opens the buttons for the same steps.
 */

import type { KeyboardEvent, PointerEvent as ReactPointerEvent, ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { Icon, type IconName } from '../../../ui/icons';
import type { SheetSize, SheetWay } from './textTable';

const WAYS: readonly { readonly way: SheetWay; readonly icon: IconName; readonly key: string }[] = [
  { way: 'up', icon: 'up', key: 'ArrowUp' }, { way: 'down', icon: 'down', key: 'ArrowDown' }, { way: 'left', icon: 'back', key: 'ArrowLeft' }, { way: 'right', icon: 'ahead', key: 'ArrowRight' }
];

export interface TextSheetProps {
  readonly id: string;
  readonly name: string;
  readonly folded: boolean;
  /** The pieces marked in it (told while it is folded). */
  readonly marks: number;
  readonly size: SheetSize;
  readonly can: { readonly bigger: boolean; readonly smaller: boolean };
  /** The ways it can go from here; `beside`: there are columns to its side. */
  readonly ways: ReadonlySet<SheetWay>;
  readonly beside: boolean;
  /** Its buttons to move it are open. */
  readonly placing: boolean;
  readonly held: boolean;
  readonly dropBefore: boolean;
  readonly onFold: () => void;
  readonly onSize: (by: 1 | -1) => void;
  readonly onPlacing: () => void;
  readonly onMove: (way: SheetWay, from: 'grip' | 'button') => void;
  readonly grip: { readonly onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => void; readonly onPointerMove: (e: ReactPointerEvent<HTMLButtonElement>) => void; readonly onPointerUp: (e: ReactPointerEvent<HTMLButtonElement>) => void; readonly onPointerCancel: (e: ReactPointerEvent<HTMLButtonElement>) => void };
  readonly children: ReactNode;
}

export function TextSheet(p: TextSheetProps) {
  const t = useT();
  const key = (e: KeyboardEvent<HTMLButtonElement>) => {
    const way = WAYS.find((x) => x.key === e.key);
    if (way === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    e.stopPropagation();
    if (p.ways.has(way.way)) p.onMove(way.way, 'grip');
  };
  const cls = ['txo-sheet', `is-size-${p.size}`, ...(p.folded ? ['is-folded'] : []), ...(p.held ? ['is-held'] : []), ...(p.dropBefore ? ['is-drop'] : [])].join(' ');
  return (
    <article className={cls} data-sheet={p.id}>
      <header className="txo-sheet-head">
        <h4 className="txo-sheet-h">
          <button type="button" className="txo-sheet-name" aria-expanded={!p.folded} onClick={p.onFold} data-sheet-fold="">
            <Icon name="chevron" />
            <span className="txo-sheet-title">{p.name}</span>
            {p.folded && p.marks > 0 && <span className="txo-sheet-marks">{t('textLab.sheet.marks', { count: p.marks })}</span>}
          </button>
        </h4>
        {!p.folded && (
          <>
            <button type="button" className="txo-btn" onClick={() => p.onSize(-1)} disabled={!p.can.smaller} aria-label={t('textLab.sheet.smaller', { name: p.name })} title={t('textLab.sheet.smaller', { name: p.name })} data-sheet-size="-1"><Icon name="lower" /></button>
            <button type="button" className="txo-btn" onClick={() => p.onSize(1)} disabled={!p.can.bigger} aria-label={t('textLab.sheet.bigger', { name: p.name })} title={t('textLab.sheet.bigger', { name: p.name })} data-sheet-size="1"><Icon name="taller" /></button>
          </>
        )}
        <button type="button" className="txo-btn txo-grip" aria-label={t('textLab.sheet.grip', { name: p.name })} title={t('textLab.sheet.grip', { name: p.name })} aria-expanded={p.placing}
          onClick={p.onPlacing} onKeyDown={key} {...p.grip} data-sheet-grip=""><Icon name="grip" /></button>
      </header>
      {p.placing && (
        <div className="txo-sheet-ways" role="group" aria-label={t('textLab.sheet.move', { name: p.name })}>
          {WAYS.filter((x) => p.beside || x.way === 'up' || x.way === 'down').map((x) => (
            <button key={x.way} type="button" className="txo-btn" disabled={!p.ways.has(x.way)} onClick={() => p.onMove(x.way, 'button')} aria-label={t(`textLab.sheet.${x.way}`)} title={t(`textLab.sheet.${x.way}`)} data-sheet-way={x.way}><Icon name={x.icon} /></button>
          ))}
        </div>
      )}
      {!p.folded && <div className="txo-sheet-body">{p.children}</div>}
    </article>
  );
}
