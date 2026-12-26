/**
 * 2026-12-24 (owner: "between the questions I need to SEE the knowledge guardians giving me the questions … not on the map, but in
 * something like an arena") — THE GUARDIANS' ARENA, the React wrapper (lazy-loadable: `lazy(() => import('./arena/Arena'))`).
 * 2026-12-25 (owner: the arena is the whole screen of a challenge, "like a quiz show"; "hovering with the mouse on the different
 * knowledge guardians, I should get information") — documentation/world-map/ARENA.md.
 * <code>
 *   props      the scope's floor, the guardians AFTER the latest moment, who asks, the moment (right / wrong / gave way, its
 *              `since`, and how each guardian was before it), the share won, dark, motion, weak; `onSkip` a tap on the floor; `skipAt`
 *              the host's own skip (its line was tapped); `height` the band's height (absent: CSS, the duel screen fills its cell)
 *   rests      one render per change; frames (requestAnimationFrame) only while something moves (`arenaUntil`), then none
 *   one thing  the asker changes only after the moment's end: the one who asked walks back (300 ms), the next one sets off 150 ms
 *              later and walks to the centre (400 ms); a tap puts everything at its end at once and calls `onSkip`; a guardian comes
 *              over once (`takeMoment`); the host opens a new arena with nobody at the centre and then names the first asker
 *   chip       a guardian under the mouse (hover) or tapped (touch, a click, the arrow keys) shows a small box over him (MOTION-ORDER
 *              M2, `ui/above.ts`): his name, the questions waiting, his strength, whether his tower was conquered and how well it is
 *              known. A tap on a guardian never skips and never answers; a tap elsewhere closes the box and skips
 *   pick       2026-12-25 (owner: "a double click on the guardian, if there is more than one guardian, in the arena mode should give a
 *              question from this guardian") — `onPick`: a double click or a double tap on a guardian (the same one twice within
 *              PICK_MS) makes him ask next; the same as the button "Let him ask" in his chip (the keyboard's way). Only while more
 *              than one guardian still holds lives, and only on one who holds some, has not come over and does not ask now.
 *              2026-12-25 (owner: "the question should be the same") — 2026-12-26: he asks at once, everyone keeps his own open question
 *              (the host's `ChallengeRun`); with an answer on the card he asks after it: `next` names the one picked
 *              meanwhile: a small still mark over his dots ("Next", no movement) until he steps forward
 *   dots       his life: light green (taken) and light red (held) dots in the arena's one grid (`arenaModel.livesOver`), never under
 *              8 px (2026-12-26, owner: "the dots show me how many questions … 2 rows or more" — the tiers: 6 px, up to 4 rows where
 *              the room allows); longer lives: one segmented bar for everybody (`arenaLives`). Nobody stands behind the centre (his dots over nobody)
 *   spark      2026-12-25 (the owner's change of W4/W5) — a moment with `spark` (where the answer stood, client px): a small dot in the
 *              answer's colour flies from there to his dot that changes (ARENA_MS.spark), a light page element over the band (it may
 *              leave the band towards the card), placed every frame from the arena's projection; full motion only
 *   robust     one WebGL context per mount (its own canvas, created in the effect, disposed with `forceContextLoss` on unmount);
 *              no WebGL, or a lost context: the same arena as a flat SVG picture (`ArenaFlat`, fading only); pixel ratio ≤ 2
 *   words      none in the picture; the chip, and the guardians for screen readers (`cogitaArena.*`, visually hidden)
 *   all        2026-12-25 (owner: "I asked you to have all the guardians for all the towers … still I see only 6") — every guardian of the
 *              run stands here: up to ARC_MAX in the arc, more on the tiers of an amphitheatre (one stand per `sector`, an aisle
 *              between; `arenaModel.tiersLayout`); a waiting one (`dim`, groups mode) paler with one short bar; every standing guardian
 *              has a target of at least HIT_PX (`hitCells`); a double tap on a waiting one asks the host for him (`onPick`: his group
 *              comes after the open question)
 * </code>
 * The lead waits for a moment with `arenaPlan(moment, { weak }, motion).total` (ms after `since`), then `askMs(true, motion)`.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';

import { useT } from '../../../../core/i18n';
import { placeAbove } from '../../../../ui/above';
import {
  arenaFrame, arenaLayout, arenaPlan, arenaUntil, chipAnchor, figureBoxes, guardianAt, momentCounts, takeMoment,
  type ArenaAsk, type ArenaDraw, type ArenaGuardian, type ArenaLayout, type ArenaMoment, type ArenaMotion, type ArenaPlan, type ArenaScope, type ArenaState
} from './arenaModel';
import { ArenaFlat } from './ArenaFlat';
/* the three.js scene lives with the map's other three.js code (map3d/gl/: the only place that imports three) */
import { createArenaScene, type ArenaScene } from '../../map3d/gl/arenaScene';
import { lifeColour, lifeRing } from '../../map3d/m3Guardians';
import './arena.css';

export type { ArenaBefore, ArenaGuardian, ArenaMoment, ArenaMotion, ArenaScope, ArenaShape, ArenaPlan, ArenaStep } from './arenaModel';
export { arenaPlan, askMs, ARENA_MS, ARENA_TOTAL_MAX } from './arenaModel';

/** Two taps (or clicks) on the same guardian within this many ms: a double tap — he asks next. */
export const PICK_MS = 500;
/** The chip's distance to its guardian and to the band's edges (px). */
const CHIP_GAP = 12, CHIP_EDGE = 6;
/** Whether a guardian may be picked to ask next: more than one still holds lives, he is one of them, he has not come over, he does not
 *  ask now. */
export const pickable = (gs: readonly ArenaGuardian[], g: ArenaGuardian | undefined, asking: string | null): boolean =>
  g !== undefined && !g.gaveWay && g.lights > 0 && asking !== g.id && gs.filter((x) => !x.gaveWay && x.lights > 0).length > 1;

export interface ArenaProps {
  /** The floor's outline: one tower (round) or a centre (its hub outline, `hubShape` of its rank). */
  readonly scope: ArenaScope;
  /** 1 for a tower, several for a centre (in the order they stand, left to right; up to ~40 stay readable). The state AFTER `moment`. */
  readonly guardians: readonly ArenaGuardian[];
  /** Who asks now: he stands at the centre, facing the learner. */
  readonly asking: string | null;
  /** What the latest answer did (a new `since`: a new moment). */
  readonly moment: ArenaMoment | null;
  /** 0 … 1: the share of this scope already won (the basin's water, W9). */
  readonly won: number;
  readonly dark: boolean;
  readonly motion: ArenaMotion;
  /** A device below 30 frames a second (`mapFeel.weakMotion`): no travelling light (W3), the water does not rise (W9). */
  readonly weak?: boolean;
  /** A tap on the floor (everything stands at its end first). */
  readonly onSkip?: () => void;
  /** performance.now() of the host's own skip: whatever began before it stands at its end. */
  readonly skipAt?: number;
  /** A guardian picked to ask next (a double click / tap on him, or "Let him ask" in his chip; only when `pickable`). */
  readonly onPick?: (tower: string) => void;
  /** 2026-12-25 — the one picked to ask after the open question (a still mark over his dots); null / absent: nobody. */
  readonly next?: string | null;
  /** The band's height in px; absent: CSS (13rem, from 40rem wide 16.25rem; inside the duel screen: its cell). */
  readonly height?: number;
  readonly className?: string;
}

/** For the checks (and the curious): contexts made and freed, renders, animation frames, flat pictures, lost contexts, and what was
 *  drawn last (the same object the scene or the flat picture got). */
export const arenaStats: { contexts: number; disposed: number; renders: number; frames: number; flat: number; lost: number; last: ArenaDraw | null } =
  { contexts: 0, disposed: 0, renders: 0, frames: 0, flat: 0, lost: 0, last: null };

/** What the arena plays: the moment it took (`takeMoment`), its plan and for which motion, who asks, the water, the last tap, and who
 *  already came over in this arena (W6 is played once per guardian). */
interface Track {
  momentKey: string; moment: ArenaMoment | null; plan: ArenaPlan | null; planMotion: ArenaMotion; ask: ArenaAsk; won: { from: number; to: number }; skipped: number;
  fallen: Set<string>;
  /** Where the moment's spark starts (band px), null: none. */
  sparkFrom: { x: number; y: number } | null;
}

/** The chip: over whom, and whether it was asked for (tap, click, keys: it stays) or only hovered (it goes with the mouse). */
interface Chip { readonly id: string; readonly pinned: boolean }

/** How well a guardian's tower is known, in words (`tone`: null white, 0 … 1 green … red). */
function knownKey(g: ArenaGuardian): string {
  if (g.gaveWay) return 'cogitaArena.chip.side';
  const tone = g.tone ?? null;
  if (tone === null) return 'cogitaArena.chip.open';
  /* 2026-12-26 — "once conquered" only when his tower has fallen: one held is held, however red he is. */
  return tone >= 0.66 ? 'cogitaArena.chip.well' : g.faded === true ? 'cogitaArena.chip.passed' : 'cogitaArena.chip.fading';
}

export function Arena(p: ArenaProps) {
  const t = useT();
  const root = useRef<HTMLDivElement | null>(null);
  const glBox = useRef<HTMLDivElement | null>(null);
  const chipEl = useRef<HTMLDivElement | null>(null);
  const sparkEl = useRef<HTMLDivElement | null>(null);
  const nextEl = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ readonly w: number; readonly h: number } | null>(null);
  const [mode, setMode] = useState<'gl' | 'flat'>('gl');
  const [flat, setFlat] = useState<ArenaDraw | null>(null);
  const [chip, setChipNow] = useState<Chip | null>(null);
  const chipRef = useRef<Chip | null>(null);
  const setChip = (c: Chip | null): void => {
    const o = chipRef.current;
    if (o === c || (o !== null && c !== null && o.id === c.id && o.pinned === c.pinned)) return;
    chipRef.current = c;
    setChipNow(c);
  };
  const scene = useRef<ArenaScene | null>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const propsRef = useRef(p);
  propsRef.current = p;
  const track = useRef<Track | null>(null);
  if (track.current === null) {
    /* Who asks when the arena opens stands at the centre already (the host opens it with nobody there and lets the first one walk). */
    track.current = { momentKey: '', moment: null, plan: null, planMotion: p.motion, ask: { from: null, to: p.asking, since: -Infinity }, won: { from: p.won, to: p.won }, skipped: -Infinity, fallen: new Set(p.guardians.filter((g) => g.gaveWay).map((g) => g.id)), sparkFrom: null };
  }
  const state = useRef<ArenaState | null>(null);
  const lastDraw = useRef<{ L: ArenaLayout; d: ArenaDraw } | null>(null);
  const loop = useRef({ raf: 0, until: 0 });
  /* The flat picture only fades. */
  const motion: ArenaMotion = mode === 'flat' && p.motion === 'full' ? 'reduced' : p.motion;
  const weak = p.weak === true;

  /* The band's height (a CSS variable: no inline style). */
  useLayoutEffect(() => {
    const el = root.current;
    if (el === null) return;
    if (p.height === undefined || !Number.isFinite(p.height)) el.style.removeProperty('--cg-arena-h');
    else el.style.setProperty('--cg-arena-h', `${Math.round(p.height)}px`);
  }, [p.height]);

  useLayoutEffect(() => {
    const el = root.current;
    if (el === null) return undefined;
    const read = (): void => {
      const r = el.getBoundingClientRect();
      setSize((s) => (s !== null && Math.abs(s.w - r.width) < 0.5 && Math.abs(s.h - r.height) < 0.5 ? s : { w: r.width, h: r.height }));
    };
    read();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(read) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);

  /* The layout changes only with the scope, the guardians (who, which outline, their order) and the band's size. */
  const scopeKey = p.scope === 'tower' ? 'tower' : `${p.scope.sides}:${p.scope.star ? 1 : 0}`;
  const memberKey = p.guardians.map((g) => `${g.id}:${g.shape.sides}:${g.shape.star ? 1 : 0}:${g.sector ?? 0}`).join(',');
  const layout = useMemo(
    () => (size === null || size.w < 2 || size.h < 2 ? null : arenaLayout(propsRef.current.scope, propsRef.current.guardians, size.w, size.h)),
    [scopeKey, memberKey, size] // eslint-disable-line react-hooks/exhaustive-deps -- the keys stand for scope and guardians
  );
  const lifeKey = p.guardians.map((g) => `${g.id}:${g.lights}:${g.taken ?? 0}:${g.dots?.map((x) => x.toFixed(3)).join(',') ?? ''}:${g.warm}:${g.grown}:${g.gaveWay ? 1 : 0}:${g.faded === true ? 1 : 0}:${g.dim === true ? 1 : 0}:${g.hue.toFixed(3)}:${g.tone == null ? '-' : g.tone.toFixed(3)}`).join(',');
  const momentKey = p.moment === null ? '' : `${p.moment.kind}|${p.moment.since}|${p.moment.tower}|${(p.moment.putOut ?? []).join(',')}|${(p.moment.gaveWay ?? []).join(',')}`;

  /** The chip follows its guardian (every frame while he walks): transform only, no React state. */
  const placeChip = (): void => {
    const c = chipRef.current, el = chipEl.current, ld = lastDraw.current;
    if (c === null || el === null) return;
    const a = ld === null ? null : chipAnchor(ld.L, ld.d, c.id);
    /*
      2026-12-26 (the owner: "fix the overlapping") — over him only where there is room: the band stands at the top of the screen, and a
      chip over a guardian at the back was cut by the window's edge. Else it stands beside him, on the side with more room, inside the
      band; with no room beside him either (a phone), under his feet.
    */
    const roof = CHIP_EDGE;
    const w = el.offsetWidth, h = el.offsetHeight, W = ld?.L.view.w ?? 0, H = ld?.L.view.h ?? 0;
    const body = a === null || ld === null || a.y - CHIP_GAP - h >= roof ? [] : figureBoxes(ld.L, ld.d).filter((b) => b.id === c.id);
    if (a === null || body.length === 0) {
      delete el.dataset.arenaChipSide;
      placeAbove(el, a === null ? null : { x: a.x, y: a.y, on: true }, CHIP_GAP, { width: W, edge: CHIP_EDGE });
      return;
    }
    const x0 = Math.min(...body.map((b) => b.x0)), x1 = Math.max(...body.map((b) => b.x1)), y1 = Math.max(...body.map((b) => b.y1));
    const need = w + CHIP_GAP + CHIP_EDGE, fits = { right: W - x1 >= need, left: x0 >= need };
    const beside = Math.max(roof, Math.min(a.y, Math.max(roof, H - h - CHIP_EDGE)));
    /* The side where it covers fewer of the others; the same number: the one with more room. */
    const over = (l: number): number => new Set(figureBoxes(ld!.L, ld!.d).filter((b) => b.id !== c.id && b.x1 > l && b.x0 < l + w && b.y1 > beside && b.y0 < beside + h).map((b) => b.id)).size;
    const toRight = fits.right && (!fits.left || over(x1 + CHIP_GAP) < over(x0 - CHIP_GAP - w) || (over(x1 + CHIP_GAP) === over(x0 - CHIP_GAP - w) && W - x1 >= x0));
    const side = fits.right || fits.left;
    const left = side ? (toRight ? x1 + CHIP_GAP : x0 - CHIP_GAP - w) : Math.max(CHIP_EDGE, Math.min((x0 + x1) / 2 - w / 2, W - w - CHIP_EDGE));
    const top = side ? beside : y1 + CHIP_EDGE;
    el.dataset.arenaChipSide = side ? (toRight ? 'right' : 'left') : 'below';
    el.style.setProperty('--wk-above-tip', side ? (toRight ? '0px' : '100%') : '50%');
    el.style.setProperty('--wk-above-gap', '0px');
    el.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
    el.style.visibility = 'visible';
  };
  /** The mark over the one who asks next: placed like the chip (it stands still: he waits on his plinth). */
  const placeNext = (): void => {
    const el = nextEl.current, ld = lastDraw.current, id = el?.dataset.arenaNext;
    if (el === null || id === undefined) return;
    const a = ld === null ? null : chipAnchor(ld.L, ld.d, id);
    placeAbove(el, a === null ? null : { x: a.x, y: a.y, on: true }, 4, { width: ld?.L.view.w ?? 0, edge: 4 });
  };
  /** The spark in flight: transform, colour and opacity only (a CSS variable for the colour), no React state. */
  const placeSpark = (d: ArenaDraw): void => {
    const el = sparkEl.current;
    if (el === null) return;
    const sp = d.spark;
    if (sp === null) { if (el.dataset.on !== undefined) { delete el.dataset.on; el.style.opacity = '0'; } return; }
    const c = lifeColour(sp.g);
    el.dataset.on = '1';
    el.dataset.g = sp.g.toFixed(2);
    el.style.setProperty('--cg-spark', `rgb(${Math.round(c[0])} ${Math.round(c[1])} ${Math.round(c[2])})`);
    el.style.setProperty('--cg-spark-d', `${sp.d.toFixed(1)}px`);
    const r = lifeRing(propsRef.current.dark);
    el.style.setProperty('--cg-spark-ring', `rgb(${r[0]} ${r[1]} ${r[2]})`);
    el.style.transform = `translate(${(sp.x - sp.d / 2).toFixed(1)}px, ${(sp.y - sp.d / 2).toFixed(1)}px)`;
    el.style.opacity = sp.a.toFixed(3);
  };
  const paint = (now: number): void => {
    const s = state.current;
    if (s === null) return;
    const d = arenaFrame(s, now);
    lastDraw.current = { L: s.layout, d };
    placeSpark(d);
    if (modeRef.current === 'flat') { setFlat(d); arenaStats.renders += 1; arenaStats.flat += 1; arenaStats.last = d; }
    else if (scene.current !== null) { scene.current.draw(s.layout, d, s.dark); arenaStats.renders += 1; arenaStats.last = d; }
    placeChip();
    placeNext();
  };
  const tick = (): void => {
    loop.current.raf = 0;
    arenaStats.frames += 1;
    const now = performance.now();
    paint(now);
    if (now < loop.current.until) loop.current.raf = requestAnimationFrame(tick);
  };
  /** One render now; frames only while something still moves. */
  const kick = (): void => {
    const s = state.current;
    if (s === null) return;
    const now = performance.now();
    paint(now);
    loop.current.until = arenaUntil(s);
    if (loop.current.until > now && loop.current.raf === 0) loop.current.raf = requestAnimationFrame(tick);
    if (loop.current.until <= now && loop.current.raf !== 0) { cancelAnimationFrame(loop.current.raf); loop.current.raf = 0; }
  };
  const refresh = (): void => {
    const q = propsRef.current, T = track.current!;
    state.current = layout === null ? null : { layout, guardians: q.guardians, moment: T.moment, plan: T.plan, ask: T.ask, won: T.won, skipped: T.skipped, motion, dark: q.dark, spark: T.sparkFrom };
  };
  const skipNow = (at: number): void => {
    const T = track.current!;
    if (at <= T.skipped) return;
    T.skipped = at;
    T.ask = { ...T.ask, since: -Infinity };
  };

  /* What changed: a new moment (its plan; the water's two shares), the asker (after the moment's end), the share won. */
  useLayoutEffect(() => {
    const q = propsRef.current, T = track.current!, now = performance.now();
    const next = momentKey === T.momentKey ? undefined : q.moment === null ? null : takeMoment(q.moment, T.fallen);
    if (momentKey !== T.momentKey) T.momentKey = momentKey;
    if (next !== undefined && (next !== null || q.moment === null)) {
      /* A new moment (a "came over" with nobody new keeps the one that plays). */
      T.moment = next;
      T.plan = next === null ? null : arenaPlan(next, { weak }, motion);
      /* The spark starts where the answer stood (client px → the band's own). */
      const at = next?.spark, box = root.current?.getBoundingClientRect();
      T.sparkFrom = at === undefined || box === undefined ? null : { x: at.x - box.left, y: at.y - box.top };
      T.planMotion = motion;
      for (const id of next === null ? [] : momentCounts(next).gave) T.fallen.add(id);
      const rises = T.plan?.steps.some((x) => x.rule === 'W9') ?? false;
      T.won = rises ? { from: T.won.to, to: q.won } : { from: q.won, to: q.won };
    } else if (motion !== T.planMotion && T.moment !== null) {
      /* The motion changed (or the picture went flat): the same moment, planned for it. */
      T.plan = arenaPlan(T.moment, { weak }, motion);
      T.planMotion = motion;
    }
    const falling = T.moment === null ? [] : momentCounts(T.moment).gave;
    for (const g of q.guardians) if (g.gaveWay && !falling.includes(g.id)) T.fallen.add(g.id);
    const m = T.moment;
    if (next === undefined && q.won !== T.won.to) {
      const running = m !== null && T.plan !== null && m.since > T.skipped && now < m.since + T.plan.total && T.plan.steps.some((x) => x.rule === 'W9');
      T.won = running ? { from: T.won.from, to: q.won } : { from: q.won, to: q.won };
    }
    if (q.asking !== T.ask.to) {
      const end = m !== null && T.plan !== null && m.since > T.skipped ? m.since + T.plan.total : 0;
      T.ask = { from: T.ask.to, to: q.asking, since: motion === 'off' ? -Infinity : Math.max(now, end) };
    }
    /* The host's own skip last: an asker named together with it stands at the centre at once. */
    if (q.skipAt !== undefined && Number.isFinite(q.skipAt)) skipNow(q.skipAt);
    if (scene.current !== null && size !== null) scene.current.resize(size.w, size.h, Math.min(2, window.devicePixelRatio || 1));
    refresh();
    kick();
  }, [layout, lifeKey, momentKey, p.asking, p.won, p.dark, p.skipAt, motion, mode, weak]); // eslint-disable-line react-hooks/exhaustive-deps -- keys stand for the props

  /* One WebGL context per mount, on its own canvas; lost or impossible: the flat picture. */
  useEffect(() => {
    const box = glBox.current;
    /* The flat picture: paint it now that the scene is gone. */
    if (box === null || mode !== 'gl') { refresh(); kick(); return undefined; }
    const canvas = document.createElement('canvas');
    canvas.className = 'cg-arena-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    box.appendChild(canvas);
    const sc = createArenaScene(canvas, () => { arenaStats.lost += 1; setMode('flat'); });
    if (sc === null) { canvas.remove(); setMode('flat'); return undefined; }
    arenaStats.contexts += 1;
    scene.current = sc;
    const sz = root.current?.getBoundingClientRect();
    if (sz !== undefined) sc.resize(sz.width, sz.height, Math.min(2, window.devicePixelRatio || 1));
    refresh();
    kick();
    return () => {
      scene.current = null;
      sc.dispose();
      arenaStats.disposed += 1;
      canvas.remove();
    };
  }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps -- once per mount (and once more for the flat picture)

  useEffect(() => () => { if (loop.current.raf !== 0) cancelAnimationFrame(loop.current.raf); loop.current.raf = 0; }, []);

  /* The chip stands over its guardian as soon as it is there (its size is known only now). */
  useLayoutEffect(() => { placeChip(); }, [chip, lifeKey]); // eslint-disable-line react-hooks/exhaustive-deps -- placed from the last draw
  useLayoutEffect(() => { placeNext(); }, [p.next, chip, lifeKey]); // eslint-disable-line react-hooks/exhaustive-deps -- placed from the last draw
  /* A guardian who left the arena takes his chip with him. */
  useEffect(() => { if (chip !== null && !p.guardians.some((g) => g.id === chip.id)) setChip(null); }); // eslint-disable-line react-hooks/exhaustive-deps

  const hit = (clientX: number, clientY: number, touch: boolean): string | null => {
    const el = root.current, ld = lastDraw.current;
    if (el === null || ld === null) return null;
    const r = el.getBoundingClientRect();
    return guardianAt(ld.L, ld.d, clientX - r.left, clientY - r.top, touch ? 12 : 4);
  };
  const lastPointer = useRef<'mouse' | 'touch' | 'pen'>('mouse');
  /** The last tap on a guardian (a second one on him within PICK_MS: a double tap). */
  const lastTap = useRef<{ id: string; at: number } | null>(null);
  const pick = (id: string): boolean => {
    const q = propsRef.current;
    if (q.onPick === undefined || !pickable(q.guardians, q.guardians.find((x) => x.id === id), q.asking)) return false;
    setChip(null);
    q.onPick(id);
    return true;
  };
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>): void => { lastPointer.current = e.pointerType === 'touch' ? 'touch' : e.pointerType === 'pen' ? 'pen' : 'mouse'; };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (e.pointerType !== 'mouse' || (chipEl.current !== null && e.target instanceof Node && chipEl.current.contains(e.target))) return;
    const id = hit(e.clientX, e.clientY, false);
    root.current?.classList.toggle('is-over', id !== null);
    if (chipRef.current?.pinned === true) return;
    setChip(id === null ? null : { id, pinned: false });
  };
  const onPointerLeave = (): void => {
    root.current?.classList.remove('is-over');
    if (chipRef.current?.pinned !== true) setChip(null);
  };
  const onClick = (e: ReactMouseEvent<HTMLDivElement>): void => {
    /* A press inside the chip is the chip's own (its button). */
    if (chipEl.current !== null && e.target instanceof Node && chipEl.current.contains(e.target)) return;
    const id = hit(e.clientX, e.clientY, lastPointer.current !== 'mouse');
    if (id !== null) {
      /* A guardian: his chip (a second tap on him closes it); never a skip, never an answer. Two taps on him within PICK_MS (a double
         click, a double tap): he asks next, when he may. */
      const now = performance.now(), was = lastTap.current;
      lastTap.current = { id, at: now };
      if (was !== null && was.id === id && now - was.at <= PICK_MS && pick(id)) { lastTap.current = null; return; }
      const c = chipRef.current;
      setChip(c !== null && c.id === id && c.pinned ? null : { id, pinned: true });
      return;
    }
    lastTap.current = null;
    setChip(null);
    skipNow(performance.now());
    refresh();
    kick();
    propsRef.current.onSkip?.();
  };
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>): void => {
    const gs = propsRef.current.guardians;
    if (gs.length === 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const at = chipRef.current === null ? -1 : gs.findIndex((g) => g.id === chipRef.current!.id);
      const i = at < 0 ? (e.key === 'ArrowRight' ? 0 : gs.length - 1) : (at + (e.key === 'ArrowRight' ? 1 : gs.length - 1)) % gs.length;
      setChip({ id: gs[i]!.id, pinned: true });
    } else if (e.key === 'Escape' && chipRef.current !== null) {
      e.preventDefault();
      e.stopPropagation();
      setChip(null);
    }
  };
  /* Escape on the window is the run's (the pause): a chip open takes it first. */
  useEffect(() => {
    if (chip === null || !chip.pinned) return undefined;
    const onKey = (ev: KeyboardEvent): void => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); setChip(null); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [chip]); // eslint-disable-line react-hooks/exhaustive-deps

  const n = p.guardians.length;
  const label = p.scope === 'tower' ? t('cogitaArena.tower') : t('cogitaArena.centre', { count: n });
  const g = chip === null ? undefined : p.guardians.find((x) => x.id === chip.id);
  /* Who asks after the open question: marked while he waits (not the asker, not one who came over or has no lives left). */
  const nx = p.next == null ? undefined : p.guardians.find((x) => x.id === p.next && !x.gaveWay && x.lights > 0 && x.id !== p.asking);
  return (
    <div ref={root} className={`cg-arena${p.dark ? ' is-dark' : ''}${p.className === undefined ? '' : ` ${p.className}`}`} role="group" aria-label={label}
      tabIndex={0} onClick={onClick} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerLeave={onPointerLeave} onKeyDown={onKeyDown}
      data-arena={mode} data-arena-rows={layout?.rows ?? 0} data-arena-n={n} data-arena-kind={layout?.kind} data-arena-sectors={layout?.sectors ?? 0}
      data-arena-dim={p.guardians.filter((x) => x.dim === true).length}>
      <div ref={glBox} className="cg-arena-gl" aria-hidden="true" />
      <div ref={sparkEl} className="cg-arena-spark" aria-hidden="true" data-arena-spark="" />
      {nx !== undefined && chip?.id !== nx.id && <div ref={nextEl} key={nx.id} className="cg-arena-next" aria-hidden="true" data-arena-next={nx.id}><span className="cg-arena-next-word">{t('cogitaArena.next')}</span></div>}
      {mode === 'flat' && layout !== null && flat !== null && <ArenaFlat layout={layout} draw={flat} dark={p.dark} />}
      {g !== undefined && (
        <div ref={chipEl} key={g.id} className="wk-above cg-arena-chip" data-arena-chip={g.id} data-arena-chip-pinned={chip!.pinned ? '1' : undefined}>
          <div className="wk-above-box mo-above">
            <p className="wk-above-title">{g.name}</p>
            {p.asking === g.id && !g.gaveWay && <p className="wk-above-line" data-arena-chip-asks="">{t('cogitaArena.chip.asks')}</p>}
            {nx?.id === g.id && <p className="wk-above-line" data-arena-chip-next="">{t('cogitaArena.chip.next')}</p>}
            {g.dim === true && !g.gaveWay && <p className="wk-above-line" data-arena-chip-waits="">{t('cogitaArena.chip.waits')}</p>}
            {!g.gaveWay && <p className="wk-above-line" data-arena-chip-questions={g.lights}>{t('cogitaArena.chip.questions', { count: g.lights })}</p>}
            {!g.gaveWay && g.warm > 0 && <p className="wk-above-line" data-arena-chip-strength={g.warm}>{t('cogitaArena.chip.strength', { count: g.warm })}</p>}
            <p className="wk-above-line" data-arena-chip-known={g.gaveWay ? 'side' : g.tone == null ? 'open' : g.tone.toFixed(2)}>{t(knownKey(g))}</p>
            {p.onPick !== undefined && nx?.id !== g.id && pickable(p.guardians, g, p.asking) && (
              <div className="wk-above-actions">
                <button type="button" className="wk-btn wk-btn-line" data-arena-pick={g.id} onClick={(e) => { e.stopPropagation(); pick(g.id); }}>{t('cogitaArena.chip.pick')}</button>
              </div>
            )}
          </div>
        </div>
      )}
      <ul className="cg-arena-sr">
        {p.guardians.map((x) => (
          <li key={x.id}>
            {x.gaveWay ? t('cogitaArena.gaveWay', { name: x.name })
              : p.asking === x.id ? t('cogitaArena.asking', { name: x.name, count: x.lights })
                : x.faded === true ? t('cogitaArena.faded', { name: x.name, count: x.lights })
                  : t('cogitaArena.guardian', { name: x.name, count: x.lights })}
            {!x.gaveWay && x.warm > 0 ? ` ${t('cogitaArena.chip.strength', { count: x.warm })}` : ''}
            {x.dim === true && !x.gaveWay ? ` ${t('cogitaArena.chip.waits')}` : ''}
            {nx?.id === x.id ? ` ${t('cogitaArena.chip.next')}` : ''}
          </li>
        ))}
        {p.won > 0 && <li>{t('cogitaArena.won', { pct: Math.round(Math.min(1, p.won) * 100) })}</li>}
      </ul>
    </div>
  );
}

export default Arena;
