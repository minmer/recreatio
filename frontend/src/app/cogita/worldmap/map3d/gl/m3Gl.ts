/**
 * 2026-12-18 (r7, Part F) — THE 3D MAP'S GPU PART (three.js; loaded only by `import('./gl/m3Gl')` from `Map3D.tsx`, never in the
 * main chunk). It draws a CPU model (`m3Model`) through the one camera (`m3Camera` matrices set directly, never three's lookAt) and
 * the pure animation (`m3Anim`) at a moment: no state of its own besides GPU buffers, so a frame is a function of (model, anim, now,
 * camera). Render on demand: the host asks for a frame only while something moves.
 * <code>
 *   scene       sea · terrain tiles · ribbons · contact shadows/halos · towers · fortresses · buildings · trees · figures
 *   light       one sun + a hemisphere from the palette (`setLight`), fog into the sky; no shadow maps (phase 1: baked AO + blobs on
 *               both tiers — see the report)
 *   ready       every program compiled (`compileAsync`) before the first frame; `verify()` reads pixels right after a frame
 *   failures    context lost → `onLost`; a shader that does not compile → `failed()` says so
 * </code>
 */

import { NoToneMapping, PerspectiveCamera, Scene, SRGBColorSpace, Color, WebGLRenderer } from 'three';
import type { CamMatrices } from '../m3Camera';
import { FOV } from '../m3Camera';
import type { Detail } from '../m3Lod';
import { groundAt, labSize, BUILDING, type M3Model } from '../m3Model';
import { alongPath, footSlot, smoothPath, type M3Anim } from '../m3Anim';
import type { M3Motion, M3Palette, M3Tier, Rgb } from '../m3Types';
import { lightUniforms, mixRgb, setLight } from './m3Kit';
import { massifAmp } from '../m3Relief';
import { createBlobs, createGround, createRibbons, type BlobDraw } from './m3Ground';
import { createTowers, type TowerDraw } from './models/tower';
import { createFortresses, type FortressDraw } from './models/fortress';
import { createTrees, type TreeDraw } from './models/tree';
import { createFigures, type FigureDraw } from './models/figure';
import { createBuildings } from './models/building';

export interface FrameIn {
  readonly model: M3Model;
  readonly anim: M3Anim;
  readonly now: number;
  readonly cam: CamMatrices;
  readonly yaw: number;
  readonly vp: { readonly w: number; readonly h: number; readonly dpr: number };
  readonly detail: Detail;
  readonly motion: M3Motion;
  /** The sea's ripples move (only while frames render anyway; off with reduced motion). */
  readonly ripple: boolean;
  /** r7 phase 2 — towers glowing (the playback of what changed): a halo that breathes with full motion, steady otherwise. */
  readonly highlight?: ReadonlySet<string> | null;
}

export interface M3Renderer {
  /** Resolves (with the ms it took) when every program is compiled. */
  readonly ready: Promise<number>;
  frame(f: FrameIn): void;
  /** Pixels read back right after the last frame: samples that are not the clear colour, and distinct colours among them. */
  verify(): { readonly samples: number; readonly painted: number; readonly distinct: number };
  info(): { readonly calls: number; readonly triangles: number; readonly programs: number; readonly ms: number; readonly trees: number; readonly tiles: number };
  /** A shader failed to compile (its log). */
  failed(): string | null;
  /** The context is lost now (checked before every frame). */
  lost(): boolean;
  dispose(): void;
}

const inkOf = (p: M3Palette): Rgb => p.ink;

export function createMap3DRenderer(canvas: HTMLCanvasElement, tier: M3Tier, onLost: () => void): M3Renderer | 'nowebgl' {
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({
      canvas, antialias: false, alpha: false, powerPreference: tier === 'phone' ? 'low-power' : 'default',
      preserveDrawingBuffer: (globalThis as { __m3Keep?: boolean }).__m3Keep === true
    });
  } catch { return 'nowebgl'; }
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.sortObjects = true;
  let shaderError: string | null = null;
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    const log = `${gl.getProgramInfoLog(program) ?? ''} ${gl.getShaderInfoLog(vs) ?? ''} ${gl.getShaderInfoLog(fs) ?? ''}`.trim();
    shaderError = log.length > 0 ? log.slice(0, 400) : 'shader';
  };
  let disposed = false;
  const lost = (e: Event) => { e.preventDefault(); if (!disposed) onLost(); };
  canvas.addEventListener('webglcontextlost', lost);

  const scene = new Scene();
  scene.matrixAutoUpdate = false;
  const camera = new PerspectiveCamera(FOV, 1, 1, 10);
  camera.matrixAutoUpdate = false;
  camera.matrixWorldAutoUpdate = false;
  const U = lightUniforms();
  const ground = createGround(scene, U);
  const ribbons = createRibbons(scene, U, ground.hU);
  const blobs = createBlobs(scene, U, ground.hU);
  const towers = createTowers(scene, U, tier);
  const forts = createFortresses(scene, U, tier);
  const buildings = createBuildings(scene, U);
  const trees = createTrees(scene, U, tier);
  const figures = createFigures(scene, U);

  let palKey = '';
  let bgRgb: number[] = [0, 0, 0];
  let lastModel: M3Model | null = null;
  let lastAmp = NaN;
  let treeList: TreeDraw[] = [];
  let lastMs = 0;
  const smoothCache = new Map<string, number[]>();
  const t0 = performance.now();
  const ready = renderer.compileAsync(scene, camera).then(() => performance.now() - t0, () => performance.now() - t0);
  let size = { w: 0, h: 0, dpr: 0 };

  const setCamera = (c: CamMatrices) => {
    camera.matrixWorld.fromArray(c.world);
    camera.matrixWorldInverse.fromArray(c.view);
    camera.projectionMatrix.fromArray(c.proj);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.near = c.near; camera.far = c.far; camera.aspect = c.aspect;
  };

  const frame = (f: FrameIn) => {
    if (disposed) return;
    const start = performance.now();
    const { model, anim, now, vp } = f;
    const inp = model.input, pal = inp.palette;
    if (size.w !== vp.w || size.h !== vp.h || size.dpr !== vp.dpr) {
      size = { w: vp.w, h: vp.h, dpr: vp.dpr };
      renderer.setPixelRatio(vp.dpr);
      renderer.setSize(vp.w, vp.h, false);
    }
    setCamera(f.cam);
    if (pal.key !== palKey) {
      palKey = pal.key;
      setLight(U, pal);
      scene.background = new Color().setRGB(pal.sky[0] / 255, pal.sky[1] / 255, pal.sky[2] / 255, SRGBColorSpace);
      bgRgb = [pal.sky[0], pal.sky[1], pal.sky[2]];
    }
    U.uFog.value = [f.cam.far * 0.5, f.cam.far * 0.97];
    /* r8 Part 3: aerial perspective from a little behind the target to four target distances away. */
    U.uAir.value = [f.cam.dist * 1.05, f.cam.dist * 4.5, pal.dark ? 0.3 : 0.4];
    const amp = anim.ampAt(now);
    U.uAmp.value = amp;
    U.uAmpM.value = massifAmp(amp, model.terrain.ampRef);
    U.uTime.value = (now % 600000) / 1000;
    U.uSway.value = f.motion === 'full' ? 1 : 0;
    const modelChanged = model !== lastModel;
    if (modelChanged) { ground.update(model, pal, inkOf(pal)); ribbons.update(model, pal); }
    ground.frame(f.detail.subBorders, f.detail.contours, amp, f.ripple ? 1 : 0, model.terrain.ampRef);
    const pxK = (2 * Math.tan((FOV * Math.PI) / 360)) / Math.max(1, vp.h);
    ribbons.frame(pxK);

    /* Towers (heights from the animation, feet on the terrain now). */
    const tds: TowerDraw[] = [];
    const blobList: BlobDraw[] = [];
    const shadow: Rgb = mixRgb(pal.ink, [0, 0, 0], 0.5);
    for (const t of inp.towers) {
      const foot = groundAt(model, t.x, t.y, amp);
      const h = anim.heightAt(t.id, now);
      tds.push({ t, foot, h, flag: anim.flagAt(t.id, now) });
      if (h > 1.5) blobList.push({ x: t.x, y: t.y, foot, r: t.r * 1.6, colour: shadow, a: 0.26, halo: false });
      if (t.id === inp.chosen) blobList.push({ x: t.x, y: t.y, foot, r: t.r * 2, colour: pal.lit, a: 0.95, halo: true });
      else if (t.id === inp.goal) blobList.push({ x: t.x, y: t.y, foot, r: t.r * 2, colour: pal.star, a: 0.85, halo: true });
      if (f.highlight?.has(t.id) === true) blobList.push({ x: t.x, y: t.y, foot, r: t.r * 2.4, colour: pal.lit, a: f.motion === 'full' ? 0.55 + 0.4 * Math.abs(Math.sin(now / 260)) : 0.85, halo: true });
    }
    towers.update(tds, pal, inp.level);
    towers.bands(f.detail.contours > 0 ? 1 : 0.4);

    /* Fortresses and their defenders. */
    const fds: FortressDraw[] = [];
    const figs: FigureDraw[] = [];
    for (const l of inp.labs) {
      const foot = groundAt(model, l.x, l.y, amp);
      fds.push({ l, foot, walls: anim.wallsAt(l.id, now), flag: anim.labFlagAt(l.id, now), glow: (i) => anim.sealGlow(l.id, i, now) });
      const s = labSize(l);
      blobList.push({ x: l.x, y: l.y, foot, r: s.half * 1.7, colour: shadow, a: 0.2, halo: false });
      if (l.big && f.detail.figures && l.state !== 'mastered') {
        const n = l.defenders.length;
        l.defenders.forEach((st, i) => {
          const fx = l.x + (i - (n - 1) / 2) * 6.5, fy = l.y - s.half * 0.88 - 17;
          figs.push({ x: fx, y: fy, foot: groundAt(model, fx, fy, amp), yaw: Math.PI, state: st, here: 1, lantern: false, defender: true });
        });
      }
    }
    forts.update(fds, pal);
    buildings.update(inp.buildings.map((b) => {
      const foot = groundAt(model, b.x, b.y, amp);
      blobList.push({ x: b.x, y: b.y, foot, r: BUILDING[b.kind].half * 1.5, colour: shadow, a: 0.2, halo: false });
      return { b, foot };
    }), pal);

    /* Helpers walking to the chosen tower. */
    if (f.detail.figures) {
      const g = inp.gather === null ? undefined : model.towers.get(inp.gather);
      for (const w of anim.figuresAt(now)) {
        let pts = smoothCache.get(w.fig.key);
        if (pts === undefined) { pts = smoothPath(w.fig.path); smoothCache.set(w.fig.key, pts); }
        const slot = g !== undefined && w.index >= 0 ? footSlot(w.index, g.x, g.y, g.r, f.yaw) : null;
        let [x, y] = alongPath(pts, w.u);
        if (slot !== null && w.u >= 0.999) { x = slot[0]; y = slot[1]; }
        else if (slot !== null && w.u > 0.85) { const k = (w.u - 0.85) / 0.15; x += (slot[0] - x) * k; y += (slot[1] - y) * k; }
        const [ax, ay] = alongPath(pts, Math.min(1, w.u + 0.02));
        const yaw = w.u >= 0.999 && g !== undefined ? Math.atan2(g.x - x, g.y - y) : Math.atan2(ax - x, ay - y);
        figs.push({ x, y, foot: groundAt(model, x, y, amp), yaw, state: w.fig.state, here: w.here, lantern: true, defender: false });
      }
      if (smoothCache.size > 400) smoothCache.clear();
    }
    figures.update(figs, pal, vp.h / (2 * Math.tan((FOV * Math.PI) / 360)));
    blobs.update(blobList);

    /* Trees: rebuilt when the model, the relief or the share changes. */
    if (modelChanged || Math.abs(amp - lastAmp) > 0.01) {
      treeList = model.trees.map((t) => ({ x: t[0], y: t[1], foot: groundAt(model, t[0], t[1], amp), size: t[2] }));
      trees.update(treeList, f.detail.trees, pal, true);
    } else trees.update(treeList, f.detail.trees, pal);
    lastAmp = amp;
    lastModel = model;

    renderer.render(scene, camera);
    lastMs = performance.now() - start;
  };

  return {
    ready,
    frame,
    verify() {
      const gl = renderer.getContext();
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      const px = new Uint8Array(4);
      const bgB = bgRgb;
      const seen = new Set<string>();
      let painted = 0, samples = 0;
      for (let j = 1; j <= 5; j += 1) for (let i = 1; i <= 5; i += 1) {
        gl.readPixels(Math.floor((W * i) / 6), Math.floor((H * j) / 6), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        samples += 1;
        if (Math.abs(px[0]! - bgB[0]!) + Math.abs(px[1]! - bgB[1]!) + Math.abs(px[2]! - bgB[2]!) > 6) painted += 1;
        seen.add(`${px[0]! >> 3},${px[1]! >> 3},${px[2]! >> 3}`);
      }
      return { samples, painted, distinct: seen.size };
    },
    info() {
      const r = renderer.info.render;
      return { calls: r.calls, triangles: r.triangles, programs: renderer.info.programs?.length ?? 0, ms: lastMs, trees: trees.count(), tiles: ground.tiles() };
    },
    failed: () => shaderError,
    lost: () => { try { return renderer.getContext().isContextLost(); } catch { return true; } },
    dispose() {
      if (disposed) return;
      disposed = true;
      canvas.removeEventListener('webglcontextlost', lost);
      ground.dispose(); ribbons.dispose(); blobs.dispose(); towers.dispose(); forts.dispose(); buildings.dispose(); trees.dispose(); figures.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
