/**
 * 2026-12-18 — THE FULL RENDERER ("Pełna grafika"): WebGL2 with three.js, loaded lazily (`import('./gl/wmGl')`) only when the map
 * opens in full mode — the rest of the app never loads three.js.
 *
 * It draws exactly the frame `WorldPillars` prepared (`wmRenderer.ts` `MapFrame`, the same numbers the Canvas 2D painter uses) with
 * the SAME projection: every vertex shader computes `wmCamera.toScr` itself (orthographic, rotation, tilt — no three.js camera
 * matrices), so both modes put every pillar, lane and tree on the same pixel. Depth: every object carries the painter's depth of its
 * foot (nearer first), so occlusion is the 2D painter's order — exactly.
 * <code>
 *   1 sea        full-screen gradient (three stops, as the 2D painter's)
 *   2 ground     the 2D ground raster as a texture on a grid mesh; in the regions view lifted into hills (the terrain of effort)
 *   3 lanes      instanced segments, width in screen px, round ends, dashes; casing under the route
 *   4 under      what the 2D painter drew on the ground this frame (borders, chevrons, rings, routes, buildings) — one texture
 *   5 pillars    instanced impostors: one quad per tower, body + disc stripes + top + ring bands + outline in the fragment shader
 *   6 trees      instanced upright trees (trunk, crown, light), depth like the pillars
 *   7 helpers    instanced figures walking their paths in the vertex shader (time as a uniform), on top
 * </code>
 * Nothing here knows the model; nothing is stored or sent.
 */

import {
  BufferAttribute, BufferGeometry, CanvasTexture, DataTexture, DoubleSide, DynamicDrawUsage, FloatType, GLSL3, InstancedBufferAttribute, InstancedBufferGeometry,
  LinearFilter, Mesh, NearestFilter, OrthographicCamera, RawShaderMaterial, RedFormat, RGBAFormat, Scene, UnsignedByteType, WebGLRenderer,
  type IUniform
} from 'three';

import { clipDepth, glSupport, type FramePillar, type GlFailureKind, type MapFrame } from '../wmRenderer';

export type { GlFailureKind } from '../wmRenderer';

export interface GlRenderer {
  /** Resolves when the shaders are compiled (in parallel where the driver can): until then the map stays simple, never frozen. */
  readonly ready: Promise<void>;
  draw(frame: MapFrame): void;
  /** Milliseconds of the last draw (CPU side, including uploads). */
  readonly lastMs: number;
  /** For checks: counts of what the last frame drew. */
  readonly stats: { pillars: number; lanes: number; trees: number; helpers: number; underUploads: number; groundUploads: number };
  dispose(): void;
}

/* -- Shaders ---------------------------------------------------------------------------------------------------------------- */

/** The camera as uniforms, and `toScr` (+ px → clip space) in GLSL — the same formulas as `wmCamera.ts`. */
const VIEW_GLSL = /* glsl */ `
uniform vec4 uRot;      // ca, sa, fore, lift
uniform vec4 uCam;      // s, cx, cy, -
uniform vec4 uScreen;   // w, h, ox, oy
uniform vec2 uDepth;    // dmid, dspan
uniform sampler2D uRelief;
uniform vec4 uReliefBox; // x0, y0, 1/width, 1/height (world)
uniform float uHill;     // hill height (world units)
vec2 toScr(vec2 p, float z) {
  vec2 d = p - uCam.yz;
  return vec2(uScreen.z + (d.x * uRot.x - d.y * uRot.y) * uCam.x, uScreen.w - (d.x * uRot.y + d.y * uRot.x) * uRot.z * uCam.x - z * uRot.w * uCam.x);
}
float hillAt(vec2 p) {
  if (uHill <= 0.0) return 0.0;
  vec2 uv = (p - uReliefBox.xy) * uReliefBox.zw;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
  return texture(uRelief, uv).r * uHill;
}
float depthOf(vec2 p) { float d = -(p.x * uRot.y + p.y * uRot.x); return clamp(-(d - uDepth.x) / max(1.0, uDepth.y), -0.98, 0.98); }
vec4 toClip(vec2 px, float z) { return vec4(px.x / uScreen.x * 2.0 - 1.0, 1.0 - px.y / uScreen.y * 2.0, z, 1.0); }
`;

const HEAD = /* glsl */ `precision highp float;\nprecision highp int;\n`;

const SEA_VS = HEAD + /* glsl */ `
in vec2 position;
void main() { gl_Position = vec4(position, 0.999, 1.0); }`;
const SEA_FS = HEAD + /* glsl */ `
uniform vec4 uG;      // g0.x, g0.y, g1.x, g1.y (css px)
uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2;
uniform vec3 uPx;     // dpr, h (css px), -
out vec4 o;
void main() {
  vec2 p = vec2(gl_FragCoord.x / uPx.x, uPx.y - gl_FragCoord.y / uPx.x);
  vec2 g = uG.zw - uG.xy;
  float t = clamp(dot(p - uG.xy, g) / max(1e-6, dot(g, g)), 0.0, 1.0);
  vec3 c = t < 0.5 ? mix(uC0, uC1, t * 2.0) : mix(uC1, uC2, (t - 0.5) * 2.0);
  o = vec4(c / 255.0, 1.0);
}`;

const GROUND_VS = HEAD + VIEW_GLSL + /* glsl */ `
in vec2 position;      // 0..1 over the ground raster
uniform vec4 uBox;     // x0, y0, x1, y1 (world)
out vec2 vUv;
void main() {
  vec2 p = mix(uBox.xy, uBox.zw, position);
  vUv = vec2(position.x, 1.0 - position.y);
  gl_Position = toClip(toScr(p, hillAt(p)), 0.99);
}`;
const TEX_FS = HEAD + /* glsl */ `
uniform sampler2D uTex;
in vec2 vUv;
out vec4 o;
void main() { o = texture(uTex, vUv); }`;

const UNDER_VS = HEAD + /* glsl */ `
in vec2 position;
out vec2 vUv;
void main() { vUv = position * 0.5 + 0.5; gl_Position = vec4(position, 0.99, 1.0); }`;

const LANE_VS = HEAD + VIEW_GLSL + /* glsl */ `
in vec2 position;       // corner: x 0|1 along, y -1|1 across
in vec4 aSeg;           // ax, ay, bx, by (world)
in vec4 aStyle;         // width px, dash on px, dash off px, start (world units along the lane)
in vec3 aCol;
out vec2 vPx;
flat out vec2 vA; flat out vec2 vB; flat out vec4 vStyle; flat out vec3 vCol;
void main() {
  vec2 a = toScr(aSeg.xy, hillAt(aSeg.xy)), b = toScr(aSeg.zw, hillAt(aSeg.zw));
  vec2 d = b - a; float L = length(d);
  vec2 u = L > 1e-4 ? d / L : vec2(1.0, 0.0);
  vec2 n = vec2(-u.y, u.x);
  float r = aStyle.x * 0.5 + 1.0;
  vec2 p = mix(a, b, position.x) + u * (position.x * 2.0 - 1.0) * r + n * position.y * r;
  vPx = p; vA = a; vB = b; vStyle = aStyle; vCol = aCol;
  gl_Position = toClip(p, 0.99);
}`;
const LANE_FS = HEAD + /* glsl */ `
uniform float uS;
in vec2 vPx;
flat in vec2 vA; flat in vec2 vB; flat in vec4 vStyle; flat in vec3 vCol;
out vec4 o;
void main() {
  vec2 d = vB - vA; float L2 = dot(d, d);
  float t = L2 > 1e-6 ? clamp(dot(vPx - vA, d) / L2, 0.0, 1.0) : 0.0;
  float dist = length(vPx - (vA + d * t));
  float aa = max(fwidth(vPx.x), 1e-3);
  float cover = clamp(0.5 - (dist - vStyle.x * 0.5) / aa, 0.0, 1.0);
  if (vStyle.y > 0.0) {
    float along = vStyle.w * uS + t * sqrt(L2);
    if (mod(along, vStyle.y + vStyle.z) > vStyle.y) discard;
  }
  if (cover <= 0.002) discard;
  o = vec4(vCol / 255.0, cover);
}`;

const PILLAR_VS = HEAD + VIEW_GLSL + /* glsl */ `
in vec2 position;        // corner -1|1, -1|1
in vec4 aP0;             // x, y, r (world), h (world, drawn)
in vec4 aP1;             // nDisc, flags (1 lifted, 2 dot, 4 plain top, 8 body), alpha, depth (painter)
in vec3 aTop; in vec3 aSide; in vec3 aRest; in vec3 aBand;
in vec4 aOut;            // outline rgb, width
in vec4 aRing;           // mode, levels, level, from
in vec2 aRing2;          // flash, share
out vec2 vPx;
flat out vec4 vB;        // X, Yb, Yt, rx
flat out vec4 vC;        // ry, nDisc, flags, alpha
flat out vec3 vTop; flat out vec3 vSide; flat out vec3 vRest; flat out vec3 vBand; flat out vec4 vOut; flat out vec4 vRing; flat out vec2 vRing2;
void main() {
  float lift = hillAt(aP0.xy);
  vec2 base = toScr(aP0.xy, lift);
  float rx = aP0.z * uCam.x, ry = rx * uRot.z;
  int flags = int(aP1.y + 0.5);
  float Yt = base.y - aP0.w * uRot.w * uCam.x - ((flags & 1) != 0 ? 1.5 * uRot.w * uCam.x : 0.0);
  float pad = 3.0 + aOut.w;
  float x = base.x + position.x * (rx + pad);
  float y = position.y < 0.0 ? Yt - ry - pad : base.y + ry + pad;
  vPx = vec2(x, y);
  vB = vec4(base.x, base.y, Yt, rx);
  vC = vec4(ry, aP1.x, aP1.y, aP1.z);
  vTop = aTop; vSide = aSide; vRest = aRest; vBand = aBand; vOut = aOut; vRing = aRing; vRing2 = aRing2;
  float dz = clamp(-(aP1.w - uDepth.x) / max(1.0, uDepth.y), -0.98, 0.98);
  gl_Position = toClip(vPx, dz);
}`;
const PILLAR_FS = HEAD + /* glsl */ `
uniform vec3 uInk; uniform vec3 uSurface; uniform vec3 uLit;
uniform float uDiscPx;
in vec2 vPx;
flat in vec4 vB; flat in vec4 vC;
flat in vec3 vTop; flat in vec3 vSide; flat in vec3 vRest; flat in vec3 vBand; flat in vec4 vOut; flat in vec4 vRing; flat in vec2 vRing2;
out vec4 o;
const float PI = 3.14159265358979;
vec4 over(vec4 under, vec3 c, float a) { float oa = a + under.a * (1.0 - a); return oa <= 0.0 ? vec4(0.0) : vec4((c * a + under.rgb * under.a * (1.0 - a)) / oa, oa); }
void main() {
  float X = vB.x, Yb = vB.y, Yt = vB.z, rx = max(vB.w, 0.05), ry = max(vC.x, 0.02);
  int flags = int(vC.z + 0.5);
  bool dotLod = (flags & 2) != 0, plain = (flags & 4) != 0, body = (flags & 8) != 0;
  float nDisc = vC.y;
  float aa = max(fwidth(vPx.x), 1e-3);
  vec2 q = vec2(vPx.x - X, vPx.y);
  vec3 ink = uInk / 255.0, surf = uSurface / 255.0, side = vSide / 255.0;
  vec4 col = vec4(0.0);
  /* The body: a bar far away, otherwise the cylinder's front (its bottom a half ellipse). */
  if (body) {
    float ex = clamp(q.x / rx, -1.0, 1.0);
    float front = dotLod ? Yb : Yb + ry * sqrt(max(0.0, 1.0 - ex * ex));
    float sd = max(abs(q.x) - rx, max(Yt - vPx.y, vPx.y - front));
    float cover = clamp(0.5 - sd / aa, 0.0, 1.0);
    vec3 c = side;
    if (!dotLod && rx > 7.0) {
      float u = clamp((q.x + rx) / (2.0 * rx), 0.0, 1.0);
      vec3 c0 = mix(side, ink, 0.18), c1 = mix(side, surf, 0.1), c2 = mix(side, ink, 0.28);
      c = u < 0.38 ? mix(c0, c1, u / 0.38) : mix(c1, c2, (u - 0.38) / 0.62);
    }
    /* The discs: one stripe per disc (the topmost stronger), lower half arcs like the 2D painter's. */
    if (!dotLod && nDisc > 0.5 && uDiscPx >= 3.0 && rx > 5.0) {
      float k = (front - vPx.y) / uDiscPx;
      float i = floor(k + 0.5);
      if (i >= 1.0 && i <= nDisc) {
        bool topDisc = abs(i - nDisc) < 0.5;
        float lw = topDisc ? 1.6 : 1.0;
        float s = clamp(0.5 - (abs(k - i) * uDiscPx - lw * 0.5) / aa, 0.0, 1.0);
        c = mix(c, topDisc ? mix(side, ink, 0.45) : mix(side, surf, 0.4), s);
      }
    }
    col = over(col, c, cover);
  }
  /* The top: an ellipse (far: a rectangle), its ring of levels or of how well it sits. */
  float dy = vPx.y - Yt;
  float f = (q.x * q.x) / (rx * rx) + (dy * dy) / (ry * ry);
  float g = 2.0 * length(vec2(q.x / (rx * rx), dy / (ry * ry)));
  float sdTop = (dotLod && plain) ? max(abs(q.x) - rx, abs(dy) - ry) : (f - 1.0) / max(g, 1e-4);
  float topCover = clamp(0.5 - sdTop / aa, 0.0, 1.0);
  vec3 tc = vTop / 255.0;
  int mode = int(vRing.x + 0.5);
  if (mode > 0 && rx > 3.5) {
    float rho = sqrt(f);
    if (rho >= 0.5 && rho <= 0.97) {
      float rel = mod(atan(dy / ry, q.x / rx) + PI * 0.5, 2.0 * PI);
      if (mode == 2) {
        tc = vRest / 255.0;
        if (vRing2.y > 0.004 && rel < vRing2.y * 2.0 * PI) tc = vBand / 255.0;
      } else {
        float L = max(1.0, vRing.y);
        float seg = 2.0 * PI / L;
        float gap = min(0.08, PI / (L * 8.0));
        float i = floor(rel / seg);
        float w = rel - i * seg;
        if (w > gap && w < seg - gap) {
          bool reached = i < vRing.z - 0.5;
          bool fresh = vRing2.x > 0.0 && i >= vRing.w - 0.5 && reached;
          tc = reached ? (fresh ? mix(uLit / 255.0, surf, 0.35 * vRing2.x) : uLit / 255.0) : vRest / 255.0;
        }
      }
    }
  }
  col = over(col, tc, topCover);
  if (vOut.w > 0.0) {
    float oc = clamp(0.5 - (abs(sdTop) - vOut.w * 0.5) / aa, 0.0, 1.0);
    col = over(col, vOut.rgb / 255.0, oc);
  }
  if (col.a < 0.003) discard;
  o = vec4(col.rgb, col.a * vC.w);
}`;

const TREE_VS = HEAD + VIEW_GLSL + /* glsl */ `
in vec2 position;
in vec3 aTree;          // x, y, size (world)
out vec2 vPx;
flat out vec4 vT;       // X, Y, s, lift(px)
void main() {
  vec2 base = toScr(aTree.xy, hillAt(aTree.xy));
  float s = aTree.z * uCam.x;
  float lift = s * 1.25 * uRot.w;
  float cy = base.y - lift - s * 0.35 * uRot.w;
  float ery = s * (0.55 + 0.25 * uRot.w);
  float x = base.x + position.x * (s * 0.85 + 1.0);
  float y = position.y < 0.0 ? cy - ery - 1.0 : base.y + s * 0.1 + 1.0;
  vPx = vec2(x, y);
  vT = vec4(base, s, lift);
  gl_Position = toClip(vPx, depthOf(aTree.xy));
}`;
const TREE_FS = HEAD + /* glsl */ `
uniform vec3 uTrunk; uniform vec3 uTree; uniform vec3 uShade; uniform vec3 uLight;
uniform float uLift;
in vec2 vPx;
flat in vec4 vT;
out vec4 o;
float ell(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; float f = dot(d, d); float g = 2.0 * length((p - c) / (r * r)); return (f - 1.0) / max(g, 1e-4); }
void main() {
  float X = vT.x, Y = vT.y, s = vT.z, lift = vT.w;
  float aa = max(fwidth(vPx.x), 1e-3);
  vec4 col = vec4(0.0);
  float cy = Y - lift - s * 0.35 * uLift;
  float trunk = max(abs(vPx.x - X) - s * 0.14, max((Y - lift) - vPx.y, vPx.y - (Y + s * 0.1)));
  float a = clamp(0.5 - trunk / aa, 0.0, 1.0);
  col = mix(col, vec4(uTrunk / 255.0, 1.0), a);
  a = clamp(0.5 - ell(vPx, vec2(X, cy), vec2(s * 0.8, s * (0.55 + 0.25 * uLift))) / aa, 0.0, 1.0);
  col = mix(col, vec4(uShade / 255.0, 1.0), a);
  a = clamp(0.5 - ell(vPx, vec2(X - s * 0.12, cy - s * 0.1), vec2(s * 0.62, s * (0.42 + 0.2 * uLift))) / aa, 0.0, 1.0);
  col = mix(col, vec4(uTree / 255.0, 1.0), a);
  a = clamp(0.5 - ell(vPx, vec2(X - s * 0.3, cy - s * 0.25), vec2(s * 0.22, s * 0.16)) / aa, 0.0, 1.0);
  col = mix(col, vec4(uLight / 255.0, 1.0), a);
  if (col.a < 0.003) discard;
  o = col;
}`;

/** Helpers: at most this many points per path (longer paths are thinned evenly, the ends kept). */
const HELPER_PTS = 32;
const HELPER_WALK_MS = 1100, HELPER_STEP_MS = 28, HELPER_WAIT_MAX = 700, FIGURE = 4.6;
const HELPER_VS = HEAD + VIEW_GLSL + /* glsl */ `
uniform sampler2D uPaths; // per row one helper: x, y per texel; count in aH.y
uniform float uT;
in vec2 position;
in vec4 aH;               // index, points, state, row
out vec2 vLocal;
flat out float vState;
float ease(float k) { return k <= 0.0 ? 0.0 : k >= 1.0 ? 1.0 : (k < 0.5 ? 2.0 * k * k : 1.0 - pow(-2.0 * k + 2.0, 2.0) / 2.0); }
void main() {
  int n = int(aH.y + 0.5), row = int(aH.w + 0.5);
  float u0 = (uT - min(${HELPER_WAIT_MAX.toFixed(1)}, aH.x * ${HELPER_STEP_MS.toFixed(1)})) / ${HELPER_WALK_MS.toFixed(1)};
  if (u0 <= 0.0 || n < 1) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vLocal = vec2(0.0); vState = 0.0; return; }
  float u = ease(min(u0, 1.0));
  /* Along the way on the screen (as the 2D painter walks it): total length first, then the point at u. */
  float len = 0.0;
  vec2 prev = toScr(texelFetch(uPaths, ivec2(0, row), 0).xy, 0.0);
  for (int k = 1; k < ${HELPER_PTS}; k++) { if (k >= n) break; vec2 p = toScr(texelFetch(uPaths, ivec2(k, row), 0).xy, 0.0); len += length(p - prev); prev = p; }
  float go = u * len;
  vec2 at = toScr(texelFetch(uPaths, ivec2(0, row), 0).xy, 0.0);
  prev = at;
  for (int k = 1; k < ${HELPER_PTS}; k++) {
    if (k >= n) break;
    vec2 p = toScr(texelFetch(uPaths, ivec2(k, row), 0).xy, 0.0);
    float d = length(p - prev);
    if (go <= d) { at = prev + (p - prev) * (d <= 0.0 ? 1.0 : go / d); go = -1.0; break; }
    go -= d; prev = p; at = p;
  }
  vLocal = vec2(position.x * ${(FIGURE * 1.2).toFixed(2)}, -${(FIGURE * 2.0).toFixed(2)} + (position.y * 0.5 + 0.5) * ${(FIGURE * 2.3).toFixed(2)});
  vState = aH.z;
  gl_Position = toClip(at + vLocal, 0.0);
}`;
const HELPER_FS = HEAD + /* glsl */ `
uniform vec3 uFill; uniform vec3 uInk; uniform vec3 uEmpty;
in vec2 vLocal;
flat in float vState;
out vec4 o;
float ell(vec2 p, vec2 c, vec2 r) { vec2 d = (p - c) / r; float f = dot(d, d); float g = 2.0 * length((p - c) / (r * r)); return (f - 1.0) / max(g, 1e-4); }
void main() {
  float s = ${FIGURE.toFixed(2)};
  float aa = max(fwidth(vLocal.x), 1e-3);
  float body = max(ell(vLocal, vec2(0.0, 0.0), vec2(s * 0.62, s * 0.9)), vLocal.y);
  float head = length(vLocal - vec2(0.0, -s * 1.25)) - s * 0.42;
  float sd = min(body, head);
  float fillA = clamp(0.5 - sd / aa, 0.0, 1.0);
  int st = int(vState + 0.5);
  vec3 fillC = st == 0 || (st == 1 && vLocal.x < 0.0) ? uFill : uEmpty;
  float edge = clamp(0.5 - (abs(sd) - 0.5) / aa, 0.0, 1.0);
  vec3 c = mix(fillC, uInk, edge) / 255.0;
  float a = max(fillA, edge);
  if (a < 0.003) discard;
  o = vec4(c, a);
}`;

/* -- The renderer ------------------------------------------------------------------------------------------------------------- */

const quad = (): BufferGeometry => {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};
const laneQuad = (): number[] => [0, -1, 1, -1, 1, 1, 0, 1];

/** A growable instanced attribute. */
class Inst {
  arr: Float32Array;
  attr: InstancedBufferAttribute;
  constructor(readonly geo: InstancedBufferGeometry, readonly name: string, readonly size: number, cap: number) {
    this.arr = new Float32Array(cap * size);
    this.attr = new InstancedBufferAttribute(this.arr, size);
    this.attr.setUsage(DynamicDrawUsage);
    geo.setAttribute(name, this.attr);
  }
  ensure(n: number): void {
    if (n * this.size <= this.arr.length) return;
    let cap = this.arr.length / this.size;
    while (cap < n) cap *= 2;
    this.arr = new Float32Array(cap * this.size);
    this.attr = new InstancedBufferAttribute(this.arr, this.size);
    this.attr.setUsage(DynamicDrawUsage);
    this.geo.setAttribute(this.name, this.attr);
  }
  done(n: number): void { this.attr.needsUpdate = true; this.attr.clearUpdateRanges(); this.attr.addUpdateRange(0, n * this.size); }
}

export function createGlRenderer(canvas: HTMLCanvasElement, onLost: () => void): GlRenderer | GlFailureKind {
  const why = glSupport();
  if (why !== null) return why;
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false, premultipliedAlpha: true, preserveDrawingBuffer: (globalThis as { __wmGlKeep?: boolean }).__wmGlKeep === true, powerPreference: 'default' });
  } catch { return 'nowebgl'; }
  renderer.autoClear = true;
  renderer.sortObjects = false;
  let disposed = false;
  const lost = (e: Event) => { e.preventDefault(); if (!disposed) onLost(); };
  canvas.addEventListener('webglcontextlost', lost);

  /* For checks: what the GPU drew last (draw calls, triangles, programs). */
  (canvas as HTMLCanvasElement & { wmGlInfo?: () => unknown }).wmGlInfo = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, programs: renderer.info.programs?.length ?? 0 });
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const view: Record<string, IUniform> = {
    uRot: { value: [1, 0, 1, 0] }, uCam: { value: [1, 0, 0, 0] }, uScreen: { value: [1, 1, 0, 0] }, uDepth: { value: [0, 1] },
    uRelief: { value: null }, uReliefBox: { value: [0, 0, 1, 1] }, uHill: { value: 0 }
  };
  const mat = (vs: string, fs: string, own: Record<string, IUniform>, o: { depth?: boolean; blend?: boolean; pre?: boolean } = {}) => new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: vs.replace('precision highp float;\nprecision highp int;\n', 'precision highp float;\nprecision highp int;\nprecision highp sampler2D;\n'), fragmentShader: fs,
    uniforms: { ...view, ...own }, depthTest: o.depth === true, depthWrite: o.depth === true, transparent: o.blend !== false, premultipliedAlpha: o.pre === true,
    /* Screen y runs down: a quad's winding flips with the projection — never cull a face. */
    side: DoubleSide
  });
  const keep = <T extends Mesh>(m: T, order: number): T => { m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };

  /* 1 Sea. */
  const seaGeo = new BufferGeometry();
  seaGeo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 3, -1, -1, 3]), 2));
  const seaU = { uG: { value: [0, 0, 1, 1] }, uC0: { value: [0, 0, 0] }, uC1: { value: [0, 0, 0] }, uC2: { value: [0, 0, 0] }, uPx: { value: [1, 1, 0] } };
  keep(new Mesh(seaGeo, mat(SEA_VS, SEA_FS, seaU, { blend: false })), 0);

  /* 2 Ground: a grid (hills need vertices). */
  const N = 96;
  const gpos: number[] = [], gix: number[] = [];
  for (let j = 0; j <= N; j += 1) for (let i = 0; i <= N; i += 1) gpos.push(i / N, j / N);
  for (let j = 0; j < N; j += 1) for (let i = 0; i < N; i += 1) { const a = j * (N + 1) + i; gix.push(a, a + 1, a + N + 2, a, a + N + 2, a + N + 1); }
  const groundGeo = new BufferGeometry();
  groundGeo.setAttribute('position', new BufferAttribute(new Float32Array(gpos), 2));
  groundGeo.setIndex(gix);
  const groundU = { uBox: { value: [0, 0, 1, 1] }, uTex: { value: null as CanvasTexture | null } };
  /* Blended: the raster is transparent off the land (the sea shows through), premultiplied so filtered edges get no dark fringe. */
  const groundMesh = keep(new Mesh(groundGeo, mat(GROUND_VS, TEX_FS, groundU, { pre: true })), 1);
  const groundTex = new Map<HTMLCanvasElement, { tex: CanvasTexture; ver: object | null; w: number; h: number }>();

  /* 3 Lanes. */
  const laneGeo = new InstancedBufferGeometry();
  laneGeo.setAttribute('position', new BufferAttribute(new Float32Array(laneQuad()), 2));
  laneGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const lSeg = new Inst(laneGeo, 'aSeg', 4, 1024), lStyle = new Inst(laneGeo, 'aStyle', 4, 1024), lCol = new Inst(laneGeo, 'aCol', 3, 1024);
  const laneU = { uS: { value: 1 } };
  const laneMesh = keep(new Mesh(laneGeo, mat(LANE_VS, LANE_FS, laneU)), 2);
  let laneKey = '';
  let laneCount = 0;

  /* 4 Under: the 2D painter's ground marks of this frame. */
  const underGeo = quad();
  const underU = { uTex: { value: null as CanvasTexture | null } };
  const underMesh = keep(new Mesh(underGeo, mat(UNDER_VS, TEX_FS, underU, { pre: true })), 3);
  let underTex: CanvasTexture | null = null;

  /* 5 Pillars. */
  const pilGeo = new InstancedBufferGeometry();
  pilGeo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2));
  pilGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const P = { p0: new Inst(pilGeo, 'aP0', 4, 256), p1: new Inst(pilGeo, 'aP1', 4, 256), top: new Inst(pilGeo, 'aTop', 3, 256), side: new Inst(pilGeo, 'aSide', 3, 256), rest: new Inst(pilGeo, 'aRest', 3, 256), band: new Inst(pilGeo, 'aBand', 3, 256), out: new Inst(pilGeo, 'aOut', 4, 256), ring: new Inst(pilGeo, 'aRing', 4, 256), ring2: new Inst(pilGeo, 'aRing2', 2, 256) };
  const pilU = { uInk: { value: [0, 0, 0] }, uSurface: { value: [255, 255, 255] }, uLit: { value: [255, 200, 0] }, uDiscPx: { value: 0 } };
  keep(new Mesh(pilGeo, mat(PILLAR_VS, PILLAR_FS, pilU, { depth: true })), 5);

  /* 6 Trees. */
  const treeGeo = new InstancedBufferGeometry();
  treeGeo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2));
  treeGeo.setIndex([0, 1, 2, 0, 2, 3]);
  let treeAttr: InstancedBufferAttribute | null = null;
  let treeKey: object | null = null;
  const treeU = { uTrunk: { value: [0, 0, 0] }, uTree: { value: [0, 0, 0] }, uShade: { value: [0, 0, 0] }, uLight: { value: [0, 0, 0] }, uLift: { value: 1 } };
  const treeMesh = keep(new Mesh(treeGeo, mat(TREE_VS, TREE_FS, treeU, { depth: true })), 5);

  /* 7 Helpers. */
  const helpGeo = new InstancedBufferGeometry();
  helpGeo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2));
  helpGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const hAttr = new Inst(helpGeo, 'aH', 4, 64);
  let helpTex: DataTexture | null = null;
  const helpU = { uPaths: { value: null as DataTexture | null }, uT: { value: 0 }, uFill: { value: [0, 0, 0] }, uInk: { value: [0, 0, 0] }, uEmpty: { value: [255, 255, 255] } };
  const helpMesh = keep(new Mesh(helpGeo, mat(HELPER_VS, HELPER_FS, helpU)), 7);

  /* Relief texture (R8, linear). */
  let reliefTex: DataTexture | null = null;
  let reliefKey = '';
  const emptyRelief = new DataTexture(new Uint8Array([0]), 1, 1, RedFormat, UnsignedByteType);
  emptyRelief.needsUpdate = true;
  view.uRelief.value = emptyRelief;

  const stats = { pillars: 0, lanes: 0, trees: 0, helpers: 0, underUploads: 0, groundUploads: 0 };
  let lastMs = 0;
  let size = { w: 0, h: 0, dpr: 0 };

  const setView = (f: MapFrame) => {
    const v = f.view;
    view.uRot.value = [v.ca, v.sa, v.fore, v.lift];
    view.uCam.value = [v.s, v.cx, v.cy, 0];
    view.uScreen.value = [f.w, f.h, v.ox, v.oy];
    view.uDepth.value = [f.dmid, f.dspan];
  };

  const setLanes = (f: MapFrame) => {
    const L = f.lanes;
    if (L === null) { laneCount = 0; return; }
    if (L.key === laneKey) return;
    laneKey = L.key;
    /* In the 2D painter's order: by rank, a route's casing under it. */
    const order = [...L.lanes].sort((a, b) => a.rank - b.rank);
    let n = 0;
    for (const l of order) n += Math.max(0, l.pts.length / 2 - 1) * (l.casing === null ? 1 : 2);
    lSeg.ensure(n); lStyle.ensure(n); lCol.ensure(n);
    let k = 0;
    const put = (l: (typeof order)[number], col: readonly number[], width: number, dash: readonly number[]) => {
      let along = 0;
      for (let i = 2; i < l.pts.length; i += 2) {
        const ax = l.pts[i - 2]!, ay = l.pts[i - 1]!, bx = l.pts[i]!, by = l.pts[i + 1]!;
        lSeg.arr.set([ax, ay, bx, by], k * 4);
        lStyle.arr.set([width, dash.length >= 2 ? dash[0]! : 0, dash.length >= 2 ? dash[1]! : 0, along], k * 4);
        lCol.arr.set(col, k * 3);
        along += Math.hypot(bx - ax, by - ay);
        k += 1;
      }
    };
    /* Groups in order: per rank, every casing first, then the strokes (as the 2D painter strokes one path per group). */
    let i = 0;
    while (i < order.length) {
      let j = i;
      while (j < order.length && order[j]!.rank === order[i]!.rank) j += 1;
      for (let q = i; q < j; q += 1) { const l = order[q]!; if (l.casing !== null) put(l, l.casing, l.width + 3, []); }
      for (let q = i; q < j; q += 1) { const l = order[q]!; put(l, l.colour, l.width, l.dash); }
      i = j;
    }
    laneCount = k;
    lSeg.done(k); lStyle.done(k); lCol.done(k);
  };

  const setGround = (f: MapFrame) => {
    const g = f.ground;
    groundMesh.visible = g !== null;
    if (g === null) return;
    let e = groundTex.get(g.canvas);
    if (e === undefined || e.w !== g.canvas.width || e.h !== g.canvas.height) {
      e?.tex.dispose();
      const tex = new CanvasTexture(g.canvas);
      tex.minFilter = LinearFilter; tex.magFilter = LinearFilter; tex.generateMipmaps = false;
      tex.premultiplyAlpha = true;
      e = { tex, ver: null, w: g.canvas.width, h: g.canvas.height };
      groundTex.set(g.canvas, e);
    }
    if (e.ver !== g.ver) { e.ver = g.ver; e.tex.needsUpdate = true; stats.groundUploads += 1; }
    groundU.uTex.value = e.tex;
    groundU.uBox.value = [g.x0, g.y0, g.x1, g.y1];
  };

  const setRelief = (f: MapFrame) => {
    const r = f.relief;
    if (r === null || r.amp <= 0.01) { view.uHill.value = 0; return; }
    if (r.key !== reliefKey) {
      reliefKey = r.key;
      reliefTex?.dispose();
      const data = new Uint8Array(r.nx * r.ny);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.round(Math.max(0, Math.min(1, r.h[i]!)) * 255);
      reliefTex = new DataTexture(data, r.nx, r.ny, RedFormat, UnsignedByteType);
      reliefTex.magFilter = LinearFilter; reliefTex.minFilter = LinearFilter;
      reliefTex.flipY = false;
      reliefTex.needsUpdate = true;
    }
    view.uRelief.value = reliefTex;
    /* `reliefOf` samples at x0 + i · cell; a texel's centre is at (i + 0.5) / n — so the box starts half a cell before x0. */
    view.uReliefBox.value = [r.x0 - r.cell / 2, r.y0 - r.cell / 2, 1 / (r.nx * r.cell), 1 / (r.ny * r.cell)];
    view.uHill.value = r.amp;
  };

  const setPillars = (f: MapFrame) => {
    const list: readonly FramePillar[] = f.pillars;
    const n = list.length;
    for (const a of Object.values(P)) a.ensure(n);
    for (let i = 0; i < n; i += 1) {
      const p = list[i]!;
      const flags = (p.lifted ? 1 : 0) | (p.dot ? 2 : 0) | (p.plainTop ? 4 : 0) | (p.h > 0.5 ? 8 : 0);
      P.p0.arr.set([p.x, p.y, p.r, p.h], i * 4);
      P.p1.arr.set([p.nDisc, flags, p.alpha, p.depth], i * 4);
      P.top.arr.set(p.top, i * 3); P.side.arr.set(p.side, i * 3); P.rest.arr.set(p.rest, i * 3); P.band.arr.set(p.band, i * 3);
      P.out.arr.set(p.outline === null ? [0, 0, 0, 0] : [p.outline[0], p.outline[1], p.outline[2], p.outlineW], i * 4);
      P.ring.arr.set([p.ring, p.levels, p.level, p.from], i * 4);
      P.ring2.arr.set([p.flash, p.share], i * 2);
    }
    for (const a of Object.values(P)) a.done(n);
    pilGeo.instanceCount = n;
    pilU.uDiscPx.value = f.discPx;
    stats.pillars = n;
    void clipDepth;
  };

  const setTrees = (f: MapFrame) => {
    const t = f.trees;
    treeMesh.visible = t !== null && f.treesUpright;
    if (t === null) return;
    if (t.key !== treeKey) {
      treeKey = t.key;
      treeAttr = new InstancedBufferAttribute(t.data, 3);
      treeGeo.setAttribute('aTree', treeAttr);
    }
    treeGeo.instanceCount = t.data.length / 3;
    stats.trees = treeMesh.visible ? t.data.length / 3 : 0;
  };

  const setHelpers = (f: MapFrame) => {
    const h = f.helpers;
    helpMesh.visible = h !== null && h.paths.length > 0;
    if (h === null || h.paths.length === 0) { stats.helpers = 0; return; }
    const rows = h.paths.length;
    if (helpTex === null || helpTex.image.height < rows) {
      helpTex?.dispose();
      let cap = 16; while (cap < rows) cap *= 2;
      helpTex = new DataTexture(new Float32Array(HELPER_PTS * cap * 4), HELPER_PTS, cap, RGBAFormat, FloatType);
      helpTex.magFilter = NearestFilter; helpTex.minFilter = NearestFilter; helpTex.flipY = false;
    }
    const data = helpTex.image.data as Float32Array;
    hAttr.ensure(rows);
    h.paths.forEach((path, r) => {
      const pts = path.length / 2;
      /* Thin a long path evenly (its first and last point kept). */
      const take = Math.min(HELPER_PTS, pts);
      for (let k = 0; k < take; k += 1) {
        const src = take === pts ? k : Math.round((k * (pts - 1)) / (take - 1));
        data[(r * HELPER_PTS + k) * 4] = path[src * 2]!;
        data[(r * HELPER_PTS + k) * 4 + 1] = path[src * 2 + 1]!;
      }
      hAttr.arr.set([r, take, h.states[r] ?? 2, r], r * 4);
    });
    helpTex.needsUpdate = true;
    hAttr.done(rows);
    helpGeo.instanceCount = rows;
    helpU.uPaths.value = helpTex;
    helpU.uT.value = h.t;
    helpU.uFill.value = [...h.fill]; helpU.uInk.value = [...h.ink]; helpU.uEmpty.value = [...h.empty];
    stats.helpers = rows;
  };

  const setUnder = (f: MapFrame) => {
    underMesh.visible = f.under !== null;
    if (f.under === null) return;
    if (underTex === null || underTex.image !== f.under || underTex.image.width !== f.under.width || underTex.image.height !== f.under.height) {
      underTex?.dispose();
      underTex = new CanvasTexture(f.under);
      underTex.minFilter = LinearFilter; underTex.magFilter = LinearFilter; underTex.generateMipmaps = false;
      underTex.premultiplyAlpha = true;
    }
    underTex.needsUpdate = true;
    stats.underUploads += 1;
    underU.uTex.value = underTex;
  };

  /* Compile every program now, off the first frame (KHR_parallel_shader_compile where available). */
  const ready = renderer.compileAsync(scene, camera).then(() => undefined, () => undefined);

  return {
    ready,
    get lastMs() { return lastMs; },
    stats,
    draw(f: MapFrame) {
      if (disposed) return;
      const t0 = performance.now();
      if (size.w !== f.w || size.h !== f.h || size.dpr !== f.dpr) { size = { w: f.w, h: f.h, dpr: f.dpr }; renderer.setPixelRatio(f.dpr); renderer.setSize(f.w, f.h, false); }
      setView(f);
      seaU.uG.value = [f.sea.g0[0], f.sea.g0[1], f.sea.g1[0], f.sea.g1[1]];
      seaU.uC0.value = [...f.sea.c0]; seaU.uC1.value = [...f.sea.c1]; seaU.uC2.value = [...f.sea.c2];
      seaU.uPx.value = [f.dpr, f.h, 0];
      setGround(f);
      setRelief(f);
      setLanes(f);
      laneMesh.visible = f.lanes !== null && laneCount > 0;
      laneGeo.instanceCount = laneCount;
      laneU.uS.value = f.view.s;
      stats.lanes = laneMesh.visible ? laneCount : 0;
      setUnder(f);
      pilU.uInk.value = [...f.colours.ink]; pilU.uSurface.value = [...f.colours.surface]; pilU.uLit.value = [...f.colours.lit];
      setPillars(f);
      treeU.uTrunk.value = [...f.colours.trunk]; treeU.uTree.value = [...f.colours.tree]; treeU.uShade.value = [...f.colours.treeShade]; treeU.uLight.value = [...f.colours.treeLight];
      treeU.uLift.value = f.view.lift;
      setTrees(f);
      setHelpers(f);
      renderer.render(scene, camera);
      lastMs = performance.now() - t0;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      canvas.removeEventListener('webglcontextlost', lost);
      scene.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as RawShaderMaterial).dispose(); } });
      for (const e of groundTex.values()) e.tex.dispose();
      underTex?.dispose(); helpTex?.dispose(); reliefTex?.dispose(); emptyRelief.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
