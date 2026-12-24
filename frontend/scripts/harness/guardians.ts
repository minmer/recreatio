/**
 * 2026-12-24 (GUARDIANS-ORDER §3, §4, §6, §7) — THE HARNESS'S GUARDIANS (`?guardians=1`, only in the bundle `buildOverlay(dir,
 * { guardians: true })` makes): until the host fills `RegionLayer.guardians` this wrapper puts guardians on every tower not won of the
 * focused region of towers, and signs on the people of the stories, so a drive can look at both pictures. MapStage's props pass through
 * `__guardWrap` (the build replaces its head); `window.__gs` says which moment runs, `window.__gKick()` draws it. Never shipped.
 *
 *   __gs.gather = performance.now()   the guardians step down and gather round the region's hub (or their middle)
 *   __gs.run    = performance.now()   the light runs from the first guardian's tower to three others
 *   __gs.gave   = performance.now()   the second guardian gives way (bows, goes, his tower sinks, flowers come up)
 *   __gs.wrong  = n                   the first one grew n times; __gs.lights = { tower: n } overrides lights
 */
type Layer = {
  readonly heights: ReadonlyMap<string, number>;
  readonly hubs?: readonly { readonly key: string; readonly x: number; readonly y: number; readonly focused: boolean }[];
  readonly wanderers?: readonly { readonly id: string }[];
  readonly routes: readonly { readonly id: string; readonly kind: string }[];
};
type Scene = { readonly byId: ReadonlyMap<string, { readonly x: number; readonly y: number; readonly conquered: boolean }> };
type Props = { readonly regions: Layer; readonly scene: Scene };

const q = new URLSearchParams(location.search);
const on = q.get('guardians') === '1';
const G = globalThis as unknown as { __gs: { gather: number | null; run: number | null; gave: number | null; wrong: number; lights: Record<string, number> }; __guardWrap: unknown; __gIds?: readonly string[] };
G.__gs = { gather: null, run: null, gave: null, wrong: 0, lights: {} };
const LIGHTS = [3, 1, 7, 12, 20, 5, 2, 9, 4, 6, 8, 3, 1, 2, 5];
let last: { r: unknown; tick: number; out: unknown } | null = null;

export function guardWrap<P extends Props>(p: P, tick: number): P {
  if (!on) return p;
  if (last !== null && last.r === p.regions && last.tick === tick) return { ...p, regions: last.out };
  const r = p.regions, sc = p.scene, s = G.__gs;
  const ids = [...r.heights].filter(([id, f]) => f >= 0.999 && sc.byId.get(id) !== undefined && sc.byId.get(id)!.conquered !== true).map(([id]) => id).sort();
  G.__gIds = ids;
  const gaveId = s.gave !== null ? ids[1] : undefined;
  const guardians = ids.filter((id) => id !== gaveId).map((id, i) => ({
    tower: id, lights: s.lights[id] ?? LIGHTS[i % LIGHTS.length]!, warm: i === 2 ? 2 : i === 3 ? 3 : 0, grown: i === 0 ? s.wrong : 0, faded: i === 5,
    hue: Number.NaN, state: s.gather !== null ? 'gathered' as const : 'stand' as const, ...(i === 7 ? { bright: 1 } : {})
  }));
  const hub = r.hubs?.find((h) => h.focused);
  const pts = ids.map((id) => sc.byId.get(id)!);
  const mid = hub ?? (pts.length === 0 ? { x: 0, y: 0 } : { x: pts.reduce((a, b) => a + b.x, 0) / pts.length, y: pts.reduce((a, b) => a + b.y, 0) / pts.length });
  const talk = (list: readonly { readonly id: string }[]) => list.map((w, i) => ({ ...w, talk: i % 2 === 0 ? 'bubble' as const : 'lock' as const }));
  const out = {
    ...r, guardians,
    gather: s.gather === null || ids.length === 0 ? null : { x: mid.x, y: mid.y, members: ids.filter((id) => id !== gaveId), since: s.gather },
    lightRun: s.run === null || ids.length < 2 ? null : { from: ids[0]!, to: ids.slice(1, 4), since: s.run },
    gaveWay: gaveId === undefined ? [] : [{ tower: gaveId, since: s.gave! }],
    routes: talk(r.routes), ...(r.wanderers === undefined ? {} : { wanderers: talk(r.wanderers) })
  };
  last = { r: p.regions, tick, out };
  return { ...p, regions: out };
}
G.__guardWrap = guardWrap;
