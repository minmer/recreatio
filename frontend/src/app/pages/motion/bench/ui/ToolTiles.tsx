/**
 * 2026-12-24 (SCREEN §7) — THE TOOLS IN THE ONE BOX: every tool of the bench at once, as tiles with icon and word (at least 72 px high),
 * the kit's categories only as small headings, no levels below them ("New group" is the last tile under its heading). One tap takes a
 * tool and the box closes. A search field only when there are more than `searchFrom` tools (or `/` asked for it); no "recently used".
 * Keys 1–9 take the first nine tools (their number stands on the tile on a device with keys). Tools that cannot be used now stay and
 * say why when touched.
 */

import { useMemo, useState } from 'react';

import { useT } from '../../../../core/i18n';
import { Icon } from '../../../../ui/icons';
import { sameHeld } from '../hand';
import type { BenchController } from '../useBench';
import { KitIcon, Swatch } from './bits';
import { searchEntries, toolTiles, type TrayEntry } from './trayModel';

export function ToolTiles({ bench, search = false, searchRef }: { readonly bench: BenchController; readonly search?: boolean; readonly searchRef?: (el: HTMLInputElement | null) => void }) {
  const t = useT();
  const [query, setQuery] = useState('');
  const all = bench.toolEntries();
  const tiles = useMemo(() => toolTiles(all), [all]);
  const searching = search || tiles.length > bench.kits.defaults.searchFrom;
  const shown: readonly TrayEntry[] = query.trim() === '' ? all : searchEntries(tiles, query);
  /* keys 1–9: the first nine tiles in the box's order */
  const keyOf = new Map(tiles.slice(0, 9).map((e, i) => [e.key, i + 1] as const));
  return (
    <section className="bn-tools" aria-label={t('bench.tools.open')} data-bn-tools={tiles.length}>
      {searching && (
        <div className="bn-box-head">
          <input ref={searchRef} className="bn-search" type="search" value={query} onChange={(e) => setQuery(e.currentTarget.value)}
            placeholder={t('bench.tools.search')} aria-label={t('bench.tools.search')} data-bn-search="" />
        </div>
      )}
      <div className="bn-tiles" role="group" data-bn-entries={shown.length}>
        {shown.length === 0 && <p className="bn-tray-empty">{query.trim() === '' ? t('bench.tools.none') : t('bench.tray.nothingFound')}</p>}
        {shown.map((e) => <Tile key={e.key} bench={bench} entry={e} n={keyOf.get(e.key) ?? null} />)}
      </div>
    </section>
  );
}

function Tile({ bench, entry, n }: { readonly bench: BenchController; readonly entry: TrayEntry; readonly n: number | null }) {
  const t = useT();
  if (entry.kind === 'heading') return <h3 className="bn-tiles-heading">{entry.label}</h3>;
  if (entry.kind === 'missing') return <span className="bn-tile is-missing" data-bn-missing={entry.name}>{t('bench.tray.missing', { name: entry.name })}</span>;
  if (entry.kind === 'group') return null;
  const can = bench.usableEntry(entry);
  const held = 'held' in entry && sameHeld(bench.hand.held, entry.held);
  const on = entry.kind === 'each' && entry.each === 'layers' && entry.on;
  return (
    <button type="button" className={`bn-tile${held || on ? ' is-on' : ''}${can.ok ? '' : ' is-off'}`}
      aria-pressed={entry.kind === 'each' && entry.each === 'layers' ? on : held} aria-disabled={can.ok ? undefined : true}
      aria-keyshortcuts={n === null ? undefined : String(n)} onClick={() => bench.takeEntry(entry, true)}
      data-bn-entry={entry.kind === 'new' ? `new:${entry.name}` : entry.held.tool}
      data-bn-bound={'held' in entry && entry.held.bound !== null ? Object.values(entry.held.bound).join(',') : undefined} data-bn-why={can.ok ? undefined : can.why}>
      {entry.kind === 'each' && entry.group !== null ? <Swatch color={entry.group.color} letter={entry.group.letter} />
        : entry.kind === 'new' ? <Icon name="plus" /> : <KitIcon name={entry.icon} />}
      <span className="bn-tile-word">{entry.label}</span>
      {entry.kind === 'each' && entry.left !== null && <span className="bn-tile-why">{t('bench.tray.left', { count: entry.left })}</span>}
      {!can.ok && can.why !== '' && <span className="bn-tile-why">{can.why}</span>}
      {n !== null && <kbd className="bn-tile-key" aria-hidden="true">{n}</kbd>}
    </button>
  );
}
