/**
 * 2026-12-18 (r7, Part F) — THE SHADERS of the 3D map (lazy chunk). All are three.js `ShaderMaterial`s (WebGL2, GLSL ES 3.00 under
 * three's prefix: `attribute`/`varying`/`gl_FragColor` map to `in`/`out`), lit by one directional sun and a hemisphere (sky above,
 * the ground's bounce below) from the palette (`wmDaylight`), in the palette's own sRGB space (no tone mapping), fogged into the sky.
 * <code>
 *   terrain   relief = aRel × uAmp on the GPU; normals from the stored gradients; region tint from the leaf-id raster + a palette
 *             texture; borders from a linear-filtered distance field (crisp at every zoom, at least ~1 px); contour lines of the relief
 *   sea       opaque plane: depth tint towards the beach (shore raster), fresnel to the sky, slow ripples (still when uRipple = 0)
 *   ribbons   draped strips: the side offset in the vertex shader (never thinner than a minimum in px), dashes and dots by length
 *   kit       instanced low-poly models: per vertex a part (0 instance colour, 1 fixed vertex colour, 2 glowing instance colour),
 *             per instance a colour (rgb, a = glow); trees sway with uTime
 *   tower     the instanced body: disc bands below, the own part above, a lighter cap, desaturation by the wash
 *   ring      the instanced level ring on the top: segments (levels reached lit) or the share arc of a conquered tower
 *   blob      contact shadows (and the chosen/goal halo): radial alpha on a ground quad
 *   lantern   point sprites (additive)
 * </code>
 */

export const LIGHT = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uSunCol;
uniform vec3 uSkyCol;
uniform vec3 uBounce;
uniform vec3 uFogCol;
uniform vec2 uFog;
vec3 shade(vec3 c, vec3 n, float ao) {
  float d = max(dot(n, uSun), 0.0);
  vec3 hemi = mix(uBounce, uSkyCol, n.y * 0.5 + 0.5);
  return c * (hemi * ao + uSunCol * d * mix(0.55, 1.0, ao));
}
vec3 fogged(vec3 c, vec3 wp) {
  float f = smoothstep(uFog.x, uFog.y, distance(wp, cameraPosition));
  return mix(c, uFogCol, f);
}
`;

/* -- Terrain ------------------------------------------------------------------------------------------------------------------------ */

export const TERRAIN_VS = /* glsl */ `
attribute float aRel;
attribute float aAo;
attribute float aDepth;
attribute vec4 aGrad;
uniform float uAmp;
varying vec3 vW;
varying vec3 vN;
varying float vRel;
varying float vAo;
varying float vDepth;
void main() {
  vec3 p = position;
  p.y += aRel * uAmp;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  float dx = aGrad.x + aGrad.z * uAmp, dy = aGrad.y + aGrad.w * uAmp;
  vN = normalize(vec3(-dx, 1.0, dy));
  vRel = aRel;
  vAo = aAo;
  vDepth = aDepth;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const TERRAIN_FS = /* glsl */ `
${LIGHT}
uniform sampler2D uIds;
uniform sampler2D uBorders;
uniform sampler2D uPal;
uniform vec4 uRaster;
uniform vec2 uRasterN;
uniform float uReach;
uniform vec3 uLand;
uniform vec3 uSand;
uniform vec3 uBorderTop;
uniform vec3 uBorderSub;
uniform float uSubK;
uniform float uContourK;
uniform float uContourStep;
uniform float uAmp;
uniform float uBeach;
varying vec3 vW;
varying vec3 vN;
varying float vRel;
varying float vAo;
varying float vDepth;
void main() {
  vec2 g = vec2(vW.x, -vW.z);
  vec2 uv = (g - uRaster.xy) / uRaster.zw;
  ivec2 ti = clamp(ivec2(floor(uv * uRasterN)), ivec2(0), ivec2(uRasterN) - 1);
  vec4 id = texelFetch(uIds, ti, 0);
  int leaf = int(id.r * 255.0 + 0.5) + 256 * int(id.g * 255.0 + 0.5);
  vec3 tint = leaf == 0 ? uLand : texelFetch(uPal, ivec2(leaf % 256, leaf / 256), 0).rgb;
  /* Sand: the beach and a strip inland. */
  float sand = 1.0 - smoothstep(-2.0, 7.0, vDepth);
  vec3 col = mix(tint, uSand, sand);
  /* Wet sand under the water line darker. */
  col *= mix(1.0, 0.82, 1.0 - smoothstep(-uBeach, -uBeach * 0.4, vDepth));
  col *= 1.0 + 0.07 * vRel;
  float px = max(fwidth(g.x), fwidth(g.y));
  if (vDepth > 1.0) {
    vec4 b = texture(uBorders, uv);
    float land = smoothstep(1.0, 5.0, vDepth);
    float dTop = b.r * uReach, dSub = b.g * uReach;
    float wTop = max(2.6, px * 1.4) * 0.5;
    float aTop = 1.0 - smoothstep(wTop, wTop + px, dTop);
    float wSub = max(1.3, px * 1.0) * 0.5;
    float aSub = (1.0 - smoothstep(wSub, wSub + px, dSub)) * uSubK;
    col = mix(col, uBorderSub, aSub * 0.42 * land);
    col = mix(col, uBorderTop, aTop * 0.7 * land);
  }
  /* Contour lines of the terrain of effort. */
  if (uContourK > 0.0 && vRel > 0.01 && uAmp > 0.5) {
    float h = vRel * uAmp / uContourStep;
    float f = fract(h);
    float d = min(f, 1.0 - f) / max(fwidth(h), 1e-4);
    float a = (1.0 - smoothstep(0.4, 1.4, d)) * uContourK * smoothstep(0.01, 0.08, vRel);
    col = mix(col, uBorderSub, a * 0.32);
  }
  vec3 c = shade(col, normalize(vN), vAo);
  gl_FragColor = vec4(fogged(c, vW), 1.0);
}
`;

/* -- Sea ------------------------------------------------------------------------------------------------------------------------------ */

export const SEA_VS = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const SEA_FS = /* glsl */ `
${LIGHT}
uniform sampler2D uShore;
uniform vec4 uShoreBox;
uniform vec3 uWater;
uniform vec3 uSand;
uniform float uTime;
uniform float uRipple;
uniform float uBeach;
varying vec3 vW;
void main() {
  vec2 g = vec2(vW.x, -vW.z);
  vec2 uv = (g - uShoreBox.xy) / uShoreBox.zw;
  float d = -128.0;
  if (uv.x >= 0.0 && uv.y >= 0.0 && uv.x <= 1.0 && uv.y <= 1.0) d = texture(uShore, uv).r * 255.0 - 128.0;
  float shallow = smoothstep(-95.0, -uBeach * 0.55, d);
  vec3 deep = uWater * 0.84;
  vec3 near = mix(uWater, uSand, 0.38);
  vec3 col = mix(deep, near, shallow * shallow);
  float t = uTime * uRipple;
  vec3 n = normalize(vec3(sin(g.x * 0.045 + t * 0.55) * 0.05 + sin((g.x + g.y) * 0.021 - t * 0.33) * 0.04, 1.0,
                          sin(g.y * 0.052 - t * 0.42) * 0.05 + sin((g.x - g.y) * 0.017 + t * 0.27) * 0.04));
  vec3 v = normalize(cameraPosition - vW);
  float fres = pow(1.0 - max(dot(v, n), 0.0), 4.0);
  col = mix(col, uSkyCol * 1.3, fres * 0.45);
  float spec = pow(max(dot(reflect(-v, n), uSun), 0.0), 80.0);
  col += uSunCol * spec * 0.35;
  /* Foam along the water line. */
  float foam = 1.0 - smoothstep(0.0, 3.5, abs(d + uBeach * 0.55));
  col = mix(col, vec3(1.0), foam * 0.28 * shallow);
  vec3 c = col * (uSkyCol + uSunCol * 0.6);
  gl_FragColor = vec4(fogged(c, vW), 1.0);
}
`;

/* -- Ribbons ------------------------------------------------------------------------------------------------------------------------ */

export const RIBBON_VS = /* glsl */ `
attribute float aRel;
attribute vec2 aSideDir;
attribute vec4 aStyle;
attribute vec4 aCol;
attribute float aAlong;
uniform float uAmp;
uniform float uPxK;
varying float vAlong;
varying float vSide;
varying vec4 vStyle;
varying vec4 vCol;
varying vec3 vW;
void main() {
  vec3 c = position;
  c.y += aRel * uAmp;
  vec4 vc = viewMatrix * modelMatrix * vec4(c, 1.0);
  float px = max(-vc.z, 1.0) * uPxK;
  float side = aStyle.w;
  float half_ = max(aStyle.y * 0.5, px * aCol.a);
  vec3 p = c + vec3(aSideDir.x, 0.0, -aSideDir.y) * half_ * side;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vAlong = aAlong;
  vSide = side;
  vStyle = vec4(aStyle.x, half_ * 2.0, aStyle.z, 0.0);
  vCol = aCol;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const RIBBON_FS = /* glsl */ `
${LIGHT}
varying float vAlong;
varying float vSide;
varying vec4 vStyle;
varying vec4 vCol;
varying vec3 vW;
void main() {
  float w = vStyle.y;
  float edge = fwidth(vSide);
  float a = 1.0 - smoothstep(1.0 - edge * 1.5, 1.0, abs(vSide));
  if (vStyle.x > 0.5 && vStyle.x < 1.5) {
    float period = max(w * 3.2, 7.0);
    float f = fract(vAlong / period);
    if (f > 0.58) discard;
  } else if (vStyle.x > 1.5) {
    float period = max(w * 2.4, 5.0);
    float u = (fract(vAlong / period) - 0.5) * period;
    float r = length(vec2(u, vSide * w * 0.5));
    float rr = w * 0.5;
    a *= 1.0 - smoothstep(rr - fwidth(r) * 1.2, rr, r);
    if (a <= 0.01) discard;
  }
  vec3 c = vCol.rgb * (uSkyCol + uSunCol * 0.7);
  gl_FragColor = vec4(fogged(c, vW), a * vStyle.z);
}
`;

/* -- Kit (instanced models) --------------------------------------------------------------------------------------------------------- */

export const KIT_VS = /* glsl */ `
attribute float aPart;
attribute vec3 aVCol;
attribute vec4 aCol;
uniform float uTime;
uniform float uSway;
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vGlow;
varying float vPart;
void main() {
  mat4 im = instanceMatrix;
  vec3 p = position;
#ifdef SWAY
  float ph = float(gl_InstanceID) * 1.731;
  float k = max(p.y, 0.0);
  p.x += sin(uTime * 1.3 + ph) * 0.05 * k * k * uSway;
  p.z += cos(uTime * 1.1 + ph * 0.7) * 0.035 * k * k * uSway;
#endif
  vec4 w = modelMatrix * im * vec4(p, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(im) * normal);
  vec3 ic = aCol.rgb;
#ifdef JITTER
  float j = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
  ic *= 0.88 + 0.24 * j;
#endif
  vC = aPart < 0.5 ? ic : aPart < 1.5 ? aVCol : ic;
  vGlow = aPart > 1.5 ? 1.0 : aCol.a;
  vPart = aPart;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const KIT_FS = /* glsl */ `
${LIGHT}
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vGlow;
varying float vPart;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 c = shade(vC, n, 1.0);
  c = mix(c, vC * 1.15 + 0.08, clamp(vGlow, 0.0, 1.0));
  gl_FragColor = vec4(fogged(c, vW), 1.0);
}
`;

/* -- Tower body ----------------------------------------------------------------------------------------------------------------------- */

export const TOWER_VS = /* glsl */ `
attribute vec4 aBody;
attribute vec3 aTCol;
varying vec3 vN;
varying vec3 vW;
varying float vY;
varying vec4 vBody;
varying vec3 vC;
varying float vTop;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vY = position.y * aBody.x;
  vBody = aBody;
  vC = aTCol;
  vTop = normal.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const TOWER_FS = /* glsl */ `
${LIGHT}
uniform vec3 uFloor;
uniform float uBands;
varying vec3 vN;
varying vec3 vW;
varying float vY;
varying vec4 vBody;
varying vec3 vC;
varying float vTop;
void main() {
  vec3 col = vC;
  float discTop = vBody.y * vBody.z;
  if (vTop < 0.5 && vBody.y > 0.5 && vY < discTop) {
    col = mix(col, uFloor, 0.22);
    float f = vY / max(vBody.z, 0.01);
    float fr = fract(f);
    float d = min(fr, 1.0 - fr) / max(fwidth(f), 1e-4);
    col *= mix(1.0, 0.84, (1.0 - smoothstep(0.5, 1.5, d)) * uBands);
  }
  if (vTop > 0.5) col = col * 1.1 + 0.04;
  float l = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(col, vec3(l), vBody.w * 0.5);
  vec3 c = shade(col, normalize(vN), 1.0);
  gl_FragColor = vec4(fogged(c, vW), 1.0);
}
`;

/* -- Level ring ----------------------------------------------------------------------------------------------------------------------- */

export const RING_VS = /* glsl */ `
attribute vec4 aRing;
attribute vec3 aBand;
varying vec2 vP;
varying vec4 vRing;
varying vec3 vBand;
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vP = position.xz;
  vRing = aRing;
  vBand = aBand;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const RING_FS = /* glsl */ `
${LIGHT}
uniform vec3 uLit;
uniform vec3 uFaint;
varying vec2 vP;
varying vec4 vRing;
varying vec3 vBand;
varying vec3 vW;
void main() {
  float a = atan(vP.x, -vP.y);
  float t = fract(a / 6.2831853 + 1.0);
  vec3 col;
  if (vRing.w > 0.5) {
    col = t <= vRing.z ? vBand : uFaint;
  } else {
    float n = max(vRing.x, 1.0);
    float s = t * n;
    float f = fract(s);
    float edge = fwidth(s);
    if (n > 1.5 && (f < edge * 1.2 + 0.03 || f > 1.0 - edge * 1.2 - 0.03)) discard;
    col = floor(s) < vRing.y ? uLit : uFaint;
  }
  vec3 c = col * (uSkyCol + uSunCol * 0.75);
  gl_FragColor = vec4(fogged(c, vW), 1.0);
}
`;

/* -- Blob shadows and halos ------------------------------------------------------------------------------------------------------- */

export const BLOB_VS = /* glsl */ `
attribute vec4 aCol;
varying vec2 vP;
varying vec4 vCol;
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vP = position.xz;
  vCol = aCol;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const BLOB_FS = /* glsl */ `
varying vec2 vP;
varying vec4 vCol;
varying vec3 vW;
void main() {
  float r = length(vP);
  float a;
  if (vCol.a < 0.0) {
    /* A halo ring (chosen / goal). */
    float e = fwidth(r);
    a = (1.0 - smoothstep(0.08, 0.08 + e * 1.5, abs(r - 0.86))) * -vCol.a;
  } else {
    a = (1.0 - smoothstep(0.25, 1.0, r)) * vCol.a;
  }
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol.rgb, a);
}
`;

/* -- Lanterns --------------------------------------------------------------------------------------------------------------------- */

export const LANTERN_VS = /* glsl */ `
attribute float aOn;
uniform float uSize;
uniform float uPxH;
varying float vOn;
void main() {
  vec4 vc = viewMatrix * modelMatrix * vec4(position, 1.0);
  vOn = aOn;
  gl_PointSize = clamp(uSize * uPxH / max(-vc.z, 1.0), 2.0, 48.0) * step(0.01, aOn);
  gl_Position = projectionMatrix * vc;
}
`;

export const LANTERN_FS = /* glsl */ `
uniform vec3 uGlow;
varying float vOn;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float r = dot(q, q);
  float a = exp(-r * 3.2) * vOn;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uGlow * a, a);
}
`;
