/**
 * 2026-12-22 — THE HAND, VISIBLE (order §6.3, ledger T5, T6): a chip at the lower edge of the object with the letter, the colour and the
 * name of the tool in the hand (`L · Listeners ⇄ ×`). It is the second signal beside the lit category; on a desktop the cursor over the
 * object is the third. ⇄ (key X) swaps the last two tools, × (or Esc) puts it down. A group in the hand can be renamed and recoloured
 * from here (✎).
 */

import { useT } from '../../../../core/i18n';
import { Icon } from '../../../../ui/icons';
import type { BenchController } from '../useBench';
import { Swatch } from './bits';

export function HandChip({ bench }: { readonly bench: BenchController }) {
  const t = useT();
  const h = bench.held;
  const previous = bench.hand.previous;
  if (h === null) {
    if (previous === null) return null;
    /* nothing in the hand: ⇄ alone brings the last tool back */
    return (
      <div className="bn-hand is-empty" data-bn-hand="">
        <button type="button" className="bn-icon" onClick={() => bench.swap()} aria-label={t('bench.hand.back')} title={t('bench.hand.back')} aria-keyshortcuts="X" data-bn-swap=""><Icon name="shuffle" /></button>
      </div>
    );
  }
  const g = h.group;
  return (
    <div className="bn-hand" role="status" aria-label={t('bench.hand.holding', { name: h.label })} data-bn-hand={h.held.tool} data-bn-hand-bound={h.held.bound === null ? undefined : Object.values(h.held.bound).join(',')}>
      <Swatch color={h.color} letter={h.letter} />
      <span className="bn-hand-name">{h.label}</span>
      {bench.waitingSecond && <span className="bn-hand-wait">{t('bench.hand.second')}</span>}
      {g !== null && (
        <button type="button" className="bn-icon" onClick={() => bench.openPanel({ kind: 'group', id: g.id })} aria-label={t('bench.groups.edit', { name: g.name })} title={t('bench.groups.edit', { name: g.name })} data-bn-group-edit={g.id}>
          <Icon name="edit" />
        </button>
      )}
      {previous !== null && (
        <button type="button" className="bn-icon" onClick={() => bench.swap()} aria-label={t('bench.hand.swap')} title={t('bench.hand.swap')} aria-keyshortcuts="X" data-bn-swap=""><Icon name="shuffle" /></button>
      )}
      <button type="button" className="bn-icon" onClick={() => bench.drop()} aria-label={t('bench.hand.drop')} title={t('bench.hand.drop')} aria-keyshortcuts="Escape" data-bn-drop=""><Icon name="x" /></button>
    </div>
  );
}

/** The chip of the touched thing (`R4 · 18 kΩ`, `Listeners · v. 28`): a tap unfolds its properties where the tray was. */
export function PropsChip({ bench }: { readonly bench: BenchController }) {
  const t = useT();
  const p = bench.props();
  if (p === null) return null;
  const open = bench.panel?.kind === 'props';
  return (
    <button type="button" className={`bn-props-chip${open ? ' is-open' : ''}`} aria-expanded={open} onClick={() => bench.openPanel(open ? null : { kind: 'props' })}
      aria-label={t('bench.props.open', { name: p.chip })} data-bn-props-chip="">
      <span className="bn-props-word">{p.chip}</span>
      <Icon name={open ? 'down' : 'up'} />
    </button>
  );
}
