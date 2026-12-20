/**
 * 2026-12-18 (r7, Part F) — THE TOWER model. Interface:
 * <code>
 *   createTowers(parent, U, tier) → { update(list, pal, level), bands(k), dispose() }
 *   one TowerDraw per tower: the tower (contract), its foot height on the terrain, its drawn height now (animated, world units),
 *   how far its flag has risen (0–1)
 *   draws      plate: the LOCKED discs (missing prerequisites) — a straight stone-grey drum a little wider than the body, with a ledge on top
 *                     and a groove per disc (shader bands); its height is min(h, discs × discH), so growth runs disc by disc
 *              body:  the own part above the plates, a tapering drum in the region's colour, saturation lowered by `wash`
 *              cap:   r8 Part 5 — the CROWN: a low lathe roof (eave, a flat shoulder, a shallow dome; smooth around, shaded like the body) in a
 *                     darker tone of the body's own colour — never one light grey; scaled by the tower's radius
 *              ring:  the level ring on the crown's shoulder (`levels` parts, `level` lit; conquered: the `share` arc in `band`)
 *              flag:  a conquered tower's flag (colour: due few/some/many, else its band; perfect: the star colour), rising
 *              stub:  r8 Part 5 — a non-attackable tower at its flat height (island level) is a small low stump in its region colour: no crown, no ring
 *              marker: a small glowing diamond over an attackable tower (levels ≥ 1, and the standing ones at the island)
 * </code>
 * r8 Part 4 — GEOMETRY LOD by the tower's size on the screen (radius in px from the eye's distance): far / middle / near with
 * phone 8 / 16 / 32 and desktop 10 / 20 / 44 sides for the plate, body, cap and ring (merlons from the middle step on desktop), so
 * a close tower has a round silhouette and 600 far towers stay cheap. Triangles per tower, desktop: far ~170, middle ~400, near
 * ~860 (+ flag 28, marker 8). Draw calls: 3 × 4 + 2 whatever the number of towers (empty steps draw nothing). Heights: body top = foot + h, the cap lip up to foot + h + TOWER_CAP.
 */

import { BoxGeometry, BufferGeometry, CylinderGeometry, Float32BufferAttribute, Group, Matrix4, OctahedronGeometry, RingGeometry, ShaderMaterial, type Object3D } from 'three';
import type { M3Level, M3Palette, M3Roles, M3Tier, M3Tower, M3TowerLight, Rgb } from '../../m3Types';
import { Inst, ROLE, at, kitMaterial, lightingOf, merged, place, recolour, rgb01, rolesOf, mixRgb, type LightUniforms } from '../m3Kit';
import { RING_FS, RING_VS, STATION_FS, STATION_RING_FS, STATION_VS, TOWER_FS, TOWER_VS } from '../m3Shaders';

/** Round 3 part B: what the station's towers need beyond the tower — the roles, and the towers a shield just fell from (their flash 0 … 1). */
export interface StationTowers { readonly roles: M3Roles; readonly solid: ReadonlyMap<string, number>; readonly pulse: boolean }
/** The station's state codes (the shaders' `aState.x` / `aRing.w`). */
export const LIGHT_CODE: Readonly<Record<M3TowerLight, number>> = { unexplored: 0, discovered: 1, conquered: 2, fading: 3 };

export interface TowerDraw { readonly t: M3Tower; readonly foot: number; readonly h: number; readonly flag: number;
  /** How much it is dimmed and how much of its ring shows now (0 … 1; absent: settled). */
  readonly dimK?: number; readonly ringK?: number }

const DUE: Readonly<Record<'few' | 'some' | 'many', Rgb>> = { few: [47, 158, 87], some: [226, 112, 27], many: [211, 58, 44] };

/** The plates (locked discs) are a little wider than the body: the ledge on top of them is what reads as "stacked underneath". */
export const PLATE_R = 1.12;
/** The body narrows towards the top (radius 1 at the foot). */
export const TAPER = 0.86;

/** A surface of revolution from a profile (radius, height — unit), flat per profile segment, smooth around; no hidden caps. */
function lathe(profile: readonly (readonly [number, number])[], seg: number): BufferGeometry {
  const pos: number[] = [], nor: number[] = [];
  for (let j = 0; j + 1 < profile.length; j += 1) {
    const [r0, y0] = profile[j]!, [r1, y1] = profile[j + 1]!;
    let nr = y1 - y0, ny = -(r1 - r0);
    const l = Math.hypot(nr, ny) || 1;
    nr /= l; ny /= l;
    for (let k = 0; k < seg; k += 1) {
      const a = (k * Math.PI * 2) / seg, b = ((k + 1) * Math.PI * 2) / seg;
      const P = [[Math.sin(a) * r0, y0, Math.cos(a) * r0], [Math.sin(a) * r1, y1, Math.cos(a) * r1], [Math.sin(b) * r1, y1, Math.cos(b) * r1], [Math.sin(b) * r0, y0, Math.cos(b) * r0]] as const;
      const ang = [a, a, b, b];
      const push = (i: number): void => { pos.push(...P[i]!); nor.push(Math.sin(ang[i]!) * nr, ny, Math.cos(ang[i]!) * nr); };
      /* Wound to face outwards; a profile end on the axis makes one triangle. */
      const idx = r0 === 0 ? [0, 2, 1] : r1 === 0 ? [0, 3, 2] : [0, 2, 1, 0, 3, 2];
      for (const i of idx) push(i);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new Float32BufferAttribute(nor, 3));
  return g;
}

/* -- r8 Part 5: the crown, the colours (all of the new look lives in this block, the crown's lines in createTowers and the update loop) ---------------- */

/** Height of the crown's shoulder and its apex, in tower radii (the crown is scaled uniformly by the radius, so its normals stay true). */
export const SHOULDER = 0.12;
export const APEX = 0.3;
/** A stump (a flat non-attackable tower) is at most this many discs high and this wide (tower radii). */
export const STUB_DISCS = 0.5;
export const STUB_R = 0.62;
/** Ring on the shoulder (tower radii). */
const RING_IN = 0.74, RING_OUT = 0.97;
/** The crown profiles (radius, height; tower radii) per LOD step: eave, shoulder (the ring lies on it), shallow dome. */
const CROWN: readonly (readonly (readonly [number, number])[])[] = [
  [[1.04, 0], [1.04, SHOULDER], [RING_IN, SHOULDER], [0, APEX]],
  [[1.04, 0], [1.04, 0.1], [0.98, SHOULDER], [RING_IN, SHOULDER], [0.42, 0.24], [0, APEX]],
  [[0.88, 0], [1.04, 0.04], [1.04, 0.1], [0.98, SHOULDER], [RING_IN, SHOULDER], [0.6, 0.16], [0.44, 0.23], [0.22, 0.28], [0, APEX]]
];

/** Contrast targets (WCAG relative luminance ratio, on what is seen = albedo x light): body vs ground, lit and shaded wall; ring vs crown. */
export const CONTRAST = { bodyLit: 1.6, bodyShade: 1.25, ring: 2 } as const;
const lin = (v: number): number => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
export function contrastOf(a: Rgb, b: Rgb): number {
  const L = (c: Rgb): number => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const x = L(a), y = L(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** What the kit shader multiplies the albedo with (per channel): a wall facing the sun, a wall in shade, a face looking up (the ring is unlit: sky + 0.75 sun). */
export function lightOn(pal: M3Palette): { readonly lit: Rgb; readonly shade: Rgb; readonly top: Rgb; readonly ring: Rgb } {
  const L = lightingOf(pal), sun = L.sun;
  const hz = Math.hypot(sun[0]!, sun[2]!), hemi = (ny: number, i: number): number => L.bounce[i]! + (L.skyCol[i]! - L.bounce[i]!) * (ny * 0.5 + 0.5);
  const k = (ny: number, d: number): Rgb => [0, 1, 2].map((i) => hemi(ny, i) + L.sunCol[i]! * d) as unknown as Rgb;
  return { lit: k(0, hz), shade: k(0, 0), top: k(1, sun[1]!), ring: [0, 1, 2].map((i) => L.skyCol[i]! + L.sunCol[i]! * 0.75) as unknown as Rgb };
}
const seenAs = (c: Rgb, k: Rgb): Rgb => [c[0] * k[0], c[1] * k[1], c[2] * k[2]];
/** The unlit ring's faint colour (the not-yet-lit parts of the level ring). */
export const ringFaint = (pal: M3Palette): Rgb => mixRgb(pal.floor, pal.ink, pal.dark ? 0.5 : 0.22);

export interface TowerTones { readonly body: Rgb; readonly crown: Rgb }
/**
 * The colours of one tower from its state colour (region hue, washed when not yet / fading, grey when dimmed): the body is moved
 * towards the palette's ink (light on the dark palette, dark on the light one) just far enough to stand out from the ground
 * (CONTRAST.bodyLit on the lit wall, bodyShade on the wall in shade, both against the land seen from above); the crown is the same colour deepened (x 0.2–0.7
 * of its light), so the ring on it (CONTRAST.ring) and the flag read — and it is never the one light grey of every tower.
 */
export function towerTones(colour: Rgb, pal: M3Palette): TowerTones {
  const K = lightOn(pal), ground = seenAs(pal.land, K.top);
  let body = colour;
  for (let k = 0; k <= 0.9001; k += 0.05) {
    body = mixRgb(colour, pal.ink, k);
    if (contrastOf(seenAs(body, K.lit), ground) >= CONTRAST.bodyLit && contrastOf(seenAs(body, K.shade), ground) >= CONTRAST.bodyShade) break;
  }
  /* The crown: the body deepened (towards black) until both the unlit and the lit part of the ring read on it (CONTRAST.ring); at most x 0.2 of the body's light is kept. */
  const rf = seenAs(ringFaint(pal), K.ring), rl = seenAs(pal.lit, K.ring);
  let crown = body;
  for (let k = 0.3; k <= 0.8001; k += 0.05) {
    crown = mixRgb(body, [0, 0, 0], k);
    const c = seenAs(crown, K.top);
    if (contrastOf(rf, c) >= CONTRAST.ring && contrastOf(rl, c) >= CONTRAST.ring) break;
  }
  return { body, crown };
}

/** A surface of revolution that the kit shader takes: unit (radius) profile, one instance colour (part 0), smooth around. */
function crownGeo(profile: readonly (readonly [number, number])[], seg: number): BufferGeometry {
  const g = lathe(profile, seg), n = g.getAttribute('position').count;
  g.setAttribute('aPart', new Float32BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aRole', new Float32BufferAttribute(new Float32Array(n), 1));
  g.setAttribute('aVCol', new Float32BufferAttribute(new Float32Array(n * 3), 3));
  return g;
}

export function createTowers(parent: Object3D, U: LightUniforms, tier: M3Tier) {
  const group = new Group();
  group.matrixAutoUpdate = false;
  parent.add(group);
  const own = { uFloor: { value: [0.9, 0.9, 0.9] }, uBands: { value: 1 } };
  const bodyMat = (): ShaderMaterial => new ShaderMaterial({ vertexShader: TOWER_VS, fragmentShader: TOWER_FS, uniforms: { ...U, ...own } });
  const ringU = { uLit: { value: [1, 0.8, 0] }, uFaint: { value: [0.5, 0.5, 0.5] } };
  const ringMat = new ShaderMaterial({ vertexShader: RING_VS, fragmentShader: RING_FS, uniforms: { ...U, ...ringU }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const capMat = kitMaterial(U);

  const SEGS = tier === 'phone' ? [8, 16, 32] : [10, 20, 44];
  const lods = SEGS.map((seg, step) => {
    const capGeo = crownGeo(CROWN[step]!, seg);
    const ringGeo = new RingGeometry(RING_IN + 0.01, RING_OUT, Math.max(16, seg * 2), 1);
    ringGeo.rotateX(-Math.PI / 2);
    return {
      body: new Inst(group, lathe([[1, 0], [TAPER, 1], [0, 1]], seg), bodyMat(), { aBody: 4, aTCol: 3 }, step === 0 ? 128 : 32),
      plate: new Inst(group, lathe([[PLATE_R, 0], [PLATE_R, 1], [1 - 0.04, 1]], seg), bodyMat(), { aBody: 4, aTCol: 3 }, step === 0 ? 64 : 16),
      capGeo, cap: new Inst(group, capGeo, capMat, { aCol: 4 }, step === 0 ? 128 : 32),
      ring: new Inst(group, ringGeo, ringMat, { aRing: 4, aBand: 3 }, step === 0 ? 128 : 32),
      nb: 0, np: 0, nc: 0, nr: 0
    };
  });

  /* The flag: a pole (ink) and a cloth (the instance's colour) — unit height 1 (scaled to 12 world units). */
  const flagGeo = merged([
    { geo: new CylinderGeometry(0.035, 0.035, 1, 5), at: at().makeTranslation(0, 0.5, 0), part: 1, role: ROLE.ink },
    { geo: new BoxGeometry(0.62, 0.36, 0.04), at: at().makeTranslation(0.33, 0.8, 0), part: 0 }
  ]);
  const flag = new Inst(group, flagGeo, kitMaterial(U), { aCol: 4 }, 32);

  const markGeo = merged([{ geo: new OctahedronGeometry(1, 0), at: at().makeScale(0.8, 1.25, 0.8), part: 2 }]);
  const mark = new Inst(group, markGeo, kitMaterial(U), { aCol: 4 }, 32);

  /*
    Round 3 part B (§3) — THE STATION'S TOWERS: hexagonal glass prisms (locked discs a wider, deeper prism below), an emissive hexagonal
    ring on top, a small knowledge-coloured diamond over the attackable ones; no crown, no flag. 6 sides at every distance (cheap).
  */
  const sU = { uGlass: { value: [0.05, 0.07, 0.1] }, uKnow: { value: [0.18, 0.84, 0.92] }, uAttn: { value: [0.95, 0.64, 0.23] }, uStruct: { value: [0.16, 0.21, 0.28] }, uGround: { value: [0.04, 0.06, 0.09] }, uPulse: { value: 1 } };
  const sMat = new ShaderMaterial({ vertexShader: STATION_VS, fragmentShader: STATION_FS, uniforms: { ...U, ...sU } });
  const sRingMat = new ShaderMaterial({ vertexShader: RING_VS, fragmentShader: STATION_RING_FS, uniforms: { ...U, ...sU }, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  const sRingGeo = new RingGeometry(0.6, 0.97, 6, 1, Math.PI / 6);
  sRingGeo.rotateX(-Math.PI / 2);
  const sBody = new Inst(group, lathe([[1, 0], [1, 1], [0, 1]], 6), sMat, { aBody: 4, aState: 4 }, 32);
  const sPlate = new Inst(group, lathe([[PLATE_R, 0], [PLATE_R, 1], [0.96, 1]], 6), sMat, { aBody: 4, aState: 4 }, 16);
  const sRing = new Inst(group, sRingGeo, sRingMat, { aRing: 4, aBand: 3 }, 32);
  const sMark = new Inst(group, merged([{ geo: new OctahedronGeometry(1, 0), at: at().makeScale(0.8, 1.25, 0.8), part: 2 }]), kitMaterial(U), { aCol: 4 }, 16);

  /** The station's towers (instead of the landscape's): bodies, plates, top rings, markers. */
  const updateStation = (list: readonly TowerDraw[], pal: M3Palette, level: M3Level, st: StationTowers): void => {
    const R = st.roles;
    sU.uKnow.value = rgb01(R.knowledge); sU.uAttn.value = rgb01(R.attention); sU.uStruct.value = rgb01(R.structure); sU.uGround.value = rgb01(R.ground);
    sU.uGlass.value = rgb01(mixRgb(R.ground, R.structure, 0.45)); sU.uPulse.value = st.pulse ? 1 : 0;
    sBody.ensure(list.length); sPlate.ensure(list.length); sRing.ensure(list.length); sMark.ensure(list.length);
    let nb = 0, np = 0, nr = 0, nm = 0;
    for (const d of list) {
      const t = d.t, h = Math.max(0.3, d.h);
      const flash = st.solid.get(t.id);
      const code = flash !== undefined ? LIGHT_CODE.conquered : LIGHT_CODE[t.light ?? (t.conquered ? 'conquered' : 'discovered')];
      const stub = !t.conquered && !t.attackable && t.discs === 0 && h <= STUB_DISCS * t.discH;
      const Rr = stub ? t.r * STUB_R : t.r * 0.92, dim = d.dimK ?? (t.dim ? 1 : 0);
      const ph = Math.min(h, t.discs * t.discH);
      if (ph > 0.05) {
        sPlate.setMatrix(np, place(m, t.x, t.y, d.foot - 0.2, Rr, ph + 0.2, Rr));
        sPlate.set('aBody', np, ph, t.discs, t.discH, dim); sPlate.set('aState', np, code, 0, 0, 0);
        np += 1;
      }
      const bh = Math.max(0.05, h - ph);
      sBody.setMatrix(nb, place(m, t.x, t.y, d.foot + ph, Rr, bh, Rr));
      sBody.set('aBody', nb, bh, 0, t.discH, dim); sBody.set('aState', nb, code, 0, 0, 0);
      nb += 1;
      const showS = d.ringK ?? (level > 0 || t.attackable || t.conquered ? 1 : 0);
      if (!stub && showS > 0.01) {
        sRing.setMatrix(nr, place(m, t.x, t.y, d.foot + h + 0.08, Rr * showS, 1, Rr * showS));
        sRing.set('aRing', nr, t.levels, t.level, t.conquered ? t.share : 0, code);
        sRing.set('aBand', nr, flash ?? 0, dim, 0);
        nr += 1;
      }
      if (t.attackable && !t.conquered && !t.dim) {
        sMark.setMatrix(nm, place(m, t.x, t.y, d.foot + h + 7, 2.2, 2.2, 2.2, Math.PI / 4));
        sMark.set('aCol', nm, ...rgb01(R.knowledge), 0.9);
        nm += 1;
      }
    }
    sBody.commit(nb); sPlate.commit(np); sRing.commit(nr); sMark.commit(nm);
    for (const L of lods) { L.body.commit(0); L.plate.commit(0); L.cap.commit(0); L.ring.commit(0); }
    flag.commit(0); mark.commit(0);
    void pal;
  };

  const m = new Matrix4();
  let palKey = '';
  const tones = new Map<string, TowerTones>();
  const toneOf = (c: Rgb, pal: M3Palette): TowerTones => { const k = c.map((v) => Math.round(v)).join(','); let o = tones.get(k); if (o === undefined) { o = towerTones(c, pal); tones.set(k, o); } return o; };

  return {
    group,
    /** `view`: the eye (three.js space) and world units per px per unit distance — picks each tower's LOD step (none: middle). */
    update(list: readonly TowerDraw[], pal: M3Palette, level: M3Level, view?: { readonly eye: readonly number[]; readonly pxK: number; readonly viewProj?: ArrayLike<number> }, station?: StationTowers | null): void {
      if (station != null) { updateStation(list, pal, level, station); return; }
      sBody.commit(0); sPlate.commit(0); sRing.commit(0); sMark.commit(0);
      if (pal.key !== palKey) {
        palKey = pal.key;
        tones.clear();
        const roles = rolesOf(pal);
        recolour(flagGeo, roles);
        own.uFloor.value = rgb01(pal.floor);
        ringU.uLit.value = rgb01(pal.lit);
        ringU.uFaint.value = rgb01(ringFaint(pal));
      }
      /* 2026-12-19: every tower stands at full height at every focus (owner) — towers outside the view are not drawn at all (-1). */
      const offScreen = (d: TowerDraw): boolean => {
        const P = view?.viewProj;
        if (P === undefined) return false;
        const x = d.t.x, y = d.foot + d.h * 0.5, z = -d.t.y;
        const cx = P[0]! * x + P[4]! * y + P[8]! * z + P[12]!, cy = P[1]! * x + P[5]! * y + P[9]! * z + P[13]!, cw = P[3]! * x + P[7]! * y + P[11]! * z + P[15]!;
        if (cw <= 0) return true;
        const m = 1.15 + (d.t.r + d.h) / Math.max(1, cw) * 1.2;
        return Math.abs(cx / cw) > m || Math.abs(cy / cw) > m;
      };
      const stepOf = (d: TowerDraw): number => {
        if (offScreen(d)) return -1;
        if (view === undefined) return 1;
        const e = view.eye, dist = Math.hypot(d.t.x - e[0]!, d.foot + d.h * 0.5 - e[1]!, -d.t.y - e[2]!);
        const rpx = d.t.r / (Math.max(1, dist) * view.pxK);
        /* 2026-12-19: every tower stands at full height at every focus (owner) — the far step holds longer (was 5 / 22 px). */
        return rpx < 9 ? 0 : rpx < 26 ? 1 : 2;
      };
      const steps = list.map(stepOf);
      for (let q = 0; q < lods.length; q += 1) {
        const n = steps.filter((x) => x === q).length, L = lods[q]!;
        L.body.ensure(n); L.plate.ensure(n); L.cap.ensure(n); L.ring.ensure(n);
        L.nb = 0; L.np = 0; L.nc = 0; L.nr = 0;
      }
      flag.ensure(list.length); mark.ensure(list.length);
      let nf = 0, nm = 0;
      list.forEach((d, di) => {
        if (steps[di]! < 0) return;
        const t = d.t, L = lods[steps[di]!]!, body = L.body, plate = L.plate, cap = L.cap, ring = L.ring;
        let { nb, np, nc, nr } = L;
        const h = Math.max(0.3, d.h);
        const tone = toneOf(t.colour, pal);
        /* A stump: a flat, non-attackable tower (the island's rest) — small, low, in its region colour; no crown, no ring. */
        const stub = !t.conquered && !t.attackable && t.discs === 0 && h <= STUB_DISCS * t.discH;
        const R = stub ? t.r * STUB_R : t.r, wash = stub ? Math.min(t.wash, 0.2) : t.wash;
        /* The locked discs first (growing disc by disc), the own part on top of them. */
        const ph = Math.min(h, t.discs * t.discH);
        if (ph > 0.05) {
          plate.setMatrix(np, place(m, t.x, t.y, d.foot - 0.2, t.r, ph + 0.2, t.r));
          plate.set('aBody', np, ph, t.discs, t.discH, t.wash);
          plate.set('aTCol', np, ...rgb01(mixRgb(tone.body, pal.floor, 0.3)));
          np += 1;
        }
        const bh = h - ph;
        if (bh > 0.05 || ph <= 0.05) {
          body.setMatrix(nb, place(m, t.x, t.y, d.foot + ph, R, Math.max(0.05, bh), R));
          body.set('aBody', nb, Math.max(0.05, bh), 0, t.discH, wash);
          body.set('aTCol', nb, ...rgb01(tone.body));
          nb += 1;
        }
        /* The crown: a low roof of the body's own colour, a little deeper, shaded like the body (no glow), as washed as the body. */
        if (!stub) {
          cap.setMatrix(nc, place(m, t.x, t.y, d.foot + h, t.r, t.r, t.r));
          const lum = tone.crown[0] * 0.3 + tone.crown[1] * 0.59 + tone.crown[2] * 0.11;
          cap.set('aCol', nc, ...rgb01(mixRgb(tone.crown, [lum, lum, lum], t.wash * 0.5)), 0);
          nc += 1;
        }
        const top = d.foot + h + SHOULDER * t.r, apex = d.foot + h + APEX * t.r;
        /* The ring on the shoulder: on standing towers (and at the island only on attackable or conquered ones). */
        const show = d.ringK ?? ((level > 0 || t.attackable || t.conquered) && !t.dim ? 1 : 0);
        if (!stub && t.levels > 0 && show > 0.01) {
          ring.setMatrix(nr, place(m, t.x, t.y, top + 0.06, t.r * show, 1, t.r * show));
          ring.set('aRing', nr, t.levels, t.level, t.conquered ? t.share : 0, t.conquered ? 1 : 0);
          ring.set('aBand', nr, ...rgb01(t.perfect ? pal.star : t.band));
          nr += 1;
        }
        if (t.conquered && d.flag > 0.01) {
          const c: Rgb = t.due !== null ? DUE[t.due] : t.perfect ? pal.star : t.band;
          const s = 12 * d.flag;
          flag.setMatrix(nf, place(m, t.x, t.y, apex, 12, Math.max(0.01, s), 12, 0.6));
          flag.set('aCol', nf, ...rgb01(c), 0.15);
          nf += 1;
        }
        if (t.attackable && !t.conquered && !t.dim) {
          mark.setMatrix(nm, place(m, t.x, t.y, apex + 7, 2.6, 2.6, 2.6, Math.PI / 4));
          mark.set('aCol', nm, ...rgb01(pal.lit), 1);
          nm += 1;
        }
        L.nb = nb; L.np = np; L.nc = nc; L.nr = nr;
      });
      for (const L of lods) { L.body.commit(L.nb); L.plate.commit(L.np); L.cap.commit(L.nc); L.ring.commit(L.nr); }
      flag.commit(nf); mark.commit(nm);
    },
    /** Disc grooves on (1) or off (0) — they fade in with the zoom. */
    bands(k: number): void { own.uBands.value = k; },
    dispose(): void { for (const L of lods) { L.body.dispose(); L.plate.dispose(); L.cap.dispose(); L.ring.dispose(); } flag.dispose(); mark.dispose(); sBody.dispose(); sPlate.dispose(); sRing.dispose(); sMark.dispose(); parent.remove(group); }
  };
}

export type TowerKit = ReturnType<typeof createTowers>;
