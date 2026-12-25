/**
 * 2026-12-25 — CANTORIUM CHECKS, area "browser": every drive in `scripts/cantorium/browser/` except the perf drives (`perf-*.mjs`,
 * area "perf"), each exporting `run(kit)` → rows. They start headless Edge themselves and honour `NO_BROWSER=1`. A drive that throws
 * is one failed row, so the others still run.
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function drives(kit, pick) {
  const dir = join(kit.FRONTEND, 'scripts', 'cantorium', 'browser');
  const files = readdirSync(dir).filter((f) => f.endsWith('.mjs') && pick(f)).sort();
  const rows = [];
  for (const file of files) {
    try {
      const mod = await import(pathToFileURL(join(dir, file)).href);
      rows.push(...await mod.run(kit));
    } catch (e) {
      rows.push(kit.row('browser', `drive ${file}`, e instanceof Error ? e.message.split('\n')[0] : String(e), '', 'runs', false));
    }
  }
  return rows;
}

export const run = (kit) => drives(kit, (f) => !f.startsWith('perf-'));
