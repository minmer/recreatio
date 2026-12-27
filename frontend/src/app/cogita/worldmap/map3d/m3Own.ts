/**
 * 2026-12-19 (owner, evening, point 10: "my territory is not distinguishable") — HOW OWNERSHIP SHOWS ON THE GROUND, pure (main chunk).
 * Two channels that do not fight: the REGION is the hue (and the region borders); OWNERSHIP is what colour does not carry — a fine
 * texture (hatch) and a haze on what is not mine yet, moderate lightness and chroma, a glow band on my side of the frontier and the
 * frontier line itself. Hue never encodes ownership. The terrain shader (`gl/m3Shaders.ts`) reads `OwnLook` as uniforms; the
 * study and the check (`app-wm-3d-check`, documentation/world-map/round5/ownership-study/) measure the same functions in OKLab.
 * <code>
 *   A  chroma only            not mine C × 0.4
 *   B  lightness + chroma     not mine L − 0.06, C × 0.55
 *   C  texture                not mine C × 0.8, a fine diagonal hatch (screen-stable, low contrast) and a slight haze
 *   D  C + glow               plus a soft band (≈ 8 px) along the frontier on my side
 *   E  sheen                  mine lit a little (a gentle sheen), not mine as C without the hatch
 *   chosen: D (see OWN_CHOSEN): the regions stay as readable in both states as without ownership, and mine / not mine separate by
 *   texture even in grey; rejected A and B (they take the region colours away again — the owner's complaint of round 3).
 * </code>
 */

import { oklch, roleColour } from '../wmColors';
import type { Rgb } from './m3Types';

export interface OwnLook {
  readonly key: string;
  /** Not mine: chroma factor, lightness shift (OKLab L), hatch contrast (0 none), haze towards the land's grey (0 … 1). */
  readonly notC: number; readonly notL: number; readonly hatch: number; readonly haze: number;
  /** Mine: chroma factor and lightness shift; a sheen (0 none). */
  readonly mineC: number; readonly mineL: number; readonly sheen: number;
  /** The glow band on my side of the frontier: its strength and width (CSS px). */
  readonly glow: number; readonly glowPx: number;
  /** F (the owner's idea): one player colour for what is mine — the frontier, the band along it and a light wash over the interior. */
  readonly player?: Rgb; readonly wash?: number;
}

export type OwnKey = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
/** F's player colour (orange-red, OKLCh h ≈ 42°) and the colour of what I am losing (red, darker). */
export const PLAYER: Rgb = roleColour('mine', 'dark');
export const LOSING: Rgb = roleColour('losing', 'dark');
export const OWN_LOOKS: Readonly<Record<OwnKey, OwnLook>> = {
  A: { key: 'A', notC: 0.4, notL: 0, hatch: 0, haze: 0, mineC: 1, mineL: 0, sheen: 0, glow: 0, glowPx: 0 },
  B: { key: 'B', notC: 0.55, notL: -0.06, hatch: 0, haze: 0, mineC: 1, mineL: 0, sheen: 0, glow: 0, glowPx: 0 },
  C: { key: 'C', notC: 0.8, notL: -0.02, hatch: 0.14, haze: 0.06, mineC: 1.08, mineL: 0.02, sheen: 0, glow: 0, glowPx: 0 },
  D: { key: 'D', notC: 0.8, notL: -0.02, hatch: 0.14, haze: 0.06, mineC: 1.08, mineL: 0.02, sheen: 0, glow: 0.32, glowPx: 9 },
  E: { key: 'E', notC: 0.8, notL: -0.02, hatch: 0, haze: 0.06, mineC: 1.08, mineL: 0.03, sheen: 0.12, glow: 0, glowPx: 0 },
  F: { key: 'F', notC: 1, notL: 0, hatch: 0, haze: 0.04, mineC: 1, mineL: 0, sheen: 0, glow: 0.55, glowPx: 9, player: PLAYER, wash: 0.16 }
};
/** The look the map uses (the study's winner). */
export const OWN_CHOSEN: OwnLook = OWN_LOOKS.F;
/**
 * The frontier line: CSS px. 2026-12-24 (guardians order §6, the mood: "a soft, warm orange, not a thick band") — 2.2 px (was 3.2), the
 * glow on my side 9 px at 0.55 (was 16 px at 0.7), its casing lighter and thinner; the player colour itself softer (`wmColors` mine).
 * Told from the borders by colour and the glow, not by width (app-wm-paths-look-check: frontier vs borders and paths, also protan/deutan).
 */
export const FRONTIER_PX = 2.2;

/* -- OKLab (the same numbers as the shader) -------------------------------------------------------------------------------------- */

const toLin = (v: number): number => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const toEnc = (v: number): number => { const x = Math.max(0, Math.min(1, v)); return (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055) * 255; };

export function oklab(c: Rgb): [number, number, number] {
  const r = toLin(c[0]), g = toLin(c[1]), b = toLin(c[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

export function fromOklab(L: number, A: number, B: number): Rgb {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [toEnc(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), toEnc(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), toEnc(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}

export const deltaE = (a: Rgb, b: Rgb): number => { const p = oklab(a), q = oklab(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

/** A tint with its chroma scaled and its lightness shifted (OKLab; the hue kept). */
export function shiftTint(tint: Rgb, cK: number, dL: number): Rgb {
  const [L, A, B] = oklab(tint);
  return fromOklab(Math.max(0, Math.min(1, L + dL)), A * cK, B * cK);
}

/** Not mine: the base colour (without the hatch), its haze towards the grey of its own lightness. */
export function notMineColour(tint: Rgb, look: OwnLook = OWN_CHOSEN): Rgb {
  const c = shiftTint(tint, look.notC, look.notL);
  const L = oklab(c)[0], grey = fromOklab(L, 0, 0);
  return [0, 1, 2].map((i) => c[i]! + (grey[i]! - c[i]!) * look.haze) as unknown as Rgb;
}

/** Not mine as the eye averages it (the hatch darkens a share of the pixels by `hatch`). */
export const HATCH_COVER = 0.3;
export function notMineMean(tint: Rgb, look: OwnLook = OWN_CHOSEN): Rgb {
  const c = notMineColour(tint, look), k = 1 - look.hatch * HATCH_COVER;
  return [c[0] * k, c[1] * k, c[2] * k];
}

/** Mine. */
export function mineColour(tint: Rgb, look: OwnLook = OWN_CHOSEN): Rgb {
  const c0 = shiftTint(tint, look.mineC, look.mineL);
  const w = look.player === undefined ? 0 : look.wash ?? 0, P = look.player ?? c0;
  const c = [0, 1, 2].map((i) => c0[i]! + (P[i]! - c0[i]!) * w);
  const k = 1 + look.sheen;
  return [Math.min(255, c[0]! * k), Math.min(255, c[1]! * k), Math.min(255, c[2]! * k)];
}

/** Mine right at the frontier (the band at its strongest): F's band in the player colour, else the glow in the knowledge colour. */
export function bandColour(tint: Rgb, know: Rgb, look: OwnLook = OWN_CHOSEN): Rgb {
  const m = mineColour(tint, look), P = look.player ?? know;
  return [0, 1, 2].map((i) => m[i]! + (P[i]! - m[i]!) * look.glow) as unknown as Rgb;
}

/** The shader's uniforms of a look: [notC, notL, hatch, haze], [mineC, mineL, sheen, glow], glowPx. */
export const ownUniforms = (l: OwnLook): { readonly not: number[]; readonly mine: number[]; readonly glowPx: number; readonly player: number[] } =>
  ({ not: [l.notC, l.notL, l.hatch, l.haze], mine: [l.mineC, l.mineL, l.sheen, l.glow], glowPx: l.glowPx, player: l.player === undefined ? [0, 0, 0, -1] : [l.player[0] / 255, l.player[1] / 255, l.player[2] / 255, l.wash ?? 0] });

/** The shader's OKLab helpers (the same matrices as above) and the frontier width. */
/* 2026-12-27 — M3_LEAN (`gl/m3Gl.ts`): a device whose graphics chip gives up gets the same ground without its costly fine work. */
export const OWN_GLSL = /* glsl */ `
const float FRONTIER_PX = ${FRONTIER_PX.toFixed(3)};
const float HATCH_COVER = ${HATCH_COVER.toFixed(3)};
#ifdef M3_LEAN
/* Chroma and lightness in plain colour space: close enough, a tenth of the work. */
float greyO(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
vec3 shiftO(vec3 c, float cK, float dL) { vec3 l = vec3(greyO(c)); return clamp((l + (c - l) * cK) * (1.0 + 1.8 * dL), 0.0, 1.0); }
vec3 greyOfO(vec3 c) { return vec3(greyO(c)); }
#else
vec3 toLinO(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
vec3 toEncO(vec3 c) { c = clamp(c, 0.0, 1.0); return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
vec3 labOf(vec3 c) {
  vec3 x = toLinO(c);
  vec3 lms = vec3(0.4122214708 * x.r + 0.5363325363 * x.g + 0.0514459929 * x.b, 0.2119034982 * x.r + 0.6806995451 * x.g + 0.1073969566 * x.b, 0.0883024619 * x.r + 0.2817188376 * x.g + 0.6299787005 * x.b);
  lms = pow(max(lms, vec3(0.0)), vec3(1.0 / 3.0));
  return vec3(0.2104542553 * lms.x + 0.793617785 * lms.y - 0.0040720468 * lms.z, 1.9779984951 * lms.x - 2.428592205 * lms.y + 0.4505937099 * lms.z, 0.0259040371 * lms.x + 0.7827717662 * lms.y - 0.808675766 * lms.z);
}
vec3 rgbOfLab(vec3 o) {
  vec3 lms = vec3(o.x + 0.3963377774 * o.y + 0.2158037573 * o.z, o.x - 0.1055613458 * o.y - 0.0638541728 * o.z, o.x - 0.0894841775 * o.y - 1.291485548 * o.z);
  lms = lms * lms * lms;
  return toEncO(vec3(4.0767416621 * lms.x - 3.3077115913 * lms.y + 0.2309699292 * lms.z, -1.2684380046 * lms.x + 2.6097574011 * lms.y - 0.3413193965 * lms.z, -0.0041960863 * lms.x - 0.7034186147 * lms.y + 1.707614701 * lms.z));
}
vec3 shiftO(vec3 c, float cK, float dL) { vec3 o = labOf(c); return rgbOfLab(vec3(clamp(o.x + dL, 0.0, 1.0), o.yz * cK)); }
vec3 greyOfO(vec3 c) { return rgbOfLab(vec3(labOf(c).x, 0.0, 0.0)); }
#endif
`;

/*
  2026-12-19 (owner, evening, revised) — the ground's region colour at rest and under the hover, and the plain terrain (`m3Shaders`).
  REST_C: the chroma of a family colour at rest (overview, the chosen region); the hover multiplies the tint's chroma by 1 + HOVER_LIFT
  (back to full) and lightens it 5 %. TERRAIN_VAR: the plain terrain's luminance swing (± at most); feedback 2026-12-19 (phone, point 4):
  ± 2.5 % in two broad octaves only (the 11-unit speckle and the green-brown drift read as dirt); TERRAIN_HYPSO: lighter with height.
*/
/* 2026-12-24 (guardians order §6, the mood: "calm colours, clearly less saturated; the regions recognisable but let the grass through"):
   0.6 (was 0.68) — the grass keeps its chroma (the green regions must stay apart from it, app-wm-feedback2-check), the blades show
   more under a region's colour (m3Shaders). */
export const REST_C = 0.6;
export const HOVER_LIFT = 1 / REST_C - 1;
export const TERRAIN_VAR = 0.025;
export const TERRAIN_HYPSO = 0.045;
export const GROUND_GLSL = /* glsl */ `
const float HOVER_LIFT = ${(1 / REST_C - 1).toFixed(4)};
const float TERRAIN_VAR = ${TERRAIN_VAR.toFixed(4)};
const float TERRAIN_HYPSO = ${TERRAIN_HYPSO.toFixed(4)};
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

/*
  2026-12-26 (the owner: "the paths … displayed directly on the grass … normally as the background on the grass, without any changes") —
  HOW WAYS AND BORDERS LOOK, the same numbers for both pictures (3D: painted into the ground, `m3Ways.ts`; 2D: `rgDraw.drawWays`):
    earth     every way — sandy earth trodden into the grass (the owner's photo of a footpath, 2026-12-25), its edge frayed, no outline.
              One colour on every ground: nothing chosen, coloured or won beside it changes it
    worn      walked (`SceneLane.style === 'walked'`; a road whose tower is conquered) — PAVED, twice as wide (2026-12-27, the owner:
              "it should be a paved path … around 2 times wider than the normal path, so that you see clearly that after longer
              learning the whole map gets more civilised"): warm grey stones with joints and a kerb close up, a clear light band from
              afar. Its edge is firm, not frayed
    lit       a chosen way: the choice's gold on the same line, the same width (`M3Roles.choice`; 2D `pal.lit`)
  On the 2D land (much lighter than any grass) the earth takes its lightness from the land (`pathLook2d`).
  Borders: one continuous cool slate line (h ≈ 245–255°, never brown, stone or orange — orange is the frontier of one's own land), the
  top level stronger than sub-regions. A way lies on the ground and on the lines drawn on it: where it crosses a border it goes on.
  `app-wm-paths-look-check` measures every pair in OKLab, light and dark, also under red-green colour blindness.
*/
export interface PathLook {
  /** A way not walked yet. */
  readonly earth: Rgb;
  /** A way the learner has walked. */
  readonly worn: Rgb;
  readonly border: Rgb;
  readonly borderSub: Rgb;
  /** The station's light edge of a chosen trace. */
  readonly chosenEdge: Rgb;
  /** The ring on the ground round the thing whose box is open, and its dark casing. */
  readonly ring: Rgb;
  readonly ringCasing: Rgb;
  /** The soft glow on the ground at the thing of the next step. */
  readonly glow: Rgb;
}
/** Widths of the ways in world units, and the least width on the screen (CSS px) — seen from afar too. The same in both pictures. */
export const WAY_W = { unwalked: 5, walked: 10 } as const;
export const WAY_MIN_PX = 2;
/** 2026-12-27 — a paved way stays about twice as wide as a trodden one from afar too (CSS px). */
export const WAY_MIN_PAVED_PX = 3.6;
/** A paving stone (world units) and how many CSS px it needs on the screen before stones and joints are drawn. */
export const PAVING = { stone: 3.1, px: 3 } as const;
/** Borders: CSS px and opacity (2D and 3D alike). */
export const BORDER_PX = { top: 2.4, sub: 1.3, focus: 2.8 } as const;
export const BORDER_A = { top: 0.95, sub: 0.75 } as const;
/** Paler ground of the regions whose foundations are still missing: this share of the way back to the land. */
export const PALE_K = 0.55;
/** The ring's width (CSS px) and the glow's reach (world units, at least). */
export const RING_PX = 3;
export const GLOW_R = 46;

const LOOKS: Readonly<Record<'light' | 'dark', PathLook>> = {
  /* Light: the 3D ground lies at OKLab L 0.54–0.74 (grass, tints, mine) — the earth lighter than the grass (the photo), the border
     darkest of all and cool. The 2D land (0.79–0.92) takes the earth darker (`pathLook2d`). */
  light: {
    earth: oklch(0.82, 0.06, 78), worn: oklch(0.9, 0.012, 85),
    border: oklch(0.28, 0.08, 255), borderSub: oklch(0.33, 0.065, 255), chosenEdge: oklch(0.985, 0.01, 95),
    ring: oklch(0.99, 0, 0), ringCasing: oklch(0.22, 0.01, 250), glow: oklch(0.95, 0.09, 95)
  },
  /* Dark: the 3D ground at L 0.36–0.56, the 2D land at 0.28–0.42 — the earth a muted tan above it (night takes the colour out), the
     border a light steel blue far from it in hue. */
  dark: {
    earth: oklch(0.63, 0.05, 74), worn: oklch(0.76, 0.012, 85),
    border: oklch(0.75, 0.1, 240), borderSub: oklch(0.71, 0.08, 240), chosenEdge: oklch(0.97, 0.01, 95),
    ring: oklch(0.99, 0, 0), ringCasing: oklch(0.16, 0.01, 250), glow: oklch(0.92, 0.1, 95)
  }
};
/** The look of paths and borders on light or dark ground (3D: the palette's `dark`; 2D: `lightLand`). */
export const pathLook = (dark: boolean): PathLook => LOOKS[dark ? 'dark' : 'light'];
/**
 * The ways on the 2D land: the flat 2D land is lighter than any grass (L 0.79–0.92 by day) — so the 2D earth keeps its hue and chroma and
 * takes its lightness from the land: WAY_2D_STEP darker on light land, lighter on dark land and at dusk (land below L 0.6, where darker earth would
 * be lost), a paved way further than a trodden one and almost without colour (stone). Kept
 * per land colour (a palette changes rarely); the group colours on the land never change it.
 */
export const WAY_2D_STEP = { light: { earth: 0.215, worn: 0.25 }, dark: { earth: 0.24, worn: 0.45 } } as const;
const LOOK_2D = new Map<string, PathLook>();
export function pathLook2d(land: Rgb, dark: boolean): PathLook {
  const key = `${land.join(',')}|${dark ? 1 : 0}`;
  let L = LOOK_2D.get(key);
  if (L === undefined) {
    const base = LOOKS[dark ? 'dark' : 'light'], l = oklab(land)[0], up = dark || l < 0.6, q = WAY_2D_STEP[up ? 'dark' : 'light'];
    const at = (d: number, c: number): Rgb => (up ? oklch(Math.min(0.9, l + d), c, 78) : oklch(Math.max(0.36, l - d), c, 78));
    L = { ...base, earth: at(q.earth, up ? 0.046 : 0.044), worn: at(q.worn, 0.012) };
    LOOK_2D.set(key, L);
    if (LOOK_2D.size > 16) LOOK_2D.delete(LOOK_2D.keys().next().value!);
  }
  return L;
}
/** A path colour laid on its ground with opacity `a` (what the eye sees; the 2D picture draws it opaque like this). */
export const onGround = (c: Rgb, ground: Rgb, a: number): Rgb => [ground[0] + (c[0] - ground[0]) * a, ground[1] + (c[1] - ground[1]) * a, ground[2] + (c[2] - ground[2]) * a];
