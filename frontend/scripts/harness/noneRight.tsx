/**
 * 2026-12-26 — THE HARNESS PAGE of `app-none-right-check.mjs`: the real screens on which a question „several of several" is answered with
 * „None of these" — the card, the device and the screen of a contest, a lesson, the editor. Made-up questions, no network, nothing kept.
 *
 * Query: at=card|contest|screen|lesson|class|editor · c=none|some|all (which options are right) · lang=de|en|pl · dark=1 · theme=… (contest)
 * `window.__given`: the answers handed in.
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/cogita/cogita.css';
import '../../src/app/cogita/contest/contest.css';
import { setAppLang } from '../../src/app/core/i18n';
import { CardFace } from '../../src/app/cogita/CardFace';
import { questionCards } from '../../src/app/cogita/cards';
import { emptySays } from '../../src/app/library/libraryStore';
import { ChoiceButtons, QuestionView } from '../../src/app/cogita/contest/ContestBits';
import { tallyOf } from '../../src/app/cogita/contest/contestModel';
import { LessonPlay, LessonScreen } from '../../src/app/cogita/lesson/LessonHost';
import { tallyQuestion } from '../../src/app/cogita/lesson/lessonTally';
import { stripCard } from '../../src/app/cogita/live';
import { QuestionFields } from '../../src/app/cogita/QuestionFields';

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
if (q.get('lang') !== null) setAppLang(q.get('lang') as never, false);
document.documentElement.dataset.mode = q.get('dark') === '1' ? 'dark' : 'light';
const lang = (q.get('lang') ?? 'en') as 'en' | 'de' | 'pl';
const TEXT = {
  en: { prompt: 'Which of these numbers are prime?', none: ['9', '15', '21', '27 — three times nine, so it is not one either'], some: ['7', '9', '11', '15 — three times five'], all: ['2', '3', '5', '7'], said: 'Look for a number that divides it.' },
  de: { prompt: 'Welche dieser Zahlen sind Primzahlen?', none: ['9', '15', '21', '27 — drei mal neun, also auch nicht'], some: ['7', '9', '11', '15 — drei mal fünf'], all: ['2', '3', '5', '7'], said: 'Suche eine Zahl, durch die man sie teilen kann.' },
  pl: { prompt: 'Które z tych liczb są pierwsze?', none: ['9', '15', '21', '27 — trzy razy dziewięć, więc też nie'], some: ['7', '9', '11', '15 — trzy razy pięć'], all: ['2', '3', '5', '7'], said: 'Poszukaj liczby, przez którą się dzieli.' }
}[lang];
const which = (q.get('c') ?? 'none') as 'none' | 'some' | 'all';
const RIGHT = { none: [], some: [0, 2], all: [0, 1, 2, 3] };
const data = { form: 'many', prompt: TEXT.prompt, options: TEXT[which], correct: RIGHT[which], feedback: ['', TEXT.said, '', ''] };
const card = questionCards({ id: 'q1', kinds: ['question'], data }, 'pictures')[0]!;

const given: unknown[] = [];
(window as unknown as { __given: unknown[] }).__given = given;

/* What the class gave: two „none of these", one the first option, one the first and the second. */
const CLASS: unknown[] = [[-1], [-1], [0], [0, 1]];
const events = (list: readonly { kind: string; body: unknown }[]) => list.map((x, i) => ({ event: { seq: i + 1, kind: x.kind, createdAt: new Date(Date.UTC(2026, 0, 1, 10, 0, i)).toISOString(), plain: null } as never, body: x.body }));
const step = { at: 0, flow: 'f', step: 's1', kind: 'question', title: null, entity: null };
const asked = { index: 0, total: 0, card: stripCard(card), startedAt: 0, deadline: null, round: 1, step: 's1', lesson: true };
const tally = tallyQuestion(card, CLASS.map((g, i) => ({ participant: `p${i}`, given: g, at: i })), data);
const opened = (revealed: boolean, live: boolean) => events([
  { kind: 'step', body: step }, { kind: 'question', body: asked },
  ...(live ? [{ kind: 'tally', body: { index: 0, votes: 4, counts: tally.bars.map((b) => b.count) } }] : []),
  ...(revealed ? [{ kind: 'reveal', body: { index: 0, card, answered: 4, correct: tally.correct, scores: [], teams: [], round: 1, tally: { votes: 4, correct: tally.correct, bars: tally.bars, tags: [] } } }] : [])
]);

function Contest() {
  const [mine, setMine] = useState<unknown>(undefined);
  return (
    <div className="ct-theme ct-device" data-ct-theme={q.get('theme') ?? 'studio'}>
      <h2 className="ct-prompt is-device">{TEXT.prompt}</h2>
      {mine === undefined ? <ChoiceButtons card={stripCard(card)} onSubmit={(g) => { given.push(g); setMine(g); }} /> : <QuestionView card={card} tally={tallyOf([...CLASS, mine].map((g) => ({ given: g })))} show="reveal" mine={mine} size="device" />}
    </div>
  );
}

function Screen() {
  return (
    <div className="ct-theme ct-screen" data-ct-theme={q.get('theme') ?? 'studio'}>
      <h2 className="ct-prompt">{TEXT.prompt}</h2>
      <QuestionView card={q.get('show') === 'ask' ? stripCard(card) : card} tally={tallyOf(CLASS.map((g) => ({ given: g })))} show={(q.get('show') ?? 'reveal') as 'ask' | 'reveal'} size="screen" />
    </div>
  );
}

/** The device of one learner in a lesson; `?key=0` — joined by the code alone (letters). `window.__reveal()` closes the vote. */
function Lesson() {
  const [sent, setSent] = useState<ReadonlyMap<number, unknown>>(new Map());
  const [revealed, setRevealed] = useState(false);
  (window as unknown as { __reveal: () => void }).__reveal = () => setRevealed(true);
  return <LessonPlay sessionId="s" opened={q.get('key') === '0' ? [] : opened(revealed, false)} slots={[{ index: 0, form: 'many', count: 4 }]} learner={null} sent={sent}
    onVote={(i, g) => { given.push(g); setSent(new Map(sent).set(i, g)); }} />;
}

function Editor() {
  const [now, setNow] = useState<Record<string, unknown>>({ ...data, correct: which === 'none' ? undefined : RIGHT[which] });
  (window as unknown as { __data: unknown }).__data = now;
  /* as the editor of an entry keeps a change (`EntityEditor.change`) */
  const set = (key: string, value: unknown) => setNow((was) => {
    const next = { ...was };
    if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0 && !emptySays(undefined, key, was))) delete next[key]; else next[key] = value;
    return next;
  });
  return <form className="wk-form cg"><QuestionFields id="q1" data={now} writes onSet={set} field={() => null} /></form>;
}

const VIEWS: Record<string, () => ReactNode> = {
  card: () => <main className="cg"><CardFace card={card} lang={lang} autoFocus={false} onAnswered={(_o, g) => { given.push(g); }} onNext={() => undefined} /></main>,
  contest: () => <Contest />,
  screen: () => <Screen />,
  lesson: () => <Lesson />,
  class: () => <div className="cg-projector"><LessonScreen opened={opened(q.get('show') === 'reveal', q.get('show') === 'live')} title="" /></div>,
  editor: () => <Editor />
};
createRoot(document.getElementById('root')!).render(<Catch>{VIEWS[q.get('at') ?? 'card']!()}</Catch>);
