/**
 * 2026-12-18 (r7, Part F) — THE 3D MAP'S GPU PART (three.js; loaded only by `import('./gl/m3Gl')` from `Map3D.tsx`, never in the
 * main chunk). It draws a CPU model (`m3Model`) through the one camera (`m3Camera` matrices set directly, never three's lookAt) and
 * the pure animation (`m3Anim`) at a moment: no state of its own besides GPU buffers, so a frame is a function of (model, anim, now,
 * camera). Render on demand: the host asks for a frame only while something moves.
 * <code>
 *   scene       sea · terrain tiles · ribbons · contact shadows/halos · towers · fortresses · buildings · trees · figures
 *   light       one sun + a hemisphere from the palette (`setLight`), fog into the sky; no shadow maps (phase 1: baked AO + blobs on
 *               both tiers — see the report)
 *   sharpness   (r8 Part 4) MSAA on both tiers (antialias: the browser's 4×); the host renders moving frames at a lower DPR and one
 *               sharp frame at the device's DPR when the camera rests (`sharp`): then the finer border field near the target is
 *               built; textures with mipmaps + anisotropy; tower LOD by size on the screen; lines keep their CSS width (`uDpr`)
 *   ready       every program compiled (`compileAsync`) before the first frame; `verify()` reads pixels right after a frame
 *   failures    context lost → `onLost`; a shader that does not compile → `failed()` says so
 * </code>
 */

import { Group, NoToneMapping, PerspectiveCamera, Scene, SRGBColorSpace, Color, WebGLRenderer } from 'three';
import type { CamMatrices } from '../m3Camera';
import { FOV } from '../m3Camera';
import type { Detail } from '../m3Lod';
import { HUB_GEM, TOWER_CAP, buildingSize, groundAt, labSize, type M3Model } from '../m3Model';
import { lengthOf, walkerAt, walkerColour, walkerHeight, walkersShown, wayPoint } from '../m3Walkers';
import { fieldRaster, regionRaster, type RegionRaster } from '../m3Terrain';
import { TOWER_R } from '../../regions/rgIsland';
import { footSlot, type M3Anim } from '../m3Anim';
import type { M3Motion, M3Palette, M3Ribbon, M3Tier, Rgb } from '../m3Types';
import { outlineUnit, type MapOutline } from '../../regions/rgOutline';
import { OWN_CHOSEN, type OwnLook } from '../m3Own';
import { lightUniforms, mixRgb, setLight } from './m3Kit';
import { massifAmp } from '../m3Relief';
import { createBlobs, createGround, createRibbons, type BlobDraw } from './m3Ground';
import { createTowers, type TowerDraw } from './models/tower';
import { createFortresses, type FortressDraw } from './models/fortress';
import { createTrees, type TreeDraw } from './models/tree';
import { createFigures, FIGURE_H, type FigureDraw } from './models/figure';
import { createBuildings } from './models/building';
import { createHubs } from './models/hub';
import { createStation, type OrbDraw, type PulseDraw, type ShieldDraw } from './models/station';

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
  /** r8 Part 4: the frame at rest (device DPR): close up, the finer border field around `focus` (the camera's target and distance). */
  readonly sharp?: boolean;
  readonly focus?: { readonly x: number; readonly y: number; readonly dist: number };
  /** 2026-12-20: the story walkers the mouse is near (by key): since when (ms), and whether it is over him. */
  readonly near?: ReadonlyMap<string, { readonly ms: number; readonly over: boolean }>;
  /** 2026-12-19 (owner): the hovered unit's border lit (`rgOutline.ts`) and the previous one fading out, with their opacities. */
  readonly outline?: { readonly now: MapOutline | null; readonly nowA: number; readonly was: MapOutline | null; readonly wasA: number };
}

export interface M3Renderer {
  /** Resolves (with the ms it took) when every program is compiled. */
  readonly ready: Promise<number>;
  frame(f: FrameIn): void;
  /** Pixels read back right after the last frame: samples that are not the clear colour, and distinct colours among them. */
  verify(): { readonly samples: number; readonly painted: number; readonly distinct: number };
  info(): { readonly calls: number; readonly triangles: number; readonly programs: number; readonly ms: number; readonly trees: number; readonly tiles: number; readonly samples: number; readonly fine: boolean; readonly fineBorders: boolean };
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
      canvas, antialias: true, alpha: false, powerPreference: tier === 'phone' ? 'low-power' : 'default',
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
  const ground = createGround(scene, U, Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  const ribbons = createRibbons(scene, U, ground.hU);
  /* 2026-12-19: two outline sets (the shown one and the one fading out), rebuilt only when their unit or the terrain changes. */
  const olFade: [{ value: number }, { value: number }] = [{ value: 0 }, { value: 0 }];
  const olSets = [createRibbons(scene, U, ground.hU, olFade[0]), createRibbons(scene, U, ground.hU, olFade[1])] as const;
  const olKeys: [string, string] = ['', ''];
  let olTerrain: unknown = null;
  /* Each kit in its own named group (identity transform): the checks tell trees, figures, fortresses … apart in the scene. */
  const kit = (name: string): Group => { const g = new Group(); g.name = name; g.matrixAutoUpdate = false; scene.add(g); return g; };
  const blobs = createBlobs(kit('blobs'), U, ground.hU);
  const towers = createTowers(kit('towers'), U, tier);
  const forts = createFortresses(kit('fortresses'), U, tier);
  const buildings = createBuildings(kit('buildings'), U);
  const trees = createTrees(kit('trees'), U, tier);
  const figures = createFigures(kit('figures'), U);
  /* Round 3 part B: hubs and their satellites (every world with hubs), the station's abstract markers. */
  const hubKit = createHubs(kit('hubs'), U, tier);
  const stationKit = createStation(kit('station'), U);

  let palKey = '';
  let bgRgb: number[] = [0, 0, 0];
  let lastModel: M3Model | null = null;
  let lastAmp = NaN;
  let treeList: TreeDraw[] = [];
  let lastFineV = -1;
  let fineFrom: RegionRaster | null = null;
  let lastMs = 0;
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
    U.uDpr.value = vp.dpr;
    U.uSway.value = f.motion === 'full' ? 1 : 0;
    const modelChanged = model !== lastModel;
    if (modelChanged) { ground.update(model, pal, inkOf(pal)); ribbons.update(model, pal); }
    ground.syncFine(model);
    const fineChanged = model.terrain.fineV !== lastFineV;
    lastFineV = model.terrain.fineV;
    ground.frame(f.detail.subBorders, f.detail.contours, amp, f.ripple ? 1 : 0, model.terrain.ampRef);
    /* Round 4: field borders among the towers (a region of towers, a chosen tower), faint one level up, none at the island. */
    ground.owners(inp.level >= 2 ? 1 : inp.level === 1 ? 0.3 : 0, f.motion === 'full', inp.roles.losing, inp.roles.knowledge);
    ground.tint(anim.tintAt(now));
    ground.ownLook((globalThis as { __m3OwnLook?: OwnLook }).__m3OwnLook ?? OWN_CHOSEN);
    {
      /* 2026-12-19 (owner, evening): a hovered region (or hub) is much stronger — its fields' hue, with the outline's fade. */
      const reg = (ol: MapOutline | null | undefined): string | null => { const u = ol == null ? null : outlineUnit(ol.key); return u !== null && 'region' in u ? u.region : null; };
      ground.hover(reg(f.outline?.now), f.outline?.nowA ?? 0, reg(f.outline?.was), f.outline?.wasA ?? 0);
    }
    ground.reveal(anim.revealAt(now), mixRgb(pal.lit, [255, 255, 255], 0.45));
    const pxK = (2 * Math.tan((FOV * Math.PI) / 360)) / Math.max(1, vp.h);
    ribbons.frame(pxK);
    {
      const o = f.outline;
      const terrainNew = olTerrain !== model.terrain;
      olTerrain = model.terrain;
      const col: Rgb = pal.dark ? mixRgb(pal.ink, [255, 255, 255], 0.35) : mixRgb(pal.ink, [0, 0, 0], 0.2);
      const want: [MapOutline | null, number][] = [[o?.now ?? null, o?.nowA ?? 0], [o?.was ?? null, o?.wasA ?? 0]];
      want.forEach(([ol, a], i) => {
        const key = ol === null || a <= 0.01 ? '' : ol.key;
        if (key !== olKeys[i] || terrainNew) {
          olKeys[i] = key;
          const rib: M3Ribbon[] = key === '' || ol === null ? [] : ol.lines.map((pts, j) => ({ key: `ol:${j}`, kind: 'focus', points: pts, colour: col, width: 1.2, style: 'solid', strength: 1, casing: true, rank: 30, target: null }));
          olSets[i].update({ ...model, input: { ...inp, ribbons: rib } }, pal);
        }
        olFade[i].value = a;
        olSets[i].frame(pxK);
      });
    }
    /* r8 Part 4: at rest and close (a raster texel wider than ~2.5 px at the target), the regions' raster again over the window
     * around the target, finer: tints and borders stay smooth and sharp close up. */
    if (f.sharp === true && f.focus !== undefined) {
      const R = model.raster, F = f.focus, pxPerUnit = 1 / (pxK * Math.max(1, F.dist));
      if (R.texel * pxPerUnit > 2.5) {
        const half = Math.max(120, F.dist * 1.5), size = tier === 'phone' ? 768 : 1024;
        const have: RegionRaster | null = fineFrom === R ? ground.fineBorderField() : null;
        const texel = (2 * half) / size;
        const ok = have !== null && F.x - half * 0.8 >= have.x0 && F.x + half * 0.8 <= have.x0 + have.w * have.texel && F.y - half * 0.8 >= have.y0 && F.y + half * 0.8 <= have.y0 + have.h * have.texel
          && have.texel < texel * 1.5;
        if (!ok) { fineFrom = R; const wb = [F.x - half, F.y - half, F.x + half, F.y + half] as const; ground.fineBorders(model.input.fields !== undefined ? fieldRaster(model.input.regions, model.input.fields, wb, size, false) : regionRaster(model.input.regions, wb, size)); }
      } else if (ground.fineBorderField() !== null) ground.fineBorders(null);
    }
    if (modelChanged && fineFrom !== model.raster && ground.fineBorderField() !== null) { ground.fineBorders(null); fineFrom = null; }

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
    /* Round 3 part B: the station draws its own towers (glass prisms, state by light); a won shield makes the top ring solid. */
    const station = inp.look === 'station';
    const shieldsNow = station ? anim.shieldAt(now) : [];
    const solid = new Map<string, number>();
    for (const sh of shieldsNow) if (sh.solid) solid.set(sh.tower, sh.flash);
    towers.update(tds, pal, inp.level, { eye: f.cam.eye, pxK, viewProj: f.cam.viewProj }, station ? { roles: inp.roles, solid, pulse: f.motion === 'full' } : null);
    towers.bands(f.detail.contours > 0 ? 1 : 0.4);

    /* Fortresses and their defenders. */
    const fds: FortressDraw[] = [];
    const figs: FigureDraw[] = [];
    /* A lab on a hub's ring (and every lab in the station) is a hexagon module of the hub kit; the rest are fortresses. */
    const satLabs: { l: (typeof inp.labs)[number]; foot: number }[] = [];
    for (const l of inp.labs) {
      const foot = groundAt(model, l.x, l.y, amp);
      if (l.hub !== undefined || station) {
        satLabs.push({ l, foot });
        blobList.push({ x: l.x, y: l.y, foot, r: labSize(l).half * 1.6, colour: shadow, a: 0.16, halo: false });
        continue;
      }
      fds.push({ l, foot, walls: anim.wallsAt(l.id, now), flag: anim.labFlagAt(l.id, now), glow: (i) => anim.sealGlow(l.id, i, now) });
      const s = labSize(l);
      blobList.push({ x: l.x, y: l.y, foot, r: s.half * 1.7, colour: shadow, a: 0.2, halo: false });
      if (l.big && f.detail.figures && l.state !== 'mastered') {
        const n = l.defenders.length;
        l.defenders.forEach((st, i) => {
          const fx = l.x + (i - (n - 1) / 2) * 6.5, fy = l.y - s.half * 0.88 - 17;
          figs.push({ x: fx, y: fy, foot: groundAt(model, fx, fy, amp), yaw: Math.PI, state: st, here: 1, defender: true });
        });
      }
    }
    forts.update(fds, pal);
    /* Buildings on a hub's ring (and the station's gates and signs) are satellites; Start, huts and the rest as before. */
    const sats: { b: (typeof inp.buildings)[number]; foot: number }[] = [];
    buildings.update(inp.buildings.flatMap((b) => {
      const foot = groundAt(model, b.x, b.y, amp);
      blobList.push({ x: b.x, y: b.y, foot, r: buildingSize(b).half * 1.5, colour: shadow, a: 0.2, halo: false });
      if (b.hub !== undefined || (station && (b.kind === 'story' || b.kind === 'path' || b.kind === 'lesson'))) { sats.push({ b, foot }); return []; }
      return [{ b, foot }];
    }), pal);
    /* Point 7: the gems turn slowly (still with reduced motion). */
    hubKit.update(inp.hubs.map((h) => ({ h, foot: groundAt(model, h.x, h.y, amp) })), satLabs, sats, (x, y) => groundAt(model, x, y, amp), pal, inp.roles, station, f.motion === 'full' ? (now / 1000) * HUB_GEM.spin : 0);

    /* Helpers walking to the chosen tower. */
    /* Round 3 part B: the station's learner, helpers and shields (no figures there). */
    if (station) {
      const ch = inp.chosen === null ? undefined : model.towers.get(inp.chosen);
      const chosen = ch === undefined ? null : { x: ch.x, y: ch.y, top: groundAt(model, ch.x, ch.y, amp) + anim.heightAt(ch.id, now) + TOWER_CAP };
      const moving = f.motion === 'full';
      const pulses: PulseDraw[] = [];
      const ways = inp.ribbons.filter((r) => r.kind === 'way');
      ways.slice(0, 48).forEach((r, i) => {
        const pts = r.points;
        let L = 0;
        for (let k = 2; k < pts.length; k += 2) L += Math.hypot(pts[k]! - pts[k - 2]!, pts[k + 1]! - pts[k - 1]!);
        if (L <= 0) return;
        let d = (moving ? (now / 1000 * 70 + i * 37) % L : L * 0.5);
        for (let k = 2; k < pts.length; k += 2) {
          const sl = Math.hypot(pts[k]! - pts[k - 2]!, pts[k + 1]! - pts[k - 1]!);
          if (d <= sl || k === pts.length - 2) { const u = sl > 0 ? Math.min(1, d / sl) : 0; const x = pts[k - 2]! + (pts[k]! - pts[k - 2]!) * u, y = pts[k - 1]! + (pts[k + 1]! - pts[k - 1]!) * u; pulses.push({ x, y, foot: groundAt(model, x, y, amp) }); break; }
          d -= sl;
        }
      });
      const g = inp.gather === null ? undefined : model.towers.get(inp.gather);
      const orbs: OrbDraw[] = [];
      let orbit: { x: number; y: number; foot: number; r: number } | null = null;
      if (g !== undefined) {
        const list = anim.figuresAt(now).filter((w) => !w.leaving);
        const R = g.r * 1.9, n = Math.max(1, list.length), turn = moving ? now / 1000 * 0.35 : 0;
        const gf = groundAt(model, g.x, g.y, amp);
        orbit = { x: g.x, y: g.y, foot: gf, r: R };
        list.forEach((w, i) => { const a = turn + (i * 2 * Math.PI) / n; orbs.push({ x: g.x + Math.cos(a) * R, y: g.y + Math.sin(a) * R, foot: gf, state: w.fig.state, here: Math.min(1, w.here * Math.max(0.2, w.on)) }); });
      }
      const shields: ShieldDraw[] = shieldsNow.flatMap((sh) => { const tw = model.towers.get(sh.tower); return tw === undefined ? [] : [{ s: sh, x: tw.x, y: tw.y, r: tw.r, foot: groundAt(model, tw.x, tw.y, amp), h: anim.heightAt(tw.id, now) }]; });
      stationKit.update({ chosen, pulses, orbit, orbs, shields, R: inp.roles, t: now / 1000, moving });
    } else stationKit.update({ chosen: null, pulses: [], orbit: null, orbs: [], shields: [], R: inp.roles, t: 0, moving: false });
    if (f.detail.figures && !station) {
      const g = inp.gather === null ? undefined : model.towers.get(inp.gather);
      for (const w of anim.figuresAt(now)) {
        /* Owner 2026-12-20: from tower to tower along the dependencies, round each of them; the last 70 units turn to its place. */
        const pts = w.fig.path, gx = pts[pts.length - 2]!, gy = pts[pts.length - 1]!, L = lengthOf(pts);
        const slot = footSlot(w.index, gx, gy, g?.r ?? TOWER_R, f.yaw);
        const at = (d: number): readonly [number, number] => {
          const [px, py] = wayPoint(pts, d, L), k = Math.max(0, Math.min(1, 1 - (L - d) / Math.min(70, L * 0.5)));
          return [px + (slot[0] - px) * k, py + (slot[1] - py) * k];
        };
        const [x, y] = L < 1 ? slot : at(w.u * L);
        const [ax, ay] = L < 1 ? slot : at(Math.min(L, w.u * L + 6));
        const yaw = w.u >= 0.999 ? Math.atan2(gx - x, gy - y) : Math.atan2(ax - x, ay - y);
        /* Point 8: the feet step while it walks (standing while it waits and at the foot). */
        const walking = f.motion === 'full' && !w.leaving && w.u > 0.001 && w.u < 0.999;
        figs.push({ x, y, foot: groundAt(model, x, y, amp), yaw, state: w.fig.state, here: w.here, defender: false, step: walking ? (now / 360) % 1 : -1 });
      }
    }
    /* Point 9: the story walkers (taller, in the story's colour) — at EVERY zoom: the small figures' detail level is off in the
       overview, and there only his arrow was left (2026-12-19). */
    if (!station) {
      const wScale = walkerHeight(pxK * Math.max(1, f.focus?.dist ?? 1), tier) / FIGURE_H;
      for (const sw of walkersShown(inp.walkers, tier)) {
        const p = walkerAt(sw, now, f.motion);
        figs.push({ x: p.x, y: p.y, foot: groundAt(model, p.x, p.y, amp), yaw: p.yaw, state: 'full', here: 1, defender: false, step: p.step, scale: wScale, colour: walkerColour(f.near?.get(sw.key)?.over === true, f.near?.get(sw.key)?.ms ?? null, f.motion) });
      }
    }
    figures.update(figs, pal);
    blobs.update(blobList);

    /* Trees: rebuilt when the model, the relief or the share changes; r8 Part 4: never more than 1 300 (phone 900) — the budget. */
    const treeShare = station ? 0 : Math.min(f.detail.trees, (tier === 'phone' ? 900 : 1300) / Math.max(1, model.trees.length));
    if (modelChanged || fineChanged || Math.abs(amp - lastAmp) > 0.01) {
      treeList = model.trees.map((t) => ({ x: t[0], y: t[1], foot: groundAt(model, t[0], t[1], amp), size: t[2] }));
      trees.update(treeList, treeShare, pal, true);
    } else trees.update(treeList, treeShare, pal);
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
      return {
        calls: r.calls, triangles: r.triangles, programs: renderer.info.programs?.length ?? 0, ms: lastMs, trees: trees.count(), tiles: ground.tiles(),
        samples: renderer.getContext().getParameter(renderer.getContext().SAMPLES) as number, fine: lastModel?.terrain.fine != null, fineBorders: ground.fineBorderField() !== null
      };
    },
    failed: () => shaderError,
    lost: () => { try { return renderer.getContext().isContextLost(); } catch { return true; } },
    dispose() {
      if (disposed) return;
      disposed = true;
      canvas.removeEventListener('webglcontextlost', lost);
      ground.dispose(); ribbons.dispose(); olSets[0].dispose(); olSets[1].dispose(); blobs.dispose(); towers.dispose(); forts.dispose(); buildings.dispose(); trees.dispose(); figures.dispose(); hubKit.dispose(); stationKit.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
