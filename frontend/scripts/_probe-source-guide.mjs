import { useLocale } from './i18n-node.mjs';
await useLocale('pl');
import { build } from 'esbuild';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const ws = await mkdtemp(join(tmpdir(), 'probe-src-'));
const app = join(process.cwd(), 'src/app/').replace(/\\/g, '/');
await writeFile(join(ws, 'entry.ts'), `
export * as L from '${app}library/locations';
export * as S from '${app}library/sourceText';
export * as I from '${app}library/sourceImport';
export { checkImport } from '${app}importCheck/registry';
`);
await build({ entryPoints: [join(ws, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outdir: ws, logLevel: 'error', jsx: 'automatic',
  plugins: [{ name: 'no-css', setup(b) { b.onResolve({ filter: /\.css$/ }, (a) => ({ path: a.path, namespace: 'no-css' })); b.onLoad({ filter: /.*/, namespace: 'no-css' }, () => ({ contents: '', loader: 'js' })); } }],
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) } });
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(ws, 'entry.js')).href);
const { L } = m;
const probe = (scheme, list) => { for (const x of list) { const p = L.parsePlace(x, scheme); console.log(scheme.padEnd(9), JSON.stringify(x).padEnd(34), 'spans', JSON.stringify(p.spans), 'pages', JSON.stringify(p.pages), 'rest', JSON.stringify(p.rest), '=>', L.formatPlace(p, x)); } };
probe('pages', ['s. 8', 's. [8]', 's. 8*', "s. 8'", 's. 8’', 's. 8”', 's. 8"', 's. (8)', 's. 8**', 's. xii', 's. A12', 's. 8a', '8', 'rozdz. 1', 's. 45–47']);
probe('outline', ['ak. 12', 'rozdz. 3, ak. 5', 'ks. 1, rozdz. 1, ak. 1', 'rozdz. 3', 'cz. 2, rozdz. 1, ak. 3', 'rozdz. 3, § 2', 'ust. 4', 'p. 4', 'rozdz. 3, akapit 5', 'rozdz. 3, ak. 5–7', 'rozdz. 2, pkt 3']);
probe('numbered', ['nr 24', 'n. 24', 'kan. 915 § 1', 'KKK 1234', 'nr 24a']);
probe('bible', ['J 21,15', 'J 21,15-17', 'J 21', 'Rz 8,28-30']);
probe('sections', ['§ 43', 'cz. II, xi']);
for (const p of ['8', '[8]', '8*', "8'", '8’', '8”', '(8)', '8**', 'xii', 'A12', '8a']) console.log('seriesKeyOf', p, L.seriesKeyOf(p));
console.log(Object.keys(m.I));
