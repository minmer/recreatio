/**
 * 2026-12-18 (r7, Part F) — THE GROUND of the 3D map (lazy chunk): terrain tiles (one draw call each, frustum-culled, rebuilt only
 * per layout hash / relief key), the region textures (leaf ids, border distances, the tint palette per input), the sea, the draped
 * ribbons (one draw call for all) and the contact shadows/halos.
 */

import {
  BufferAttribute, BufferGeometry, ClampToEdgeWrapping, DataTexture, Float32BufferAttribute, Group, InstancedBufferAttribute, LinearFilter,
  Matrix4, Mesh, NearestFilter, PlaneGeometry, RGBAFormat, FloatType, ShaderMaterial, UnsignedByteType, Box3, Vector3, Sphere, InstancedMesh,
  type Object3D
} from 'three';
import type { M3Palette, M3Ribbon, Rgb } from '../m3Types';
import { terrainTiles, tileQuads } from '../m3Terrain';
import type { M3Model } from '../m3Model';
import { type LightUniforms, mixRgb, rgb01 } from './m3Kit';
import { BLOB_FS, BLOB_VS, RIBBON_FS, RIBBON_VS, SEA_FS, SEA_VS, TERRAIN_FS, TERRAIN_VS } from './m3Shaders';

const tex = (data: Uint8Array, w: number, h: number, linear: boolean): DataTexture => {
  const t = new DataTexture(data, w, h, RGBAFormat, UnsignedByteType);
  t.magFilter = linear ? LinearFilter : NearestFilter;
  t.minFilter = linear ? LinearFilter : NearestFilter;
  t.wrapS = ClampToEdgeWrapping; t.wrapT = ClampToEdgeWrapping;
  t.generateMipmaps = false;
  t.flipY = false;
  t.needsUpdate = true;
  return t;
};

/* -- Terrain -------------------------------------------------------------------------------------------------------------------------- */

/** r8 Part 3 — the heightfield on the GPU (`GROUND_H`): base with pads, hills, massif per grid vertex (RGBA32F, nearest), grid origin and step. */
export interface HeightUniforms { readonly uHeight: { value: DataTexture | null }; readonly uHGrid: { value: number[] }; readonly uHN: { value: number[] } }

export function createGround(parent: Object3D, U: LightUniforms) {
  const hU: HeightUniforms = { uHeight: { value: null }, uHGrid: { value: [0, 0, 1] }, uHN: { value: [2, 2] } };
  const group = new Group();
  group.matrixAutoUpdate = false;
  parent.add(group);
  const tU = {
    uIds: { value: null as DataTexture | null }, uBorders: { value: null as DataTexture | null }, uPal: { value: null as DataTexture | null },
    uRaster: { value: [0, 0, 1, 1] }, uRasterN: { value: [1, 1] }, uReach: { value: 18 }, uLand: { value: [0.5, 0.6, 0.4] }, uSand: { value: [0.9, 0.85, 0.7] },
    uBorderTop: { value: [0.2, 0.2, 0.2] }, uBorderSub: { value: [0.3, 0.3, 0.3] }, uSubK: { value: 1 }, uContourK: { value: 1 }, uContourStep: { value: 3 },
    uBeach: { value: 14 }, uRock: { value: [0.45, 0.4, 0.35] }, uHill: { value: 0.9 }, uAoK: { value: 1 }
  };
  const terrainMat = new ShaderMaterial({ vertexShader: TERRAIN_VS, fragmentShader: TERRAIN_FS, uniforms: { ...U, ...tU } });
  let tiles: Mesh[] = [];
  let tileKey: object | null = null;

  const sU = { uShore: { value: null as DataTexture | null }, uShoreBox: { value: [0, 0, 1, 1] }, uWater: { value: [0.3, 0.5, 0.7] }, uSand: tU.uSand, uRipple: { value: 0 }, uBeach: tU.uBeach };
  const seaMat = new ShaderMaterial({ vertexShader: SEA_VS, fragmentShader: SEA_FS, uniforms: { ...U, ...sU } });
  const sea = new Mesh(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), seaMat);
  sea.frustumCulled = false;
  sea.matrixAutoUpdate = false;
  group.add(sea);
  let rasterKey: object | null = null, shoreKey: object | null = null;
  let palData = new Uint8Array(4);

  const setTiles = (m: M3Model) => {
    if (tileKey === m.terrain) return;
    tileKey = m.terrain;
    for (const t of tiles) { group.remove(t); t.geometry.dispose(); }
    const T = m.terrain;
    /* The heightfield texture (ribbons and shadows drape on it). */
    const hd = new Float32Array(T.nx * T.ny * 4);
    for (let k = 0; k < T.nx * T.ny; k += 1) { hd[k * 4] = T.base[k]!; hd[k * 4 + 1] = T.relief[k]!; hd[k * 4 + 2] = T.massif[k]!; }
    hU.uHeight.value?.dispose();
    const ht = new DataTexture(hd, T.nx, T.ny, RGBAFormat, FloatType);
    ht.magFilter = NearestFilter; ht.minFilter = NearestFilter; ht.generateMipmaps = false; ht.flipY = false; ht.needsUpdate = true;
    hU.uHeight.value = ht;
    hU.uHGrid.value = [T.x0, T.y0, T.step];
    hU.uHN.value = [T.nx, T.ny];
    const ampMax = m.input.relief?.ampMax ?? 200;
    const q = tileQuads(T);
    tiles = terrainTiles(T, q).map((tl) => {
      const w = tl.i1 - tl.i0 + 1, h = tl.j1 - tl.j0 + 1;
      const pos = new Float32Array(w * h * 3), rel = new Float32Array(w * h), mas = new Float32Array(w * h), ao = new Float32Array(w * h), dep = new Float32Array(w * h), grad = new Float32Array(w * h * 4), gradM = new Float32Array(w * h * 2);
      let hi = -Infinity, lo = Infinity, rmax = 0;
      for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
        const k = (tl.j0 + j) * T.nx + (tl.i0 + i), o = j * w + i;
        const x = T.x0 + (tl.i0 + i) * T.step, y = T.y0 + (tl.j0 + j) * T.step;
        pos[o * 3] = x; pos[o * 3 + 1] = T.base[k]!; pos[o * 3 + 2] = -y;
        rel[o] = T.relief[k]!; mas[o] = T.massif[k]!; ao[o] = T.ao[k]!; dep[o] = T.depth[k]!;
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
      g.setAttribute('aGrad', new BufferAttribute(grad, 4));
      g.setIndex(new BufferAttribute(idx, 1));
      /* Bounds with the highest relief any level gives (culling stays right while the relief eases). */
      const x0 = T.x0 + tl.i0 * T.step, x1 = T.x0 + tl.i1 * T.step, y0 = T.y0 + tl.j0 * T.step, y1 = T.y0 + tl.j1 * T.step;
      g.boundingBox = new Box3(new Vector3(x0, lo, -y1), new Vector3(x1, hi + rmax * ampMax, -y0));
      g.boundingSphere = g.boundingBox.getBoundingSphere(new Sphere());
      const mesh = new Mesh(g, terrainMat);
      mesh.matrixAutoUpdate = false;
      group.add(mesh);
      return mesh;
    });
  };

  const setRaster = (m: M3Model) => {
    const R = m.raster;
    if (rasterKey !== R) {
      rasterKey = R;
      tU.uIds.value?.dispose(); tU.uBorders.value?.dispose();
      tU.uIds.value = tex(R.ids, R.w, R.h, false);
      tU.uBorders.value = tex(R.borders, R.w, R.h, true);
      tU.uRaster.value = [R.x0, R.y0, R.w * R.texel, R.h * R.texel];
      tU.uRasterN.value = [R.w, R.h];
      tU.uReach.value = R.reach;
    }
    /* The tints per input (dim, focus, conquest). */
    const n = R.leaves.length;
    const rows = Math.max(1, Math.ceil(n / 256));
    if (palData.length !== 256 * rows * 4) palData = new Uint8Array(256 * rows * 4);
    const byKey = new Map(m.input.regions.map((r) => [r.key, r] as const));
    for (let k = 1; k < n; k += 1) {
      const c = byKey.get(R.leaves[k]!)?.tint ?? m.input.palette.land;
      palData.set([Math.round(c[0]), Math.round(c[1]), Math.round(c[2]), 255], k * 4);
    }
    const old = tU.uPal.value;
    if (old !== null && old.image.width === 256 && old.image.height === rows) { (old.image.data as Uint8Array).set(palData); old.needsUpdate = true; }
    else { old?.dispose(); tU.uPal.value = tex(palData.slice(), 256, rows, false); }
  };

  const setShore = (m: M3Model) => {
    if (shoreKey === m.shore) return;
    shoreKey = m.shore;
    sU.uShore.value?.dispose();
    sU.uShore.value = tex(m.shore.data, m.shore.w, m.shore.h, true);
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
      setTiles(m); setRaster(m); setShore(m);
      tU.uLand.value = rgb01(pal.land); tU.uSand.value = rgb01(pal.sand);
      tU.uRock.value = rgb01(mixRgb(mixRgb(pal.land, pal.floor, 0.5), pal.trunk, 0.35)); tU.uHill.value = pal.dark ? 0.75 : 0.95;
      tU.uBorderTop.value = rgb01(mixRgb(pal.land, ink, 0.75)); tU.uBorderSub.value = rgb01(mixRgb(pal.land, ink, 0.55));
      tU.uBeach.value = m.input.beach;
      sU.uWater.value = rgb01(pal.water);
    },
    /** Per frame: deeper borders and contour lines by zoom, the contour step (from the reference amplitude), ripples on/off. */
    frame(subK: number, contourK: number, amp: number, ripple: number, ampRef = amp): void {
      /* A fixed height interval (the region levels' amplitude / 7): the lines bunch on slopes and spread on plateaus at every level. */
      tU.uSubK.value = subK; tU.uContourK.value = contourK; tU.uContourStep.value = Math.max(1.5, (ampRef > 0 ? ampRef : amp) / 7); sU.uRipple.value = ripple;
      /* The baked light belongs to the whole relief: it fades with the hills (the island shows the massif, not a dome per tower). */
      tU.uAoK.value = ampRef > 0 ? Math.min(1, Math.max(0.25, amp / ampRef)) : 1;
    },
    tiles(): number { return tiles.length; },
    hU,
    dispose(): void {
      for (const t of tiles) t.geometry.dispose();
      terrainMat.dispose(); seaMat.dispose(); sea.geometry.dispose();
      tU.uIds.value?.dispose(); tU.uBorders.value?.dispose(); tU.uPal.value?.dispose(); sU.uShore.value?.dispose(); hU.uHeight.value?.dispose();
      parent.remove(group);
    }
  };
}

/* -- Ribbons -------------------------------------------------------------------------------------------------------------------------- */

const STYLE = { solid: 0, dash: 1, dot: 2 } as const;

/** Minimum width in px of a ribbon (strong ones stay readable from afar). */
const minPx = (r: M3Ribbon): number => (r.kind === 'focus' ? 1.6 : r.strength >= 0.9 ? 2.6 : 1.3);

export function createRibbons(parent: Object3D, U: LightUniforms, hU: HeightUniforms) {
  const rU = { uPxK: { value: 0.001 }, ...hU };
  const mat = new ShaderMaterial({
    vertexShader: RIBBON_VS, fragmentShader: RIBBON_FS, uniforms: { ...U, ...rU }, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4
  });
  const geo = new BufferGeometry();
  const mesh = new Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.renderOrder = 2;
  parent.add(mesh);
  let key: unknown = null;

  return {
    mesh,
    update(m: M3Model, pal: M3Palette): void {
      const sig: unknown[] = [m.input.ribbons, m.terrain];
      if (Array.isArray(key) && key[0] === sig[0] && key[1] === sig[1]) return;
      key = sig;
      const T = m.terrain;
      /* Every third of a grid cell: the strip's straight pieces stay on the mesh's triangles (both edges drape on the GPU). */
      const step = T.step / 3;
      const pos: number[] = [], side: number[] = [], style: number[] = [], col: number[] = [], along: number[] = [], idx: number[] = [];
      const order = [...m.input.ribbons].sort((a, b) => a.rank - b.rank);
      const casing = mixRgb(pal.surface, pal.floor, 0.3);
      const strip = (r: M3Ribbon, c: Rgb, width: number, strength: number, sty: number, lift: number, mp: number) => {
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
            style.push(sty, width, strength, sd);
            col.push(c[0] / 255, c[1] / 255, c[2] / 255, mp);
            along.push(dist);
          }
          if (i > 0) idx.push(base - 2, base - 1, base, base - 1, base + 1, base);
        }
      };
      for (const r of order) {
        const lift = 0.6 + r.rank * 0.05;
        if (r.casing) strip(r, casing, r.width + 2.6, 0.9 * Math.max(0.5, r.strength), STYLE.solid, lift - 0.02, minPx(r) + 1.6);
        strip(r, r.colour, r.width, 0.35 + 0.65 * r.strength, STYLE[r.style], lift, minPx(r));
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

export interface BlobDraw { readonly x: number; readonly y: number; readonly foot: number; readonly r: number; readonly colour: Rgb; readonly a: number; readonly halo: boolean }

export function createBlobs(parent: Object3D, U: LightUniforms, hU: HeightUniforms) {
  /* 3 × 3 pieces: draped on the ground in the vertex shader (18 triangles each). */
  const geo = new PlaneGeometry(2, 2, 3, 3).rotateX(-Math.PI / 2);
  const mat = new ShaderMaterial({ vertexShader: BLOB_VS, fragmentShader: BLOB_FS, uniforms: { uAmp: U.uAmp, uAmpM: U.uAmpM, ...hU }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
  let cap = 64;
  let mesh = new InstancedMesh(geo, mat, cap);
  let col = new InstancedBufferAttribute(new Float32Array(cap * 4), 4);
  const init = () => { geo.setAttribute('aCol', col); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 3; mesh.count = 0; parent.add(mesh); };
  init();
  const m = new Matrix4();
  return {
    update(list: readonly BlobDraw[]): void {
      if (list.length > cap) {
        while (cap < list.length) cap *= 2;
        parent.remove(mesh); mesh.dispose();
        mesh = new InstancedMesh(geo, mat, cap);
        col = new InstancedBufferAttribute(new Float32Array(cap * 4), 4);
        init();
      }
      list.forEach((b, i) => {
        m.makeScale(b.r, 1, b.r).setPosition(b.x, b.foot + 0.12, -b.y);
        mesh.setMatrixAt(i, m);
        col.setXYZW(i, b.colour[0] / 255, b.colour[1] / 255, b.colour[2] / 255, b.halo ? -b.a : b.a);
      });
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
      col.needsUpdate = true;
    },
    dispose(): void { parent.remove(mesh); mesh.dispose(); geo.dispose(); mat.dispose(); }
  };
}
