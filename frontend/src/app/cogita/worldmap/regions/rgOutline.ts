/**
 * 2026-12-19 (owner) — THE HOVER OUTLINE: the border of the thing the tooltip names (a region or sub-region, a hub's region, a
 * tower's field at the leaf level) lights up. Pure: from the round-4 arc graph (`IslandFields.arcs`, each arc once): every arc with
 * exactly one side in the unit. The same arcs as the normal borders, so the brighter, wider line covers them (never a second line
 * beside them). 2D and 3D draw the same polylines; the switch (and its hysteresis) is the tooltip's (`rgTip.TipSwitch`).
 */

export interface OutlineFields {
  readonly towers: readonly string[];
  readonly leaf: readonly string[];
  readonly arcs: readonly { readonly points: readonly number[]; readonly left: number; readonly right: number }[];
}

/** The outlined unit of a tooltip key (`rgTip.tipKey`): `region:K` / `hub:K` → the region K, `tower:ID` → its field; else none. */
export function outlineUnit(key: string): { readonly region: string } | { readonly tower: string } | null {
  const i = key.indexOf(':');
  if (i < 0) return null;
  const kind = key.slice(0, i), id = key.slice(i + 1);
  if ((kind === 'region' || kind === 'hub') && id !== '' && id !== '~start') return { region: id };
  if (kind === 'tower' && id !== '') return { tower: id };
  return null;
}

/** The outline's polylines (ground x, y, …) of the unit named by `key`; `pathOf(leaf)`: the regions a deepest region lies in. */
export function outlineOf(F: OutlineFields | undefined, key: string, pathOf: (leaf: string) => readonly string[]): (readonly number[])[] {
  const u = outlineUnit(key);
  if (F === undefined || u === null) return [];
  const member = new Uint8Array(F.towers.length);
  let any = false;
  for (let i = 0; i < F.towers.length; i += 1) {
    const on = 'tower' in u ? F.towers[i] === u.tower : pathOf(F.leaf[i]!).includes(u.region);
    if (on) { member[i] = 1; any = true; }
  }
  if (!any) return [];
  const inside = (l: number): boolean => l >= 0 && member[l] === 1;
  const out: (readonly number[])[] = [];
  for (const a of F.arcs) if (inside(a.left) !== inside(a.right) && a.points.length >= 4) out.push(a.points);
  return out;
}

/** How visible the outline is `ms` after it changed (fades in over OUTLINE_FADE_MS; `fade` false: at once). */
export const OUTLINE_FADE_MS = 120;
export const outlineAlpha = (ms: number, fade: boolean): number => (fade ? Math.max(0, Math.min(1, ms / OUTLINE_FADE_MS)) : 1);

/** What MapView hands down: the outlined unit's key and its polylines. */
export interface MapOutline { readonly key: string; readonly lines: readonly (readonly number[])[] }
