/**
 * ORBIS TOWN — THE SHADERS. Light, grass, rock, sand, hillshade, sea and haze are copied from the earlier world (`map3d/gl/m3Shaders.ts`, `m3Own.ts`) and
 * trimmed to what a town needs, so that it is the same land in the same light. New: what `cover.paint` laid on the ground (ways, paving, yards, shadows) and
 * the surfaces of the houses (tiles, bricks, plaster, boards, windows). All patterns fade where a pixel is larger than they are (`sm`: smoothstep that may also fall).
 */

/* From afar all of it is a flat map: heights count only by uRise, and what lies on the ground lies a hair above it, one sheet over the other. */
const RISE = /* glsl */ `
uniform float uRise;
uniform float uLift;
float laid(float y, float sheet) { return y * uRise + (1.0 - uRise) * uLift * sheet; }
`;

const LIGHT = /* glsl */ `
uniform float uRise;
uniform vec3 uPaper;
uniform vec3 uInk;
uniform float uPx;
uniform vec3 uSun;
uniform vec3 uSunCol;
uniform vec3 uSkyCol;
uniform vec3 uBounce;
uniform vec3 uFogCol;
uniform vec2 uFog;
uniform vec3 uAir;
uniform float uNight;
float sm(float a, float b, float x);
vec3 rimmed(vec3 c, vec3 n, vec3 wp) { float v = 1.0 - abs(dot(n, normalize(cameraPosition - wp))); return c * (1.0 - 0.3 * v * v * v); }
vec3 shade(vec3 c, vec3 n, float ao, float sun) {
  float d = max(dot(n, uSun), 0.0) * sun;
  vec3 hemi = mix(uBounce, uSkyCol, n.y * 0.5 + 0.5);
  return c * (hemi * ao + uSunCol * d * mix(0.55, 1.0, ao));
}
vec3 fogged(vec3 c, vec3 wp) {
  float dd = distance(wp, cameraPosition);
  return mix(c, uFogCol, max(sm(uFog.x, uFog.y, dd), sm(uAir.x, uAir.y, dd) * uAir.z));
}
float sm(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
`;

export const TERRAIN_VS = /* glsl */ `
attribute vec3 aLand;
attribute vec4 aTint;
attribute vec2 aCoarse;
attribute vec2 aBent;
uniform vec2 uMorph;
${RISE}
varying vec2 vBent;
varying vec4 vTint;
varying vec3 vW;
varying vec3 vN;
varying float vShore;
varying float vWood;
varying float vAo;
void main() {
  /* Further away it goes over into the next coarser piece, so nothing jumps when that one takes its place; the seam hangs down (aCoarse.y). */
  vec3 p = position; p.y = mix(p.y, aCoarse.x, clamp((distance(p, cameraPosition) - uMorph.x) / (uMorph.y - uMorph.x), 0.0, 1.0)) - aCoarse.y; p.y = laid(p.y, 1.0);
  vec4 w = vec4(p, 1.0); vBent = aBent;
  vTint = aTint; vW = w.xyz; vN = normal; vShore = aLand.x; vWood = aLand.y; vAo = aLand.z;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const TERRAIN_FS = /* glsl */ `
${LIGHT}
uniform sampler2D uGrass;
uniform sampler2D uCover;
uniform float uHas;
varying vec4 vTint;
uniform vec4 uBox;
uniform vec3 uGrassC;
uniform vec3 uSand;
uniform vec3 uRock;
uniform vec3 uEarth;
uniform vec3 uPave;
uniform float uHill;
uniform float uTintK;
/* The map: the cities near this piece (place, reach, land they belong to) with the colour of that land and how much is known there. */
uniform vec4 uCities[REALMS];
uniform vec4 uRealm[REALMS];
uniform int uMany;
uniform float uPlan;
uniform vec3 uTownC;
uniform vec3 uAtSea;
varying vec2 vBent;
varying vec3 vW;
varying vec3 vN;
varying float vShore;
varying float vWood;
varying float vAo;
const float TILE = 52.0;
vec2 grassAt(vec2 g) {
  vec2 a = texture2D(uGrass, g / TILE).rg;
#ifdef LEAN
  return vec2(a.x / 0.5, a.y);
#else
  vec2 b = texture2D(uGrass, mat2(0.819, -0.574, 0.574, 0.819) * g / (TILE * 1.73) + 0.37).rg;
  vec2 m = mix(a, b, sm(0.35, 0.65, vnoise(abs(mod(g, 8192.0) - 4096.0) / 70.0)));
  return vec2(m.x / 0.5, m.y);
#endif
}
/**
 * The flat map: every land in its colour, the fuller the more is known; its border as a band, the one between two cities as a hair; slopes only hinted at.
 * From afar a town is the ground built on: it grows from its middle with what is won there, until the towns meet and are one. Nearer it gives way to the houses.
 */
vec3 atlas(vec2 uv) {
  float v1 = 1e18, v2 = 1e18, v3 = 1e18, kin = -1.0, reach = 1.0, mid = 0.0; vec4 own = vec4(uPaper, 0.0); vec2 d1 = vec2(1.0, 0.0), d2 = -d1, d3 = -d1;
  for (int i = 0; i < uMany; i++) { vec2 d = uCities[i].xy - vBent; float v = dot(d, d) - uCities[i].z * uCities[i].z; if (v < v1) { v2 = v1; d2 = d1; v1 = v; d1 = d; own = uRealm[i]; kin = uCities[i].w; reach = uCities[i].z; } else if (v < v2) { v2 = v; d2 = d; } }
  for (int i = 0; i < uMany; i++) if (uCities[i].w != kin) { vec2 d = uCities[i].xy - vBent; float v = dot(d, d) - uCities[i].z * uCities[i].z; if (v < v3) { v3 = v; d3 = d; } }
  mid = length(d1);
  /* In units of ground, then in pixels: a line is equally thick everywhere. */
  float next = (v2 - v1) / (2.0 * max(length(d2 - d1), 1.0)), near = next / uPx, land = (v3 - v1) / (2.0 * max(length(d3 - d1), 1.0) * uPx), coast = vShore / max(fwidth(vShore), 1e-3);
  vec3 col = mix(uPaper, own.rgb, 0.16 + 0.5 * own.a);
  vec3 n = normalize(vec3(vN.x, vN.y * 0.7, vN.z));
  col *= clamp(1.0 + 0.3 * (dot(n, vec3(-0.5, 0.7, 0.5)) - 0.7), 0.9, 1.06);
  col *= mix(vec3(1.0), vec3(0.95, 0.98, 0.935), sm(0.1, 0.8, vWood));
  col = mix(col, own.rgb * 0.92, 0.5 * sm(15.0, 1.0, min(land, coast * 1.2)));
  col = mix(col, uInk, 0.26 * sm(1.1, 0.3, near)); col = mix(col, uInk, 0.55 * sm(1.7, 0.7, land));
  /* The ground of a town, and its lanes. */
  col = mix(col, mix(uPaper, own.rgb, 0.1), 0.55 * sm(1.25, 0.6, mid / reach));
  float grown = (1.03 + 0.2 * sm(0.3, 0.04, next / reach)) * sqrt(own.a) + 0.16 * (vnoise(vBent / (reach * 0.22)) - 0.5) * step(0.001, own.a), edge = uPx * 1.2 / reach;
  float built = sm(edge, -edge, mid / reach - grown) * sm(0.4, 1.6, next / max(uPx, 3.0)) * step(0.0, vShore - 3.0) * (1.0 - uPlan);
  col = mix(col, uTownC * (0.96 + 0.08 * vnoise(vBent / 46.0)), built * 0.92);
  if (uHas > 0.5) { vec4 cv = texture2D(uCover, uv); col = mix(col, mix(uPaper, vec3(1.0), uPaper.r > 0.5 ? 0.7 : 0.34), 0.9 * uPlan * max(sm(0.2, 0.6, cv.r), sm(0.25, 0.7, cv.b))); }
  /* The line of the coast goes over softly into the water. */
  return mix(uAtSea * 1.05, mix(col, uInk, 0.6 * sm(1.6, 0.5, coast)), sm(-1.2, -0.1, coast));
}
void main() {
  vec2 g = vec2(vW.x, -vW.z);
  if (uRise < 1.0 && vShore < -1.3 * fwidth(vShore) * (1.0 - uRise)) discard;
  if (uRise <= 0.0) { gl_FragColor = vec4(atlas((g - uBox.xy) / uBox.zw), 1.0); return; }
  vec2 q = abs(mod(g, 8192.0) - 4096.0);
  vec2 uv = (g - uBox.xy) / uBox.zw;
  float inBox = uHas;
  /* The land of each quarter has a breath of its own colour, as the regions of the earlier world. */
  vec4 own = vTint;
  float edge = own.a;
  float m = 0.65 * vnoise(q / 240.0) + 0.35 * vnoise(mat2(0.8, -0.6, 0.6, 0.8) * q / 90.0 + 17.0);
  vec3 tint = uGrassC * (1.0 + 0.16 * (m - 0.5)) * (1.0 + 0.05 * clamp(vW.y / 120.0, 0.0, 1.0));
  tint = mix(tint, own.rgb, edge * uTintK);
  tint = mix(tint, tint * vec3(0.66, 0.74, 0.62), vWood * 0.8);
  vec3 fn = normalize(cross(dFdx(vW), dFdy(vW)));
  if (fn.y < 0.0) fn = -fn;
  vec3 n = normalize(mix(normalize(vN), fn, sm(0.990, 0.997, fn.y)));
  float steep = sm(0.24, 0.52, 1.0 - n.y + 0.1 * (vnoise(q / 13.0) - 0.5)) * sm(1.0, 6.0, vShore);
  /* From far off the blades melt into one green, and the woods are one dark cover of crowns. */
  float pg = max(fwidth(g.x), fwidth(g.y));
  vec2 gr = mix(grassAt(g), vec2(1.0, 0.5), sm(0.5, 2.2, pg));
  float crowns = sm(0.16, 0.5, vWood + 0.34 * (vnoise(q / 19.0) - 0.5) + 0.22 * (vnoise(q / 61.0) - 0.5)) * sm(1.2, 3.6, pg);
  tint = mix(tint, uGrassC * mix(vec3(0.42, 0.56, 0.42), vec3(0.62, 0.76, 0.52), vnoise(q / 8.0) * sm(7.0, 2.5, pg) + 0.5 * sm(2.5, 7.0, pg)), crowns * mix(0.86, 0.5, sm(9.0, 45.0, pg)));
  tint *= mix(1.0, gr.x, 0.44 * (1.0 - steep * 0.7));
  tint *= mix(vec3(1.0), mix(vec3(0.955, 1.0, 1.015), vec3(1.055, 1.023, 0.923), gr.y), 0.6);
  vec3 col = tint;
  /* Rock: layers that run through a cliff. */
  float layer = vnoise(vec2(vW.y * 0.34 + 2.0 * vnoise(q / 50.0), dot(q, vec2(0.7)) / 90.0)) * 0.6 + vnoise(vec2(vW.y * 1.1 + vnoise(q / 21.0), dot(q, vec2(0.7)) / 40.0)) * 0.4;
  vec3 rock = uRock * (0.8 + 0.3 * layer) * (0.84 + 0.3 * vnoise(vec2(q.x - q.y, vW.y * 0.6) / 9.0));
  col = mix(col, rock, steep * 0.86);
  float sand = (1.0 - sm(0.0, 17.0, vShore + 7.0 * (vnoise(q / 23.0) - 0.5))) * (1.0 - steep * 0.5);
  col = mix(col, uSand * (0.95 + 0.1 * gr.x * 0.5), sand);
  col *= mix(1.0, 0.8, 1.0 - sm(-9.0, -1.5, vShore));
  /* What the people of the town laid on it. The edge of a way is never a clean line. */
  float shadow = 0.0;
  if (inBox > 0.5) {
    vec2 w1 = vec2(vnoise(q / 5.0), vnoise(q / 5.0 + 31.0)) - 0.5;
    vec4 cv = texture2D(uCover, uv + w1 * 3.4 / uBox.zw);
    shadow = texture2D(uCover, uv).a;
    float worn = sm(0.22, 0.8, cv.r * (0.72 + 0.5 * vnoise(q / 9.0)) + 0.1 * (gr.x - 1.0));
    float px = fwidth(g.x) + fwidth(g.y);
    vec3 earth = uEarth * (0.9 + 0.2 * vnoise(q / 3.1)) * (0.94 + 0.12 * vnoise(q / 17.0));
    col = mix(col, earth, worn * 0.92);
    float pav = sm(0.3, 0.75, cv.b);
    vec2 cs = vec2(q.x + 0.9 * vnoise(q / 4.0), q.y) / 2.3; float row = floor(cs.y); cs.x += 0.5 * mod(row, 2.0);
    vec2 cf = fract(cs) - 0.5;
    float stone = sm(0.5, 0.36, max(abs(cf.x), abs(cf.y)));
    float one = hash21(vec2(floor(cs.x), row));
    vec3 pave = uPave * mix(0.98, mix(0.74, 0.92 + 0.2 * one, stone), sm(1.6, 0.5, px)) * (0.93 + 0.14 * vnoise(q / 13.0));
    col = mix(col, pave, pav);
    /* Flowers where nothing is built yet. */
    float fl = cv.g * (1.0 - worn);
    vec2 fc = floor(q / 1.9); float fh = hash21(fc); vec2 fp = fract(q / 1.9) - vec2(0.3 + 0.4 * hash21(fc + 7.0), 0.3 + 0.4 * hash21(fc + 3.0));
    float dotF = sm(0.3, 0.16, length(fp)) * step(0.8, fh) * sm(0.25, 0.6, fl) * sm(2.4, 0.8, px);
    vec3 fcol = fh > 0.94 ? vec3(0.97, 0.95, 0.9) : fh > 0.87 ? vec3(0.96, 0.8, 0.34) : vec3(0.78, 0.5, 0.72);
    col = mix(col, col * vec3(1.1, 1.06, 0.84), fl * 0.55);
    col = mix(col, fcol, dotF * 0.85);
  }
  vec2 hz = normalize(uSun.xz + vec2(1e-5));
  vec3 L = vec3(hz.x * 0.866, 0.5, hz.y * 0.866);
  col *= clamp(1.0 + uHill * (dot(n, L) - L.y), 0.55, 1.16);
  col *= 1.0 + max(vAo - 1.0, 0.0) * 0.35;
  vec3 c = shade(col, normalize(n + vec3(0.0, 0.7, 0.0)), min(vAo, 1.0) * (1.0 - 0.24 * shadow), 1.0 - 0.96 * shadow);
  c = fogged(c, vW);
  gl_FragColor = vec4(uRise < 1.0 ? mix(atlas(uv), c, uRise) : c, 1.0);
}
`;

export const SEA_VS = /* glsl */ `
attribute float aShore;
varying float vShore;
varying vec3 vW;
void main() { vShore = aShore; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }
`;
export const SEA_FS = /* glsl */ `
${LIGHT}
varying float vShore;
uniform vec3 uWater;
uniform vec3 uSand;
uniform vec3 uAtSea;
uniform float uTime;
varying vec3 vW;
/** On the map: still water, lighter along the coast in two steps. */
vec3 atlas() {
  float d = -vShore / uPx;
  return uAtSea * (1.0 + 0.05 * sm(11.0, 7.0, d));
}
void main() {
  if (uRise <= 0.0) { gl_FragColor = vec4(atlas(), 1.0); return; }
  vec2 g = vec2(vW.x, -vW.z);
  float d = max(vShore, -128.0);
  float shelf = sm(-122.0, -6.0, d);
  float shallow = shelf * shelf * (3.0 - 2.0 * shelf);
  vec3 near = mix(mix(uWater, uSand, 0.42), vec3(0.62, 0.86, 0.84) * (0.55 + 0.45 * dot(uWater, vec3(0.333))), 0.18) * 1.06;
  vec3 col = mix(mix(uWater * 0.8, uWater * 0.96, sm(0.0, 0.55, shallow)), near, shallow * shallow * shallow);
  vec3 n = normalize(vec3(sin(g.x * 0.045 + uTime * 0.55) * 0.05 + sin((g.x + g.y) * 0.021 - uTime * 0.33) * 0.04, 1.0, sin(g.y * 0.052 - uTime * 0.42) * 0.05 + sin((g.x - g.y) * 0.017 + uTime * 0.27) * 0.04));
  vec3 v = normalize(cameraPosition - vW);
  col = mix(col, uSkyCol * 1.3, pow(1.0 - max(dot(v, n), 0.0), 4.0) * 0.45);
  col += uSunCol * pow(max(dot(reflect(-v, n), uSun), 0.0), 80.0) * 0.22;
  float foam = (1.0 - sm(0.0, 3.5 + fwidth(d), abs(d + 3.0 + 1.5 * vnoise(g / 14.0)))) / (1.0 + fwidth(d) * 0.12);
  col = mix(col, vec3(1.0), foam * 0.4); col = fogged(col * (uSkyCol + uSunCol * 0.6), vW);
  gl_FragColor = vec4(uRise < 1.0 ? mix(atlas(), col, uRise) : col, 1.0);
}
`;

/* A brook: the same water, lighter at its banks. */
export const BROOK_VS = /* glsl */ `
attribute vec3 aFlow;
${RISE}
varying vec3 vW;
varying vec3 vFlow;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); w.y = laid(w.y, 1.6); vW = w.xyz; vFlow = aFlow; gl_Position = projectionMatrix * viewMatrix * w; /* Coarse land far away never covers it. */ gl_Position.z -= 0.0012 * gl_Position.w; }
`;
export const BROOK_FS = /* glsl */ `
${LIGHT}
uniform vec3 uWater;
uniform vec3 uAtSea;
uniform float uTime;
varying vec3 vW;
varying vec3 vFlow;
void main() {
  float streak = vnoise(vec2(vFlow.x * 3.5, vFlow.y * 0.09 - uTime * 0.4)) * 0.6 + vnoise(vec2(vFlow.x * 9.0, vFlow.y * 0.2 - uTime * 0.8)) * 0.4;
  vec3 col = mix(uWater * 0.94, uWater * 1.06 + 0.02, streak);
  col = mix(col, vec3(0.9, 0.95, 0.95), sm(0.74, 0.95, streak) * 0.3);
  /* At its mouth it is lost in the sea. */
  gl_FragColor = vec4(mix(uAtSea * vec3(0.78, 0.88, 0.97), fogged(col * (uSkyCol + uSunCol * 0.6), vW), uRise), vFlow.z);
}
`;

export const HOUSE_VS = /* glsl */ `
attribute vec3 aCol;
attribute vec4 aMat;
uniform vec2 uSink;
${RISE}
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying vec4 vM;
void main() {
  vec3 p = position;
  p.y -= uSink.x;
  vec4 w = modelMatrix * vec4(p, 1.0); w.y = laid(w.y, 3.0);
  vW = w.xyz; vN = mat3(modelMatrix) * normal; vC = aCol; vM = aMat;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const HOUSE_FS = /* glsl */ `
${LIGHT}
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying vec4 vM;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 c = vC;
  vec2 u = vM.yz;
  float px = max(fwidth(u.x), fwidth(u.y));
  float m = floor(vM.x + 0.5);
  if (m == 1.0) {
    float fade = sm(1.1, 0.35, px);
    float row = floor(u.y / 1.5); vec2 f = vec2(fract(u.x / 1.3 + 0.5 * mod(row, 2.0)), fract(u.y / 1.5));
    float one = hash21(vec2(floor(u.x / 1.3 + 0.5 * mod(row, 2.0)), row));
    c *= mix(1.0, (0.82 + 0.3 * one) * (0.72 + 0.34 * sm(0.0, 0.35, f.y)) * (0.86 + 0.16 * sm(0.0, 0.16, min(f.x, 1.0 - f.x))), fade);
    c *= 0.9 + 0.2 * vnoise(u / 6.0);
  } else if (m == 2.0) {
    float fade = sm(0.75, 0.25, px);
    float row = floor(u.y / 0.9); float x = u.x / 2.0 + 0.5 * mod(row, 2.0); vec2 f = vec2(fract(x), fract(u.y / 0.9));
    float mortar = max(sm(0.1, 0.04, min(f.x, 1.0 - f.x)), sm(0.2, 0.1, min(f.y, 1.0 - f.y)));
    c = mix(c, mix(c * (0.84 + 0.34 * hash21(vec2(floor(x), row))), vec3(0.78, 0.72, 0.64), mortar * 0.7), fade);
    c *= 0.93 + 0.14 * vnoise(u / 7.0);
  } else if (m == 3.0) {
    c *= 0.93 + 0.12 * vnoise(u / 3.0); c *= mix(0.9, 1.0, sm(0.0, 7.0, u.y));
  } else if (m == 4.0) {
    float fade = sm(0.9, 0.3, px); float y = u.y / 1.25; float f = fract(y);
    c *= mix(1.0, (0.86 + 0.26 * hash21(vec2(floor(y), 3.0))) * (0.68 + 0.34 * sm(0.0, 0.16, f)), fade);
  } else if (m == 6.0) {
    float fade = sm(1.2, 0.4, px); float row = floor(u.y / 1.7); float x = u.x / 2.7 + 0.37 * row; vec2 f = vec2(fract(x), fract(u.y / 1.7));
    float gap = max(sm(0.1, 0.03, min(f.x, 1.0 - f.x)), sm(0.14, 0.05, min(f.y, 1.0 - f.y)));
    c *= mix(1.0, (0.84 + 0.3 * hash21(vec2(floor(x), row))) * (1.0 - 0.3 * gap), fade);
  } else if (m == 7.0) {
    c *= 0.74 + 0.42 * vnoise(vec2(u.x * 2.4, u.y * 0.5));
  }
  vec3 lit = rimmed(shade(c, n, 1.0, 1.0), n, vW);
  if (m == 5.0) {
    /* A window: a cross of wood before it; lit, it is a light of its own. */
    float cross_ = max(sm(0.07, 0.04, abs(u.x - 0.5)), sm(0.05, 0.03, abs(u.y - 0.56)));
    float g = vM.w;
    /* By day the sky stands in it; when it gets dark there is light behind it, little in one that is half closed. */
    vec3 glass = mix(vec3(0.2, 0.25, 0.3), vec3(0.5, 0.6, 0.68), sm(0.1, 1.0, u.y + 0.25 * sin(vW.x + vW.z)) * (g > 0.5 ? 1.0 : 0.45)) * (uSkyCol + uSunCol * 0.35) * 1.25;
    vec3 warm = vec3(1.0, 0.86, 0.58) * 1.14; warm = mix(warm, warm * vec3(1.06, 0.9, 0.62), sm(0.75, 0.0, u.y));
    glass = mix(glass, warm, uNight * (g > 0.5 ? 0.95 : g * 3.2));
    lit = mix(glass, lit * 0.8, cross_ * sm(0.3, 0.08, px));
  }
  gl_FragColor = vec4(mix(mix(vC, uInk, 0.25), fogged(lit, vW), uRise), 1.0);
}
`;

/* Many of the same: trees, people. */
export const MANY_VS = /* glsl */ `
attribute float aPart;
attribute vec4 aTint;
uniform float uTime;
uniform float uTree;
uniform vec3 uTrunk;
${RISE}
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
void main() {
  vec3 p = position;
#ifdef SWAY
  float ph = float(gl_InstanceID) * 1.731; float k = max(p.y, 0.0);
  p.x += sin(uTime * 1.3 + ph) * 0.02 * k * k; p.z += cos(uTime * 1.1 + ph * 0.7) * 0.014 * k * k;
  /* Further away fewer and larger ones stand for all; the pieces of land take turns where the others have gone already. */
  float far = distance(instanceMatrix[3].xyz, cameraPosition) / uTree;
  float t1 = smoothstep(0.72, 0.98, far), t2 = smoothstep(1.44, 1.96, far), t3 = smoothstep(2.9, 3.9, far);
  p *= (1.0 - (aTint.w > 0.42 ? t1 : aTint.w > 0.13 ? t2 : t3)) * (1.0 + 0.28 * t1) * (1.0 + 0.4 * t2) * uRise;
#endif
  vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0); w.y = laid(w.y, 4.0);
  vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal);
  vC = aPart < 0.5 ? aTint.rgb * (0.86 + 0.28 * clamp(p.y, 0.0, 1.0)) : aPart < 1.5 ? uTrunk : vec3(0.93, 0.78, 0.62);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
export const MANY_FS = /* glsl */ `
${LIGHT}
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
void main() {
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  gl_FragColor = vec4(fogged(rimmed(shade(vC, n, 1.0, 1.0), n, vW), vW), 1.0);
}
`;

/* Light from a door or a window on the ground before it, by night. */
export const POOL_VS = /* glsl */ `
varying vec2 vU;
void main() { vU = position.xz * 2.0; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }
`;
export const POOL_FS = /* glsl */ `
uniform float uNight;
varying vec2 vU;
void main() { float r = 1.0 - smoothstep(0.0, 1.0, length(vU)); gl_FragColor = vec4(vec3(1.0, 0.72, 0.36) * r * r * 0.55 * uNight, 1.0); }
`;

/* A house seen from further off: one body with a roof, as large and as coloured as the real one; on the flat map its ground plan, in the colour of how it stands. */
export const ROOF_VS = /* glsl */ `
attribute float aPart;
attribute vec4 iAt;
attribute vec4 iSize;
attribute vec4 iWall;
attribute vec4 iRoof;
uniform float uPlan;
${RISE}
varying vec3 vPlan;
/* Won; waits to be repeated; forgotten; begun; can be built; not yet. */
vec3 plan(float s) { return s < 0.5 ? vec3(0.74, 0.37, 0.27) : s < 1.5 ? vec3(0.88, 0.6, 0.4) : s < 2.5 ? vec3(0.56, 0.53, 0.52) : s < 3.5 ? vec3(0.83, 0.71, 0.5) : s < 4.5 ? vec3(0.98, 0.79, 0.3) : vec3(0.79, 0.79, 0.71); }
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying vec3 vU;
void main() {
  /* Where nobody has built yet there is a plot on the map and nothing in the town. */
  float keep = step(0.001, iSize.y) * mix(1.0, 1.0 - uRise, step(3.5, iRoof.a)) * mix(uPlan, 1.0, uRise);
  float c = sin(iAt.w), d = cos(iAt.w);
  vec3 p = position;
  float roof = step(0.5, aPart);
  vec3 q = vec3(p.x * iSize.x, p.y < 0.5 ? -4.0 : p.y < 1.5 ? iSize.y : iSize.y + iSize.w, p.z * iSize.z);
  if (roof > 0.5) { q.x *= 1.1; q.z *= 1.08; }
  vU = vec3(aPart < 0.5 ? (abs(normal.x) > 0.5 ? p.z * iSize.z : p.x * iSize.x) : 0.0, q.y, roof);
  q *= keep;
  vec3 o = vec3(q.x * d + q.z * c, q.y, -q.x * c + q.z * d);
  vec3 n = roof > 0.5 && abs(normal.x) > 0.1 ? normalize(vec3(sign(normal.x) * iSize.w, iSize.x * 0.5, 0.0)) : normal;
  vN = vec3(n.x * d + n.z * c, n.y, -n.x * c + n.z * d);
  vC = roof > 0.5 ? iRoof.rgb : iWall.rgb; vU.z += iWall.a * 2.0;
  vPlan = plan(iRoof.a) * (roof > 0.5 ? 1.0 + 0.09 * sign(dot(n, vec3(-0.7, 0.0, 0.7))) : 0.9);
  vW = iAt.xyz + o; vW.y = laid(vW.y, 2.4 + 0.3 * roof);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
}
`;
export const ROOF_FS = /* glsl */ `
${LIGHT}
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying vec3 vU;
varying vec3 vPlan;
void main() {
  vec3 flat_ = vPlan * mix(0.72, 1.0, step(0.5, uPaper.r)); if (uRise <= 0.0) { gl_FragColor = vec4(flat_, 1.0); return; }
  vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n;
  float lit = floor(vU.z * 0.5 + 0.01), roof = step(0.5, vU.z - lit * 2.0);
  vec3 c = vC * (0.94 + 0.12 * vnoise(vW.xz / 7.0));
  vec3 o = rimmed(shade(c, normalize(n + vec3(0.0, 0.45 * roof, 0.0)), 1.0, 1.0), n, vW);
  if (roof < 0.5) {
    vec2 w = vec2(fract(vU.x / 6.0 + 0.5), fract(vU.y / 9.0)); float px = max(fwidth(vU.x) / 6.0, fwidth(vU.y) / 9.0);
    float pane = sm(0.24, 0.17, abs(w.x - 0.5)) * sm(0.25, 0.18, abs(w.y - 0.56)) * step(2.0, vU.y);
    pane = mix(pane, 0.24, sm(0.25, 0.7, px));
    vec3 glass = mix(vec3(0.34, 0.39, 0.44) * (uSkyCol + 0.1), vec3(1.0, 0.86, 0.58) * 1.18, lit > 1.5 ? uNight : 0.0);
    o = mix(o, glass, pane * 0.85);
  }
  gl_FragColor = vec4(mix(flat_, fogged(o, vW), uRise), 1.0);
}
`;
