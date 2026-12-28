/** Pictures of the made-up schemes, for looking at them: node scripts/app-scheme-pictures.mjs <folder> [sizes 390x844,1280x720] [numbers 0,1,2] [dark]. */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildPage } from './harness/build.mjs';
import { launch } from './harness/cdp.mjs';
const [out, sizes = '390x844,1280x720', which = '', mode = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const page = await buildPage(join(out, 'page'), 'scheme', join(process.cwd(), 'scripts/harness/scheme.tsx'), { body: 'margin:0', lang: 'en' });
const b = await launch({ page, width: 1280, height: 720 });
await b.open('n=0', 1500); await b.until('window.__s !== undefined', 15000);
const all = await b.eval('window.__s.all');
const list = which === '' ? all.map((_x, i) => i) : which.split(',').map(Number);
for (const size of sizes.split(',')) {
  const [w, h] = size.split('x').map(Number);
  await b.size(w, h, w < 900);
  for (const n of list) {
    await b.open(`n=${n}${mode === 'dark' ? '&dark=1' : ''}`, 60);
    await b.until("document.querySelector('.sch-t') !== null", 4000);
    await b.shot(join(out, `${size}-${String(n).padStart(2, '0')}-${all[n].split(' ')[0]}${mode === '' ? '' : `-${mode}`}.png`));
  }
}
if (b.problems.length > 0) console.log(b.problems.slice(0, 5).join('\n'));
await b.close();
