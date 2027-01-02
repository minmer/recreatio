/**
 * 2027-01-02 — THE FILES OF THE LAST RELEASES STAY ONLINE (`docs-keep.mjs`, called by `docs-case.mjs`), in a small repository made here:
 * an open window of the last release finds its files, for some days and up to a size; a new file is never replaced by an old one.
 *
 *   node scripts/app-docs-keep-check.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { keepFormer } from './docs-keep.mjs';

const root = mkdtempSync(join(tmpdir(), 'docs-keep-'));
const git = (...args) => execFileSync('git', ['-c', 'core.autocrlf=false', '-c', 'core.safecrlf=false', '-c', 'user.name=check', '-c', 'user.email=check@example.org', ...args], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] });
const at = (name) => join(root, 'docs', 'assets', name);
const release = (files) => { rmSync(join(root, 'docs'), { recursive: true, force: true }); mkdirSync(join(root, 'docs', 'assets'), { recursive: true }); for (const [n, x] of Object.entries(files)) writeFileSync(at(n), x); };
const commit = () => { git('add', '-A'); git('commit', '-qm', 'made up'); };
let bad = 0;
const ok = (yes, what) => { console.log(`${yes ? 'ok  ' : 'FAIL'} ${what}`); if (!yes) bad += 1; };
const DAY = 86_400_000, T = Date.parse('2030-01-01T00:00:00Z');
try {
  git('init', '-q');
  const bytes = Buffer.from([0, 10, 255, 10, 10, 1]);
  release({ 'main-1.js': 'one\n', 'same.js': 'same', 'font-1.woff2': bytes, 'Case-1.css': 'old' }); commit();
  release({ 'main-2.js': 'two', 'same.js': 'same', 'case-1.css': 'new' });
  const first = keepFormer(root, { now: T });
  ok(first.count === 2 && readFileSync(at('main-1.js'), 'utf8') === 'one\n' && readFileSync(at('font-1.woff2')).equals(bytes), 'the files of the last release lie beside the new ones, byte for byte');
  ok(readFileSync(at('case-1.css'), 'utf8') === 'new', 'a name that differs only in case: the new file stays');
  commit();
  release({ 'main-3.js': 'three', 'same.js': 'same' });
  keepFormer(root, { now: T + 2 * DAY });
  ok(existsSync(at('main-1.js')) && existsSync(at('main-2.js')), 'two days later: the last two releases');
  commit();
  release({ 'main-4.js': 'four' });
  keepFormer(root, { now: T + 4 * DAY });
  ok(!existsSync(at('main-1.js')) && existsSync(at('main-2.js')) && existsSync(at('main-3.js')), 'after some days the older one is gone');
  release({ 'main-4.js': 'four' });
  keepFormer(root, { now: T + 4 * DAY, most: 9 });
  ok(existsSync(at('main-3.js')) && !existsSync(at('main-2.js')), 'never more than the limit: what was replaced last stays');
  release({ 'main-4.js': 'four' });
  ok(keepFormer(root, { now: T + 40 * DAY }).count <= 2 && readdirSync(join(root, 'docs', 'assets')).includes('main-3.js'), 'however long ago: the files of the last release are kept');
} finally { rmSync(root, { recursive: true, force: true }); }
console.log(bad === 0 ? 'docs keep: all ok' : `${bad} failed`);
process.exit(bad === 0 ? 0 : 1);
