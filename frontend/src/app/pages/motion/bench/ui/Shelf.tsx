/**
 * 2026-12-22 — THE SHELF (order §8, ledger S1): what can be laid beside the object — the other objects of the bench and the resources
 * of the worksheet (the one who built the bench opens those). Opened by the object's name ▾ (or a tool that opens the shelf). The first
 * object stays; the second is laid BELOW it on an upright phone and BESIDE it on a wide screen; at most two — a third replaces the
 * second, and each keeps its place.
 */

import { useT } from '../../../../core/i18n';
import { Icon } from '../../../../ui/icons';
import type { BenchController } from '../useBench';
import { KitIcon } from './bits';

export function Shelf({ bench, slot }: { readonly bench: BenchController; readonly slot: 0 | 1 }) {
  const t = useT();
  const objects = [...bench.objects.values()];
  const entries = [
    ...objects.map((x) => ({ id: x.id, label: x.name, icon: 'file', on: bench.shown.includes(x.id) })),
    ...bench.shelf.map((s) => ({ id: s.id, label: s.label, icon: s.icon ?? 'book', on: false }))
  ];
  return (
    <section className="bn-shelf" aria-label={t('bench.shelf.title')} data-bn-shelf={slot}>
      <div className="bn-ask-head">
        <span className="bn-ask-title">{slot === 0 ? t('bench.shelf.title') : t('bench.shelf.replace')}</span>
        <button type="button" className="bn-icon" onClick={() => bench.openPanel(null)} aria-label={t('bench.close')} title={t('bench.close')}><Icon name="down" /></button>
      </div>
      <div className="bn-tray-list">
        {entries.map((e) => (
          <button key={e.id} type="button" className={`bn-chip${e.on ? ' is-held' : ''}`} aria-pressed={e.on} disabled={e.on}
            onClick={() => { bench.lay(e.id, 1); bench.openPanel(null); }} data-bn-shelf-entry={e.id}>
            <KitIcon name={e.icon} />
            <span className="bn-chip-word">{e.label}</span>
            {e.on && <span className="bn-chip-left">{t('bench.shelf.lying')}</span>}
          </button>
        ))}
        {entries.length <= 1 && <p className="bn-tray-empty">{t('bench.shelf.empty')}</p>}
      </div>
    </section>
  );
}
