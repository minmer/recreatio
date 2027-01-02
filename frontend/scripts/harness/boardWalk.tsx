/* i18n-ignore-file — a test harness. */
/** The page of `app-boards-walk-check.mjs`: the made-up sermon of the example, imported and accepted in memory, walking through its boards. */
import { createRoot } from 'react-dom/client';
import { useSyncExternalStore } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import example from '../../../templates/sermons/przyklad-tablice.json';
import { setAppLang } from '../../src/app/core/i18n';
import { previewSet, runSet, TrialStore } from '../../src/app/library/collectionSetRun';
import { PART_KIND, readSet } from '../../src/app/library/collectionSet';
import { CogitaLibrary } from '../../src/app/cogita/store';
import { boardWorld } from '../../src/app/cogita/boards/boardWorld';
import { overlay } from '../../src/app/cogita/boards/proposal';
import { settle, yesTo } from '../../src/app/cogita/boards/settle';
import { BoardWalk } from '../../src/app/cogita/boards/ui/BoardWalk';
import { givenIn, saidAll } from '../../src/app/scriptorium/sermons/passages/said';
import { boardsOfText } from '../../src/app/scriptorium/sermons/passages/passages';
import { mediaRate } from '../../src/app/cogita/media/rate';
import { makePlayerBus, PlayerBusContext } from '../../src/app/scriptorium/sermons/playerBus';

const q = new URLSearchParams(location.search);
const G = globalThis as never as Record<string, any>;
const fast = Number(q.get('fast') ?? 1);
window.addEventListener('error', (e) => console.error('thrown:', String((e.error as Error | null)?.stack ?? e.message).slice(0, 380)));
setAppLang((q.get('lang') ?? 'en') as never, false);
if (q.get('speed') !== null) localStorage.setItem('recreatio.media.rate', q.get('speed')!); if (q.get('build') !== null) localStorage.setItem('recreatio.boards.build', q.get('build')!);
if (q.get('motion') !== null) { localStorage.setItem('rc-motion', q.get('motion')!); document.documentElement.dataset.motion = q.get('motion')!; }
/* the walk without sound counts in steps of an interval: a shorter one is a faster reader */
const interval = window.setInterval.bind(window);
window.setInterval = ((fn: () => void, ms = 0) => interval(fn, ms / fast)) as never;

/** A recording without a sound: only its clock. */
let from = 0; let since = 0; let timer = 0; let playing: string | null = null; let speed = mediaRate();
const at = () => { if (speed !== mediaRate()) { from += ((performance.now() - since) / 1000) * fast * speed; since = performance.now(); speed = mediaRate(); } return from + ((performance.now() - since) / 1000) * fast * speed; };
const bus = makePlayerBus({
  play(delivery, seconds) { from = seconds; since = performance.now(); playing = delivery; window.clearInterval(timer); timer = interval(() => { if (at() > G.__length + 2) { bus.pause(); return; } bus.set({ delivery, seconds: at(), playing: true }); }, 40); /* every frame of a slow machine counts */ },
  pause() { window.clearInterval(timer); if (playing !== null) bus.set({ delivery: playing, seconds: at(), playing: false }); },
  playAll() { /* not here */ }
});

async function start() {
  const made = new Map<string, { store: TrialStore; kind: string; name: string }>();
  const sources = () => [...made.values()] as never;
  const home = {
    find: (circle: string, p: string) => made.get(`${circle}|${p}`)?.store ?? null,
    create: async (circle: string, p: string) => { const kind = (PART_KIND as Record<string, string>)[p]!; const store = new TrialStore(`1000000${made.size}-0000-4000-8000-000000000000`, `area-${circle}`, kind, sources); made.set(`${circle}|${p}`, { store, kind, name: p }); if (p === 'knowledge') await new CogitaLibrary(store, true).saveSettings({ dailyGoal: 10 }); return store; },
    around: sources, isPublic: () => false, uploadMedium: async () => { throw new Error('no files here'); }
  } as never;
  const read = readSet(example) as never as { set: unknown };
  const whole = { set: read.set, docOf: (p: { document: unknown }) => p.document, open: { doc: example, files: [], read: async () => { throw new Error('no files'); }, file: async () => { throw new Error('no files'); } } } as never;
  await runSet(whole, await previewSet(whole, home), home, () => undefined);
  const all = [...made.values()];
  const base = all.find((x) => x.kind === 'knowledge')!.store; const desk = all.find((x) => x.kind !== 'knowledge')!.store;
  const yes = settle(base.all(), yesTo([...overlay(base.all()).pending.keys()]));
  await base.saveAll(yes.save, undefined, yes.remove);
  const lib = new CogitaLibrary(base, true);
  const world = boardWorld(lib);
  const said = saidAll(givenIn([desk]), world.board, lib.moves());
  const sermon = [...said.sermons].sort((a, b) => b.passages.length - a.passages.length)[0]!;
  const text = desk.all().find((e) => e.kind === 'text' && boardsOfText(e.data).length > 0 && (desk.own(sermon.id)!.data.texts as string[]).includes(e.id))!;
  const roots = [...boardsOfText(text.data)].sort((a, b) => Number(a.role === 'side') - Number(b.role === 'side')).map((b) => b.board);
  G.__length = sermon.length ?? sermon.passages[sermon.passages.length - 1]!.to;
  G.__passages = sermon.passages.map((p) => ({ id: p.id, from: p.from, on: p.on.map((o) => o.board) })); G.__names = Object.fromEntries([...world.boards.values()].map((b) => [b.id, b.name])); G.__bus = bus;
  G.__boards = [] as string[]; G.__at = at;
  G.__roots = roots; G.__shape = Object.fromEntries([...world.boards.values()].map((b) => [b.id, { items: b.items.map((x) => x.id) }]));
  const note = () => { const b = document.querySelector<HTMLElement>('[data-board]')?.dataset.board; if (b !== undefined && G.__boards[G.__boards.length - 1] !== b) G.__boards.push(b); };
  new MutationObserver(note).observe(document.getElementById('root')!, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-board'] });
  const Page = () => { useSyncExternalStore(bus.subscribe, bus.now); return <PlayerBusContext.Provider value={bus}><div style={{ padding: 12, maxWidth: 1100, margin: '0 auto' }}><BoardWalk world={world} said={said} delivery={sermon.id} roots={roots} /></div></PlayerBusContext.Provider>; };
  createRoot(document.getElementById('root')!).render(<Page />);
}
void start().catch((e: Error) => console.error('start:', e.stack));
