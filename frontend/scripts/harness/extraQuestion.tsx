/**
 * 2026-12-26 — THE HARNESS PAGE of `app-extra-question-check.mjs`: a small made-up Polish knowledge base in memory (`memoryBase`, the
 * real import), a local learner, and the real `FlowPlayer` (a path) or `RevisionRun` (a repetition) over it. Nothing goes over the
 * network, nothing is real data.
 *
 * Query: at=path|review|class · lang=de|en|pl (the language of the APP; the base is Polish) · dark=1 · first=<question> (a repetition
 * that begins with it). `window.__x`: the answers kept, in their order.
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import { setAppLang } from '../../src/app/core/i18n';
import { contentOfLibrary, FlowPlayer } from '../../src/app/cogita/FlowPlayer';
import { Learner } from '../../src/app/cogita/learn';
import { memoryBase } from '../../src/app/cogita/memoryBase';
import { readPlan } from '../../src/app/cogita/revision';
import { RevisionRun } from '../../src/app/cogita/RevisionRun';
import { CogitaContext, type CogitaCtx } from '../../src/app/cogita/ui';

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
if (q.get('lang') !== null) setAppLang(q.get('lang') as never, false);
if (q.get('dark') === '1') document.documentElement.dataset.theme = 'dark';

const question = (ref: string, prompt: string, about: string, more: Record<string, unknown> = {}) =>
  ({ ref: `@x/q/${ref}`, kind: 'question', data: { form: 'truefalse', prompt, value: true, about: [about], ...more } });
/* T2 builds on T1. "needs" and "covers" stand at one question each; "plain" names nothing itself (its topic still builds on T1). */
const COURSE = {
  format: 'recreatio.cogita.course', name: 'Liczby (przykład)', settings: { language: 'pl', implied: { on: true, spotCheck: 0 } },
  kinds: [{ ref: '@x/k/temat', name: 'Temat', label: '{name}', fields: [{ key: 'name', label: 'Nazwa', type: 'line' }, { key: 'wymaga', label: 'Wymaga', type: 'ref', multi: true, prerequisite: 'up' }] }],
  entities: [
    { ref: '@x/T1', kind: '@x/k/temat', data: { name: 'Dodawanie' } },
    { ref: '@x/T2', kind: '@x/k/temat', data: { name: 'Mnożenie', wymaga: ['@x/T1'] } },
    question('base', 'Dwa i dwa to cztery.', '@x/T1'),
    question('easy', 'Trzy razy dwa to sześć.', '@x/T2'),
    question('needs', 'Mnożenie to dodawanie tych samych liczb.', '@x/T2', { needs: ['@x/T1'] }),
    question('plain', 'Pięć razy zero to zero.', '@x/T2'),
    question('help', 'Jeden razy siedem to siedem.', '@x/T2'),
    question('covers', 'Sześć razy cztery to dwadzieścia cztery.', '@x/T2', { covers: ['@x/q/easy'] }),
    question('last', 'Dziesięć razy dziesięć to sto.', '@x/T2')
  ],
  flows: [{
    ref: '@x/droga', name: 'Mnożenie krok po kroku', unit: '@x/T2', start: 'a', graph: {
      nodes: [
        { id: 'a', type: 'question', x: 0, y: 0, config: { of: '@x/q/needs' } },
        { id: 'b', type: 'question', x: 0, y: 100, config: { of: '@x/q/plain', onWrong: { show: ['@x/T1'], check: '@x/q/help', then: 'continue' } } },
        { id: 'c', type: 'question', x: 0, y: 200, config: { of: '@x/q/covers' } },
        { id: 'd', type: 'question', x: 0, y: 300, config: { of: '@x/q/last' } },
        { id: 'z', type: 'end', x: 0, y: 400, config: {} }
      ],
      edges: [{ from: 'a', out: 'right', to: 'b' }, { from: 'a', out: 'wrong', to: 'b' }, { from: 'b', out: 'right', to: 'c' }, { from: 'b', out: 'wrong', to: 'c' }, { from: 'c', out: 'right', to: 'd' }, { from: 'c', out: 'wrong', to: 'd' },
        { from: 'd', out: 'right', to: 'z' }, { from: 'd', out: 'wrong', to: 'z' }]
    }
  }]
};

const root = createRoot(document.getElementById('root')!);
void (async () => {
  const made = await memoryBase(COURSE);
  if ('error' in made) { root.render(<pre id="err">{made.error}</pre>); return; }
  const lib = made.lib;
  const { cards } = await lib.cards('harness');
  const cardOf = (prompt: string) => cards.find((c) => JSON.stringify(c.prompt).includes(prompt))!;
  const CARD = { base: cardOf('Dwa i dwa'), needs: cardOf('tych samych'), plain: cardOf('razy zero'), covers: cardOf('dwadzieścia'), easy: cardOf('Trzy razy') };
  const learner = new Learner(lib.libraryId, { kind: 'local', id: `harness-${Date.now()}` }, null);
  const at = q.get('at') ?? 'path';
  if (at !== 'path') {
    /* a repetition: everything asked here was met three days ago — but "easy" (what "covers" names) never */
    const answers = new Map<string, unknown>();
    for (const c of [CARD.base, CARD.needs, CARD.plain, CARD.covers]) answers.set(`seed-${answers.size}`, { id: `seed-${answers.size}`, key: c.key, question: c.question, direction: '', fingerprint: c.fingerprint, at: Date.now() - 3 * 86_400_000, correctness: 1, via: 'rev:seed' });
    learner.progress = { ...learner.progress, answers: answers as never };
  }
  (window as never as Record<string, unknown>).__x = () => [...learner.progress.answers.values()].map((a) => [Object.entries(CARD).find(([, c]) => c.key === a.key)?.[0] ?? '?', a.correctness]);
  const ctx = { lib, name: made.name, writes: false, keyOf: async () => undefined, keyIn: async () => undefined, me: null, who: null, learner } as unknown as CogitaCtx;
  const content = contentOfLibrary(lib, cards);
  const flow = content.flow(lib.docs('flow')[0]!.id)!;
  const first = CARD[(q.get('first') ?? 'needs') as keyof typeof CARD];
  root.render(
    <Catch>
      <CogitaContext.Provider value={ctx}>
        <main className="wk-page">
          {at === 'path'
            ? <FlowPlayer flow={flow} content={content} learner={learner} gate={false} />
            : <RevisionRun lib={lib} learner={learner} source={{ plan: readPlan([first], { mode: 'temporal', order: 'given', pick: 'next', endWhenDone: true }), cards, title: 'Powtórka' }} {...(at === 'class' ? { onAnswer: () => undefined } : {})} />}
        </main>
      </CogitaContext.Provider>
    </Catch>
  );
})();
