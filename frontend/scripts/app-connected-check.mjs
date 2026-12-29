/**
 * The parts are connected (documentation/recreatio/THINGS.md, section 7): where the alerts lead, what is said about people
 * waiting for a key, the account's entries, and that every import format whose view promises an open field has one.
 */
import { useLocale, readLang } from './i18n-node.mjs';
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

await useLocale('en');
const app = fileURLToPath(new URL('../src/app/', import.meta.url)).replaceAll('\\', '/');
const work = await mkdtemp(join(tmpdir(), 'app-connected-'));
const entry = join(work, 'entry.ts');
await writeFile(entry, `
export * from '${app}workspace/alerts';
export * from '${app}notify/waitingKeys';
export { learnPath } from '${app}notify/notify';
export { ACCOUNT_ENTRIES, TOOLS } from '${app}shell/accountEntries';
export * from '${app}shell/places';
`);
await build({
  entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: join(work, 'entry.mjs'),
  define: { 'import.meta.env': JSON.stringify({ DEV: false, VITE_APP_API: '' }) }, loader: { '.css': 'empty' }, logLevel: 'error'
});
globalThis.BroadcastChannel = undefined;
const m = await import(pathToFileURL(join(work, 'entry.mjs')).href);

let done = 0, failed = 0;
const check = (name, got, want) => {
  done += 1;
  if (JSON.stringify(got) === JSON.stringify(want)) console.log(`ok   ${name}`);
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const source = (file) => readFile(join(app, file), 'utf8');

/* Alerts lead to the exact thing. */
const digest = {
  records: { list: [{ calendarId: 'cal1', areaId: 'a1', count: 2, title: 'Masses' }] },
  learn: { count: 3, list: [{ libraryId: 'base1', count: 3 }] },
  chats: { list: [] }, registrations: { list: [] }
};
const only = (kind) => ({ order: [kind], off: [] });
const items = (kind, scope = null) => m.alertItems(digest, [], only(kind), scope);
check('records lead to the waiting day of their calendar', items('records').map((one) => one.href), ['#/workspace/calendar/zapisy/cal1']);
check('one base to learn: straight into it', items('learn').map((one) => one.href), ['#/workspace/learn/base1/nauka']);
check('several bases: the overview', m.learnPath([{ libraryId: 'a' }, { libraryId: 'b' }]), '#/workspace/learn');

/* Who waits for a key. */
check('nobody waits: nothing is said', items('keys'), []);
m.noteStuck({ key: 'role:f1', name: 'Choir', people: 2, why: 'noRole', href: '#/x', areaId: 'a1' });
m.noteStuck({ key: 'chat:c1', name: 'Youth', people: null, why: 'failed', message: 'offline', href: '#/y', areaId: 'a2' });
const keys = items('keys');
check('a line per place, with the number where known', keys.map((one) => [one.label, one.count]), [['2 people wait to be let in: Choir', 2], ['People wait to be let in: Youth', null]]);
check('each line gives the reason', keys.every((one) => one.detail.length > 10), true);
check('a group scope keeps its own places only', items('keys', new Set(['a1'])).length, 1);
m.keepStuck('role:', []);
check('nobody waits any more: the line goes', items('keys').length, 1);
m.clearStuck('chat:c1');
check('after a hand-over nothing is left', items('keys'), []);
check('keys are not counted at the bell', m.ALERT_KINDS.find((one) => one.kind === 'keys').counts, false);
check('saved settings from before get the new kind', m.readAlerts(JSON.stringify({ order: ['forms'], off: [] })).order.includes('keys'), true);

/* One place for views that belong together: only what the person has, no choice of one. */
const none = { phone: false, bookings: false, masses: false, registry: false };
check('tasks are everybody\'s', m.choicesOf('calendar', none), ['calendar', 'tasks']);
check('bookings and services only for who has them', m.choicesOf('tasks', { ...none, bookings: true, masses: true }), ['calendar', 'tasks', 'bookings', 'masses']);
check('one choice is no choice', [m.choicesOf('people', none), m.choicesOf('chat', none)], [[], []]);
check('people: phone and register', m.choicesOf('registry', { ...none, phone: true, registry: true }), ['people', 'contacts', 'registry']);
check('where one stands is always among the choices', m.choicesOf('registry', none), ['people', 'registry']);
check('the choice stands on first screens only', [m.atRoot('calendar', ['2027-01-03']), m.atRoot('tasks', ['nowy']), m.atRoot('chat', ['abc']), m.atRoot('people', ['abc']), m.atRoot('registry', ['area'])], [true, true, false, false, true]);
check('search lists the places in the menu\'s order', m.ordered(['roles', 'sms', 'account', 'calendar', 'registry', 'people']), ['calendar', 'sms', 'people', 'registry', 'roles', 'account']);
const frameText = await source('shell/WorkspaceFrame.tsx');
check('the frame draws the choice under the head', frameText.includes('<PlaceSwitch '), true);
check('SMS stays in the menu and the bar, bookings in the parish block', ['sms', 'bookings'].map((v) => frameText.includes(`entry('${v}'`)), [true, true]);
for (const view of ['tasks', 'contacts', 'registry']) check(`the menu has no entry of its own for ${view}`, frameText.includes(`entry('${view}'`), false);
check('reports are reached from "More tools"', (await source('account/MoreTools.tsx')).includes("viewPath('sprawy')"), true);

/* Asking to be let in waits in the same list, and leads to the entrance where one lets in. */
digest.registrations = { count: 1, list: [{ moduleId: 'ask1', name: 'Requests', count: 1, areaId: 'a1', ask: true }] };
check('a request to a group leads to its entrance', items('forms').map((one) => [one.href, one.detail]), [['#/moje/a1', '1 asks to be let in']]);
digest.registrations = { list: [] };

/* One list of account entries, in every language; lamps and transfer live under "More tools". */
const dicts = { en: await readLang('en'), de: await readLang('de'), pl: await readLang('pl') };
const word = (lang, key) => key.split('.').reduce((at, part) => at?.[part], dicts[lang]);
for (const lang of ['en', 'de', 'pl']) check(`account entries have words (${lang})`, m.ACCOUNT_ENTRIES.filter((e) => typeof word(lang, e.label) !== 'string').map((e) => e.label), []);
check('"More tools" closes the list', m.ACCOUNT_ENTRIES.at(-1).id, 'tools');
for (const file of ['shell/WorkspaceFrame.tsx', 'shell/PhoneBar.tsx', 'account/Account.tsx']) check(`${file} draws that list`, (await source(file)).includes('ACCOUNT_ENTRIES'), true);

/* The new menu: at most ten at first sight, no name twice. */
const create = dicts.en.connected.create;
for (const lang of ['en', 'de', 'pl']) {
  const names = Object.entries(dicts[lang].connected.create).filter(([k]) => !k.startsWith('head')).map(([, v]) => v);
  check(`no two "New" entries share a name (${lang})`, names.length - new Set(names).size, 0);
}
check('"New" knows appointment, task, page, conversation', ['appointment', 'task', 'conversation'].every((k) => typeof create[k] === 'string'), true);
check('the calendar takes "nowy"', (await source('calendar/CalendarApp.tsx')).includes("trail[0] === 'nowy'"), true);
check('the tasks take "nowy" and a task', /open === 'nowy'/.test(await source('calendar/TasksView.tsx')), true);

/* An import that only points to a view opens that view's field. */
const takes = {
  calendar: 'calendar/CalendarApp.tsx', 'calendar-scheme': 'calendar/CalendarDocsSection.tsx', 'calendar-plan': 'calendar/CalendarDocsSection.tsx',
  tasks: 'calendar/TasksView.tsx', masses: 'masses/MassOffice.tsx', bookings: 'bookings/Reservations.tsx', registry: 'registry/Kartoteka.tsx',
  contacts: 'phone/ContactsApp.tsx', roles: 'roles/RoleGraph.tsx', chat: 'chat/ChatRoom.tsx', lamps: 'lamps/LampsApp.tsx',
  'form-entries': 'forms/FormOffice.tsx', 'collection-set': 'library/CollectionSetImport.tsx'
};
for (const [format, file] of Object.entries(takes)) check(`${format}: ${file} opens its field`, new RegExp(`held\\??\\.id [=!]== '${format}'`).test(await source(file)), true);

/* Archiving says so; the group window and its companions are reachable from an appointment. */
check('a task is archived, and the button says so', (await source('calendar/TaskDialog.tsx')).includes("t('calendarApp.taskDialog.archive')"), true);
check('appointment details and editor show what goes with it', (await Promise.all(['calendar/EventDetails.tsx', 'calendar/EventEditor.tsx'].map(source))).every((s) => s.includes('<EventLinks ')), true);

await rm(work, { recursive: true, force: true });
console.log(`connected: ${done - failed}/${done} ok`);
process.exit(failed === 0 ? 0 : 1);
