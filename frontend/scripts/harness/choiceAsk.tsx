/**
 * 2026-12-28 — THE HARNESS PAGE of `app-step-card-check.mjs`: a made-up conversation in memory (`memoryBase`, the real import) and the real
 * `FlowPlayer` at its choice. Nothing goes over the network, nothing is real data.
 *
 * Query: config=<JSON over the choice's config> · lang=de|en|pl · dark=1 · at=lesson: the same choice as a vote on a learner's device
 */
import { createRoot } from 'react-dom/client';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import { setAppLang } from '../../src/app/core/i18n';
import { contentOfLibrary, FlowPlayer } from '../../src/app/cogita/FlowPlayer';
import { choiceAsk } from '../../src/app/cogita/flow';
import { Learner } from '../../src/app/cogita/learn';
import { LessonPlay } from '../../src/app/cogita/lesson/LessonHost';
import { memoryBase } from '../../src/app/cogita/memoryBase';
import { CogitaContext, type CogitaCtx } from '../../src/app/cogita/ui';

const q = new URLSearchParams(location.search);
if (q.get('lang') !== null) setAppLang(q.get('lang') as never, false);
if (q.get('dark') === '1') document.documentElement.dataset.theme = 'dark';
const config = { of: '@ta/s/ask', hold: true, options: [{ label: 'I will help you tomorrow', hint: 'you promise something for later' }, { label: 'I am coming' }], ...JSON.parse(q.get('config') ?? '{}') as object } as Record<string, unknown>;
const COURSE = {
  format: 'recreatio.cogita.course', version: 1, name: 'Talk', settings: { language: q.get('lang') ?? 'en' },
  kinds: [{ ref: '@ta/k/slide', name: 'Slide', label: '{title}', fields: [{ key: 'title', label: 'Title', type: 'line' }, { key: 'text', label: 'Text', type: 'blocks' }] }],
  entities: [['ask', 'Grandmother asks', 'Could you help me with the shopping?'], ['x', 'Tomorrow', 'She writes it down.'], ['y', 'Now', 'She smiles.']]
    .map(([ref, title, text]) => ({ ref: `@ta/s/${ref}`, kinds: ['@ta/k/slide'], data: { title, text: [{ type: 'paragraph', text }] } })),
  flows: [{ ref: '@ta/f', name: 'Talk', graph: {
    nodes: [{ id: 'c', type: 'choice', config }, { id: 'x', type: 'show', config: { of: '@ta/s/x' } }, { id: 'y', type: 'show', config: { of: '@ta/s/y' } }, { id: 'end', type: 'end' }],
    edges: [{ id: 'e2', from: 'c', out: 'o0', to: 'x' }, { id: 'e3', from: 'c', out: 'o1', to: 'y' }, { id: 'e4', from: 'x', out: 'next', to: 'end' }, { id: 'e5', from: 'y', out: 'next', to: 'end' }]
  } }]
};

const root = createRoot(document.getElementById('root')!);
void (async () => {
  if (q.get('at') === 'lesson') {
    const ask = choiceAsk(config);
    const event = (kind: string, body: unknown, seq: number) => ({ event: { seq, kind, createdAt: '2026-01-01T10:00:00Z', plain: null } as never, body });
    const options = [{ exit: 'o0', label: 'I will help you tomorrow', open: true }, { exit: 'o1', label: 'I am coming', open: true }];
    root.render(<LessonPlay sessionId="s" opened={[event('step', { at: 0, flow: 'f', step: 'c', kind: 'choice', title: 'Grandmother asks', entity: null }, 1),
      event('poll', { index: 0, round: 1, step: 'c', kind: 'choice', title: 'Grandmother asks', options, ...(ask === undefined ? {} : { ask }) }, 2)]} slots={[{ index: 0, form: 'poll', count: 2 }]} learner={null} sent={new Map()} onVote={() => undefined} />);
    return;
  }
  const made = await memoryBase(COURSE);
  if ('error' in made) { root.render(<pre id="err">{made.error}</pre>); return; }
  const lib = made.lib;
  const { cards } = await lib.cards('harness');
  const learner = new Learner(lib.libraryId, { kind: 'local', id: `harness-${Date.now()}` }, null);
  const content = contentOfLibrary(lib, cards);
  const ctx = { lib, name: made.name, writes: false, keyOf: async () => undefined, keyIn: async () => undefined, me: null, who: null, learner } as unknown as CogitaCtx;
  root.render(
    <CogitaContext.Provider value={ctx}>
      <main className="wk-page"><FlowPlayer flow={content.flow(lib.docs('flow')[0]!.id)!} content={content} learner={learner} gate={false} /></main>
    </CogitaContext.Provider>
  );
})();
