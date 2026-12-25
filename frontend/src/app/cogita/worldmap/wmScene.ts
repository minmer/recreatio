/**
 * 2026-11-09 — WAS DIE WELTKARTE ZEICHNET (spec §4), fertig gerechnet für den Zeichner (`WorldPillars.tsx`): Säulen mit Farbe,
 * Sättigung, Höhe, Stufen und Punkt; Blöcke als Scheiben; das Haus; je Abschnitt eine Spur auf seinem Gleis — parallel zu
 * den anderen Linien desselben Gleises, immer in derselben Reihenfolge, 5 Einheiten auseinander. Eine Spur endet am VOLLEN
 * Rand (dort endet das Gleis); das gerade Stück bis zum gezeichneten Rand setzt der Zeichner (die Breite der Säulen ändert
 * nichts hier, §4.7). Rein.
 */

import type { LockSymbol } from './wmConditions';
import type { Rgb } from './wmColors';
import type { LineColour } from './wmColors';
import type { Geometry } from './wmGeometry';
import type { IslandInput } from './wmIsland';
import { HOME_ID } from './wmGeometry';
import type { WorldState } from './wmState';
import { laneOffset, offsetPoints } from './wmTracks';
import { isJunction, type Lines, type Section, type World } from './wmTypes';

export interface ScenePlace {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  /** Der volle Radius. */
  readonly r: number;
  readonly block?: string;
  /** Die Farbe des Themas (ungemischt). */
  readonly color: Rgb;
  readonly sat: 'never' | 'partly' | 'full';
  /** Was bis hierher fehlt (Karten) — die Höhe. */
  readonly missing: number;
  readonly total: number;
  readonly conquered: boolean;
  readonly levels: number;
  readonly level: number;
  readonly dot: 'green' | 'yellow' | 'orange' | null;
  readonly station: boolean;
  /** „Mistrzowsko" — ein Stern auf der Säule. */
  readonly perfect: boolean;
  /** Wie die Karten des Ortes sitzen (gekonnt, im Lernen, verblasst/neu) — der Ring eines eroberten Ortes. */
  readonly knowledge: { readonly known: number; readonly learning: number; readonly faded: number };
  /** 2026-11-20 — wie gut der Ort sitzt, 0–1 (`PlaceState.share`): die Farbe seines Rings. */
  readonly share: number;
  /** 2026-11-20 — Schritte der Nachhilfe an den Fragen dieses Ortes: eine kleine Schleife am Turm (nie im Fortschritt). */
  readonly remedial?: number;
  /** 2026-11-10 — was dem Turm SELBST noch fehlt (Karten): die Höhe des Turms über seinen Scheiben. */
  readonly own: number;
  /**
   * 2026-11-10 (Eigentümer: „jeder Turm steht auf Scheiben, eine je Turm, der vorher noch erobert werden muss") — DIE SCHEIBEN: jede
   * nicht eroberte Voraussetzung (auch mittelbar) einmal; unten, was zuerst zu tun ist, oben eine unmittelbare Voraussetzung.
   */
  readonly discs: readonly string[];
  /** 2026-11-12 (Einstufung) — durch eine Einstufung gutgeschrieben (nicht durch alle Karten erobert): ein gestricheltes Zeichen. */
  readonly placed: boolean;
  /** 2026-12-04 (Mitgewusst) — alles, was nicht selbst gekonnt ist, gilt als gekonnt durch das, was darauf aufbaut (`PlaceState.byImplied`): ein gepunkteter Ring. */
  readonly implied: boolean;
  /** Erobert, und Karten sind fällig (zu wiederholen): ein Fähnchen, auch von weit. */
  readonly due: boolean;
  /** 2026-11-11 — wie viel zu wiederholen ist (Anteil der Karten): die Farbe des Fähnchens (`dueLevel`). */
  readonly dueShare: number;
}

/**
 * 2026-11-09 (Eigentümer) — WAS EIN WEG JETZT FÜR DICH IST. Kräftig nur, was die Kenntnis weiterbringt (`grow`: offen, und er
 * bringt Karten, die noch nicht sitzen). Alles andere leise, und jedes anders: `travelled` (schon gefahren), `idle` (offen,
 * bringt nichts Neues), `locked` (noch nicht erreichbar).
 * 2026-11-10 — offen heisst auch: er beginnt am Haus oder an einem eroberten Turm. Ein Weg von einem nicht eroberten Turm ist
 * `locked` (Zeichen: der Ort), auch wenn die Kenntnis für ihn reicht.
 */
type LaneState = 'grow' | 'travelled' | 'idle' | 'locked';

export interface SceneLane {
  readonly section: string;
  readonly line: string;
  readonly branch: string;
  /** Die Orte an beiden Enden (oder das Haus). */
  readonly fromId: string;
  readonly toId: string;
  /** Punkte in Weltkoordinaten, von `from` nach `to`, schon versetzt. */
  readonly points: readonly number[];
  /** Die Mitten der Säulen an beiden Enden (für das gerade Stück bis zum gezeichneten Rand). */
  readonly from: readonly [number, number];
  readonly to: readonly [number, number];
  /** Die vollen Radien der Säulen an beiden Enden (0: das Haus). */
  readonly fromR: number;
  readonly toR: number;
  readonly fromHome: boolean;
  readonly color: Rgb;
  readonly deep: boolean;
  readonly state: LaneState;
  readonly symbol: LockSymbol | null;
  /** 2026-11-10 — der Name des Pfades (der Erzählung): steht an ihm auf der Karte, mit Folien und Art. */
  readonly name: string;
  readonly slides: number;
  /** Die Art: Hauptpfad, Abzweig (eine Wahl), Vertiefung (ein Abstecher hin) oder Rückweg. */
  readonly kind: 'main' | 'branch' | 'deepening' | 'back';
  /** 2026-11-10 — die Schritte des Abschnitts als Zeichen auf dem Pfad: Folie oder Frage, und ob schon gesehen. */
  readonly marks: readonly ('slide' | 'question')[];
  readonly seen: readonly boolean[];
  /** 2026-11-10 — der vereinfachte innere Weg: der Abschnitt beginnt an einer Wahl (Gabel) / endet mit dem Przegląd (↻). */
  readonly forkStart: boolean;
  readonly review: boolean;
  /**
   * 2026-11-10 — DIESELBEN KARTEN, ANDERS VERPACKT: so viele weitere Verpackungen laufen neben dem Pfad (eine kleine Schleife),
   * zwischen den Anteilen `from`…`to` seiner Länge (dort, wo die Verpackungen verschieden sind). Null: keine.
   */
  readonly variants: { readonly more: number; readonly from: number; readonly to: number } | null;
  /**
   * 2026-11-11 — alle Abschnitte, für die diese Spur steht (sie selbst und die anderen Verpackungen derselben Strecke): ein Weg
   * über eine nicht gezeichnete Verpackung leuchtet auf dieser Spur.
   */
  readonly sections: readonly string[];
  /**
   * 2026-11-10 (Eigentümer: „keine Farbe je Erzählung — drei Stricharten") — WIE DER PFAD GEZEICHNET WIRD: `walked` dick (schon
   * gegangen), `known` dünn und durchgezogen (gehbar, bringt nichts Neues), `new` gestrichelt (bringt Neues); `fresh` ist der
   * Anteil seiner Karten, die noch nicht sitzen (je weniger, desto dichter die Striche).
   */
  readonly style: 'walked' | 'known' | 'new';
  readonly fresh: number;
  /** Türme, die das eigene Tor dieses Pfades verlangt und die noch nicht erobert sind (ein Schloss an seinem Anfang). */
  readonly requires: readonly string[];
}

/**
 * 2026-11-11 (Eigentümer: „das Fähnchen der Wiederholung grösser: grün wenig, orange mehr, rot viel") — die Stufe nach dem Anteil
 * der Karten, die zu wiederholen sind: unter 20 % grün, unter 50 % orange, sonst rot.
 */
export const dueLevel = (share: number): 'few' | 'some' | 'many' => (share < 0.2 ? 'few' : share < 0.5 ? 'some' : 'many');

/** Liegt eine Spur auf einem Weg (auch über eine ihrer anderen Verpackungen)? */
export const laneOn = (l: Pick<SceneLane, 'sections'>, ids: ReadonlySet<string>): boolean => l.sections.some((id) => ids.has(id));

/** Wie eine Spur gezeichnet wird (Bildpunkte): Breite, Strich (leer: durchgezogen), Ton. Rein — `app-wm-shapes-check` prüft es. */
export interface LaneStroke {
  readonly width: number;
  readonly dash: readonly number[];
  readonly tone: 'route' | 'current' | 'done' | 'grey' | 'walked' | 'known' | 'new' | 'locked';
  /** Punkte je Folie und Frage nur auf gewählten Spuren. */
  readonly dots: boolean;
}

/**
 * 2026-11-10 — DIE STRICHE: gestrichelt, was Neues bringt (dichter, je weniger neu ist), dünn durchgezogen, was nichts Neues
 * bringt, gesperrt blass gestrichelt. Mit gewähltem Ziel: der offene Weg kräftig in der Farbe des Weges (der jetzige Schritt noch
 * kräftiger), das Gegangene dünn, alles andere grau. Punkte nur auf dem gewählten Weg.
 * 2026-12-04 (Eigentümer: „Wege, die man nicht gehen kann, etwas dünner — immer dünner als die, die man jetzt gehen kann; die
 * gegangenen so dünn wie die, die man nicht gehen kann, durchgezogen statt gestrichelt, in der Deckkraft zwischen beiden") —
 * die Breiten sind Bildpunkte (bei jedem Zoom dieselben): gesperrt und gegangen `LANE_QUIET`, gehbar mehr; der Ton
 * (`laneColour` im Zeichner) setzt gegangen zwischen gehbar und gesperrt. Die Striche in Vierteln (wenige Stricharten: je eine
 * ein Pfad).
 */
export const LANE_QUIET = 0.85;
export function laneStroke(l: SceneLane, focus: { readonly remaining: ReadonlySet<string>; readonly done: ReadonlySet<string>; readonly current: string | null } | null, selected: ReadonlySet<string> = new Set()): LaneStroke {
  const pattern = (share: number): number[] => { const k = Math.round(Math.max(0, Math.min(1, share)) * 4) / 4; return [1.5 + 4.5 * k, 1.5 + 3.5 * k]; };
  const on = (set: ReadonlySet<string>) => l.sections.some((id) => set.has(id));
  if (focus !== null) {
    if (focus.current !== null && l.sections.includes(focus.current)) return { width: 4.4, dash: [], tone: 'current', dots: true };
    if (on(focus.remaining)) return { width: 3.2, dash: [], tone: 'route', dots: true };
    if (on(focus.done)) return { width: 1.1, dash: [], tone: 'done', dots: false };
    return { width: 1.1, dash: [], tone: 'grey', dots: false };
  }
  const dots = on(selected);
  if (l.state === 'locked') return { width: LANE_QUIET, dash: pattern(l.fresh), tone: 'locked', dots };
  if (l.style === 'walked') return { width: LANE_QUIET, dash: [], tone: 'walked', dots };
  if (l.style === 'known') return { width: 1.2, dash: [], tone: 'known', dots };
  return { width: 1.8, dash: pattern(l.fresh), tone: 'new', dots };
}

/** In welcher Reihenfolge die Stricharten gezeichnet werden (später liegt oben): was man gehen kann, zuletzt. */
export const LANE_RANK: Readonly<Record<LaneStroke['tone'], number>> = { grey: 0, locked: 1, done: 2, walked: 2, known: 3, new: 4, route: 5, current: 6 };

/** 2026-11-10 — ein Knoten zwischen Türmen auf der Karte: eine Gabelung (k Wege) oder ein Tor (wo verlangte Türme zusammenkommen). */
interface SceneJunction {
  readonly id: string;
  readonly kind: 'fork' | 'gate';
  readonly line: string;
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly color: Rgb;
  /** Die Folien (und Fragen) zwischen dem Turm und der Gabelung. */
  readonly before: { readonly slides: number; readonly questions: number };
  /** Je Weg, der hier abfährt: wohin und wie viele Folien/Fragen. */
  readonly ways: readonly { readonly section: string; readonly to: string; readonly slides: number; readonly questions: number }[];
  /** Offen: man kann ihn erreichen (die Spur zu ihm ist offen). */
  readonly open: boolean;
}

/**
 * 2026-11-10 (Eigentümer: „Tore werden gezeichnet") — EINE SPUR VON EINEM VERLANGTEN TURM ZU SEINEM TOR: zu einer Gabelung, einem
 * Tor-Knoten oder zum gesperrten Turm selbst. `met`: der verlangte Turm ist erobert.
 */
interface SceneLink {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly a: readonly [number, number];
  readonly b: readonly [number, number];
  readonly ra: number;
  readonly rb: number;
  readonly met: boolean;
  readonly kind: 'gate' | 'requires';
}

/** 2026-11-10 — ein Abstecher als Schleife an seiner Stelle eines Pfades (Anteil `at` seiner Länge), mit den Schritten der gerufenen Erzählung. */
interface SceneLoop {
  readonly section: string;
  readonly target: string;
  readonly at: number;
  readonly marks: readonly ('slide' | 'question')[];
  readonly color: Rgb;
}

export interface Scene {
  readonly places: readonly ScenePlace[];
  readonly byId: ReadonlyMap<string, ScenePlace>;
  readonly blocks: readonly { readonly id: string; readonly label: string; readonly x: number; readonly y: number; readonly r: number }[];
  readonly home: { readonly x: number; readonly y: number; readonly r: number } | null;
  readonly tracks: readonly { readonly key: string; readonly points: readonly number[]; readonly lanes: number }[];
  readonly lanes: readonly SceneLane[];
  readonly junctions: readonly SceneJunction[];
  readonly links: readonly SceneLink[];
  readonly loops: readonly SceneLoop[];
  /** Mitte und Halbmesser der ganzen Welt. */
  readonly extent: { readonly cx: number; readonly cy: number; readonly radius: number };
  /**
   * 2026-11-22 (Änderungspaket C2) — DER BODEN DER GANZEN WELT (Insel, Bäume), auch wenn nur ein Ausschnitt gezeichnet wird: die Karte
   * bleibt eine Karte, an derselben Stelle; die Türme ausserhalb des Ausschnitts sind nicht da (Lichtungen).
   */
  readonly ground: IslandInput;
  /** Nur ein Ausschnitt der Welt (die Türme unter einem Tag) ist gebaut und gezeichnet. */
  readonly sliced: boolean;
  /** 2026-12-25 — the region map only: the paths bundled into trails (`regions/rgTrails.ts`); the lanes already run along them. */
  readonly trails?: SceneTrails;
}

/**
 * 2026-12-25 (owner: "these three paths are next to each other, then combine them") — the island's paths laid once: strands (pieces
 * of ground, each with the trails — tracks and roads, by index — it carries) and per lane the trail it runs on (−1: none).
 */
export interface SceneTrails {
  readonly strands: readonly { readonly points: readonly number[]; readonly members: readonly number[] }[];
  readonly laneTrail: readonly number[];
}

/** Der Boden je Gestalt: alle Orte mit Lage, das Haus, die Gleise — einmal gerechnet. */
const GROUND = new WeakMap<Geometry, IslandInput>();
function groundOf(world: World, g: Geometry): IslandInput {
  const had = GROUND.get(g);
  if (had !== undefined) return had;
  const places: { x: number; y: number; r: number }[] = [];
  for (const id of world.order) { const pos = g.positions[id]; if (pos !== undefined) places.push({ x: pos[0], y: pos[1], r: g.radii[id] ?? 28 }); }
  const home = g.positions[HOME_ID] === undefined ? null : { x: g.positions[HOME_ID][0], y: g.positions[HOME_ID][1], r: g.radii[HOME_ID] };
  const out: IslandInput = { places, home, tracks: g.tracks.map((t) => ({ points: t.points })) };
  GROUND.set(g, out);
  return out;
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** 2026-11-10 (Eigentümer) — der Name steht AUF der Säule, in der Mitte ihrer Oberseite (wie auf den Sechsecken), sobald dort Platz ist. */
const NAME_MIN = 30;
export const nameOnTop = (radiusPx: number, topHalfPx: number): boolean => radiusPx * 1.8 >= NAME_MIN && topHalfPx >= 5;

export function sceneOf(world: World, lines: Lines, state: WorldState, g: Geometry, opts: {
  readonly placeColour: (place: string) => Rgb; readonly lineColour: ReadonlyMap<string, LineColour>; readonly fallback: Rgb;
  /** 2026-11-22 (C2) — nur diese Türme bauen und zeichnen (die Wege zwischen ihnen, ihre Knoten); `null`/fehlt: alle. */
  readonly only?: ReadonlySet<string> | null;
}): Scene {
  const only = opts.only ?? null;
  const places: ScenePlace[] = [];
  for (const id of world.order) {
    if (only !== null && !only.has(id)) continue;
    const p = world.places.get(id)!;
    const pos = g.positions[id];
    if (pos === undefined) continue;
    const st = state.places.get(id);
    places.push({
      id, label: p.label, x: pos[0], y: pos[1], r: g.radii[id] ?? 28, ...(p.block === undefined ? {} : { block: p.block }),
      color: opts.placeColour(id), sat: st?.saturation ?? 'never', missing: st?.height ?? p.cards.length, total: p.cards.length,
      conquered: st?.conquered === true, levels: state.settings.levels, level: st?.level ?? 0, dot: st?.dot ?? null,
      station: lines.stations.has(id), perfect: st?.perfect === true,
      knowledge: { known: st?.known ?? 0, learning: st?.learning ?? 0, faded: st?.unseen ?? p.cards.length },
      share: st?.share ?? 0,
      remedial: lines.remedial?.get(id) ?? 0,
      own: st?.missing ?? p.cards.length,
      discs: st === undefined || st.conquered ? [] : state.conquestOrder(id).filter((x) => x !== id),
      due: st?.dot === 'orange',
      placed: (st?.placed ?? 0) > 0,
      implied: st?.byImplied === true && st.known < st.total,
      dueShare: st === undefined || st.total === 0 ? 0 : (st.unseen + st.learning) / st.total
    });
  }
  const byId = new Map(places.map((p) => [p.id, p] as const));
  /*
    2026-11-22 (C2) — WAS ZUM AUSSCHNITT GEHÖRT: seine Türme, ihre Blöcke, das Haus und die Knoten (Gabelungen, Tore), die an einem
    seiner Türme hängen oder zu einem führen (auch über einen zweiten Knoten). Ein Weg gehört dazu, wenn beide Enden dazugehören.
  */
  const blockKept = (id: string) => world.blocks.get(id)?.parts.some((x) => only === null || only.has(x)) === true;
  const keptJunction = new Set<string>();
  if (only !== null) {
    const placeIn = (id: string) => only.has(id) || blockKept(id);
    for (const j of lines.junctions.values()) if (placeIn(j.from)) keptJunction.add(j.id);
    for (let pass = 0; pass < 2; pass += 1) {
      for (const s of lines.sections.values()) {
        if (isJunction(s.from) && (placeIn(s.to) || keptJunction.has(s.to))) keptJunction.add(s.from);
        if (isJunction(s.to) && placeIn(s.from)) keptJunction.add(s.to);
      }
    }
  }
  const nodeKept = (id: string): boolean => only === null || id === HOME_ID || only.has(id) || blockKept(id) || keptJunction.has(id);
  const blocks = [...world.blocks.values()].filter((b) => g.positions[b.id] !== undefined && (only === null || blockKept(b.id))).map((b) => ({ id: b.id, label: b.label, x: g.positions[b.id][0], y: g.positions[b.id][1], r: g.radii[b.id] }));
  const home = g.positions[HOME_ID] === undefined ? null : { x: g.positions[HOME_ID][0], y: g.positions[HOME_ID][1], r: g.radii[HOME_ID] };

  /* Die Gleise und welche Linien auf ihnen fahren (in fester Reihenfolge: grosse vor Vertiefungen, dann nach Kennung). */
  const trackOf = new Map(g.tracks.map((t) => [pairKey(t.a, t.b), t] as const));
  const nodeOf = (id: string) => g.nodeOf[id] ?? id;
  const linesOn = new Map<string, Set<string>>();
  for (const s of lines.sections.values()) {
    if (s.from === s.to) continue;
    const k = pairKey(nodeOf(s.from), nodeOf(s.to));
    const set = linesOn.get(k) ?? new Set<string>();
    set.add(s.line);
    linesOn.set(k, set);
  }
  const order = (a: string, b: string) => {
    const da = opts.lineColour.get(a)?.deep === true ? 1 : 0, db = opts.lineColour.get(b)?.deep === true ? 1 : 0;
    return da - db || (a < b ? -1 : a > b ? 1 : 0);
  };
  const lanesOf = new Map<string, string[]>();
  for (const [k, set] of linesOn) lanesOf.set(k, [...set].sort(order));

  const centre = (id: string): readonly [number, number] => g.positions[id] ?? [0, 0];
  /* Die Abschnitte je Linie (wo ein Zweig weitergeht — sonst endet er hier). */
  const byLine = new Map<string, Section[]>();
  for (const s of lines.sections.values()) { const l = byLine.get(s.line) ?? []; l.push(s); byLine.set(s.line, l); }
  const lineSections = (line: string): readonly Section[] => byLine.get(line) ?? [];
  /*
    2026-11-10 — VERPACKUNGEN: dieselbe Strecke mehrmals (je Verpackung ein Abschnitt). Gezeichnet wird einer — der, auf dem der
    Lernende am weitesten ist —, die anderen als Schleife daneben, zwischen dem gemeinsamen Anfang und dem gemeinsamen Ende.
  */
  const groups = new Map<string, Section[]>();
  for (const s of lines.sections.values()) {
    if (s.variant === undefined || s.from === s.to) continue;
    const k = `${s.line}|${s.from}|${s.to}|${s.variant.choice}`;
    const l = groups.get(k) ?? []; l.push(s); groups.set(k, l);
  }
  const shownOf = new Map<string, string>();
  const membersOf = new Map<string, string[]>();
  const variantsOf = new Map<string, SceneLane['variants']>();
  for (const list of groups.values()) {
    const seenCount = (s: Section) => (state.sections.get(s.id)?.seen ?? []).filter(Boolean).length;
    const rep = list.slice().sort((a, b) => seenCount(b) - seenCount(a) || (a.variant!.index - b.variant!.index))[0];
    for (const s of list) shownOf.set(s.id, rep.id);
    membersOf.set(rep.id, list.map((s) => s.id));
    if (list.length < 2) continue;
    let pre = 0;
    while (list.every((s) => s.steps[pre] !== undefined && s.steps[pre] === rep.steps[pre])) pre += 1;
    let suf = 0;
    while (suf < rep.steps.length - pre && list.every((s) => s.steps.length - 1 - suf >= pre && s.steps[s.steps.length - 1 - suf] === rep.steps[rep.steps.length - 1 - suf])) suf += 1;
    const n = Math.max(1, rep.steps.length);
    variantsOf.set(rep.id, { more: list.length - 1, from: pre / (n + 1), to: Math.min(1, (n - suf + 1) / (n + 1)) });
  }
  /* Das eigene Tor eines Pfades: die verlangten Türme (noch nicht erobert). */
  const requiresOf = new Map<string, string[]>();
  for (const l of lines.links) {
    if (state.places.get(l.from)?.passable === true) continue;
    const list = requiresOf.get(l.section) ?? [];
    if (!list.includes(l.from)) list.push(l.from);
    requiresOf.set(l.section, list);
  }
  /* 2026-11-10 (Eigentümer: „ein Zweig heisst nach seinem Ziel, nicht nach der Erzählung") — der erste Turm, zu dem er führt. */
  const firstOut = new Map<string, Section>();
  for (const s of lines.sections.values()) if (s.from !== s.to && isJunction(s.from) && !firstOut.has(s.from)) firstOut.set(s.from, s);
  const destination = (s: Section): string => {
    let at = s.to;
    for (let guard = 0; guard < 8 && isJunction(at); guard += 1) {
      const next = firstOut.get(at);
      if (next === undefined) break;
      at = next.to;
    }
    return world.places.get(at)?.label ?? world.blocks.get(at)?.label ?? lines.lines.get(s.line)?.name ?? '';
  };
  const lanes: SceneLane[] = [];
  const keptLanes = new Set<string>();
  for (const s of lines.sections.values()) {
    if (s.from === s.to) continue;
    if ((shownOf.get(s.id) ?? s.id) !== s.id) continue;
    if (!nodeKept(s.from) || !nodeKept(s.to)) continue;
    keptLanes.add(s.id);
    const a = nodeOf(s.from), b = nodeOf(s.to);
    const st = state.sections.get(s.id);
    const colour = opts.lineColour.get(s.line);
    const startClosed = st !== undefined && !st.open;
    const laneState: LaneState = st?.travelled === true ? 'travelled' : st?.ticket.met !== true || startClosed ? 'locked'
      : s.introduces.some((k) => state.band(k) !== 'known') ? 'grow' : 'idle';
    let points: number[];
    if (a === b) {
      /* Zwischen zwei Teilen desselben Blocks: gerade über die Scheibe. */
      const [fx, fy] = centre(s.from), [tx, ty] = centre(s.to);
      points = [fx, fy, tx, ty];
    } else {
      const k = pairKey(a, b);
      const t = trackOf.get(k);
      if (t === undefined) continue;
      const list = lanesOf.get(k) ?? [s.line];
      const off = laneOffset(Math.max(0, list.indexOf(s.line)), list.length);
      const shifted = off === 0 ? [...t.points] : offsetPoints(t.points, off);
      /* Die Spur in der Richtung des Abschnitts. */
      if (t.a === a) points = shifted;
      else { points = []; for (let i = shifted.length - 2; i >= 0; i -= 2) points.push(shifted[i], shifted[i + 1]); }
    }
    const open = s.introduces.filter((k) => state.band(k) !== 'known').length;
    lanes.push({
      section: s.id, line: s.line, branch: s.branch, fromId: s.from, toId: s.to, points, from: centre(s.from), to: centre(s.to), fromHome: s.from === HOME_ID,
      fromR: s.from === HOME_ID ? 0 : g.radii[s.from] ?? 28, toR: g.radii[s.to] ?? 28,
      name: lines.junctions.get(s.from)?.kind === 'fork' ? destination(s) : lines.lines.get(s.line)?.name ?? '', slides: s.slides,
      style: st?.travelled === true ? 'walked' : open > 0 ? 'new' : 'known',
      fresh: s.introduces.length === 0 ? 0 : open / s.introduces.length,
      requires: requiresOf.get(s.id) ?? [],
      marks: s.steps.map((x) => (s.questions.includes(x) ? 'question' as const : 'slide' as const)), seen: st?.seen ?? [],
      forkStart: s.start?.exit !== undefined,
      review: lines.lines.get(s.line)?.review === true && s.kind !== 'return' && !lineSections(s.line).some((o) => o.id !== s.id && o.branch === s.branch && o.from === s.to),
      kind: s.kind === 'return' ? 'back' : lines.lines.get(s.line)?.deepening === true ? 'deepening' : s.branch !== s.line ? 'branch' : 'main',
      color: colour?.color ?? opts.fallback, deep: colour?.deep === true, state: laneState, symbol: laneState === 'locked' ? (st?.ticket.met !== true ? st?.ticket.symbol ?? 'knowledge' : 'place') : null,
      variants: variantsOf.get(s.id) ?? null,
      sections: membersOf.get(s.id) ?? [s.id]
    });
  }
  const tracks = g.tracks.map((t) => ({ key: pairKey(t.a, t.b), points: t.points, lanes: lanesOf.get(pairKey(t.a, t.b))?.length ?? 1 }));

  /* -- 2026-11-10: Gabelungen und Tore, ihre Spuren, die verlangten Türme, die Abstecher ------------------------------------ */
  const junctions: SceneJunction[] = [];
  for (const j of lines.junctions.values()) {
    const pos = g.positions[j.id];
    if (pos === undefined || !nodeKept(j.id)) continue;
    const seen = new Set<string>();
    const ways: { section: string; to: string; slides: number; questions: number }[] = [];
    for (const id of j.out) {
      const shown = shownOf.get(id) ?? id;
      if (seen.has(shown)) continue;
      seen.add(shown);
      const s = lines.sections.get(shown);
      if (s !== undefined) ways.push({ section: s.id, to: s.to, slides: s.slides, questions: s.questions.length });
    }
    junctions.push({
      id: j.id, kind: j.kind, line: j.line, x: pos[0], y: pos[1], r: g.radii[j.id] ?? 6,
      color: opts.lineColour.get(j.line)?.color ?? opts.fallback, before: j.before, ways,
      open: j.out.some((id) => state.sections.get(id)?.open === true)
    });
  }
  const links: SceneLink[] = [];
  const at = (id: string): { p: readonly [number, number]; r: number } | null => {
    const p = g.positions[id];
    if (p === undefined) return null;
    return { p, r: id === HOME_ID ? 0 : g.radii[id] ?? 28 };
  };
  const conqueredOf = (p: string) => state.places.get(p)?.passable === true || (world.blocks.get(p)?.parts.every((x) => state.places.get(x)?.passable === true) ?? false);
  for (const l of lines.links) {
    if (!nodeKept(l.from) || !nodeKept(l.to)) continue;
    const a = at(l.from), b = at(l.to);
    if (a === null || b === null) continue;
    links.push({ id: l.id, from: l.from, to: l.to, a: a.p, b: b.p, ra: a.r, rb: b.r, met: conqueredOf(l.from), kind: 'gate' });
  }
  /*
    Ein gesperrter Turm (eine seiner Voraussetzungen ist nicht erobert): von jeder seiner Voraussetzungen eine Spur zu ihm —
    ausser sie ist schon zu sehen (ein Weg von ihr hierher, oder eine Spur von ihr zu dem Knoten, von dem der Weg hierher kommt).
  */
  const into = new Map<string, Section[]>();
  for (const s of lines.sections.values()) if (s.from !== s.to) { const l = into.get(s.to) ?? []; l.push(s); into.set(s.to, l); }
  const shownBy = (need: string, place: string): boolean => (into.get(place) ?? []).some((s) => s.from === need
    || (lines.junctions.get(s.from)?.from === need) || lines.links.some((l) => l.from === need && l.to === s.from));
  for (const p of world.places.values()) {
    if (only !== null && !only.has(p.id)) continue;
    if (state.places.get(p.id)?.conquered === true || p.needs.every((n) => state.places.get(n)?.passable === true)) continue;
    for (const n of p.needs) {
      if (only !== null && !nodeKept(n)) continue;
      if (shownBy(n, p.id)) continue;
      const a = at(n), b = at(p.id);
      if (a === null || b === null) continue;
      links.push({ id: `requires:${n}>${p.id}`, from: n, to: p.id, a: a.p, b: b.p, ra: a.r, rb: b.r, met: state.places.get(n)?.passable === true, kind: 'requires' });
    }
  }
  const loops: SceneLoop[] = [];
  /* Ein Abstecher nach dem Treffpunkt von Verpackungen steht auf jeder — gezeichnet einmal, auf der gezeigten. */
  const loopSeen = new Set<string>();
  for (const l of [...lines.loops].sort((a, b) => Number(b.section === (shownOf.get(b.section) ?? b.section)) - Number(a.section === (shownOf.get(a.section) ?? a.section)))) {
    const shown = shownOf.get(l.section) ?? l.section;
    const s = lines.sections.get(shown);
    if (s === undefined || s.from === s.to || !keptLanes.has(shown) || loopSeen.has(`${shown}|${l.target}|${l.step}`)) continue;
    loopSeen.add(`${shown}|${l.target}|${l.step}`);
    loops.push({ section: shown, target: l.target, at: Math.max(0.05, Math.min(0.95, (l.at + 0.5) / Math.max(1, s.steps.length + 1))), marks: l.marks, color: opts.lineColour.get(l.target)?.color ?? opts.lineColour.get(l.line)?.color ?? opts.fallback });
  }

  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const id of Object.keys(g.positions)) { const [x, y] = g.positions[id]; const r = g.radii[id] ?? 28; x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); }
  /* Mitte und der weiteste Rand von ihr aus (enger als die halbe Diagonale: die Welt füllt das Bild). */
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let radius = 60;
  for (const id of Object.keys(g.positions)) { const [x, y] = g.positions[id]; radius = Math.max(radius, Math.hypot(x - cx, y - cy) + (g.radii[id] ?? 28)); }
  const extent = Number.isFinite(x0) ? { cx, cy, radius } : { cx: 0, cy: 0, radius: 200 };
  return { places, byId, blocks, home, tracks, lanes, junctions, links, loops, extent, ground: groundOf(world, g), sliced: only !== null };
}
