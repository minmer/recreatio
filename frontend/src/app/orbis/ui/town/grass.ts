/**
 * ORBIS TOWN — THE GRASS of the earlier world (copied from `map3d/m3Grass.ts`, pure): a tile of drawn blades, always the same.
 * R: light (mean 0.5), G: warmth of a blade. From far away the blades melt into one calm green.
 */
import type { Rgb } from '../../../cogita/worldmap/wmColors';

const DAY = [112, 152, 74] as const, DARK = [46, 72, 44] as const, SAT = 0.77;
/** The ground's green under this light: the land taken most of the way to the green, its saturation held back. */
export function grassColour(land: Rgb, dark: boolean): Rgb {
  const to = dark ? DARK : DAY;
  const c = [0, 1, 2].map((i) => land[i]! + (to[i]! - land[i]!) * 0.86);
  const grey = 0.299 * c[0]! + 0.587 * c[1]! + 0.114 * c[2]!;
  return c.map((x) => Math.round(grey + (x - grey) * SAT)) as unknown as Rgb;
}

export function grassTile(size = 512, blades = 5200, seed = 7): Uint8Array {
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
  const light = new Float32Array(size * size).fill(0.16), warm = new Float32Array(size * size).fill(0.35);
  const k = size / 512;
  for (let b = 0; b < blades; b += 1) {
    const layer = b / blades;
    const len = (34 + rnd() * 34) * k, wide = (1.5 + rnd() * 1.7) * k;
    /* Tufts: blades near each other lean the same way, with enough spread to stay grass and not fur. */
    let x = rnd() * size, y = rnd() * size;
    const lean = Math.sin((x / size) * 2 * Math.PI) * 0.7 + Math.cos((y / size) * 2 * Math.PI * 2) * 0.5;
    let dir = Math.PI / 2 + lean + (rnd() - 0.5) * 1.9;
    const bend = ((rnd() - 0.5) * 1.5) / len;
    const shade = 0.24 + 0.5 * layer + (rnd() - 0.5) * 0.2, hue = rnd();
    for (let d = 0; d < len; d += 0.7) {
      const u = d / len, half = wide * (1 - u) * (0.55 + 0.9 * Math.min(1, u * 4)) + 0.35;
      const nx = -Math.sin(dir), ny = Math.cos(dir);
      for (let o = -half; o <= half; o += 0.6) {
        const px = ((Math.round(x + nx * o) % size) + size) % size, py = ((Math.round(y + ny * o) % size) + size) % size;
        /* Dark at the root, light at the tip; one half of the blade a little lighter (its fold). */
        light[py * size + px] = Math.max(0, Math.min(1, shade * (0.6 + 0.55 * u) + (o > 0 ? 0.05 : -0.03)));
        warm[py * size + px] = hue;
      }
      x += Math.cos(dir) * 0.7; y += Math.sin(dir) * 0.7; dir += bend * 0.7;
    }
  }
  let sum = 0;
  for (const v of light) sum += v;
  const gain = 0.5 / (sum / light.length);
  const out = new Uint8Array(size * size * 4);
  for (let i = 0; i < light.length; i += 1) {
    out[i * 4] = Math.round(Math.min(1, light[i]! * gain) * 255); out[i * 4 + 1] = Math.round(warm[i]! * 255); out[i * 4 + 2] = 128; out[i * 4 + 3] = 255;
  }
  return out;
}
