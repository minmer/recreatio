/**
 * FORGET ON LEAVING (core/leaving.ts). What a module keeps of an account in memory says how it is forgotten; signing out and a
 * change of account call that. Here: every module-level memory in the folders below is either named in its module's
 * `forgetOnLeaving(…)` or listed here with the reason why it stays — and three filled ones are found empty afterwards.
 */
import { useLocale } from './i18n-node.mjs';
import { build } from 'esbuild';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replaceAll('\\', '/');
const FOLDERS = ['people', 'registry', 'phone', 'calendar', 'bookings', 'masses', 'chat', 'forms', 'areas', 'roles', 'communities', 'reports',
  'links', 'groupspace', 'notify', 'workspace', 'importPage', 'cogita/notes', 'orbis/store', 'orbis/transfer', 'library', 'cantorium/models'];

/** `file: names` that stay, with the reason. */
const STAYS = [
  ['areas/areaJsonText.ts', 'bare', 'descriptions of the format, no data'],
  ['calendar/flow/liturgy.ts', 'easterCache infoCache', 'dates of the church year, the same for everybody'],
  ['chat/backStep.ts', 'steps closers made owed going waiting listening', 'the browser\'s way back, no content'],
  ['chat/mediaPlayer.ts', 'audio snapshot', 'the one player; stop() empties what it plays'],
  ['forms/useFormOffice.tsx', 'lastTab', 'which tab was open'],
  ['masses/MassOffice.tsx', 'lastTab', 'which tab was open'],
  ['masses/MassParts.tsx', 'kept', 'the public list of services'],
  ['links/linkKeep.ts', 'generation fresh', 'the link itself, held in this browser: it goes on without an account'],
  ['notify/notify.ts', 'timer running lowBattery pushActive handing toastCount', 'the state of this device\'s polling, no content'],
  ['notify/notify.ts', 'store snapshot told richWho', 'emptied: the digest goes, the settings are the device\'s'],
  ['phone/SmsApp.tsx', 'threadsSeen pagesSeen', 'the phone\'s own messages, shown without an account too'],
  ['phone/smsItems.tsx', 'parts', 'pictures of the phone\'s own messages'],
  ['phone/smsDrafts.ts', 'drafts read', 'messages being written on this phone'],
  ['phone/smsChat.tsx', 'placesHere placesRead', 'where one was in a conversation of this phone'],
  ['phone/reading.tsx', 'held', 'whether reading is held, no content'],
  ['phone/listPlace.ts', 'places', 'scroll positions'],
  ['phone/unsent.ts', 'underWay', 'ids of messages on their way right now'],
  ['phone/phoneJobs.ts', 'archiving archiveTried writing reading sending started handOver', 'jobs of this device that are running; they end by themselves'],
  ['phone/shareQueue.ts', 'nextKey watchers guarded', 'counters'],
  ['library/barcode.ts', 'native canvas', 'the camera reader of this device'],
  ['library/keptRows.ts', 'line', 'the order of writes under way'],
  ['library/library.ts', 'knownLibraries pickKnown', 'a function, and whether the service knows a route'],
  ['library/libraryStore.ts', 'forgottenEpoch', 'a counter that goes up when the stores are forgotten'],
  ['library/liturgy/show/ShowScreen.tsx', 'ruler widths', 'measured widths of letters'],
  ['library/liturgy/show/together.ts', 'kept fresh', 'the leading of a session, held by its link in this tab'],
  ['cantorium/models/fetching.ts', 'phoneNow buildNow watching running snapshot inflight account', 'public model files and this device; the account\'s source goes in studioModels'],
  ['cantorium/models/loader.ts', 'persistAsked', 'asked once on this device'],
  ['cantorium/models/fftMixed.ts', 'plans', 'numbers'],
  ['cantorium/models/nsfHifigan.ts', 'bankCache', 'numbers of the model'],
  ['cantorium/models/ort.worker.ts', 'ortNow build gpu threads sessions providers', 'the models running on this device'],
  ['cantorium/models/ortClient.ts', 'worker nextId waiting unsubscribe prepared', 'the worker of the models'],
  ['cogita/notes/notesSource.ts', 'source tick', 'which way the notes are read, and a counter'],
  ['cogita/notes/personNotes.ts', 'queue', 'the order of writes under way'],
  ['orbis/store/features.ts', 'known', 'what the service can do'],
  ['orbis/store/files.ts', 'batchKnown', 'what the service can do'],
  ['orbis/transfer/memory.ts', 'turn', 'the order of writes under way'],
  ['groupspace/entry/model.ts', 'asked', 'what the service can do'],
  ['library/fetch/device.ts', 'here', 'a setting of this device'],
  ['library/fetch/html.ts', 'closers', 'patterns for the names of tags'],
  ['library/fetch/recognise.ts', 'shapes', 'patterns for the ways of writing a place'],
  ['library/forms/fetchSlot.ts', 'fetcher', 'a function the part that fetches registers'],
  ['library/forms/rightsSlot.ts', 'asked', 'a function the rights register'],
  ['library/passage/see.ts', 'asked', 'a function the rights register'],
  ['library/versions/rightsSlot.ts', 'asked', 'a function the rights register'],
  ['library/rights/service.ts', 'served', 'what the service can do'],
  ['people/peopleList.ts', 'linesSource', 'a function the phone part registers'],
  ['people/sections.ts', 'person group', 'the sections the code registers'],
  ['people/things.ts', 'sources', 'the sources the code registers'],
  ['people/traces.ts', 'sources', 'the sources the code registers']
];

async function files(dir) {
  const out = [];
  for (const e of await readdir(join(app, dir), { withFileTypes: true })) {
    if (e.isDirectory()) out.push(...await files(`${dir}/${e.name}`));
    else if (/\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts')) out.push(`${dir}/${e.name}`);
  }
  return out;
}

/* A memory: a module-level `let`, or a `const` that starts empty and is filled later. CONSTANT_NAMES and subscribers are not. */
function memories(source) {
  const found = [];
  for (const line of source.split(/\r?\n/)) {
    let m = line.match(/^(?:export )?let (\w+)/);
    if (!m) {
      m = line.match(/^(?:export )?const (\w+)\s*(?::[^=]*(?:=>[^=]*)?)?=\s*(.*)$/);
      if (!m || !/^(new (Map|Set)(<.*>)?\(\)|\[\];|\{\};|\{ ?\w+: ?(null|new |\[\]|undefined|0|false|''))/.test(m[2])) continue;
    }
    if (!/^[A-Z][A-Z0-9_]*$/.test(m[1]) && !/(listeners|Listeners|^heard)$/.test(m[1])) found.push(m[1]);
  }
  return found;
}

let done = 0, failed = 0;
const check = (name, got, want) => {
  done += 1;
  if (JSON.stringify(got) === JSON.stringify(want)) console.log(`ok   ${name}`);
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

const open = [], unused = new Set(STAYS.flatMap(([file, names]) => names.split(' ').map((n) => `${file}:${n}`)));
let count = 0;
for (const folder of FOLDERS) {
  for (const file of await files(folder)) {
    const source = await readFile(join(app, file), 'utf8');
    const block = [...source.matchAll(/^forgetOnLeaving\(\(\) => \{([\s\S]*?)^\}\);/gm)].map((m) => m[1]).join('\n');
    for (const name of memories(source)) {
      count += 1;
      const stays = unused.delete(`${file}:${name}`);
      if (!stays && !new RegExp(`\\b${name}\\b`).test(block)) open.push(`${file}: ${name}`);
    }
  }
}
check(`all ${count} memories are forgotten on leaving or stay for a reason`, open, []);
check('the list of what stays names nothing that is gone', [...unused], []);

const appText = await readFile(join(app, 'App.tsx'), 'utf8');
check('signing out and a change of account both forget', (appText.match(/forgetHeld\(\)/g) ?? []).length >= 2, true);
check('a tab that loses the key to another tab forgets too', (await readFile(join(app, 'core/session.ts'), 'utf8')).includes('held = null; forgetHeld();'), true);

/* Filled, left, empty. */
await useLocale('en');
const work = await mkdtemp(join(tmpdir(), 'app-leaving-'));
await writeFile(join(work, 'entry.ts'), `
export { forgetHeld } from '${app}core/leaving';
export { holdDocument, heldNow } from '${app}importPage/held';
export { noteStuck, stuckNow } from '${app}notify/waitingKeys';
export { openGroup, sheetNow } from '${app}people/personStore';
`);
await build({
  entryPoints: [join(work, 'entry.ts')], bundle: true, format: 'esm', platform: 'node', outfile: join(work, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(work, 'entry.mjs')).href);
m.holdDocument({ id: 'tasks', format: 'recreatio/tasks', value: {}, text: '{}' });
m.noteStuck({ key: 'role:f', name: 'Choir', people: 1, why: 'noRole', href: '#/x', areaId: null });
m.openGroup('a1', 'Choir');
check('filled', [m.heldNow() !== null, m.stuckNow().length, m.sheetNow().open !== null], [true, 1, true]);
m.forgetHeld();
check('empty after leaving', [m.heldNow(), m.stuckNow().length, m.sheetNow().open], [null, 0, null]);

await rm(work, { recursive: true, force: true });
console.log(`leaving: ${done - failed}/${done} ok`);
process.exit(failed === 0 ? 0 : 1);
