/**
 * ORBIS — PICTURES OF ONE MADE-UP SLIDE THAT IS TOLD (`ui/learn/ToldFace.tsx`), for the owner to judge.
 *   node scripts/orbis-told-look.mjs <folder> [words in the name]
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPage } from './harness/build.mjs';
import { launch } from './harness/cdp.mjs';

const APP = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/'), HERE = fileURLToPath(new URL('.', import.meta.url)).replace(/\\/g, '/');
const shots = process.argv[2] ?? join(tmpdir(), 'orbis-told-shots'), only = process.argv[3] ?? '';
mkdirSync(shots, { recursive: true });
const dir = mkdtempSync(join(tmpdir(), 'orbis-told-'));
const source = join(dir, 'told-src.tsx');
writeFileSync(source, `
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '${APP}styles/base.css';
import '${APP}ui/ui.css';
import '${APP}orbis/ui/learn/learn.css';
import { ToldFace } from '${APP}orbis/ui/learn/ToldFace';
import { FALLING } from '${HERE}orbis-told-example.mjs';
const q = new URLSearchParams(location.search), says = FALLING.says as any[];
document.documentElement.dataset.mode = q.get('mode') ?? 'light';
function Page() {
  const [at, setAt] = useState(Number(q.get('at') ?? 0));
  return (
    <main style={{ maxWidth: q.get('wide') ? '64rem' : '44rem', fontFamily: 'var(--wk-font, system-ui)', margin: '0 auto', padding: 'var(--wk-space-3)' }}>
      <section className="orl-slides" style={{ gap: 'var(--wk-space-3)' }}>
        <div className="orl-progress"><span>Slide 2 of 3</span><progress value={2} max={3} /></div>
        <ToldFace says={says} board={FALLING.picture.board} at={at} language="en" fallback="en" identity="falling" onAt={setAt} />
        <div className="orl-step"><button className="wk-btn wk-btn-line" onClick={() => setAt(Math.max(0, at - 1))}>Back</button><button className="wk-btn orl-main" id="next" onClick={() => setAt(Math.min(says.length - 1, at + 1))}>Next</button></div>
      </section>
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<Page />);
`);
const page = await buildPage(dir, 'told', source, { lang: 'en', body: 'margin:0' });
const api = await launch({ page });
try {
  const views = [['phone', 390, 760], ['across', 800, 360], ['large', 1280, 800]];
  for (const [name, w, h] of views) for (const at of [0, 2, 3, 6]) {
    const file = `told-${name}-${at + 1}`; if (!file.includes(only)) continue;
    await api.size(w, h, w < 700); await api.open(`at=${at}${w > 1000 ? '&wide=1' : ''}`, 200);
    await api.until("document.querySelector('.sch-texts [data-id]') !== null", 8000); await api.sleep(1300);
    await api.shot(join(shots, `${file}.png`));
    if (at === 3) console.log(name, await api.eval("[...new Set([...document.querySelectorAll('.sch-stage [data-id]')].map((e) => e.dataset.id))].join(' ')"), await api.eval("JSON.stringify([...document.querySelectorAll('.orl-told-picture, .orl-told-words, .orl-step, li.is-now')].map((e) => { const r = e.getBoundingClientRect(); return [e.className, r.y | 0, r.height | 0]; }))"));
  }
  const bad = [...new Set(api.problems)]; console.log(bad.length === 0 ? 'no errors in the page' : bad.join('\n').slice(0, 1500));
} finally { await api.close(); }
