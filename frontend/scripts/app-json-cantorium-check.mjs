/**
 * 2026-12-25 — JSON OF THE CANTORIUM: a session's JSON and ZIP (`cantorium/store/studioJson.ts`) export, import and round trip —
 * the rows of the Cantorium's area "store" (`scripts/cantorium/store.mjs`), run here so the part checks see the Cantorium too.
 *
 *   node scripts/app-json-cantorium-check.mjs
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const run = spawnSync(process.execPath, [fileURLToPath(new URL('app-cantorium-check.mjs', import.meta.url)), 'store'], { encoding: 'utf8', env: process.env, maxBuffer: 64 * 1024 * 1024 });
const out = (run.stdout ?? '').trim();
if (run.status !== 0) { console.error(out, run.stderr ?? ''); process.exit(1); }
console.log(out.split('\n').pop());
