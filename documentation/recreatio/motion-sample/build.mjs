/**
 * Builds ../motion-sample.html, one file without any address in it:
 *   node <this file> <the app's frontend folder, with node_modules>
 * The engines are read from that folder and not changed. Left out, because the sample never opens them: the typesetting of formulas (KaTeX)
 * and the two background workers (they would need files of their own beside the page).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
if (process.argv[2] === undefined) throw new Error('Say where the frontend folder is: node build.mjs <…/frontend>');
const FRONT = resolve(process.argv[2]);
const APP = join(FRONT, 'src/app');
const { build } = await import(pathToFileURL(join(FRONT, 'node_modules/esbuild/lib/main.js')).href);

/* the files of words the engines ask for */
const WORDS = ['scheme', 'boards', 'scene', 'sceneBoard', 'pageMotion', 'ui', 'core', 'common'];

const app = {
  name: 'app',
  setup(b) {
    b.onResolve({ filter: /^@app\// }, (a) => b.resolve(`./${a.path.slice(5)}`, { resolveDir: APP, kind: a.kind }));
    b.onResolve({ filter: /^sample:german$/ }, () => ({ path: 'german', namespace: 'words' }));
    b.onLoad({ filter: /.*/, namespace: 'words' }, () => ({ loader: 'json', contents: JSON.stringify(Object.fromEntries(WORDS.map((n) => [n, JSON.parse(readFileSync(join(FRONT, 'src/locales/de', `${n}.json`), 'utf8'))]))) }));
    b.onResolve({ filter: /katexStyled$/ }, () => ({ path: 'katex', namespace: 'left-out' }));
    b.onLoad({ filter: /.*/, namespace: 'left-out' }, () => ({ contents: 'throw new Error("not in this sample");' }));
    /* the data of the sample as the text it is: the page shows the same lines it reads */
    b.onLoad({ filter: /motion-sample[\\/]data[\\/].*\.json$/ }, (a) => ({ loader: 'text', contents: readFileSync(a.path, 'utf8') }));
  }
};

const out = await build({
  entryPoints: [join(HERE, 'entry.tsx')], outdir: join(HERE, 'out'), write: false, bundle: true, minify: true, metafile: true,
  format: 'iife', target: 'es2022', jsx: 'automatic', charset: 'utf8', nodePaths: [join(FRONT, 'node_modules')], plugins: [app], logLevel: 'warning',
  loader: { '.woff2': 'dataurl', '.png': 'dataurl', '.svg': 'dataurl' },
  define: { 'process.env.NODE_ENV': '"production"', __WORDS_SPLIT__: 'false', 'import.meta.env': '{}', 'import.meta.url': '"file:///"' }
});
const file = (end) => out.outputFiles.find((f) => f.path.endsWith(end)).text;
const html = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Einmal gezeichnet, überall gebraucht</title>
<style>${file('.css').replaceAll('</style', '<\\/style')}</style>
</head>
<body>
<div id="root"></div>
<script>${file('.js').replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--')}</script>
</body>
</html>
`;
const target = join(HERE, '..', 'motion-sample.html');
writeFileSync(target, html);
console.log(`${target}: ${Math.round(Buffer.byteLength(html) / 1024)} kB`);
if (process.argv.includes('--parts')) {
  const parts = Object.values(out.metafile.outputs).flatMap((o) => Object.entries(o.inputs)).map(([p, i]) => [i.bytesInOutput, p]).sort((a, b) => b[0] - a[0]);
  for (const [n, p] of parts.slice(0, 40)) console.log(String(Math.round(n / 1024)).padStart(5), p.slice(-90));
}
