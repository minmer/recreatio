/**
 * 2027-01-02 — THE FILES OF THE LAST RELEASES STAY ONLINE. `deploy.bat` replaces `docs/` as a whole, and a window that was open before then
 * asked for files that were gone. Files of a build carry their content in their name, so the old ones can lie beside the new ones: what the
 * last commit still has in `docs/assets` and the new build has not is put back, for DAYS days after it was replaced, at most MOST bytes
 * (the longest gone go first). `docs/assets/former.json` says since when each of them is replaced.
 *
 * The repository does not grow by it: git holds these contents already. The app for the phones is built from `frontend/dist`, without them.
 * Called by `docs-case.mjs`. `scripts/app-docs-keep-check.mjs`.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const DAYS = 3;
export const MOST = 150 * 1024 * 1024;
const LIST = 'former.json';

export function keepFormer(root, { now = Date.now(), days = DAYS, most = MOST } = {}) {
  const git = (args, input) => execFileSync('git', args, { cwd: root, input, maxBuffer: 1 << 30, stdio: ['pipe', 'pipe', 'ignore'] });
  const assets = join(root, 'docs', 'assets');
  /* On Windows two names that differ only in case are one file: the new one stays. */
  const fresh = new Set(readdirSync(assets).map((name) => name.toLowerCase()));
  const before = git(['ls-tree', '-l', '-z', 'HEAD', 'docs/assets/']).toString('utf8').split('\0').filter((x) => x !== '').map((line) => {
    const [about, path] = line.split('\t');
    const [, type, id, size] = about.split(/\s+/);
    return { type, id, size: Number(size), name: path.slice('docs/assets/'.length) };
  }).filter((f) => f.type === 'blob');
  let known = {};
  const list = before.find((f) => f.name === LIST);
  if (list !== undefined) try { known = JSON.parse(git(['cat-file', 'blob', list.id]).toString('utf8')); } catch { /* begun anew */ }
  const gone = before.filter((f) => f.name !== LIST && !fresh.has(f.name.toLowerCase()))
    .map((f) => ({ ...f, since: Date.parse(known[f.name] ?? '') || now }))
    .filter((f) => now - f.since < days * 86_400_000).sort((a, b) => b.since - a.since);
  const kept = [];
  let bytes = 0;
  for (const f of gone) { if (bytes + f.size > most) break; bytes += f.size; kept.push(f); }
  if (kept.length > 0) {
    const out = git(['cat-file', '--batch'], kept.map((f) => f.id).join('\n') + '\n');
    let at = 0;
    for (const f of kept) {
      const head = out.indexOf(10, at) + 1;
      writeFileSync(join(assets, f.name), out.subarray(head, head + f.size));
      at = head + f.size + 1;
    }
    writeFileSync(join(assets, LIST), `${JSON.stringify(Object.fromEntries(kept.map((f) => [f.name, new Date(f.since).toISOString()])), null, 1)}\n`);
  }
  return { count: kept.length, bytes };
}
