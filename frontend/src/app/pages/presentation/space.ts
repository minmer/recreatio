/**
 * 2026-11-28 — DER RAUM EINER SZENE (`scene.space`): Ebenen in der Tiefe und
 * EINE Kamera, die durch alle Szenen fährt.
 *
 * Bis hierhin fuhr eine Kamera nur beim Flug (`fly`) und nur durch die VORIGE
 * Szene; Bilder waren Bausteine mit `z`, jedes für sich, und die nächste Szene
 * blendete getrennt ein. Hier steht jede Ebene in einer Entfernung `depth` vor
 * der Kamera; wie gross sie erscheint und wo, folgt allein aus der Stelle der
 * Kamera:
 *
 * <code>
 *   k  = depth / (depth − cz)              (cz: wie weit die Kamera gefahren ist)
 *   c' = focus + (c − focus) · k           (alles wächst um denselben Fluchtpunkt)
 * </code>
 *
 * Nahe Ebenen wachsen also schnell und ziehen über den Rand hinaus, ferne
 * kaum — keine eigene Animation je Bild. Die Kamera ist EINE Zahl auf der Achse
 * der Präsentation (`cameraZ`): jede Szene mit Raum fährt von ihrer Ruhestelle
 * (dem Anfang ihrer Strecke) bis zur Ruhestelle der nächsten ihren Weg
 * `travel`; die nächste Szene beginnt dort, wo die Kamera dann ist. Rückwärts
 * ist dasselbe rückwärts, und jede Stelle ergibt immer dasselbe Bild.
 *
 * Der Übergang zweier Räume (`change: "travel"`):
 * - hat die gehende Szene ein TOR (eine Ebene mit `gate`, eine Öffnung darin),
 *   liegt die nächste Szene HINTER dem Tor im selben Raum — durch die Öffnung
 *   sieht man sie schon, die Kamera fährt hindurch, das Tor zieht vorbei;
 * - sonst blendet die nächste Szene über der fahrenden ein, während beide
 *   weiter vorwärts fahren (die ferne Ebene deckt immer den ganzen Schirm).
 * Texte (die Bausteine) gehen vorher und kommen danach: nie zwei zugleich.
 *
 * Rein, ohne Browser — `scripts/app-space-check.mjs` prüft es.
 */

export const PLANE_ROLES = ['back', 'subject', 'near'] as const;
export type PlaneRole = (typeof PLANE_ROLES)[number];

export const GATE_SHAPES = ['rect', 'arch', 'ellipse'] as const;
export type GateShape = (typeof GATE_SHAPES)[number];

/** Die Öffnung eines Tores in Prozent des BILDES (Mitte x, y; Breite w, Höhe h). */
export interface Gate {
  readonly shape: GateShape;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface PlaneBox {
  /** Mitte in Prozent der Bühne. */
  readonly x: number;
  readonly y: number;
  /** Breite in Prozent der Bühnenbreite; `h` in Prozent der Höhe (`null`: nach dem Bild). */
  readonly w: number;
  readonly h: number | null;
  /** Wo der Ausschnitt eines deckenden Bildes sitzt („57% 40%"). */
  readonly crop: string;
}

export interface Plane extends PlaneBox {
  readonly image: string;
  readonly role: PlaneRole;
  /** Entfernung vor der Kamera in ihrer Ruhestelle (Einheiten des Raumes, 10–100 000). */
  readonly depth: number;
  /** Deckend: füllt die Bühne wie `object-fit: cover` (die ferne Ebene). */
  readonly cover: boolean;
  readonly opacity: number;
  readonly gate: Gate | null;
  /** Eine ferne Ebene ohne die Hauptsache darauf (dann darf die Hauptsache eigens davor stehen). */
  readonly clean: boolean;
  readonly tall: Partial<PlaneBox> | null;
}

export interface Space {
  readonly planes: readonly Plane[];
  /** Der Fluchtpunkt in Prozent der Bühne — `null`: die Öffnung des Tores, sonst die Hauptsache, sonst die Mitte. */
  readonly focus: { readonly x: number; readonly y: number } | null;
  /** Wie weit die Kamera von dieser Ruhestelle bis zur nächsten fährt — `null`: bis ins Tor, sonst 60 % zur Hauptsache. */
  readonly travel: number | null;
  readonly tall: { readonly focus?: { readonly x: number; readonly y: number } } | null;
  /** 2026-11-29 — wie die Fahrt IN diese Szene läuft (`change: "travel"`) — `null`: die Vorgaben (`MOVE`). */
  readonly move: Move | null;
}

/* 2026-11-29 — DIE FAHRT: Kurve der Kamera, gemeinsames Wachsen des kommenden Raumes, wann er einblendet. */
export const EASES = ['smoother', 'smooth', 'sine', 'linear'] as const;
export type Ease = (typeof EASES)[number];

export interface Move {
  readonly ease: Ease;
  /** Um wie viel der kommende Raum als Ganzes wächst (0,1 = 10 %), um seinen Fluchtpunkt — und so bleibt. */
  readonly grow: number;
  /** Von wo bis wo der Fahrt (0–1) der kommende Raum einblendet. */
  readonly blend: { readonly from: number; readonly to: number };
}

export const MOVE: Move = { ease: 'smoother', grow: 0.1, blend: { from: 0.25, to: 0.85 } };
export const GROW_RANGE = [0, 0.4] as const;

/** Die Kurven: alle sanft an beiden Enden ausser `linear`; `smoother` beginnt am sanftesten (auch die Beschleunigung ist dort null). */
export function easeAt(ease: Ease, t: number): number {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  switch (ease) {
    case 'linear': return x;
    case 'smooth': return x * x * (3 - 2 * x);
    case 'sine': return 0.5 - 0.5 * Math.cos(Math.PI * x);
    default: return x * x * x * (x * (x * 6 - 15) + 10);
  }
}

export const moveOf = (space: Space | null | undefined): Move => space?.move ?? MOVE;

/** Wie weit der kommende Raum bei `pIn` eingeblendet ist. */
export function blendAt(move: Move, pIn: number): number {
  const { from, to } = move.blend;
  const t = to <= from ? (pIn >= from ? 1 : 0) : (pIn - from) / (to - from);
  return easeAt('smooth', t);
}

/** Das gemeinsame Wachsen des kommenden Raumes bei `pIn` (danach bleibt es: kein Sprung am Ende, keiner beim Gehen). */
export const growAtIn = (move: Move, pIn: number): number => 1 + move.grow * easeAt(move.ease, pIn);

export const MAX_PLANES = 8;
export const DEPTH_RANGE = [10, 100000] as const;
/** Wo eine Ebene, an der die Kamera vorbeifährt, auszublenden beginnt und fort ist (Vergrösserung). */
export const PASS_FADE = [7, 14] as const;

const record = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : {});
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const within = (v: unknown, [a, b]: readonly [number, number], fallback: number): number => Math.min(b, Math.max(a, num(v) ?? fallback));
const round = (v: number, d = 2): number => Math.round(v * 10 ** d) / 10 ** d;
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

const CROP = /^(left|right|center|top|bottom|-?\d+(\.\d+)?%)( (left|right|center|top|bottom|-?\d+(\.\d+)?%))?$/;
const cropOf = (v: unknown, fallback: string): string => {
  const s = typeof v === 'string' ? v.trim().toLowerCase().replace(/\s+/g, ' ') : '';
  return CROP.test(s) ? s : fallback;
};

function readBox(raw: Record<string, unknown>): Partial<PlaneBox> {
  const out: { -readonly [K in keyof PlaneBox]?: PlaneBox[K] } = {};
  if (num(raw.x) !== null) out.x = within(raw.x, [-200, 300], 50);
  if (num(raw.y) !== null) out.y = within(raw.y, [-200, 300], 50);
  if (num(raw.w) !== null) out.w = within(raw.w, [1, 600], 100);
  if (raw.h === null || num(raw.h) !== null) out.h = raw.h === null ? null : within(raw.h, [1, 600], 100);
  if (typeof raw.crop === 'string') out.crop = cropOf(raw.crop, 'center');
  return out;
}

function readGate(v: unknown): Gate | null {
  if (typeof v !== 'object' || v === null) return null;
  const g = record(v);
  const shape = (GATE_SHAPES as readonly string[]).includes(String(g.shape)) ? g.shape as GateShape : 'rect';
  return { shape, x: within(g.x, [0, 100], 50), y: within(g.y, [0, 100], 50), w: within(g.w, [1, 100], 20), h: within(g.h, [1, 100], 30) };
}

const focusOf = (v: unknown): { x: number; y: number } | null => {
  const f = record(v);
  return num(f.x) === null && num(f.y) === null ? null : { x: within(f.x, [0, 100], 50), y: within(f.y, [0, 100], 50) };
};

/**
 * Den Raum einer Szene lesen. `url` prüft die Adresse eines Bildes (die des
 * Lesers der Präsentation); was keine gültige hat, fällt fort.
 */
export function readSpace(value: unknown, url: (v: unknown) => string | null): Space | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const one = record(value);
  const planes: Plane[] = [];
  for (const raw of Array.isArray(one.planes) ? one.planes.slice(0, MAX_PLANES) : []) {
    const p = record(raw);
    const image = url(p.image);
    if (image === null) continue;
    const role: PlaneRole = (PLANE_ROLES as readonly string[]).includes(String(p.role)) ? p.role as PlaneRole : 'subject';
    const cover = typeof p.cover === 'boolean' ? p.cover : role === 'back';
    const box = readBox(p);
    planes.push({
      image, role, cover,
      depth: within(p.depth, DEPTH_RANGE, role === 'back' ? 4000 : role === 'near' ? 300 : 1500),
      x: cover ? 50 : box.x ?? 50,
      y: cover ? 50 : box.y ?? 50,
      w: cover ? 100 : box.w ?? 40,
      h: cover ? 100 : box.h ?? null,
      crop: box.crop ?? 'center',
      opacity: within(p.opacity, [0, 1], 1),
      gate: readGate(p.gate),
      clean: p.clean === true,
      tall: typeof p.tall === 'object' && p.tall !== null ? (() => { const t = readBox(record(p.tall)); return Object.keys(t).length === 0 ? null : t; })() : null
    });
  }
  if (planes.length === 0) return null;
  const tallFocus = focusOf(record(one.tall).focus);
  return {
    planes,
    focus: focusOf(one.focus),
    travel: num(one.travel) === null ? null : within(one.travel, [0, 100000], 0),
    tall: tallFocus === null ? null : { focus: tallFocus },
    move: readMove(one.move)
  };
}

function readMove(v: unknown): Move | null {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return null;
  const m = record(v);
  const b = record(m.blend);
  const from = within(b.from, [0, 1], MOVE.blend.from);
  const to = Math.max(from, within(b.to, [0, 1], MOVE.blend.to));
  return {
    ease: (EASES as readonly string[]).includes(String(m.ease)) ? m.ease as Ease : MOVE.ease,
    grow: within(m.grow, GROW_RANGE, MOVE.grow),
    blend: { from, to }
  };
}

export function spaceJson(space: Space): Record<string, unknown> {
  return {
    planes: space.planes.map((p) => {
      const out: Record<string, unknown> = { image: p.image, role: p.role, depth: round(p.depth, 1) };
      if (p.cover !== (p.role === 'back')) out.cover = p.cover;
      if (!p.cover) { out.x = round(p.x); out.y = round(p.y); out.w = round(p.w); if (p.h !== null) out.h = round(p.h); }
      if (p.crop !== 'center') out.crop = p.crop;
      if (p.opacity !== 1) out.opacity = round(p.opacity, 3);
      if (p.gate !== null) out.gate = { ...p.gate };
      if (p.clean) out.clean = true;
      if (p.tall !== null) out.tall = { ...p.tall };
      return out;
    }),
    ...(space.focus !== null ? { focus: { ...space.focus } } : {}),
    ...(space.travel !== null ? { travel: space.travel } : {}),
    ...(space.tall !== null ? { tall: space.tall } : {}),
    ...(space.move !== null ? { move: { ease: space.move.ease, grow: space.move.grow, blend: { ...space.move.blend } } } : {})
  };
}

/* -- Die Kamera ------------------------------------------------------------------------ */

export const gateOf = (space: Space | null | undefined): Plane | null => space?.planes.find((p) => p.gate !== null) ?? null;
const subjectOf = (space: Space): Plane | null => space.planes.find((p) => p.role === 'subject') ?? null;

/** Wie weit die Kamera in dieser Szene fährt — bis ins Tor, sonst 60 % zur Hauptsache, sonst ein wenig. */
export function travelOf(space: Space | null | undefined): number {
  if (space === null || space === undefined) return 0;
  if (space.travel !== null) return space.travel;
  const gate = gateOf(space);
  if (gate !== null) return gate.depth;
  const subject = subjectOf(space);
  return subject !== null ? subject.depth * 0.6 : Math.min(...space.planes.map((p) => p.depth)) * 0.4;
}

/** Die Tiefe, an der sich die Fahrt einer Szene misst: die Hauptsache, sonst die tiefste Ebene — immer jenseits der Fahrt. */
export function depthRefOf(space: Space | null | undefined, travel: number): number {
  if (space === null || space === undefined) return 0;
  const subject = subjectOf(space);
  const deepest = Math.max(...space.planes.map((p) => p.depth));
  return Math.max(travel * 1.15, subject?.depth ?? deepest);
}

/**
 * 2026-11-29 — GLEICHMÄSSIG FÜR DAS AUGE: die Grösse einer Ebene ist
 * depth / (depth − z) — bei gleichmässigem z wüchse sie am Ende immer
 * schneller. Die Kurve läuft darum im Logarithmus der Grösse der Bezugstiefe
 * (`ref`): z = ref · (1 − (1 − T/ref)^e) — dann wächst das Bild gleichmässig,
 * und die Kurve `e` allein bestimmt Anfahren und Ankommen, vorwärts wie rückwärts.
 */
export function perceived(e: number, travel: number, ref: number): number {
  if (travel <= 0) return 0;
  const r = ref > 0 ? travel / ref : 0;
  if (r <= 0.001 || r >= 0.999) return travel * e;
  return ref * (1 - Math.pow(1 - r, e));
}

/**
 * DIE KAMERA JEDER SZENE an der Stelle `s`: wie weit sie von deren Ruhestelle
 * gefahren ist (vorher negativ, danach mehr als `travel`).
 * 2026-11-29 — die Szene RUHT über alle ihre Schritte (`leaves[i]`: ihr letzter
 * Schritt); gefahren wird nur im Übergang bis zur Ruhestelle der nächsten
 * (`rests[i + 1]`), mit der Kurve der kommenden (`eases[i + 1]`) und gleichmässig
 * für das Auge (`refs[i]`, `perceived`). Kein Halt auf halbem Weg.
 */
export function cameraZ(
  rests: readonly number[], travels: readonly number[], s: number,
  leaves: readonly number[] = rests, eases: readonly Ease[] = [], refs: readonly number[] = []
): number[] {
  const n = rests.length;
  if (n === 0) return [];
  const origin: number[] = [];
  let sum = 0;
  for (let i = 0; i < n; i += 1) { origin.push(sum); sum += travels[i] ?? 0; }
  let z = 0;
  for (let i = 0; i < n; i += 1) {
    const travel = travels[i] ?? 0;
    const from = leaves[i] ?? rests[i];
    const to = i < n - 1 ? rests[i + 1] : from + 1;
    if (s <= from) break;
    const t = clamp01((s - from) / Math.max(1e-6, to - from));
    const e = easeAt(eases[i + 1] ?? 'linear', t);
    z = origin[i] + perceived(e, travel, refs[i] ?? 0);
    if (s < to) break;
  }
  return origin.map((o) => z - o);
}

export interface PlaneAt {
  readonly visible: boolean;
  /** Mitte in Prozent der Bühne, Grösse in Prozent (h `null`: nach dem Bild). */
  readonly x: number;
  readonly y: number;
  readonly w: number;
  /** Höhe in Prozent der Bühnenhöhe (bei einem Bild ohne `h` nach seinem Seitenverhältnis). */
  readonly h: number;
  readonly k: number;
  readonly opacity: number;
}

export const boxFor = (plane: Plane, tall: boolean): PlaneBox =>
  !tall || plane.tall === null || plane.cover ? { x: plane.x, y: plane.y, w: plane.w, h: plane.h, crop: tall && plane.tall?.crop !== undefined ? plane.tall.crop : plane.crop }
    : { x: plane.tall.x ?? plane.x, y: plane.tall.y ?? plane.y, w: plane.tall.w ?? plane.w, h: plane.tall.h === undefined ? plane.h : plane.tall.h, crop: plane.tall.crop ?? plane.crop };

/**
 * Wo das Bild eines Bildpunktes (in Prozent des Bildes) im Kasten steht, wenn
 * es den Kasten deckt (`object-fit: cover` mit `object-position: crop`).
 * `aspect` — Breite / Höhe des Bildes; `box` — Breite / Höhe des Kastens.
 */
export function coverPoint(aspect: number, box: number, crop: string, px: number, py: number): { x: number; y: number } {
  const [cx, cy] = cropPercents(crop).map((v) => v / 100);
  if (!(aspect > 0) || !(box > 0)) return { x: px, y: py };
  if (aspect > box) {
    const scaleW = aspect / box; // Bildbreite in Kastenbreiten
    const off = (1 - scaleW) * cx;
    return { x: off + px * scaleW, y: py };
  }
  const scaleH = box / aspect;
  const off = (1 - scaleH) * cy;
  return { x: px, y: off + py * scaleH };
}

export function cropPercents(crop: string): [number, number] {
  const words = crop.split(' ');
  const val = (w: string): number | null => (w === 'left' || w === 'top' ? 0 : w === 'right' || w === 'bottom' ? 100 : w === 'center' ? 50 : w.endsWith('%') ? Number(w.slice(0, -1)) : null);
  if (words.length === 1) {
    const v = val(words[0]) ?? 50;
    if (words[0] === 'top' || words[0] === 'bottom') return [50, v];
    return [v, 50];
  }
  let [a, b] = words;
  if (a === 'top' || a === 'bottom' || b === 'left' || b === 'right') [a, b] = [b, a];
  return [val(a) ?? 50, val(b) ?? 50];
}

/** Die Öffnung eines Tores in Prozent seines Kastens (bei einem deckenden Bild nach dem Ausschnitt). */
export function gateInBox(plane: Plane, box: PlaneBox, aspect: number | null, stage: { w: number; h: number }): Gate | null {
  const g = plane.gate;
  if (g === null) return null;
  if (!plane.cover || aspect === null || stage.h <= 0) return g;
  const boxAspect = (box.w / 100 * stage.w) / ((box.h ?? 100) / 100 * stage.h);
  const a = coverPoint(aspect, boxAspect, box.crop, (g.x - g.w / 2) / 100, (g.y - g.h / 2) / 100);
  const b = coverPoint(aspect, boxAspect, box.crop, (g.x + g.w / 2) / 100, (g.y + g.h / 2) / 100);
  return { shape: g.shape, x: ((a.x + b.x) / 2) * 100, y: ((a.y + b.y) / 2) * 100, w: (b.x - a.x) * 100, h: (b.y - a.y) * 100 };
}

/** Der Fluchtpunkt: gesagt, sonst die Mitte der Öffnung, sonst die Hauptsache, sonst die Mitte. */
export function focusFor(space: Space, tall: boolean, gateBox: Gate | null): { x: number; y: number } {
  const said = (tall ? space.tall?.focus : undefined) ?? space.focus;
  if (said !== null && said !== undefined) return said;
  const gate = gateOf(space);
  if (gate !== null && gateBox !== null) {
    const box = boxFor(gate, tall);
    const h = box.h ?? box.w;
    return { x: box.x + (gateBox.x / 100 - 0.5) * box.w, y: box.y + (gateBox.y / 100 - 0.5) * h };
  }
  const subject = subjectOf(space);
  if (subject !== null) { const b = boxFor(subject, tall); return { x: b.x, y: b.y }; }
  return { x: 50, y: 50 };
}

/**
 * EINE EBENE bei der Kamera `cz`. Eine ferne, deckende Ebene wird nie kleiner
 * als der Schirm (vor ihrer Ruhestelle steht sie still); was die Kamera
 * erreicht, blendet zwischen `PASS_FADE` aus und ist dahinter fort.
 */
export function planeAt(plane: Plane, cz: number, focus: { x: number; y: number }, tall: boolean, ratio = 16 / 9, aspect: number | null = null): PlaneAt {
  const box = boxFor(plane, tall);
  const h = box.h ?? box.w * ratio / (aspect !== null && aspect > 0 ? aspect : 1);
  const dist = plane.depth - cz;
  if (dist <= plane.depth / PASS_FADE[1]) return { visible: false, x: box.x, y: box.y, w: box.w, h, k: Infinity, opacity: 0 };
  let k = plane.depth / dist;
  if (plane.cover && k < 1) k = 1;
  const opacity = plane.opacity * (1 - clamp01((k - PASS_FADE[0]) / (PASS_FADE[1] - PASS_FADE[0])));
  return {
    visible: opacity > 0.001,
    x: focus.x + (box.x - focus.x) * k,
    y: focus.y + (box.y - focus.y) * k,
    w: box.w * k,
    h: h * k,
    k,
    opacity
  };
}

/** Die Öffnung eines Tores auf der Bühne (Prozent der Bühne), wo das Tor gerade steht. */
export function gateOnStage(at: PlaneAt, g: Gate): Gate {
  return { shape: g.shape, x: at.x + (g.x / 100 - 0.5) * at.w, y: at.y + (g.y / 100 - 0.5) * at.h, w: g.w / 100 * at.w, h: g.h / 100 * at.h };
}

/**
 * Die Öffnung als Ausschnitt (`clip-path`): `hole` — der ganze Kasten ohne
 * das Loch (das Tor selbst); sonst ALLES AUSSER dem Loch für das, was hinter
 * dem Tor im selben Raum steht (dort sieht man die nächste Szene).
 */
export function gateClip(g: Gate, boxRatio = 1): string {
  const l = g.x - g.w / 2, r = g.x + g.w / 2, t = g.y - g.h / 2, b = g.y + g.h / 2;
  const pts: [number, number][] = [];
  if (g.shape === 'rect') pts.push([l, t], [r, t], [r, b], [l, b]);
  else if (g.shape === 'ellipse') {
    for (let n = 0; n < 32; n += 1) { const a = (n / 32) * Math.PI * 2; pts.push([g.x + Math.cos(a) * g.w / 2, g.y + Math.sin(a) * g.h / 2]); }
  } else {
    /* Ein Bogen: unten gerade, oben ein Halbkreis über die ganze Breite — `boxRatio` (Breite/Höhe des Kastens in Punkten) hält ihn rund. */
    const ry = Math.min(g.h, (g.w / 2) * boxRatio);
    pts.push([l, b]);
    for (let n = 0; n <= 16; n += 1) { const a = Math.PI - (n / 16) * Math.PI; pts.push([g.x + Math.cos(a) * g.w / 2, t + ry - Math.sin(a) * ry]); }
    pts.push([r, b]);
  }
  const p = (x: number, y: number) => `${round(x, 3)}% ${round(y, 3)}%`;
  return `polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, ${pts.map(([x, y]) => p(x, y)).join(', ')}, ${p(pts[0][0], pts[0][1])}, 0% 0%)`;
}

/* -- Der Übergang zweier Räume ------------------------------------------------------- */

/** Wann der gehende Text fort ist und wann der kommende anfängt (Anteil des Übergangs). */
export const TEXT_GAP = { out: 0.35, in: 0.6 } as const;

export const textOut = (pOut: number): number => 1 - clamp01(pOut / TEXT_GAP.out);
export const textIn = (pIn: number): number => clamp01((pIn - TEXT_GAP.in) / (1 - TEXT_GAP.in));

/* -- Prüfen ------------------------------------------------------------------------- */

export interface SpaceProblem {
  readonly key: 'noBack' | 'gateNotLast' | 'travelPastSubject' | 'nearInside' | 'subjectOverPhoto' | 'gateNoNext' | 'noTravelChange' | 'depthOrder' | 'twoGates';
  readonly scene: string;
  readonly level: 'error' | 'warning' | 'info';
  readonly plane?: number;
}

/**
 * Was an den Räumen einer Präsentation nicht stimmt — für den Import, den
 * Editor und die Vorschau (dieselben Regeln, die die Dokumentation nennt).
 */
export function spaceProblems(scenes: readonly { readonly key: string; readonly change: string; readonly space?: Space | null }[]): SpaceProblem[] {
  const out: SpaceProblem[] = [];
  scenes.forEach((sc, i) => {
    const space = sc.space;
    const next = scenes[i + 1];
    if (space === null || space === undefined) return;
    if (!space.planes.some((p) => p.cover)) out.push({ key: 'noBack', scene: sc.key, level: 'warning' });
    const gates = space.planes.filter((p) => p.gate !== null);
    if (gates.length > 1) out.push({ key: 'twoGates', scene: sc.key, level: 'error' });
    const gate = gates[0];
    const travel = travelOf(space);
    if (gate !== undefined) {
      if (next === undefined || next.space === null || next.space === undefined) out.push({ key: 'gateNoNext', scene: sc.key, level: 'warning' });
      else if (next.change !== 'travel') out.push({ key: 'noTravelChange', scene: next.key, level: 'warning' });
      if (travel < gate.depth) out.push({ key: 'gateNotLast', scene: sc.key, level: 'warning' });
    } else {
      const subject = space.planes.find((p) => p.role === 'subject');
      if (subject !== undefined && travel >= subject.depth * 0.9) out.push({ key: 'travelPastSubject', scene: sc.key, level: 'warning' });
    }
    if (next?.space !== null && next?.space !== undefined && gate === undefined && next.change !== 'travel') out.push({ key: 'noTravelChange', scene: next.key, level: 'info' });
    space.planes.forEach((p, n) => {
      if (p.role === 'near' && !p.cover) {
        for (const tall of [false, true]) {
          const b = boxFor(p, tall);
          const h = b.h ?? b.w;
          const inside = b.x - b.w / 2 > 0 && b.x + b.w / 2 < 100 && b.y - h / 2 > 0 && b.y + h / 2 < 100;
          if (inside) { out.push({ key: 'nearInside', scene: sc.key, level: 'warning', plane: n + 1 }); break; }
        }
      }
      if (p.role === 'near' && space.planes.some((q) => q.role !== 'near' && q.depth <= p.depth)) out.push({ key: 'depthOrder', scene: sc.key, level: 'warning', plane: n + 1 });
    });
    const back = space.planes.find((p) => p.cover && p.gate === null);
    if (back !== undefined && !back.clean && space.planes.some((p) => p.role === 'subject' && !p.cover)) out.push({ key: 'subjectOverPhoto', scene: sc.key, level: 'info' });
  });
  return out;
}
