/**
 * THE ONE FRAME AROUND BOTH ENGINES (a proposal, only in this sample). It knows five things and nothing about what stands in it:
 *
 *   step      one number, said from outside; a drawing hears it through the app's `ShowClock`, a board shows the board of this step
 *   name      a part with the same name in the next step is the same part: it stays and travels
 *   place     centre and size in % of the stage, one for all steps or one per step; `hochkant`: the same for an upright stage
 *   template  a drawing by its name, with other values (`template.ts`)
 *   motion    the app's own choice (`ui/motion.ts`): full travels, less and off do not
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import { DrawingView } from '@app/pages/motion/DrawingView';
import { LiveDrawing } from '@app/pages/motion/LiveDrawing';
import { needsLive } from '@app/pages/motion/drawing';
import { ease } from '@app/pages/motion/scene/camera';
import type { Scheme } from '@app/pages/motion/scene/scheme/scheme';
import { SchemeStage } from '@app/pages/motion/scene/scheme/SchemeStage';
import { ShowClock, type ShowClockValue } from '@app/pages/presentation/showContext';
import { motionLevel } from '@app/ui/motion';

import { pictureOf, type Call } from './template';

type Raw = Record<string, unknown>;
type Place = readonly [number, number, number, number];
const per = <T,>(value: T | readonly T[], i: number): T => (Array.isArray(value) ? (value as readonly T[])[Math.min(i, value.length - 1)]! : value as T);
const placeAt = (value: Place | readonly Place[], i: number): Place => (typeof value[0] === 'number' ? value as Place : per(value as readonly Place[], i));

interface Part extends Partial<Call> {
  readonly name: string;
  /** First and last step it is there. */
  readonly ab?: number;
  readonly bis?: number;
  readonly platz: Place | readonly Place[];
  readonly hochkant?: Place | readonly Place[];
  readonly titel?: string | readonly string[];
  readonly text?: string | readonly string[];
  readonly tafel?: string | readonly string[];
}
export interface Show { readonly schritte: number; readonly teile: readonly Part[] }
export interface Store { readonly bilder: Readonly<Record<string, Raw>>; readonly tafeln: Readonly<Record<string, Scheme>> }

/** W11 of the app: what is the same on both sides travels for 1.5 s (`scheme/engine.ts`). */
const TRAVEL_MS = 1500;
/** A picture outside a course of steps is shown with all of its steps done. */
const DONE = 99;

/** The number of the step as the parts hear it: it glides to the next one, from wherever it is; without motion it is there at once. */
function useClock(step: number): ShowClockValue {
  const now = useRef(step);
  const hear = useRef(new Set<() => void>());
  useEffect(() => {
    const [from, begin] = [now.current, performance.now()];
    let raf = 0;
    const say = (v: number) => { now.current = v; for (const one of hear.current) one(); };
    if (from === step) return undefined;
    if (motionLevel() !== 'full') { say(step); return undefined; }
    const go = (t: number) => { const k = Math.min(1, Math.max(0, t - begin) / TRAVEL_MS); say(k === 1 ? step : from + (step - from) * ease(k)); if (k < 1) raf = requestAnimationFrame(go); };
    raf = requestAnimationFrame(go);
    return () => cancelAnimationFrame(raf);
  }, [step]);
  return useMemo(() => ({ step: () => now.current, subscribe: (f) => { hear.current.add(f); return () => { hear.current.delete(f); }; }, go: () => undefined }), []);
}

function useSize(): [React.RefObject<HTMLDivElement | null>, { w: number; h: number } | null] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const e = ref.current; if (e === null) return undefined;
    const read = () => setSize((s) => (s !== null && s.w === e.clientWidth && s.h === e.clientHeight ? s : { w: e.clientWidth, h: e.clientHeight }));
    read();
    const o = new ResizeObserver(read); o.observe(e);
    return () => o.disconnect();
  }, []);
  return [ref, size];
}

/** One picture; upright or wide by the room it gets when it comes. `touch`: the reader may move it. */
export function Picture({ store, call, upright, step = DONE, touch = false }: { store: Store; call: Call; upright: boolean; step?: number; touch?: boolean }) {
  const clock = useClock(step);
  const key = JSON.stringify(call);
  const { drawing, identity } = useMemo(() => pictureOf(store.bilder, call, upright, touch), [store, key, upright, touch]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <ShowClock.Provider value={clock}>
      {touch || !needsLive(drawing) ? <DrawingView drawing={drawing} identity={identity} /> : <LiveDrawing drawing={drawing} identity={identity} locked bare />}
    </ShowClock.Provider>
  );
}

/**
 * A part in its place. When the place changes, it travels there from the old one (FLIP, one scale, nothing is stretched).
 * `late`: it comes while others may travel, so it appears after them (as in W11: the rest leaves, the same travels, the new comes last).
 */
function Placed({ place, stage, late, children }: { place: Place; stage: { w: number; h: number }; late: boolean; children: (w: number, h: number) => ReactNode }) {
  const [x, y, w, h] = place;
  const box = { x: (x / 100) * stage.w, y: (y / 100) * stage.h, w: (w / 100) * stage.w, h: (h / 100) * stage.h };
  const el = useRef<HTMLDivElement | null>(null);
  const last = useRef<{ box: typeof box; stage: typeof stage } | null>(null);
  useLayoutEffect(() => {
    const was = last.current; last.current = { box, stage };
    if (was === null || el.current === null || was.stage !== stage || (was.box.x === box.x && was.box.y === box.y && was.box.w === box.w && was.box.h === box.h) || motionLevel() !== 'full') return;
    const k = Math.min(was.box.w / box.w, was.box.h / box.h);
    el.current.animate([{ transform: `translate(${was.box.x - box.x}px, ${was.box.y - box.y}px) scale(${k})` }, { transform: 'none' }], { duration: TRAVEL_MS, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' });
  });
  useLayoutEffect(() => {
    if (!late || motionLevel() === 'off') return;
    const full = motionLevel() === 'full';
    el.current?.animate(full ? [{ opacity: 0 }, { opacity: 0, offset: 0.7 }, { opacity: 1 }] : [{ opacity: 0 }, { opacity: 1 }], { duration: full ? TRAVEL_MS : 240 });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={el} className="ra-part" style={{ left: box.x - box.w / 2, top: box.y - box.h / 2, width: box.w, height: box.h }}>{children(box.w, box.h)}</div>;
}

export function Frame({ show, store, label, names }: { show: Show; store: Store; label: string; names?: readonly string[] }) {
  const [step, setStep] = useState(0);
  const [ref, size] = useSize();
  const last = show.schritte - 1;
  const moved = useRef(false);
  const go = useCallback((to: number) => { moved.current = true; setStep(Math.max(0, Math.min(last, to))); }, [last]);
  const upright = size !== null && size.w < 600;
  const onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || last === 0) return;
    const by = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key];
    const to = by !== undefined ? step + by : e.key === 'Home' ? 0 : e.key === 'End' ? last : null;
    if (to === null) return;
    e.preventDefault(); go(to);
  };
  /* a finger across the stage goes on or back; up and down the page scrolls */
  const down = useRef<{ x: number; y: number } | null>(null);
  return (
    <div className="ra" onKeyDown={onKey}>
      <div ref={ref} className={`ra-stage${upright ? ' is-upright' : ''}`} role="group" aria-label={label} tabIndex={last === 0 ? undefined : 0}
        onTouchStart={(e) => { const t = e.touches[0]; down.current = e.touches.length === 1 && t !== undefined ? { x: t.clientX, y: t.clientY } : null; }}
        onTouchEnd={(e) => { const t = e.changedTouches[0]; const d = down.current; down.current = null; if (d === null || t === undefined) return; const dx = t.clientX - d.x; if (Math.abs(dx) > 48 && Math.abs(dx) > 2 * Math.abs(t.clientY - d.y)) go(step + (dx < 0 ? 1 : -1)); }}>
        {size !== null && show.teile.map((p) => {
          if (step + 1 < (p.ab ?? 1) || step + 1 > (p.bis ?? show.schritte)) return null;
          const i = step + 1 - (p.ab ?? 1);
          return (
            <Placed key={p.name} place={placeAt(upright ? p.hochkant ?? p.platz : p.platz, i)} stage={size} late={moved.current}>
              {(w, h) => (p.bild !== undefined ? <FitPicture w={w} h={h} store={store} call={{ bild: p.bild, ...(p.werte === undefined ? {} : { werte: p.werte }), ...(p.ohne === undefined ? {} : { ohne: p.ohne }), ...(p.dazu === undefined ? {} : { dazu: p.dazu }), ...(p.anders === undefined ? {} : { anders: p.anders }) }} step={last === 0 ? DONE : i} />
                : p.tafel !== undefined ? <SchemeStage scheme={store.tafeln[per(p.tafel, i)]!} />
                : <div key={i} className="ra-text mo-fade">{p.titel !== undefined && <h3>{per(p.titel, i)}</h3>}<p>{per(p.text ?? '', i)}</p></div>)}
            </Placed>
          );
        })}
      </div>
      {last > 0 && (names !== undefined ? (
        <div className="ra-nav is-names" role="group" aria-label="Form">
          {names.map((n, i) => <button key={n} type="button" className="wk-btn wk-btn-quiet" aria-pressed={i === step} onClick={() => go(i)}>{n}</button>)}
        </div>
      ) : (
        <div className="ra-nav">
          <button type="button" className="wk-btn wk-btn-quiet" aria-disabled={step === 0} onClick={() => go(step - 1)}>Zurück</button>
          <span className="ra-count" role="status">Schritt {step + 1} von {show.schritte}</span>
          <button type="button" className="wk-btn" aria-disabled={step === last} onClick={() => go(step + 1)}>Weiter</button>
        </div>
      ))}
    </div>
  );
}

/** A picture as large as its place allows; the variant is chosen by the first place it gets, so it is not built anew when it travels. */
function FitPicture({ w, h, ...rest }: { w: number; h: number; store: Store; call: Call; step: number }) {
  const upright = w / h < 1.3;
  const [pw, ph] = (upright ? (rest.store.bilder[rest.call.bild]!.hochkant as Raw | undefined)?.size : undefined) as [number, number] | undefined ?? rest.store.bilder[rest.call.bild]!.size as [number, number];
  const width = Math.min(w, (h * pw) / ph);
  return <div className="ra-picture" style={{ width }}><Picture {...rest} upright={upright} /></div>;
}
