/**
 * 2026-12-18 (r7, Part F) — THE 3D MAP'S GPU PART (three.js; loaded only by `import('./gl/m3Gl')` from `Map3D.tsx`, never in the
 * main chunk). It draws a CPU model (`m3Model`) through the one camera (`m3Camera` matrices set directly, never three's lookAt) and
 * the pure animation (`m3Anim`) at a moment: no state of its own besides GPU buffers, so a frame is a function of (model, anim, now,
 * camera). Render on demand: the host asks for a frame only while something moves.
 * <code>
 *   scene       sea · terrain tiles · ribbons · contact shadows/halos · towers · laboratories (one house, stages 0–10) · buildings ·
 *               trees · figures · guardians (own opacity, 2026-12-24) and the flowers of who gave way; a given-way tower sinks a little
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
import { nowMs, step } from '../../../../core/steps';
import type { CamMatrices } from '../m3Camera';
import { FOV } from '../m3Camera';
import type { Detail } from '../m3Lod';
import { TOWER_CAP, buildingSize, groundAt, labSize, type M3Model } from '../m3Model';
import { WALKER_H, walkerAt, walkerColour, walkerHeight, walkersShown, type WalkClock } from '../m3Walkers';
import { fieldRaster, regionRaster, type RegionRaster } from '../m3Terrain';
import { ease, WALK_MS, type M3Anim } from '../m3Anim';
import type { M3Motion, M3Palette, M3Ribbon, M3Tier, Rgb } from '../m3Types';
import { outlineUnit, type MapOutline } from '../../regions/rgOutline';
import { OWN_CHOSEN, type OwnLook } from '../m3Own';
import { lightUniforms, mixRgb, setLight, shadowOf, shadowTone } from './m3Kit';
import { massifAmp } from '../m3Relief';
import { createBlobs, createGround, createRibbons, type BlobDraw } from './m3Ground';
import { createTowers, type TowerDraw } from './models/tower';
import { createRuins, type RuinDraw } from './models/ruin';
import { createTrees, type TreeDraw } from './models/tree';
import { createFigures, createFlowers, createGuardians, FIGURE_H, type FigureDraw, type GuardColours } from './models/figure';
import type { GuardianFrame, HandPole } from '../m3GuardianFrame';
import { createBuildings } from './models/building';
import { createWall } from './models/wall';
import { createHubs, hubLook, type HubDraw, type SatDraw } from './models/hub';
import { basins3D } from '../../regions/basinClock';
import { Glide, glideK, splitRibbons } from '../m3Glide';
import { createStation, type OrbDraw, type PulseDraw } from './models/station';

export interface FrameIn {
  readonly model: M3Model;
  readonly anim: M3Anim;
  readonly now: number;
  /** 2026-12-25 — the people's clock (`m3Walkers.WalkClock`): their free walk stands while the whole island is in view. */
  readonly walk?: WalkClock;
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
  /**
   * 2026-12-24 (GUARDIANS-ORDER) — the guardians now (`m3GuardianFrame`, computed once per frame by Map3D: poses, flowers, how far a tower
   * sank), one person's height (world units) and each one's colours. Absent: none.
   */
  readonly guardians?: { readonly frame: GuardianFrame; readonly height: number; readonly colours: (i: number) => GuardColours } | null;
}

export interface M3Renderer {
  /** Resolves (with the ms it took) when every program is compiled. */
  readonly ready: Promise<number>;
  frame(f: FrameIn): void;
  /** Pixels read back right after the last frame: samples that are not the clear colour, and distinct colours among them. */
  /** The picture just drawn once more, and how long until the graphics chip has finished it (ms). */
  again(): number;
  verify(): { readonly samples: number; readonly painted: number; readonly distinct: number; /** for a report: the middle colour, the GL error, the size of the picture and the largest one */ readonly facts: string };
  info(): { readonly calls: number; readonly triangles: number; readonly programs: number; readonly ms: number; readonly trees: number; readonly tiles: number; readonly samples: number; readonly fine: boolean; readonly fineBorders: boolean;
    /** 2026-12-25 (the conquered look): banners standing, masterly stars, the shortest standing banner pole on the screen (px; null: none). */
    readonly banners: number; readonly stars: number; /** Empty stars: won, not fully yet. */ readonly starsOpen: number; readonly bannerPx: number | null; readonly bannerIds: readonly string[] };
  /** A shader failed to compile (its log). */
  failed(): string | null;
  /** The context is lost now (checked before every frame). */
  lost(): boolean;
  dispose(): void;
}

const inkOf = (p: M3Palette): Rgb => p.ink;
/** The raster close up (`fineBorders`): slower than this, and the next one is coarser, down to the least size (texels a side). */
const FINE_SLOW_MS = 60, FINE_LEAST = 384;

export function createMap3DRenderer(canvas: HTMLCanvasElement, tier: M3Tier, onLost: () => void, plain = false, lean = plain): M3Renderer | 'nowebgl' {
  let renderer: WebGLRenderer;
  /* Asked once: the question waits until the graphics chip has finished everything. */
  let samplesKnown: number | null = null;
  const samplesOf = (): number => {
    if (samplesKnown === null) { const gl = renderer.getContext(); samplesKnown = gl.getParameter(gl.SAMPLES) as number; }
    return samplesKnown;
  };
  try {
    renderer = new WebGLRenderer({
      canvas, antialias: !plain, alpha: false, powerPreference: tier === 'phone' ? 'low-power' : 'default',
      preserveDrawingBuffer: (globalThis as { __m3Keep?: boolean }).__m3Keep === true
    });
  } catch { return 'nowebgl'; }
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.sortObjects = true;
  let shaderError: string | null = null;
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    const log = `${gl.getProgramInfoLog(program) ?? ''} ${gl.getShaderInfoLog(vs) ?? ''} ${gl.getShaderInfoLog(fs) ?? ''}`.trim();
    /* No word from the driver: mostly the device is just taking the context away (37442: lost). */
    shaderError = log.length > 0 ? log.slice(0, 400) : `nolog,gl=${gl.getError()},lost=${gl.isContextLost()}`;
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
  const ground = createGround(scene, U, lean ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy()), lean);
  const ribbons = createRibbons(scene, U, ground.hU);
  /* Owner 2026-12-20: what a selection changes glides. Lines: `ribbons` those that stay, `comeSet` the new ones fading in, `goneSet`
     the old ones fading out; when they have settled all are one set again (their stack order). */
  const glide = new Glide();
  const comeFade = { value: 0 }, goneFade = { value: 0 };
  const goneSet = createRibbons(scene, U, ground.hU, goneFade, 2.1), comeSet = createRibbons(scene, U, ground.hU, comeFade, 2.2);
  const NO_LINES: readonly M3Ribbon[] = [];
  let wayT0 = -1e9;
  let lines: { shown: readonly M3Ribbon[] | null; split: ReturnType<typeof splitRibbons> | null; t0: number } = { shown: null, split: null, t0: 0 };
  const gems = new Map<string, Rgb>();
  /* 2026-12-19: two outline sets (the shown one and the one fading out), rebuilt only when their unit or the terrain changes. */
  const olFade: [{ value: number }, { value: number }] = [{ value: 0 }, { value: 0 }];
  const olSets = [createRibbons(scene, U, ground.hU, olFade[0]), createRibbons(scene, U, ground.hU, olFade[1])] as const;
  const olKeys: [string, string] = ['', ''];
  let olTerrain: unknown = null;
  /* Each kit in its own named group (identity transform): the checks tell trees, figures, laboratories … apart in the scene. */
  const kit = (name: string): Group => { const g = new Group(); g.name = name; g.matrixAutoUpdate = false; scene.add(g); return g; };
  const blobs = createBlobs(kit('blobs'), U, ground.hU);
  const towers = createTowers(kit('towers'), U, tier);
  const ruins = createRuins(kit('labs'), U, tier);
  const buildings = createBuildings(kit('buildings'), U);
  const trees = createTrees(kit('trees'), U, tier, ground.hU);
  const figures = createFigures(kit('figures'), U);
  /* 2026-12-24 (GUARDIANS-ORDER): the guardians (own opacity: a faded tower's, one who goes) and the flowers of who gave way. */
  const guardKit = createGuardians(scene, U, tier);
  /* 2026-12-26: a won tower's banner stands in its guardian's hand while he is a figure (one pole reused: the kit reads it at once). */
  const pole: HandPole = { x: 0, y: 0, base: 0, P: 1 };
  const carryOf = (g: { readonly frame: GuardianFrame; readonly height: number }) => (id: string): HandPole | null => g.frame.bannerAt(id, g.height, pole);
  const flowerKit = createFlowers(scene, U);
  const wallKit = createWall(kit('wall'), U);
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
  /* 2026-12-28 (telemetry: 0.2 to 0.5 s without an answer each time the map came to rest) — the raster close up is made in one go: a device that needs long for it gets a coarser one next time. */
  let fineSize = tier === 'phone' ? 768 : 1024;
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
    /* 2026-12-24 (MOTION-ORDER §1.6, §4 "the world rests") — no loops: trees do not sway, the sea does not ripple, nothing pulses; the
       clock of the shaders stands (only walking people and the W1–W9 movements bring frames, and they move by their own time). */
    U.uTime.value = 0;
    U.uDpr.value = vp.dpr;
    U.uSway.value = f.motion === 'full' ? 1 : 0;
    const modelChanged = model !== lastModel;
    const gliding = f.motion === 'full';
    const g1 = (key: string, v: number): number => glide.to(key, [v], now, gliding)[0]!;
    if (modelChanged) {
      ground.update(model, pal, inkOf(pal));
      /* 2026-12-26: a way walked or chosen glides into its look like everything else (the ways themselves never change). */
      if (ground.waysChanged()) wayT0 = gliding ? now : -1e9;
      if (inp.ribbons !== lines.shown) {
        const split = lines.shown === null || !gliding ? null : splitRibbons(lines.shown, inp.ribbons);
        lines = { shown: inp.ribbons, split: split !== null && split.come.length + split.gone.length > 0 ? split : null, t0: now };
      }
    }
    {
      const k = lines.split === null ? 1 : glideK(now - lines.t0);
      if (k >= 1) lines.split = null;
      const set = (kit: typeof ribbons, list: readonly M3Ribbon[]) => kit.update(list === inp.ribbons ? model : { ...model, input: { ...inp, ribbons: list } }, pal);
      set(ribbons, lines.split?.kept ?? inp.ribbons); set(comeSet, lines.split?.come ?? NO_LINES); set(goneSet, lines.split?.gone ?? NO_LINES);
      comeFade.value = k; goneFade.value = 1 - k;
      comeSet.mesh.visible = goneSet.mesh.visible = lines.split !== null;
    }
    ground.syncFine(model);
    const fineChanged = model.terrain.fineV !== lastFineV;
    lastFineV = model.terrain.fineV;
    ground.frame(f.detail.subBorders, f.detail.contours, amp, f.ripple ? 1 : 0, model.terrain.ampRef);
    /* Round 4: field borders among the towers (a region of towers, a chosen tower), faint one level up, none at the island. */
    ground.owners(inp.level >= 2 ? 1 : inp.level === 1 ? 0.3 : 0, f.motion === 'full', inp.roles.attention, inp.roles.knowledge);
    ground.tint(anim.tintAt(now));
    ground.ways(glideK(now - wayT0));
    ground.ownLook((globalThis as { __m3OwnLook?: OwnLook }).__m3OwnLook ?? OWN_CHOSEN);
    {
      /* 2026-12-19 (owner, evening): a hovered region (or hub) is much stronger — its fields' hue, with the outline's fade. */
      const reg = (ol: MapOutline | null | undefined): string | null => { const u = ol == null ? null : outlineUnit(ol.key); return u !== null && 'region' in u ? u.region : null; };
      ground.hover(reg(f.outline?.now), f.outline?.nowA ?? 0, reg(f.outline?.was), f.outline?.wasA ?? 0);
    }
    ground.reveal(anim.revealAt(now), mixRgb(pal.lit, [255, 255, 255], 0.45));
    const pxK = (2 * Math.tan((FOV * Math.PI) / 360)) / Math.max(1, vp.h);
    ribbons.frame(pxK); comeSet.frame(pxK); goneSet.frame(pxK);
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
        const half = Math.max(120, F.dist * 1.5), size = fineSize;
        const have: RegionRaster | null = fineFrom === R ? ground.fineBorderField() : null;
        const texel = (2 * half) / size;
        const ok = have !== null && F.x - half * 0.8 >= have.x0 && F.x + half * 0.8 <= have.x0 + have.w * have.texel && F.y - half * 0.8 >= have.y0 && F.y + half * 0.8 <= have.y0 + have.h * have.texel
          && have.texel < texel * 1.5;
        if (!ok) { fineFrom = R; const wb = [F.x - half, F.y - half, F.x + half, F.y + half] as const; const from = nowMs(); ground.fineBorders(step('fine-raster', () => (model.input.fields !== undefined ? fieldRaster(model.input.regions, model.input.fields, wb, size, false) : regionRaster(model.input.regions, wb, size)))); if (nowMs() - from > FINE_SLOW_MS) fineSize = Math.max(FINE_LEAST, Math.round(fineSize / 1.5)); }
      } else if (ground.fineBorderField() !== null) ground.fineBorders(null);
    }
    if (modelChanged && fineFrom !== model.raster && ground.fineBorderField() !== null) { ground.fineBorders(null); fineFrom = null; }

    /* Towers (heights from the animation, feet on the terrain now). */
    const tds: TowerDraw[] = [];
    const blobList: BlobDraw[] = [];
    const stationLook = inp.look === 'station';
    /* 2026-12-24 (guardians order §6, the mood): long soft shadows away from the low sun, a little cool (`m3Kit.shadowOf`). */
    const shadow: Rgb = shadowTone(pal);
    const sun = shadowOf(pal), longOf = (h: number, r: number): number => (stationLook ? 0 : Math.min(h * sun.perH, r * 9));
    for (const t of inp.towers) {
      const foot = groundAt(model, t.x, t.y, amp);
      /* 2026-12-24 (GUARDIANS-ORDER §5): a tower whose guardian gave way sinks a little. */
      const h = anim.heightAt(t.id, now) * (1 - (f.guardians?.frame.sink.get(t.id) ?? 0));
      const c = glide.to(`t:${t.id}`, [t.colour[0], t.colour[1], t.colour[2], t.wash, t.dim ? 1 : 0, (inp.level > 0 || t.attackable || t.conquered) && (stationLook || !t.dim) ? 1 : 0], now, gliding);
      const still = c[0] === t.colour[0] && c[1] === t.colour[1] && c[2] === t.colour[2] && c[3] === t.wash;
      tds.push({ t: still ? t : { ...t, colour: [c[0]!, c[1]!, c[2]!], wash: c[3]! }, foot, h, flag: t.small === true || !anim.settled(t.id, now) ? 0 : anim.flagAt(t.id, now), dimK: c[4], ringK: c[5] });
      if (h > 1.5) blobList.push({ x: t.x, y: t.y, foot, r: t.r * (stationLook ? 1.6 : 1.3), colour: shadow, a: 0.3, halo: false, long: longOf(h, t.r) });
      const ha = g1(`c:${t.id}`, t.id === inp.chosen ? 1 : 0), ga = t.id === inp.goal ? 1 - ha : 0;
      if (ha > 0.01) blobList.push({ x: t.x, y: t.y, foot, r: t.r * (1.5 + 0.5 * ha), colour: pal.lit, a: 0.95 * ha, halo: true });
      if (ga > 0.01) blobList.push({ x: t.x, y: t.y, foot, r: t.r * 2, colour: pal.star, a: 0.85 * ga, halo: true });
      /* 2026-12-24 (the mood: light small and warm, nothing flashes): the halo of what changed breathes slowly and softly (was |sin| at ~2 Hz). */
      /* MOTION-ORDER §1.6 — steady (a breathing halo was a loop). */
      if (f.highlight?.has(t.id) === true) blobList.push({ x: t.x, y: t.y, foot, r: t.r * 2.2, colour: pal.lit, a: 0.7, halo: true });
    }
    /* Round 3 part B: the station draws its own towers (glass prisms, state by light). */
    const station = stationLook;
    towers.update(tds, pal, inp.level, { eye: f.cam.eye, pxK, viewProj: f.cam.viewProj }, station ? { roles: inp.roles, pulse: f.motion === 'full' } : null, station || f.guardians == null || f.guardians.frame.nFigures === 0 ? null : carryOf(f.guardians));
    towers.bands(f.detail.contours > 0 ? 1 : 0.4);

    /* 2026-12-22 (order C.8) — the laboratories: ONE house for all of them, wherever they stand (free, on a hub's ring, in the
       station), at the stage the learner has rebuilt (the animation builds new stages one after the other). No defenders. */
    const rds: RuinDraw[] = [];
    const figs: FigureDraw[] = [];
    for (const l of inp.labs) {
      const foot = groundAt(model, l.x, l.y, amp);
      rds.push({ l, foot, dimK: g1(`l:${l.id}`, l.dim ? 1 : 0), stage: anim.labStageAt(l.id, now) });
      /* 2026-12-23 (owner: no plate, the grass visible): only a soft contact shadow round the house, about a tower's (1.6 × its radius). */
      blobList.push({ x: l.x, y: l.y, foot, r: labSize(l).half * 0.85, colour: shadow, a: 0.3, halo: false, long: longOf(labSize(l).half * 1.1, labSize(l).half) });
    }
    ruins.update(rds, pal);
    /* Buildings on a hub's ring (and the station's gates and signs) are satellites; Start, huts and the rest as before. */
    const sats: SatDraw[] = [];
    buildings.update(inp.buildings.flatMap((b) => {
      const foot = groundAt(model, b.x, b.y, amp), dimK = g1(`b:${b.kind}:${b.id}`, b.dim ? 1 : 0);
      blobList.push({ x: b.x, y: b.y, foot, r: buildingSize(b).half * 1.3, colour: shadow, a: 0.3, halo: false, long: longOf(buildingSize(b).half * 1.4, buildingSize(b).half) });
      if (b.hub !== undefined || (station && (b.kind === 'story' || b.kind === 'lesson'))) { sats.push({ b, foot, dimK }); return []; }
      return [{ b, foot, dimK }];
    }), pal);
    /* Point 7: the gems turn slowly (still with reduced motion). */
    const looks = inp.hubs.map((h): HubDraw => {
      /* The gem going down keeps the colour it had: it is mixed back into the quiet one. */
      if (h.gem !== undefined) gems.set(h.key, h.gem);
      const w = hubLook(h, gems.get(h.key) ?? inp.roles.choice), v = glide.to(`h:${h.key}`, [w.quiet, w.sel, w.up, w.size, w.rise, ...w.gem], now, gliding);
      return { h, foot: groundAt(model, h.x, h.y, amp), look: { quiet: v[0]!, sel: v[1]!, up: v[2]!, size: v[3]!, rise: v[4]!, gem: [v[5]!, v[6]!, v[7]!] } };
    });
    /* MOTION-ORDER §1.6 — the gems stand still (a turning gem was a loop). */
    hubKit.update(looks, sats, (x, y) => groundAt(model, x, y, amp), pal, inp.roles, station, 0, (k, s) => basins3D.water(k, s, now, f.motion));

    /* Helpers walking to the chosen tower. */
    /* Round 3 part B: the station's learner and helpers (no figures there). */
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
        const list = anim.figuresAt(now).filter((w) => !w.home);
        const R = g.r * 1.9, n = Math.max(1, list.length), turn = moving ? now / 1000 * 0.35 : 0;
        const gf = groundAt(model, g.x, g.y, amp);
        orbit = { x: g.x, y: g.y, foot: gf, r: R };
        list.forEach((w, i) => { const a = turn + (i * 2 * Math.PI) / n; orbs.push({ x: g.x + Math.cos(a) * R, y: g.y + Math.sin(a) * R, foot: gf, state: w.fig.state, here: Math.min(1, Math.max(0.2, ease((now - w.born) / WALK_MS))) }); });
      }
      /* MOTION-ORDER §1.6 — the station's pulses and orbs stand (no loop). */
      stationKit.update({ chosen, pulses, orbit, orbs, R: inp.roles, t: 0, moving });
    } else stationKit.update({ chosen: null, pulses: [], orbit: null, orbs: [], R: inp.roles, t: 0, moving: false });
    const men = station ? [] : anim.figuresAt(now);
    /* 2026-12-27 — the guardians' wall, too (`m3GuardianFrame.walls`). */
    wallKit.update([...men.flatMap((w) => w.walls), ...(station ? [] : f.guardians?.frame.walls ?? [])], (x, y) => groundAt(model, x, y, amp), pal);
    if (!station) {
      for (const w of men) {
        /* Point 8: the feet step while he walks (standing while he waits and at the foot). */
        figs.push({ x: w.x, y: w.y, foot: groundAt(model, w.x, w.y, amp), yaw: w.yaw, state: w.fig.state, here: w.here, defender: false, scale: WALKER_H / FIGURE_H, step: f.motion === 'full' && w.moving ? (now / 360) % 1 : -1 });
      }
    }
    /* Point 9: the story walkers (taller, in the story's colour) — at EVERY zoom: the small figures' detail level is off in the
       overview, and there only his arrow was left (2026-12-19). */
    if (!station) {
      const wScale = walkerHeight(pxK * Math.max(1, f.focus?.dist ?? 1), tier) / FIGURE_H;
      for (const sw of walkersShown(inp.walkers, tier)) {
        const p = walkerAt(sw, now, f.motion, f.walk);
        figs.push({ x: p.x, y: p.y, foot: groundAt(model, p.x, p.y, amp), yaw: p.yaw, state: 'full', here: 1, defender: false, step: p.step, scale: wScale, colour: walkerColour(f.near?.get(sw.key)?.over === true, f.near?.get(sw.key)?.ms ?? null, f.motion, sw.waits !== undefined) });
      }
    }
    figures.update(figs, pal);
    const gd = station ? null : f.guardians ?? null;
    if (gd !== null && gd.frame.nFigures > 0) guardKit.update(gd.frame, gd.height, gd.colours); else guardKit.clear();
    if (gd !== null && gd.frame.nFlowers > 0) flowerKit.update(gd.frame, (x, y) => groundAt(model, x, y, amp)); else flowerKit.clear();
    blobs.update(blobList, sun);

    /* Trees: rebuilt when the model, the relief or the share changes; r8 Part 4: never more than 1 300 (phone 900) — the budget. */
    const treeShare = station ? 0 : Math.min(f.detail.trees, (tier === 'phone' ? 900 : 1300) / Math.max(1, model.trees.length));
    if (modelChanged || fineChanged || Math.abs(amp - lastAmp) > 0.01) {
      step('trees', () => { treeList = model.trees.map((t) => ({ x: t[0], y: t[1], foot: groundAt(model, t[0], t[1], amp), size: t[2] })); trees.update(treeList, treeShare, pal, true); });
    } else trees.update(treeList, treeShare, pal);
    lastAmp = amp;
    lastModel = model;

    renderer.render(scene, camera);
    lastMs = performance.now() - start;
  };

  return {
    ready,
    frame,
    again() {
      const gl = renderer.getContext(), from = performance.now();
      renderer.render(scene, camera);
      /* Asking for a pixel waits until the graphics chip has finished the picture. */
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      return performance.now() - from;
    },
    verify() {
      const gl = renderer.getContext();
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      const px = new Uint8Array(4);
      const bgB = bgRgb;
      const seen = new Set<string>();
      let painted = 0, samples = 0, middle = '';
      const wrong = gl.getError();
      for (let j = 1; j <= 5; j += 1) for (let i = 1; i <= 5; i += 1) {
        gl.readPixels(Math.floor((W * i) / 6), Math.floor((H * j) / 6), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        samples += 1;
        if (Math.abs(px[0]! - bgB[0]!) + Math.abs(px[1]! - bgB[1]!) + Math.abs(px[2]! - bgB[2]!) > 6) painted += 1;
        if (i === 3 && j === 3) middle = `${px[0]!} ${px[1]!} ${px[2]!} ${px[3]!}`;
        seen.add(`${px[0]! >> 3},${px[1]! >> 3},${px[2]! >> 3}`);
      }
      return { samples, painted, distinct: seen.size, facts: `rgba=${middle} gl=${wrong} px=${W}x${H}/${gl.getParameter(gl.MAX_TEXTURE_SIZE) as number}` };
    },
    info() {
      const r = renderer.info.render, tw = towers.drawn();
      return {
        calls: r.calls, triangles: r.triangles, programs: renderer.info.programs?.length ?? 0, ms: lastMs, trees: trees.count(), tiles: ground.tiles(),
        samples: samplesOf(), fine: lastModel?.terrain.fine != null, fineBorders: ground.fineBorderField() !== null,
        banners: tw.banners, stars: tw.stars, starsOpen: tw.open, bannerPx: Number.isFinite(tw.minPx) ? Math.round(tw.minPx * 10) / 10 : null, bannerIds: tw.ids
      };
    },
    failed: () => shaderError,
    lost: () => { try { return renderer.getContext().isContextLost(); } catch { return true; } },
    dispose() {
      if (disposed) return;
      disposed = true;
      canvas.removeEventListener('webglcontextlost', lost);
      ground.dispose(); ribbons.dispose(); comeSet.dispose(); goneSet.dispose(); olSets[0].dispose(); olSets[1].dispose(); blobs.dispose(); towers.dispose(); ruins.dispose(); buildings.dispose(); trees.dispose(); figures.dispose(); guardKit.dispose(); flowerKit.dispose(); wallKit.dispose(); hubKit.dispose(); stationKit.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
