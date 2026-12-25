/**
 * 2026-12-25 — THE CANTORIUM'S MODEL FILES (documentation/CANTORIUM.md "Models and licences"). Downloads the models named in
 * `src/app/cantorium/models/registry.ts` from their official sources (GitHub releases, Hugging Face — pinned revisions), unpacks
 * the ones published inside an archive, checks every file's size and SHA-256 against the registry, and puts them into
 * `public/cantorium/models/` (git-ignored: `.gitignore` there holds `*`). Copies ONNX Runtime Web's runtime files from
 * `node_modules/onnxruntime-web/dist/` into `public/cantorium/models/ort/`. Nothing is converted: every model is used as published.
 * The app never downloads from these sources itself — it reads only its own origin (or a file the person installs).
 *
 *   node scripts/cantorium-models.mjs                the default set (small and permissive) + the runtime
 *   node scripts/cantorium-models.mjs --all          also the big and the non-commercial ones
 *   node scripts/cantorium-models.mjs --only=fcpe    only these models (comma-separated ids)
 *   node scripts/cantorium-models.mjs --list         what the registry holds and what is here, no download
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { gunzipSync, inflateRawSync } from 'node:zlib';
import { APP, FRONTEND, bundle, cleanup } from './cantorium/kit.mjs';

const OUT = join(FRONTEND, 'public', 'cantorium', 'models');
const DIST = join(FRONTEND, 'node_modules', 'onnxruntime-web', 'dist');
const args = process.argv.slice(2);
const all = args.includes('--all');
const list = args.includes('--list');
const only = (args.find((a) => a.startsWith('--only='))?.slice(7).split(',').filter(Boolean)) ?? null;

const reg = await bundle(`export * from '${APP}cantorium/models/registry'; export * from '${APP}cantorium/models/archive';`, 'models-script');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const mb = (n) => `${(n / 1e6).toFixed(n < 1e6 ? 3 : 1)} MB`;

async function present(file) {
  const path = join(OUT, file.name);
  if (!existsSync(path)) return 'missing';
  if ((await stat(path)).size !== file.bytes) return 'wrong size';
  return sha256(await readFile(path)) === file.sha256 ? 'ok' : 'wrong hash';
}

const chosen = reg.MODELS.filter((m) => m.available && (only !== null ? only.includes(m.id) : all || m.set === 'default'));

if (list) {
  for (const m of reg.MODELS) {
    const states = await Promise.all(m.files.map(present));
    const state = !m.available ? 'not shipped' : states.every((s) => s === 'ok') ? 'present' : states.some((s) => s === 'ok') ? 'partly' : 'missing';
    console.log(`${m.id.padEnd(16)} ${m.task.padEnd(8)} ${m.licence.padEnd(18)} ${m.nonCommercial ? 'NC ' : '   '} ${m.set.padEnd(8)} ${mb(reg.modelBytes(m)).padStart(10)}  ${state}`);
  }
  for (const build of ['wasm', 'webgpu']) {
    const states = await Promise.all(reg.runtimeFiles(build).map(present));
    console.log(`ort-${build.padEnd(12)} runtime  MIT                    ${mb(reg.runtimeFiles(build).reduce((s, f) => s + f.bytes, 0)).padStart(10)}  ${states.every((s) => s === 'ok') ? 'present' : 'missing'}`);
  }
  await cleanup();
  process.exit(0);
}

await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, '.gitignore'), '*\n!.gitignore\n');

/* One download per URL within a run (several files can come from one archive). */
const fetched = new Map();
async function download(url) {
  if (fetched.has(url)) return fetched.get(url);
  process.stdout.write(`  ↓ ${url}\n`);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  fetched.set(url, bytes);
  return bytes;
}

async function bytesOf(file) {
  const got = await download(file.from.url);
  const arc = file.from.archive;
  if (arc === undefined) return got;
  if (got.length !== arc.bytes || sha256(got) !== arc.sha256) throw new Error(`${file.from.url}: the archive is not the registered one (size ${got.length}, sha256 ${sha256(got)})`);
  const entries = arc.kind === 'zip'
    ? await reg.readZip(got, (n) => n === arc.entry, async (b) => new Uint8Array(inflateRawSync(b)))
    : reg.readTar(new Uint8Array(gunzipSync(got)), (n) => n === arc.entry);
  const entry = entries.get(arc.entry);
  if (entry === undefined) throw new Error(`${file.from.url}: no entry ${arc.entry}`);
  return entry;
}

let failed = 0;
let total = 0;
for (const m of chosen) {
  console.log(`${m.name} (${m.licence}${m.nonCommercial ? ', non-commercial' : ''})`);
  for (const file of m.files) {
    const state = await present(file);
    if (state !== 'ok') {
      try {
        const bytes = await bytesOf(file);
        const hash = sha256(bytes);
        if (bytes.length !== file.bytes || hash !== file.sha256) throw new Error(`${file.name}: size ${bytes.length} sha256 ${hash} — not the registered file`);
        await mkdir(dirname(join(OUT, file.name)), { recursive: true });
        await writeFile(join(OUT, file.name), bytes);
      } catch (e) {
        failed += 1;
        console.log(`  ✗ ${file.name}: ${e instanceof Error ? e.message : String(e)}`);
        continue;
      }
    }
    total += file.bytes;
    console.log(`  ✓ ${file.name.padEnd(64)} ${mb(file.bytes).padStart(10)}`);
  }
}

console.log('ONNX Runtime Web (MIT)');
await mkdir(join(OUT, 'ort'), { recursive: true });
for (const build of ['wasm', 'webgpu']) {
  for (const file of reg.runtimeFiles(build)) {
    const base = file.name.slice('ort/'.length);
    const bytes = await readFile(join(DIST, base));
    if (bytes.length !== file.bytes || sha256(bytes) !== file.sha256) {
      failed += 1;
      console.log(`  ✗ ${base}: node_modules holds another build than the registry (onnxruntime-web ${reg.ORT_VERSION}) — update RUNTIME`);
      continue;
    }
    await copyFile(join(DIST, base), join(OUT, file.name));
    total += file.bytes;
    console.log(`  ✓ ${file.name.padEnd(64)} ${mb(file.bytes).padStart(10)}`);
  }
}
console.log(`\n${mb(total)} in ${OUT}${failed > 0 ? `; ${failed} failed` : ''}`);
await cleanup();
process.exit(failed > 0 ? 1 : 0);
