/**
 * 2026-12-25 — THE CANTORIUM'S STYLES STAY ITS OWN (area `ui` of `app-cantorium-check.mjs`). Every stylesheet of the app is global
 * once its chunk has loaded, and the Cogita contest also names its classes `ct-…`: a class the Cantorium styles must not be styled
 * by any other stylesheet (the contest's `.ct-row` grid once squeezed the studio's headings into a 2em column), and the Cantorium's
 * custom properties must not be set elsewhere. Static: reads the CSS and the Cantorium's code, no browser.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const walk = (dir, test, out = []) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p, test, out); } else if (test(e.name)) out.push(p);
  }
  return out;
};
const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const mine = (file) => file.includes(`${sep}cantorium${sep}`) || file.includes(`${sep}music${sep}`);

export async function run(kit) {
  const SRC = join(kit.FRONTEND, 'src');
  const css = walk(SRC, (n) => n.endsWith('.css'));
  const rows = [];
  const R = (name, value, unit, limit, ok) => rows.push(kit.row('ui', name, value, unit, limit, ok));

  /* Classes the Cantorium's code uses (class names and selectors in .ts/.tsx). */
  const used = new Set();
  for (const f of walk(join(SRC, 'app', 'cantorium'), (n) => /\.tsx?$/.test(n))) for (const m of readFileSync(f, 'utf8').matchAll(/(?<![\w-])ct-[a-z0-9][\w-]*/g)) used.add(m[0]);
  const styledElsewhere = new Map();
  const ownVars = new Set(), otherVars = new Map();
  for (const f of css) {
    const text = strip(readFileSync(f, 'utf8'));
    if (mine(f)) { for (const m of text.matchAll(/--(ct-[\w-]+)\s*:/g)) ownVars.add(m[1]); continue; }
    for (const m of text.matchAll(/\.(ct-[\w-]+)/g)) if (used.has(m[1])) styledElsewhere.set(m[1], relative(kit.FRONTEND, f));
    /* The player of the finished voices shows the notes with the Cantorium's own picture (`Karaoke.tsx`) and gives it its colour — for its
       own box (`.vp-voice`) and nowhere else. */
    for (const m of text.replace(/\.vp-voice\s*\{[^}]*\}/g, '').matchAll(/--(ct-[\w-]+)\s*:/g)) otherVars.set(m[1], relative(kit.FRONTEND, f));
  }
  const clash = [...styledElsewhere].map(([c, f]) => `${c} (${f})`);
  R(`classes the Cantorium uses (${used.size}) styled by no other stylesheet`, clash.length === 0 ? 'none' : clash.join(', '), '', 'none', clash.length === 0);
  /* The other way: a class the Cantorium styles that the rest of the app uses. */
  const ownClasses = new Set();
  for (const f of css.filter(mine)) for (const m of strip(readFileSync(f, 'utf8')).matchAll(/\.(ct-[\w-]+)/g)) ownClasses.add(m[1]);
  const leaks = new Map();
  for (const f of walk(join(SRC, 'app'), (n) => /\.tsx?$/.test(n)).filter((f) => !mine(f))) {
    for (const m of readFileSync(f, 'utf8').matchAll(/(?<![\w-])ct-[a-z0-9][\w-]*/g)) if (ownClasses.has(m[0])) leaks.set(m[0], relative(kit.FRONTEND, f));
  }
  const leak = [...leaks].map(([c, f]) => `${c} (${f})`);
  R(`classes the Cantorium styles (${ownClasses.size}) used by no other part`, leak.length === 0 ? 'none' : leak.join(', '), '', 'none', leak.length === 0);
  const vars = [...ownVars].filter((v) => otherVars.has(v)).map((v) => `--${v} (${otherVars.get(v)})`);
  R(`custom properties the Cantorium sets (${ownVars.size}) set by no other stylesheet`, vars.length === 0 ? 'none' : vars.join(', '), '', 'none', vars.length === 0);
  return rows;
}
