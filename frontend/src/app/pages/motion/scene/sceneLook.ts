/**
 * 2026-12-23 — THE LOOK OF A SCENE BY ZOOM, PICTURES AND WAYS (format in documentation/scene-module-format.md, "Zoom levels,
 * pictures, ways"). Read tolerantly like the rest of `model.ts`; every key is optional and a scene without them draws exactly
 * as before.
 *
 * <code>
 *   kind    "look": { "shape": "card"|"pill"|"note"|"ghost"|"quote"|"island"|"core"|"story", "tone": "plain"|"accent"|"info"|"ok"|
 *                     "warn"|"danger"|"muted", "icon": "❝", "em": [9, 3.4], "words": 1.4, "appear": "far"|"middle"|"near",
 *                     connections: "line": "solid"|"dashed"|"dotted", "quiet": true, "hidden": true }
 *           "picture": { "fit": "cover"|"contain", "opacity": 0.25 }        — an image thing (its `src` on the thing)
 *   thing   "levels": { "far": "…", "middle": "…", "near": "…" }           — its words at each zoom level ("" = none there)
 *           "sub": "Oz 6,6"   a small second line    "appear": "middle"   drawn only from that level on    "tone": "warn"
 *           "src", "fit", "opacity", "background": true                   — a picture; as the faded background of the whole scene
 *   world   "zoom": { "middle": 1.6, "near": 3.2, "words": 0.5 }          — the levels by zoom, counted as on a screen where the whole
 *                                                                           drawing is 330 px wide (1 = the whole drawing on a phone;
 *                                                                           the app multiplies the camera zoom by the shown width / 330),
 *                                                                           and the size of the words at the whole view (1 = as always)
 *           "ways": [{ "id", "name", "points": [ids], "labels": { id: "0:15" }, "says": { id: "…" }, "faded": [ids], "half": [ids],
 *                      "on": true, "zoom": 3.2 }]                          — ordered lines through things, numbered stations (zoom as above)
 *           "roam": true                                                   — the reader zooms and pans (pinch, Ctrl+wheel, double tap)
 * </code>
 */

import { appLang } from '../../../core/i18n';
import { isObject, record } from '../../../core/jsonKit';

/** Words for people: a text, or one per language (as `unitModel.ts` `said`, kept here so the two files do not import each other). */
function said(v: unknown, max: number): string {
  if (typeof v === 'string') return v.trim().slice(0, max);
  if (!isObject(v)) return '';
  const own = v[appLang()];
  const any = typeof own === 'string' ? own : Object.values(v).find((x) => typeof x === 'string');
  return typeof any === 'string' ? any.trim().slice(0, max) : '';
}

export const LOOK_SHAPES = ['card', 'pill', 'note', 'ghost', 'quote', 'island', 'core', 'story'] as const;
export type LookShape = (typeof LOOK_SHAPES)[number];
export const LOOK_TONES = ['plain', 'accent', 'info', 'ok', 'warn', 'danger', 'muted'] as const;
export type LookTone = (typeof LOOK_TONES)[number];
export const LINE_STYLES = ['solid', 'dashed', 'dotted'] as const;
export type LineStyle = (typeof LINE_STYLES)[number];
export const ZOOM_LEVELS = ['far', 'middle', 'near'] as const;
export type ZoomLevel = (typeof ZOOM_LEVELS)[number];

export const LOOK_LIMITS = { ways: 12, levelText: 400, sub: 60, label: 40, say: 300, src: 2000, icon: 4 } as const;

/** How a kind looks (all optional): its shape, tone and icon; its size in words; when it is drawn; a connection's line. */
export interface KindLook {
  readonly shape: LookShape;
  readonly tone: LookTone;
  readonly icon: string;
  /** The box in units of the scene's word size (`null`: as before — `box` and its words). */
  readonly em: readonly [number, number] | null;
  /** How large its words may be, against the scene's word size. */
  readonly words: number;
  /** Drawn only from this zoom level on. */
  readonly appear: ZoomLevel;
  readonly line: LineStyle;
  readonly quiet: boolean;
  /** A connection that only holds the layout together: not drawn. */
  readonly hidden: boolean;
}

export interface PictureLook {
  readonly fit: 'cover' | 'contain';
  readonly opacity: number;
}

/** What a thing says about its own look. */
export interface ThingLook {
  readonly levels: Readonly<Partial<Record<ZoomLevel, string>>>;
  readonly sub: string;
  readonly appear: ZoomLevel | null;
  readonly tone: LookTone | null;
  readonly src: string | null;
  readonly fit: 'cover' | 'contain' | null;
  readonly opacity: number | null;
  readonly background: boolean;
}

export interface ZoomSpec {
  /** From this zoom on the middle level, from `near` the near one — counted as on a screen where the whole drawing is 330 px wide. */
  readonly middle: number;
  readonly near: number;
  /** The scene's words at the whole view against the usual size (a scene made to be zoomed into has smaller ones). */
  readonly words: number;
}

export interface WaySpec {
  readonly id: string;
  readonly name: string;
  readonly points: readonly string[];
  /** Words at a station (a minute). */
  readonly labels: Readonly<Record<string, string>>;
  /** What a step of this way says (when the way is played). */
  readonly says: Readonly<Record<string, string>>;
  /** Things this way leaves out (faded while it is shown alone) and takes only briefly (half strength). */
  readonly faded: readonly string[];
  readonly half: readonly string[];
  /** Drawn when the host chooses no way itself. */
  readonly on: boolean;
  /** How close the camera comes to a station when the way is played. */
  readonly zoom: number;
}

const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const ID = /^[\p{L}_][\p{L}\p{N}_-]{0,31}$/u;
const idOf = (v: unknown): string | null => (typeof v === 'string' && ID.test(v.trim()) ? v.trim() : null);
const ids = (v: unknown, max = 80): string[] => [...new Set((Array.isArray(v) ? v : []).map(idOf).filter((x): x is string => x !== null))].slice(0, max);
const oneOf = <T extends string>(all: readonly T[], v: unknown, fallback: T): T => ((all as readonly unknown[]).includes(v) ? v as T : fallback);
const levelOf = (v: unknown): ZoomLevel | null => ((ZOOM_LEVELS as readonly unknown[]).includes(v) ? v as ZoomLevel : null);

/** A picture's address: here (`/…`), on the web, a picture of the page, or one the host opened (`blob:`, a small `data:image`). */
export function pictureSrc(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  if (/^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(s)) return s.length <= 400_000 ? s : null;
  return s.length <= LOOK_LIMITS.src && /^(https?:\/\/|\/(?!\/)|page-image:|blob:)[^\s"'<>\\]+$/i.test(s) ? s : null;
}

const map = (v: unknown, max: number, length: number): Record<string, string> => {
  const out: Record<string, string> = {};
  for (const [k, x] of Object.entries(record(v)).slice(0, max)) {
    const id = idOf(k);
    const words = said(x, length);
    if (id !== null && words !== '') out[id] = words;
  }
  return out;
};

/** The look of a kind — `null`: none given. */
export function readKindLook(one: Record<string, unknown>): KindLook | null {
  if (!isObject(one.look)) return null;
  const l = one.look;
  const em = Array.isArray(l.em) && l.em.length === 2 && finite(l.em[0]) !== null && finite(l.em[1]) !== null
    ? [Math.max(1, Math.min(60, l.em[0] as number)), Math.max(1, Math.min(40, l.em[1] as number))] as const : null;
  return {
    shape: oneOf(LOOK_SHAPES, l.shape, 'card'), tone: oneOf(LOOK_TONES, l.tone, 'plain'), icon: said(l.icon, LOOK_LIMITS.icon), em,
    words: Math.max(0.3, Math.min(4, finite(l.words) ?? 1)), appear: levelOf(l.appear) ?? 'far',
    line: oneOf(LINE_STYLES, l.line, 'solid'), quiet: l.quiet === true, hidden: l.hidden === true
  };
}

export function readPictureLook(one: Record<string, unknown>): PictureLook | null {
  if (!isObject(one.picture) && one.picture !== true) return null;
  const p = record(one.picture);
  return { fit: p.fit === 'contain' ? 'contain' : 'cover', opacity: Math.max(0, Math.min(1, finite(p.opacity) ?? 1)) };
}

/** The look of a thing — `null`: none given. */
export function readThingLook(one: Record<string, unknown>): ThingLook | null {
  const levels: Partial<Record<ZoomLevel, string>> = {};
  if (isObject(one.levels)) for (const level of ZOOM_LEVELS) if (one.levels[level] !== undefined) levels[level] = said(one.levels[level], LOOK_LIMITS.levelText);
  const sub = said(one.sub, LOOK_LIMITS.sub);
  const appear = levelOf(one.appear);
  const tone = (LOOK_TONES as readonly unknown[]).includes(one.tone) ? one.tone as LookTone : null;
  const src = pictureSrc(one.src);
  const fit = one.fit === 'contain' || one.fit === 'cover' ? one.fit : null;
  const opacity = finite(one.opacity) === null ? null : Math.max(0, Math.min(1, one.opacity as number));
  const background = one.background === true;
  if (Object.keys(levels).length === 0 && sub === '' && appear === null && tone === null && src === null && fit === null && opacity === null && !background) return null;
  return { levels, sub, appear, tone, src, fit, opacity, background };
}

export function readZoom(v: unknown): ZoomSpec | null {
  if (!isObject(v)) return null;
  const middle = Math.max(1, Math.min(20, finite(v.middle) ?? 1.6));
  return { middle, near: Math.max(middle, Math.min(40, finite(v.near) ?? middle * 2)), words: Math.max(0.03, Math.min(1, finite(v.words) ?? 1)) };
}

export function readWays(v: unknown): WaySpec[] {
  const seen = new Set<string>();
  return (Array.isArray(v) ? v : []).slice(0, LOOK_LIMITS.ways).flatMap((raw, i): WaySpec[] => {
    const w = record(raw);
    const id = idOf(w.id) ?? `w${i + 1}`;
    /* a way may come back to a thing (a sermon returns to its image): the stations keep their order and their repeats */
    const points = (Array.isArray(w.points) ? w.points : []).map(idOf).filter((x): x is string => x !== null).slice(0, 120);
    if (seen.has(id) || points.length === 0) return [];
    seen.add(id);
    return [{
      id, name: said(w.name, 80), points, labels: map(w.labels, 80, LOOK_LIMITS.label), says: map(w.says, 80, LOOK_LIMITS.say),
      faded: ids(w.faded), half: ids(w.half), on: w.on === true, zoom: Math.max(1, Math.min(40, finite(w.zoom) ?? 3.2))
    }];
  });
}

/** The zoom level at a zoom `z` (camera zoom × shown width / 330). */
export function levelAt(zoom: ZoomSpec | null, z: number): ZoomLevel | null {
  if (zoom === null) return null;
  return z >= zoom.near - 1e-6 ? 'near' : z >= zoom.middle - 1e-6 ? 'middle' : 'far';
}

/** Is something that appears from `from` on drawn at `level`? */
export const appearsAt = (from: ZoomLevel, level: ZoomLevel | null): boolean => level === null || ZOOM_LEVELS.indexOf(level) >= ZOOM_LEVELS.indexOf(from);

/** The words of a thing at a level: its own for that level, else the nearest less detailed one it has, else its text. */
export function wordsAt(look: ThingLook | null, level: ZoomLevel | null, text: string): string {
  if (look === null || level === null) return text;
  const order: readonly ZoomLevel[] = level === 'near' ? ['near', 'middle'] : level === 'middle' ? ['middle'] : ['far'];
  for (const l of order) if (look.levels[l] !== undefined) return look.levels[l]!;
  return text;
}
