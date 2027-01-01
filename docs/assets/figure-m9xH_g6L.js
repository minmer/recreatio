var ie=Object.defineProperty;var re=(e,a,t)=>a in e?ie(e,a,{enumerable:!0,configurable:!0,writable:!0,value:t}):e[a]=t;var T=(e,a,t)=>re(e,typeof a!="symbol"?a+"":a,t);import{M as I,b as ee,D as se,e as le,f as ce,B as ue,d as O,G as q,I as $,F as ve}from"./three.module-DVBupf39.js";import{f as fe,S as de}from"./m3Glide-Cv1Cm7si.js";import{I as D}from"./m3Guardians-eM5YSsMJ.js";import{W as he,a as te,P as E,b as H,s as me,O as ge,G as pe,B as X,c as Z,R as we}from"./basinClock-DAVSPCrO.js";const xe=512,ye=96,oe=.5,be=[112,152,74],Se=[46,72,44],Ae=.77;function Ke(e,a){const t=a?Se:be,n=[0,1,2].map(r=>e[r]+(t[r]-e[r])*.86),o=.299*n[0]+.587*n[1]+.114*n[2];return n.map(r=>Math.round(o+(r-o)*Ae))}function Ye(e=xe,a=5200,t=7){let n=t>>>0;const o=()=>{n=n+1831565813>>>0;let i=Math.imul(n^n>>>15,1|n);return i=i+Math.imul(i^i>>>7,61|i)^i,((i^i>>>14)>>>0)/4294967296},r=new Float32Array(e*e).fill(.16),l=new Float32Array(e*e).fill(.35),f=e/512;for(let i=0;i<a;i+=1){const v=i/a,S=(34+o()*34)*f,A=(1.5+o()*1.7)*f;let d=o()*e,g=o()*e;const R=Math.sin(d/e*2*Math.PI)*.7+Math.cos(g/e*2*Math.PI*2)*.5;let M=Math.PI/2+R+(o()-.5)*1.9;const _=(o()-.5)*1.5/S,m=.24+.5*v+(o()-.5)*.2,y=o();for(let h=0;h<S;h+=.7){const w=h/S,x=A*(1-w)*(.55+.9*Math.min(1,w*4))+.35,F=-Math.sin(M),b=Math.cos(M);for(let p=-x;p<=x;p+=.6){const k=(Math.round(d+F*p)%e+e)%e,U=(Math.round(g+b*p)%e+e)%e;r[U*e+k]=Math.max(0,Math.min(1,m*(.6+.55*w)+(p>0?.05:-.03))),l[U*e+k]=y}d+=Math.cos(M)*.7,g+=Math.sin(M)*.7,M+=_*.7}}let u=0;for(const i of r)u+=i;const c=oe/(u/r.length),s=new Uint8Array(e*e*4);for(let i=0;i<r.length;i+=1)s[i*4]=Math.round(Math.min(1,r[i]*c)*255),s[i*4+1]=Math.round(l[i]*255),s[i*4+2]=128,s[i*4+3]=255;return s}const N=1024,K=40,z=(e,a,t)=>{const n=t[2]-t[0],o=t[3]-t[1],r=n*n+o*o,l=r===0?0:Math.max(0,Math.min(1,((e-t[0])*n+(a-t[1])*o)/r));return Math.hypot(e-t[0]-n*l,a-t[1]-o*l)},J=new WeakMap;function qe(e){const a=J.get(e);if(a!==void 0)return a;const t=[];let n=1/0,o=1/0,r=-1/0,l=-1/0;e.forEach((u,c)=>{const s=me(u.points);for(let i=2;i+1<s.length;i+=2){const v=[s[i-2],s[i-1],s[i],s[i+1]];t.push({s:v,n:c}),n=Math.min(n,v[0],v[2]),r=Math.max(r,v[0],v[2]),o=Math.min(o,v[1],v[3]),l=Math.max(l,v[1],v[3])}});let f=null;if(t.length>0){const u=Math.max(r-n,l-o,1),c=Math.max(H.walked*.5+6,Math.min(48,u/340*te*.5*1.5)),s=Math.max(28,c*1.6,u/420);n-=c+1,o-=c+1;const i=Math.ceil((r+c+1-n)/s),v=Math.ceil((l+c+1-o)/s),S=Array.from({length:i*v},()=>[]),A=s*Math.SQRT1_2+c;t.forEach(({s:m},y)=>{const h=Math.max(0,Math.floor((Math.min(m[0],m[2])-c-n)/s)),w=Math.min(i-1,Math.floor((Math.max(m[0],m[2])+c-n)/s)),x=Math.max(0,Math.floor((Math.min(m[1],m[3])-c-o)/s)),F=Math.min(v-1,Math.floor((Math.max(m[1],m[3])+c-o)/s));for(let b=x;b<=F;b+=1)for(let p=h;p<=w;p+=1)z(n+(p+.5)*s,o+(b+.5)*s,m)<=A&&S[b*i+p].push(y)});const d=new Uint8Array(i*v*4),g=[];S.forEach((m,y)=>{if(m.length===0)return;let h=m;if(m.length>K){const x=n+(y%i+.5)*s,F=o+(Math.floor(y/i)+.5)*s;h=[...m].sort((b,p)=>z(x,F,t[b].s)-z(x,F,t[p].s)||b-p).slice(0,K)}const w=g.length;d.set([w&255,w>>8&255,w>>16&255,h.length],y*4),g.push(...h)});const R=Math.max(1,Math.ceil(g.length/N)),M=new Float32Array(R*N*4),_=new Uint16Array(g.length);g.forEach((m,y)=>{M.set(t[m].s,y*4),_[y]=t[m].n}),f={x0:n,y0:o,cell:s,w:i,h:v,reach:c,cells:d,segs:M,strand:_,entries:g.length}}return J.set(e,f),f}function $e(e,a,t){const n=new Uint8Array(Math.max(1,Math.ceil(e.entries/N))*N*4);for(let o=0;o<e.entries;o+=1){const r=e.strand[o];n[o*4]=a.walked[r]*255,n[o*4+1]=a.lit[r]*255,n[o*4+2]=Math.round((t.walked[r]??0)*255),n[o*4+3]=Math.round((t.lit[r]??0)*255)}return n}const Re=`
uniform float uWayOn;
uniform sampler2D uWayCells;
uniform highp sampler2D uWaySegs;
uniform sampler2D uWayState;
/* The field's corner, cell size and reach; its cells. */
uniform vec4 uWayBox;
uniform vec2 uWayN;
/* From the ways' earlier look (0) to the present one (1). */
uniform float uWayK;
uniform vec3 uWayEarth;
uniform vec3 uWayWorn;
uniform vec3 uWayLit;
const float WAY_HALF = ${(H.unwalked/2).toFixed(3)};
const float WAY_HALF_PAVED = ${(H.walked/2).toFixed(3)};
const float WAY_MIN_PX = ${he.toFixed(3)};
const float WAY_MIN_PAVED = ${te.toFixed(3)};
const float WAY_STONE = ${E.stone.toFixed(3)};
#ifndef M3_LEAN
/* Paving stones of every shape: how far the joint is (0: on it), and the stone's own shade (0 … 1). */
vec2 paving(vec2 p) {
  vec2 i = floor(p), f = p - i;
  float a = 8.0, b = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 o = vec2(float(x), float(y)), c = i + o;
    vec2 v = o + 0.5 + 0.6 * (vec2(hash21(c), hash21(c + 17.3)) - 0.5) - f;
    float d = dot(v, v);
    if (d < a) { b = a; a = d; id = hash21(c + 5.7); } else if (d < b) b = d;
  }
  return vec2(sqrt(b) - sqrt(a), id);
}
#endif
/*
  The ground's colour with the way that lies here (col unchanged where none does). g: the ground point, gx/gy: its change per pixel,
  blade: the grass here (1 on average) — the way is trodden into the same grass: its edge frays where blades grow in, its middle is
  bare earth, the grass beside it a little pressed. A walked way (look.x): paved, twice as wide. Coloured: the same way, tinted.
*/
vec3 withWays(vec3 col, vec2 g, vec2 gx, vec2 gy, float blade) {
  vec2 q = (g - uWayBox.xy) / uWayBox.z;
  if (q.x < 0.0 || q.y < 0.0 || q.x >= uWayN.x || q.y >= uWayN.y) return col;
  vec4 c = texelFetch(uWayCells, ivec2(q), 0) * 255.0 + 0.5;
  int n = int(c.a);
  if (n == 0) return col;
  int first = int(c.r) + 256 * int(c.g) + 65536 * int(c.b);
  /* How much nearer the edge of a paved way is than that of a trodden one at the same distance. */
  float more = max(WAY_HALF_PAVED - WAY_HALF, 0.5 * (WAY_MIN_PAVED - WAY_MIN_PX) * uDpr * sqrt(abs(gx.x * gy.y - gx.y * gy.x)));
  float best = 1e6, d = 1e6;
  vec4 st = vec4(0.0);
  vec2 r = vec2(1.0, 0.0);
  for (int i = 0; i < ${K}; i++) {
    if (i >= n) break;
    int e = first + i;
    vec4 s = texelFetch(uWaySegs, ivec2(e % ${N}, e / ${N}), 0);
    vec2 ab = s.zw - s.xy, ap = g - s.xy;
    vec2 v = ap - ab * clamp(dot(ap, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
    float dv = length(v);
    if (dv - more >= best) continue;
    vec4 se = texelFetch(uWayState, ivec2(e % ${N}, e / ${N}), 0);
    float edge = dv - more * mix(se.b, se.r, uWayK);
    if (edge < best) { best = edge; d = dv; r = v; st = se; }
  }
  if (d >= uWayBox.w) return col;
  vec2 look = mix(st.ba, st.rg, uWayK);
  /* How many world units one pixel spans ACROSS the way (seen flat, a way running away from the eye does not grow wider). */
  vec2 across = d > 1e-3 ? r / d : vec2(0.70710678);
  float px = max(length(vec2(dot(across, gx), dot(across, gy))), 1e-5);
  float near = 1.0 - smoothstep(0.45, 1.6, px * uDpr);
  float own = mix(WAY_HALF, WAY_HALF_PAVED, look.x), want = max(own, 0.5 * mix(WAY_MIN_PX, WAY_MIN_PAVED, look.x) * uDpr * px), hw = min(want, uWayBox.w * 0.8);
#ifdef M3_LEAN
  float fray = 0.0;
#else
  float fray = near * ((vnoise(g / 6.5) - 0.5) * 1.5 + (vnoise(g / 2.1 + 31.0) - 0.5) * 0.9 + (blade - 1.0) * 0.9) * (1.0 - 0.9 * look.x);
#endif
  float e = d + fray, soft = max(px * 0.75, near * mix(0.9, 0.3, look.x));
  float body = (1.0 - smoothstep(hw - soft, hw + soft, e)) * (hw / want);
  /* The pressed grass beside it: darker, never a line. */
  float rim = (1.0 - smoothstep(hw, min(hw + max(2.4, px * 1.5), uWayBox.w), d)) * (hw / want);
  if (rim + body <= 0.002) return col;
  col *= 1.0 - 0.2 * rim;
  float mid = 1.0 - smoothstep(0.1, 0.95, d / hw);
  vec3 earth = uWayEarth;
#ifndef M3_LEAN
  earth *= 1.0 + near * (0.1 * (vnoise(g / 4.0 + 9.0) - 0.5) + 0.07 * (vnoise(g / 1.1) - 0.5));
#endif
  earth *= mix(1.0, blade, near * 0.3 * (1.0 - 0.6 * mid));
  earth *= 0.94 + 0.08 * mid;
  /* The paving: stones with their joints between two rows of kerb; from afar one even band. */
  float stone = 1.0;
  if (look.x > 0.0) {
#ifndef M3_LEAN
    float seen = 1.0 - smoothstep(WAY_STONE / ${(E.px*2).toFixed(1)}, WAY_STONE / ${E.px.toFixed(1)}, px * uDpr);
    if (seen > 0.0) {
      vec2 p = paving(g / WAY_STONE);
      float line = max(0.05, 0.6 * px / WAY_STONE), kerb = smoothstep(hw - 1.5, hw - 1.1, d), joint = 1.0 - smoothstep(line, line + 0.12, p.x);
      float slab = mix((0.92 + 0.15 * p.y) * (1.0 - 0.38 * joint), 0.8, kerb);
      stone = mix(1.0, slab, seen);
    }
#endif
    earth = mix(earth, uWayWorn * stone, look.x);
  }
  earth = mix(earth, uWayLit * mix(0.94 + 0.08 * mid, stone, look.x), 0.92 * look.y);
  return mix(col, earth, body);
}
`,W=`
uniform vec3 uSun;
uniform vec3 uSunCol;
uniform vec3 uSkyCol;
uniform vec3 uBounce;
uniform vec3 uFogCol;
uniform vec2 uFog;
uniform vec3 uAir;
uniform float uRim;
uniform float uDpr;
/* r8 Part 4: a subtle edge accent — surfaces turning away from the eye darken a little, so low-poly silhouettes read crisp. */
vec3 rimmed(vec3 c, vec3 n, vec3 wp) {
  float v = 1.0 - abs(dot(n, normalize(cameraPosition - wp)));
  return c * (1.0 - uRim * v * v * v);
}
vec3 shade(vec3 c, vec3 n, float ao) {
  float d = max(dot(n, uSun), 0.0);
  vec3 hemi = mix(uBounce, uSkyCol, n.y * 0.5 + 0.5);
  return c * (hemi * ao + uSunCol * d * mix(0.55, 1.0, ao));
}
vec3 fogged(vec3 c, vec3 wp) {
  float dd = distance(wp, cameraPosition);
  float f = smoothstep(uFog.x, uFog.y, dd);
  /* r8 Part 3: aerial perspective — what lies far behind the target fades a little towards the sky (hills stand out in layers). */
  float a = smoothstep(uAir.x, uAir.y, dd) * uAir.z;
  return mix(c, uFogCol, max(f, a));
}
`,ae=`
uniform float uAmp;
uniform float uAmpM;
uniform sampler2D uHeight;
uniform vec3 uHGrid;
uniform vec2 uHN;
uniform sampler2D uHeightF;
uniform vec3 uHGridF;
uniform vec2 uHNF;
uniform vec4 uHFBox;
float hOf(sampler2D tx, ivec2 p) { vec3 v = texelFetch(tx, p, 0).rgb; return v.x + v.y * uAmp + v.z * uAmpM; }
float triH(sampler2D tx, vec3 grid, vec2 n, vec2 g) {
  vec2 f = clamp((g - grid.xy) / grid.z, vec2(0.0), n - 1.001);
  vec2 ij = floor(f);
  vec2 uv = f - ij;
  ivec2 p = ivec2(ij);
  float ha = hOf(tx, p), hb = hOf(tx, p + ivec2(1, 0)), hc = hOf(tx, p + ivec2(0, 1));
  if (uv.x + uv.y <= 1.0) return ha + uv.x * (hb - ha) + uv.y * (hc - ha);
  float hd = hOf(tx, p + ivec2(1, 1));
  return hd + (1.0 - uv.x) * (hc - hd) + (1.0 - uv.y) * (hb - hd);
}
/* r8 Part 4: inside the finer patch near the camera its own heights (as heightAt on the CPU). */
float groundH(vec2 g) {
  if (g.x >= uHFBox.x && g.y >= uHFBox.y && g.x <= uHFBox.z && g.y <= uHFBox.w) return triH(uHeightF, uHGridF, uHNF, g);
  return triH(uHeight, uHGrid, uHN, g);
}
`,Me=`
float hexEdge(vec2 p, float R) {
  vec2 qr = vec2((0.57735027 * p.x - p.y / 3.0) / R, (2.0 / 3.0 * p.y) / R);
  vec3 c = vec3(qr.x, qr.y, -qr.x - qr.y);
  vec3 rc = floor(c + 0.5);
  vec3 dd = abs(rc - c);
  if (dd.x > dd.y && dd.x > dd.z) rc.x = -rc.y - rc.z; else if (dd.y > dd.z) rc.y = -rc.x - rc.z;
  vec2 ctr = vec2(R * 1.7320508 * (rc.x + rc.y * 0.5), R * 1.5 * rc.y);
  vec2 l = abs(p - ctr);
  return R * 0.8660254 - max(l.x, dot(l, vec2(0.5, 0.8660254)));
}
`,je=`
attribute float aRel;
attribute float aMas;
attribute float aAo;
attribute float aDepth;
attribute float aWide;
attribute vec4 aGrad;
attribute vec2 aGradM;
uniform float uAmp;
uniform float uAmpM;
uniform float uAoK;
varying vec3 vW;
varying vec3 vN;
varying float vRel;
varying float vAo;
varying float vDepth;
varying float vInner;
void main() {
  vec3 p = position;
  /* r8 Part 3: two channels — the hills × uAmp, the massif (and the coast's bank) × uAmpM. vRel: the relief's height (world units). */
  float rel = aRel * uAmp + aMas * uAmpM;
  p.y += rel;
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  float dx = aGrad.x + aGrad.z * uAmp + aGradM.x * uAmpM, dy = aGrad.y + aGrad.w * uAmp + aGradM.y * uAmpM;
  vN = normalize(vec3(-dx, 1.0, dy));
  vRel = rel;
  vAo = 1.0 + (aAo - 1.0) * uAoK;
  vDepth = aDepth;
  vInner = aDepth - aWide;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,Ve=`
${W}
uniform sampler2D uIds;
uniform sampler2D uBorders;
uniform sampler2D uBordersF;
uniform sampler2D uIdsF;
uniform vec4 uRasterF;
uniform vec2 uRasterNF;
uniform float uReachF;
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
uniform float uAmpM;
uniform float uBeach;
uniform vec3 uRock;
uniform float uHill;
uniform vec3 uRevealC;
uniform float uRevealK;
uniform vec3 uScan;
uniform sampler2D uOwn;
uniform float uOwnOn;
uniform float uOwnReach;
uniform int uMetaRow;
uniform int uHoverRow;
uniform float uHoverOn;
uniform vec4 uOwnNot;
uniform vec4 uOwnMine;
uniform float uGlowPx;
uniform vec4 uPlayer;
uniform vec3 uLose;
uniform vec3 uAttn;
uniform vec3 uKnow;
uniform float uFieldK;
uniform float uPulse;
uniform float uTime;
uniform float uStation;
uniform float uLatR;
uniform vec3 uLatCol;
uniform float uMargin;
uniform sampler2D uGrass;
const float GRASS_TILE = ${ye.toFixed(1)};
const float GRASS_MEAN = ${oe.toFixed(3)};
uniform vec3 uGrassC;
/* 2026-12-24 (order §3, §7): the ring round the thing whose box is open (x, y, r, on), the glow at the next step (x, y, R, on). */
uniform vec4 uMark;
uniform vec4 uNext;
uniform vec3 uRingC;
uniform vec3 uRingK;
uniform vec3 uGlowC;
varying vec3 vW;
varying vec3 vN;
varying float vRel;
varying float vAo;
varying float vDepth;
varying float vInner;
${Me}
${ge}
${pe}
${Re}
/*
  Feedback 2026-12-19 (phone, point 4) — PLAIN TERRAIN, clean: the land colour, a touch lighter (and a hair warmer) with height
  (hypsometric, TERRAIN_HYPSO at the top of the staircase) and a very soft mottling in two broad world-space octaves (240 / 90 units,
  ± TERRAIN_VAR) — no fine speckle, no colour drift (owner: "dirty, dull"). Calm, low contrast, reads as ground, not as a colour.
*/
vec3 plainTex(vec3 c, vec2 g) {
  if (uStation > 0.5) return c;
#ifdef M3_LEAN
  float hi = clamp(vRel / max(uAmp, 1.0) / 1.4, 0.0, 1.0);
  return clamp(c * (1.0 + TERRAIN_HYPSO * hi) + vec3(0.006, 0.003, -0.004) * hi, 0.0, 1.0);
#else
  vec2 q = mod(g, 4096.0);
  float m = 0.65 * vnoise(q / 240.0) + 0.35 * vnoise(mat2(0.8, -0.6, 0.6, 0.8) * q / 90.0 + 17.0);
  float hi = clamp(vRel / max(uAmp, 1.0) / 1.4, 0.0, 1.0);
  vec3 lit = c * (1.0 + TERRAIN_HYPSO * hi) + vec3(0.006, 0.003, -0.004) * hi;
  return clamp(lit * (1.0 + TERRAIN_VAR * 2.0 * (m - 0.5)), 0.0, 1.0);
#endif
}
/*
  2026-12-20 (owner) — GRASS: drawn blades (m3Grass, x: light, y: warmth) at two scales, the second turned and larger, so the tile never
  shows as a grid; x is 1 on average. Far away the mipmaps melt the blades into one calm tone.
*/
vec2 grassAt(vec2 g) {
  vec2 a = texture(uGrass, g / GRASS_TILE).rg;
#ifdef M3_LEAN
  return vec2(a.x / GRASS_MEAN, a.y);
#else
  vec2 b = texture(uGrass, mat2(0.819, -0.574, 0.574, 0.819) * g / (GRASS_TILE * 1.73) + 0.37).rg;
  float w = smoothstep(0.35, 0.65, vnoise(mod(g, 4096.0) / 70.0));
  vec2 m = mix(a, b, w);
  return vec2(m.x / GRASS_MEAN, m.y);
#endif
}
/* 2026-12-19 (map round 4): row0 > 0 reads the fields' ownership rows (owned, plot, contested, lost); no field: owned, whole plot. */
/* 2026-12-27 (slow phones) — which leaves lie here is read once for all three rows (it was: three times), and inside a leaf, almost
   everywhere, each row is one read instead of four. The same picture. */
int leafOf(sampler2D ids, ivec2 t, vec2 n) {
  vec4 id = texelFetch(ids, clamp(t, ivec2(0), ivec2(n) - 1), 0);
  return int(id.r * 255.0 + 0.5) + 256 * int(id.g * 255.0 + 0.5);
}
ivec4 gLeaf;
vec2 gPart;
bool gSame;
void leavesAt(sampler2D ids, vec2 uv, vec2 n) {
  vec2 tp = uv * n - 0.5;
  ivec2 t = ivec2(floor(tp));
  gPart = tp - floor(tp);
  gLeaf = ivec4(leafOf(ids, t, n), leafOf(ids, t + ivec2(1, 0), n), leafOf(ids, t + ivec2(0, 1), n), leafOf(ids, t + ivec2(1, 1), n));
  gSame = gLeaf.x == gLeaf.y && gLeaf.x == gLeaf.z && gLeaf.x == gLeaf.w;
}
vec4 palOf(int leaf, int row0) {
  if (leaf == 0) return row0 == 0 ? vec4(uStation > 0.5 ? uLand : uGrassC, 0.0) : row0 == uHoverRow ? vec4(0.0) : vec4(1.0, 1.0, 0.0, 0.0);
  return texelFetch(uPal, ivec2(leaf % 256, row0 + leaf / 256), 0);
}
vec4 tintAt(int row0) {
  vec4 one = palOf(gLeaf.x, row0);
  if (gSame) return one;
  return mix(mix(one, palOf(gLeaf.y, row0), gPart.x), mix(palOf(gLeaf.z, row0), palOf(gLeaf.w, row0), gPart.x), gPart.y);
}
void main() {
  vec2 g = vec2(vW.x, -vW.z);
  vec2 uv = (g - uRaster.xy) / uRaster.zw;
  /* r8 Part 4: close up the finer raster of the same leaves. r9: the tints blended over the four nearest texels (the leaves now
     carry clearly different colours: no stairs along their edges). */
  vec2 uvf = (g - uRasterF.xy) / max(uRasterF.zw, vec2(1e-3));
  bool inFine = uvf.x > 0.002 && uvf.y > 0.002 && uvf.x < 0.998 && uvf.y < 0.998;
  if (inFine) leavesAt(uIdsF, uvf, uRasterNF); else leavesAt(uIds, uv, uRasterN);
  vec4 pe = tintAt(0);
  vec3 tint = pe.rgb;
  /* 2026-12-20: what lies under and beside the region colours is grass (the station keeps its own ground). */
  vec3 landC = uStation > 0.5 ? uLand : uGrassC;
  /* How much this is plain ground: the palette carries the grass colour there, so this grows softly while a region fades into it. */
  float plainW = (1.0 - uStation) * (1.0 - smoothstep(0.02, 0.1, distance(pe.rgb, uGrassC)));
  /* 2026-12-19 (the natural island): the tints fade out towards every edge of their region (the raster's A: the distance to it), so
     where the land runs on past the rings, or two regions meet, no hard outline is left — the border lines draw the edge. */
  float fa = inFine ? texture(uBordersF, uvf).a : texture(uBorders, uv).a;
  /* Owner 2026-12-20 ("no plain terrain around the towers"): the colour reaches every edge of its region — no pale rings round hubs,
     no pale channels between regions (only a hint lighter there). */
  tint = mix(landC, tint, mix(0.86, 1.0, smoothstep(0.0, 1.0, fa)));
  /* r9: a newly focused region is projected: a scan sweeps out from its centre; behind it its parts stand in their own colours with
     their borders, ahead of it they are still the quiet ground they were. inF: this leaf lies inside the focused region. */
  float inF = step(0.5, pe.a);
  /* 2026-12-19 (owner, evening): the hovered region (its own palette rows, faded with the outline) shows more of its hue. */
  float hov = uHoverOn > 0.5 ? tintAt(uHoverRow).r : 0.0;
  /* Revised (owner): at rest the family colour is greyed (REST_C); the hover lifts it back to full and a little lighter — in a chosen
     region that is how its parts are discovered (they are not spread otherwise). */
  { float lh = dot(tint, vec3(0.299, 0.587, 0.114)); tint = clamp((vec3(lh) + (tint - vec3(lh)) * (1.0 + HOVER_LIFT * hov)) * (1.0 + 0.05 * hov), 0.0, 1.0); }
  /*
    2026-12-19 (owner, evening, revised) — PLAIN TERRAIN: ground without a region colour (outside a chosen region, Start, the land past
    the fields) is the land colour with a calm natural texture: soft mottling in three world-space octaves of value noise (150 / 45 /
    11 units, each rotated: no grid, no tiling, stable while moving), luminance ± TERRAIN_VAR at most, a faint green-brown drift over
    260 units, a touch lighter on higher ground; the hillshade, AO and contours come on top as everywhere. Not in the station look
    (its hex lattice is its ground). Rejected: a flat grey (owner: reads as "a grey colour", not as ground); a tiled photo texture
    (repeats, fights the tints and the palettes of day/night).
  */
  if (plainW > 0.001) tint = mix(tint, plainTex(tint, g), plainW);
  /* Feedback 2026-12-19 (point 10): no ownership, border or frontier spreads onto the towerless coastal margin. Owner 2026-12-20: its
     ground carries the neighbouring region's colour on (the raster's fill past the fields), quieter towards the water. */
  float inLand = uMargin > 0.0 ? smoothstep(-6.0, 4.0, vInner) : 1.0;
  float rd = distance(g, uRevealC.xy) / uRevealC.z;
  float front = uRevealK * 1.3;
  float behind = uRevealK >= 1.0 ? 1.0 : 1.0 - smoothstep(front - 0.25, front, rd);
  /* 2026-12-19: the colours ahead of the scan quieten gradually (over the first third), never at once. */
  tint = mix(tint, mix(landC, tint, 0.45), inF * (1.0 - behind) * smoothstep(0.0, 0.35, uRevealK));
  /*
    2026-12-19 (map round 4, §5) — OWNERSHIP ON THE GROUND (the palette's second half per field, faded like the tints): held — the
    full tint; contested — amber over it, a slow pulse; lost — dim (its red outline below); not won yet — desaturated, a little
    foggy, with its plot around the seat in full colour as far as the share of mastered questions reaches (the texture's G: 0 at the
    seat … 1 at the field's edge).
  */
  vec3 shoreTint = mix(tint, landC, 0.25);
  vec4 meta = vec4(1.0, 1.0, 0.0, 0.0);
  if (uOwnOn > 0.5) {
    meta = tintAt(uMetaRow);
    float tP = texture(uOwn, uv).g;
    float plotIn = meta.g < 0.01 ? 0.0 : 1.0 - smoothstep(meta.g - 0.04, meta.g + 0.004, tP);
    /* The plot before conquest is a promise, not territory: half way only. */
    float mine = max(meta.r, plotIn * 0.5);
    /* 2026-12-19 (owner, evening; m3Own.ts — the study's winner): the region is the hue, ownership is texture and clarity. NOT MINE:
       a little less chroma and light, a slight haze, a fine diagonal hatch (screen-stable, low contrast) — a hovered region shows more
       of its hue and no hatch; MINE: clean, a little more chroma and light, a sheen if the look has one. */
    vec3 nw = shiftO(tint, mix(uOwnNot.x, 1.0, hov * 0.6), uOwnNot.y * (1.0 - hov));
    vec3 notWon = mix(nw, greyOfO(nw), uOwnNot.w);
    float ht = abs(fract((gl_FragCoord.x + gl_FragCoord.y) / (7.0 * uDpr)) - 0.5) * 2.0;
    float hatchLine = 1.0 - smoothstep(HATCH_COVER - 0.1, HATCH_COVER + 0.02, ht);
    notWon *= 1.0 - uOwnNot.z * hatchLine * (1.0 - hov);
    vec3 mineC = shiftO(tint, uOwnMine.x, uOwnMine.y);
    /* F (owner): one player colour — a light wash of it over what is mine (the region's hue still reads through). */
    if (uPlayer.w >= 0.0) mineC = mix(mineC, uPlayer.rgb, uPlayer.w * (1.0 - 0.7 * plainW));
    mineC = clamp(mineC * (1.0 + uOwnMine.z), 0.0, 1.0);
    /* 2026-12-24 (the mood: calm, nothing reads as a loss): a field no longer held is greyed, but not darkened (chroma 0.3, L −0.04; was 0.25 / −0.12). */
    vec3 lostC = shiftO(tint, 0.3, -0.04);
    vec3 base = mix(mix(notWon, lostC, meta.a), mineC, mine);
    /* 2026-12-19 (owner, evening): what I am LOSING turns red and blinks softly (~1 Hz); without motion a static red hatch instead.
       2026-12-24 (guardians order §6, "light is small, no flashes"): it breathes slowly instead (one breath in ~3.3 s, 0.3 … 0.42).
       2026-12-26 (night order, part 2 point 1) — AMBER: still mine, but it warns; red is only what is lost (its outline below). */
    float pulse = 0.5 + 0.5 * sin(uTime * 1.885);
    tint = mix(base, uAttn, meta.b * (uPulse > 0.5 ? mix(0.3, 0.42, pulse) : 0.34));
    if (uPulse < 0.5) tint = mix(tint, uAttn * 0.7, meta.b * hatchLine * 0.6);
  }
  tint = mix(uStation > 0.5 ? uLand : shoreTint, tint, inLand);
  /*
    Feedback 2026-12-19 (phone, point 2) — the light comes from EXACTLY the drawn surface: a triangle that is flat as rasterised (its
    own normal from the screen derivatives of the world position) is lit flat, whatever its vertex normals say — a vertex normal leaning
    over a neighbouring step (central differences across a slope) no longer smears dark light onto a flat field. Sloped triangles keep
    the smooth vertex normals (facet normals there showed the mesh's saw-tooth).
  */
  vec3 fn = normalize(cross(dFdx(vW), dFdy(vW)));
  if (fn.y < 0.0) fn = -fn;
  vec3 sn = normalize(vN);
  vec3 n = normalize(mix(sn, fn, smoothstep(0.990, 0.997, fn.y)));
  /* r8 Part 3: steep ground (the coast's bank, the flanks of high hills) shows earth and rock. */
  float steep = smoothstep(0.32, 0.62, 1.0 - n.y) * smoothstep(1.0, 6.0, vDepth);
  /* 2026-12-20: the blades — full on plain ground, quieter under a region's colour (its hue stays), none on rock. */
  float blade = 1.0;
  if (uStation < 0.5) {
    vec2 gr = grassAt(g);
    blade = gr.x;
    /* 2026-12-24 (the mood): the grass shows through a region's colour — blades 0.48 (was 0.34) and their warmth 0.4 under a tint
       (the mean colour stays: the blades average to 1). */
    float k = mix(0.48, 0.62, plainW) * (1.0 - steep * 0.7);
    tint *= mix(1.0, gr.x, k);
    tint *= mix(vec3(1.0), mix(vec3(0.955, 1.0, 1.015), vec3(1.055, 1.023, 0.923), gr.y), mix(0.4, 0.7, plainW));
  }
  vec3 col = mix(tint, uRock, steep * 0.25);
  /* Sand: the beach and a strip inland. */
  float sand = 1.0 - smoothstep(-2.0, 7.0, vDepth);
  col = mix(col, uSand, sand);
  /* Wet sand under the water line darker. */
  col *= mix(1.0, 0.82, 1.0 - smoothstep(-uBeach, -uBeach * 0.4, vDepth));
  /* Hillshade from a low sun (same azimuth as the sun, 30° high): flat ground keeps its colour, slopes towards it lighter, away darker. */
  vec2 hz = normalize(uSun.xz + vec2(1e-5));
  vec3 L = vec3(hz.x * 0.866, 0.5, hz.y * 0.866);
  col *= clamp(1.0 + uHill * (dot(n, L) - L.y), 0.6, 1.14);
  /* Baked light: valleys darker (AO), ridges a little lighter. 2026-12-20 (owner: "too glossy"): the land has no mirror light at all —
     what looked like gloss were bright ridges and strong sun on smooth slopes; both are held back, so the ground reads matt. */
  col *= 1.0 + max(vAo - 1.0, 0.0) * 0.35;
  float px = max(fwidth(g.x), fwidth(g.y));
  if (vDepth > 1.0) {
    vec4 b = texture(uBorders, uv);
    /* Owner 2026-12-19 (tilt glitch): far away at grazing angles a pixel spans more than the stamped reach — every line fades out
       there instead of flooding the ground with its colour. */
    float land = smoothstep(1.0, 5.0, vDepth) * (1.0 - smoothstep(0.3, 0.55, px * 2.0 * uDpr / max(uReach, 1e-3))) * inLand;
    float dTop = b.r * uReach, dSub = b.g * uReach;
    /* r8 Part 4: close up the finer field of the same segments (where it sees no border: at least its reach away). */
    if (inFine) {
      vec4 bf = texture(uBordersF, uvf);
      dTop = bf.r < 0.996 ? bf.r * uReachF : max(dTop, uReachF);
      dSub = bf.g < 0.996 ? bf.g * uReachF : max(dSub, uReachF);
    }
    /* Constant width on the screen at every zoom (CSS px × the device ratio), a one-pixel smooth edge from fwidth.
       2026-12-24 (order §5): ONE continuous, clearly visible line on every ground (also green and conquered), the top level stronger
       than sub-regions — a cool slate (m3Own.pathLook), never brown, stone or orange; no decoration. */
    float wTop = px * ${X.top.toFixed(2)} * uDpr * 0.5;
    float aTop = 1.0 - smoothstep(wTop, wTop + px, dTop);
    float wSub = px * ${X.sub.toFixed(2)} * uDpr * 0.5;
    /* r9: inside the focused region its parts' borders always show (once the scan has passed), a little wider. */
    wSub *= 1.0 + 0.3 * inF;
    float aSub = (1.0 - smoothstep(wSub, wSub + px, dSub)) * max(uSubK, inF * behind);
    col = mix(col, uBorderSub, aSub * ${Z.sub.toFixed(2)} * land);
    col = mix(col, uBorderTop, aTop * ${Z.top.toFixed(2)} * land);
    if (uOwnOn > 0.5) {
      /* Round 4: field borders (thin, close up), the red outline of a lost field, the frontier of my territory at every zoom. */
      float dF = b.b * uReach;
      if (inFine) { vec4 bf = texture(uBordersF, uvf); dF = bf.b < 0.996 ? bf.b * uReachF : max(dF, uReachF); }
      float wF = px * 0.8 * uDpr * 0.5;
      float aF = (1.0 - smoothstep(wF, wF + px, dF)) * uFieldK;
      col = mix(col, uBorderSub, aF * 0.32 * land);
      /* 2026-12-24 (the mood): the outline of a lost field a fine line (1.4 px at 0.6; was 2.2 px at 0.85). */
      float wL = px * 1.4 * uDpr * 0.5;
      col = mix(col, uLose, meta.a * (1.0 - smoothstep(wL, wL + px, dF)) * 0.6 * land);
      /* 2026-12-19 (owner, evening): the frontier — ONE solid line round my whole territory (Start included), thicker than every
         region border, a soft glow on my side; at every zoom (never faded out at grazing angles: the width is capped below the stamped
         reach instead, so it cannot flood). */
      float dR = texture(uOwn, uv).r * uOwnReach;
      float landF = smoothstep(1.0, 5.0, vDepth) * inLand;
      float wR = min(px * FRONTIER_PX * uDpr * 0.5, uOwnReach * 0.45);
      float gw = min(max(px * uGlowPx * uDpr, wR), uOwnReach * 0.95);
      vec3 frontC = uPlayer.w >= 0.0 ? uPlayer.rgb : uKnow;
      col = mix(col, frontC, meta.r * (1.0 - smoothstep(0.0, gw, dR)) * uOwnMine.w * landF);
      /* Evening (study): a thin dark casing on the outer side of the player's line — told apart in greyscale and with colour blindness
         (deutan: orange-red vs an orange region or the amber hint) by lightness and shape, not by hue alone. */
      if (uPlayer.w >= 0.0) { /* 2026-12-20: capped below the stamped reach like the line itself — on slopes seen at a grazing angle it flooded whole fields dark brown. 2026-12-24 (the mood): 1 px at 0.55, a deeper shade of the orange (was 1.4 px of 0.28 × at 0.8). */ float wC = min(wR + px * 1.0 * uDpr, uOwnReach * 0.7); col = mix(col, frontC * 0.42, (1.0 - meta.r) * (1.0 - smoothstep(wC, min(wC + px, uOwnReach * 0.9), dR)) * 0.55 * landF); }
      col = mix(col, frontC, (1.0 - smoothstep(wR - px * 0.4, wR + px * 1.2, dR)) * 0.92 * landF);
    }
  }
#ifndef M3_LEAN
  /* Contour lines of the terrain of effort: a fixed height interval (they bunch on slopes and spread on plateaus); every 4th an index line. */
  if ((uContourK > 0.0 || uStation > 0.5) && vRel > 0.3 && uAmp > 0.5) {
    float h = vRel / uContourStep;
    float f = fract(h);
    float fw = max(fwidth(h), 1e-4);
    float d = min(f, 1.0 - f) / fw;
    float major = 1.0 - step(0.5, abs(mod(floor(h + 0.5), 4.0)));
    float w = mix(0.45, 0.95, major) * uDpr;
    /* Feedback 2026-12-19 (point 4): clean lines — a darker shade of the ground itself (not grey ink), and where they would bunch
       closer than ~4 px (cliffs, grazing views) they fade out instead of hatching the slope dark. */
    float a = (1.0 - smoothstep(w, w + 1.0, d)) * max(uContourK, uStation * 0.7) * smoothstep(0.3, 3.0, vRel) * (1.0 - smoothstep(0.18, 0.4, fw));
    col = uStation > 0.5 ? mix(col, uBorderSub, a * mix(0.3, 0.5, major)) : mix(col, col * 0.8, a * mix(0.45, 0.75, major));
  }
#endif
  /*
    2026-12-26 (the owner: "displayed directly on the grass … staying for all time") — THE WAYS, after everything else on the ground and
    before the light: they bend, darken and brighten with it, and go on over a border. Only their own state is asked, never the
    focus, the ownership or the zoom.
  */
  vec2 wayX = dFdx(g), wayY = dFdy(g);
  if (uWayOn > 0.5 && vDepth > 0.0) col = withWays(col, g, wayX, wayY, blade);
  /*
    Round 3 part B (§3) — THE STATION'S GROUND: a faint hex lattice on the island's own cells, its lines carrying the region's tint
    a little stronger than the fill (the fill stays within its 14 %); the contours above are its only relief texture.
  */
  if (uStation > 0.5 && vDepth > 0.5) {
    float e = hexEdge(g, uLatR);
    float wl = px * 0.7 * uDpr;
    float far = 1.0 - smoothstep(0.03, 0.07, px / uLatR);
    float la = (1.0 - smoothstep(wl, wl + px, e)) * far;
    vec3 latC = uLatCol + (tint - uLand) * 3.2;
    col = mix(col, latC, la * 0.85);
  }
  vec3 c = uStation > 0.5 ? col * (0.86 + 0.14 * max(dot(n, uSun), 0.0)) : shade(col, normalize(n + vec3(0.0, 0.7, 0.0)), min(vAo, 1.0));
  /* 2026-12-24 (order §7): the thing of the next step glows softly on the ground (still: no frame is drawn for it); unlit, like the scan. */
  if (uNext.w > 0.5) { float q = 1.0 - smoothstep(0.0, 1.0, distance(g, uNext.xy) / max(uNext.z, 1.0)); c = mix(c, uGlowC, q * q * 0.6); }
  /* 2026-12-24 (order §3): a clear ring on the ground round the thing whose box is open — light, with a dark casing (every ground). */
  if (uMark.w > 0.5) {
    float dm = abs(distance(g, uMark.xy) - uMark.z);
    float wM = px * ${we.toFixed(2)} * uDpr * 0.5, wK = wM + px * 1.5 * uDpr;
    c = mix(c, uRingK, (1.0 - smoothstep(wK, wK + px, dm)) * 0.8);
    c = mix(c, uRingC, 1.0 - smoothstep(wM, wM + px, dm));
  }
  /* r9: the scan line of the reveal (a light front over the focused region, fading as it reaches the edge); unlit, like a projection. */
  if (uRevealK < 1.0) {
    float ring = 1.0 - smoothstep(0.0, 0.022, abs(rd - front));
    float trail = (1.0 - smoothstep(0.0, 0.2, front - rd)) * step(rd, front) * 0.16;
    c = mix(c, uScan, max(ring * 0.6, trail) * inF * (1.0 - uRevealK * 0.7));
  }
  gl_FragColor = vec4(fogged(c, vW), 1.0);
}
`,Ue=`
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,Xe=`
${W}
uniform sampler2D uShore;
uniform vec4 uShoreBox;
uniform vec3 uWater;
uniform vec3 uSand;
uniform float uTime;
uniform float uRipple;
uniform float uBeach;
uniform float uStation;
uniform vec3 uCoast;
varying vec3 vW;
void main() {
  vec2 g = vec2(vW.x, -vW.z);
  vec2 uv = (g - uShoreBox.xy) / uShoreBox.zw;
  float d = -128.0;
  if (uv.x >= 0.0 && uv.y >= 0.0 && uv.x <= 1.0 && uv.y <= 1.0) d = texture(uShore, uv).r * 255.0 - 128.0;
  /* Round 3 part B: the station's sea is a still void with one thin coast line (no ripples, foam or glints). */
  if (uStation > 0.5) {
    float px = max(fwidth(g.x), fwidth(g.y));
    float line = 1.0 - smoothstep(px * 0.8 * uDpr, px * 0.8 * uDpr + px, abs(d + 1.5));
    gl_FragColor = vec4(fogged(mix(uWater, uCoast, line * 0.8), vW), 1.0);
    return;
  }
  /* 2026-12-24 (guardians order §6, the mood): SHALLOW, BRIGHTER WATER ALONG THE COAST THAT SLOWLY BECOMES DEEP — over the shore
     raster's whole reach (~125 units): a light shelf at the water line (water lifted towards the sand and a touch of turquoise), the
     open water's own colour a little out, deep water beyond; smooth (no ring, no band). */
  float shelf = smoothstep(-126.0, -uBeach * 0.55, d);
  float shallow = shelf * shelf * (3.0 - 2.0 * shelf);
  vec3 deep = uWater * 0.8;
  vec3 open = uWater * 0.96;
  vec3 near = mix(mix(uWater, uSand, 0.42), vec3(0.62, 0.86, 0.84) * (0.55 + 0.45 * dot(uWater, vec3(0.333))), 0.18) * 1.06;
  vec3 col = mix(mix(deep, open, smoothstep(0.0, 0.55, shallow)), near, shallow * shallow * shallow);
  float t = uTime * uRipple;
  vec3 n = normalize(vec3(sin(g.x * 0.045 + t * 0.55) * 0.05 + sin((g.x + g.y) * 0.021 - t * 0.33) * 0.04, 1.0,
                          sin(g.y * 0.052 - t * 0.42) * 0.05 + sin((g.x - g.y) * 0.017 + t * 0.27) * 0.04));
  vec3 v = normalize(cameraPosition - vW);
  float fres = pow(1.0 - max(dot(v, n), 0.0), 4.0);
  col = mix(col, uSkyCol * 1.3, fres * 0.45);
  float spec = pow(max(dot(reflect(-v, n), uSun), 0.0), 80.0);
  col += uSunCol * spec * 0.22;
  /* Foam along the water line. */
  float foam = 1.0 - smoothstep(0.0, 3.5, abs(d + uBeach * 0.55));
  col = mix(col, vec3(1.0), foam * 0.28 * shallow);
  vec3 c = col * (uSkyCol + uSunCol * 0.6);
  gl_FragColor = vec4(fogged(c, vW), 1.0);
}
`,Ze=`
${ae}
attribute vec2 aSideDir;
attribute vec4 aStyle;
attribute vec4 aCol;
attribute float aAlong;
uniform float uPxK;
varying float vAlong;
varying float vSide;
varying vec4 vStyle;
varying vec4 vCol;
varying vec3 vW;
varying vec3 vN;
void main() {
  /* r8 Part 3: position = (x, lift, −y); both edges drape on the ground itself (no edge sinks into a side slope or floats). */
  vec3 c = vec3(position.x, groundH(vec2(position.x, -position.z)) + position.y, position.z);
  vec4 vc = viewMatrix * modelMatrix * vec4(c, 1.0);
  float px = max(-vc.z, 1.0) * uPxK;
  float side = aStyle.w;
  float half_ = max(aStyle.y * 0.5, px * aCol.a);
  vec3 p = c + vec3(aSideDir.x, 0.0, -aSideDir.y) * half_ * side;
  /* Between its vertices a strip is straight while the ground bends: a little more lift where the ground is steep. */
  vec2 gq = vec2(p.x, -p.z);
  float hq = groundH(gq), sx = groundH(gq + vec2(uHGrid.z, 0.0)) - hq, sy = groundH(gq + vec2(0.0, uHGrid.z)) - hq;
  p.y = hq + position.y + 0.35 * length(vec2(sx, sy));
  /* 2026-12-24 (the mood): the ground's own normal here — a path is lit like the ground it lies on. */
  vN = normalize(vec3(-sx, uHGrid.z, sy));
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  vAlong = aAlong;
  vSide = side;
  vStyle = vec4(aStyle.x, half_ * 2.0, aStyle.z, 0.0);
  vCol = aCol;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,Je=`
${W}
uniform float uFade;
varying float vAlong;
varying float vSide;
varying vec4 vStyle;
varying vec4 vCol;
varying vec3 vW;
varying vec3 vN;
void main() {
  float w = vStyle.y;
  float edge = fwidth(vSide);
  /* 2026-12-24 (the owner: "not sharp — propositions"): the outer half of each side feathers (far away its middle stays full). */
  float a = 1.0 - smoothstep(1.0 - clamp(edge * 2.0, 0.5, 0.9), 1.0, abs(vSide));
  if (vStyle.x > 0.5 && vStyle.x < 1.5) {
    float period = max(w * 3.2, 7.0);
    float f = fract(vAlong / period);
    if (f > 0.58) discard;
  } else if (vStyle.x > 1.5 && vStyle.x < 2.5) {
    float period = max(w * 2.4, 5.0);
    float u = (fract(vAlong / period) - 0.5) * period;
    float r = length(vec2(u, vSide * w * 0.5));
    float rr = w * 0.5;
    a *= 1.0 - smoothstep(rr - fwidth(r) * 1.2, rr, r);
    if (a <= 0.01) discard;
  }
  vec3 c = shade(vCol.rgb, normalize(normalize(vN) + vec3(0.0, 0.7, 0.0)), 1.0);
  gl_FragColor = vec4(fogged(c, vW), a * vStyle.z * uFade);
}
`,Fe=`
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
`,Ce=`
${W}
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vGlow;
varying float vPart;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 c = rimmed(shade(vC, n, 1.0), n, vW);
  c = mix(c, vC * 1.15 + 0.08, clamp(vGlow, 0.0, 1.0));
  gl_FragColor = vec4(fogged(c, vW), 1.0);
}
`,Qe=`
attribute vec4 aBody;
attribute vec3 aTCol;
attribute vec4 aTop;
varying vec3 vN;
varying vec3 vW;
varying float vY;
varying vec4 vBody;
varying vec3 vC;
varying float vTop;
varying vec4 vTopC;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vY = position.y * aBody.x;
  vBody = aBody;
  vC = aTCol;
  vTop = normal.y;
  vTopC = aTop;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,et=`
${W}
uniform vec3 uFloor;
uniform float uBands;
varying vec3 vN;
varying vec3 vW;
varying float vY;
varying vec4 vBody;
varying vec3 vC;
varying float vTop;
varying vec4 vTopC;
void main() {
  vec3 col = vC;
  bool stoneTop = vTop > 0.5 && vTopC.w > 0.5;
  if (stoneTop) col = vTopC.rgb;
  float discTop = vBody.y * vBody.z;
  if (vTop < 0.5 && vBody.y > 0.5 && vY < discTop) {
    col = mix(col, uFloor, 0.22);
    float f = vY / max(vBody.z, 0.01);
    float fr = fract(f);
    float d = min(fr, 1.0 - fr) / max(fwidth(f), 1e-4);
    col *= mix(1.0, 0.84, (1.0 - smoothstep(0.5, 1.5, d)) * uBands);
  }
  if (vTop > 0.5 && !stoneTop) col = col * 1.1 + 0.04;
  float l = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(col, vec3(l), vBody.w * 0.5);
  vec3 nn = normalize(vN);
  vec3 c = rimmed(shade(col, nn, 1.0), nn, vW);
  gl_FragColor = vec4(fogged(c, vW), 1.0);
}
`,tt=`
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
`,ot=`
${W}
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
`,at=`
${W}
uniform vec3 uFirm;
uniform vec3 uDue;
uniform vec3 uNone;
uniform vec3 uLine;
uniform float uLineW;
varying vec2 vP;
varying vec4 vRing;
varying vec3 vBand;
varying vec3 vW;
float cut(float t, float at, float r, float w) {
  float d = abs(t - at);
  d = min(d, 1.0 - d) * 6.2831853 * r;
  return 1.0 - smoothstep(uLineW * 0.5, uLineW * 0.5 + w, d);
}
void main() {
  float r = length(vP), t = fract(atan(vP.x, -vP.y) / 6.2831853 + 1.0), w = fwidth(r) * 1.2;
  vec3 col = t < vRing.x ? uFirm : t < vRing.y ? uDue : uNone;
  if (vRing.z < 0.5) {
    float k = cut(t, 0.0, r, w);
    if (vRing.x > 0.0001) k = max(k, cut(t, vRing.x, r, w));
    if (vRing.y < 0.9999) k = max(k, cut(t, vRing.y, r, w));
    col = mix(col, uLine, k);
  }
  col = mix(col, uLine, clamp(vRing.w, 0.0, 1.0) * 0.6);
  vec3 c = col * (uSkyCol + uSunCol * 0.75);
  gl_FragColor = vec4(fogged(c, vW), 1.0);
}
`,nt=`
${ae}
attribute vec4 aCol;
varying vec2 vP;
varying vec4 vCol;
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  /* r8 Part 3: draped on the ground (a halo on a slope neither sinks nor floats). */
  w.y = groundH(vec2(w.x, -w.z)) + 0.25;
  vW = w.xyz;
  vP = position.xz;
  vCol = aCol;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,it=`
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
  } else if (vCol.a >= 2.0) {
    /* 2026-12-24 (guardians order §6, the mood) — a LONG SOFT SHADOW away from the low sun: an ellipse from the foot (x = −1) to the
       tip (x = +1), its edge soft all round and lighter towards the tip (a = 2 + strength). */
    a = (1.0 - smoothstep(0.3, 1.0, r)) * mix(1.0, 0.35, smoothstep(-0.6, 1.0, vP.x)) * (vCol.a - 2.0);
  } else {
    a = (1.0 - smoothstep(0.25, 1.0, r)) * vCol.a;
  }
  if (a < 0.004) discard;
  gl_FragColor = vec4(vCol.rgb, a);
}
`,rt=`
attribute vec4 aBody;
attribute vec4 aState;
varying vec3 vN;
varying vec3 vW;
varying vec2 vLocal;
varying float vY;
varying vec4 vBody;
varying vec4 vState;
varying float vTop;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vLocal = position.xz;
  vY = position.y * aBody.x;
  vBody = aBody;
  vState = aState;
  vTop = normal.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,st=`
${W}
uniform vec3 uGlass;
uniform vec3 uKnow;
uniform vec3 uAttn;
uniform vec3 uStruct;
uniform vec3 uGround;
uniform float uTime;
uniform float uPulse;
varying vec3 vN;
varying vec3 vW;
varying vec2 vLocal;
varying float vY;
varying vec4 vBody;
varying vec4 vState;
varying float vTop;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(cameraPosition - vW);
  float fres = pow(1.0 - abs(dot(n, v)), 3.0);
  int st = int(vState.x + 0.5);
  float pulse = (0.5 + 0.5 * sin(uTime * 1.7)) * uPulse;
  /* The fill: dark glass; discovered a dim inner light; conquered a little more; fading an amber breath. */
  vec3 fill = uGlass;
  vec3 edgeC = uStruct * 1.7;
  if (st == 1) { fill += uKnow * 0.13; edgeC = uKnow * 0.55; }
  else if (st == 2) { fill += uKnow * 0.2; edgeC = uKnow * 0.95; }
  else if (st == 3) { fill += uAttn * (0.05 + 0.08 * pulse); edgeC = mix(uKnow * 0.4, uAttn, 0.3 + 0.5 * pulse); }
  /* Locked discs: deeper glass with a groove per disc. */
  float discTop = vBody.y * vBody.z;
  if (vTop < 0.5 && vBody.y > 0.5 && vY < discTop) {
    fill = mix(fill, uGround, 0.35);
    float f = vY / max(vBody.z, 0.01);
    float fr = fract(f);
    float dg = min(fr, 1.0 - fr) / max(fwidth(f), 1e-4);
    fill = mix(fill, uStruct * 1.4, (1.0 - smoothstep(0.5, 1.5, dg)) * 0.8);
  }
  vec3 col = fill * (0.7 + 0.3 * max(dot(n, uSun), 0.0)) + uKnow * fres * 0.22;
  /* The outline: the six vertical edges and the top rim (the top face carries the emissive ring). */
  if (vTop < 0.5) {
    float a = atan(vLocal.x, vLocal.y) / 1.0471976;
    float f = fract(a);
    float de = min(f, 1.0 - f) / max(fwidth(a), 1e-4);
    float dt = (vBody.x - vY) / max(fwidth(vY), 1e-4);
    float e = 1.0 - smoothstep(0.6 * uDpr, 0.6 * uDpr + 1.0, min(de, dt));
    col = mix(col, edgeC, e);
  } else col = fill * 0.8;
  col = mix(col, uGround * 1.2, vBody.w * 0.65);
  gl_FragColor = vec4(fogged(col, vW), 1.0);
}
`,lt=`
${W}
uniform vec3 uKnow;
uniform vec3 uAttn;
uniform vec3 uStruct;
uniform vec3 uGround;
uniform float uTime;
uniform float uPulse;
varying vec2 vP;
varying vec4 vRing;
varying vec3 vBand;
varying vec3 vW;
void main() {
  int st = int(vRing.w + 0.5);
  float pulse = (0.5 + 0.5 * sin(uTime * 1.7)) * uPulse;
  vec3 col;
  if (st == 2) col = uKnow * 1.12 + 0.04;
  else if (st == 3) col = mix(uKnow * 0.32, uAttn, 0.3 + 0.5 * pulse);
  else if (st == 1) {
    float t = fract(atan(vP.x, -vP.y) / 6.2831853 + 1.0);
    float nn = max(vRing.x, 1.0), s = t * nn, f = fract(s), edge = fwidth(s);
    if (nn > 1.5 && (f < edge * 1.2 + 0.03 || f > 1.0 - edge * 1.2 - 0.03)) discard;
    col = floor(s) < vRing.y ? uKnow * 0.8 : uKnow * 0.3;
  } else col = uStruct * 1.6;
  col = mix(col, vec3(1.0), vBand.x * 0.6);
  col = mix(col, uGround, vBand.y * 0.6);
  gl_FragColor = vec4(fogged(col, vW), 1.0);
}
`,ct=`
${W}
uniform vec3 uKnow;
uniform vec3 uStruct;
uniform vec3 uGround;
varying vec2 vP;
varying vec4 vRing;
varying vec3 vBand;
varying vec3 vW;
void main() {
  float t = fract(atan(vP.x, -vP.y) / 6.2831853 + 1.0);
  vec3 col = t < vRing.x ? uKnow * 1.05 : t < vRing.y ? mix(uStruct, uKnow, 0.42) : uStruct * 1.25;
  col = mix(col, uGround, vRing.z * 0.6);
  gl_FragColor = vec4(fogged(col, vW), 1.0);
}
`,L=e=>[e[0]/255,e[1]/255,e[2]/255],C=(e,a,t)=>[e[0]+(a[0]-e[0])*t,e[1]+(a[1]-e[1])*t,e[2]+(a[2]-e[2])*t];function ut(){return{uSun:{value:[0,1,0]},uSunCol:{value:[.5,.5,.5]},uSkyCol:{value:[.5,.5,.5]},uBounce:{value:[.3,.3,.3]},uFogCol:{value:[1,1,1]},uFog:{value:[1e6,2e6]},uAir:{value:[1e6,2e6,0]},uTime:{value:0},uAmp:{value:0},uAmpM:{value:0},uRim:{value:.32},uDpr:{value:1},uSway:{value:1}}}const B={day:.6,dark:.5},Q={day:[1,.9,.76],dark:[1,.95,.86]},We=[.97,.99,1.03],Y=-135*Math.PI/180;function vt(e){const a=e.dark?B.dark:B.day;return{dx:-Math.sin(Y),dy:-Math.cos(Y),perH:.62/Math.tan(a)}}function ft(e){return e.dark?[10,14,28]:C(C(e.ink,[0,0,0],.5),[24,34,64],.3)}function _e(e){const a=e.dark?B.dark:B.day,t=Y,n=Math.sin(t),o=Math.cos(t),r=Math.cos(a),l=L(e.sky),f=e.dark?.4:.62,u=e.dark?.57:.63,c=e.dark?Q.dark:Q.day,s=L(e.glow.colour),i=L(e.land);return{sun:[n*r,Math.sin(a),-o*r],sunCol:[0,1,2].map(v=>f*c[v]*(.75+.25*(s[v]*e.glow.a+(1-e.glow.a)))),skyCol:[0,1,2].map(v=>u*We[v]*(.8+.2*l[v])),bounce:[0,1,2].map(v=>u*.62*(.75+.25*i[v])),fogCol:l}}function dt(e,a){const t=_e(a);e.uSun.value=t.sun,e.uSunCol.value=t.sunCol,e.uSkyCol.value=t.skyCol,e.uBounce.value=t.bounce,e.uFogCol.value=t.fogCol}const ht={trunk:0,stone:1,roof:2,dark:3,wood:6,sand:7};function ke(e){const a=C(e.land,e.floor,.55);return[e.trunk,C(a,e.ink,.08),C([168,84,58],e.tint,e.tintK),C(e.ink,e.land,.25),e.ink,C(e.surface,e.floor,.2),C(e.trunk,e.sand,.35),e.sand]}function j(e,a=!1){const t=[],n=[],o=[],r=[];for(const f of e){const u=f.geo.index!==null?f.geo.toNonIndexed():f.geo.clone();f.at!==void 0&&u.applyMatrix4(f.at),a||(u.deleteAttribute("normal"),u.computeVertexNormals());const c=u.getAttribute("position"),s=u.getAttribute("normal");for(let i=0;i<c.count;i+=1)t.push(c.getX(i),c.getY(i),c.getZ(i)),n.push(s.getX(i),s.getY(i),s.getZ(i)),o.push(f.part),r.push(f.role??0);u.dispose(),f.geo.dispose()}const l=new ue;return l.setAttribute("position",new O(t,3)),l.setAttribute("normal",new O(n,3)),l.setAttribute("aPart",new O(o,1)),l.setAttribute("aRole",new O(r,1)),l.setAttribute("aVCol",new O(new Float32Array(t.length),3)),l}function Ne(e,a){const t=e.getAttribute("aRole"),n=e.getAttribute("aVCol");for(let o=0;o<t.count;o+=1){const r=a[t.getX(o)]??a[0];n.setXYZ(o,r[0]/255,r[1]/255,r[2]/255)}n.needsUpdate=!0}const mt=()=>new I;function ne(e,a={}){const t={};return a.sway===!0&&(t.SWAY="1"),a.jitter===!0&&(t.JITTER="1"),new ee({vertexShader:Fe,fragmentShader:Ce,uniforms:{...e},defines:t,side:se})}class V{constructor(a,t,n,o,r=16){T(this,"mesh");T(this,"cap");T(this,"attrs",{});T(this,"sizes");this.parent=a,this.geo=t,this.mat=n,this.sizes=o,this.cap=r,this.mesh=this.make(r)}make(a){for(const[n,o]of Object.entries(this.sizes)){const r=new le(new Float32Array(a*o),o);this.attrs[n]=r,this.geo.setAttribute(n,r)}const t=new ce(this.geo,this.mat,a);return t.frustumCulled=!1,t.count=0,t.matrixAutoUpdate=!1,this.parent.add(t),t}ensure(a){if(a<=this.cap)return;let t=this.cap;for(;t<a;)t*=2;this.parent.remove(this.mesh),this.mesh.dispose(),this.cap=t,this.mesh=this.make(t)}setMatrix(a,t){this.mesh.setMatrixAt(a,t)}set(a,t,...n){const o=this.attrs[a];o.array.set(n,t*o.itemSize)}commit(a){this.mesh.count=a,this.mesh.visible=a>0,this.mesh.instanceMatrix.needsUpdate=!0;for(const t of Object.values(this.attrs))t.needsUpdate=!0}dispose(){this.parent.remove(this.mesh),this.mesh.dispose(),this.geo.dispose(),this.mat.dispose()}}function G(e,a,t,n,o,r,l,f=0){const u=Math.cos(f),c=Math.sin(f);return e.set(u*o,0,-c*l,a,0,r,0,n,c*o,0,u*l,-t,0,0,0,1)}const Te=7,Oe=[196,62,48];function Pe(e){if(e===de)return[[.09,.11,.08,.2,-.13,.3],[.09,.11,.08,.2,.13,.3],[.23,.24,.23,.22,0,0],[.59,.15,.15,.15,0,.04]];const a=e>=0,t=a?Math.sin(e*2*Math.PI):0,n=.1,o=.13,r=.06,l=[n+(a?Math.max(0,t)*r:0),n*1.1,n*.8,n*1.3,-.11,t*o],f=[n+(a?Math.max(0,-t)*r:0),n*1.1,n*.8,n*1.3,.11,-t*o],u=a?Math.abs(Math.cos(e*2*Math.PI))*.02:0;return[l,f,[.45+u,.22,.27,.2,0,0],[.84+u,.15,.15,.15,0,.01]]}function gt(e,a){const t=new q;t.matrixAutoUpdate=!1,e.add(t);const n=j([{geo:new $(1,2),part:0}]),o=new V(t,n,ne(a),{aCol:4},64),r=new I;let l="";return{group:t,update(f,u){u.key!==l&&(l=u.key,Ne(n,ke(u))),o.ensure(f.length*4);let c=0;for(const s of f){if(s.here<=.01)continue;const i=Te*(s.scale??1)*(.4+.6*s.here),v=fe(s.state),S=s.colour??(s.defender?C(u.floor,Oe,v):C(u.floor,u.lit,v)),A=s.colour!==void 0?C(s.colour,[255,250,240],.55):S,d=C(S,u.floor,.35),g=Math.sin(s.yaw),R=Math.cos(s.yaw),M=Math.cos(s.yaw),_=-Math.sin(s.yaw);Pe(s.step??-1).forEach(([m,y,h,w,x,F],b)=>{const p=s.x+(M*x+g*F)*i,k=s.y+(_*x+R*F)*i;o.setMatrix(c,G(r,p,k,s.foot+m*i,y*i,h*i,w*i,s.yaw)),o.set("aCol",c,...L(b<2?d:b===2?S:A),s.colour!==void 0?.25:0),c+=1})}o.commit(c)},dispose(){o.dispose(),e.remove(t)}}}function Le(e,a){const t=e>=0,n=t?Math.sin(e*2*Math.PI):0,o=.1,r=.13,l=.06,f=t?Math.abs(Math.cos(e*2*Math.PI))*.02:0;return P(a,0,o+(t?Math.max(0,n)*l:0),o*1.1,o*.8,o*1.3,-.11,n*r),P(a,6,o+(t?Math.max(0,-n)*l:0),o*1.1,o*.8,o*1.3,.11,-n*r),P(a,12,.45+f,.22,.27,.2,0,0),P(a,18,.84+f,.15,.15,.15,0,.01),a}function P(e,a,t,n,o,r,l,f){e[a]=t,e[a+1]=n,e[a+2]=o,e[a+3]=r,e[a+4]=l,e[a+5]=f}const Be=`
attribute vec4 aCol;
attribute float aFade;
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vGlow;
varying float vA;
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  vC = aCol.rgb;
  vGlow = aCol.a;
  vA = aFade;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`,Ge=`
${W}
varying vec3 vN;
varying vec3 vW;
varying vec3 vC;
varying float vGlow;
varying float vA;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 c = rimmed(shade(vC, n, 1.0), n, vW);
  c = mix(c, vC * 1.15 + 0.08, clamp(vGlow, 0.0, 1.0));
  gl_FragColor = vec4(fogged(c, vW), vA);
}
`;function pt(e,a,t){const n=new q;n.name="guardians",n.matrixAutoUpdate=!1,e.add(n);const o=j([{geo:new $(1,t==="phone"?1:2),part:0}]),r=new ee({vertexShader:Be,fragmentShader:Ge,uniforms:{...a},transparent:!0,depthWrite:!0,side:ve}),l=new V(n,o,r,{aCol:4,aFade:1},64);l.mesh.renderOrder=6;const f=new I,u=new Array(24).fill(0);return{group:n,update(c,s,i){var S;l.ensure(c.nFigures*5),l.mesh.renderOrder!==6&&(l.mesh.renderOrder=6);let v=0;for(let A=0;A<c.n;A+=1){const d=c.poses[A];if(c.lods[A]!==2||d.here<=.01||d.alpha<=.01)continue;const g=s*d.scale*(.55+.45*d.here),R=i(A),M=Math.sin(d.yaw),_=Math.cos(d.yaw),m=Math.cos(d.yaw),y=-Math.sin(d.yaw);Le(d.step,u);for(let h=0;h<4;h+=1){let w=u[h*6],x=u[h*6+5];h===2&&(w-=.03*d.bow,x+=.06*d.bow),h===3&&(w-=.1*d.bow,x+=.17*d.bow);const F=u[h*6+4],b=d.x+(m*F+M*x)*g,p=d.y+(y*F+_*x)*g;l.setMatrix(v,G(f,b,p,d.foot+w*g,u[h*6+1]*g,u[h*6+2]*g,u[h*6+3]*g,d.yaw));const k=h<2?R.feet:h===2?R.body:R.head;l.set("aCol",v,k[0]/255,k[1]/255,k[2]/255,h===3?.12:.04),l.set("aFade",v,d.alpha),v+=1}if(((S=c.marks[A])==null?void 0:S.banner)===!0){const h=D.handR*g;l.setMatrix(v,G(f,d.x+D.side*g,d.y,d.foot+D.hand*g,h,h,h,0)),l.set("aCol",v,R.head[0]/255,R.head[1]/255,R.head[2]/255,.12),l.set("aFade",v,d.alpha),v+=1}}l.commit(v)},clear(){l.commit(0)},dispose(){l.dispose(),e.remove(n)}}}function wt(e,a){const t=new q;t.name="flowers",t.matrixAutoUpdate=!1,e.add(t);const n=j([{geo:new $(1,0),part:0}]),o=new V(t,n,ne(a),{aCol:4},32),r=new I;return{group:t,update(l,f){o.ensure(l.nFlowers);for(let u=0;u<l.nFlowers;u+=1){const c=l.flowers[u],s=1.9*c.size*c.k;o.setMatrix(u,G(r,c.x,c.y,f(c.x,c.y)+.6*c.k,s,s*.42,s,u*.7)),o.set("aCol",u,c.tone[0]/255,c.tone[1]/255,c.tone[2]/255,.18)}o.commit(l.nFlowers)},clear(){o.commit(0)},dispose(){o.dispose(),e.remove(t)}}}export{ke as A,it as B,ht as C,vt as D,ft as E,gt as F,xe as G,ct as H,V as I,wt as J,at as K,W as L,Te as M,Je as R,Xe as S,Ve as T,N as W,je as a,Ue as b,pt as c,Ke as d,Ze as e,nt as f,Ye as g,$e as h,ot as i,tt as j,ne as k,ut as l,C as m,j as n,mt as o,G as p,st as q,L as r,dt as s,rt as t,lt as u,et as v,qe as w,Qe as x,Ne as y,_e as z};
