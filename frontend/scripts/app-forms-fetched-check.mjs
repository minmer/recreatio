/**
 * A PIECE OF THE BREVIARY READ FROM A WEBSITE (`src/app/library/forms/fetched.ts`, `hourRuns.ts`), without a browser; every website and word invented:
 *   1. which psalms an hour prays, also where the words of one are missing; what is not known is said to be not known;
 *   2. which piece of the website belongs to which place, and where nobody can say;
 *   3. one question for all places of an hour; the words are gone with the last of them;
 *   4. why there is only the link;
 *   5. nothing that stores, exports, prints, shows to a room or hands to the assistant knows of the fetched words.
 *
 *   node scripts/app-forms-fetched-check.mjs
 */
import { useLocale } from './i18n-node.mjs';
await useLocale('en');
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const out = await mkdtemp(join(tmpdir(), 'app-forms-fetched-')), app = fileURLToPath(new URL('../src/app/', import.meta.url)).replace(/\\/g, '/');
await writeFile(join(out, 'in.ts'), ['forms/fetched', 'forms/hourRuns', 'fetch/office', 'fetch/template'].map((f) => `export * from '${app}library/${f}';`).join('\n'));
await build({ entryPoints: [join(out, 'in.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(out, 'out.mjs'), logLevel: 'error', loader: { '.json': 'json' } });
const m = await import(pathToFileURL(join(out, 'out.mjs')).href);
await rm(out, { recursive: true, force: true });
let passed = 0;
const eq = (label, a, b = true) => { assert.deepEqual(JSON.parse(JSON.stringify(a ?? null)), b, label); passed += 1; console.log(`ok   ${label}`); };

/* -- 1 -- */
const work = (id, work_type, hebrew) => ({ entity_type: 'canonical_work', id, work_type, ...(hebrew === undefined ? {} : { numbering_systems: { hebrew } }) }), text = (id, resource_type, work_id) => ({ entity_type: 'text_resource', id, resource_type, work_id });
const index = new Map([work('w23', 'psalm', 23), work('w113', 'psalm', '113'), work('wx', 'psalm'), work('wc', 'canticle'), text('p23', 'psalm', 'w23'), text('px', 'psalm', 'wx'), text('c', 'canticle', 'wc'), text('h', 'hymn'), { entity_type: 'passage_definition', id: 'part', work_id: 'w113' }].map((e) => [e.id, e]));
const slot = (name, resourceId, more = {}) => ({ name, required: true, status: 'ready', ...(resourceId === undefined ? {} : { resourceId }), ...more });
const psalms = (...slots) => m.psalmsOf(slots, index);
eq('psalms in their order, a canticle and a hymn are none', psalms(slot('hymn', 'h'), slot('psalmody.1', 'p23'), slot('psalmody.2', 'c'), slot('psalmody.3', 'part')), [23, 113]);
eq('a psalm without its words still has its number', psalms(slot('psalmody.1', 'part', { status: 'missing' })), [113]);
eq('a place for a psalm where nothing is named: not known', psalms(slot('psalmody.1', 'p23'), slot('psalmody.2', undefined, { status: 'missing' })), null);
eq('a name that leads nowhere: not known', psalms(slot('psalmody.1', 'nobody', { status: 'missing' })), null);
eq('a psalm without a number: not known', psalms(slot('psalmody.1', 'px')), null);
eq('left out, or free to be missing: not counted', psalms(slot('psalmody.1', 'p23'), slot('psalmody.2', undefined, { status: 'omitted' }), slot('psalmody.3', undefined, { status: 'missing', required: false })), [23]);

/* -- 2 -- */
const places = ['opening', 'hymn', 'psalmody.1', 'psalmody.2', 'reading', 'gospel_canticle', 'prayer'];
const parts = [{ name: 'hymn', lines: ['a'] }, { name: 'psalmody', lines: ['ant'] }, { name: 'psalmody', psalm: 'Psalm 23', lines: ['b'] }, { name: 'psalmody', psalm: 'Psalm 113', lines: ['c'] }, { name: 'reading', lines: ['d'] }, { name: 'canticle', psalm: 'Pieśń (1)', lines: ['e'] }];
const at = (place, all = places, there = parts) => m.piecesFor(place, all, there).map((p) => p.lines[0]);
eq('each piece to its place', [at('hymn'), at('psalmody.1'), at('psalmody.2'), at('reading'), at('gospel_canticle')], [['a'], ['b'], ['c'], ['d'], ['e']]);
eq('what the website does not mark: nothing', [at('opening'), at('prayer')], [[], []]);
eq('another number of psalms and canticles: nobody guesses which', [at('psalmody.1', ['psalmody.1', 'psalmody.2', 'psalmody.3']), at('psalmody.1', ['psalmody.1'])], [[], []]);
eq('one reading there, two here: nobody guesses', [at('reading.1', ['reading.1', 'reading.2']), at('reading.1', ['reading.1'])], [[], ['d']]);

/* -- 3 -- */
{
  const hold = {}, run = m.runOf(hold, 'x'), a = {}, b = {};
  let asked = 0, stopped = false, give;
  const ask = (signal) => { asked += 1; signal.addEventListener('abort', () => { stopped = true; }); return new Promise((r) => { give = r; }); };
  eq('nothing is asked by itself', [run.now(), asked], ['none', 0]);
  run.show(a, ask); run.show(b, ask);
  eq('two places, one question', [asked, run.now(), m.runOf(hold, 'x') === run, m.runOf({}, 'x') === run], [1, 'coming', true, false]);
  give({ ok: true, parts, link: 'l' }); await 0; await 0;
  run.close(a); eq('one closed: the other still has it', run.now().ok);
  run.close(b); eq('the last one closed: gone', [run.now(), stopped], ['none', true]);
  run.show(a, ask); const late = give; run.close(a); late({ ok: true, parts, link: 'l' }); await 0; await 0;
  eq('an answer that comes after leaving is dropped', run.now(), 'none');
  run.show(a, ask); give({ ok: false, link: 'l', why: 'net' }); await 0; await 0; const before = asked; run.show(b, ask); eq('no answer: another place does not ask again by itself', asked, before);
  run.show(b, ask, true); eq('… only when somebody asks again', asked, before + 1); run.close(a); run.close(b);
}

/* -- 4 -- */
{
  const list = JSON.parse(await readFile(new URL('./fixtures/fetch-sources.json', import.meta.url), 'utf8')).good, T = m.readTemplate(list.find((x) => x.key === 'hours')).template, day = { me: true, date: '2026-12-31', hour: 'lauds', today: '2026-12-31' };
  const page = (o = {}) => new TextEncoder().encode(`<html><body><b class="day">${o.day ?? '31.12.2026'}</b><a name="hymn"></a><div>Zmyslona piesn</div><a name="psalm"></a><div>Psalm 23</div><div>Zmyslony wers</div></body></html>`), wire = (o) => async () => ({ status: o?.status ?? 200, type: 'text/html', bytes: page(o) });
  const why = async (o, form, ask = day) => { const r = await m.fetchOffice(T, ask, { psalms: form }, typeof o === 'function' ? o : wire(o)); return r.ok ? 'ok' : r.why; };
  eq('the same psalms: the text; else why not', [await why({}, [23]), await why({}, [24]), await why({ day: '30.12.2026' }, [23]), await why({ status: 404 }, [23]), await why(async () => 'net', [23]), await why({}, [23], { ...day, date: '2026-10-01' })], ['ok', 'psalms', 'page', 'page', 'net', 'closed']);
}

/* -- 5 -- */
{
  const code = async (f) => (await readFile(join(app, f), 'utf8')).replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, ''), all = (await readdir(app, { recursive: true })).map((f) => f.replaceAll('\\', '/')).filter((f) => /\.tsx?$/.test(f));
  const who = async (what) => { const hits = []; for (const f of all) if (what.test(await code(f))) hits.push(f); return hits.sort(); };
  eq('one component reads an hour from a website', (await who(/\bfetchOffice\(/)).filter((f) => f !== 'library/fetch/office.ts'), ['library/forms/OfficeFetch.tsx']);
  eq('… it is put into the new breviary and nowhere else', [await who(/OfficeFetch'/), await who(/hourRuns'/), await who(/fetcherHere\(\)|setFetcher\(/)], [['library/forms/BreviaryPage.tsx'], ['library/forms/OfficeFetch.tsx'], ['library/forms/BreviaryPage.tsx', 'library/forms/HourView.tsx']]);
  const own = (await code('library/forms/OfficeFetch.tsx')) + (await code('library/forms/hourRuns.ts')) + (await code('library/forms/fetched.ts'));
  eq('… and neither it nor what it uses writes, copies or sends', /localStorage|sessionStorage|indexedDB|caches\.|\.save\w*\(|clipboard|sendBeacon|console\.|innerHTML|history\.|saveAll|commitImport|\bcall\(/.test(own), false);
  eq('the form gets nothing back', /onFetched|onText|setPart|FormPart/.test(own), false);
}
console.log(`${passed} passed`);
