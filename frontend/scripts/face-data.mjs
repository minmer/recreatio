/**
 * INVENTED PARISH CONTENT for the pictures of the look (documentation/recreatio), made through the app's own modules in
 * a headless browser against the LOCAL service and its LocalDB test database. Every step is done once and remembered
 * in <folder>/ids.json; what is there is skipped. All names, places and people are made up.
 *
 *   node scripts/face-data.mjs [step…]      without steps: all, in order (longer than two minutes: in the background)
 *
 * Environment: FACE_DIR (ids.json, browser files), ORBIS_APP (default ../../recreatio-base/frontend), ORBIS_SITE_PORT
 * (default 5210). The service must already run (see orbis-drive.mjs). One address is seeded in the LOCAL database by sqlcmd.
 */
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const FACE = resolve(process.env.FACE_DIR ?? 'C:/Users/AKM.LAPTOP-AKM/AppData/Local/Temp/claude/s/147349959165/scratchpad/face');
export const IDS = join(FACE, 'ids.json');
mkdirSync(join(FACE, 'tmp'), { recursive: true });
process.env.TMP = process.env.TEMP = join(FACE, 'tmp');
process.env.ORBIS_APP ??= resolve(HERE, '../../../recreatio-base/frontend');
process.env.ORBIS_SITE_PORT ??= '5210';
process.env.ORBIS_SCRATCH = join(FACE, 'site');
const SAMPLE = resolve(HERE, '../../templates/orbis/sample');

const d = await import('./orbis-drive.mjs');
const ids = existsSync(IDS) ? JSON.parse(readFileSync(IDS, 'utf8')) : {};
ids.done ??= {};
const save = () => writeFileSync(IDS, JSON.stringify(ids, null, 2));

/** One dev server for the whole run (the harness finds it and keeps using it over browser restarts). */
export async function serveSite(app, port, cacheDir) {
  process.env.VITE_APP_API_ORIGIN = process.env.ORBIS_API ?? 'http://localhost:50981';
  delete process.env.VITE_APP_API;
  const vite = await import(pathToFileURL(join(app, 'node_modules/vite/dist/node/index.js')).href);
  const was = process.cwd();
  process.chdir(app);
  const server = await vite.createServer({ root: app, configFile: join(app, 'vite.config.ts'), cacheDir, logLevel: 'error', server: { port, strictPort: true, hmr: false, host: 'localhost' } });
  await server.listen();
  process.chdir(was);
  const target = server.config.server.proxy?.['/api']?.target;
  if (target === undefined || !['localhost', '127.0.0.1', '[::1]'].includes(new URL(target).hostname)) { await server.close(); throw new Error('Refused: the website would talk to ' + target); }
  await fetch('http://localhost:' + port).catch(() => {});
  return server;
}

/* -- In the page ------------------------------------------------------------------------------------------------------ */

/** Runs `body` (source of an async function body) in the page with M(path) = module of the app, ids, arg. */
const inPage = async (body, arg = null) => {
  const out = await d.evaluate(`(async () => {
    const M = (p) => import('/src/app/' + p);
    const ids = ${JSON.stringify(ids)};
    const arg = ${JSON.stringify(arg)};
    const session = await M('core/session.ts');
    const who = await session.whoIsThere();
    const mine = async () => {
      const ro = await M('core/ringOf.ts'); ro.forgetKeys();
      const held = await ro.keysFor(who);
      const person = held.graph.roles.find((r) => r.kind === 'person' && held.ring.maySign(r.id));
      return { ring: held.ring, person, graph: held.graph };
    };
    const newId = (await M('core/ids.ts')).newId;
    ${body}
  })()`);
  return out;
};

const PEOPLE = {
  priest: 'ks. Marcin Wierzbowski',
  animator: 'Ola Turniak',
  candidate: 'Kuba Halny'
};

async function register(role) {
  ids.accounts ??= {};
  if (ids.accounts[role] !== undefined) return;
  const account = { login: `face-${role}-${randomBytes(3).toString('hex')}`, password: randomBytes(12).toString('base64url'), person: PEOPLE[role] };
  await d.start({ lang: 'pl' });
  await d.open('#/workspace');
  await d.waitFor(`document.querySelector('.wk-signin .wk-swap .wk-link-btn')`);
  await d.click('.wk-signin .wk-swap .wk-link-btn');
  await d.type('input[autocomplete="username"]', account.login);
  await d.type('input[autocomplete="new-password"]', account.password);
  await d.type('input[autocomplete="nickname"]', account.person);
  await d.click('.wk-signin-go');
  await d.waitFor(`document.querySelector('.wk-app')`, 100000);
  await d.settle(1500);
  ids.accounts[role] = account; save();
  await d.stop();
}

/** A fresh browser signed in as this person (or a visitor). */
let current = null;
async function as(role) {
  if (current === role) return;
  if (current !== null) await d.stop();
  await d.start({ lang: 'pl', orbis: true });
  if (role === 'visitor') await d.open('#/');
  else { await d.signIn(ids.accounts[role]); await d.settle(1200); }
  current = role;
}

/* -- Days -------------------------------------------------------------------------------------------------------------- */

const ev = (title, date, time, minutes, more = {}) => ({
  title, date, time, minutes, location: '', notes: '', allDay: false, repeat: 'none', every: 1, weekdays: 0, until: null, count: null, ...more
});
const weekly = (days) => ({ repeat: 'weekly', weekdays: days.reduce((s, n) => s | (1 << n), 0), until: '2027-01-24' });

const EVENTS_IN_PAGE = `
  const agenda = await M('calendar/agenda.ts');
  const { ring, person } = await mine();
  const made = [];
  for (const e of arg.events) {
    const { points, ...doc } = e;
    const base = { areaId: arg.areaId, ownerRoleId: person.id, calendarId: arg.calendarId };
    const id = await agenda.saveEvent(ring, { ...doc, ...base });
    made.push(id);
    let position = 1;
    for (const p of points ?? []) await agenda.saveEvent(ring, { ...p, ...base, parentItemId: id, position: position++ });
  }
  return made;
`;

/* -- Steps ------------------------------------------------------------------------------------------------------------- */

const STEPS = {
  async accounts() { for (const role of Object.keys(PEOPLE)) await register(role); },

  async parish() {
    await as('priest');
    ids.parish = await inPage(`
      const area = await M('areas/area.ts'), ctl = await M('areas/controllers.ts'), prof = await M('areas/profile.ts');
      const { ring, person } = await mine();
      const made = await area.createArea(ring, person, 'Parafia św. Jadwigi w Jaworzynie Górskiej');
      const again = (await mine()).ring;
      await ctl.createController(again, { homeAreaId: made.areaId, signerRoleId: person.id, authorityConfirmed: true,
        fields: { name: 'Parafia św. Jadwigi w Jaworzynie Górskiej', address: 'ul. Pod Gronikiem 4, 34-699 Jaworzyna Górska', email: 'kancelaria@jaworzyna.example', phone: '+48 18 000 00 00', dpoName: '', dpoContact: '', authority: 'kiod' } });
      /* Public only once somebody answers for the data (the service refuses before). */
      await area.setPublicLevel(made.areaId, 'read', made.key);
      await prof.saveProfile(made.areaId, { kind: 'organisation', publishAreaId: made.areaId,
        card: await prof.sealCard((await mine()).ring, made.areaId, made.areaId, { title: 'Parafia św. Jadwigi', lead: 'Jaworzyna Górska — kościół pod Gronikiem' }) });
      return { areaId: made.areaId, personId: person.id };
    `);
  },

  async address() {
    await as('priest');
    ids.page ??= { path: 'parafia-jaworzyna', code: randomBytes(9).toString('hex') }; save();
    const hash = createHash('sha256').update(ids.page.code, 'utf8').digest('hex');
    execFileSync('sqlcmd', ['-S', `(localdb)\\${process.env.ORBIS_SQL ?? 'rcorbis'}`, '-d', process.env.ORBIS_DB ?? 'rc_orbis', '-b', '-I', '-Q',
      `IF NOT EXISTS (SELECT 1 FROM app.slug WHERE path = N'${ids.page.path}') INSERT INTO app.slug (id, path, claim_code_sha256, created_at) VALUES (NEWID(), N'${ids.page.path}', 0x${hash}, SYSDATETIMEOFFSET());`], { stdio: 'pipe' });
    await inPage(`
      const desk = await M('workspace/desk.ts'), ctl = await M('areas/controllers.ts');
      await desk.claimSlug(ids.page.path, ids.page.code, ids.parish.personId);
      await ctl.setPageController(ids.page.path, ids.parish.areaId);
      return true;
    `);
  },

  async calendars() {
    await as('priest');
    ids.calendars = await inPage(`
      const cal = await M('calendar/calendar.ts');
      const main = await cal.createCalendar({ areaId: ids.parish.areaId, title: 'Życie parafii', timeZone: 'Europe/Warsaw' });
      const mass = await cal.addCalendar(ids.parish.areaId, 'Msze święte', { itemKind: 'mass', durationMinutes: 45 });
      return { main: main.calendarId, mass: mass.calendarId };
    `);
  },

  async masses() {
    await as('priest');
    const church = { location: 'Kościół parafialny' };
    await inPage(EVENTS_IN_PAGE, { areaId: ids.parish.areaId, calendarId: ids.calendars.mass, events: [
      ev('Msza święta', '2027-01-03', '07:30', 45, { ...church, ...weekly([6]) }),
      ev('Msza święta z udziałem dzieci', '2027-01-03', '09:30', 60, { ...church, ...weekly([6]) }),
      ev('Suma', '2027-01-03', '11:30', 60, { ...church, ...weekly([6]) }),
      ev('Msza wieczorna', '2027-01-03', '18:00', 45, { ...church, ...weekly([6]) }),
      ev('Msza święta', '2026-12-28', '07:00', 30, { ...church, ...weekly([0, 1, 2, 3, 4, 5]) }),
      ev('Msza święta', '2026-12-28', '18:00', 45, { ...church, ...weekly([0, 2, 4]) }),
      ev('Msza w kaplicy na Polanie', '2027-01-02', '17:00', 45, { location: 'Kaplica na Polanie Cichej', ...weekly([5]) })
    ] });
  },

  async meetings() {
    await as('priest');
    const room = { location: 'Salka pod plebanią' };
    await inPage(EVENTS_IN_PAGE, { areaId: ids.parish.areaId, calendarId: ids.calendars.main, events: [
      ev('Kancelaria parafialna', '2026-12-29', '16:00', 90, { location: 'Plebania', ...weekly([1, 3]) }),
      ev('Próba scholi', '2026-12-31', '17:00', 60, { ...room, ...weekly([3]) }),
      ev('Spotkanie kandydatów do bierzmowania', '2027-01-08', '19:00', 90, { ...room, ...weekly([4]) }),
      ev('Krąg Oazy', '2026-12-30', '18:45', 90, { ...room, ...weekly([2]) }),
      ev('Rada parafialna', '2027-01-12', '19:00', 90, { location: 'Plebania' }),
      ev('Orszak Trzech Króli', '2027-01-06', '12:30', 120, { location: 'Spod remizy do kościoła' }),
      ev('Spotkanie rodziców przed bierzmowaniem', '2027-01-20', '19:00', 60, room),
      ev('Rekolekcje w górach (wyjazd kandydatów)', '2027-01-15', '17:00', 2760, { location: 'Dom rekolekcyjny na Jaworzu' })
    ] });
  },

  async events() {
    await as('priest');
    const retreatPoints = [
      ev('Zbiórka i wyjazd spod kościoła', '2027-01-15', '17:00', 60),
      ev('Kolacja i zawiązanie wspólnoty', '2027-01-15', '19:00', 90),
      ev('Modlitwa wieczorna przy świecy', '2027-01-15', '21:00', 30),
      ev('Jutrznia i śniadanie', '2027-01-16', '08:00', 90),
      ev('Konferencja: Kim jest dla mnie Duch Święty?', '2027-01-16', '10:00', 60),
      ev('Wyjście na Polanę Cichą', '2027-01-16', '11:30', 180, { notes: 'Ciepłe buty i czapka.' }),
      ev('Praca w małych grupach', '2027-01-16', '16:00', 90),
      ev('Adoracja i spowiedź', '2027-01-16', '19:30', 90),
      ev('Msza święta na zakończenie', '2027-01-17', '10:00', 60),
      ev('Obiad i powrót', '2027-01-17', '12:00', 120)
    ];
    const list = [
      { key: 'retreat', name: 'Rekolekcje dla bierzmowanych', lead: 'Trzy dni ciszy, gór i rozmów — dom na Jaworzu.', category: 'rekolekcje',
        event: ev('Rekolekcje dla bierzmowanych', '2027-01-15', '17:00', 2760, { location: 'Dom rekolekcyjny na Jaworzu', notes: 'Weekend przed przyjęciem do grona kandydatów.', points: retreatPoints }) },
      { key: 'carols', name: 'Wieczór kolęd góralskich', lead: 'Śpiewamy razem ze scholą i kapelą z doliny.', category: 'koncert',
        event: ev('Wieczór kolęd góralskich', '2027-01-10', '17:00', 120, { location: 'Kościół parafialny', notes: 'Po koncercie herbata na placu.' }) }
    ];
    ids.events ??= {};
    for (const one of list) {
      if (ids.events[one.key] !== undefined) continue;
      const made = await inPage(`
        const area = await M('areas/area.ts'), cal = await M('calendar/calendar.ts');
        const { ring, person } = await mine();
        const made = await area.createArea(ring, person, arg.name, ids.parish.areaId);
        await area.setPublicLevel(made.areaId, 'read', made.key);
        const c = await cal.createCalendar({ areaId: made.areaId, title: arg.name, timeZone: 'Europe/Warsaw' });
        return { areaId: made.areaId, calendarId: c.calendarId };
      `, one);
      const [itemId] = await inPage(EVENTS_IN_PAGE, { areaId: made.areaId, calendarId: made.calendarId, events: [one.event] });
      await inPage(`
        const prof = await M('areas/profile.ts');
        const { ring } = await mine();
        await prof.saveProfile(arg.areaId, { kind: 'event', publishAreaId: arg.areaId, itemId: arg.itemId, category: arg.category,
          card: await prof.sealCard(ring, arg.areaId, arg.areaId, { title: arg.name, lead: arg.lead }) });
        return true;
      `, { ...made, itemId, name: one.name, lead: one.lead, category: one.category });
      ids.events[one.key] = { ...made, itemId }; save();
    }
  },

  async groups() {
    await as('priest');
    const list = [
      { key: 'confirmation', blueprint: 'confirmation-year', name: 'Bierzmowanie 2027' },
      { key: 'oaza', blueprint: 'weekly-group', name: 'Oaza „Źródło”' },
      { key: 'klass', blueprint: 'class', name: 'Klasa 7a' }
    ];
    ids.groups ??= {};
    for (const one of list) {
      if (ids.groups[one.key] !== undefined) continue;
      ids.groups[one.key] = await inPage(`
        const bps = await (await M('groups/blueprints.ts')).builtInBlueprints();
        let bp = bps.find((b) => b.blueprint.key === arg.blueprint);
        if (bp === undefined) throw new Error('blueprints: ' + bps.map((b) => b.blueprint.key));
        if (arg.key === 'confirmation') {
          bp = structuredClone(bp);
          bp.positions.push({ key: 'parents', name: 'Parents', words: { en: 'Parents', de: 'Eltern', pl: 'Rodzice' }, rights: 'participant', link: { days: 365 } });
          bp.blueprint.positions.push('parents');
        }
        const create = await M('groups/groupCreate.ts');
        const made = await create.createGroup({ who, blueprint: bp, name: arg.name, parentAreaId: ids.parish.areaId, lang: 'pl' });
        const { ring } = await mine();
        const found = await (await M('groups/groupStore.ts')).loadGroupSetup(ring, made.areaId);
        /* A group makes no link by itself: here one for every position, as its leader would with the dialog. */
        const { person } = await mine();
        const access = await M('links/linkAccess.ts'), rules = await M('links/shareRules.ts'), links = {};
        for (const i of made.invites) {
          const link = await access.createLink(ring, person, { label: i.name, roles: [{ roleId: i.roleId, lead: i.leads }], aim: 'moje/' + made.areaId,
            ...rules.termsBody(rules.termsFor({ whom: 'group', level: i.level, most: i.days })) });
          links[i.key] = link.url;
        }
        return { areaId: made.areaId, name: arg.name, links, missing: made.missing, stored: { roles: found.stored.roles, things: found.stored.things } };
      `, one);
      save();
    }
  },

  /* The blueprint leaves the sign-up form empty: questions, readable from the public parish page. */
  async form() {
    await as('priest');
    ids.form = await inPage(`
      const g = ids.groups.confirmation;
      const formId = Object.entries(g.stored.things).find(([k]) => k.startsWith('form'))[1];
      const json = await M('forms/formJson.ts');
      await json.writeFormContent(who, { moduleId: formId, areaId: g.areaId }, { questions: [
        { id: 'q1', kind: 'line', label: 'Imię', required: true, halfWidth: true, identity: 'given_name' },
        { id: 'q2', kind: 'line', label: 'Nazwisko', required: true, halfWidth: true, identity: 'surname' },
        { id: 'q3', kind: 'phone', label: 'Telefon rodzica', required: true, halfWidth: true, identity: 'phone' },
        { id: 'q4', kind: 'date', label: 'Data urodzenia', required: true, halfWidth: true, identity: 'born' },
        { id: 'q5', kind: 'choice', label: 'Kiedy możesz przychodzić na spotkania?', options: ['piątek wieczorem', 'sobota rano'], required: false },
        { id: 'q6', kind: 'text', label: 'Dlaczego chcesz przyjąć bierzmowanie?', required: false }
      ] }, { replace: false, answersTo: g.areaId, onStage: () => {} });
      const { ring } = await mine();
      await (await M('forms/questionsArea.ts')).moveQuestions(ring, formId, ids.parish.areaId);
      return { formId };
    `);
  },

  async parishPage() {
    await as('priest');
    await inPage(`
      const page = await M('pages/page.ts'), kind = await M('areas/kindBase.tsx');
      const path = ids.page.path;
      await page.savePage(path, { title: 'Parafia św. Jadwigi w Jaworzynie Górskiej', lead: 'Kościół pod Gronikiem. Msze, ogłoszenia i to, co przed nami.' });
      const part = (kind, config, colSpan, rowSpan, moduleId) => ({ kind, config, box: { colSpan, rowSpan }, ...(moduleId ? { moduleId } : {}) });
      await kind.addToPage(path, [
        part('text', { title: 'Ogłoszenia na niedzielę 3 stycznia', body: [
          '## Kolęda', 'Od poniedziałku 4 stycznia odwiedziny duszpasterskie na osiedlu **Za Potokiem**. Zaczynamy o 15:30, plan wisi w kruchcie.',
          '## Trzech Króli', 'W środę 6 stycznia Msze jak w niedzielę. O 12:30 rusza Orszak spod remizy — zabierzcie dzieci i śpiewniki.',
          '## Kandydaci do bierzmowania', 'Spotkanie w piątek o 19:00 w salce pod plebanią. Rekolekcje w górach 15–17 stycznia.',
          '## Podziękowanie', 'Bóg zapłać rodzinom z Górnej Jaworzyny za przygotowanie szopki i sprzątanie kościoła.'
        ].join('\\n') }, 4, 5),
        part('hours', { title: 'Kancelaria', body: 'wtorek — 16:00–17:30\\nczwartek — 16:00–17:30\\nsobota — 8:00–9:00' }, 2, 3),
        part('masses', { title: 'Msze święte w tym tygodniu', calendar: ids.calendars.mass, days: '7' }, 3, 5),
        part('calendar', { title: 'Spotkania i wydarzenia', calendars: ids.calendars.main }, 3, 5),
        part('events', { title: 'Przed nami', type: 'event', areas: [ids.events.retreat.areaId, ids.events.carols.areaId].join(','), deep: 'no', when: 'coming' }, 6, 3),
        part('form', { title: 'Zapisy do bierzmowania' }, 4, 5, ids.form.formId),
        part('contact', { address: 'ul. Pod Gronikiem 4, 34-699 Jaworzyna Górska', phone: '+48 18 000 00 00', email: 'kancelaria@jaworzyna.example' }, 2, 3)
      ]);
      return true;
    `);
  },

  async eventPage() {
    await as('priest');
    await inPage(`
      const create = await M('areas/kindCreate.ts');
      const r = ids.events.retreat;
      const path = ids.page.path + '/rekolekcje';
      const done = await create.createSubpage({ path, roleId: ids.parish.personId, areaId: ids.parish.areaId,
        title: 'Rekolekcje dla bierzmowanych', lead: '15–17 stycznia 2027 · Dom rekolekcyjny na Jaworzu', parts: [
          { kind: 'event', config: { title: '', area: r.areaId }, box: { colSpan: 6, rowSpan: 3 } },
          { kind: 'program', config: { title: 'Program weekendu', calendar: r.calendarId, item: r.itemId }, box: { colSpan: 4, rowSpan: 5 } },
          { kind: 'text', config: { title: 'Co zabrać', body: 'Śpiwór i ręcznik.\\nButy na śnieg, czapka, rękawiczki.\\nPismo Święte i zeszyt.\\nLeki, które bierzesz na stałe.\\n## Koszt\\n180 zł — jeśli to za dużo, powiedz księdzu, coś wymyślimy.' }, box: { colSpan: 2, rowSpan: 5 } },
          { kind: 'contact', config: { address: 'Dom rekolekcyjny na Jaworzu, Jaworzyna Górska', phone: '+48 18 000 00 01', email: 'rekolekcje@jaworzyna.example' }, box: { colSpan: 3, rowSpan: 3 } }
        ] });
      return done.note;
    `);
    ids.eventPage = `${ids.page.path}/rekolekcje`;
  },

  /* A card stands in a list of events only when the event has a public main page. */
  async eventCards() {
    await as('priest');
    await inPage(`
      const create = await M('areas/kindCreate.ts'), prof = await M('areas/profile.ts');
      const path = ids.page.path + '/koledy';
      await create.createSubpage({ path, roleId: ids.parish.personId, areaId: ids.parish.areaId, title: 'Wieczór kolęd góralskich',
        lead: '10 stycznia 2027 · kościół parafialny', parts: [{ kind: 'event', config: { title: '', area: ids.events.carols.areaId }, box: { colSpan: 6, rowSpan: 3 } }] });
      await prof.saveProfile(ids.events.carols.areaId, { path });
      await prof.saveProfile(ids.events.retreat.areaId, { path: ids.page.path + '/rekolekcje' });
      return true;
    `);
  },

  async candidatesPage() {
    await as('priest');
    await inPage(`
      const create = await M('areas/kindCreate.ts'), cal = await M('calendar/calendar.ts');
      const g = ids.groups.confirmation;
      const calendarId = g.stored.things.calendar, chatId = g.stored.things.chat;
      const path = ids.page.path + '/bierzmowani';
      await create.createSubpage({ path, roleId: ids.parish.personId, areaId: ids.parish.areaId,
        title: 'Dla kandydatów do bierzmowania', lead: 'Spotkania, rozmowa i wszystko, co trzeba przynieść.', parts: [
          { kind: 'text', config: { title: 'Cześć!', body: 'Tu znajdziesz terminy spotkań i rozmowę grupy.\\n## Do następnego spotkania\\nPrzeczytaj Ga 5, 22–23 i wybierz jeden owoc Ducha, którego najbardziej Ci brakuje.\\n## Indeks\\nPodpis po niedzielnej Mszy w zakrystii.' }, box: { colSpan: 3, rowSpan: 5 } },
          { kind: 'calendar', config: { title: 'Nasze terminy', calendars: calendarId }, box: { colSpan: 3, rowSpan: 5 } },
          ...(chatId ? [{ kind: 'chat', config: { title: 'Rozmowa grupy', chat: chatId }, box: { colSpan: 6, rowSpan: 5 } }] : [])
        ] });
      return true;
    `);
    ids.candidatesPage = `${ids.page.path}/bierzmowani`;
  },

  /* The pages as an author would arrange them on the grid: side by side on a computer, one below the other on a phone. */
  async arrange() {
    await as('priest');
    /* per part, in the order of the page: [column, row, columns, rows] on the computer */
    const wanted = {
      [ids.page.path]: [[1, 1, 4, 5], [5, 1, 2, 5], [1, 6, 3, 5], [4, 6, 3, 5], [1, 11, 6, 3], [1, 14, 4, 5], [5, 14, 2, 5]],
      [ids.eventPage]: [[1, 1, 6, 3], [1, 4, 4, 5], [5, 4, 2, 5], [1, 9, 6, 3]],
      [ids.candidatesPage]: [[1, 1, 3, 5], [4, 1, 3, 5], [1, 6, 6, 5]]
    };
    for (const [path, boxes] of Object.entries(wanted)) await inPage(`
      const page = await M('pages/page.ts');
      const loaded = await page.loadPage(arg.path);
      let down = 1, narrow = 1;
      const parts = loaded.parts.map(page.toDraft).map((part, i) => {
        const [col, row, colSpan, rowSpan] = arg.boxes[i];
        const at = (r, c, w) => ({ position: { row: r, col: c }, size: { colSpan: w, rowSpan } });
        const layout = { desktop: at(row, col, colSpan), tablet: at(down, 1, 4), mobile: at(narrow, 1, 2) };
        down += rowSpan; narrow += rowSpan;
        return { ...part, layout };
      });
      await page.saveParts(arg.path, parts);
      return true;
    `, { path, boxes });
  },

  async groupDates() {
    await as('priest');
    const at = { location: 'Salka pod plebanią' };
    const per = {
      confirmation: [
        ev('Spotkanie: Duch Święty w Piśmie', '2027-01-08', '19:00', 90, at),
        ev('Rekolekcje w górach', '2027-01-15', '17:00', 2760, { location: 'Dom na Jaworzu' }),
        ev('Spotkanie w grupach', '2027-01-22', '19:00', 90, at),
        ev('Msza z przyjęciem kandydatów', '2027-01-24', '11:30', 75, { location: 'Kościół' })
      ],
      oaza: [ev('Krąg biblijny', '2026-12-30', '18:45', 90, { ...at, ...weekly([2]) }), ev('Dzień wspólnoty', '2027-01-09', '10:00', 360, { location: 'Limanowa' })],
      klass: [ev('Religia', '2027-01-04', '09:45', 45, { location: 's. 12', ...weekly([0, 3]) }), ev('Sprawdzian: światło i cień', '2027-01-18', '09:45', 45, { location: 's. 12' })]
    };
    ids.dated ??= {};
    for (const [key, events] of Object.entries(per)) {
      if (ids.dated[key]) continue;
      await inPage(EVENTS_IN_PAGE, { areaId: ids.groups[key].areaId, calendarId: ids.groups[key].stored.things.calendar, events });
      ids.dated[key] = true; save();
    }
  },

  async tasks() {
    await as('priest');
    const per = {
      confirmation: [['Zebrać zgody rodziców na wyjazd', '2027-01-12'], ['Zarezerwować autobus na Jaworze', '2027-01-05'], ['Przygotować świece i teksty na adorację', '2027-01-14'], ['Sprawdzić indeksy', '2027-01-22']],
      oaza: [['Wydrukować śpiewniki', '2027-01-07'], ['Kupić herbatę i ciastka', '2026-12-30']],
      klass: [['Sprawdzić zeszyty', '2027-01-11'], ['Przynieść latarkę na lekcję o cieniu', '2027-01-04']]
    };
    ids.tasked ??= {};
    for (const [key, tasks] of Object.entries(per)) {
      if (ids.tasked[key]) continue;
      await inPage(`
        const tasks = await M('calendar/tasks.ts');
        const { ring, person } = await mine();
        for (const [title, date] of arg.tasks) await tasks.saveTask(ring, { title, notes: '', areaId: arg.areaId, ownerRoleId: person.id, kind: 'window', date, time: '09:00', windowMinutes: 720, everyMinutes: null, repeat: 'none', every: 1, weekdays: 0, until: null }, undefined, { quiet: true });
        return true;
      `, { areaId: ids.groups[key].areaId, tasks });
      ids.tasked[key] = true; save();
    }
  },

  /* The candidate and the animator take their links with their accounts. */
  async join() {
    ids.joined ??= {};
    for (const [role, position] of [['animator', 'animators'], ['candidate', 'candidates']]) {
      if (ids.joined[role]) continue;
      await as(role);
      await inPage(`
        const links = await M('links/linkAccess.ts');
        const token = arg.match(/(?:dolacz\\/|dostep=)([^?/#&]+)/)?.[1];
        if (!token) throw new Error('link shape: ' + arg);
        const { lookup } = await links.linkSecrets(token);
        const info = await links.showLink(lookup);
        const { ring, person } = await mine();
        await links.redeemLink(ring, person, decodeURIComponent(token), info);
        return true;
      `, ids.groups.confirmation.links[position]);
      ids.joined[role] = true; save();
    }
  },

  /*
   * Someone who joined by a shared link can only READ the group's conversation (found on the way: the role the link gives
   * cannot sign for them). So that both can write, the priest also adds their own person to the group, as "add a role" does.
   */
  async grant() {
    ids.persons ??= {};
    for (const role of ['animator', 'candidate']) {
      if (ids.persons[role]) continue;
      await as(role);
      ids.persons[role] = await inPage(`return (await mine()).person.id;`); save();
    }
    await as('priest');
    await inPage(`
      const area = await M('areas/area.ts'), chat = await M('chat/chat.ts');
      const { ring, person } = await mine();
      for (const [role, level] of [['animator', 'write'], ['candidate', 'read']]) {
        const card = await chat.roleCard(ids.persons[role]);
        await area.joinArea(ring, ids.groups.confirmation.areaId, { id: card.roleId, kind: 'person', wrapPublicKey: card.wrapPublicKey }, person.id, level);
        await chat.setMemberName(ids.groups.confirmation.areaId, await chat.areaKeys(ring, ids.groups.confirmation.areaId, true), card.roleId, arg[role], person.id);
      }
      return true;
    `, PEOPLE);
  },

  /* Candidates and parents without an account: a name given at the shared link. */
  async linkPeople() {
    const names = {
      candidates: [['Zosia', 'Groń'], ['Franek', 'Wierch'], ['Hania', 'Potoczek'], ['Antek', 'Smrek'], ['Julka', 'Polana'], ['Staszek', 'Turnica'], ['Marysia', 'Jodłowa'], ['Wojtek', 'Krzesanica'], ['Ania', 'Buczyna'], ['Jasiek', 'Redyk'], ['Kasia', 'Halniak']],
      parents: [['Barbara', 'Groń'], ['Józef', 'Wierch']],
      animators: [['Bartek', 'Siklawa']]
    };
    ids.linked ??= {};
    for (const [position, people] of Object.entries(names)) {
      for (const [given, surname] of people) {
        if (ids.linked[`${given} ${surname}`]) continue;
        await as('visitor');
        ids.linked[`${given} ${surname}`] = await inPage(`
          const keep = await M('links/linkKeep.ts'), lp = await M('links/linkPerson.ts');
          keep.keepLinkFromAddress(arg.url.slice(arg.url.indexOf('#')));
          const chats = await lp.linkChats();
          const chat = chats.find((c) => c.areaId === ids.groups.confirmation.areaId);
          if (!chat) throw new Error('no chat behind the link: ' + chats.length);
          const p = await lp.createLinkPerson(chat, arg.given, arg.surname, null);
          return { seatId: p.seatId, portal: lp.portalOf(p) };
        `, { url: ids.groups.confirmation.links[position], given, surname });
        save();
      }
    }
  },

  async talk() {
    ids.talked ??= {};
    const lines = [
      ['1', 'priest', 'confirmation', 'Cześć wszystkim! Rekolekcje 15–17 stycznia — wyjazd w piątek o 17:00 spod kościoła.'],
      ['2', 'priest', 'confirmation', 'Zgody od rodziców przynieście najpóźniej w piątek 8 stycznia.'],
      ['3', 'animator', 'confirmation', 'Weźcie porządne buty, na Polanie Cichej leży już pół metra śniegu ❄️'],
      ['4', 'candidate', 'confirmation', 'A czy można zabrać gitarę?'],
      ['5', 'animator', 'confirmation', 'Koniecznie! Wieczorem śpiewamy.'],
      ['6', 'candidate', 'confirmation', 'Super. Franek pyta, czy dojedzie w sobotę rano, bo w piątek ma zawody.'],
      ['7', 'priest', 'confirmation', 'Może. Niech rodzice zadzwonią, ustalimy, kto go podwiezie.'],
      ['8', 'priest', 'oaza', 'W środę zaczynamy od Ewangelii o pokłonie mędrców.'],
      ['9', 'priest', 'oaza', 'Kto może przynieść coś do herbaty?'],
      ['10', 'priest', 'klass', 'Na poniedziałek: latarka i kartka z bloku. Będziemy badać cienie.']
    ];
    for (const [n, role, key, text] of lines) {
      if (ids.talked[n]) continue;
      await as(role);
      await inPage(`
        const chat = await M('chat/chat.ts');
        const g = ids.groups[arg.key];
        const chatId = g.stored.things.chat;
        const { ring, person } = await mine();
        const keys = await chat.chatKeysOf(chatId, await chat.areaKeys(ring, g.areaId, true));
        /* A person who came by a link speaks as the role the link gave; try the own person first, as the app offers it. */
        const roles = [person.id, ...Object.values(g.stored.roles).filter((r) => ring.maySign(r))];
        let failed = null;
        for (const author of roles) {
          try { await chat.sendMessage(ring, chatId, keys, author, arg.text, arg.name); return true; } catch (e) { failed = e; }
        }
        throw new Error(failed.message + ' | roles tried: ' + roles.length);
      `, { key, text, name: PEOPLE[role] });
      ids.talked[n] = true; save();
    }
  },

  /* A drawing of our own (mountains and a church) and a packing list, sent into each group's conversation. */
  async files() {
    await as('priest');
    ids.filed ??= {};
    for (const [key, name, text] of [
      ['confirmation', 'jaworze-dojazd.png', 'Rysunek: tak wygląda dom na Jaworzu i droga od kościoła.'],
      ['oaza', 'piesni-na-srode.txt', 'Pieśni na środę.'],
      ['klass', 'karta-pracy-cienie.txt', 'Karta pracy na poniedziałek.']
    ]) {
      if (ids.filed[key]) continue;
      await inPage(`
        const chat = await M('chat/chat.ts'), features = await M('chat/chatFeatures.ts');
        const g = ids.groups[arg.key];
        const chatId = g.stored.things.chat;
        let file;
        if (arg.name.endsWith('.png')) {
          const c = document.createElement('canvas'); c.width = 900; c.height = 600;
          const x = c.getContext('2d');
          x.fillStyle = '#bfd8ee'; x.fillRect(0, 0, 900, 600);
          const poly = (color, pts) => { x.fillStyle = color; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.fill(); };
          poly('#7d97ad', [[0, 420], [230, 120], [470, 420]]); poly('#fff', [[180, 185], [230, 120], [282, 185], [240, 170]]);
          poly('#5f7f6a', [[260, 440], [600, 150], [900, 440]]); poly('#e9eef2', [[0, 400], [900, 420], [900, 600], [0, 600]]);
          poly('#8a5a3b', [[520, 470], [520, 390], [600, 340], [680, 390], [680, 470]]); poly('#4a2f22', [[500, 395], [600, 325], [700, 395], [680, 405], [600, 350], [520, 405]]);
          x.strokeStyle = '#c0392b'; x.lineWidth = 6; x.setLineDash([16, 12]); x.beginPath(); x.moveTo(90, 560); x.bezierCurveTo(300, 480, 380, 560, 590, 470); x.stroke();
          x.fillStyle = '#22303a'; x.font = '34px sans-serif'; x.fillText('Dom na Jaworzu', 500, 530); x.fillText('kościół', 40, 540);
          file = new File([await new Promise((r) => c.toBlob(r, 'image/png'))], arg.name, { type: 'image/png' });
        } else file = new File(['Przykładowy plik grupy.\\n1. ...\\n2. ...\\n'], arg.name, { type: 'text/plain' });
        const a = await features.uploadAttachment(chat.chatPath(chatId), file);
        const { ring, person } = await mine();
        const keys = await chat.chatKeysOf(chatId, await chat.areaKeys(ring, g.areaId, true));
        await chat.sendMessage(ring, chatId, keys, person.id, arg.text, arg.person, { attachments: [a] });
        return true;
      `, { key, name, text, person: PEOPLE.priest });
      ids.filed[key] = true; save();
    }
  },

  async lexicon() {
    await as('priest');
    const words = [
      ['Bierzmowanie', 'Sakrament umocnienia Duchem Świętym; dopełnia chrzest i posyła, by świadczyć.'],
      ['Liturgia', 'Publiczna modlitwa Kościoła; w niej Bóg działa, a my odpowiadamy.'],
      ['Adwent', 'Cztery tygodnie czekania przed Bożym Narodzeniem.'],
      ['Eucharystia', 'Msza święta: dziękczynienie, ofiara i uczta.'],
      ['Sakrament', 'Widzialny znak, przez który Chrystus naprawdę daje łaskę.'],
      ['Dary Ducha Świętego', 'Mądrość, rozum, rada, męstwo, umiejętność, pobożność i bojaźń Boża.'],
      ['Świadek bierzmowania', 'Osoba, która towarzyszy kandydatowi i pomaga mu żyć wiarą; najlepiej chrzestny.'],
      ['Chrzest', 'Brama sakramentów: włącza w Chrystusa i w Kościół.'],
      ['Parafia', 'Wspólnota wiernych jednego miejsca, powierzona proboszczowi.'],
      ['Rekolekcje', 'Czas odejścia na bok, by posłuchać i uporządkować życie.'],
      ['Jałmużna', 'Konkretna pomoc potrzebującemu, dawana bez rozgłosu.']
    ];
    ids.lexicon = await inPage(`
      const lib = await M('library/library.ts'), ls = await M('library/libraryStore.ts'), store = await M('cogita/store.ts'), json = await M('cogita/json.ts');
      const { ring } = await mine();
      const areaId = ids.groups.confirmation.areaId;
      const libraryId = await lib.createLibrary(ring, areaId, 'Słownik kandydata', 'knowledge');
      const s = ls.storeOf((await mine()).ring, { libraryId, areaId });
      await s.sync();
      const base = new store.CogitaLibrary(s, true);
      const plan = json.planImport(base, { format: 'recreatio.cogita.course', version: 1, name: 'Słownik kandydata',
        kinds: [{ ref: '@slownik/pojecie', name: 'Pojęcie', label: '{nazwa}', fields: [{ key: 'nazwa', label: 'Nazwa', type: 'line' }, { key: 'opis', label: 'Wyjaśnienie', type: 'text' }] }],
        entities: arg.map(([nazwa, opis], i) => ({ ref: '@slownik/p' + i, kinds: ['@slownik/pojecie'], data: { nazwa, opis } })) });
      if (plan.error) throw new Error(plan.error);
      await json.applyImport(base, plan, () => {});
      return { libraryId };
    `, words);
  },

  async orbis() {
    await as('priest');
    const read = (f) => JSON.parse(readFileSync(join(SAMPLE, f), 'utf8'));
    ids.orbis = await inPage(`
      const lib = await M('library/library.ts'), ls = await M('library/libraryStore.ts'), store = await M('cogita/store.ts'), json = await M('cogita/json.ts');
      const layer = await M('orbis/store/layer.ts'), stacks = await M('orbis/store/openStack.ts'), states = await M('orbis/store/planState.ts');
      const planner = await M('orbis/import/plan.ts'), saver = await M('orbis/store/save.ts');
      const areaId = ids.groups.klass.areaId;
      const shelfId = await lib.createLibrary((await mine()).ring, areaId, 'Daylight lexicon', 'knowledge');
      const s = ls.storeOf((await mine()).ring, { libraryId: shelfId, areaId });
      await s.sync();
      const base = new store.CogitaLibrary(s, true);
      /* The two kinds every Lexicon of the newer app has; the website pictured here does not bring them by itself. */
      const line = (key, label, type) => ({ key, label, type });
      const kinds = [
        { ref: '@lexicon/term', name: 'Term', label: '{name}', fields: [line('name', 'Name', 'line'), line('definition', 'Definition', 'text'), { ...line('forms', 'Forms', 'line'), multi: true }, line('field', 'Field', 'line'), { ...line('related', 'Related', 'ref'), multi: true, to: ['@lexicon/term'] }] },
        { ref: '@lexicon/thought', name: 'Thought', label: '{statement}', fields: [line('statement', 'Statement', 'text'), { ...line('related', 'Related', 'ref'), multi: true, to: ['@lexicon/term'] }] }
      ];
      const lexPlan = json.planImport(base, { ...arg.lexicon, kinds });
      if (lexPlan.error) throw new Error(lexPlan.error);
      await json.applyImport(base, lexPlan, () => {});
      const docs = arg.worlds;
      docs[0].world.shelves = [{ name: 'lex', part: 'lexicon', library: shelfId }];
      const w = docs[0].world;
      const ring = (await mine()).ring;
      const libraryId = await layer.createLayer(ring, areaId, { handle: docs[0].collection, title: w.title, language: w.language, audience: w.audience, viewpoint: w.viewpoint, shelves: w.shelves });
      const opened = await stacks.openStack((await mine()).ring, libraryId);
      if (opened.fault) throw new Error('open: ' + JSON.stringify(opened.fault));
      const stack = opened.stack;
      const plan = await planner.plan(docs, states.planState(stack, new stacks.Contents(stack)));
      if (plan.change === null) throw new Error('orbis plan: ' + JSON.stringify(plan.errors.slice(0, 5)));
      const saved = await saver.commit(stack.layers.at(-1) ?? stack.top, plan.change);
      if (!saved.ok) throw new Error(saved.message);
      return { libraryId, shelfId };
    `, { lexicon: read('1-lexicon.json'), worlds: ['2-daylight-world.json', '3-daylight-light.json', '4-daylight-shadows.json', '5-daylight-matter.json', '6-daylight-sky.json'].map(read) });
  },

  async scriptorium() {
    await as('priest');
    ids.scriptorium = await inPage(`
      const lib = await M('library/library.ts'), ls = await M('library/libraryStore.ts');
      const areaId = ids.parish.areaId;
      const libraryId = await lib.createLibrary((await mine()).ring, areaId, 'Kazania i teksty parafii', 'writing');
      const s = ls.storeOf((await mine()).ring, { libraryId, areaId });
      await s.sync();
      const entry = await s.save({ kind: 'text', key: 'trzech-kroli-2027', data: {
        title: 'Gwiazda, która nie zatrzymuje na sobie', subtitle: 'Kazanie na Objawienie Pańskie', date: '2027-01-06', occasion: 'Trzech Króli', place: 'Jaworzyna Górska', readings: 'Iz 60, 1–6; Mt 2, 1–12', status: 'draft',
        summary: 'Mędrcy szli za światłem, ale nie zatrzymali się przy nim — zatrzymali się przy Dziecku.',
        body: '## Wejście\\nKto szedł nocą z Polany Cichej, ten wie, że jedno światło w oknie wystarczy, żeby nie zgubić drogi.\\n## Trzy drogi\\nMędrcy **zobaczyli**, **wyruszyli** i **wrócili inaczej**. Każdy z tych kroków można przegapić.\\n> „Inną drogą udali się do swojej ojczyzny” (Mt 2, 12).\\n## Na ten tydzień\\nZapytaj jedną osobę w domu, za czym ostatnio poszła — i posłuchaj do końca.'
      } });
      await s.save({ kind: 'text', key: 'sw-jadwiga', data: { title: 'Święta Jadwiga — krótkie słowo dla scholi', date: '2027-01-16', body: 'Notatki do rozwinięcia.' } });
      return { libraryId, textId: entry.id };
    `);
  }
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const wanted = process.argv.slice(2);
  const server = await serveSite(resolve(process.env.ORBIS_APP), Number(process.env.ORBIS_SITE_PORT), join(FACE, 'site', 'vite-cache'));
  try {
    for (const name of wanted.length > 0 ? wanted : Object.keys(STEPS)) {
      if (STEPS[name] === undefined) throw new Error(`No such step: ${name} (${Object.keys(STEPS).join(' ')})`);
      if (ids.done[name]) { console.log(name, 'already there'); continue; }
      const from = Date.now();
      console.log(name, '…');
      await STEPS[name]();
      ids.done[name] = true; save();
      console.log(name, 'done', Math.round((Date.now() - from) / 1000), 's');
      for (const e of d.errors({ clear: true })) console.log('  PROBLEM', e.kind, e.text.slice(0, 250));
    }
  } catch (e) {
    console.log('FAILED', e.message.slice(0, 1500));
    for (const p of d.errors().slice(-8)) console.log('  PROBLEM', p.kind, p.text.slice(0, 250));
    process.exitCode = 1;
  } finally {
    await d.stop();
    await server.close();
  }
  process.exit(process.exitCode ?? 0);
}
