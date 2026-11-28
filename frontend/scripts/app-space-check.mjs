/**
 * 2026-11-28 — DER RAUM EINER SZENE (`presentation/space.ts`), ohne Browser:
 *   1. lesen und schreiben (Vorgaben je Rolle, deckende Ebene, Tor, "tall"), ungültige Bilder fallen fort;
 *   2. die eine Kamera: stetig über Szenengrenzen, rückwärts dasselbe, jede Szene ruht an ihrem Anfang;
 *   3. Perspektive: nahe Ebenen wachsen schneller als ferne, alles um den Fluchtpunkt, die ferne deckt immer, Vorbeigefahrenes ist fort;
 *   4. das Tor: Öffnung im Ausschnitt eines deckenden Bildes, auf der Bühne, als clip-path;
 *   5. der Wechsel "travel": Texte nie zugleich, der Raum bleibt ganz, mit Tor oben;
 *   6. die Prüfungen (dieselben, die Import und Vorschau melden) und das Beispiel „example-space-page".
 *
 *   node scripts/app-space-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-space-'));
const entries = { sp: 'src/app/pages/presentation/space.ts', pr: 'src/app/pages/presentation/presentation.ts', mo: 'src/app/pages/presentation/presentationMotion.ts', nd: 'src/app/pages/pageImageNeeds.ts' };
await build({
  entryPoints: entries, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', loader: { '.css': 'empty' },
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }
});
globalThis.BroadcastChannel = undefined;
const load = (n) => import(pathToFileURL(join(workspace, `${n}.js`)).href);
const [SP, PR, MO, ND] = await Promise.all(Object.keys(entries).map(load));

let failed = 0, passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const ID = 'page-image:00000000-0000-4000-8000-000000000001';

/* -- 1. Lesen und schreiben ---------------------------------------------------------------- */
{
  const space = SP.readSpace({ planes: [
    { image: ID, role: 'back' },
    { image: ID, role: 'subject', x: 40, y: 60, w: 20, tall: { w: 40 } },
    { image: ID, role: 'near', depth: 200, w: 140 },
    { image: 'javascript:alert(1)', role: 'near' },
    { image: ID, role: 'odd' }
  ] }, PR.mediaUrl);
  check('roles: defaults by role, invalid image dropped, unknown role → subject', space.planes.map((p) => [p.role, p.depth, p.cover]), [['back', 4000, true], ['subject', 1500, false], ['near', 200, false], ['subject', 1500, false]]);
  check('a cover plane fills the stage', [space.planes[0].x, space.planes[0].y, space.planes[0].w, space.planes[0].h], [50, 50, 100, 100]);
  check('round trip through the scene JSON', SP.readSpace(SP.spaceJson(space), PR.mediaUrl), space);
  const scene = PR.readScene({ key: 'a', change: 'travel', space: SP.spaceJson(space) }, 0);
  check('a scene keeps its space and the travel change (1700 ms)', [scene.change, scene.duration, scene.space.planes.length], ['travel', 1700, 4]);
  check('sceneJson writes the space back', PR.sceneJson(scene).space.planes.length, 4);
  check('no planes → no space', SP.readSpace({ planes: [] }, PR.mediaUrl), null);
}

/* -- 2. Die eine Kamera --------------------------------------------------------------------- */
{
  const rests = [0, 2, 4];
  const travels = [900, 1200, 600];
  const at = (s) => SP.cameraZ(rests, travels, s);
  check('each scene rests at its start (camera 0 there)', [at(0)[0], at(2)[1], at(4)[2]], [0, 0, 0]);
  check('scene 1 travels 900 by the rest of scene 2', at(2)[0], 900);
  check('before its rest a scene sees a negative camera (it is still ahead)', at(1)[1], -450);
  let continuous = true;
  for (let s = 0; s < 5; s += 0.01) { const a = at(s)[0], b = at(s + 0.01)[0]; if (b < a - 1e-9 || b - a > 9) continuous = false; }
  check('the camera only moves forward and without jumps', continuous, true);
  check('backwards is the same picture (pure in s)', at(3.3), at(3.3));
  check('reversible: same s → same camera after going on', JSON.stringify(at(1.7)) === JSON.stringify(SP.cameraZ(rests, travels, 1.7)), true);
  check('travel defaults: gate depth, else 60 % to the subject',
    [SP.travelOf(SP.readSpace({ planes: [{ image: ID, role: 'back', depth: 1200, gate: { x: 50, y: 60, w: 10, h: 30 } }] }, PR.mediaUrl)), SP.travelOf(SP.readSpace({ planes: [{ image: ID, role: 'subject', depth: 1000 }] }, PR.mediaUrl))],
    [1200, 600]);
}

/* -- 3. Perspektive ------------------------------------------------------------------------- */
{
  const space = SP.readSpace({ planes: [
    { image: ID, role: 'back', depth: 6000 },
    { image: ID, role: 'subject', depth: 1500, x: 50, y: 57, w: 12 },
    { image: ID, role: 'near', depth: 260, x: 20, y: 30, w: 60, h: 60 }
  ] }, PR.mediaUrl);
  const focus = SP.focusFor(space, false, null);
  check('focus defaults to the subject', focus, { x: 50, y: 57 });
  const [b, s, n] = space.planes.map((p) => SP.planeAt(p, 200, focus, false));
  check('near grows faster than the subject, the subject faster than the back', n.k > s.k && s.k > b.k && b.k > 1, true);
  check('scale is depth / (depth − camera)', near(s.k, 1500 / 1300), true);
  check('everything spreads from the focus (the near plane moves away from it)', n.x < 20 && n.y < 30, true);
  check('the subject stays on the axis', [s.x, s.y], [50, 57]);
  const before = SP.planeAt(space.planes[0], -500, focus, false);
  check('the far cover plane never gets smaller than the screen', before.k, 1);
  const passed2 = SP.planeAt(space.planes[2], 255, focus, false);
  check('a plane the camera has passed is gone', passed2.visible, false);
  const fading = SP.planeAt(space.planes[2], 260 - 260 / 10, focus, false);
  check('a plane right before the camera fades (×10 is between 7 and 14)', fading.opacity > 0 && fading.opacity < 1, true);
}

/* -- 4. Das Tor ------------------------------------------------------------------------------- */
{
  const space = SP.readSpace({ planes: [{ image: ID, role: 'back', depth: 1200, crop: '50% 60%', gate: { shape: 'arch', x: 50, y: 64, w: 16, h: 36 } }] }, PR.mediaUrl);
  const gate = space.planes[0];
  { const g = SP.gateInBox(gate, SP.boxFor(gate, false), 16 / 10, { w: 1600, h: 1000 }); check('same aspect as the stage: the opening stays where the image has it', [g.shape, ...[g.x, g.y, g.w, g.h].map((v) => Math.round(v * 1e6) / 1e6)], ['arch', 50, 64, 16, 36]); }
  const tall = SP.gateInBox(gate, SP.boxFor(gate, true), 16 / 9, { w: 390, h: 844 });
  check('phone: the image is cropped sideways, the opening widens and stays centred', near(tall.x, 50, 1e-9) && tall.w > 50 && near(tall.y, 64) , true);
  check('crop moves the opening (crop left: the opening shifts right)', SP.gateInBox({ ...gate, crop: 'left' }, { ...SP.boxFor(gate, true), crop: 'left' }, 16 / 9, { w: 390, h: 844 }).x > 50, true);
  const clip = SP.gateClip({ shape: 'rect', x: 50, y: 50, w: 20, h: 40 });
  check('clip-path: the whole box minus the hole (evenodd)', clip.startsWith('polygon(evenodd, 0% 0%, 100% 0%, 100% 100%, 0% 100%, 0% 0%, 40% 30%'), true);
  const at = SP.planeAt(gate, 600, SP.focusFor(space, false, SP.gateInBox(gate, SP.boxFor(gate, false), 16 / 10, { w: 1600, h: 1000 })), false, 1.6, null);
  const onStage = SP.gateOnStage(at, { shape: 'rect', x: 50, y: 64, w: 16, h: 36 });
  check('halfway to the gate the opening is twice as big', [near(at.k, 2), near(onStage.w, 32)], [true, true]);
}

/* -- 5. Der Wechsel "travel" ------------------------------------------------------------------- */
{
  const zones = MO.zonesOf([2, 2]);
  const changes = ['fade', 'travel'];
  let overlap = false;
  for (let s = 1; s <= 2; s += 0.02) {
    const a = MO.sceneState(zones, 0, s, changes, false, [], [false]);
    const b = MO.sceneState(zones, 1, s, changes, false, [], [false]);
    if (a.visible && b.visible && a.opacity > 0.01 && b.opacity > 0.01) overlap = true;
  }
  check('texts of two scenes are never visible at once', overlap, false);
  const mid = MO.sceneState(zones, 0, 1.5, changes, false, [], [false]);
  check('the outgoing space stays whole while its text is gone', [mid.ground, mid.opacity], [1, 0]);
  const comingDissolve = MO.sceneState(zones, 1, 1.5, changes, false, [], [false]);
  check('without a gate the next space fades in above', comingDissolve.ground > 0 && comingDissolve.ground < 1 && !mid.above, true);
  const gated = MO.sceneState(zones, 0, 1.5, changes, false, [], [true]);
  const behind = MO.sceneState(zones, 1, 1.5, changes, false, [], [true]);
  check('with a gate: the gated scene lies above, the next one is whole behind it', [gated.above, behind.ground], [true, 1]);
  check('reduced motion: travel becomes a fade', MO.calmerChange('travel', true), 'fade');
}

/* -- 6. Prüfungen und das Beispiel ----------------------------------------------------------- */
{
  const sp = (planes, extra = {}) => SP.readSpace({ planes, ...extra }, PR.mediaUrl);
  const keys = (scenes) => SP.spaceProblems(scenes).map((p) => p.key);
  check('no full-screen far plane', keys([{ key: 'a', change: 'fade', space: sp([{ image: ID, role: 'subject' }]) }]), ['noBack']);
  check('a gate needs a next space with travel', keys([{ key: 'a', change: 'fade', space: sp([{ image: ID, role: 'back', depth: 900, gate: {} }]) }, { key: 'b', change: 'fade', space: sp([{ image: ID, role: 'back' }]) }]), ['noTravelChange']);
  check('travel short of the gate', keys([{ key: 'a', change: 'fade', space: sp([{ image: ID, role: 'back', depth: 900, gate: {} }], { travel: 500 }) }, { key: 'b', change: 'travel', space: sp([{ image: ID, role: 'back' }]) }]), ['gateNotLast']);
  check('a near plane inside the screen shows its edges', keys([{ key: 'a', change: 'fade', space: sp([{ image: ID, role: 'back', clean: true }, { image: ID, role: 'near', x: 50, y: 50, w: 30, h: 30 }]) }]), ['nearInside']);
  check('a cut-out on a photo that is not a clean plate', keys([{ key: 'a', change: 'fade', space: sp([{ image: ID, role: 'back' }, { image: ID, role: 'subject' }]) }]), ['subjectOverPhoto']);
  check('a near plane deeper than the subject', keys([{ key: 'a', change: 'fade', space: sp([{ image: ID, role: 'back', clean: true }, { image: ID, role: 'subject', depth: 500 }, { image: ID, role: 'near', depth: 800, w: 140 }]) }]), ['depthOrder']);

  const doc = JSON.parse(await readFile('../templates/cogita/przyklad-przestrzen-strona.json', 'utf8'));
  const needs = ND.readImageNeeds(doc);
  const placed = ND.resolveImageNeeds(doc, new Map(needs.needs.map((n) => [n.key, ND.PREVIEW_REF]))).doc;
  const show = PR.readShow(placed.show);
  check('example-space-page: every scene with planes reads them', show.scenes.map((s) => s.space?.planes.length ?? 0), [3, 1, 3, 0]);
  check('example-space-page: no space problems', SP.spaceProblems(show.scenes), []);
  check('example-space-page: every asked file is used', needs.warnings, []);
}

await rm(workspace, { recursive: true, force: true });
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
