/**
 * 2026-12-19 — THE HUB SHAPES IN THE LEGEND: one row per rank this world has (a region of towers first, then each level above it) and
 * the world's hub (Start), each drawn by the same generator as the map (`hubShape.ts`): the outline in its tiers and the core.
 *
 *   <ul>… <HubLegendRows depth={hubDepth(island)} /> …</ul>     (rows are <li>, like the legend's own)
 */
import { useT } from '../../../core/i18n';
import { rgbCss, roleColour } from '../wmColors';
import { hubInner, hubOutlinePath, hubShape, hubTiers, type HubRank } from './hubShape';
import type { IslandHub } from './rgIsland';

/** How many ranks the world's hubs have (the highest rank + 1; 0 without regions). */
export function hubDepth(island: { readonly hubs: ReadonlyMap<string, Pick<IslandHub, 'rank'>> }): number {
  let d = 0;
  for (const h of island.hubs.values()) if (h.rank !== 'world') d = Math.max(d, h.rank + 1);
  return d;
}

/** The ranks the legend shows, bottom first, the world last. */
export const hubLegendRanks = (depth: number): HubRank[] => [...Array.from({ length: Math.max(0, depth) }, (_, k) => k), 'world'];

/** A hub symbol (SVG, 24 × 24): the tiers of its outline and the core. */
export function HubIcon({ rank }: { readonly rank: HubRank }) {
  const s = hubShape(rank);
  const R = 10.5 * s.sizeK;
  const core = Math.max(1.6, R * hubInner(s).core);
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {hubTiers(s).map((k, i) => <path key={i} d={hubOutlinePath(s, 12, 12, R * k)} className="rg-lg-line" style={{ strokeWidth: i === 0 ? 1.4 : 1 }} />)}
      <circle cx="12" cy="12" r={core} style={{ fill: rgbCss(roleColour('knowledge', 'dark')) }} />
    </svg>
  );
}

/** The legend's rows of hub shapes (none when the world has no hubs). */
export function HubLegendRows({ depth }: { readonly depth: number }) {
  const t = useT();
  if (depth <= 0) return null;
  return (
    <>
      {hubLegendRanks(depth).map((r) => (
        <li key={String(r)} data-rg-legend-row={`hub-${r}`}>
          <HubIcon rank={r} />
          <span>{r === 'world' ? t('cogitaRegions.legend.hubWorld') : t('cogitaRegions.legend.hubRank', { n: r + 1 })}</span>
        </li>
      ))}
    </>
  );
}
