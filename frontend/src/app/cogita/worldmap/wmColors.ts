/**
 * 2026-11-09 — DIE FARBEN DER LINIEN (Entscheidung 5): eine eigene Palette, getrennt von den Farben der Säulen (die behalten
 * die Farbe ihres Themas, §4.2). Dunkler und gesättigter als die Säulen, damit eine Linie auf jeder Säule und auf dem Boden
 * lesbar bleibt — im hellen und im dunklen Bild. Jede grosse Linie hat ihren eigenen Farbton (goldener Winkel, in fester
 * Reihenfolge); eine Vertiefung nimmt eine hellere Abstufung der Linie, die sie am häufigsten ruft.
 * Rein (OKLCH → sRGB hier gerechnet, damit Canvas und Prüfung dieselben Werte haben).
 */

import type { Lines } from './wmTypes';

export type Rgb = readonly [number, number, number];

/** OKLCH (L 0–1, C, h in Grad) → sRGB 0–255, in den Farbraum geklemmt (die Sättigung sinkt, bis es passt). */
export function oklch(L: number, C: number, h: number): Rgb {
  for (let c = C; c >= 0; c -= 0.005) {
    const a = c * Math.cos((h * Math.PI) / 180);
    const b = c * Math.sin((h * Math.PI) / 180);
    const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = L - 0.0894841775 * a - 1.291485548 * b;
    const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
    const lin = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
    ];
    if (lin.every((v) => v >= -1e-4 && v <= 1 + 1e-4)) {
      const enc = (v: number) => { const x = Math.max(0, Math.min(1, v)); return Math.round((x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055) * 255); };
      return [enc(lin[0]), enc(lin[1]), enc(lin[2])];
    }
  }
  const g = Math.round(Math.max(0, Math.min(1, L)) * 255);
  return [g, g, g];
}

/** Relative Leuchtdichte (WCAG). */
export function luminance(c: Rgb): number {
  const ch = (v: number) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch(c[0]) + 0.7152 * ch(c[1]) + 0.0722 * ch(c[2]);
}

/** Kontrast zweier Farben (1–21). */
export function contrast(a: Rgb, b: Rgb): number {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const rgbCss = (c: Rgb): string => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`;

/* -- 2026-12-19 (map round 3, §4) — ONE COLOUR SYSTEM ------------------------------------------------------------------------- */
/*
  One hue = one meaning; brightness = state; line style = kind; width = importance. Quiet by default: ground, regions,
  prerequisites, self-study lanes and roads are neutral grey-blue — colour is earned. At most two coloured line kinds at once (the way
  to the chosen tower and the one chosen route). The dark values are the spec's; the light variant inverts the lightness (HSL) and
  keeps hue and saturation. Region colour touches the ground only, never lines, towers or routes.
*/

/** The roles and their dark values. */
export const ROLE_HEX = {
  ground: '#0B0F17', lattice: '#131B28', structure: '#2A3547', chain: '#3A4A60',
  knowledge: '#2FD6EA', choice: '#FFC24A', attention: '#F2A33A', obstacle: '#E5484D', klass: '#8E7CFF',
  story: '#FF3DA6', story2: '#B6FF3D',
  /* 2026-12-19 (owner, evening): MY territory (the player colour: frontier, band, wash) and what I am LOSING (red, blinking). Amber
     stays for hints and missing requirements, gold for the chosen way.
     2026-12-24 (guardians order §6, the mood): the frontier a SOFT, WARM orange (OKLCh 0.64 / 0.145 / 46°; was #FF6A2B, 0.70 / 0.196 /
     41°) — a quarter less chroma, still ΔE ≥ 0.1 from the amber hint, the gold way and the losing red (app-wm-feedback-check §10) and
     apart from the borders and paths, also protan/deutan (app-wm-paths-look-check). */
  mine: '#D26C36', losing: '#D42A4A'
} as const;
export type Role = keyof typeof ROLE_HEX;
/** The four group tints of the region ground (desaturated) and their most opacity. Regions inside a group vary in lightness only. */
export const GROUP_TINT_HEX = ['#1B2A44', '#17323A', '#2B3322', '#33233A'] as const;
export const GROUP_TINT_MAX = 0.14;

const hexToRgb = (h: string): Rgb => { const s = h.replace('#', ''); return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)]; };

/** sRGB ↔ HSL (h 0–360, s and l 0–1). */
export function rgbToHsl(c: Rgb): [number, number, number] {
  const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (d === 0) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
export function hslToRgb(h: number, s: number, l: number): Rgb {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}
/** The light variant of a dark colour: lightness inverted, hue and saturation kept. */
export const invertLightness = (c: Rgb): Rgb => { const [h, s, l] = rgbToHsl(c); return hslToRgb(h, s, 1 - l); };

/** A role's colour in the dark or the light variant. */
export function roleColour(role: Role, theme: 'light' | 'dark'): Rgb {
  const c = hexToRgb(ROLE_HEX[role]);
  return theme === 'dark' ? c : invertLightness(c);
}

/** The colours of story routes when a story names none (its own `colour` still wins): magenta, then lime. */
export const storyPalette = (theme: 'light' | 'dark'): readonly Rgb[] => [roleColour('story', theme), roleColour('story2', theme)];

/**
 * A region's ground tint: its group's tint (by the top region's index), lighter or darker by its place among its siblings (never
 * another hue). `step`: −1 … 1. Mixed into the ground at most GROUP_TINT_MAX by the caller.
 */
export function groupTint(group: number, step: number, theme: 'light' | 'dark'): Rgb {
  const base = hexToRgb(GROUP_TINT_HEX[((group % 4) + 4) % 4]!);
  const [h, s, l] = rgbToHsl(theme === 'dark' ? base : invertLightness(base));
  return hslToRgb(h, s, Math.max(0.04, Math.min(0.96, l + Math.max(-1, Math.min(1, step)) * 0.06)));
}

/** Hell und dunkel: die Helligkeit und Sättigung der Linien — und ihrer Vertiefungen. */
const TONE = {
  light: { L: 0.46, C: 0.19, deepL: 0.62, deepC: 0.14 },
  dark: { L: 0.80, C: 0.15, deepL: 0.90, deepC: 0.09 }
} as const;

export interface LineColour {
  readonly hue: number;
  readonly color: Rgb;
  readonly deep: boolean;
}

/**
 * DIE FARBE JEDER LINIE — 2026-12-19 (map round 3, §4): every self-study lane is the neutral structure colour (no hue per line:
 * the way to a chosen tower is drawn gold by the renderer, a story route takes the story palette). `hue` stays the structure hue;
 * `deep` still marks deepenings (their lanes are ordered after the big lines). The golden-angle hues of 2026-11-09 are `lineHues`.
 */
export function lineColours(lines: Lines, theme: 'light' | 'dark'): Map<string, LineColour> {
  const color = roleColour('structure', theme);
  const hue = rgbToHsl(color)[0];
  const out = new Map<string, LineColour>();
  for (const l of [...lines.lines.values()].sort((a, b) => (a.id < b.id ? -1 : 1))) out.set(l.id, { hue, color, deep: l.deepening });
  return out;
}

/**
 * The former per-line hues (2026-11-09: big lines in a fixed order, each its own golden-angle hue; a deepening the hue of the line
 * that calls it most, lighter) — kept for comparisons; the map no longer draws them.
 */
export function lineHues(lines: Lines, theme: 'light' | 'dark'): Map<string, LineColour> {
  const tone = TONE[theme];
  const big = [...lines.lines.values()].filter((l) => !l.deepening)
    .sort((a, b) => b.sections.length - a.sections.length || (a.id < b.id ? -1 : 1));
  const hues = new Map<string, number>();
  big.forEach((l, i) => hues.set(l.id, (28 + i * 137.508) % 360));
  const out = new Map<string, LineColour>();
  for (const l of big) out.set(l.id, { hue: hues.get(l.id)!, color: oklch(tone.L, tone.C, hues.get(l.id)!), deep: false });
  const deep = [...lines.lines.values()].filter((l) => l.deepening).sort((a, b) => (a.id < b.id ? -1 : 1));
  deep.forEach((l, i) => {
    const caller = [...l.calledBy.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([id]) => id).find((id) => hues.has(id));
    const hue = caller === undefined ? (200 + i * 137.508) % 360 : hues.get(caller)!;
    out.set(l.id, { hue, color: oklch(tone.deepL, tone.deepC, hue), deep: true });
  });
  return out;
}
