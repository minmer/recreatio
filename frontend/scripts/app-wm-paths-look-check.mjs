/**
 * 2026-12-24 (order "information above the thing", §5) — PATHS AND BORDERS TOLD APART, IN NUMBERS. From the real colours of the map
 * (`map3d/m3Own.pathLook`, the real ground: `m3Grass.grassColour`, `m3FromRegions.groundTint`, `m3Own.mineColour`, `rgDraw.tintOf`,
 * the palettes of `wmDaylight`) the OKLab distance (ΔE × 100) between border, sub-border, trodden path, paved path and the ground —
 * light and dark, on green ground (grass, what is mine) and on ground that still shows group colours (every hue round the circle), in
 * the 3D and the 2D picture, with normal vision and under red-green colour blindness (Viénot, Brettel & Mollon 1999: protanopia,
 * deuteranopia, in linear RGB). A path on group colours is measured as the eye sees it: laid on the ground with PATH_ON_TINT.
 * A paved path counts its kerb (its darker edges): on very light 2D land the light stone shows by its kerb.
 * Also: the border is never brown, stone-coloured or orange (its hue is cool, far from the frontier's orange); the 3D input carries
 * the two materials and no orange lean; the 2D lane colour of a walked lane is the paved stone.
 * 2026-12-24 (guardians order §6, the mood): the FRONTIER of one's own land is a soft, warm orange and a thin line — told apart from
 * the paths too (normal and colour blind), its hue warm orange, its chroma held back (not loud), its line and glow narrow.
 *
 *   node scripts/app-wm-paths-look-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-wm-paths-look-'));
const WM = resolve('src/app/cogita/worldmap');
const entry = `
export * as Own from './map3d/m3Own';
export { grassColour } from './map3d/m3Grass';
export { groundTint } from './map3d/m3FromRegions';
export { tintOf, pathLookOn } from './regions/rgDraw';
export { mapPalette } from './wmDaylight';
export { oklch, roleColour, groupTint } from './wmColors';
`;
await build({
  stdin: { contents: entry, resolveDir: WM, loader: 'ts', sourcefile: 'paths-look-entry.ts' }, bundle: true, format: 'esm', platform: 'node',
  outfile: join(workspace, 'p.js'), logLevel: 'error', loader: { '.css': 'empty', '.png': 'empty', '.svg': 'empty' }
});
const X = await import(pathToFileURL(join(workspace, 'p.js')).href);
await rm(workspace, { recursive: true, force: true });
const { Own } = X;

let failed = 0, passed = 0;
const check = (name, ok, info = '') => {
  if (ok) { passed += 1; console.log(`ok   ${name}${info === '' ? '' : `  (${info})`}`); }
  else { failed += 1; console.error(`FAIL ${name}${info === '' ? '' : `  (${info})`}`); }
};

/* -- Colour blindness (Viénot, Brettel & Mollon 1999), in linear RGB --------------------------------------------------------- */
const lin = (v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const enc = (v) => { const x = Math.max(0, Math.min(1, v)); return (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055) * 255; };
const CVD = {
  normal: null,
  protan: [[0.11238, 0.88762, 0], [0.11238, 0.88762, 0], [0.00401, -0.00401, 1]],
  deutan: [[0.29275, 0.70725, 0], [0.29275, 0.70725, 0], [-0.02234, 0.02234, 1]]
};
const sim = (c, m) => { if (m === null) return c; const l = c.map(lin); return m.map((row) => enc(row[0] * l[0] + row[1] * l[1] + row[2] * l[2])); };
const dE = (a, b, m) => 100 * Own.deltaE(sim(a, m), sim(b, m));

/* -- Thresholds (ΔE_OK × 100) ----------------------------------------------------------------------------------------------- */
const MIN = { pair: 8, border: 12 };
const MIN_CVD = { pair: 6, border: 10 };

/* -- The grounds ------------------------------------------------------------------------------------------------------------ */
const looks = [['light', X.mapPalette('light', 12)], ['dark', X.mapPalette('dark', 12)], ['day 7h', X.mapPalette('day', 7)], ['day 19h', X.mapPalette('day', 19)], ['day 23h', X.mapPalette('day', 23)]];
/* Region family colours all round the hue circle (as vivid as the map's); the station look is measured below. */
const hues = [];
for (let h = 0; h < 360; h += 30) hues.push(X.oklch(0.62, 0.15, h));
const lightLand = (pal) => (0.2126 * pal.land[0] + 0.7152 * pal.land[1] + 0.0722 * pal.land[2]) / 255 >= 0.4;

const rows = [];
let worst = {};
const note = (key, v) => { if (worst[key] === undefined || v < worst[key].v) worst[key] = { v }; };
for (const [name, pal] of looks) {
  for (const picture of ['3D', '2D']) {
    const dark = picture === '3D' ? pal.dark : !lightLand(pal);
    /* 2026-12-25: the 2D picture takes the sand's lightness from its land (`m3Own.pathLook2d`, via `rgDraw.pathLookOn`). */
    const L = picture === '3D' ? Own.pathLook(dark) : X.pathLookOn(pal);
    /* Green ground: grass (3D) or the plain land (2D), and what is mine (3D); group colours: every hue at the least and most conquest. */
    const green = picture === '3D' ? [X.grassColour(pal.land, pal.dark), ...hues.map((h) => Own.mineColour(X.groundTint(h, pal.land, pal.dark, 0.4)))] : [pal.land];
    const tinted = picture === '3D'
      ? hues.flatMap((h) => [0.12, 0.4].map((s) => X.groundTint(h, pal.land, pal.dark, s)))
      : hues.flatMap((h) => [0.12, 0.4].map((s) => X.tintOf({ hue: h, strength: s, dim: false }, pal)));
    for (const [kind, grounds, a] of [['green', green, 1], ['tinted', tinted, Own.PATH_ON_TINT]]) {
      for (const [vision, m] of Object.entries(CVD)) {
        const min = { gT: Infinity, gP: Infinity, gB: Infinity, gS: Infinity, TP: Infinity, BT: Infinity, BP: Infinity, ST: Infinity, SP: Infinity };
        for (const g of grounds) {
          const T = Own.onGround(L.trodden, g, a), P = Own.onGround(L.paved, g, a), K = Own.onGround(L.kerb, g, a);
          const B = Own.onGround(L.border, g, Own.BORDER_A.top), S = Own.onGround(L.borderSub, g, Own.BORDER_A.sub);
          const v = { gT: dE(T, g, m), gP: Math.max(dE(P, g, m), dE(K, g, m)), gB: dE(B, g, m), gS: dE(S, g, m), TP: dE(T, P, m), BT: dE(B, T, m), BP: dE(B, P, m), ST: dE(S, T, m), SP: dE(S, P, m) };
          for (const k of Object.keys(min)) min[k] = Math.min(min[k], v[k]);
        }
        rows.push({ name, picture, kind, vision, ...min });
      }
    }
  }
}
const f = (v) => v.toFixed(1).padStart(5);
console.log('least ΔE_OK×100 over every ground of the kind:  g = ground, T = trodden, P = paved (with kerb), B = border, S = sub-border');
console.log('look      pic  ground  vision  |  g–T   g–P   g–B   g–S   T–P   B–T   B–P   S–T   S–P');
for (const r of rows) console.log(`${r.name.padEnd(9)} ${r.picture}   ${r.kind.padEnd(6)}  ${r.vision.padEnd(6)}  | ${[r.gT, r.gP, r.gB, r.gS, r.TP, r.BT, r.BP, r.ST, r.SP].map(f).join(' ')}`);
for (const r of rows) {
  const t = r.vision === 'normal' ? MIN : MIN_CVD;
  const bad = [];
  for (const k of ['gT', 'gP', 'TP', 'BT', 'BP', 'ST', 'SP']) if (r[k] < t.pair) bad.push(`${k} ${r[k].toFixed(1)}`);
  for (const k of ['gB']) if (r[k] < t.border) bad.push(`${k} ${r[k].toFixed(1)}`);
  if (r.gS < t.pair) bad.push(`gS ${r.gS.toFixed(1)}`);
  check(`${r.name} ${r.picture} on ${r.kind} ground, ${r.vision}: border ≥ ${t.border}, every other pair ≥ ${t.pair}`, bad.length === 0, bad.join(', '));
}

/* -- What the border and the paths are not ---------------------------------------------------------------------------------- */
const lch = (c) => { const [Lk, A, B] = Own.oklab(c); return [Lk, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360]; };
for (const dark of [false, true]) {
  const L = Own.pathLook(dark), tag = dark ? 'dark' : 'light';
  const mine = X.roleColour('mine', dark ? 'dark' : 'light');
  const [, Cb, hb] = lch(L.border), [, Cs, hs] = lch(L.borderSub), [, Ct, ht] = lch(L.trodden), [Lp, Cp] = lch(L.paved);
  check(`${tag}: the borders are cool slate (hue 220–270°, chroma ≥ 0.04) — never brown, stone or orange`, [hb, hs].every((h) => h >= 220 && h <= 270) && Cb >= 0.04 && Cs >= 0.04, `${hb.toFixed(0)}° ${hs.toFixed(0)}°`);
  check(`${tag}: the border stands apart from the frontier of one's own land (ΔE×100 ≥ 20, also protan/deutan)`, Object.values(CVD).every((m) => dE(L.border, mine, m) >= 20 && dE(L.borderSub, mine, m) >= 20), Object.values(CVD).map((m) => `${dE(L.border, mine, m).toFixed(0)}|${dE(L.borderSub, mine, m).toFixed(0)}`).join(' '));
  /* 2026-12-25 (the owner's photo: "the paths should be more in this manner, in this colour"): trodden is light sandy earth, paved the same
     family — paler stone that shows by its firmer kerb (measured above with the kerb, g–P). Was: brown earth (hue 40–80°, chroma ≥ 0.05)
     and, far away, brown and stone ≥ 20 apart; one sandy family keeps them closer, still apart without the kerb (≥ 8, colour blind ≥ 6). */
  check(`${tag}: trodden is sandy earth (hue 65–95°, chroma 0.035–0.08), paved is pale stone (L ≥ 0.8, chroma ≤ 0.03)`, ht >= 65 && ht <= 95 && Ct >= 0.035 && Ct <= 0.08 && Lp >= 0.8 && Cp <= 0.03, `trodden ${ht.toFixed(0)}° C ${Ct.toFixed(3)}, paved L ${Lp.toFixed(2)} C ${Cp.toFixed(3)}`);
  check(`${tag}: far away (plain stone, no kerb) sand and stone still apart (ΔE×100 ≥ ${MIN.pair}, protan/deutan ≥ ${MIN_CVD.pair})`, Object.entries(CVD).every(([v, m]) => dE(L.trodden, L.paved, m) >= (v === 'normal' ? MIN.pair : MIN_CVD.pair)), Object.values(CVD).map((m) => dE(L.trodden, L.paved, m).toFixed(0)).join('/'));
  check(`${tag}: the ring of the open box and its casing stand apart (ΔE×100 ≥ 50)`, dE(L.ring, L.ringCasing, null) >= 50);
}
/* -- The frontier (2026-12-24, the mood): a soft, warm orange, not a thick band — and never mistaken for a path ------------------- */
{
  const P = Own.PLAYER, [, Cf, hf] = lch(P), F = Own.OWN_CHOSEN;
  for (const dark of [false, true]) {
    const L = Own.pathLook(dark), tag = dark ? 'dark' : 'light';
    const pairs = [['trodden', L.trodden], ['paved', L.paved], ['kerb', L.kerb]];
    const low = Object.entries(CVD).map(([v, m]) => [v, Math.min(...pairs.map(([, c]) => dE(P, c, m)))]);
    check(`${tag}: the frontier stands apart from the paths (trodden, paved, kerb: ΔE×100 ≥ ${MIN.pair}, protan/deutan ≥ ${MIN_CVD.pair})`,
      low.every(([v, d]) => d >= (v === 'normal' ? MIN.pair : MIN_CVD.pair)), low.map(([v, d]) => `${v} ${d.toFixed(1)}`).join(', '));
  }
  check('the frontier is a soft, warm orange (hue 35–55°, chroma 0.11–0.17: not the loud 0.2 of before)', hf >= 35 && hf <= 55 && Cf >= 0.11 && Cf <= 0.17, `${hf.toFixed(0)}° C ${Cf.toFixed(3)}`);
  check('the frontier is a thin line, not a thick band (line ≤ the focused border, glow ≤ 10 px at ≤ 0.6)', Own.FRONTIER_PX <= Own.BORDER_PX.focus && F.glowPx <= 10 && F.glow <= 0.6, `line ${Own.FRONTIER_PX} px, glow ${F.glowPx} px × ${F.glow}`);
}
check('the orange lean of the paths is gone (no PATH_ORANGE in the 3D input builder)', !/PATH_ORANGE/.test(readFileSync(join(WM, 'map3d/m3FromRegions.ts'), 'utf8')));
/* 2026-12-26 (owner: "no path is shown — they should be normally drawn without transparency") */
check('weights: a path is opaque — on group colours, with nothing chosen and beside a chosen thing', Own.PATH_ON_TINT === 1 && Own.PATH_BACK === 1 && Own.PATH_SOFT === 1);
check('borders: the top level stronger than sub-regions (width and opacity)', Own.BORDER_PX.top > Own.BORDER_PX.sub && Own.BORDER_A.top > Own.BORDER_A.sub);

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
