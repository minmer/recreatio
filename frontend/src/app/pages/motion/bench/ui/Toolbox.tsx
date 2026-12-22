/**
 * 2026-12-22 — THE TOOLBOX (order §6.1, ledger T1, T6): up to five categories, always in the same place, icon AND word, all from the
 * toolbox kit. A category that appears later (`from`) has its place from the start (kept empty until then), so nothing moves when it
 * comes. The category that holds the tool in the hand is LIT (one of the two signals, the hand chip is the other); the one whose tray
 * is open is pressed. Keys 1–5 (the bench listens for them).
 */

import { useT } from '../../../../core/i18n';
import type { ToolCategory } from '../benchTypes';
import { KitIcon } from './bits';

export interface ToolboxProps {
  readonly categories: readonly ToolCategory[];
  /** Has the category appeared (`from`)? */
  readonly reached: (cat: ToolCategory) => boolean;
  /** The category whose tray is open, the one that holds the tool in the hand. */
  readonly open: string | null;
  readonly lit: string | null;
  readonly onTap: (id: string) => void;
}

/** Never more than five: the import check refuses a sixth; a sixth that comes anyway is not drawn. */
export const MAX_CATEGORIES = 5;

export function Toolbox({ categories, reached, open, lit, onTap }: ToolboxProps) {
  const t = useT();
  const cats = categories.slice(0, MAX_CATEGORIES);
  return (
    <div className="bn-box" role="toolbar" aria-label={t('bench.toolbox')} data-bn-box={cats.length}>
      {cats.map((c, i) => {
        const here = reached(c);
        return (
          <button key={c.id} type="button" className={`bn-cat${lit === c.id ? ' is-lit' : ''}${here ? '' : ' is-later'}`} disabled={!here} aria-hidden={here ? undefined : true}
            aria-expanded={open === c.id} aria-keyshortcuts={String(i + 1)} onClick={() => onTap(c.id)} data-bn-cat={c.id} data-bn-lit={lit === c.id || undefined}>
            <KitIcon name={c.icon} />
            <span className="bn-cat-word">{c.label}</span>
          </button>
        );
      })}
    </div>
  );
}
