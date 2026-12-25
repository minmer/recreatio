/**
 * 2026-12-18 (r7, Part F) — THE GROUND of the 3D map (lazy chunk): terrain tiles (one draw call each, frustum-culled, rebuilt only
 * per layout hash / relief key), the region textures (leaf ids, border distances, the tint palette per input), the sea, the draped
 * ribbons (one draw call for all) and the contact shadows/halos.
 * r8 Part 4: close up a finer terrain patch (its own mesh and height texture; the coarse tiles under it hidden) and a finer region
 * raster (leaf ids + border distances) around the camera's target; the border and shore textures with mipmaps + anisotropy.
 */

import { grassColour, GRASS_PX, grassTile } from '../m3Grass';
import { GLOW_R, LOSING, OWN_CHOSEN, oklab, ownUniforms, PATH_W, pathLook, SAND_GAP, type OwnLook } from '../m3Own';
import { oklch } from '../../wmColors';
import {
  BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, DoubleSide, Float32BufferAttribute, Group, InstancedBufferAttribute, LinearFilter,
  LinearMipmapLinearFilter, RepeatWrapping, Matrix4, Mesh, NearestFilter, PlaneGeometry, RGBAFormat, FloatType, ShaderMaterial, UnsignedByteType, Box3, Vector3, Sphere, InstancedMesh,
  type Object3D
} from 'three';
import type { M3Palette, M3Ribbon, Rgb } from '../m3Types';
import { terrainTiles, tileQuads, type RegionRaster, type Terrain } from '../m3Terrain';
import type { M3Model } from '../m3Model';
import { type LightUniforms, mixRgb, rgb01 } from './m3Kit';
import { BLOB_FS, BLOB_VS, RIBBON_FS, RIBBON_VS, SEA_FS, SEA_VS, TERRAIN_FS, TERRAIN_VS } from './m3Shaders';

/** A data texture; `aniso` > 0: linear with mipmaps and anisotropic filtering (r8 Part 4 — no shimmer far away, sharp at grazing angles). */
const tex = (data: Uint8Array, w: number, h: number, linear: boolean, aniso = 0): DataTexture => {
  const t = new DataTexture(data, w, h, RGBAFormat, UnsignedByteType);
  t.magFilter = linear ? LinearFilter : NearestFilter;
  t.minFilter = linear ? (aniso > 0 ? LinearMipmapLinearFilter : LinearFilter) : NearestFilter;
  t.wrapS = ClampToEdgeWrapping; t.wrapT = ClampToEdgeWrapping;
  t.generateMipmaps = linear && aniso > 0;
  if (aniso > 0) t.anisotropy = aniso;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
};

/* -- Terrain -------------------------------------------------------------------------------------------------------------------------- */

/** r8 Part 3 — the heightfield on the GPU (`GROUND_H`): base with pads, hills, massif per grid vertex (RGBA32F, nearest), grid origin and step. */
export interface HeightUniforms {
  readonly uHeight: { value: DataTexture | null }; readonly uHGrid: { value: number[] }; readonly uHN: { value: number[] };
  /** r8 Part 4: the finer patch's heights (its grid, size and box; an empty box: none). */
  readonly uHeightF: { value: DataTexture | null }; readonly uHGridF: { value: number[] }; readonly uHNF: { value: number[] }; readonly uHFBox: { value: number[] };
}

/** The heightfield of a terrain as an RGBA32F texture (base with pads, hills, massif), nearest. */
function heightTex(T: Terrain): DataTexture {
  const hd = new Float32Array(T.nx * T.ny * 4);
  for (let k = 0; k < T.nx * T.ny; k += 1) { hd[k * 4] = T.base[k]!; hd[k * 4 + 1] = T.relief[k]!; hd[k * 4 + 2] = T.massif[k]!; }
  const ht = new DataTexture(hd, T.nx, T.ny, RGBAFormat, FloatType);
  ht.magFilter = NearestFilter; ht.minFilter = NearestFilter; ht.generateMipmaps = false; ht.flipY = false; ht.needsUpdate = true;
  return ht;
}

/** One mesh over the vertex range of a terrain (one draw call; bounds with the highest relief any level gives). */
function tileMesh(T: Terrain, tl: { readonly i0: number; readonly j0: number; readonly i1: number; readonly j1: number }, ampMax: number, mat: ShaderMaterial): Mesh {
  const w = tl.i1 - tl.i0 + 1, h = tl.j1 - tl.j0 + 1;
  const pos = new Float32Array(w * h * 3), rel = new Float32Array(w * h), mas = new Float32Array(w * h), ao = new Float32Array(w * h), dep = new Float32Array(w * h), wid = new Float32Array(w * h), grad = new Float32Array(w * h * 4), gradM = new Float32Array(w * h * 2);
  let hi = -Infinity, lo = Infinity, rmax = 0;
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
    const k = (tl.j0 + j) * T.nx + (tl.i0 + i), o = j * w + i;
    const x = T.x0 + (tl.i0 + i) * T.step, y = T.y0 + (tl.j0 + j) * T.step;
    pos[o * 3] = x; pos[o * 3 + 1] = T.base[k]!; pos[o * 3 + 2] = -y;
    rel[o] = T.relief[k]!; mas[o] = T.massif[k]!; ao[o] = T.ao[k]!; dep[o] = T.depth[k]!; wid[o] = T.wide?.[k] ?? T.margin ?? 0;
    grad.set([T.grad[k * 6]!, T.grad[k * 6 + 1]!, T.grad[k * 6 + 2]!, T.grad[k * 6 + 3]!], o * 4);
    gradM.set([T.grad[k * 6 + 4]!, T.grad[k * 6 + 5]!], o * 2);
    hi = Math.max(hi, T.base[k]!); lo = Math.min(lo, T.base[k]!); rmax = Math.max(rmax, T.relief[k]! + T.massif[k]!);
  }
  const idx = new (w * h > 65535 ? Uint32Array : Uint16Array)((w - 1) * (h - 1) * 6);
  let n = 0;
  for (let j = 0; j + 1 < h; j += 1) for (let i = 0; i + 1 < w; i += 1) {
    const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
    idx[n++] = a; idx[n++] = b; idx[n++] = c;
    idx[n++] = b; idx[n++] = d; idx[n++] = c;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aRel', new BufferAttribute(rel, 1));
  g.setAttribute('aMas', new BufferAttribute(mas, 1));
  g.setAttribute('aGradM', new BufferAttribute(gradM, 2));
  g.setAttribute('aAo', new BufferAttribute(ao, 1));
  g.setAttribute('aDepth', new BufferAttribute(dep, 1));
  g.setAttribute('aWide', new BufferAttribute(wid, 1));
  g.setAttribute('aGrad', new BufferAttribute(grad, 4));
  g.setIndex(new BufferAttribute(idx, 1));
  const x0 = T.x0 + tl.i0 * T.step, x1 = T.x0 + tl.i1 * T.step, y0 = T.y0 + tl.j0 * T.step, y1 = T.y0 + tl.j1 * T.step;
  g.boundingBox = new Box3(new Vector3(x0, lo, -y1), new Vector3(x1, hi + rmax * ampMax, -y0));
  g.boundingSphere = g.boundingBox.getBoundingSphere(new Sphere());
  const mesh = new Mesh(g, mat);
  mesh.matrixAutoUpdate = false;
  return mesh;
}

export function createGround(parent: Object3D, U: LightUniforms, aniso = 0) {
  const hU: HeightUniforms = {
    uHeight: { value: null }, uHGrid: { value: [0, 0, 1] }, uHN: { value: [2, 2] },
    uHeightF: { value: null }, uHGridF: { value: [0, 0, 1] }, uHNF: { value: [2, 2] }, uHFBox: { value: [1, 1, 0, 0] }
  };
  const group = new Group();
  group.matrixAutoUpdate = false;
  parent.add(group);
  const tU = {
    uIds: { value: null as DataTexture | null }, uBorders: { value: null as DataTexture | null }, uPal: { value: null as DataTexture | null },
    uRaster: { value: [0, 0, 1, 1] }, uRasterN: { value: [1, 1] }, uReach: { value: 18 }, uLand: { value: [0.5, 0.6, 0.4] }, uSand: { value: [0.9, 0.85, 0.7] },
    uBorderTop: { value: [0.2, 0.2, 0.2] }, uBorderSub: { value: [0.3, 0.3, 0.3] }, uSubK: { value: 1 }, uContourK: { value: 1 }, uContourStep: { value: 3 },
    uBeach: { value: 14 }, uRock: { value: [0.45, 0.4, 0.35] }, uHill: { value: 0.9 }, uAoK: { value: 1 },
    uBordersF: { value: null as DataTexture | null }, uIdsF: { value: null as DataTexture | null }, uRasterF: { value: [0, 0, 0, 0] }, uRasterNF: { value: [1, 1] }, uReachF: { value: 4 },
    /* r9: the focused region's reveal — its centre and reach (x, y, R), progress 0 … 1 (1: done), the scan's colour. */
    uRevealC: { value: [0, 0, 1] }, uRevealK: { value: 1 }, uScan: { value: [1, 1, 1] },
    /* 2026-12-19 (map round 4): ownership — the frontier/plot texture, where the palette's ownership rows start, the role colours. */
    uOwn: { value: null as DataTexture | null }, uOwnOn: { value: 0 }, uOwnReach: { value: 18 }, uMetaRow: { value: 0 }, uHoverRow: { value: 1 },
    /* 2026-12-19 (owner, evening): how ownership shows (`m3Own.ts`). */
    uOwnNot: { value: ownUniforms(OWN_CHOSEN).not }, uOwnMine: { value: ownUniforms(OWN_CHOSEN).mine }, uGlowPx: { value: OWN_CHOSEN.glowPx }, uPlayer: { value: ownUniforms(OWN_CHOSEN).player }, uLose: { value: [LOSING[0] / 255, LOSING[1] / 255, LOSING[2] / 255] }, uAttn: { value: [0.95, 0.64, 0.23] },
    uKnow: { value: [0.18, 0.84, 0.92] }, uFieldK: { value: 0 }, uPulse: { value: 1 },
    /* Round 3 part B: the station look — on, the lattice's circumradius and colour. */
    uStation: { value: 0 }, uLatR: { value: 112 }, uLatCol: { value: [0.07, 0.1, 0.16] },
    /* Feedback 2026-12-19 (point 10): the coastal margin's width (land depth below it: plain shore). */
    uMargin: { value: 0 },
    /* 2026-12-20: the grass (`m3Grass`) — its blades and the plain ground's green. */
    uGrass: { value: null as DataTexture | null }, uGrassC: { value: [0.44, 0.6, 0.29] },
    /* 2026-12-24 (order §3, §7): the ring round the thing whose box is open, the glow at the next step (w: on), their colours. */
    uMark: { value: [0, 0, 0, 0] }, uNext: { value: [0, 0, 0, 0] }, uRingC: { value: [1, 1, 1] }, uRingK: { value: [0, 0, 0] }, uGlowC: { value: [1, 0.95, 0.7] }
  };
  {
    const gt = tex(grassTile(), GRASS_PX, GRASS_PX, true, Math.max(1, aniso));
    gt.wrapS = RepeatWrapping; gt.wrapT = RepeatWrapping;
    tU.uGrass.value = gt;
  }
  const terrainMat = new ShaderMaterial({ vertexShader: TERRAIN_VS, fragmentShader: TERRAIN_FS, uniforms: { ...U, ...tU } });
  /*
   * 2026-12-24 — the tiles come with the first model, after the renderer compiled its programs (`compileAsync`): the terrain's program
   * (the largest) then compiled inside the first frame, on the main thread. An empty, hidden mesh with the same material makes it one
   * of the programs compiled beforehand (never drawn).
   */
  const terrainSeed = new Mesh(new BufferGeometry(), terrainMat);
  terrainSeed.visible = false;
  terrainSeed.matrixAutoUpdate = false;
  group.add(terrainSeed);
  let tiles: { mesh: Mesh; i0: number; j0: number; i1: number; j1: number }[] = [];
  let tileKey: object | null = null;
  let fineMesh: Mesh | null = null, fineKey: object | null = null;
  let fineBorderKey: object | null = null;

  const sU = { uShore: { value: null as DataTexture | null }, uShoreBox: { value: [0, 0, 1, 1] }, uWater: { value: [0.3, 0.5, 0.7] }, uSand: tU.uSand, uRipple: { value: 0 }, uBeach: tU.uBeach, uStation: tU.uStation, uCoast: { value: [0.2, 0.25, 0.3] } };
  const seaMat = new ShaderMaterial({ vertexShader: SEA_VS, fragmentShader: SEA_FS, uniforms: { ...U, ...sU } });
  const sea = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), seaMat);
  sea.frustumCulled = false;
  sea.matrixAutoUpdate = false;
  group.add(sea);
  let rasterKey: object | null = null, shoreKey: object | null = null, ownKey: object | null = null;
  let palData = new Uint8Array(4);
  /* 2026-12-19: the tint fade — from (on screen when the input changed), to (this input), shown (this frame) and its k. */
  let palFrom: Uint8Array | null = null, palTo: Uint8Array | null = null, palShown: Uint8Array | null = null, palK = -1, palTintBytes = 0;
  /* 2026-12-19 (owner, evening): the hovered region — per palette entry its hover weight (0–255, its own rows), the entries under each region. */
  let hoverW = new Uint8Array(0), hoverAt = 0, hoverSig = '';
  let entriesOf = new Map<string, number[]>();

  const setTiles = (m: M3Model) => {
    if (tileKey === m.terrain) return;
    tileKey = m.terrain;
    fineKey = null;
    for (const t of tiles) { group.remove(t.mesh); t.mesh.geometry.dispose(); }
    const T = m.terrain;
    /* The heightfield texture (ribbons and shadows drape on it). */
    hU.uHeight.value?.dispose();
    hU.uHeight.value = heightTex(T);
    hU.uHGrid.value = [T.x0, T.y0, T.step];
    hU.uHN.value = [T.nx, T.ny];
    const ampMax = m.input.relief?.ampMax ?? 200;
    const q = tileQuads(T);
    tiles = terrainTiles(T, q).map((tl) => {
      const mesh = tileMesh(T, tl, ampMax, terrainMat);
      group.add(mesh);
      return { mesh, ...tl };
    });
  };

  /** r8 Part 4: the finer patch near the camera — its mesh and heights in, the coarse tiles under it out (and back when it goes). */
  const setFine = (m: M3Model) => {
    const F = m.terrain.fine;
    if (fineKey === (F ?? m.terrain) && fineMesh !== null === (F !== null)) return;
    fineKey = F ?? m.terrain;
    if (fineMesh !== null) { group.remove(fineMesh); fineMesh.geometry.dispose(); fineMesh = null; }
    hU.uHeightF.value?.dispose(); hU.uHeightF.value = null;
    if (F === null) {
      hU.uHFBox.value = [1, 1, 0, 0];
      for (const t of tiles) t.mesh.visible = true;
      return;
    }
    const T = F.t;
    hU.uHeightF.value = heightTex(T);
    hU.uHGridF.value = [T.x0, T.y0, T.step];
    hU.uHNF.value = [T.nx, T.ny];
    hU.uHFBox.value = [F.box[0], F.box[1], F.box[2], F.box[3]];
    fineMesh = tileMesh(T, { i0: 0, j0: 0, i1: T.nx - 1, j1: T.ny - 1 }, m.input.relief?.ampMax ?? 200, terrainMat);
    group.add(fineMesh);
    for (const t of tiles) t.mesh.visible = !(t.i0 >= F.i0 && t.i1 <= F.i1 && t.j0 >= F.j0 && t.j1 <= F.j1);
  };

  const setRaster = (m: M3Model) => {
    const R = m.raster;
    const newRaster = rasterKey !== R;
    if (rasterKey !== R) {
      rasterKey = R;
      tU.uIds.value?.dispose(); tU.uBorders.value?.dispose();
      tU.uIds.value = tex(R.ids, R.w, R.h, false);
      tU.uBorders.value = tex(R.borders, R.w, R.h, true, aniso);
      tU.uRaster.value = [R.x0, R.y0, R.w * R.texel, R.h * R.texel];
      tU.uRasterN.value = [R.w, R.h];
      tU.uReach.value = R.reach;
    }
    /* 2026-12-19 (map round 4): the ownership texture (rebuilt by the model only when which fields are mine changes). */
    if (ownKey !== m.own) {
      ownKey = m.own;
      tU.uOwn.value?.dispose(); tU.uOwn.value = null;
      if (m.own !== null) { /* No mipmaps: averaged distances far away (grazing angles) would read as a frontier everywhere. */
        tU.uOwn.value = tex(m.own.data, m.own.w, m.own.h, true); tU.uOwnReach.value = m.own.reach; }
    }
    /* The tints per input (dim, focus, conquest); round 4: one entry per field (its region's tint), then the ownership rows. */
    const n = R.leaves.length;
    const rows = Math.max(1, Math.ceil(n / 256));
    const own = m.own !== null && R.fields !== undefined ? m.input.own : undefined;
    const total = own === undefined ? rows * 2 : rows * 3;
    if (palData.length !== 256 * total * 4) palData = new Uint8Array(256 * total * 4);
    const byKey = new Map(m.input.regions.map((r) => [r.key, r] as const));
    /* 2026-12-20 (owner: "it blinks white before the grass"): plain ground stands in the palette as the GRASS itself, so a region fades
       straight into it — before, it faded to the pale land colour and only the last step turned that into grass. */
    const land = m.input.palette.land, plain = m.input.look === 'station' ? land : grassColour(land, m.input.palette.dark);
    const isLand = (c: Rgb) => c[0] === land[0] && c[1] === land[1] && c[2] === land[2];
    for (let k = 1; k < n; k += 1) {
      const r = byKey.get(R.fields !== undefined ? R.fields.region[k]! : R.leaves[k]!);
      const c = r === undefined || isLand(r.tint) ? plain : r.tint;
      /* r9: alpha flags a leaf inside the focused region (its sub-borders stronger, the reveal runs over it). */
      palData.set([Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), r?.inFocus === true ? 255 : 0], k * 4);
      if (own !== undefined) {
        /* Owned · plot (√share: the plot's area grows with the share) · contested · lost. */
        const st = own.state[k - 1], sh = own.share[k - 1] ?? 0;
        const mine = st === 'held' || st === 'contested';
        palData.set([mine ? 255 : 0, mine ? 255 : Math.round(Math.sqrt(Math.max(0, Math.min(1, sh))) * 255), st === 'contested' ? 255 : 0, st === 'lost' ? 255 : 0], (rows * 256 + k) * 4);
      }
    }
    tU.uOwnOn.value = own === undefined ? 0 : 1;
    tU.uMetaRow.value = rows;
    tU.uHoverRow.value = own === undefined ? rows : rows * 2;
    hoverAt = (own === undefined ? rows : rows * 2) * 256 * 4;
    palTintBytes = rows * 256 * 4;
    /* The entries under every region (a hovered region of any level lights all its fields). */
    {
      const parentOf = new Map(m.input.regions.map((r) => [r.key, r.parent] as const));
      entriesOf = new Map();
      for (let k = 1; k < n; k += 1) {
        for (let key: string | null | undefined = R.fields !== undefined ? R.fields.region[k] : R.leaves[k], g = 0; key != null && g < 16; key = parentOf.get(key), g += 1) {
          const l = entriesOf.get(key); if (l === undefined) entriesOf.set(key, [k]); else l.push(k);
        }
      }
      hoverW = new Uint8Array(n); hoverSig = '';
    }
    /* The fade starts from what is on screen now (also mid-way through an earlier one); a new raster starts at once. */
    palFrom = palShown !== null && palShown.length === palData.length && !newRaster ? palShown.slice() : palData.slice();
    palTo = palData.slice();
    palK = -1;
    showPal(1);
  };
  /** The tints between the previous input (k = 0) and this one (k = 1); the focus flag (alpha) follows the new input at once. */
  const showPal = (k: number) => {
    if (palTo === null || palFrom === null || (k === palK && palShown !== null)) return;
    palK = k;
    if (palShown === null || palShown.length !== palTo.length) palShown = new Uint8Array(palTo.length);
    /* The focus flag (a tint entry's alpha) follows at once; the ownership rows fade with the tints (no instant switch). */
    for (let i = 0; i < palTo.length; i += 1) palShown[i] = (i & 3) === 3 && i < palTintBytes ? palTo[i]! : Math.round(palFrom[i]! + (palTo[i]! - palFrom[i]!) * k);
    for (let e = 0; e < hoverW.length; e += 1) palShown[hoverAt + e * 4] = hoverW[e]!;
    const rows = palTo.length / 1024;
    const old = tU.uPal.value;
    if (old !== null && old.image.width === 256 && old.image.height === rows) { (old.image.data as Uint8Array).set(palShown); old.needsUpdate = true; }
    else { old?.dispose(); tU.uPal.value = tex(palShown.slice(), 256, rows, false); }
  };

  const setShore = (m: M3Model) => {
    if (shoreKey === m.shore) return;
    shoreKey = m.shore;
    sU.uShore.value?.dispose();
    sU.uShore.value = tex(m.shore.data, m.shore.w, m.shore.h, true, aniso);
    const b = m.shore.box;
    sU.uShoreBox.value = [b[0], b[1], b[2] - b[0], b[3] - b[1]];
    /* The sea: far beyond the island (fog melts its edge into the sky). */
    const cx = (m.input.box[0] + m.input.box[2]) / 2, cy = (m.input.box[1] + m.input.box[3]) / 2, S = m.span * 14;
    sea.matrix.makeScale(S, 1, S).premultiply(new Matrix4().makeTranslation(cx, 0, -cy));
    sea.matrixWorldNeedsUpdate = true;
  };

  return {
    group,
    update(m: M3Model, pal: M3Palette, ink: Rgb): void {
      setTiles(m); setFine(m); setRaster(m); setShore(m);
      tU.uLand.value = rgb01(pal.land); tU.uSand.value = rgb01(pal.sand);
      tU.uRock.value = rgb01(mixRgb(mixRgb(pal.land, pal.floor, 0.5), pal.trunk, 0.35)); tU.uHill.value = pal.dark ? 0.5 : 0.6;
      tU.uGrassC.value = rgb01(grassColour(pal.land, pal.dark));
      /* 2026-12-24 (order §5): the borders a cool slate line on every ground (was the ink mixed into the land: grey, stone-like by night). */
      const look = pathLook(pal.dark);
      void ink;
      tU.uBorderTop.value = rgb01(look.border); tU.uBorderSub.value = rgb01(look.borderSub);
      tU.uRingC.value = rgb01(look.ring); tU.uRingK.value = rgb01(look.ringCasing); tU.uGlowC.value = rgb01(look.glow);
      const mk = m.input.mark, nx = m.input.next;
      tU.uMark.value = mk === undefined ? [0, 0, 0, 0] : [mk.x, mk.y, Math.max(1, mk.r), 1];
      tU.uNext.value = nx === undefined ? [0, 0, 0, 0] : [nx.x, nx.y, GLOW_R, 1];
      tU.uBeach.value = m.input.beach;
      tU.uMargin.value = m.terrain.margin ?? 0;
      sU.uWater.value = rgb01(pal.water);
      /* Round 3 part B: the station — no sand, rock or strong hillshade; borders and contours in the structure roles, the lattice. */
      const st = m.input.look === 'station', R = m.input.roles;
      tU.uStation.value = st ? 1 : 0;
      if (st) {
        tU.uRock.value = rgb01(pal.land); tU.uSand.value = rgb01(pal.land); tU.uHill.value = 0.18;
        tU.uBorderTop.value = rgb01(mixRgb(R.chain, pal.ink, 0.12)); tU.uBorderSub.value = rgb01(R.structure);
        tU.uLatR.value = m.input.lattice ?? 112; tU.uLatCol.value = rgb01(R.lattice); sU.uCoast.value = rgb01(R.chain);
      }
    },
    /** Per frame: deeper borders and contour lines by zoom, the contour step (from the reference amplitude), ripples on/off. */
    /** 2026-12-19 (map round 4): field borders (0 far … 1 among the towers) and whether contested fields pulse (reduced motion: no). */
    owners(fieldK: number, pulse: boolean, attention: Rgb, knowledge: Rgb): void { tU.uFieldK.value = fieldK; tU.uPulse.value = pulse ? 1 : 0; tU.uAttn.value = rgb01(attention); tU.uKnow.value = rgb01(knowledge); },
    frame(subK: number, contourK: number, amp: number, ripple: number, ampRef = amp): void {
      /* A fixed height interval (the region levels' amplitude / 7): the lines bunch on slopes and spread on plateaus at every level. */
      tU.uSubK.value = subK; tU.uContourK.value = contourK; tU.uContourStep.value = Math.max(1.5, (ampRef > 0 ? ampRef : amp) / 7); sU.uRipple.value = ripple;
      /* The baked light belongs to the whole relief: it fades with the hills (the island shows the massif, not a dome per tower). */
      tU.uAoK.value = ampRef > 0 ? Math.min(1, Math.max(0.25, amp / ampRef)) : 1;
    },
    /** r9: the reveal of a newly focused region (centre, reach, progress 0 … 1) and the colour of its scan line. */
    /** 2026-12-19: the region tints this frame (0 … 1 from the previous focus to the current one). */
    tint(k: number): void { showPal(k); },
    /** 2026-12-19 (owner, evening): the ownership look (the chosen one; the study harness sets others through `__m3OwnLook`). */
    ownLook(l: OwnLook): void { const u = ownUniforms(l); tU.uOwnNot.value = u.not; tU.uOwnMine.value = u.mine; tU.uGlowPx.value = u.glowPx; tU.uPlayer.value = u.player; },
    /** 2026-12-19 (owner, evening): the hovered region (and the one fading out), each with its opacity — its fields show more of their hue. */
    hover(now: string | null, nowA: number, was: string | null, wasA: number): void {
      const qa = Math.round(nowA * 20), qw = Math.round(wasA * 20);
      const sig = `${now ?? ''}:${qa}|${was ?? ''}:${qw}`;
      if (sig === hoverSig || palTo === null) return;
      hoverSig = sig;
      hoverW.fill(0);
      for (const [key, a] of [[was, qw / 20], [now, qa / 20]] as const) {
        if (key === null || a <= 0) continue;
        for (const e of entriesOf.get(key) ?? []) hoverW[e] = Math.max(hoverW[e]!, Math.round(a * 255));
      }
      const kk = palK; palK = -2; showPal(kk < 0 ? 1 : kk);
    },
    reveal(r: { readonly x: number; readonly y: number; readonly r: number; readonly k: number }, scan: Rgb): void {
      tU.uRevealC.value = [r.x, r.y, Math.max(1, r.r)]; tU.uRevealK.value = r.k; tU.uScan.value = rgb01(scan);
    },
    tiles(): number { return tiles.filter((t) => t.mesh.visible).length + (fineMesh === null ? 0 : 1); },
    /** The finer patch changed on the terrain (cheap when it did not). */
    syncFine(m: M3Model): void { setFine(m); },
    /** r8 Part 4: the finer region raster close up — leaf ids and border distances (null: none). Same leaves as the island's. */
    fineBorders(b: RegionRaster | null): void {
      if (fineBorderKey === b) return;
      fineBorderKey = b;
      tU.uBordersF.value?.dispose(); tU.uBordersF.value = null; tU.uIdsF.value?.dispose(); tU.uIdsF.value = null;
      if (b === null) { tU.uRasterF.value = [0, 0, 0, 0]; return; }
      tU.uBordersF.value = tex(b.borders, b.w, b.h, true, aniso);
      tU.uIdsF.value = tex(b.ids, b.w, b.h, false);
      tU.uRasterF.value = [b.x0, b.y0, b.w * b.texel, b.h * b.texel];
      tU.uRasterNF.value = [b.w, b.h];
      tU.uReachF.value = b.reach;
    },
    fineBorderField(): RegionRaster | null { return fineBorderKey as RegionRaster | null; },
    hU,
    dispose(): void {
      for (const t of tiles) t.mesh.geometry.dispose();
      fineMesh?.geometry.dispose(); hU.uHeightF.value?.dispose(); tU.uBordersF.value?.dispose(); tU.uIdsF.value?.dispose();
      terrainMat.dispose(); terrainSeed.geometry.dispose(); seaMat.dispose(); sea.geometry.dispose();
      tU.uIds.value?.dispose(); tU.uBorders.value?.dispose(); tU.uPal.value?.dispose(); tU.uOwn.value?.dispose(); sU.uShore.value?.dispose(); hU.uHeight.value?.dispose();
      parent.remove(group);
    }
  };
}

/* -- Ribbons -------------------------------------------------------------------------------------------------------------------------- */

const STYLE = { solid: 0, dash: 1, dot: 2 } as const;
/** 2026-12-24 (order §5): the two path materials in the shader's style slot (paved: stone with a kerb and cobbles; trodden: earth). */
const MATERIAL = { paved: 3, trodden: 4 } as const;

/** Minimum width in px of a ribbon (strong ones stay readable from afar). */
const minPx = (r: M3Ribbon): number => (r.kind === 'focus' ? 1.6 : r.material !== undefined ? Math.max(PATH_W.minPx, r.strength >= 0.9 && r.casing ? 3 : 0) : r.strength >= 0.9 ? 2.6 : 1.3);

/**
 * 2026-12-24 (order §5) — is the ground at a point green (1: plain grass, or a field that is mine) or does it still show a group colour
 * (0)? Read once per vertex when the ribbons are rebuilt (never per frame), from the same raster and tints as the terrain shader.
 */
function greenOf(m: M3Model): (x: number, y: number) => number {
  const R = m.raster, inp = m.input, land = inp.palette.land;
  const byKey = new Map(inp.regions.map((r) => [r.key, r] as const));
  const own = R.fields !== undefined ? inp.own : undefined;
  const green = new Uint8Array(R.leaves.length);
  for (let k = 1; k < R.leaves.length; k += 1) {
    const r = byKey.get(R.fields !== undefined ? R.fields.region[k]! : R.leaves[k]!);
    const plain = r === undefined || (r.tint[0] === land[0] && r.tint[1] === land[1] && r.tint[2] === land[2]);
    const st = own?.state[k - 1];
    green[k] = plain || st === 'held' || st === 'contested' ? 1 : 0;
  }
  return (x, y) => {
    const i = Math.floor((x - R.x0) / R.texel), j = Math.floor((y - R.y0) / R.texel);
    if (i < 0 || j < 0 || i >= R.w || j >= R.h) return 1;
    const o = (j * R.w + i) * 4, leaf = R.ids[o]! + 256 * R.ids[o + 1]!;
    return leaf === 0 ? 1 : green[leaf] ?? 1;
  };
}

/**
 * 2026-12-25 (the sand of the photo, `m3Own.pathLook`) — THE TRODDEN SAND ON THE GROUND UNDER IT: on grass the sand is lighter than the
 * ground; where a region's colour is about as light as the sand itself (a pale or sandy region) the path keeps its hue and chroma and
 * takes the lightness it needs — SAND_GAP below that ground (above it on dark ground). Per vertex, from the same raster and tints as
 * `greenOf`; computed when the ribbons are rebuilt, never per frame.
 */
function sandOf(m: M3Model, sand: Rgb, dark: boolean): (x: number, y: number) => Rgb {
  const R = m.raster, inp = m.input, land = inp.palette.land;
  const byKey = new Map(inp.regions.map((r) => [r.key, r] as const));
  const [sL, sa, sb] = oklab(sand), C = Math.hypot(sa, sb), h = ((Math.atan2(sb, sa) * 180) / Math.PI + 360) % 360;
  const on = (ground: Rgb): Rgb => {
    const gL = oklab(ground)[0];
    if (Math.abs(sL - gL) >= SAND_GAP) return sand;
    return oklch(Math.max(0.3, Math.min(0.9, dark ? gL + SAND_GAP : gL - SAND_GAP)), C, h);
  };
  const plain = on(grassColour(land, dark));
  const at: Rgb[] = [plain];
  for (let k = 1; k < R.leaves.length; k += 1) {
    const r = byKey.get(R.fields !== undefined ? R.fields.region[k]! : R.leaves[k]!);
    at.push(r === undefined || (r.tint[0] === land[0] && r.tint[1] === land[1] && r.tint[2] === land[2]) ? plain : on(r.tint));
  }
  return (x, y) => {
    const i = Math.floor((x - R.x0) / R.texel), j = Math.floor((y - R.y0) / R.texel);
    if (i < 0 || j < 0 || i >= R.w || j >= R.h) return plain;
    const o = (j * R.w + i) * 4, leaf = R.ids[o]! + 256 * R.ids[o + 1]!;
    return at[leaf] ?? plain;
  };
}

export function createRibbons(parent: Object3D, U: LightUniforms, hU: HeightUniforms, fade: { value: number } = { value: 1 }, order = 2) {
  /* 2026-12-19: `fade` — the whole set's opacity (the hover outline fades in and out without a rebuild). */
  const rU = { uPxK: { value: 0.001 }, uFade: fade, uKerb: { value: [0.7, 0.7, 0.7] }, ...hU };
  const mat = new ShaderMaterial({
    vertexShader: RIBBON_VS, fragmentShader: RIBBON_FS, uniforms: { ...U, ...rU }, transparent: true, depthWrite: false,
    /* r9: both faces — a strip's winding follows the direction it was drawn in; with back faces culled half the ways (Start's roads,
       a chosen tower's whole foundation) never reached the screen. */
    side: DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4
  });
  const geo = new BufferGeometry();
  const mesh = new Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = order;
  parent.add(mesh);
  let key: unknown = null;

  return {
    mesh,
    update(m: M3Model, pal: M3Palette): void {
      /* 2026-12-24: the raster and the ownership too — a path steps back where the ground shows group colours (`greenOf`). */
      { const L = pathLook(pal.dark); rU.uKerb.value = [0, 1, 2].map((i) => L.kerb[i]! / Math.max(1, L.paved[i]!)); }
      const sig: unknown[] = [m.input.ribbons, m.terrain, m.raster, m.input.own?.key ?? '', m.input.regions];
      if (Array.isArray(key) && sig.every((v, i) => (key as unknown[])[i] === v)) return;
      key = sig;
      const T = m.terrain;
      /* Every third of a grid cell: the strip's straight pieces stay on the mesh's triangles (both edges drape on the GPU). */
      const step = T.step / 3;
      const pos: number[] = [], side: number[] = [], style: number[] = [], col: number[] = [], along: number[] = [], idx: number[] = [];
      const order = [...m.input.ribbons].sort((a, b) => a.rank - b.rank);
      const casing = mixRgb(pal.surface, pal.floor, 0.3);
      let green: ((x: number, y: number) => number) | null = null;
      let sandAt: ((x: number, y: number) => Rgb) | null = null;
      const sand = pathLook(pal.dark).trodden;
      const strip = (r: M3Ribbon, c: Rgb, width: number, strength: number, sty: number, lift: number, mp: number) => {
        const onTint = r.onTint;
        if (onTint !== undefined && green === null) green = greenOf(m);
        /* The trodden sand itself (not its casing) takes its lightness from the ground under it. */
        const sandy = r.material === 'trodden' && c === r.colour;
        if (sandy && sandAt === null) sandAt = sandOf(m, sand, pal.dark);
        /* Resample the polyline every half grid cell (it follows the terrain). */
        const p = r.points;
        const pts: number[] = [];
        for (let i = 0; i + 3 < p.length; i += 2) {
          const ax = p[i]!, ay = p[i + 1]!, bx = p[i + 2]!, by = p[i + 3]!;
          const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
          for (let s = 0; s < n; s += 1) pts.push(ax + ((bx - ax) * s) / n, ay + ((by - ay) * s) / n);
        }
        if (p.length >= 2) pts.push(p[p.length - 2]!, p[p.length - 1]!);
        const n = pts.length / 2;
        if (n < 2) return;
        let dist = 0;
        for (let i = 0; i < n; i += 1) {
          const x = pts[i * 2]!, y = pts[i * 2 + 1]!;
          if (i > 0) dist += Math.hypot(x - pts[i * 2 - 2]!, y - pts[i * 2 - 1]!);
          /* The side direction: the mean of the neighbouring segments' normals. */
          const px = pts[Math.max(0, i - 1) * 2]!, py = pts[Math.max(0, i - 1) * 2 + 1]!, qx = pts[Math.min(n - 1, i + 1) * 2]!, qy = pts[Math.min(n - 1, i + 1) * 2 + 1]!;
          const L = Math.hypot(qx - px, qy - py) || 1;
          const nx = -(qy - py) / L, ny = (qx - px) / L;
          const base = pos.length / 3;
          for (const sd of [-1, 1]) {
            pos.push(x, lift, -y);
            side.push(nx, ny);
            style.push(sty, width, onTint === undefined || green === null ? strength : strength * (onTint + (1 - onTint) * green(x, y)), sd);
            const cc = sandy ? sandAt!(x, y) : c;
            col.push(cc[0] / 255, cc[1] / 255, cc[2] / 255, mp);
            along.push(dist);
          }
          if (i > 0) idx.push(base - 2, base - 1, base, base - 1, base + 1, base);
        }
      };
      for (const r of order) {
        const lift = 0.6 + r.rank * 0.05;
        /* 2026-12-24: a path's casing is its edge (the chosen path's light one, the shown way's gold); a material lies as strong as said. */
        if (r.casing) strip(r, r.edge ?? casing, r.width + 2.6, 0.9 * Math.max(0.5, r.strength), STYLE.solid, lift - 0.02, minPx(r) + 1.6);
        strip(r, r.colour, r.width, r.material !== undefined ? r.strength : 0.35 + 0.65 * r.strength, r.material !== undefined ? MATERIAL[r.material] : STYLE[r.style], lift, minPx(r));
      }
      geo.dispose();
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(pos, 3));
      g.setAttribute('aSideDir', new Float32BufferAttribute(side, 2));
      g.setAttribute('aStyle', new Float32BufferAttribute(style, 4));
      g.setAttribute('aCol', new Float32BufferAttribute(col, 4));
      g.setAttribute('aAlong', new Float32BufferAttribute(along, 1));
      g.setIndex(idx);
      mesh.geometry.dispose();
      mesh.geometry = g;
      mesh.visible = idx.length > 0;
    },
    /** World units per px per unit of view depth. */
    frame(pxK: number): void { rU.uPxK.value = pxK; },
    dispose(): void { mesh.geometry.dispose(); mat.dispose(); parent.remove(mesh); }
  };
}

/* -- Contact shadows and halos ------------------------------------------------------------------------------------------------------- */

/**
 * A blob on the ground: a round contact shadow, a halo ring (`halo`), or (2026-12-24, guardians order §6, the mood) a LONG SOFT
 * SHADOW — `long` world units beyond the object, away from the low sun (`m3Kit.shadowOf`; `r` its half-width).
 */
export interface BlobDraw { readonly x: number; readonly y: number; readonly foot: number; readonly r: number; readonly colour: Rgb; readonly a: number; readonly halo: boolean; readonly long?: number }

/** A long shadow's placement: local x along the shadow (dx, dy on the ground; half-length r + long / 2), local z across (half-width r). */
export function longShadow(m: Matrix4, b: Pick<BlobDraw, 'x' | 'y' | 'foot' | 'r'>, long: number, dx: number, dy: number): Matrix4 {
  const A = b.r + long / 2, B = b.r, off = A - b.r * 0.85;
  return m.set(dx * A, 0, dy * B, b.x + dx * off, 0, 1, 0, b.foot + 0.12, -dy * A, 0, dx * B, -(b.y + dy * off), 0, 0, 0, 1);
}

export function createBlobs(parent: Object3D, U: LightUniforms, hU: HeightUniforms, segs = 3) {
  /* 3 × 3 pieces: draped on the ground in the vertex shader (18 triangles each). */
  const geo = new PlaneGeometry(2, 2, segs, segs).rotateX(-Math.PI / 2);
  const mat = new ShaderMaterial({ vertexShader: BLOB_VS, fragmentShader: BLOB_FS, uniforms: { uAmp: U.uAmp, uAmpM: U.uAmpM, ...hU }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  let cap = 64;
  let mesh = new InstancedMesh(geo, mat, cap);
  let col = new InstancedBufferAttribute(new Float32Array(cap * 4), 4);
  const init = () => { geo.setAttribute('aCol', col); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 3; mesh.count = 0; parent.add(mesh); };
  init();
  const m = new Matrix4();
  return {
    /** `dir`: where long shadows fall (ground x, y; `m3Kit.shadowOf`). */
    update(list: readonly BlobDraw[], dir: { readonly dx: number; readonly dy: number } = { dx: 0.7071, dy: 0.7071 }): void {
      if (list.length > cap) {
        while (cap < list.length) cap *= 2;
        parent.remove(mesh); mesh.dispose();
        mesh = new InstancedMesh(geo, mat, cap);
        col = new InstancedBufferAttribute(new Float32Array(cap * 4), 4);
        init();
      }
      list.forEach((b, i) => {
        const long = !b.halo && b.long !== undefined && b.long > 0.5;
        if (long) longShadow(m, b, b.long!, dir.dx, dir.dy); else m.makeScale(b.r, 1, b.r).setPosition(b.x, b.foot + 0.12, -b.y);
        mesh.setMatrixAt(i, m);
        col.setXYZW(i, b.colour[0] / 255, b.colour[1] / 255, b.colour[2] / 255, b.halo ? -b.a : long ? 2 + Math.min(0.999, b.a) : b.a);
      });
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
      col.needsUpdate = true;
    },
    dispose(): void { parent.remove(mesh); mesh.dispose(); geo.dispose(); mat.dispose(); }
  };
}
