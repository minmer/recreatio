/** Bundles harness/overlay.tsx (esbuild) into a folder and writes overlay.html — the page of app-wm-overlay-check.mjs. */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { join, dirname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const FE = join(HERE, '..', '..');

/** 2026-12-24 (GUARDIANS-ORDER): `{ guardians: true }` — the page puts guardians and signs on the map (harness/guardians.ts, `?guardians=1`). */
export async function buildOverlay(outDir, opts = {}) {
  mkdirSync(outDir, { recursive: true });
  const lit = (p) => JSON.stringify(p.replace(/\\/g, '/'));
  let dsrc = '';
  const parts = {};
  for (const lang of ['pl', 'en', 'de']) {
    parts[lang] = [];
    for (const f of readdirSync(join(FE, 'src/locales', lang)).filter((x) => x.endsWith('.json'))) {
      const id = `${lang}_${f.slice(0, -5).replace(/\W/g, '_')}`;
      dsrc += `import ${id} from ${lit(join(FE, 'src/locales', lang, f))};\n`;
      parts[lang].push(`${JSON.stringify(f.slice(0, -5))}: ${id}`);
    }
  }
  dsrc += `(globalThis as any).__recreatioI18n = { app: 'pl', dicts: { ${['pl', 'en', 'de'].map((l) => `${l}: { ${parts[l].join(', ')} }`).join(', ')} }, loading: {}, loader: null, version: 1, listeners: new Set() };\n`;
  writeFileSync(join(outDir, 'dicts.ts'), dsrc);
  writeFileSync(join(outDir, 'entry.ts'), `import './dicts';\n${opts.guardians ? "import './guardians';\n" : ''}import './overlay';\n`);
  const { build } = createRequire(join(FE, 'package.json'))('esbuild');
  await build({
    entryPoints: { overlay: join(outDir, 'entry.ts') }, bundle: true, format: 'iife', platform: 'browser', outdir: join(outDir, 'out'), logLevel: 'error',
    jsx: 'automatic', nodePaths: [join(FE, 'node_modules')], loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty' },
    plugins: [{ name: 'stub', setup(b) {
      b.onResolve({ filter: /worksheet\/LayerLinks$/ }, () => ({ path: join(HERE, 'stubLayers.ts') }));
      b.onResolve({ filter: /^\.\/overlay$/ }, () => ({ path: join(HERE, 'overlay.tsx') }));
      if (opts.guardians) {
        b.onResolve({ filter: /^\.\/guardians$/ }, () => ({ path: join(HERE, 'guardians.ts') }));
        /* MapStage's props pass through the harness's guardians (a hook first: `__gKick()` draws a new moment). */
        b.onLoad({ filter: /[\\/]map3d[\\/]MapStage\.tsx$/ }, (a) => {
          const src = readFileSync(a.path, 'utf8'), head = 'function MapStage(p, ref) {';
          if (!src.includes(head)) throw new Error('harness: MapStage no longer starts with ' + head);
          return { contents: src.replace(head, 'function MapStage(p0, ref) { const [gTick, setGTick] = useState(0); useEffect(() => { (globalThis as any).__gKick = () => setGTick((x: number) => x + 1); }, []); const p = (globalThis as any).__guardWrap(p0, gTick) as typeof p0;'), loader: 'tsx', resolveDir: dirname(a.path) };
        });
      }
    } }],
    define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
  });
  const vars = '*{box-sizing:border-box}body{margin:0;padding:0}';
  const pre = `(function(){var q=new URLSearchParams(location.search);try{localStorage.removeItem("cg-wm-power");var g=q.get("gfx");if(g)localStorage.setItem("cg-wm-graphics",g);else localStorage.removeItem("cg-wm-graphics");}catch(e){}
window.__wmGlSoftware=true;if(q.get("tier"))window.__m3Tier=q.get("tier");
if(q.get("fs")==="0"){try{Object.defineProperty(Element.prototype,"requestFullscreen",{value:undefined,configurable:true});}catch(e){}}
else{Element.prototype.requestFullscreen=function(){return Promise.resolve()};}})()`;
  const html = join(outDir, 'overlay.html');
  writeFileSync(html, `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>${vars}</style><link rel="stylesheet" href="out/overlay.css"></head><body><div id="root"></div><script>${pre}</script><script src="out/overlay.js"></script></body></html>`);
  return html;
}

/** 2026-12-19 — bundles harness/loading.tsx (the world screen's loading path, `app-wm-loading-check.mjs`) and writes loading.html. */
export async function buildLoading(outDir) {
  mkdirSync(outDir, { recursive: true });
  const lit = (p) => JSON.stringify(p.replace(/\\/g, '/'));
  let dsrc = '';
  const parts = {};
  for (const lang of ['pl', 'en', 'de']) {
    parts[lang] = [];
    for (const f of readdirSync(join(FE, 'src/locales', lang)).filter((x) => x.endsWith('.json'))) {
      const id = `${lang}_${f.slice(0, -5).replace(/\W/g, '_')}`;
      dsrc += `import ${id} from ${lit(join(FE, 'src/locales', lang, f))};\n`;
      parts[lang].push(`${JSON.stringify(f.slice(0, -5))}: ${id}`);
    }
  }
  dsrc += `(globalThis as any).__recreatioI18n = { app: 'pl', dicts: { ${['pl', 'en', 'de'].map((l) => `${l}: { ${parts[l].join(', ')} }`).join(', ')} }, loading: {}, loader: null, version: 1, listeners: new Set() };\n`;
  writeFileSync(join(outDir, 'dicts.ts'), dsrc);
  writeFileSync(join(outDir, 'entry.ts'), `import './dicts';\nimport './loading';\n`);
  writeFileSync(join(outDir, 'wmInputStub.ts'), `export const worldInputOf = () => (globalThis as any).__wmInput;\n`);
  const { build } = createRequire(join(FE, 'package.json'))('esbuild');
  await build({
    entryPoints: { loading: join(outDir, 'entry.ts') }, bundle: true, format: 'iife', platform: 'browser', outdir: join(outDir, 'out'), logLevel: 'error',
    jsx: 'automatic', nodePaths: [join(FE, 'node_modules')], loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty' },
    plugins: [{ name: 'stub', setup(b) {
      b.onResolve({ filter: /worksheet\/LayerLinks$/ }, () => ({ path: join(HERE, 'stubLayers.ts') }));
      b.onResolve({ filter: /^\.\/loading$/ }, () => ({ path: join(HERE, 'loading.tsx') }));
      /* The world comes from the fixture: the map's core reads it instead of the (empty) store. */
      b.onResolve({ filter: /^\.\/wmInput$/ }, (a) => (/mapCore\.ts$/.test(a.importer) ? { path: join(outDir, 'wmInputStub.ts') } : undefined));
      /* `hold=1`: the stage's "drawn" report waits for `window.__release()`, so the gate stays closed as on a slow graphics card (only in this bundle). */
      b.onLoad({ filter: /[\\/]worldmap[\\/]WorldLandscape\.tsx$/ }, (a) => {
        const src = readFileSync(a.path, 'utf8');
        if (!src.includes('onDrawn={onDrawn}')) throw new Error('harness: WorldLandscape no longer passes onDrawn={onDrawn}');
        return { contents: src.replace('onDrawn={onDrawn}', 'onDrawn={(globalThis as any).__holdDrawn(onDrawn)}'), loader: 'tsx', resolveDir: dirname(a.path) };
      });
    } }],
    define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
  });
  const pre = `(function(){var q=new URLSearchParams(location.search);try{localStorage.clear();sessionStorage.clear();var g=q.get("gfx");if(g)localStorage.setItem("cg-wm-graphics",g);localStorage.setItem("cg-wm-invite","0");}catch(e){}
var hold=q.get("hold")==="1",kept=[],wraps=new WeakMap();window.__release=function(){hold=false;kept.splice(0).forEach(function(f){f()})};
window.__holdDrawn=function(cb){if(!wraps.has(cb))wraps.set(cb,function(d){if(hold)kept.push(function(){cb(d)});else cb(d)});return wraps.get(cb)};
window.__wmGlSoftware=true;Element.prototype.requestFullscreen=function(){return Promise.resolve()};})()`;
  const html = join(outDir, 'loading.html');
  writeFileSync(html, `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>*{box-sizing:border-box}body{margin:0;padding:12px}</style><link rel="stylesheet" href="out/loading.css"></head><body><div id="root"></div><script>${pre}</script><script src="out/loading.js"></script></body></html>`);
  return html;
}

/**
 * 2026-12-20 — bundles one harness page (`entry`: an absolute path to a .tsx that renders into #root) with every dictionary and writes
 * <name>.html. `alias`: [filter, file] pairs — imports answered by another file (a stub); `pre`: a script that runs before the page;
 * `setup` (2026-12-26): more for the bundler (`onResolve`, `onLoad`), before the aliases.
 */
export async function buildPage(outDir, name, entry, { alias = [], pre = '', body = 'margin:0;padding:12px', lang = 'pl', setup = () => undefined } = {}) {
  mkdirSync(outDir, { recursive: true });
  const lit = (p) => JSON.stringify(p.split(sep).join('/'));
  let dsrc = '';
  const parts = {};
  for (const one of ['pl', 'en', 'de']) {
    parts[one] = [];
    for (const f of readdirSync(join(FE, 'src/locales', one)).filter((x) => x.endsWith('.json'))) {
      const id = `${one}_${f.slice(0, -5).replace(/\W/g, '_')}`;
      dsrc += `import ${id} from ${lit(join(FE, 'src/locales', one, f))};\n`;
      parts[one].push(`${JSON.stringify(f.slice(0, -5))}: ${id}`);
    }
  }
  dsrc += `(globalThis as any).__recreatioI18n = { app: ${JSON.stringify(lang)}, dicts: { ${['pl', 'en', 'de'].map((l) => `${l}: { ${parts[l].join(', ')} }`).join(', ')} }, loading: {}, loader: null, version: 1, listeners: new Set() };\n`;
  writeFileSync(join(outDir, `${name}-dicts.ts`), dsrc);
  writeFileSync(join(outDir, `${name}-entry.ts`), `import './${name}-dicts';\nimport ${lit(entry)};\n`);
  const { build } = createRequire(join(FE, 'package.json'))('esbuild');
  await build({
    entryPoints: { [name]: join(outDir, `${name}-entry.ts`) }, bundle: true, format: 'iife', platform: 'browser', outdir: join(outDir, 'out'), logLevel: 'error',
    jsx: 'automatic', nodePaths: [join(FE, 'node_modules')], loader: { '.json': 'json', '.woff2': 'empty', '.woff': 'empty', '.ttf': 'empty', '.png': 'empty', '.svg': 'empty' },
    plugins: [{ name: 'alias', setup(b) { setup(b); for (const [filter, file] of alias) b.onResolve({ filter }, () => ({ path: file })); } }],
    define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }), 'process.env.NODE_ENV': '"production"' }
  });
  const html = join(outDir, `${name}.html`);
  writeFileSync(html, `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>*{box-sizing:border-box}body{${body}}</style><link rel="stylesheet" href="out/${name}.css"></head><body><div id="root"></div><script>${pre}</script><script src="out/${name}.js"></script></body></html>`);
  return html;
}
