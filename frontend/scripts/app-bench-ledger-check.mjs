/**
 * 2026-12-22 (owner's order, part B) — THE LEDGER OF WORKBENCH-ORDER.md IS COMPLETE AND HONEST.
 *
 *   1  every requirement of section 13 of the order stands in the ledger, with its number and word for word; none twice, none extra
 *   2  every row has a state: open · partly · done
 *   3  every `done` row says where it is and names a proof; every proof it names exists:
 *        a check `app-…-check` (frontend/scripts/<name>.mjs) or a picture/file path (from the repository root or the ledger's folder)
 *   4  a `done` row names at least one such proof (a word alone is not a proof)
 *
 *   node scripts/app-bench-ledger-check.mjs          the result, and the counts per state
 *   node scripts/app-bench-ledger-check.mjs --open   also the list of rows not yet done
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const front = resolve(import.meta.dirname, '..');
const repo = resolve(front, '..');
const folder = resolve(repo, 'documentation/cogita-workspaces');
const order = readFileSync(resolve(folder, 'WORKBENCH-ORDER.md'), 'utf8').replace(/\r\n/g, '\n');
const ledger = readFileSync(resolve(folder, 'WORKBENCH-STATUS.md'), 'utf8').replace(/\r\n/g, '\n');

let pass = 0, fail = 0;
const ok = (name, cond, more = '') => { if (cond) { pass += 1; } else { fail += 1; console.log(`  FAIL ${name} ${more}`); } };

/* The requirements of section 13. */
const start = order.indexOf('### The ledger: every requirement');
ok('the order has its ledger section', start >= 0);
const wanted = new Map();
for (const line of order.slice(start).split('\n')) {
  const r = line.match(/^- ([A-Z]\d+) (.+)$/);
  if (r) wanted.set(r[1], r[2].trim());
}
ok('the order lists requirements', wanted.size > 100, String(wanted.size));

/* The rows of the ledger: | No. | Requirement | State | Where | Proof | Note | — a cell may contain an escaped \| . */
const cells = (line) => {
  const out = [];
  let cur = '';
  const body = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  for (let i = 0; i < body.length; i += 1) {
    if (body[i] === '\\' && body[i + 1] === '|') { cur += '|'; i += 1; continue; }
    if (body[i] === '|') { out.push(cur.trim()); cur = ''; continue; }
    cur += body[i];
  }
  out.push(cur.trim());
  return out;
};
const rows = new Map();
for (const line of ledger.split('\n')) {
  if (!/^\| [A-Z]\d+ \|/.test(line)) continue;
  const c = cells(line);
  ok(`row ${c[0]} has six cells`, c.length === 6, String(c.length));
  ok(`row ${c[0]} only once`, !rows.has(c[0]));
  rows.set(c[0], { req: c[1], state: c[2], where: c[3] ?? '', proof: c[4] ?? '', note: c[5] ?? '' });
}

/* 1 */
for (const [id, req] of wanted) {
  const row = rows.get(id);
  ok(`1 ${id} stands in the ledger`, row !== undefined);
  if (row) ok(`1 ${id} word for word`, row.req === req, `\n       order:  ${req}\n       ledger: ${row.req}`);
}
for (const id of rows.keys()) ok(`1 ${id} is a requirement of the order`, wanted.has(id));

/* 2–4 */
const proofExists = (token) => {
  const name = token.match(/^(app-[a-z0-9-]+-check)$/);
  if (name) return existsSync(resolve(front, 'scripts', `${name[1]}.mjs`));
  return existsSync(resolve(repo, token)) || existsSync(resolve(folder, token)) || existsSync(resolve(front, token));
};
const tokensOf = (proof) => {
  const out = [];
  for (const m of proof.matchAll(/\bapp-[a-z0-9-]+-check\b/g)) out.push(m[0]);
  for (const m of proof.matchAll(/`([^`]+\.(?:png|jpe?g|svg|webm|mp4|gif|json|md))`|(\S+\.(?:png|jpe?g|svg|webm|mp4|gif))/g)) out.push((m[1] ?? m[2]).replace(/[,;)]+$/, ''));
  return out;
};
const count = { open: 0, partly: 0, done: 0 };
const notDone = [];
for (const [id, row] of rows) {
  ok(`2 ${id} has a known state`, row.state in count, row.state);
  if (row.state in count) count[row.state] += 1;
  if (row.state !== 'done') { notDone.push(`${id} ${row.state}`); continue; }
  ok(`3 ${id} done says where`, row.where.length > 0);
  const tokens = tokensOf(row.proof);
  ok(`4 ${id} done names a proof`, tokens.length > 0, `"${row.proof}"`);
  for (const t of tokens) ok(`3 ${id} proof ${t} exists`, proofExists(t));
}

console.log(`ledger: ${rows.size} rows of ${wanted.size} — done ${count.done}, partly ${count.partly}, open ${count.open}`);
if (process.argv.includes('--open')) for (const r of notDone) console.log(`  ${r}`);
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
