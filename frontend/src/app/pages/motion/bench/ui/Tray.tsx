/**
 * 2026-12-22 — THE TRAY of a category (order §6.2, ledger T2–T4, T9, T12): directly above the toolbox.
 *
 *   low    one row (groups, link kinds, a find field): it STAYS open while one works — changing between its tools is one tap
 *   high   several rows (parts, blocks, the shelf): it CLOSES when something is taken, so the object is free again; at most the
 *          kit's `trayMax` of the height
 *   group  a group of tools opens in the same tray ("‹ <group>" goes back) — never a fourth level
 *   search from `searchFrom` entries (with "recently used" in front); across all categories from `searchAllFrom` tools
 *
 * Tools that cannot be used now stay visible and say why when touched. The entries stand in the kit's order; only "recently used"
 * follows use, in its own row.
 */

import { useMemo, useState } from 'react';

import { useT } from '../../../../core/i18n';
import { Icon } from '../../../../ui/icons';
import type { ToolCategory } from '../benchTypes';
import { heldKey, sameHeld, type Held } from '../hand';
import type { BenchController } from '../useBench';
import { KitIcon, Swatch } from './bits';
import { allTools, entriesOf, nodesAt, searchEntries, trayHeight, type TrayContext, type TrayEntry } from './trayModel';

export interface TrayProps {
  readonly bench: BenchController;
  readonly category: ToolCategory;
  readonly categories: readonly ToolCategory[];
  readonly path: readonly string[];
  readonly ctx: TrayContext;
  /** The key `/` asked for a search: across every category, whatever the number of tools. */
  readonly searchAll?: boolean;
  /** The search field (the key `/` puts the cursor there). */
  readonly searchRef?: (el: HTMLInputElement | null) => void;
}

/** The label of a group of tools on the path (for "‹ <group>"). */
function groupLabel(cat: ToolCategory, path: readonly string[]): string {
  if (path.length === 0) return cat.label;
  const parent = nodesAt(cat, path.slice(0, -1)) ?? [];
  const g = parent.find((n) => 'nodes' in n && n.id === path[path.length - 1]);
  return g !== undefined && 'label' in g ? g.label : cat.label;
}

export function Tray({ bench, category, categories, path, ctx, searchAll = false, searchRef }: TrayProps) {
  const t = useT();
  const [query, setQuery] = useState('');
  const d = bench.kits.defaults;
  const here = useMemo(() => entriesOf(category, path, ctx), [category, path, ctx]);
  const everything = useMemo(() => allTools(categories, ctx), [categories, ctx]);
  const mine = useMemo(() => allTools([category], ctx), [category, ctx]);
  const count = here.filter((e) => e.kind !== 'heading').length;
  const across = searchAll || everything.length >= d.searchAllFrom;
  const deep = here.some((e) => e.kind === 'group');
  const searching = count > d.searchFrom || across || deep;
  const shown = query.trim() === '' ? here : searchEntries(across ? everything : mine, query);
  const height = query.trim() !== '' || deep ? 'high' : trayHeight(here, d.searchFrom);
  /* "recently used" in front: the tools of this category used last, however deep they lie */
  const recent = useMemo(() => {
    if (!(searching || deep)) return [];
    const byKey = new Map(mine.filter((e): e is Extract<TrayEntry, { held: Held }> => 'held' in e).map((e) => [heldKey(e.held), e] as const));
    return bench.hand.recent.map((h) => byKey.get(heldKey(h))).filter((e): e is Extract<TrayEntry, { held: Held }> => e !== undefined).slice(0, 4);
  }, [bench.hand.recent, mine, searching, deep]);

  const up = () => bench.openPanel({ kind: 'tray', category: category.id, path: path.slice(0, -1) });
  return (
    <section className={`bn-tray is-${height}`} aria-label={groupLabel(category, path)} data-bn-tray={category.id} data-bn-tray-height={height} data-bn-depth={path.length}>
      {(path.length > 0 || searching) && (
        <div className="bn-tray-head">
          {path.length > 0 && (
            <button type="button" className="bn-chip bn-back" onClick={up} data-bn-tray-back="">
              <Icon name="prev" /><span>{groupLabel(category, path)}</span>
            </button>
          )}
          {searching && (
            <input ref={searchRef} className="bn-search" type="search" value={query} onChange={(e) => setQuery(e.currentTarget.value)}
              placeholder={across ? t('bench.tray.searchAll') : t('bench.tray.search')} aria-label={across ? t('bench.tray.searchAll') : t('bench.tray.search')} data-bn-search="" />
          )}
        </div>
      )}
      {recent.length > 0 && query.trim() === '' && (
        <div className="bn-tray-recent" role="group" aria-label={t('bench.tray.recent')} data-bn-recent="">
          <span className="bn-tray-heading">{t('bench.tray.recent')}</span>
          {recent.map((e) => <EntryButton key={`r:${e.key}`} bench={bench} entry={e} high={height === 'high'} />)}
        </div>
      )}
      <div className="bn-tray-list" role="group" data-bn-entries={shown.length}>
        {shown.length === 0 && <p className="bn-tray-empty">{query.trim() === '' ? t('bench.tray.empty') : t('bench.tray.nothingFound')}</p>}
        {shown.map((e) => <EntryButton key={e.key} bench={bench} entry={e} high={height === 'high'} />)}
      </div>
    </section>
  );
}

function EntryButton({ bench, entry, high }: { readonly bench: BenchController; readonly entry: TrayEntry; readonly high: boolean }) {
  const t = useT();
  if (entry.kind === 'heading') return <span className="bn-tray-heading" role="presentation">{entry.label}</span>;
  if (entry.kind === 'missing') return <span className="bn-chip is-missing" data-bn-missing={entry.name}>{t('bench.tray.missing', { name: entry.name })}</span>;
  const can = bench.usableEntry(entry);
  const held = 'held' in entry && sameHeld(bench.hand.held, entry.held);
  const on = entry.kind === 'each' && entry.on;
  return (
    <button type="button" className={`bn-chip${held ? ' is-held' : ''}${can.ok ? '' : ' is-off'}${entry.kind === 'group' ? ' is-group' : ''}`}
      aria-pressed={entry.kind === 'each' && entry.each === 'layers' ? on : held} aria-disabled={can.ok ? undefined : true}
      title={can.ok ? undefined : can.why} onClick={() => bench.takeEntry(entry, high)}
      data-bn-entry={entry.kind === 'group' ? `group:${entry.id}` : entry.kind === 'new' ? `new:${entry.name}` : 'held' in entry ? entry.held.tool : ''}
      data-bn-bound={'held' in entry && entry.held.bound !== null ? Object.values(entry.held.bound).join(',') : undefined} data-bn-why={can.ok ? undefined : can.why}>
      {entry.kind === 'each' && entry.group !== null ? <Swatch color={entry.group.color} letter={entry.group.letter} />
        : entry.kind === 'new' ? <Icon name="plus" /> : <KitIcon name={entry.icon} />}
      <span className="bn-chip-word">{entry.label}</span>
      {entry.kind === 'each' && entry.left !== null && <span className="bn-chip-left">{t('bench.tray.left', { count: entry.left })}</span>}
      {entry.kind === 'group' && <Icon name="next" />}
      {!can.ok && <span className="bn-chip-why">{can.why}</span>}
    </button>
  );
}
