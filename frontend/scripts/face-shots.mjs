/**
 * THE TWELVE SCREENS of the look (documentation/recreatio), in Polish, phone and computer, light and dark, with the
 * content that face-data.mjs made. Against the LOCAL service only.
 *
 *   node scripts/face-shots.mjs --app=<a frontend folder> --out=<folder> [screen…]
 *
 * Without screens: all. Takes several minutes: run it in the background. Environment: FACE_DIR (ids.json, as in
 * face-data.mjs), ORBIS_SITE_PORT (default 5211). Files: <screen>-<phone|desk>-<light|dark>.png, and for the public
 * pages <screen>-full-… (the whole length).
 */
import { writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';

const args = process.argv.slice(2);
const flag = (n) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
if (!flag('app') || !flag('out')) { console.log('usage: node face-shots.mjs --app=<frontend folder> --out=<folder> [screen…]'); process.exit(2); }
const APP = resolve(flag('app'));
const OUT = resolve(flag('out'));
process.env.ORBIS_APP = APP;
process.env.ORBIS_SITE_PORT ??= '5211';

const face = await import('./face-data.mjs');
const d = await import('./orbis-drive.mjs');
const ids = JSON.parse(readFileSync(face.IDS, 'utf8'));
mkdirSync(OUT, { recursive: true });

const page = ids.page.path;
const SCREENS = [
  { name: 'public-parish', as: 'visitor', hash: `#/${page}`, want: 'Ogłoszenia', full: true },
  { name: 'event', as: 'visitor', hash: `#/${ids.eventPage}`, want: 'Program weekendu', full: true },
  { name: 'sign-in', as: 'visitor', hash: '#/workspace', want: 'Zaloguj' },
  { name: 'candidates-page', as: 'candidate', hash: `#/${ids.candidatesPage}`, want: 'Cześć', full: true },
  { name: 'entrance-stranger', as: 'visitor', hash: `#/moje/${ids.groups.confirmation.areaId}`, want: 'Zaloguj' },
  { name: 'entrance-candidate', as: 'candidate', hash: `#/moje/${ids.groups.confirmation.areaId}`, want: 'Bierzmowanie 2027', full: true },
  { name: 'entrance-animator', as: 'animator', hash: `#/moje/${ids.groups.confirmation.areaId}`, want: 'Bierzmowanie 2027', full: true },
  { name: 'entrance-leader', as: 'priest', hash: `#/moje/${ids.groups.confirmation.areaId}`, want: 'Bierzmowanie 2027', full: true },
  { name: 'entrance-parent', as: 'visitor', hash: new URL(ids.groups.confirmation.links.parents).hash, want: 'Bierzmowanie 2027', full: true },
  { name: 'entrance-oaza', as: 'visitor', hash: new URL(ids.groups.oaza.links.members).hash, want: 'Oaz', full: true },
  { name: 'entrance-class', as: 'visitor', hash: new URL(ids.groups.klass.links.students).hash, want: '7a', full: true },
  /* A page made in the new way, if one was made in this database (ids.docPage: its address). */
  ...(typeof ids.docPage === 'string' ? [{ name: 'parish-doc', as: 'visitor', hash: `#/${ids.docPage}`, want: ids.docWant ?? '', full: true }] : []),
  { name: 'my-groups', as: 'priest', hash: '#/moje', want: 'Bierzmowanie 2027' },
  { name: 'start', as: 'priest', hash: '#/workspace', want: 'Bierzmowan|Teraz' },
  { name: 'calendar', as: 'priest', hash: '#/workspace/calendar', want: 'Msza' },
  { name: 'group', as: 'priest', hash: `#/workspace/areas/${ids.groups.confirmation.areaId}`, want: 'Bierzmowanie 2027' },
  { name: 'conversation', as: 'priest', hash: `#/workspace/chat/${ids.groups.confirmation.stored.things.chat}`, want: 'gitarę' },
  { name: 'lexicon', as: 'priest', hash: `#/workspace/cogita/lexicon/${ids.lexicon.libraryId}`, want: 'Słownik kandydata' },
  { name: 'orbis-world', as: 'priest', hash: `#/workspace/cogita/orbis/${ids.orbis.libraryId}`, want: 'Light' },
  { name: 'scriptorium', as: 'priest', hash: `#/workspace/cogita/scriptorium/${ids.scriptorium.libraryId}`, want: 'Gwiazda|Kazania' },
  { name: 'settings', as: 'priest', hash: '#/workspace/account', want: 'Konto' }
];
const VARIANTS = [];
for (const [size, width, height] of [['phone', 390, 844], ['desk', 1366, 860]]) for (const theme of ['light', 'dark']) VARIANTS.push({ size, width, height, theme });

const only = args.filter((a) => !a.startsWith('--'));
const wanted = SCREENS.filter((s) => only.length === 0 || only.includes(s.name));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const viewport = (width, height) => d.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
const LOADING = `[...document.querySelectorAll('.ui-load:not(.is-leaving), [class*="ui-ph-"], [aria-busy="true"]:not(.is-leaving)')].filter((e) => e.getClientRects().length > 0).length`;

const port = Number(process.env.ORBIS_SITE_PORT);
const server = await face.serveSite(APP, port, join(face.FACE, 'site', `vite-${createHash('sha256').update(APP).digest('hex').slice(0, 8)}`));
let failures = 0;
try {
  for (const role of [...new Set(wanted.map((s) => s.as))]) {
    await d.start({ lang: 'pl', orbis: true });
    if (role !== 'visitor') { await d.signIn(ids.accounts[role]); await d.settle(2000); }
    for (const v of VARIANTS) {
      await viewport(v.width, v.height);
      await d.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: v.theme }] });
      const look = JSON.stringify({ mode: v.theme, scheme: 'sand', hue: 210, tint: 1, contrast: 'normal', text: 'md', corners: 'normal' });
      /* Added after the harness's own script, so this one has the last word. */
      await d.send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.setItem('recreatio.look', ${JSON.stringify(look)}) } catch {}` });
      for (const s of wanted.filter((x) => x.as === role)) {
        const file = `${s.name}-${v.size}-${v.theme}`;
        d.errors({ clear: true });
        await viewport(v.width, v.height);
        await d.send('Page.navigate', { url: 'about:blank' });
        await sleep(200);
        /* Not d.open: a screen that keeps a request open would make it wait a whole minute. */
        await d.send('Page.navigate', { url: `http://localhost:${port}/${s.hash}` });
        await sleep(600);
        await d.settle(1200, 12000);
        let fine = true;
        try {
          await d.waitFor(`new RegExp(${JSON.stringify(s.want)}).test(document.body.innerText) && ${LOADING} === 0`, 25000);
        } catch { fine = false; failures += 1; }
        await d.settle(900, 8000);
        await sleep(1200);
        writeFileSync(join(OUT, `${file}.png`), readFileSync(await d.shot(file)));
        if (s.full) {
          const tall = await d.evaluate(`Math.max(document.documentElement.scrollHeight, ...[...document.querySelectorAll('body *')].filter((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY) && e.clientHeight > innerHeight * 0.6).map((e) => e.scrollHeight + e.getBoundingClientRect().top))`);
          await viewport(v.width, Math.min(8000, Math.ceil(tall)));
          await d.settle(900, 8000);
          await sleep(1500);
          writeFileSync(join(OUT, `${s.name}-full-${v.size}-${v.theme}.png`), readFileSync(await d.shot(`${s.name}-full-${v.size}-${v.theme}`)));
        }
        const problems = [...new Set(d.errors().filter((e) => !/\/api\/session/.test(e.text)).map((e) => `${e.kind} ${e.text.slice(0, 160)}`))];
        console.log(fine ? 'ok  ' : 'LOOK', file, problems.slice(0, 4).join(' ;; '));
      }
    }
    await d.stop();
  }
} finally {
  await d.stop();
  await server.close();
}
process.exit(failures > 0 ? 1 : 0);
