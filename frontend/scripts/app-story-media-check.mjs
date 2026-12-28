/**
 * 2026-12-13 — GESCHICHTEN, P1 MEDIEN (documentation/cogita-stories/DESIGN.md §4 P1): Bilder, Musik, eine lange Aufnahme — ohne Browser:
 *   1. SVG bereinigen (`svgClean.ts`): Skripte, foreignObject, on…, Verweise nach draussen, javascript:, CSS @import/url(), DOCTYPE,
 *      gefährliche Animationen fort; ein sauberes SVG bleibt, wie es ist; kein SVG → null;
 *   2. Arten und Endungen (`mimeOf`, `mediaTypeOf`, `storyCore` `IMAGE_MIMES`/`mediaKindOf`), ein Paket mit Bild und VTT (`readPackage`,
 *      `packageText`), `probeMedia` eines Bildes ohne DOM;
 *   3. der Ton einer Geschichte (`storyAudio.ts`) mit einem falschen `<audio>`, falschen Zeitgebern, einer falschen Media Session:
 *      ganze Datei, Ausschnitt einer langen Aufnahme (Beginn, Ende genau einmal, Zeitgeber, Fortsetzen hinter dem Ende), dieselbe Datei
 *      nicht neu geöffnet, Springen in Grenzen, Geschwindigkeit, Musik (Start, leiser unter der Erzählung, dieselbe läuft weiter, Wechsel,
 *      aus, Schalter), Anhalten/Fortsetzen, verweigert/unterbrochen, fehlt/unlesbar, späte Quellen verworfen, Sperrbildschirm, dispose;
 *   3b. 2026-12-24 — the sound without a gap (`story/storySound.ts`, two decks): the next file laid ready on the free deck, "nearly over"
 *      `lead` s before the end, the next clip joined at once while the old one rings out (fading, then stopped, never reported), the same
 *      long recording read on without a seam, a far piece / Dalej cut, pause and a new play drop the ringing clip, a short clip ends
 *      without "nearly over", the speed on both decks, opening only, dispose;
 *   4. `MediaImage` (ohne Baza / ohne Medium: der alt-Text an seiner Stelle) und `storyMediaDocs` (alle Medien eines Odcinek auf einem Ablauf).
 *
 *   node scripts/app-story-media-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-story-media-'));
const entry = join(workspace, 'entry.ts');
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(entry, `
export * from '${app}cogita/media/svgClean';
export { mimeOf, mediaTypeOf, MEDIA_EXTENSIONS, probeMedia, MediaSourceError, readPackage, packageText, storyMediaDocs, keepStoryOffline } from '${app}cogita/media/mediaStore';
export { createStoryAudio, clipBounds, clampRate, MUSIC_VOLUME, MUSIC_DUCKED, FADE_MS } from '${app}cogita/media/storyAudio';
export { createStorySound } from '${app}cogita/story/storySound';
export { MediaImage, showableImage } from '${app}cogita/media/MediaImage';
export { IMAGE_MIMES, mediaKindOf, longFileSpans, episodeBindingsOf } from '${app}cogita/story/storyCore';
export { readEpisode } from '${app}cogita/layers/layers';
export { zipStore } from '${app}phone/zipStore';
export { memoryBase } from '${app}cogita/memoryBase';
export { createElement } from 'react';
export { renderToStaticMarkup } from 'react-dom/server';
`);
await build({ entryPoints: { e: entry }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error', nodePaths: [join(process.cwd(), 'node_modules')], banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, loader: { '.css': 'empty' }, jsx: 'automatic', define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
globalThis.BroadcastChannel = undefined;
const M = await import(pathToFileURL(join(workspace, 'e.js')).href);
await rm(workspace, { recursive: true, force: true });

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const has = (s, part) => typeof s === 'string' && s.includes(part);

/* == 1. SVG bereinigen ================================================================================================================= */
{
  const clean = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10"><defs><linearGradient id="g"><stop offset="0" stop-color="#fff"/></linearGradient></defs><rect width="10" height="10" fill="url(#g)"/><use xlink:href="#g"/><text x="1" y="5">Sowa &amp; rysa</text></svg>';
  const r = M.cleanSvg(clean);
  check('a clean SVG stays as it is, nothing removed', [r?.svg, r?.removed], [clean, []]);
  const xml = M.cleanSvg('<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg"><circle r="1"/></svg>');
  check('the XML declaration stays', has(xml?.svg, '<?xml version="1.0"'), true);

  const script = M.cleanSvg('<svg><script type="text/javascript">if (a < b) { alert(1) }</script><SCRIPT>x()</SCRIPT><svg:script>y()</svg:script><rect width="1"/></svg>');
  check('script (any case, namespaced) removed with its content, even with "<" inside', [script?.svg, script?.removed], ['<svg><rect width="1"/></svg>', ['element:script']]);

  const fo = M.cleanSvg('<svg><foreignObject width="10"><div xmlns="http://www.w3.org/1999/xhtml"><iframe src="https://x"></iframe><b>hi</b></div></foreignObject><circle r="2"/></svg>');
  check('foreignObject removed with everything inside', [fo?.svg, fo?.removed], ['<svg><circle r="2"/></svg>', ['element:foreignobject']]);

  const on = M.cleanSvg('<svg onload="alert(1)" ONCLICK=\'x()\' width="5"><rect onmouseover="y()" height="2"/></svg>');
  check('every on… attribute removed (any case, any quotes)', [on?.svg, on?.removed], ['<svg width="5"><rect height="2"/></svg>', ['attr:onclick', 'attr:onload', 'attr:onmouseover']]);

  const href = M.cleanSvg('<svg><image href="https://evil.test/a.png"/><image xlink:href="data:image/png;base64,iVBORw0KGgo="/><image href="data:image/svg+xml;base64,PHN2Zz4="/><use href="other.svg#x"/><use href="#ok"/><a href="javascript:alert(1)"><text>x</text></a><a xlink:href="java&#x09;script:alert(1)"/></svg>');
  check('outside and script links removed; fragments and embedded rasters kept',
    href?.svg, '<svg><image/><image xlink:href="data:image/png;base64,iVBORw0KGgo="/><image/><use/><use href="#ok"/><a><text>x</text></a><a/></svg>');
  check('… and reported as href', href?.removed, ['href']);

  const css = M.cleanSvg('<svg><style>@import url(https://x/a.css); .a { fill: url(#g); background: url("https://x/b.png") } .b { behavior: url(x.htc) }</style><rect style="fill:red;background-image:url(http://x/y)" class="a"/><rect fill="url(http://evil/#x)"/></svg>');
  check('CSS: @import gone, outside url() → none, fragment url() kept, behavior gone',
    css?.svg, '<svg><style> .a { fill: url(#g); background: none } .b { }</style><rect style="fill:red;background-image:none" class="a"/><rect/></svg>');
  check('… reported', css?.removed, ['css:@import', 'css:binding', 'css:url']);

  const anim = M.cleanSvg('<svg><a><animate attributeName="href" to="javascript:alert(1)"/><set attributeName="onclick" to="x()"/><animate attributeName="xlink:href" values="#a;https://x"/><animate attributeName="opacity" from="0" to="1" dur="1s"/></a></svg>');
  check('animations that set a link or a handler removed, others kept',
    anim?.svg, '<svg><a><animate attributeName="opacity" from="0" to="1" dur="1s"/></a></svg>');

  const doc = M.cleanSvg('<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><?xml-stylesheet href="https://x/a.css"?><!-- hi --><svg><text>&x;</text></svg>');
  check('DOCTYPE with entities, stylesheet PI and comments removed', [doc?.svg, doc?.removed], ['<?xml version="1.0"?><svg><text>&x;</text></svg>', ['doctype', 'pi']]);

  check('not an SVG: null', [M.cleanSvg('<html><body>x</body></html>'), M.cleanSvg('just text'), M.cleanSvg(''), M.cleanSvg('<script>x</script><svg/>')], [null, null, null, null]);
  const open = M.cleanSvg('<svg><g><rect width="1">');
  check('unclosed elements are closed', open?.svg, '<svg><g><rect width="1"></rect></g></svg>');
  const embed = M.cleanSvg('<svg><iframe src="x"/><embed src="x"/><object data="x"></object><circle r="1"/></svg>');
  check('iframe, embed, object removed (also self-closing)', embed?.svg, '<svg><circle r="1"/></svg>');
  check('safePointer', [M.safePointer('#a'), M.safePointer(' #a '), M.safePointer('data:image/jpeg;base64,AAAA'), M.safePointer('data:text/html,<b>'), M.safePointer('/x.png'), M.safePointer('')], [true, true, true, false, false, false]);
  const file = await M.cleanSvgFile(new File(['<svg onload="x()"><rect/></svg>'], 'sowa.svg', { type: '' }));
  check('cleanSvgFile: same name, image/svg+xml, cleaned bytes', [file?.file.name, file?.file.type, await file?.file.text(), file?.removed], ['sowa.svg', 'image/svg+xml', '<svg><rect/></svg>', ['attr:onload']]);
  check('cleanSvgFile of something else: null', await M.cleanSvgFile(new File(['GIF89a'], 'a.svg')), null);
}

/* == 2. Arten, Endungen, Paket ========================================================================================================= */
{
  check('image extensions', ['a.PNG', 'b.jpg', 'c.jpeg', 'd.webp', 'e.svg', 'f.gif'].map((n) => M.mimeOf(n, '')), ['image/png', 'image/jpeg', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/gif']);
  check('vtt extension', M.mimeOf('media/sowa-01.vtt', ''), 'text/vtt');
  check('audio/video unchanged', ['a.mp3', 'b.m4a', 'c.mp4', 'd.webm', 'e.xyz'].map((n) => M.mimeOf(n, '')), ['audio/mpeg', 'audio/mp4', 'video/mp4', 'video/webm', 'application/octet-stream']);
  check('the browser type wins, octet-stream does not; aliases normalised',
    [M.mimeOf('x.mp3', 'audio/mpeg'), M.mimeOf('x.png', 'application/octet-stream'), M.mimeOf('x', 'image/jpg'), M.mimeOf('x.bin', 'audio/ogg')], ['audio/mpeg', 'image/png', 'image/jpeg', 'audio/ogg']);
  check('every story image mime has an extension', M.IMAGE_MIMES.every((m) => Object.values(M.MEDIA_EXTENSIONS).includes(m)), true);
  check('media types', ['image/webp', 'image/svg+xml', 'audio/mpeg', 'video/mp4', 'text/vtt'].map(M.mediaTypeOf), ['image', 'image', 'audio', 'video', 'document']);
  check('story kinds: png/jpeg/webp/svg are images, gif is not a slide image', ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/gif'].map(M.mediaKindOf), ['image', 'image', 'image', 'image', 'other']);
  const probe = await M.probeMedia(new File([new Uint8Array(10)], 'a.webp', { type: '' }));
  check('probeMedia of an image without a DOM: mime and size, no duration, no box', probe, { duration: null, mime: 'image/webp', size: 10 });

  const zip = await M.zipStore([
    { name: 'course.json', blob: new Blob([JSON.stringify({ format: 'recreatio.cogita.course', media: [{ ref: '@s/m/i', mime: 'image/svg+xml', package: 'media/i.svg' }] })]) },
    { name: 'media/i.svg', blob: new Blob(['<svg/>']) },
    { name: 'media/sowa-01.vtt', blob: new Blob(['﻿WEBVTT\n\n00:00.000 --> 00:02.400\nKlasa stoi.\n']) }
  ]);
  const pkg = await M.readPackage(new File([zip], 'sowa.zip'));
  check('a package with an image and a VTT: types by extension', [pkg.files.get('media/i.svg')?.type, pkg.files.get('media/sowa-01.vtt')?.type], ['image/svg+xml', 'text/vtt']);
  check('packageText: by path and by base name, BOM dropped, missing → undefined',
    [(await M.packageText(pkg.files, 'media/sowa-01.vtt'))?.slice(0, 6), (await M.packageText(pkg.files, 'inne/SOWA-01.vtt'))?.slice(0, 6), await M.packageText(pkg.files, 'media/nic.vtt')], ['WEBVTT', 'WEBVTT', undefined]);
}

/* == 3. Der Ton einer Geschichte ======================================================================================================= */
class FakeAudio {
  constructor() { this.src = ''; this.currentTime = 0; this.duration = NaN; this.paused = true; this.volume = 1; this.playbackRate = 1; this.loop = false; this.preload = ''; this.l = new Map(); this.plays = 0; this.failNext = null; }
  play() { this.plays += 1; if (this.failNext !== null) { const e = this.failNext; this.failNext = null; return Promise.reject(e); } if (this.paused) { this.paused = false; this.emit('playing'); } return Promise.resolve(); }
  pause() { if (!this.paused) { this.paused = true; this.emit('pause'); } }
  load() {}
  removeAttribute(n) { if (n === 'src') this.src = ''; }
  addEventListener(t, f) { if (!this.l.has(t)) this.l.set(t, []); this.l.get(t).push(f); }
  removeEventListener(t, f) { const a = this.l.get(t) ?? []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); }
  emit(t) { for (const f of [...(this.l.get(t) ?? [])]) f(); }
  listeners() { let n = 0; for (const a of this.l.values()) n += a.length; return n; }
}
const clock = { now: 0, timers: [], seq: 0 };
const setTimer = (fn, ms) => { const id = ++clock.seq; clock.timers.push({ id, at: clock.now + ms, fn }); return id; };
const clearTimer = (id) => { clock.timers = clock.timers.filter((x) => x.id !== id); };
const run = (ms) => {
  const until = clock.now + ms;
  for (;;) {
    clock.timers.sort((a, b) => a.at - b.at || a.id - b.id);
    const next = clock.timers[0];
    if (next === undefined || next.at > until) break;
    clock.timers.shift();
    clock.now = next.at;
    next.fn();
  }
  clock.now = until;
};
const flush = () => new Promise((r) => setTimeout(r, 0));
const media = (id, more = {}) => ({ id, name: id, mime: 'audio/mpeg', duration: 60, size: 1, file: { file: `f-${id}`, type: 'audio', pieced: true, piece: 4194304, pieces: 1 }, ...more });

const sources = [];
const released = [];
const deferred = new Map();
const source = (_lib, m) => {
  sources.push(m.id);
  if (m.id === 'kaputt') return Promise.reject(new M.MediaSourceError('unreadable', 'x'));
  if (m.id === 'weg') return Promise.reject(new M.MediaSourceError('missing', 'x'));
  if (deferred.has(m.id)) return deferred.get(m.id).promise;
  return Promise.resolve({ url: `blob:${m.id}`, release() { released.push(m.id); } });
};
const handlers = new Map();
const ms = { metadata: null, playbackState: 'none', setActionHandler(a, fn) { if (fn === null) handlers.delete(a); else handlers.set(a, fn); }, positions: [], setPositionState(s) { this.positions.push(s); } };
const els = [];
const log = [];
const events = { onTime: (s) => log.push(['time', s]), onEnded: () => log.push(['ended']), onError: (r) => log.push(['error', r]), onPlaying: (p) => log.push(['playing', p]) };
const audio = M.createStoryAudio({}, events, {
  audio: () => { const a = new FakeAudio(); els.push(a); return a; }, source, session: () => ms, setTimer, clearTimer,
  metadata: (init) => ({ ...init })
});
const [voice, tune] = els;
const count = (kind) => log.filter((x) => x[0] === kind).length;
const settle = () => run(M.FADE_MS + 50);
{
  check('two channels and a silent buffer for the next clip; the music one loops', [els.length, tune.loop, els[2].volume], [3, true, 0]);
  check('clipBounds: whole file, cut, from past the end, to past the end',
    [M.clipBounds({}, 60), M.clipBounds({ from: 10, to: 20 }, 60), M.clipBounds({ from: 70 }, 60), M.clipBounds({ from: 50, to: 90 }, 60), M.clipBounds({ from: 5, to: null }, null)],
    [{ from: 0, to: null, length: 60 }, { from: 10, to: 20, length: 10 }, { from: 60, to: null, length: 0 }, { from: 50, to: 60, length: 10 }, { from: 5, to: null, length: null }]);
  const spans = M.longFileSpans([{ id: 'a', at: 0 }, { id: 'b', at: 12 }, { id: 'c' }, { id: 'd', at: 30 }], 40);
  check('long file: step spans → clip bounds', ['a', 'b', 'd'].map((s) => M.clipBounds(spans.get(s), 40)), [{ from: 0, to: 12, length: 12 }, { from: 12, to: 30, length: 18 }, { from: 30, to: 40, length: 10 }]);

  /* Eine ganze Datei. */
  await audio.play({ media: media('s01') });
  check('play a whole file: source opened, src set, playing', [sources, voice.src, voice.currentTime, audio.playing, log.at(-1)], [['s01'], 'blob:s01', 0, true, ['playing', true]]);
  voice.currentTime = 1.0; voice.emit('timeupdate');
  voice.currentTime = 1.1; voice.emit('timeupdate');
  voice.currentTime = 1.4; voice.emit('timeupdate');
  check('onTime at most every 0.25 s', log.filter((x) => x[0] === 'time').map((x) => x[1]), [1, 1.4]);
  voice.paused = true; voice.emit('ended');
  voice.emit('ended');
  check('the end of the file is reported once', [count('ended'), audio.playing], [1, false]);

  /* Eine lange Aufnahme: Ausschnitte derselben Datei. */
  log.length = 0;
  const long = media('calosc', { duration: 40 });
  await audio.play({ media: long, from: 10, to: 20 }, 3);
  check('long file: starts at from + startAt; time() in the clip', [voice.currentTime, audio.time(), sources.at(-1), released], [13, 3, 'calosc', ['s01']]);
  voice.currentTime = 19.9; voice.emit('timeupdate');
  check('not ended before to', count('ended'), 0);
  voice.currentTime = 20.01; voice.emit('timeupdate');
  check('ended once at to, and it stops there', [count('ended'), voice.paused], [1, true]);
  voice.emit('timeupdate'); run(20000);
  check('no second end (timer, timeupdate)', count('ended'), 1);
  const opened = sources.length;
  await audio.play({ media: long, from: 20, to: 30 });
  check('the next clip of the same file: not opened again, only moved', [sources.length, voice.currentTime, audio.playing], [opened, 20, true]);
  voice.currentTime = 30; run(10000 + 100);
  check('the end of a clip also by the timer (no timeupdate)', [count('ended'), voice.paused], [2, true]);
  await audio.play({ media: long, from: 30, to: 40 }, 12);
  check('resuming past the end of a clip: ended at once, no play', [count('ended'), voice.currentTime, audio.playing], [3, 40, false]);

  /* Springen, Geschwindigkeit. */
  await audio.play({ media: long, from: 10, to: 20 });
  audio.seek(4); const a = voice.currentTime;
  audio.seek(-3); const b = voice.currentTime;
  audio.seek(100); const c = voice.currentTime;
  check('seek stays inside the clip', [a, b, c], [14, 10, 20]);
  audio.seek(2);
  audio.setRate(5); const r1 = voice.playbackRate;
  audio.setRate(0.1); const r2 = voice.playbackRate;
  audio.setRate(1.5);
  check('rate clamped 0.75…2 and applied', [r1, r2, voice.playbackRate, M.clampRate(NaN)], [2, 0.75, 1.5, 1]);
  const endedBefore = count('ended');
  voice.currentTime = 12; run(((20 - 12) / 1.5) * 1000 - 200);
  check('the end timer follows the rate (not yet)', count('ended'), endedBefore);
  voice.currentTime = 20; run(400);
  check('… and then', count('ended'), endedBefore + 1);
  await audio.play({ media: long, from: 10, to: 20 });
  voice.currentTime = 20; voice.emit('timeupdate');
  audio.seek(5);
  check('seeking back into an ended clip plays it again', [audio.playing, voice.currentTime], [true, 15]);

  /* Musik. */
  log.length = 0;
  await audio.music(media('jaskinia'));
  settle();
  check('music starts, loops, ducked under the narration', [tune.src, tune.paused, tune.loop, tune.volume], ['blob:jaskinia', false, true, M.MUSIC_DUCKED]);
  voice.currentTime = 20; voice.emit('timeupdate');
  settle();
  check('narration ends → music back up', tune.volume, M.MUSIC_VOLUME);
  const n = sources.length;
  await audio.music(media('jaskinia'));
  settle();
  check('the same music again: keeps running, not reopened', [sources.length, tune.paused, tune.volume], [n, false, M.MUSIC_VOLUME]);
  const change = audio.music(media('las'));
  settle(); await change; settle();
  check('another music: faded over, the old one released', [tune.src, released.includes('jaskinia'), tune.volume], ['blob:las', true, M.MUSIC_VOLUME]);
  audio.setMusicOn(false);
  settle();
  check('switch off: faded out and released', [tune.src, released.includes('las'), tune.paused], ['', true, true]);
  await audio.music(media('pole'));
  check('music while switched off: remembered, not played', [tune.src, sources.includes('pole')], ['', false]);
  audio.setMusicOn(true);
  await flush(); settle();
  check('switch on: the remembered music plays', [tune.src, tune.paused, tune.volume], ['blob:pole', false, M.MUSIC_VOLUME]);
  await audio.music(null);
  settle();
  check('"music": null → faded out and gone', [tune.src, tune.paused, released.includes('pole')], ['', true, true]);
  await audio.music(media('pole'));
  settle();

  /* Anhalten. */
  await audio.play({ media: media('s02') });
  settle();
  audio.pause();
  check('pause holds both channels', [voice.paused, tune.paused, audio.playing, ms.playbackState], [true, true, false, 'paused']);
  await audio.music(media('pole'));
  check('music while paused stays paused', tune.paused, true);
  await audio.resume();
  check('resume continues both', [voice.paused, tune.paused, audio.playing, ms.playbackState], [false, false, true, 'playing']);

  /* Fehler. */
  log.length = 0;
  voice.failNext = { name: 'NotAllowedError' };
  await audio.play({ media: media('s03') });
  check('autoplay refused → blocked', log.filter((x) => x[0] === 'error'), [['error', 'blocked']]);
  log.length = 0;
  voice.paused = true;
  voice.failNext = { name: 'AbortError' };
  await audio.play({ media: media('s04') });
  check('play interrupted by a new play/pause is no error', count('error'), 0);
  await audio.play({ media: media('kaputt') });
  await audio.play({ media: media('weg') });
  await audio.play({ media: media('bez', { file: undefined }) });
  check('unreadable / missing / no file', log.filter((x) => x[0] === 'error').map((x) => x[1]), ['unreadable', 'missing', 'missing']);
  check('a failed clip does not count as playing', audio.playing, false);

  /* Späte Quelle. */
  let resolveLate;
  deferred.set('spat', { promise: new Promise((r) => { resolveLate = r; }) });
  const late = audio.play({ media: media('spat') });
  await audio.play({ media: media('s05') });
  let lateReleased = false;
  resolveLate({ url: 'blob:spat', release() { lateReleased = true; } });
  await late;
  check('a late source of an earlier play is released, never shown', [voice.src, lateReleased], ['blob:s05', true]);

  /* Sperrbildschirm. */
  const calls = [];
  audio.metadata({ title: 'Sowa z rysą', artist: 'Narrator' });
  audio.actions({ back10: () => calls.push('back'), next: () => calls.push('next') });
  handlers.get('seekbackward')?.({});
  handlers.get('nexttrack')?.({});
  handlers.get('pause')?.({});
  check('media session: metadata, back 10 s and next go to the player, pause without a handler pauses',
    [ms.metadata, calls, audio.playing, [...handlers.keys()].sort()], [{ title: 'Sowa z rysą', artist: 'Narrator', album: '' }, ['back', 'next'], false, ['nexttrack', 'pause', 'play', 'seekbackward', 'seekto']]);
  check('position state is set for a clip', ms.positions.length > 0 && ms.positions.every((p) => p.duration > 0 && p.position >= 0), true);

  /* 2026-12-14 — die nächste Aufnahme vorab: geöffnet und gepuffert, beim Abspielen nicht noch einmal geöffnet; höchstens zwei. */
  {
    const warmEl = els[2];
    const before = sources.length;
    audio.prefetch(media('p1'));
    await flush();
    check('prefetch: the next clip is opened and buffered in the silent element', [sources.slice(before), warmEl.src], [['p1'], 'blob:p1']);
    await audio.play({ media: media('p1') });
    check('play after prefetch: no second opening, the voice plays the buffered source', [sources.filter((x) => x === 'p1').length, voice.src], [1, 'blob:p1']);
    audio.prefetch(media('p1'));
    audio.prefetch(media('p2')); audio.prefetch(media('p3')); audio.prefetch(media('p4'));
    await flush(); await flush();
    check('prefetch: the playing clip is not opened again; at most two kept, the oldest released', [sources.filter((x) => x === 'p1').length, released.includes('p2'), released.includes('p3'), released.includes('p4')], [1, true, false, false]);
  }

  /* Ende. */
  audio.dispose();
  await flush();
  check('dispose: sources released, handlers cleared, listeners off, state none',
    [voice.src, tune.src, released.includes('s05'), handlers.size, voice.listeners(), ms.playbackState, released.includes('p3') && released.includes('p4')], ['', '', true, 0, 0, 'none', true]);
  await audio.play({ media: media('s06') });
  check('after dispose nothing plays', [voice.src, sources.includes('s06')], ['', false]);
}

/* == 3b. Ohne Lücke: zwei Decks (story/storySound.ts) ===================================================================================== */
{
  const decks = [];
  const got = [];
  const opened = [];
  const src2 = (_lib, m) => { opened.push(m.id); return Promise.resolve({ url: `blob:${m.id}`, release() { got.push(m.id); } }); };
  const said = [];
  const ev = { onTime: () => {}, onEnded: () => said.push('ended'), onNearEnd: () => said.push('near'), onError: (r) => said.push(`error:${r}`), onPlaying: (p) => said.push(p ? 'on' : 'off') };
  const sound = M.createStorySound({}, ev, { audio: () => { const a = new FakeAudio(); decks.push(a); return a; }, source: src2, session: () => null, setTimer, clearTimer, metadata: (i) => i }, { lead: 1 });
  const [A, music, B] = decks;
  check('two narration decks around the music: the second one silent, the music loops', [decks.length, music.loop, B.volume], [3, true, 0]);
  A.duration = 10; B.duration = 8;
  const mA = media('A', { duration: 10 }), mB = media('B', { duration: 8 });
  await sound.play({ media: mA });
  check('the first clip plays on the first deck', [A.src, A.paused, sound.playing, said], ['blob:A', false, true, ['on']]);
  sound.prefetch(mB, 0, true);
  await flush(); await flush();
  check('prefetch with buffer: the next file opened and laid ready on the free deck (silent, at its first second), the first one plays on',
    [opened, B.src, B.paused, B.volume, B.currentTime, A.paused], [['A', 'B'], 'blob:B', true, 0, 0, false]);
  run(8800);
  check('"nearly over" not before lead seconds before the end', said.includes('near'), false);
  A.currentTime = 9; run(300);
  check('"nearly over" exactly once, 1 s before the end', said.filter((x) => x === 'near').length, 1);
  said.length = 0;
  await sound.play({ media: mB }, 0, 'join');
  check('join: the next clip starts at once on the ready deck (not opened again), the old one still sounds under it',
    [opened.filter((x) => x === 'B').length, B.paused, B.volume, A.paused, sound.playing], [1, false, 1, false, true]);
  run(500);
  const half = A.volume;
  check('… the old one fades (equal power: still clearly heard half way)', half > 0.5 && half < 0.9, true);
  run(600);
  check('… and stops at its end; it reports nothing (no end, no "stopped")', [A.paused, A.volume, said], [true, 0, ['on']]);
  check('the time is the new clip\'s', sound.time(), 0);

  /* The tail ends by itself ('ended' of its element) before its timer. */
  said.length = 0;
  sound.prefetch(mA, 0, true); await flush(); await flush();
  check('the next one laid ready on the deck that is free again', [A.src, A.paused, A.volume], ['blob:A', true, 0]);
  B.currentTime = 7; run(1100);
  await sound.play({ media: mA }, 0, 'join');
  B.paused = true; B.emit('ended');
  check('an "ended" of the ringing deck only drops it (no end reported for the new clip)', [said.includes('ended'), sound.playing, B.volume], [false, true, 0]);

  /* A short clip: no "nearly over" — it ends, and the next comes at once (the player does that). */
  said.length = 0;
  const short = media('S', { duration: 1.5 });
  await sound.play({ media: short, from: 0, to: 1.5 });
  run(1600);
  check('a clip shorter than two leads: no "nearly over", only its end', [said.includes('near'), said.includes('ended')], [false, false]);
  const deckNow = [A, B].find((d) => d.src === 'blob:S');
  deckNow.currentTime = 1.5; run(1600);
  check('… ended by its bound', said.filter((x) => x === 'ended').length, 1);

  /* The same long recording read on: no seam, no second voice. */
  said.length = 0;
  const L = media('L', { duration: 40 });
  await sound.play({ media: L, from: 0, to: 12 });
  const deckL = [A, B].find((d) => d.src === 'blob:L');
  deckL.duration = 40;
  deckL.currentTime = 11; run(50);
  const openedL = opened.filter((x) => x === 'L').length;
  await sound.play({ media: L, from: 12, to: 30 }, 0, 'join');
  check('the next piece of the same recording (it begins where this one ends): it simply plays on — no seek, no new source, one deck',
    [deckL.currentTime, deckL.paused, opened.filter((x) => x === 'L').length, [A, B].filter((d) => !d.paused).length, sound.time()], [11, false, openedL, 1, 0]);
  deckL.currentTime = 30; deckL.emit('timeupdate');
  check('… and ends at the end of the new piece', said.filter((x) => x === 'ended').length, 1);
  await sound.play({ media: L, from: 0, to: 12 });
  deckL.currentTime = 11;
  await sound.play({ media: L, from: 30, to: 40 }, 0, 'join');
  check('a far piece of the same recording: one element jumps there (cut)', [deckL.currentTime, [A, B].filter((d) => !d.paused).length], [30, 1]);

  /* Dalej / a jump: cut. Pause drops a ringing clip. */
  const mC = media('C', { duration: 10 }), mD = media('D', { duration: 10 });
  await sound.play({ media: mC });
  const deckC = [A, B].find((d) => d.src === 'blob:C'); deckC.duration = 10; deckC.currentTime = 9;
  await sound.play({ media: mD }, 0, 'join');
  check('join from C to D: both sound for a moment', [A.paused, B.paused], [false, false]);
  await sound.play({ media: mC }, 0, 'cut');
  check('a cut (Dalej, a jump) stops the ringing clip at once', [A, B].filter((d) => !d.paused).length, 1);
  deckC.currentTime = 9;
  const deckC2 = [A, B].find((d) => d.src === 'blob:C'); deckC2.duration = 10; deckC2.currentTime = 9;
  await sound.play({ media: mD }, 0, 'join');
  sound.pause();
  check('pause holds the clip and drops the one ringing out', [A.paused, B.paused, sound.playing], [true, true, false]);
  await sound.play({ media: mC }, 0, 'join');
  check('a join while held is a cut (and nothing plays until resume)', [A.paused, B.paused], [true, true]);
  await sound.resume();
  check('resume plays the clip of now only', [A, B].filter((d) => !d.paused).length, 1);

  /* Speed on both decks, pitch kept by the default element. */
  sound.setRate(1.5);
  check('the speed applies to both decks', [A.playbackRate, B.playbackRate], [1.5, 1.5]);
  sound.setRate(9);
  check('… clamped', [A.playbackRate, B.playbackRate], [2, 2]);
  sound.setRate(1);

  /* Opening only (the step after the next): no deck changes; at most two kept open. */
  const srcs = [A.src, B.src];
  sound.prefetch(media('O1'), 0, false); sound.prefetch(media('O2'), 0, false); sound.prefetch(media('O3'), 0, false);
  await flush(); await flush();
  check('prefetch without buffer only opens (no deck takes it); at most two kept open', [[A.src, B.src], opened.includes('O3'), got.includes('O1')], [srcs, true, true]);

  /* 2026-12-28 (owner) — at a question every slide that may follow is opened, none laid ready, none started; the answer plays its own. */
  await sound.play({ media: media('Q0', { duration: 10 }) });
  sound.prefetch(media('Old'), 0, true); await flush(); await flush();
  await sound.play(null);
  const quiet = [A.src, B.src];
  const ways = ['W1', 'W2', 'W3', 'W4'];
  for (const w of ways) sound.prefetch(media(w), 0, false, ways.length);
  await flush(); await flush();
  run(5000);
  check('at a question: every possible next file opened and kept, no deck takes one, nothing plays',
    [ways.filter((w) => opened.includes(w)).length, ways.filter((w) => got.includes(w)), [A.src, B.src], A.paused && B.paused, sound.playing], [4, [], quiet, true, false]);
  const before3 = opened.length;
  await sound.play({ media: media('W3') });
  check('… the answered one starts from its opened file, no other sounds', [opened.length, [A, B].filter((d) => !d.paused).map((d) => d.src)], [before3, ['blob:W3']]);
  sound.prefetch(media('N1'), 0, true); sound.prefetch(media('N2'), 0, false); await flush(); await flush();
  check('… and the ways not taken are let go', ['W1', 'W2', 'W4'].every((w) => got.includes(w)), true);

  sound.dispose();
  await flush();
  check('dispose: both decks emptied and silent, listeners off', [A.src, B.src, A.listeners(), B.listeners(), got.includes('O3')], ['', '', 0, 0, true]);
}

/* == 4. Bild und Medien einer Geschichte ================================================================================================ */
{
  const img = (props) => M.renderToStaticMarkup(M.createElement(M.MediaImage, props));
  const missing = img({ media: null, alt: 'Klasa w jaskini' });
  check('MediaImage without a medium: the alt text in its place', [has(missing, 'Klasa w jaskini'), has(missing, 'data-media-image="missing"'), has(missing, '<img')], [true, true, false]);
  check('MediaImage without alt: "Image missing"', has(img({ media: null, alt: ' ' }), 'Image missing'), true);
  const imageDoc = { id: 'i', name: 'i', mime: 'image/webp', duration: null, size: 1, file: { file: 'f-i', type: 'image', pieced: true, piece: 4194304, pieces: 1 } };
  check('MediaImage outside a base: alt text (nothing to open with)', has(img({ media: imageDoc, alt: 'Sowa' }), 'Sowa'), true);
  check('showableImage', [M.showableImage(imageDoc), M.showableImage({ ...imageDoc, mime: 'audio/mpeg' }), M.showableImage({ ...imageDoc, file: undefined }), M.showableImage(null)], [true, false, false, false]);

  const file = (id, type) => ({ file: `f-${id}`, type, pieced: true, piece: 4194304, pieces: 1 });
  const node = (id, type, config = {}) => ({ id, type, x: 0, y: 0, config });
  const edge = (from, out, to) => ({ id: `${from}-${out}`, from, out, to, in: 'in' });
  const made = await M.memoryBase({
    format: 'recreatio.cogita.course',
    kinds: [
      { ref: '@s/k/slajd', name: 'Slajd', label: '{tytul}', fields: [{ key: 'tytul', label: 'Tytuł', type: 'line' }, { key: 'tekst', label: 'Tekst', type: 'markup' }] },
      { ref: '@s/k/postac', name: 'Postać', label: '{imie}', fields: [{ key: 'imie', label: 'Imię', type: 'line' }] }
    ],
    entities: [
      { ref: '@s/s1', kinds: ['@s/k/slajd'], data: { tytul: 'Jaskinia', tekst: 'Klasa stoi w Jaskini Łokietka.', image: '@s/m/img-slajd', alt: 'Jaskinia' } },
      { ref: '@s/p/jan', kinds: ['@s/k/postac'], data: { imie: 'Jan', image: '@s/m/jan' } }
    ],
    flows: [{ ref: '@s/f/sowa', name: 'Sowa', use: 'episode', graph: {
      nodes: [node('a', 'show', { of: '@s/s1', audio: '@s/m/a1', music: '@s/m/tlo', speaker: '@s/p/jan' }), node('b', 'show', { of: '@s/s1', video: '@s/m/film', audio: '@s/m/bez-pliku' }), node('z', 'end')],
      edges: [edge('a', 'next', 'b'), edge('b', 'next', 'z')] } }],
    media: [
      { ref: '@s/m/a1', name: 'a1', mime: 'audio/mpeg', duration: 10, file: file('a1', 'audio') },
      { ref: '@s/m/tlo', name: 'tlo', mime: 'audio/mpeg', duration: 90, file: file('tlo', 'audio') },
      { ref: '@s/m/img-slajd', name: 'img', mime: 'image/webp', file: file('img', 'image') },
      { ref: '@s/m/jan', name: 'jan', mime: 'image/png', file: file('jan', 'image') },
      { ref: '@s/m/film', name: 'film', mime: 'video/mp4', duration: 5, file: file('film', 'video') },
      { ref: '@s/m/calosc', name: 'calosc', mime: 'audio/mpeg', duration: 600, file: file('calosc', 'audio') },
      { ref: '@s/m/bez-pliku', name: 'bez', mime: 'audio/mpeg', package: 'media/bez.mp3' }
    ],
    episodes: [{ ref: '@s/ep', name: 'Sowa z rysą', kind: 'audio', flow: '@s/f/sowa', media: '@s/m/calosc' }]
  });
  if ('error' in made) throw new Error(made.error);
  const lib = made.lib;
  const epDoc = lib.docs('episode')[0];
  const ep = M.readEpisode(epDoc.id, epDoc.data);
  const names = (docs) => docs.map((d) => d.name).sort();
  check('storyMediaDocs: long file, step audio/music/video, slide image, speaker portrait — only with a file',
    names(M.storyMediaDocs(lib, ep)), ['a1', 'calosc', 'film', 'img', 'jan', 'tlo']);
  const flowId = lib.docs('flow')[0].id;
  check('storyMediaDocs of a flow alone (no episode)', names(M.storyMediaDocs(lib, null, flowId)), ['a1', 'film', 'img', 'jan', 'tlo']);
  check('keepStoryOffline: not wanted (settings.offline empty) → false', await M.keepStoryOffline(lib, ep), false);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
