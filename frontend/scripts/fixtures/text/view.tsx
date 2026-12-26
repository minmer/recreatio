/* i18n-ignore-file — a test fixture: the page of scripts/app-text-view-check.mjs. */
/**
 * 2026-12-24 (SCREEN §3, §8) — THE TEXT OF THE BENCH, ALONE ON A PAGE: the real text object (`textObjects`) and its real view
 * (`TextView.tsx`) over the fixture of the text lab (TEST WORDING, not an edition), in a box as large as the window, with the corners a
 * bench's circles cover drawn as plain circles (so that the pictures show what the text keeps free). The page plays the bench: it keeps
 * what is chosen, runs a tool's `onApply` as a link of two taps, takes the snapshots for undo.
 *
 *   ?lang=pl|en|de   ?dark=1   ?apart=1 (one object per text; default: one object for all)   ?corners=0 (none)
 *   ?texts=4 (so many texts, 4 at the most: the first repeated under other names, its verses `?verses=` times)   ?keep=1 (the view kept for the session)
 */
import { useEffect, useReducer, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { setAppLang } from '../../../src/app/core/i18n';
import type { Address, BenchCorners, BenchView, HandOnObject } from '../../../src/app/pages/motion/bench/benchTypes';
import { textObjects } from '../../../src/app/pages/motion/bench/objects/textObject';
import { readTextWorld } from '../../../src/app/pages/motion/text/textModel';
import { TextRun } from '../../../src/app/pages/motion/text/textRun';
import F from '../text-lab.json';

import '../../../src/app/app.css';
import '../../../src/app/ui/ui.css';
import './view.css';

const q = new URLSearchParams(location.search);
setAppLang((q.get('lang') ?? 'pl') as 'pl' | 'en' | 'de', false);
if (q.get('dark') === '1') document.documentElement.dataset.mode = 'dark';

const fixture = F as unknown as { kits: Record<string, unknown>[]; questions: { drawing: { world: { texts: unknown[] } } }[] };
/** The texts of the fixture, or `?texts=` of them made of its first one (test wording); the last one is short. */
function textsHere(): unknown[] {
  const own = fixture.questions[0]!.drawing.world.texts;
  const n = Number(q.get('texts') ?? 0);
  if (n === 0) return own;
  const first = own[0] as { verses: { loc: string; text: string }[] };
  const names = ['Pierwszy świadek, wspomnienie (1957)', 'Gazeta z 5 sierpnia 1944', 'Rozkaz nr 14', 'Drugi świadek, zeznanie zapisane po wojnie (1961)'];
  return Array.from({ length: n }, (_, i) => ({
    id: `s${i + 1}`, work: `w${i + 1}`, loc: '1', label: names[i % names.length],
    verses: Array.from({ length: i !== 3 ? Number(q.get('verses') ?? 3) : 1 }, (_2, k) => first.verses.map((v, j) => ({ loc: String(k * first.verses.length + j + 1), text: v.text }))).flat()
  }));
}
const run = new TextRun(readTextWorld({ textKit: { ...fixture.kits[0], overlap: true }, texts: textsHere() }));
const objects = textObjects(run, { prefix: 'tx', apart: q.get('apart') === '1' });
const object = objects[0]!;
if (q.get('keep') === '1') object.keepView('bn-view:fixture');

const phone = innerWidth < 600;
const corners: BenchCorners | undefined = q.get('corners') === '0' ? undefined
  : { tl: { w: 72, h: 72 }, tr: { w: 0, h: 0 }, bl: { w: 64, h: 64 }, br: { w: phone ? 88 : 96, h: phone ? 88 : 96 } };

const LINK_TOOL: HandOnObject = { tool: { id: 'link', label: 'Link', icon: 'link', on: ['word', 'phrase', 'mark'], with: ['word', 'phrase', 'mark'], when: null, why: '', ask: [], do: [], keep: true, say: '', kit: 'fixture' }, takes: ['word', 'phrase', 'mark'], group: null };
const MARK_TOOL: HandOnObject = { tool: { id: 'mark', label: 'Mark', icon: 'mark', on: ['word', 'phrase'], with: null, when: null, why: '', ask: [], do: [], keep: true, say: '', kit: 'fixture' }, takes: ['word', 'phrase'], group: { id: 'act', kind: '', name: 'Czynność', color: 'accent', letter: 'A', prepared: true } };

const w = window as unknown as Record<string, unknown>;
w.__run = run;
w.__object = object;
w.__log = [] as unknown[];

function App() {
  const [, bump] = useReducer((n: number) => n + 1, 0);
  useEffect(() => run.subscribe(bump), []);
  const [selected, setSelected] = useState<readonly Address[]>([]);
  const [hand, setHand] = useState<HandOnObject | null>(null);
  const [first, setFirst] = useState<Address | null>(null);
  const [zoom, setZoom] = useState<0 | 1 | 2>(1);
  const [pale, setPale] = useState<BenchView['pale']>(undefined);
  const [size, setSize] = useState({ width: innerWidth, height: innerHeight });
  useEffect(() => { const on = () => setSize({ width: innerWidth, height: innerHeight }); addEventListener('resize', on); return () => removeEventListener('resize', on); }, []);
  w.__set = { selected: setSelected, hand: (k: string | null) => { setHand(k === 'link' ? LINK_TOOL : k === 'mark' ? MARK_TOOL : null); setFirst(null); }, zoom: setZoom, pale: setPale };
  w.__selected = selected;
  const view: BenchView = { groups: object.prepared(), members: object.members(), only: null, found: [], zoom, layers: [], ghost: null, ...(pale === undefined ? {} : { pale }) };
  const log = (x: unknown) => (w.__log as unknown[]).push(x);
  const onApply = (at: Address) => {
    log({ apply: at });
    if (hand === LINK_TOOL) {
      if (first === null) { setFirst(at); setSelected([at]); return; }
      object.perform({ connect: ['a', 'b'], as: 'kind' }, { a: [first], b: [at], kind: 'citation' });
      setFirst(null); setSelected([]);
    } else if (hand === MARK_TOOL) object.perform({ mark: 'a', in: 'who' }, { a: [at], who: 'act' });
  };
  const onSelect = (at: Address | null) => { log({ select: at }); setSelected(at === null ? [] : [at]); };
  const View = object.View;
  return (
    <div className={`fx-host${hand !== null ? ' is-holding' : ''}`}>
      <View object={object} view={view} hand={hand} selected={selected} locked={false} onApply={onApply} onSelect={onSelect}
        onDirect={(change) => { change(); }} onZoom={setZoom} size={size} {...(corners === undefined ? {} : { corners })} />
      {corners !== undefined && (
        <>
          <span className="fx-circle is-tl" aria-hidden="true" />
          <span className="fx-circle is-bl" aria-hidden="true" />
          <span className="fx-circle is-br" aria-hidden="true" />
        </>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
w.__ready = true;
