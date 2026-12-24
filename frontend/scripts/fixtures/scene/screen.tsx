/**
 * The page of scripts/app-scene-screen-check.mjs (2026-12-24, SCREEN §3, §8, §9): ONE scene object of the bench (`sceneObject.ts`), its
 * real canvas (`LiveDrawing` in object mode) with the corners a bench covers, and — below it in its own box — its `MeasureView`. No frame:
 * the page plays the bench's part itself (a tap selects or applies the tool in the hand, a two-thing tool connects).
 *
 *   ?case=neutral   a battery, a switch, a resistor, an LED and a second resistor standing in the way (a neutral circuit)
 *   ?case=blinker   the blinker of `scenes/blinker.json` (the fifth question), with its two readouts and its graph
 *   &lang=pl|de|en  &corners=0 (none)  &dark=1  &measure=1 (the box with the measurements open)
 */

import { createElement, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { setAppLang } from '../../../src/app/core/i18n';
import { drawingOf } from '../../../src/app/pages/motion/drawing';
import { sceneObject } from '../../../src/app/pages/motion/bench/objects/sceneObject';
import type { Address, BenchCorners, BenchView, HandOnObject, ToolSpec } from '../../../src/app/pages/motion/bench/benchTypes';
import blinker from '../scenes/blinker.json';

import '../../../src/app/app.css';
import '../../../src/app/ui/ui.css';
import './screen.css';

const q = new URLSearchParams(location.search);
const lang = (q.get('lang') ?? 'pl') as 'pl' | 'de' | 'en';
setAppLang(lang, false);
document.documentElement.lang = lang;
if (q.get('dark') === '1') document.documentElement.dataset.mode = 'dark';

/* a neutral circuit: the learner's wire from the LED to the battery has to go around the second resistor standing between them */
const NEUTRAL = {
  size: [360, 260],
  alt: 'battery, switch, resistor, LED',
  elements: [{ type: 'world' }],
  controls: [
    { type: 'readout', label: { pl: 'Prąd diody', de: 'Strom der LED', en: 'Current of the LED' }[lang], value: '1000*led.i', unit: 'mA', digits: 1 },
    { type: 'readout', label: { pl: 'Napięcie na oporniku', de: 'Spannung am Widerstand', en: 'Voltage across the resistor' }[lang], value: 'r.u', unit: 'V', digits: 2 }
  ],
  world: {
    kits: ['electronics'],
    allow: { connect: true, remove: true },
    scopes: [{ label: { pl: 'Prąd diody', de: 'Strom der LED', en: 'Current of the LED' }[lang], window: 3, unit: 'mA', traces: [{ value: '1000*led.i', label: 'LED' }] }],
    things: [
      { id: 'bat', kind: 'battery', x: 70, y: 210, lock: true, connect: true },
      { id: 'sw', kind: 'switch', x: 190, y: 210, on: 1 },
      { id: 'r', kind: 'resistor', x: 300, y: 140, turn: 90, R: 470 },
      { id: 'led', kind: 'led', x: 190, y: 50 },
      { id: 'r2', kind: 'resistor', x: 60, y: 120, R: 1000 },
      { id: 'w1', kind: 'wire', a: 'bat.plus', b: 'sw.a' },
      { id: 'w2', kind: 'wire', a: 'sw.b', b: 'r.b' },
      { id: 'w3', kind: 'wire', a: 'r.a', b: 'led.anode' }
    ]
  }
};

const CASE = q.get('case') ?? 'neutral';
const raw = CASE === 'blinker' ? (blinker as { questions: { drawing: unknown }[] }).questions[4]!.drawing : NEUTRAL;
const drawing = drawingOf(raw);
const object = sceneObject({ id: 'scene', name: CASE, drawing })!;

/* the connecting tool as the kits write it (only what the canvas reads: its names, what it takes) */
const CONNECT: ToolSpec = {
  id: 'bench-base#connect', label: 'Connect', icon: 'link', on: ['part', 'port'], with: ['part', 'port'], when: null, why: '', ask: [],
  do: [{ connect: ['a', 'b'], as: 'k' }], keep: true, say: '', kit: 'bench-base'
} as unknown as ToolSpec;

const CORNERS: BenchCorners = { tl: { w: 72, h: 72 }, tr: { w: 150, h: 40 }, bl: { w: 120, h: 64 }, br: { w: 84, h: 84 } };

interface Api {
  object: typeof object;
  selected: Address[];
  log: { kind: string; at: Address | null }[];
  setHand: (on: boolean) => void;
  setPale: (links: Address[], groups: string[]) => void;
  setMeasure: (on: boolean) => void;
  connect: (a: Address, b: Address) => boolean;
}
declare global { interface Window { __scene: Api } }

function Page() {
  const [selected, setSelected] = useState<Address[]>([]);
  const [holding, setHolding] = useState(false);
  const [pale, setPaleState] = useState<BenchView['pale']>({ groups: [], links: [] });
  const [measure, setMeasure] = useState(q.get('measure') === '1');
  const [size, setSize] = useState({ width: 0, height: 0 });
  const first = useRef<Address | null>(null);
  const place = useRef<HTMLDivElement>(null);
  const log = useRef<Api['log']>([]);
  const [, tick] = useState(0);
  useEffect(() => object.subscribe(() => tick((n) => n + 1)), []);

  useLayoutEffect(() => {
    const el = place.current;
    if (el === null) return undefined;
    const ro = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
    ro.observe(el);
    setSize({ width: el.clientWidth, height: el.clientHeight });
    return () => ro.disconnect();
  }, [measure]);

  const connect = (a: Address, b: Address) => object.perform({ connect: ['a', 'b'], as: 'k' } as never, { a: [a], b: [b], k: 'wire' });
  window.__scene = {
    object, selected, log: log.current,
    setHand: (on) => { first.current = null; setHolding(on); },
    setPale: (links, groups) => setPaleState({ links, groups }),
    setMeasure,
    connect
  };

  const hand: HandOnObject | null = holding ? { tool: CONNECT, takes: CONNECT.on, group: null } : null;
  const view: BenchView = useMemo(() => ({ groups: [], members: [], only: null, found: [], zoom: 0, layers: [], ghost: null, pale }), [pale]);
  const corners = q.get('corners') === '0' ? undefined : CORNERS;
  const notice = object.notice();
  const values = object.measures();

  return (
    <div className="ss-host" data-holding={holding ? 'true' : 'false'}>
      <div className="ss-work" ref={place}>
        {size.width > 0 && createElement(object.View, {
          object, view, hand, selected, locked: false, size, corners,
          onApply: (at: Address) => { log.current.push({ kind: 'apply', at }); first.current = at; },
          onSecond: (at: Address) => { log.current.push({ kind: 'second', at }); if (first.current !== null) connect(first.current, at); first.current = null; },
          onSelect: (at: Address | null) => { log.current.push({ kind: 'select', at }); setSelected(at === null ? [] : [at]); }
        })}
        {/* the bench's circles, as it lays them over the corners (only to see that nothing important starts under them) */}
        {corners !== undefined && (
          <>
            <span className="ss-corner ss-tl" style={{ width: corners.tl.w, height: corners.tl.h }} aria-hidden />
            <span className="ss-corner ss-tr" style={{ width: corners.tr.w, height: corners.tr.h }} aria-hidden>
              {values.slice(0, 2).map((v) => <span key={v.id}>{v.value}</span>)}
            </span>
            <span className="ss-corner ss-bl" style={{ width: corners.bl.w, height: corners.bl.h }} aria-hidden />
            <span className="ss-corner ss-br" style={{ width: corners.br.w, height: corners.br.h }} aria-hidden />
          </>
        )}
      </div>
      {measure && object.MeasureView !== undefined && (
        <div className="ss-box" data-ss-box="">
          {createElement(object.MeasureView, { object, size: { width: size.width, height: 300 } })}
        </div>
      )}
      <p className={`ss-line${notice?.danger === true ? ' is-danger' : ''}`} data-ss-notice={notice?.danger === true ? 'danger' : notice === null ? 'none' : 'info'}>
        {notice?.text ?? (selected[0] !== undefined ? object.words(selected[0]) : '')}
      </p>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Page />);
