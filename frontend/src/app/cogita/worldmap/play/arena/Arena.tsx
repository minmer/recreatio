/**
 * 2026-12-24 (owner: "between the questions I need to SEE the knowledge guardians giving me the questions … not on the map, but in
 * something like an arena") — THE GUARDIANS' ARENA, the React wrapper (lazy-loadable: `lazy(() => import('./arena/Arena'))`).
 * <code>
 *   props      the scope's floor, the guardians AFTER the latest moment, who asks, the moment (right / wrong / gave way, its
 *              `since`), the share won, dark, motion; `onSkip` a tap anywhere; `height` the band's height
 *   rests      one render per change; frames (requestAnimationFrame) only while something moves (`arenaUntil`), then none
 *   one thing  the asker changes only after the moment's end: the one who asked steps back first (300 ms), then the next one
 *              steps forward (400 ms); a tap puts everything at its end at once and calls `onSkip`; a guardian gives way once
 *              (`takeMoment`: a fall reported with the right answer and again as its own moment is played with the first)
 *   robust     one WebGL context per mount (its own canvas, created in the effect, disposed with `forceContextLoss` on unmount);
 *              no WebGL, or a lost context: the same arena as a flat SVG picture (`ArenaFlat`, fading only); pixel ratio ≤ 2
 *   words      none in the picture; the guardians and what is missing for screen readers (`cogitaArena.*`, visually hidden)
 * </code>
 * The lead waits for a moment with `arenaPlan(moment, {}, motion).total` (ms after `since`).
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../../../../core/i18n';
import {
  arenaFrame, arenaLayout, arenaPlan, arenaUntil, momentCounts, takeMoment,
  type ArenaAsk, type ArenaDraw, type ArenaGuardian, type ArenaMoment, type ArenaMotion, type ArenaPlan, type ArenaScope, type ArenaState
} from './arenaModel';
import { ArenaFlat } from './ArenaFlat';
/* the three.js scene lives with the map's other three.js code (map3d/gl/: the only place that imports three) */
import { createArenaScene, type ArenaScene } from '../../map3d/gl/arenaScene';
import './arena.css';

export type { ArenaGuardian, ArenaMoment, ArenaMotion, ArenaScope, ArenaShape, ArenaPlan, ArenaStep } from './arenaModel';
export { arenaPlan, ARENA_MS, ARENA_TOTAL_MAX } from './arenaModel';

export interface ArenaProps {
  /** The floor's outline: one tower (round) or a centre (its hub outline, `hubShape` of its rank). */
  readonly scope: ArenaScope;
  /** 1 for a tower, several for a centre (in the order they stand, left to right; up to ~40 stay readable). The state AFTER `moment`. */
  readonly guardians: readonly ArenaGuardian[];
  /** Who asks now: he stands one step in front, facing the learner. */
  readonly asking: string | null;
  /** What the latest answer did (a new `since`: a new moment). */
  readonly moment: ArenaMoment | null;
  /** 0 … 1: the share of this scope already won (the basin's water, W9). */
  readonly won: number;
  readonly dark: boolean;
  readonly motion: ArenaMotion;
  /** A tap anywhere on the arena (everything stands at its end first). */
  readonly onSkip?: () => void;
  /** The band's height in px (phone ~180–220, desktop ~260); absent: 13rem, from 40rem wide 16.25rem. */
  readonly height?: number;
  readonly className?: string;
}

/** For the checks (and the curious): contexts made and freed, renders, animation frames, flat pictures, lost contexts, and what was
 *  drawn last (the same object the scene or the flat picture got). */
export const arenaStats: { contexts: number; disposed: number; renders: number; frames: number; flat: number; lost: number; last: ArenaDraw | null } =
  { contexts: 0, disposed: 0, renders: 0, frames: 0, flat: 0, lost: 0, last: null };

/** What the arena plays: the moment it took (`takeMoment`), its plan and for which motion, who asks, the water, the last tap, and who
 *  already gave way in this arena (W6 is played once per guardian). */
interface Track {
  momentKey: string; moment: ArenaMoment | null; plan: ArenaPlan | null; planMotion: ArenaMotion; ask: ArenaAsk; won: { from: number; to: number }; skipped: number;
  fallen: Set<string>;
}


export function Arena(p: ArenaProps) {
  const t = useT();
  const root = useRef<HTMLDivElement | null>(null);
  const glBox = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ readonly w: number; readonly h: number } | null>(null);
  const [mode, setMode] = useState<'gl' | 'flat'>('gl');
  const [flat, setFlat] = useState<ArenaDraw | null>(null);
  const scene = useRef<ArenaScene | null>(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const propsRef = useRef(p);
  propsRef.current = p;
  const track = useRef<Track>({ momentKey: '', moment: null, plan: null, planMotion: p.motion, ask: { from: null, to: p.asking, since: -Infinity }, won: { from: p.won, to: p.won }, skipped: -Infinity, fallen: new Set(p.guardians.filter((g) => g.gaveWay).map((g) => g.id)) });
  const state = useRef<ArenaState | null>(null);
  const loop = useRef({ raf: 0, until: 0 });
  /* The flat picture only fades. */
  const motion: ArenaMotion = mode === 'flat' && p.motion === 'full' ? 'reduced' : p.motion;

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
  const memberKey = p.guardians.map((g) => `${g.id}:${g.shape.sides}:${g.shape.star ? 1 : 0}`).join(',');
  const layout = useMemo(
    () => (size === null || size.w < 2 || size.h < 2 ? null : arenaLayout(propsRef.current.scope, propsRef.current.guardians, size.w, size.h)),
    [scopeKey, memberKey, size] // eslint-disable-line react-hooks/exhaustive-deps -- the keys stand for scope and guardians
  );
  const lifeKey = p.guardians.map((g) => `${g.id}:${g.lights}:${g.warm}:${g.grown}:${g.gaveWay ? 1 : 0}:${g.faded === true ? 1 : 0}:${g.hue.toFixed(3)}`).join(',');
  const momentKey = p.moment === null ? '' : `${p.moment.kind}|${p.moment.since}|${p.moment.tower}|${(p.moment.putOut ?? []).join(',')}|${(p.moment.gaveWay ?? []).join(',')}`;

  const paint = (now: number): void => {
    const s = state.current;
    if (s === null) return;
    const d = arenaFrame(s, now);
    if (modeRef.current === 'flat') { setFlat(d); arenaStats.renders += 1; arenaStats.flat += 1; arenaStats.last = d; }
    else if (scene.current !== null) { scene.current.draw(s.layout, d, s.dark); arenaStats.renders += 1; arenaStats.last = d; }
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
    const q = propsRef.current, T = track.current;
    state.current = layout === null ? null : { layout, guardians: q.guardians, moment: T.moment, plan: T.plan, ask: T.ask, won: T.won, skipped: T.skipped, motion, dark: q.dark };
  };

  /* What changed: a new moment (its plan; the water's two shares), the asker (after the moment's end), the share won. */
  useLayoutEffect(() => {
    const q = propsRef.current, T = track.current, now = performance.now();
    const next = momentKey === T.momentKey ? undefined : q.moment === null ? null : takeMoment(q.moment, T.fallen);
    if (momentKey !== T.momentKey) T.momentKey = momentKey;
    if (next !== undefined && (next !== null || q.moment === null)) {
      /* A new moment (a "gave way" with nobody new keeps the one that plays). */
      T.moment = next;
      T.plan = next === null ? null : arenaPlan(next, {}, motion);
      T.planMotion = motion;
      for (const id of next === null ? [] : momentCounts(next).gave) T.fallen.add(id);
      const rises = T.plan?.steps.some((x) => x.rule === 'W9') ?? false;
      T.won = rises ? { from: T.won.to, to: q.won } : { from: q.won, to: q.won };
    } else if (motion !== T.planMotion && T.moment !== null) {
      /* The motion changed (or the picture went flat): the same moment, planned for it. */
      T.plan = arenaPlan(T.moment, {}, motion);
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
      T.ask = { from: T.ask.to, to: q.asking, since: Math.max(now, end) };
    }
    if (scene.current !== null && size !== null) scene.current.resize(size.w, size.h, Math.min(2, window.devicePixelRatio || 1));
    refresh();
    kick();
  }, [layout, lifeKey, momentKey, p.asking, p.won, p.dark, motion, mode]); // eslint-disable-line react-hooks/exhaustive-deps -- keys stand for the props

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

  const onTap = (): void => {
    const T = track.current;
    T.skipped = performance.now();
    T.ask = { ...T.ask, since: -Infinity };
    refresh();
    kick();
    propsRef.current.onSkip?.();
  };

  const n = p.guardians.length;
  const label = p.scope === 'tower' ? t('cogitaArena.tower') : t('cogitaArena.centre', { count: n });
  return (
    <div ref={root} className={`cg-arena${p.dark ? ' is-dark' : ''}${p.className === undefined ? '' : ` ${p.className}`}`} role="group" aria-label={label}
      onClick={onTap} data-arena={mode} data-arena-rows={layout?.rows ?? 0} data-arena-n={n}>
      <div ref={glBox} className="cg-arena-gl" aria-hidden="true" />
      {mode === 'flat' && layout !== null && flat !== null && <ArenaFlat layout={layout} draw={flat} dark={p.dark} />}
      <ul className="cg-arena-sr">
        {p.guardians.map((g) => (
          <li key={g.id}>
            {g.gaveWay ? t('cogitaArena.gaveWay', { name: g.name })
              : p.asking === g.id ? t('cogitaArena.asking', { name: g.name, count: g.lights })
                : g.faded === true ? t('cogitaArena.faded', { name: g.name, count: g.lights })
                  : t('cogitaArena.guardian', { name: g.name, count: g.lights })}
          </li>
        ))}
        {p.won > 0 && <li>{t('cogitaArena.won', { pct: Math.round(Math.min(1, p.won) * 100) })}</li>}
      </ul>
    </div>
  );
}

export default Arena;
