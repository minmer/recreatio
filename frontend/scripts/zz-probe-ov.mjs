/* Temporary probe (scratch, deleted after use). */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildOverlay } from './harness/build.mjs';
import { launch } from './harness/cdp.mjs';
const work = mkdtempSync(join(tmpdir(), 'wm-probe-'));
const html = await buildOverlay(work);
const api = await launch({ page: html, width: 1366, height: 768 });
try {
  await api.size(1366, 768, false);
  await api.open('gfx=simple', 1500);
  await api.until(`!!(window.__h && window.__h.map && window.__h.map.current && document.querySelector('canvas'))`, 15000);
  await api.sleep(1500);
  const info = await api.eval(`JSON.stringify((() => { const c = document.querySelector('canvas[data-world-canvas]'); const b = c.getBoundingClientRect(); const x = b.left + b.width * 0.35, y = b.top + b.height * 0.4; const at = document.elementFromPoint(x, y); const bx = document.querySelector('.rg-box'); return { cam: c.dataset.wmCamFull, at: at && (at.tagName + '.' + at.className), box: bx && bx.dataset.rgBoxKey, boxR: bx && bx.getBoundingClientRect().toJSON(), x, y, level: document.querySelector('.rg-stage').dataset.rgLevel }; })())`);
  console.log(info);
  const { x, y } = JSON.parse(info);
  await api.mouse('mouseMoved', x, y);
  await api.wheel(x, y, -240);
  await api.sleep(600);
  console.log(await api.eval(`document.querySelector('canvas[data-world-canvas]').dataset.wmCamFull`));
  await api.sleep(1500);
  console.log('later', await api.eval(`document.querySelector('canvas[data-world-canvas]').dataset.wmCamFull + ' ' + document.querySelector('.rg-stage').dataset.rgLevel`));
  /* region box h:0 and Escape */
  await api.eval(`window.__h.map.current.show('region', 'h:0')`);
  await api.sleep(1200);
  console.log('box', await api.eval(`JSON.stringify([...document.querySelectorAll('.rg-box')].map((b) => [b.dataset.rgBoxKey, [...b.querySelectorAll('[data-rg-action]')].map((x) => x.dataset.rgAction)]))`));
  await api.key('Escape');
  await api.sleep(500);
  console.log('after esc', await api.eval(`JSON.stringify([...document.querySelectorAll('.rg-box')].map((b) => b.dataset.rgBoxKey))`));
  console.log(JSON.stringify(api.problems.slice(0, 4)));
} finally { await api.close(); }
process.exit(0);
