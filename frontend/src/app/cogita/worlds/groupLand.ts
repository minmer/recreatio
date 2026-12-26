/**
 * 2026-12-26 — WAS DIE KARTE EINER GRUPPE ZEIGT (documentation/COGITA-WORLDS.md, 4b), rein: aus Höhenkarte und Bild jeder Welt ihre runde
 * Insel in Bildpunkten. Gezeichnet wird in `GroupMap.tsx`, wo die Inseln liegen sagt `groupLayout.ts` — für alle dieselbe Lage.
 * <code>
 *   hadIn         welche Türme dieser Lernende dort hat (Stellen in `HeightMap.ids`) — `null`: noch nicht nachgesehen
 *   groupScale    wie gross die Karte wird: sie passt in die Breite; auf einem Handy werden die Inseln nie kleiner, als ein Finger und ein
 *                 Name brauchen (dann lässt sich das Meer verschieben)
 *   landOf        Küste, Gebiete (nach dem Anteil der gewonnenen Türme) und Türme als wenige Pfade, in die Scheibe eingepasst
 *   labelsOf      wo die Namen stehen: unter der Insel, sonst darüber oder daneben — nie über einer anderen Insel, wenn es anders geht
 * </code>
 * Geprüft in `scripts/app-worlds-map-check.mjs`.
 */

import { groupBox, type PlacedWorld } from './groupLayout';
import type { HeightMap, TowerPicture } from './types';

/* -- Was er dort hat ------------------------------------------------------------------------------------------------------------------ */

/** Die Türme, die im Bild stehen und nicht gefallen sind. */
export function hadIn(map: HeightMap | null, picture: TowerPicture | null | undefined, now: number): ReadonlySet<number> | null {
  if (map === null || picture == null) return null;
  const has = new Set(picture.has.filter(([, falls]) => falls === 0 || falls * 1000 > now).map(([id]) => id));
  const out = new Set<number>();
  map.ids.forEach((id, i) => { if (has.has(id)) out.add(i); });
  return out;
}

/** Wie viel eines Gebiets gewonnen ist: 0 nichts · 1 ein wenig · 2 etwa die Hälfte · 3 das meiste · 4 alles. */
export type Won = 0 | 1 | 2 | 3 | 4;
export const wonOf = (had: number, all: number): Won => (all === 0 || had === 0 ? 0 : had >= all ? 4 : had * 3 <= all ? 1 : had * 3 <= 2 * all ? 2 : 3);

/* -- Die Grösse ------------------------------------------------------------------------------------------------------------------------- */

/** Bildpunkte: die kleinste Insel hat mindestens diesen Radius (ein Finger, und ein Name darunter) … */
export const LEAST_R = 34;
/** … und auf einem breiten Bild wächst die kleinste nicht über diesen hinaus. */
const MOST_R = 78;
/** Rand um die äussersten Inseln (Bildpunkte; für die Namen kommt dazu, was sie brauchen). */
export const SHORE = 18;

/** Bildpunkte je Einheit der Lage. `high`: so hoch darf sie werden, solange die Inseln nicht zu klein werden (0: egal). */
export function groupScale(placed: readonly PlacedWorld[], wide: number, high = 0): number {
  if (placed.length === 0) return 1;
  const box = groupBox(placed);
  const smallest = Math.min(...placed.map((p) => p.r));
  const fit = Math.min((wide - 2 * SHORE) / box.w, high > 0 ? (high - 2 * SHORE) / box.h : Infinity);
  return Math.max(LEAST_R / smallest, Math.min(MOST_R / smallest, fit));
}

/* -- Eine Insel --------------------------------------------------------------------------------------------------------------------------- */

export interface Land {
  /** Die Küste, ein geschlossener Pfad. */
  readonly coast: string;
  /** Der Anteil der ganzen Insel (sie hat keine Gebiete, oder zwischen ihnen). */
  readonly won: Won;
  /** Die Gebiete, die weiten zuerst; `inner`: ein Teil eines Landes. */
  readonly regions: readonly { readonly d: string; readonly won: Won; readonly inner: boolean }[];
  /** Die Türme, die er hat, und die übrigen: Punkte (`M x y h 0`, ein runder Strich ist ein Punkt). */
  readonly had: string;
  readonly rest: string;
  /** So dick ist ein Punkt. */
  readonly dot: number;
}

const n1 = (v: number): string => String(Math.round(v * 10) / 10);

/** Ein weicher geschlossener Pfad: jede Ecke wird eine Kurve von Mitte zu Mitte. */
export function softRing(ring: readonly number[], at: (x: number, y: number) => readonly [number, number]): string {
  const n = Math.floor(ring.length / 2);
  if (n < 3) return '';
  const p = Array.from({ length: n }, (_, i) => at(ring[2 * i]!, ring[2 * i + 1]!));
  const mid = (i: number): readonly [number, number] => { const a = p[i % n]!, b = p[(i + 1) % n]!; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  let d = `M${n1(mid(n - 1)[0])} ${n1(mid(n - 1)[1])}`;
  for (let i = 0; i < n; i += 1) { const [cx, cy] = p[i]!, [x, y] = mid(i); d += `Q${n1(cx)} ${n1(cy)} ${n1(x)} ${n1(y)}`; }
  return `${d}Z`;
}

/** So viel der Scheibe füllt das Land; der Rest ist flaches Wasser. */
const FILL = 0.84;

/** DAS LAND EINER WELT in ihrer Scheibe (Mitte x, y und Radius r in Bildpunkten) — `null`: keine Höhenkarte, oder keine Türme darauf. */
export function landOf(map: HeightMap | null, had: ReadonlySet<number> | null, x: number, y: number, r: number): Land | null {
  if (map === null || map.ids.length === 0) return null;
  const pts: (readonly [number, number])[] = [];
  for (let i = 0; i + 1 < map.coast.length; i += 2) pts.push([map.coast[i]!, map.coast[i + 1]!]);
  const round = pts.length < 3;
  if (round) pts.push(...map.xy);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const far = Math.max(1, ...pts.map((p) => Math.hypot(p[0] - cx, p[1] - cy)));
  /* Ohne Küste (eine alte oder sehr kleine Welt): ein rundes Land, die Türme etwas weiter innen. */
  const k = ((round ? 0.72 : 1) * FILL * r) / far;
  const at = (px: number, py: number): readonly [number, number] => [x + (px - cx) * k, y + (py - cy) * k];
  const disc = (): string => { const R = FILL * r; return `M${n1(x - R)} ${n1(y)}a${n1(R)} ${n1(R)} 0 1 0 ${n1(2 * R)} 0a${n1(R)} ${n1(R)} 0 1 0 ${n1(-2 * R)} 0Z`; };
  const count = (towers: readonly number[]): number => (had === null ? 0 : towers.reduce((s, i) => s + (had.has(i) ? 1 : 0), 0));
  const dots = (want: boolean): string => map.xy.map((p, i) => { if ((had?.has(i) ?? false) !== want) return ''; const [a, b] = at(p[0], p[1]); return `M${n1(a)} ${n1(b)}h0`; }).join('');
  /* Punkte, die man zählen kann, ohne dass sie sich in einer grossen Welt berühren. */
  const dot = Math.max(1.8, Math.min(6.5, (0.62 * FILL * r) / Math.sqrt(map.ids.length)));
  return {
    coast: round ? disc() : softRing(map.coast, at), won: wonOf(had?.size ?? 0, map.ids.length),
    regions: [...map.regions].sort((a, b) => a.level - b.level).filter((g) => g.towers.length > 0 && g.ring.length >= 6)
      .map((g) => ({ d: softRing(g.ring, at), won: wonOf(count(g.towers), g.towers.length), inner: g.level > 0 })),
    had: dots(true), rest: dots(false), dot: Math.round(dot * 10) / 10
  };
}

/* -- Die Namen ---------------------------------------------------------------------------------------------------------------------------- */

export interface Disc { readonly x: number; readonly y: number; readonly r: number }
export interface MapLabel {
  readonly lines: readonly string[];
  /** Wo die erste Zeile steht (Grundlinie) und wie sie ausgerichtet ist. */
  readonly x: number;
  readonly y: number;
  readonly anchor: 'middle' | 'start' | 'end';
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
}

/** Eine Zeile Schrift ist so hoch (Teile der Schriftgrösse) und ein Zeichen im Mittel so breit. */
export const LINE = 1.25;
const WIDE = 0.57;
/** Eine Zeile eines Namens hat höchstens so viele Zeichen; ein Name höchstens zwei Zeilen. */
const LINE_CHARS = 18;
/** … oder so viele, wo es eng ist. */
const SHORT_CHARS = 11;

/** Ein Name in höchstens zwei Zeilen; was nicht passt, endet mit „…". */
export function nameLines(name: string, max = LINE_CHARS): string[] {
  const words = name.replace(/\s+/g, ' ').trim().split(' ').map((w) => ([...w].length > max ? `${[...w].slice(0, max - 1).join('')}…` : w));
  const lines: string[] = [];
  for (const w of words) {
    const last = lines[lines.length - 1];
    if (last !== undefined && [...last].length + 1 + [...w].length <= max) lines[lines.length - 1] = `${last} ${w}`;
    else if (lines.length < 2) lines.push(w);
    else { lines[1] = `${[...lines[1]!].slice(0, max - 1).join('').trimEnd()}…`; break; }
  }
  return lines;
}

const over = (a: MapLabel['box'], b: MapLabel['box']): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** Wie weit ein Kasten in eine Scheibe reicht, mal seine Zeilenhöhe — ein Mass wie die Fläche in `over`. */
const onDisc = (a: MapLabel['box'], d: Disc): number =>
  20 * Math.max(0, d.r + 1 - Math.hypot(d.x - Math.max(a.x, Math.min(d.x, a.x + a.w)), d.y - Math.max(a.y, Math.min(d.y, a.y + a.h))));

/**
 * WO DIE NAMEN STEHEN. `texts`: je Insel ihr Name und die kleine Zeile darunter; `px`: Grösse der beiden Schriften. Immer dieselbe Antwort für
 * dieselbe Karte: der Reihe nach, zuerst unter der Insel, dann darüber, rechts, links, dann etwas verschoben, mit `ashore` auch über dem
 * eigenen Ufer — der erste Platz ohne Überdeckung, sonst der mit der kleinsten (`clash`: wie viel sich dann noch überdeckt).
 */
export function labelsOf(discs: readonly Disc[], texts: readonly { readonly name: string; readonly small: readonly string[] }[], px: { readonly name: number; readonly small: number }, ashore = true): { readonly labels: MapLabel[]; readonly clash: number } {
  const done: MapLabel[] = [];
  let clash = 0;
  discs.forEach((d, i) => {
    const { name, small } = texts[i]!;
    const gap = 5;
    /** Ein Name in diesen Zeilen, an jedem Platz, den er haben kann. */
    const placesOf = (lines: readonly string[], own: boolean): readonly (Omit<MapLabel, 'y' | 'box'> & { readonly top: number; readonly w: number; readonly h: number })[] => {
      const w = Math.max(...lines.map((l) => [...l].length * WIDE * px.name), ...small.map((l) => [...l].length * WIDE * px.small)) + 4;
      const h = lines.length * LINE * px.name + small.length * LINE * px.small;
      const places: readonly { x: number; top: number; anchor: MapLabel['anchor'] }[] = own ? [0, 0.2, -0.2, 0.4, -0.4].flatMap((q) => [
        { x: d.x + q * w, top: d.y + 0.72 * d.r, anchor: 'middle' as const }, { x: d.x + q * w, top: d.y - 0.72 * d.r - h, anchor: 'middle' as const }
      ]) : [{ x: d.x, top: d.y + d.r + gap, anchor: 'middle' }, { x: d.x, top: d.y - d.r - gap - h, anchor: 'middle' },
      { x: d.x + d.r + gap + 2, top: d.y - h / 2, anchor: 'start' }, { x: d.x - d.r - gap - 2, top: d.y - h / 2, anchor: 'end' },
      ...[0.2, -0.2, 0.4, -0.4].flatMap((q) => [{ x: d.x + q * w, top: d.y + d.r + gap, anchor: 'middle' as const }, { x: d.x + q * w, top: d.y - d.r - gap - h, anchor: 'middle' as const }])];
      return places.map((p) => ({ ...p, lines, w, h }));
    };
    /* Zuerst wie er ist, dann in kürzeren Zeilen, zuletzt über dem eigenen Ufer (die Schrift hat einen Rand in der Farbe des Meeres). */
    const usual = nameLines(name), short = nameLines(name, SHORT_CHARS);
    const places = [...placesOf(usual, false), ...(short.length > usual.length ? placesOf(short, false) : []), ...(ashore ? placesOf(usual, true) : [])];
    let best: MapLabel | null = null, least = Infinity;
    for (const p of places) {
      const box = { x: p.anchor === 'middle' ? p.x - p.w / 2 : p.anchor === 'start' ? p.x : p.x - p.w, y: p.top, w: p.w, h: p.h };
      let cost = 0;
      discs.forEach((o, j) => { if (j !== i) cost += onDisc(box, o); });
      for (const l of done) cost += over(box, l.box);
      if (cost < least - 1) { least = cost; best = { lines: p.lines, x: p.x, y: p.top + px.name, anchor: p.anchor, box }; }
      if (cost === 0) break;
    }
    done.push(best!);
    clash += least;
  });
  return { labels: done, clash };
}

/** So weit darf die Karte für ihre Namen wachsen, in Schritten — die ersten, ehe ein Name über das eigene Ufer geht. */
const ROOMIER = 1.09, STEPS = 9, CLEAR = 3;
/** INSELN UND NAMEN IN BILDPUNKTEN: so gross wie `k` sagt — und liegt dabei ein Name auf etwas, etwas grösser, bis alle Platz haben. */
export function spread(placed: readonly PlacedWorld[], k: number, texts: Parameters<typeof labelsOf>[1], px: Parameters<typeof labelsOf>[2]): { readonly discs: readonly Disc[]; readonly labels: readonly MapLabel[] } {
  let best: { discs: Disc[]; labels: MapLabel[]; clash: number } | null = null;
  for (let step = 0; step < CLEAR + STEPS; step += 1) {
    const at = k * ROOMIER ** (step < CLEAR ? step : step - CLEAR);
    const discs = placed.map((p) => ({ x: p.x * at, y: p.y * at, r: p.r * at }));
    const now = { discs, ...labelsOf(discs, texts, px, step >= CLEAR) };
    if (best === null || now.clash < best.clash) best = now;
    if (now.clash === 0) break;
  }
  return best!;
}

/** Ein Weg über das Meer zwischen zwei Inseln, die einander brauchen: ein flacher Bogen von Ufer zu Ufer. */
export function ferry(a: Disc, b: Disc): string {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (d <= a.r + b.r) return '';
  const ux = (b.x - a.x) / d, uy = (b.y - a.y) / d;
  const x0 = a.x + ux * (a.r + 3), y0 = a.y + uy * (a.r + 3), x1 = b.x - ux * (b.r + 3), y1 = b.y - uy * (b.r + 3);
  const bend = Math.min(16, 0.14 * d);
  return `M${n1(x0)} ${n1(y0)}Q${n1((x0 + x1) / 2 - uy * bend)} ${n1((y0 + y1) / 2 + ux * bend)} ${n1(x1)} ${n1(y1)}`;
}
