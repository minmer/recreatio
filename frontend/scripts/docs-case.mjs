/**
 * 2026-12-20 — UPPER AND LOWER CASE OF THE PUBLISHED FILES (`deploy.bat`, after the build was copied to `docs/`).
 *
 * On Windows `Visuals-x.css` and `visuals-x.css` are one file, and git keeps the spelling it knew first. The web server tells them
 * apart: when a build changes only the case of a name (a stylesheet is named after whoever imports it), the site asks for a file
 * that is not there — „Unable to preload CSS for /assets/visuals-x.css". So every such name is renamed in git as well, and the
 * new `docs/` is staged as a whole: nobody commits one half of a build.
 *
 * 2027-01-02 — before that, the files of the last releases are put back beside the new ones (`docs-keep.mjs`).
 *
 *   node scripts/docs-case.mjs [--root <repository>]      renames and says what it did; nothing to do: silent, exit 0
 */
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { keepFormer } from './docs-keep.mjs';

const at = process.argv.indexOf('--root');
const root = at > 0 ? process.argv[at + 1] : fileURLToPath(new URL('../..', import.meta.url));
const git = (args, input) => execFileSync('git', ['-c', 'core.safecrlf=false', ...args], { cwd: root, input, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'inherit'] });

try {
  const kept = keepFormer(root);
  if (kept.count > 0) console.log(`Kept for windows that are still open: ${kept.count} files of the last releases (${Math.round(kept.bytes / 1048576)} MB).`);
} catch (e) { console.log(`The files of the last release could not be kept (open windows have to be loaded anew): ${e.message}`); }

const tracked = git(['ls-files', '-z', '--', 'docs']).split('\0').filter((x) => x !== '');
const onDisk = readdirSync(join(root, 'docs'), { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile())
  .map((e) => join(e.parentPath, e.name).slice(join(root).replace(/[\\/]$/, '').length + 1).replace(/\\/g, '/'));
const exact = new Set(onDisk);
const spelled = new Map(onDisk.map((name) => [name.toLowerCase(), name]));

const renamed = tracked.filter((name) => !exact.has(name) && spelled.has(name.toLowerCase()));
if (renamed.length > 0) {
  git(['rm', '--cached', '-q', '--pathspec-from-file=-', '--pathspec-file-nul'], renamed.join('\0'));
  git(['add', '-A', '--', 'docs']);
  for (const name of renamed) console.log(`Renamed in git (only upper/lower case had changed): ${name} -> ${spelled.get(name.toLowerCase())}`);
  console.log('The new docs folder is staged: commit it as a whole.');
}
