/**
 * 2026-10-17 — DAS BILD ZUM ANFASSEN, GEZEICHNET (`liveModel.ts` sagt, was
 * darin ist, `liveRun.ts` rechnet es, `liveBuild.tsx` baut das Gerüst,
 * `LivePanel.tsx` die Bedienung).
 *
 * <b>React baut, die Schleife malt</b> — wie die Bühne der Präsentation: das
 * SVG entsteht einmal als Gerüst (jedes Teil ein Element mit `data-k`), und
 * jedes Bild schreibt die Schleife nur, was sich geändert hat, unmittelbar in
 * die Elemente. Ein Teil, dessen Namen sich nicht geändert haben, wird nicht
 * einmal gerechnet. Steht alles still (keine Simulation läuft, niemand zieht,
 * keine Uhr), läuft auch keine Schleife: ein Bild, das wartet, kostet nichts.
 *
 * <b>Leicht genug fürs Telefon</b>: keine Bibliothek, kein Canvas, kein
 * WebGL — SVG und ein paar hundert Zeilen. Die Schleife hält an, sobald das
 * Bild nicht zu sehen ist (seine Szene ist fort, es ist aus dem Bild gerollt).
 * Ein Griff ist mit dem Finger zu treffen (ein unsichtbarer Ring von 44 px),
 * und während er gezogen wird, rollt weder die Seite noch die Präsentation.
 *
 * <b>2026-10-18 — eine Welt</b>: ein Ding antippen wählt es (die Werkstatt
 * zeigt, was man an ihm einstellen darf), ziehen verschiebt es — EINE
 * Änderung je Ziehen, zurückzunehmen mit Strg+Z. Ein Rahmen mit Kamera:
 * Strg+Rad oder zwei Finger zoomen, ein Finger verschiebt (nur hineingezoomt
 * — sonst rollt die Seite), „+”, „−” und „Dopasuj” in der Werkstatt. Kein
 * Zoomen durch doppeltes Tippen: wer ein Ding wählt, tippt oft zweimal, und das
 * Bild darf dabei nicht springen.
 *
 * <b>Weniger Bewegung</b> (System): nichts läuft von selbst; was man selbst
 * startet, läuft.
 *
 * <b>2026-10-18 — auf dem Telefon</b>: was man anfasst, steht gleich unter dem
 * Bild (`LiveWorldPanel.tsx`), und auf einer Bühne bleibt das Bild oben
 * stehen, während die Bedienung darunter rollt (quer: daneben). Die Werte der
 * Bedienung schreibt `liveSync.ts`.
 */

import { useContext, useEffect, useId, useLayoutEffect, useMemo, useReducer, useRef, useState, type CSSProperties } from 'react';

import { tIn, useLang, useT } from '../../core/i18n';
import { toNum } from './expr';
import type { Drawing } from './drawing';
import { usePhase, useReducedMotion } from './MotionBox';
import { useMotionPlan } from './DrawingView';
import { Program, type Said } from './liveRun';
import type { Thing, WorldShot } from './liveThings';
import { buildDrawing, round, type Camera, type Inst, type View } from './liveBuild';
import { ControlView, digitsOf, predictLabel, rangeOf, shotOfText, withUnit, type WorldAct } from './LivePanel';
import { WorldMain, WorldMore } from './LiveWorldPanel';
import { PanelSync } from './liveSync';
import { seeded } from './liveTask';
import { ShowClock } from '../presentation/showContext';
import { motionLevel } from '../../ui/motion';
import { SceneField } from './scene/SceneField';
import { ScenePanel } from './scene/ScenePanel';
import { SceneTools } from './scene/SceneTools';
import { heldOf, partnerAt, placeAt, type Held, type SceneTool } from './scene/tools';
import { applyStepClasses, cameraAt, stepsAround, thingBox } from './scene/steps';
import { ease, flightMs, lastCamera, lerpBox, rememberCamera, sameBox, type Box } from './scene/camera';
import { placeCard } from './scene/task';
import './scene/scene.css';

/** Ein kurzer Schlüssel aus einem langen Text (FNV-1a) — für den gespeicherten Bau. */
const keyOf = (text: string): string => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h.toString(36);
};

const ZOOM_MAX = 12;

export interface LiveDrawingProps {
  readonly drawing: Drawing;
  readonly identity: string;
  /** Ohne Bewegung, ohne Bedienung (im Streifen, als Vorschau). */
  readonly still?: boolean;
  readonly className?: string;
  /** Werte, die feststehen (Cogita: der gezogene Zufall; die Antwort, die gezeigt wird). */
  readonly fixed?: Readonly<Record<string, number>> | null;
  /** Der Same für `random` — sonst jedes Mal anders. */
  readonly seed?: string | null;
  /** Das Programm für den, der es braucht (Cogita liest daraus die Antwort). */
  readonly onProgram?: (program: Program) => void;
  /** Fehler in den Ausdrücken — für den Editor. */
  readonly onProblems?: (problems: Program['problems']) => void;
  /** Gleich loslaufen (Cogita zeigt nach der Antwort, was geschah). */
  readonly start?: boolean;
  /** Nur ansehen: die Bedienung steht still. */
  readonly locked?: boolean;
  /** 2026-10-18 — der Bau einer Welt, durch ihre Regeln nachgespielt (Cogita zeigt eine Antwort, wie sie geprüft wurde). */
  readonly replay?: WorldShot | null;
  /** 2026-10-18 — geprüft wird draussen (Cogita: „Sprawdź" der Karte) — das Bild zeigt keinen eigenen Knopf zum Vermuten. */
  readonly checkOutside?: boolean;
  /** 2026-11-03 (G) — das Ziel ist erreicht (eine Regel mit "goal": true): in einer Erzählung zählt es. */
  readonly onGoal?: () => void;
  /** 2026-12-18 — parts of a scene to highlight (the explanation after an answer: what differs, `diffShots`). */
  readonly marks?: readonly string[];
  /** 2026-12-20 — right, wrong and not yet are shown at once (the explanation after an answer). */
  readonly graded?: boolean;
}

export function LiveDrawing({ drawing, identity, still = false, className, fixed = null, seed = null, onProgram, onProblems, start = false, locked = false, replay = null, checkOutside = false, onGoal, marks, graded = false }: LiveDrawingProps) {
  const goalSaid = useRef(onGoal);
  goalSaid.current = onGoal;
  const svg = useRef<SVGSVGElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const say = useRef<HTMLParagraphElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  /* 2026-12-20 — the × on the chosen part of a scene. */
  const cross = useRef<HTMLButtonElement | null>(null);
  const t = useT();
  const phase = usePhase(svg);
  const reduced = useReducedMotion();
  const lang = useLang();
  const clock = useContext(ShowClock);
  const prefix = `lv${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const fixedKey = fixed === null ? '' : JSON.stringify(fixed);
  const replayKey = replay === null ? '' : JSON.stringify(replay);
  const [, force] = useReducer((n: number) => n + 1, 0);
  /* 2026-12-18 — a scene: the step shown, the card the learner holds, the panel's refresh. */
  const [sceneStep, setSceneStep] = useState(drawing.at);
  const [held, setHeld] = useState<Held>(null);
  /* 2026-12-20 — a part let go over another one: the panel asks about these two first. */
  const [met, setMet] = useState<{ readonly a: string; readonly b: string } | null>(null);
  const heldRef = useRef<Held>(null);
  heldRef.current = held;
  /* 2026-12-20 — the chosen value of every entry of the box of parts; the field one writes into. */
  const [partValues, setPartValues] = useState<Readonly<Record<number, number>>>({});
  const partValuesRef = useRef(partValues);
  partValuesRef.current = partValues;
  const [writing, setWriting] = useState<{ readonly id: string; readonly name: string } | null>(null);
  const sceneStepNow = useRef(sceneStep);
  sceneStepNow.current = sceneStep;
  const listeners = useRef(new Set<() => void>());
  const marksKey = (marks ?? []).join(' ');
  useEffect(() => { setSceneStep(drawing.at); }, [identity, drawing.at]);

  const program = useMemo(
    () => new Program(drawing.live, { fixed: fixed ?? undefined, random: seed === null ? undefined : seeded(seed), replay }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [identity, fixedKey, seed, replayKey]
  );
  /* Der Bau der Welt — ändert er sich (ein Ding mehr, eines weniger), wird das Gerüst neu gebaut. */
  const worldVersion = program.world?.version ?? 0;
  const selected = program.world?.selected ?? null;
  const chosenThing = selected === null ? undefined : program.world?.get(selected);
  const removable = !still && !locked && program.world?.scene != null && chosenThing !== undefined && program.world.canRemove(chosenThing);
  const built = useMemo(
    () => buildDrawing(drawing, program, prefix, still),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [program, prefix, still, worldVersion]
  );

  useMotionPlan(svg, built.plan, still || reduced, phase);

  /** Die Schleife und ihre Hebel — gebaut nach dem Gerüst, gehalten über die Bilder. */
  /* Wie die Kameras standen (Ausschnitt, Zoom) — ein neuer Bau (ein Ding mehr) übernimmt es, solange alles hineinpasst. */
  const camMemory = useRef<{ program: Program; cams: { shown: View | null; at: { z: number; x: number; y: number } }[] } | null>(null);

  const engine = useRef<{
    wake: () => void; visible: (on: boolean) => void; input: (name: string, value: number) => void; press: (i: number) => void;
    act: (a: WorldAct) => void; refresh: () => void; predict: () => void; newTask: () => void;
    sceneStep: (pos: number, fly: boolean) => void; setKind: (kind: string) => void; dropCard: (slot: string) => void; tool: (tool: SceneTool) => void;
  } | null>(null);

  useLayoutEffect(() => {
    const root = svg.current;
    if (root === null) return undefined;
    const els = new Map<number, SVGElement>();
    root.querySelectorAll<SVGElement>('[data-k]').forEach((el) => els.set(Number(el.dataset.k), el));
    const env = program.env;
    const world = program.world;
    const shop = program.workshop;
    const buttons = program.controlSets;
    const sync = new PanelSync(program, panel.current, box.current, root, locked);

    /* -- 2026-12-18 — a scene: steps (what is shown, highlighted), the camera, connecting ------------------------------ */
    const scene = world?.scene ?? null;
    const sceneSteps = scene?.spec.steps ?? [];
    const markList = marksKey === '' ? [] : marksKey.split(' ');
    const connecting = scene !== null && !locked && !still && scene.drawKinds().length > 0;
    box.current?.classList.toggle('is-connect', connecting);
    const all: Box = built.box;
    const camKey = scene === null || still ? '' : `${keyOf(scene.elements().map((t) => t.id).join(' '))}:${drawing.w}x${drawing.h}`;
    let view: Box = all;
    let flight = 0;
    const setView = (b: Box) => {
      view = b;
      root.setAttribute('viewBox', `${round(b.x)} ${round(b.y)} ${round(b.w)} ${round(b.h)}`);
      box.current?.classList.toggle('is-scene-zoomed', !sameBox(b, all));
      if (camKey !== '') rememberCamera(camKey, b);
    };
    const boxOf = (id: string): Box | null => {
      if (scene === null) return null;
      const place = built.worldPlace;
      return thingBox(scene, id, (x, y) => (place === null ? [x, y] : place.at(env, x, y)), place?.world === true ? place.scale(env)[0] : 1);
    };
    /** Fly the camera to `to` (eased; cut with reduced motion or when nothing moves). */
    const flyTo = (to: Box, fly: boolean) => {
      if (flight !== 0) { cancelAnimationFrame(flight); flight = 0; }
      if (!fly || motionLevel() !== 'full' || still || sameBox(view, to)) { setView(to); return; }
      const from = view;
      const ms = flightMs(from, to);
      const t0 = performance.now();
      const stepFly = (now: number) => {
        const k = Math.min(1, (now - t0) / ms);
        setView(lerpBox(from, to, ease(k)));
        flight = k < 1 ? requestAnimationFrame(stepFly) : 0;
      };
      flight = requestAnimationFrame(stepFly);
    };
    let shownStep = -2;
    /** Show the step at `pos` (fluid in a presentation): classes, hidden callouts, the camera. */
    const applyScene = (pos: number, fly: boolean) => {
      if (scene === null) return;
      const { i } = stepsAround(sceneSteps.length, Math.round(pos));
      const step = i < 0 ? null : sceneSteps[i];
      /* 2026-12-20 — what the teacher does in this step: connects, pours, sets (then the drawing may have other parts). */
      if (i >= 0 && !locked && program.sceneStep(i) && world !== null && world.version !== shownVersion) { program.settle(); queueMicrotask(() => { syncShape(); wake(); }); }
      applyStepClasses(root, scene, step, built.sceneHidden, markList);
      program.touch('#scene');
      const to = cameraAt(sceneSteps, pos, all, boxOf);
      flyTo(to, fly && i !== shownStep);
      shownStep = i;
    };
    /* the first view: where the last slide with this scene looked (a flow's show steps), then on to this step */
    if (camKey !== '') {
      const was = lastCamera(camKey);
      if (was !== null && !sameBox(was, all)) setView(was);
    }

    const writeInst = (inst: Inst) => {
      const el = els.get(inst.k);
      if (el === undefined) return;
      const e = inst.env ?? env;
      if (inst.gate !== null && !inst.gate(e)) return;
      if (inst.scope === null) { inst.write(el, e); return; }
      const had = Object.prototype.hasOwnProperty.call(e, 'i');
      const was = [e.i, e.n] as const;
      e.i = inst.scope[0];
      e.n = inst.scope[1];
      inst.write(el, e);
      if (had || e === env) { e.i = was[0]; e.n = was[1]; } else { delete e.i; delete e.n; }
    };

    let lastSaid: Said | null = null;
    let lastGoal = false;

    const singles = [...root.querySelectorAll<SVGGElement>('[data-var]')];
    const syncHandles = (changed: ReadonlySet<string> | null) => {
      singles.forEach((g) => {
        const name = g.dataset.var ?? '';
        if (changed !== null && !changed.has(name)) return;
        const spec = program.varOf(name);
        const value = program.value(name);
        g.setAttribute('aria-valuenow', String(Math.round(value * 1000) / 1000));
        g.setAttribute('aria-valuetext', withUnit(value, digitsOf(spec?.step ?? null, null), spec?.unit ?? ''));
        if (spec?.min != null) g.setAttribute('aria-valuemin', String(spec.min));
        if (spec?.max != null) g.setAttribute('aria-valuemax', String(spec.max));
      });
    };

    let shownVersion = world?.version ?? 0;
    let shownSelected = world?.selected ?? null;

    /** Hat sich der Bau oder die Wahl geändert? Dann baut React neu (das Gerüst, die Werkstatt). */
    const syncShape = () => {
      if (world === null) return;
      if (world.selected !== shownSelected) { shownSelected = world.selected; sync.marks(); force(); }
      if (world.version !== shownVersion) { shownVersion = world.version; force(); }
    };

    const syncSaid = () => {
      const now = program.said();
      if (now !== lastSaid) {
        lastSaid = now;
        const p = say.current;
        if (p !== null) {
          p.textContent = now?.text ?? '';
          p.hidden = now === null || now.text === '';
          p.dataset.mood = now?.mood ?? 'info';
        }
      }
      const goal = program.goalReached();
      if (goal !== lastGoal) {
        lastGoal = goal;
        box.current?.classList.toggle('is-solved', goal);
        if (goal) goalSaid.current?.();
      }
      for (const target of program.takeGos()) clock?.go(target);
    };

    /* Die Spuren: nach jedem Schritt der Simulation (oder ohne sie: nach der Uhr) ein Punkt. */
    let traced = false;
    const offs = built.traces.map((trace) => program.onSample(
      (e) => { if (trace.sample(e, toNum(e.t))) traced = true; },
      () => { trace.points.length = 0; trace.next = 0; traced = true; }
    ));

    let camDirty = false;
    /* Ein neuer Bau derselben Welt: der Ausschnitt bleibt, wenn das Neue hineinpasst — sonst passt er sich an. */
    if (camMemory.current?.program === program) {
      built.cameras.forEach((c, i) => {
        const was = camMemory.current?.cams[i];
        if (was === undefined || was.shown === null) return;
        const next = c.fit(env);
        const fits = next[0] >= was.shown[0] - 1e-6 && next[1] >= was.shown[1] - 1e-6 && next[2] <= was.shown[2] + 1e-6 && next[3] <= was.shown[3] + 1e-6;
        c.shown = fits ? was.shown : next;
        if (fits) Object.assign(c.at, was.at);
      });
      box.current?.classList.toggle('is-zoomed', built.cameras.some((c) => c.at.z > 1.001));
    }

    /*
     * 2026-12-20 — THE × ON THE CHOSEN PART: at the top right corner of a part, in the middle of a connection; it follows the
     * part while it moves and the camera, and goes when the part is outside the picture.
     */
    const placeCross = () => {
      const btn = cross.current;
      if (btn === null) return;
      const id = world?.selected ?? null;
      const g = id === null ? null : root.querySelector<SVGGElement>(`[data-thing="${id}"]`);
      const inner = btn.parentElement;
      let at: readonly [number, number] | null = null;
      if (g !== null && inner !== null) {
        const line = g.querySelector<SVGGeometryElement>('.sc-link-hit');
        const m = line?.getScreenCTM() ?? null;
        if (line !== null && m !== null && typeof line.getTotalLength === 'function') {
          const p = line.getPointAtLength(line.getTotalLength() / 2);
          at = [m.a * p.x + m.c * p.y + m.e, m.b * p.x + m.d * p.y + m.f];
        } else {
          const r = (g.querySelector('.lv-hit') ?? g).getBoundingClientRect();
          if (r.width > 0 || r.height > 0) at = [r.right, r.top];
        }
        const pic = root.getBoundingClientRect();
        if (at !== null && (at[0] < pic.left - 1 || at[0] > pic.right + 1 || at[1] < pic.top - 1 || at[1] > pic.bottom + 1)) at = null;
      }
      btn.hidden = at === null;
      if (at === null || inner === null) return;
      const base = inner.getBoundingClientRect();
      btn.style.left = `${Math.round(at[0] - base.left)}px`;
      btn.style.top = `${Math.round(at[1] - base.top)}px`;
    };

    const paint = () => {
      const changed = program.takeChanged();
      if (traced) { changed.add('#trace'); traced = false; }
      if (camDirty) { changed.add('#cam'); camDirty = false; }
      if (changed.size > 0) {
        for (const inst of built.insts) {
          for (const r of inst.reads) {
            if (changed.has(r)) { writeInst(inst); break; }
          }
        }
      }
      sync.controls(changed);
      syncHandles(changed);
      sync.world(changed);
      if (changed.has('held')) sync.predict();
      if (changed.has('#world')) sync.marks();
      if (scene !== null && changed.size > 0) for (const hear of listeners.current) hear();
      syncSaid();
      placeCross();
    };

    /* Alles einmal schreiben — vor dem ersten Bild (Layout-Effekt). */
    program.settle();
    if (scene !== null && scene.marks.any) {
      /* A question says with the answer what is right; its explanation says it at once. */
      if (graded) { scene.marks.mode = 'check'; program.checkMarks(); } else if (checkOutside && scene.spec.marks === null) scene.marks.mode = 'submit';
    }
    for (const inst of built.insts) writeInst(inst);
    if (!still && !locked) root.querySelectorAll('[data-field]').forEach((el) => { el.setAttribute('tabindex', '0'); el.setAttribute('role', 'button'); });
    program.takeChanged();
    sync.controls(null);
    syncHandles(null);
    sync.world(null);
    sync.predict();
    sync.marks();
    syncSaid();
    onProgram?.(program);
    if (scene !== null) { applyScene(clock !== null && sceneSteps.length > 0 ? drawing.at + clock.step() : sceneStepNow.current, true); paint(); }

    let raf = 0;
    let last = 0;
    let visible = true;
    const ticking = !still && !reduced;

    type Gesture =
      | { readonly kind: 'handle'; readonly h: number; readonly pointer: number }
      | { readonly kind: 'thing'; readonly id: string; readonly pointer: number; readonly x0: number; readonly y0: number; moved: boolean; live: boolean }
      | { readonly kind: 'pan'; readonly cam: number; readonly pointer: number; last: readonly [number, number] }
      | { readonly kind: 'wire'; readonly from: string; readonly pointer: number; readonly x0: number; readonly y0: number; moved: boolean };
    let gesture: Gesture | null = null;
    /* Zwei Finger auf einem Rahmen mit Kamera: zoomen. */
    const pointers = new Map<number, readonly [number, number]>();
    let pinch: { readonly cam: number; readonly dist: number; readonly z: number } | null = null;

    const frame = (now: number) => {
      raf = 0;
      if (!visible) { last = 0; return; }
      /* Höchstens 60 Bilder in der Sekunde — ein Schirm mit 120 Hz zeichnet dasselbe Bild zweimal, statt doppelt zu rechnen. */
      if (last !== 0 && now - last < 15 && gesture === null) { raf = requestAnimationFrame(frame); return; }
      const dt = last === 0 ? 0 : Math.min(0.1, (now - last) / 1000);
      last = now;
      program.advance(dt, ticking);
      if (built.traces.length > 0 && program.sim === null && program.usesTime) {
        for (const trace of built.traces) if (trace.sample(env, toNum(env.time))) traced = true;
      }
      program.settle();
      paint();
      if (program.busy(ticking) || gesture !== null) raf = requestAnimationFrame(frame);
      else last = 0;
    };

    const wake = () => {
      if (still) { program.settle(); paint(); return; }
      if (raf === 0) raf = requestAnimationFrame(frame);
    };

    /** Nach einer Änderung am Bau oder an der Wahl: rechnen, malen, weiterlaufen — und, wenn nötig, neu bauen lassen. */
    const changedWorld = () => {
      program.settle();
      paint();
      wake();
      syncShape();
    };

    const input = (name: string, value: number) => {
      if (program.set(name, value)) { program.touchedByUser(); program.settle(); paint(); wake(); }
    };

    /** „Sprawdź" — loslassen; „Popraw"/„Przewiduj" — wieder anhalten und neu vermuten. */
    const predictAct = () => {
      if (program.predict === null || locked) return;
      if (program.held) program.release(); else program.hold();
      program.settle();
      paint();
      wake();
    };

    const press = (i: number) => {
      const c = program.controls[i];
      if (c === undefined || c.type !== 'button') return;
      program.press(buttons[i], c.do, c.go);
      paint();
      wake();
    };

    /* -- Die Kamera ------------------------------------------------------------------------------- */

    const toLocal = (el: Element, x: number, y: number): readonly [number, number] | null => {
      const parent = (el.parentNode ?? el) as SVGGraphicsElement;
      const m = typeof parent.getScreenCTM === 'function' ? parent.getScreenCTM() : null;
      if (m === null) return null;
      const p = new DOMPoint(x, y).matrixTransform(m.inverse());
      return [p.x, p.y];
    };

    const camEl = (i: number): SVGRectElement | null => root.querySelector<SVGRectElement>(`[data-cam="${i}"]`);

    /** Die Kamera innerhalb dessen halten, was `view` zeigt (hineingezoomt darf man sich darin bewegen). */
    const clampCam = (c: Camera) => {
      const v = c.shown ?? c.fit(env);
      const hw = Math.abs(v[2] - v[0]) / 2 * (1 - 1 / c.at.z);
      const hh = Math.abs(v[3] - v[1]) / 2 * (1 - 1 / c.at.z);
      c.at.x = Math.max(-hw, Math.min(hw, c.at.x));
      c.at.y = Math.max(-hh, Math.min(hh, c.at.y));
    };

    const camMoved = () => {
      for (const c of built.cameras) clampCam(c);
      box.current?.classList.toggle('is-zoomed', built.cameras.some((c) => c.at.z > 1.001));
      camDirty = true;
      paint();
    };

    /** Um einen Punkt der Zeichnung zoomen: was dort ist, bleibt dort. */
    const zoomAt = (i: number, z: number, local: readonly [number, number] | null) => {
      const c = built.cameras[i];
      if (c === undefined) return;
      const next = Math.max(1, Math.min(ZOOM_MAX, z));
      const p = local ?? [c.rect.x + c.rect.w / 2, c.rect.y + c.rect.h / 2] as const;
      const [wx, wy] = c.place.back(env, p[0], p[1]);
      c.at.z = next;
      const [nx, ny] = c.place.back(env, p[0], p[1]);
      c.at.x += wx - nx;
      c.at.y += wy - ny;
      if (next <= 1.001) { c.at.z = 1; c.at.x = 0; c.at.y = 0; }
      camMoved();
    };

    const camera = (cmd: 'in' | 'out' | 'fit') => {
      built.cameras.forEach((c, i) => {
        /* „Dopasuj": den Ausschnitt neu rechnen (alles, was jetzt da ist) und ganz zeigen. */
        if (cmd === 'fit') { c.shown = c.fit(env); c.at.z = 1; c.at.x = 0; c.at.y = 0; camMoved(); return; }
        zoomAt(i, c.at.z * (cmd === 'in' ? 1.6 : 1 / 1.6), null);
      });
    };

    /* -- Die Werkstatt ------------------------------------------------------------------------------ */

    const storeKey = `lv-world:${keyOf(identity)}`;

    const act = (a: WorldAct) => {
      if (world === null || (locked && a.type !== 'cam' && a.type !== 'select')) return;
      switch (a.type) {
        case 'undo': shop?.undo(); break;
        case 'redo': shop?.redo(); break;
        case 'reset': shop?.reset(); break;
        case 'toggle': program.act('toggle'); break;
        case 'predict': predictAct(); return;
        /* Eine neue Aufgabe: andere Zahlen, vielleicht andere Längen — der Ausschnitt passt sich an. */
        case 'task': if (shop?.newTask() === true) camera('fit'); break;
        case 'endEdit': shop?.endEdit(); return;
        case 'add': shop?.addThing(a.kind, a.parent === null ? null : world.get(a.parent) ?? null); break;
        case 'remove': { const t = world.get(a.id); if (t !== undefined) shop?.removeThing(t); break; }
        case 'copy': { const t = world.get(a.id); if (t !== undefined) shop?.copyThing(t); break; }
        case 'select': shop?.select(a.id); break;
        case 'edit': { const t = world.get(a.id); if (t !== undefined) shop?.editProp(t, a.prop, a.value); break; }
        case 'cam': camera(a.cmd); return;
        case 'import': shop?.load(a.shot); break;
        case 'save':
          try {
            localStorage.setItem(storeKey, JSON.stringify(program.worldSnapshot()));
            program.say(tIn(lang, 'pageMotion.drawing.saved'));
          } catch {
            program.say(tIn(lang, 'pageMotion.drawing.saveFailed'), 'miss');
          }
          break;
        case 'load': {
          let text: string | null = null;
          try { text = localStorage.getItem(storeKey); } catch { text = null; }
          const shot = text === null ? null : shotOfText(text);
          if (shot === null) program.say(tIn(lang, 'pageMotion.drawing.noSaved'), 'miss');
          else { shop?.load(shot); program.say(tIn(lang, 'pageMotion.drawing.loaded')); }
          break;
        }
      }
      changedWorld();
    };

    /* -- Ziehen, Antippen, Wählen -------------------------------------------------------------------- */

    const dragTo = (h: number, local: readonly [number, number]) => {
      const handle = built.handles[h];
      if (handle === undefined) return;
      const was = handle.scope === null ? null : [env.i, env.n] as const;
      if (handle.scope !== null) { env.i = handle.scope[0]; env.n = handle.scope[1]; }
      const [wx, wy] = handle.place.back(env, local[0], local[1]);
      program.set('px', wx);
      program.set('py', wy);
      const values = handle.set.map((a) => toNum(a.expr.run(env)));
      if (was !== null) { env.i = was[0]; env.n = was[1]; }
      let moved = false;
      handle.set.forEach((a, i) => { if (program.set(a.name, values[i])) moved = true; });
      if (moved) program.touchedByUser();
      program.settle();
      paint();
    };

    /** Ein Ding an die Stelle des Fingers (Zeichnung) ziehen — in der Welt, in der es steht. */
    const dragThingTo = (id: string, el: Element, clientX: number, clientY: number) => {
      const t = world?.get(id);
      const place = built.worldPlace;
      if (t === undefined || place === null) return;
      const local = toLocal(el, clientX, clientY);
      if (local === null) return;
      const [wx, wy] = place.back(env, local[0], local[1]);
      shop?.dragThing(t, wx, wy);
      paint();
    };

    const closest = (target: EventTarget | null, selector: string): HTMLElement | SVGElement | null =>
      target instanceof Element ? target.closest<HTMLElement | SVGElement>(selector) : null;

    /* -- 2026-12-18 — connecting in a scene: drag from a port to a port, or tap one and then the other ------------------ */

    let pendingPort: string | null = null;
    const overEl = (): SVGGElement | null => root.querySelector<SVGGElement>('.sc-over');
    const rubberEl = (): SVGPathElement | null => {
      const over = overEl();
      if (over === null) return null;
      let r = over.querySelector<SVGPathElement>('.sc-rubber');
      if (r === null) { r = document.createElementNS('http://www.w3.org/2000/svg', 'path'); r.setAttribute('class', 'sc-rubber'); over.appendChild(r); }
      return r;
    };
    const markPort = (ref: string | null, cls: string) => {
      root.querySelectorAll(`.sc-port.${cls}`).forEach((el) => el.classList.remove(cls));
      if (ref !== null) root.querySelectorAll(`.sc-port[data-port="${CSS.escape(ref)}"]`).forEach((el) => el.classList.add(cls));
    };
    const endRubber = () => { rubberEl()?.setAttribute('d', ''); markPort(null, 'is-target'); };
    /** The port under the finger: a port, or an element (its only port, else the nearest one). */
    const portAt = (clientX: number, clientY: number): string | null => {
      const hit = document.elementFromPoint(clientX, clientY);
      if (hit === null || !root.contains(hit) || scene === null || world === null) return null;
      const p = hit.closest<SVGElement>('[data-port]');
      if (p !== null) return p.dataset.port ?? p.getAttribute('data-port');
      const g = hit.closest<SVGElement>('[data-thing]');
      const t = g === null ? undefined : world.get(g.dataset.thing ?? '');
      if (t === undefined || t.ends !== null) return null;
      const ports = scene.portsOf(t);
      if (ports.length <= 1) return ports[0]?.ref ?? null;
      const local = toLocal(g!, clientX, clientY);
      const place = built.worldPlace;
      if (local === null || place === null) return ports[0].ref;
      const [wx, wy] = place.back(env, local[0], local[1]);
      return ports.reduce((a, b) => (Math.hypot(a.x - wx, a.y - wy) <= Math.hypot(b.x - wx, b.y - wy) ? a : b)).ref;
    };
    const joinPorts = (a: string, b: string) => {
      if (scene === null || shop === null) return;
      const kind = scene.drawKind ?? '';
      const no = scene.cannotConnect(kind, a, b, 'hand');
      if (no !== null) program.say(tIn(lang, `scene.connect.${no}`), 'miss');
      else shop.connect(kind, a, b);
      changedWorld();
    };
    /* -- 2026-12-20 — laying things down: into a place, onto the free space, back into the box ------------------------- */

    /** The point of the finger in the world. */
    const worldAt = (clientX: number, clientY: number): readonly [number, number] | null => {
      const place = built.worldPlace;
      const over = overEl();
      const local = over === null ? null : toLocal(over.firstElementChild ?? over, clientX, clientY);
      if (place === null || local === null) return null;
      return place.back(env, local[0], local[1]);
    };
    const markPlace = (t: Thing | null) => {
      root.querySelectorAll('.lv-thing.is-over').forEach((el) => { if ((el as SVGElement).dataset.thing !== t?.id) el.classList.remove('is-over'); });
      if (t !== null) root.querySelector(`[data-thing="${t.id}"]`)?.classList.add('is-over');
    };
    const kindOfHeld = (h: ReturnType<typeof heldOf>): string => (h === null || scene === null || world === null ? '' : h.what === 'part' ? scene.spec.parts[Number(h.id)]?.kind ?? '' : world.get(h.id)?.kind.spec.name ?? '');
    /** Lay what is held down at a point (or into this place). Gives whether it found its place. */
    const layHeld = (what: Held, spot: readonly [number, number] | null, into: Thing | null): boolean => {
      const h = heldOf(what);
      if (h === null || scene === null || world === null || shop === null || h.what === 'card') return false;
      const moving = h.what === 'tray' ? world.get(h.id) ?? null : null;
      const place = into ?? (spot === null ? null : placeAt(world, spot[0], spot[1], kindOfHeld(h), moving));
      const free = world.kinds.get(kindOfHeld(h))?.spec.scene?.drag === true;
      let done = false;
      if (h.what === 'tray' && moving !== null) done = place !== null ? shop.put(moving, place) : spot !== null && free && shop.lay(moving, spot[0], spot[1]);
      else if (h.what === 'part') done = shop.take(Number(h.id), partValuesRef.current[Number(h.id)] ?? null, place ?? (free ? spot : null)) !== null && (place !== null || free);
      if (!done) program.say(tIn(lang, 'scene.box.noPlace'), 'miss');
      changedWorld();
      return done;
    };
    const boxUnder = (clientX: number, clientY: number): boolean => document.elementFromPoint(clientX, clientY)?.closest('[data-box]') != null && panel.current?.contains(document.elementFromPoint(clientX, clientY)) === true;

    const tool = (a: SceneTool) => {
      if (world === null || scene === null) return;
      const t = 'id' in a ? world.get(a.id) : undefined;
      switch (a.type) {
        case 'run': program.act('toggle'); break;
        case 'step': program.single(); break;
        case 'begin': program.restart(); program.act('run'); break;
        case 'pace': program.pace = a.pace; program.wake(); break;
        default:
          if (locked || shop === null) return;
          if (a.type === 'check') shop.check();
          else if (a.type === 'deed') { const one = world.get(a.a); if (one !== undefined) shop.act(a.name, one, a.b === null ? null : world.get(a.b) ?? null, a.value); if (one !== undefined) world.select(world.get(one.id) === undefined ? null : one.id); }
          else if (t === undefined) return;
          else if (a.type === 'turn') shop.turn(t);
          else if (a.type === 'toBox') shop.toBox(t);
          else if (a.type === 'renew') shop.renew(t);
          else if (a.type === 'put') { const p = world.get(a.place); if (p !== undefined) shop.put(t, p); }
          else if (a.type === 'write') shop.write(t, a.name, a.said);
      }
      changedWorld();
    };

    const slotTap = (slot: string) => {
      const h = heldOf(heldRef.current);
      const card = h?.what === 'card' ? h.id : null;
      if (card !== null) { placeCard(program, card, slot); setHeld(null); }
      else if (scene?.cards.has(slot)) placeCard(program, null, slot);
      program.touchedByUser();
      program.settle();
      paint();
      wake();
    };

    const onDown = (event: PointerEvent) => {
      if (event.button > 0) return;
      const slot = locked ? null : closest(event.target, '[data-slot]');
      if (slot !== null) { event.preventDefault(); slotTap(slot.getAttribute('data-slot') ?? ''); return; }
      /* 2026-12-20 — something is held: it goes where the finger is; a field: write into it. */
      if (!locked && heldRef.current !== null && heldOf(heldRef.current)?.what !== 'card') {
        event.preventDefault();
        if (layHeld(heldRef.current, worldAt(event.clientX, event.clientY), null)) setHeld(null);
        return;
      }
      const field = locked ? null : closest(event.target, '[data-field]');
      if (field !== null) {
        event.preventDefault();
        const [id, name] = (field.getAttribute('data-field') ?? '').split('.');
        setWriting({ id: id!, name: name! });
        return;
      }
      const port = connecting ? closest(event.target, '[data-port]') : null;
      if (port !== null) {
        event.preventDefault();
        gesture = { kind: 'wire', from: port.getAttribute('data-port') ?? '', pointer: event.pointerId, x0: event.clientX, y0: event.clientY, moved: false };
        root.setPointerCapture?.(event.pointerId);
        return;
      }
      const grab = closest(event.target, '[data-drag]');
      const thing = closest(event.target, '[data-thing]');
      const cam = closest(event.target, '[data-cam]');
      if (world !== null && thing === null && grab === null && closest(event.target, '[data-tap]') === null && world.selected !== null) {
        shop?.select(null);
        changedWorld();
      }
      if (cam !== null) {
        pointers.set(event.pointerId, [event.clientX, event.clientY]);
        const i = Number(cam.dataset.cam);
        const c = built.cameras[i];
        if (pointers.size === 2 && c !== undefined) {
          const [a, b] = [...pointers.values()];
          pinch = { cam: i, dist: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, z: c.at.z };
          gesture = null;
          event.preventDefault();
          return;
        }
        if (c !== undefined && c.at.z > 1.001) {
          event.preventDefault();
          gesture = { kind: 'pan', cam: i, pointer: event.pointerId, last: [event.clientX, event.clientY] };
          root.setPointerCapture?.(event.pointerId);
          wake();
        }
        return;
      }
      if (locked) return;
      if (grab !== null) {
        event.preventDefault();
        const h = Number(grab.dataset.drag);
        gesture = { kind: 'handle', h, pointer: event.pointerId };
        root.setPointerCapture?.(event.pointerId);
        grab.classList.add('is-held');
        const local = toLocal(grab.firstElementChild ?? grab, event.clientX, event.clientY);
        if (local !== null) dragTo(h, local);
        wake();
        return;
      }
      if (thing !== null && world !== null) {
        event.preventDefault();
        const id = thing.dataset.thing ?? '';
        shop?.select(id);
        /* 2026-12-20 — the chosen part takes the keyboard: Del removes it, Esc lets go. */
        if (scene !== null) (thing as SVGElement).focus({ preventScroll: true });
        gesture = { kind: 'thing', id, pointer: event.pointerId, x0: event.clientX, y0: event.clientY, moved: false, live: false };
        root.setPointerCapture?.(event.pointerId);
        changedWorld();
      }
    };

    const onMove = (event: PointerEvent) => {
      if (pointers.has(event.pointerId)) pointers.set(event.pointerId, [event.clientX, event.clientY]);
      if (pinch !== null && pointers.size === 2) {
        event.preventDefault();
        const [a, b] = [...pointers.values()];
        const el = camEl(pinch.cam);
        const mid = el === null ? null : toLocal(el, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        zoomAt(pinch.cam, pinch.z * (Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch.dist), mid);
        return;
      }
      const g = gesture;
      if (g === null || event.pointerId !== g.pointer) return;
      event.preventDefault();
      if (g.kind === 'wire') {
        if (!g.moved && Math.hypot(event.clientX - g.x0, event.clientY - g.y0) < 6) return;
        g.moved = true;
        const from = scene?.port(g.from) ?? null;
        const over = overEl();
        const place = built.worldPlace;
        const local = over === null ? null : toLocal(over.firstElementChild ?? over, event.clientX, event.clientY);
        if (from === null || local === null || place === null) return;
        const [ax, ay] = place.at(env, from.x, from.y);
        rubberEl()?.setAttribute('d', `M${round(ax)} ${round(ay)} L${round(local[0])} ${round(local[1])}`);
        const to = portAt(event.clientX, event.clientY);
        markPort(to !== null && to !== g.from ? to : null, 'is-target');
        return;
      }
      if (g.kind === 'handle') {
        const grab = root.querySelector(`[data-drag="${g.h}"]`);
        const local = grab === null ? null : toLocal(grab.firstElementChild ?? grab, event.clientX, event.clientY);
        if (local !== null) dragTo(g.h, local);
        return;
      }
      if (g.kind === 'pan') {
        const c = built.cameras[g.cam];
        const el = camEl(g.cam);
        if (c === undefined || el === null) return;
        const before = toLocal(el, g.last[0], g.last[1]);
        const now = toLocal(el, event.clientX, event.clientY);
        g.last = [event.clientX, event.clientY];
        if (before === null || now === null) return;
        const [ax, ay] = c.place.back(env, before[0], before[1]);
        const [bx, by] = c.place.back(env, now[0], now[1]);
        c.at.x += ax - bx;
        c.at.y += ay - by;
        camMoved();
        return;
      }
      if (!g.moved) {
        if (Math.hypot(event.clientX - g.x0, event.clientY - g.y0) < 4) return;
        g.moved = true;
        const t = world?.get(g.id);
        g.live = t !== undefined && world !== null && world.canDrag(t) && shop?.gestureStart() === true;
        if (!g.live) { paint(); return; }
        root.querySelector(`[data-thing="${g.id}"]`)?.classList.add('is-held');
      }
      if (!g.live) return;
      const el = root.querySelector(`[data-thing="${g.id}"]`);
      if (el !== null) dragThingTo(g.id, el, event.clientX, event.clientY);
      if (scene !== null && world !== null) {
        const t = world.get(g.id);
        const at = worldAt(event.clientX, event.clientY);
        markPlace(t === undefined || at === null ? null : placeAt(world, at[0], at[1], t.kind.spec.name, t) ?? partnerAt(world, at[0], at[1], t));
      }
    };

    const onUp = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (pointers.size < 2) pinch = null;
      const g = gesture;
      if (g === null || event.pointerId !== g.pointer) return;
      gesture = null;
      root.releasePointerCapture?.(event.pointerId);
      if (g.kind === 'wire') {
        endRubber();
        if (event.type !== 'pointerup') return;
        if (g.moved) {
          const to = portAt(event.clientX, event.clientY);
          if (to !== null && to !== g.from) joinPorts(g.from, to);
          pendingPort = null;
          markPort(null, 'is-from');
          return;
        }
        /* a tap: the first end, then the second */
        if (pendingPort === null || pendingPort === g.from) { pendingPort = pendingPort === g.from ? null : g.from; markPort(pendingPort, 'is-from'); return; }
        const a = pendingPort;
        pendingPort = null;
        markPort(null, 'is-from');
        joinPorts(a, g.from);
        return;
      }
      if (g.kind === 'handle') root.querySelector(`[data-drag="${g.h}"]`)?.classList.remove('is-held');
      if (g.kind === 'thing') {
        root.querySelector(`[data-thing="${g.id}"]`)?.classList.remove('is-held');
        const t = world?.get(g.id);
        if (!g.moved && t !== undefined && event.type === 'pointerup') shop?.tapThing(t);
        /* 2026-12-18 — let go in a scene: in a ring, a grid or layers the element takes its place in the order */
        if (g.live && t !== undefined && scene !== null && world !== null) {
          /* 2026-12-20 — over a place: into it; over the box: back into it; else it stands here. */
          const at = worldAt(event.clientX, event.clientY);
          const into = at === null ? null : placeAt(world, at[0], at[1], t.kind.spec.name, t);
          markPlace(null);
          setMet(null);
          const mate = into !== null || at === null ? null : partnerAt(world, at[0], at[1], t);
          if (into !== null) shop?.putDragged(t, into);
          else if (mate !== null) { shop?.meet(t.id, mate.id); setMet({ a: t.id, b: mate.id }); }
          else if (!boxUnder(event.clientX, event.clientY) || shop?.toBox(t, true) !== true) shop?.drop(t);
        }
        changedWorld();
        return;
      }
      wake();
    };

    const onWheel = (event: WheelEvent) => {
      const cam = closest(event.target, '[data-cam]') ?? (built.cameras.length === 1 ? closest(event.target, '[data-thing]') : null);
      /* Ohne Strg rollt die Seite (ein Trackpad zoomt mit Strg von selbst). */
      if (cam === null || !(event.ctrlKey || event.metaKey) || built.cameras.length === 0) return;
      event.preventDefault();
      const i = cam.dataset.cam === undefined ? 0 : Number(cam.dataset.cam);
      const c = built.cameras[i];
      const el = camEl(i);
      if (c === undefined || el === null) return;
      zoomAt(i, c.at.z * Math.exp(-event.deltaY * 0.0025), toLocal(el, event.clientX, event.clientY));
    };

    const runTap = (el: Element) => {
      const tap = built.taps[Number((el as SVGElement).dataset.tap)];
      if (tap === undefined || tap.shape.tap === null) return;
      const was = tap.scope === null ? null : [env.i, env.n] as const;
      if (tap.scope !== null) { env.i = tap.scope[0]; env.n = tap.scope[1]; }
      program.press(tap.set, tap.shape.tap.do, tap.shape.tap.go);
      if (was !== null) { env.i = was[0]; env.n = was[1]; }
      paint();
      wake();
    };

    const onClick = (event: MouseEvent) => {
      if (locked) return;
      const el = closest(event.target, '[data-tap]');
      if (el !== null) { event.preventDefault(); runTap(el); }
    };

    const typing = (target: EventTarget | null): boolean =>
      target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

    /** Mit der Tastatur: Pfeile bewegen einen Griff (ein Ding), Eingabe und Leertaste drücken, Entf entfernt, Strg+Z nimmt zurück. */
    const onKey = (event: KeyboardEvent) => {
      if (locked) return;
      if (world !== null && (event.ctrlKey || event.metaKey) && !event.altKey && (event.key === 'z' || event.key === 'Z' || event.key === 'y' || event.key === 'Y')) {
        const field = event.target instanceof HTMLElement && (event.target.tagName === 'TEXTAREA' || (event.target.tagName === 'INPUT' && (event.target as HTMLInputElement).type === 'number'));
        if (field) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === 'y' || event.key === 'Y' || event.shiftKey) shop?.redo(); else shop?.undo();
        changedWorld();
        return;
      }
      /* 2026-12-20 — Del removes the chosen part wherever the focus is in the drawing — except in a field one writes into. */
      if ((event.key === 'Delete' || event.key === 'Backspace') && world !== null && world.selected !== null && !typing(event.target)) {
        const chosen = world.get(world.selected);
        if (chosen !== undefined && world.canRemove(chosen)) { event.preventDefault(); event.stopPropagation(); shop?.removeThing(chosen); changedWorld(); return; }
      }
      const field = closest(event.target, '[data-field]');
      if (field !== null && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        event.stopPropagation();
        const [id, name] = (field.getAttribute('data-field') ?? '').split('.');
        setWriting({ id: id!, name: name! });
        return;
      }
      const thing = closest(event.target, '[data-thing]');
      if (thing !== null && world !== null) {
        const t = world.get(thing.dataset.thing ?? '');
        if (t === undefined) return;
        if ((event.key === 'Enter' || event.key === ' ') && heldRef.current !== null && scene?.sceneOf(t)?.slot != null) {
          event.preventDefault();
          event.stopPropagation();
          if (layHeld(heldRef.current, null, t)) setHeld(null);
          return;
        }
        if (event.key === 'Escape') { event.preventDefault(); shop?.select(null); changedWorld(); return; }
        if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); shop?.removeThing(t); changedWorld(); return; }
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); shop?.select(t.id); shop?.tapThing(t); changedWorld(); return; }
        const place = built.worldPlace;
        if (place === null || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key) || !world.canDrag(t)) return;
        event.preventDefault();
        event.stopPropagation();
        const [sx, sy] = place.scale(env);
        const step = event.shiftKey ? 4 : 1;
        const dx = event.key === 'ArrowRight' ? 12 / sx : event.key === 'ArrowLeft' ? -12 / sx : 0;
        const dy = event.key === 'ArrowUp' ? 12 / sy : event.key === 'ArrowDown' ? -12 / sy : 0;
        if (shop?.gestureStart()) shop?.dragThing(t, toNum(t.env.x) + dx * step, toNum(t.env.y) + dy * step);
        changedWorld();
        return;
      }
      const tap = closest(event.target, '[data-tap]');
      if (tap !== null && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        event.stopPropagation();
        runTap(tap);
        return;
      }
      const grab = closest(event.target, '[data-drag]');
      if (grab === null || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      const handle = built.handles[Number(grab.dataset.drag)];
      if (handle === undefined) return;
      const single = grab.dataset.var;
      if (single !== undefined) {
        const spec = program.varOf(single);
        const r = rangeOf(spec);
        const up = event.key === 'ArrowRight' || event.key === 'ArrowUp';
        const next = event.key === 'Home' ? r.min : event.key === 'End' ? r.max : program.value(single) + (up ? 1 : -1) * r.step * (event.shiftKey ? 10 : 1);
        input(single, next);
        return;
      }
      /* Ein Griff mit Rechnungen: der Finger einen kleinen Schritt weiter, von dort, wo der Griff steht. */
      const [wx, wy] = handle.anchor(env);
      const [sx, sy] = handle.place.scale(env);
      const unitX = handle.place.world ? 12 / sx : 4;
      const unitY = handle.place.world ? 12 / sy : 4;
      const dx = event.key === 'ArrowRight' ? unitX : event.key === 'ArrowLeft' ? -unitX : 0;
      const dy = event.key === 'ArrowUp' ? (handle.place.world ? unitY : -unitY) : event.key === 'ArrowDown' ? (handle.place.world ? -unitY : unitY) : 0;
      dragTo(Number(grab.dataset.drag), handle.place.at(env, wx + dx, wy + dy));
      wake();
    };

    /*
     * Ein Finger auf einem Ding, einem Griff (oder, hineingezoomt, auf dem Grund
     * der Kamera): die Seite darf nicht rollen. `touch-action` gilt in Chrome
     * nicht für die Teile eines SVG — darum hier, beim ersten Berühren.
     */
    const onTouchStart = (event: TouchEvent) => {
      if (locked || !event.cancelable) return;
      const hold = closest(event.target, '[data-thing], [data-drag], [data-slot], [data-field]') !== null || heldRef.current !== null
        || (closest(event.target, '[data-cam]') !== null && (event.touches.length > 1 || built.cameras.some((c) => c.at.z > 1.001)));
      if (hold) event.preventDefault();
    };

    /** Mit der Tastatur zu einem Ding: es ist gewählt. */
    const onFocus = (event: FocusEvent) => {
      const thing = closest(event.target, '[data-thing]');
      if (thing === null || world === null || locked || world.selected === thing.dataset.thing) return;
      shop?.select(thing.dataset.thing ?? null);
      changedWorld();
    };

    const host = box.current;
    if (!still) {
      root.addEventListener('pointerdown', onDown);
      root.addEventListener('pointermove', onMove);
      root.addEventListener('pointerup', onUp);
      root.addEventListener('pointercancel', onUp);
      root.addEventListener('click', onClick);
      root.addEventListener('wheel', onWheel, { passive: false });
      root.addEventListener('focusin', onFocus);
      root.addEventListener('touchstart', onTouchStart, { passive: false });
      host?.addEventListener('keydown', onKey);
    }

    /* In einer Präsentation: die Stelle in der Szene als `step`. */
    const offClock = clock === null ? () => undefined : clock.subscribe(() => {
      if (program.set('step', clock.step())) { program.settle(); paint(); wake(); }
      /* 2026-12-18 — a scene's steps follow the presentation (the camera fluid between two steps) */
      if (scene !== null && sceneSteps.length > 0) {
        const pos = drawing.at + clock.step();
        applyScene(pos, false);
        paint();
        const i = Math.max(0, Math.min(sceneSteps.length - 1, Math.round(pos)));
        if (i !== sceneStepNow.current) setSceneStep(i);
      }
    });

    /* 2026-12-18 — a card dragged from the panel onto a slot of the drawing */
    const panelEl = panel.current;
    let cardDrag: { readonly held: string; readonly pointer: number; readonly x0: number; readonly y0: number; readonly words: string; ghost: HTMLElement | null } | null = null;
    /* What is dragged out of the box follows the finger as a small card — only what lies in THIS panel (the question card around it
       also carries "data-card"), and it never stays behind: a lost release (a list that opened, another window) ends the drag. */
    const endCardDrag = () => {
      cardDrag?.ghost?.remove();
      cardDrag = null;
      markPlace(null);
    };
    const onCardDown = (event: PointerEvent) => {
      endCardDrag();
      const b = closest(event.target, '[data-card], [data-held]');
      if (b === null || locked || event.button > 0 || panelEl === null || !panelEl.contains(b)) return;
      const card = b.getAttribute('data-card');
      cardDrag = { held: card === null ? b.getAttribute('data-held') ?? '' : `card:${card}`, pointer: event.pointerId, x0: event.clientX, y0: event.clientY, words: b.textContent ?? '', ghost: null };
    };
    /* The place under it lights up. */
    const onCardMove = (event: PointerEvent) => {
      const d = cardDrag;
      if (d === null || d.pointer !== event.pointerId) return;
      if (event.pointerType === 'mouse' && event.buttons === 0) { endCardDrag(); return; }
      if (d.ghost === null) {
        if (Math.hypot(event.clientX - d.x0, event.clientY - d.y0) < 6) return;
        d.ghost = document.createElement('div');
        d.ghost.className = 'sc-ghost';
        d.ghost.textContent = d.words;
        document.body.appendChild(d.ghost);
      }
      d.ghost.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
      const h = heldOf(d.held);
      const at = h === null || h.what === 'card' || world === null ? null : worldAt(event.clientX, event.clientY);
      if (at !== null && world !== null) markPlace(placeAt(world, at[0], at[1], kindOfHeld(h), h?.what === 'tray' ? world.get(h.id) ?? null : null));
    };
    const onCardUp = (event: PointerEvent) => {
      const d = cardDrag;
      if (d === null || d.pointer !== event.pointerId) return;
      cardDrag = null;
      const dragged = d.ghost !== null;
      d.ghost?.remove();
      markPlace(null);
      const h = heldOf(d.held);
      if (!dragged || h === null || event.type !== 'pointerup') return;
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      if (h.what !== 'card') {
        const r = root.getBoundingClientRect();
        const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
        if (inside && layHeld(d.held, worldAt(event.clientX, event.clientY), null)) setHeld(null);
        return;
      }
      const slot = hit !== null && root.contains(hit) ? hit.closest('[data-slot]') : null;
      if (slot === null) return;
      placeCard(program, h.id, slot.getAttribute('data-slot') ?? '');
      setHeld(null);
      program.touchedByUser();
      program.settle();
      paint();
      wake();
    };
    if (scene !== null && (scene.spec.cards.length > 0 || scene.spec.parts.length > 0 || world!.spec.things.some((t) => t.scene?.tray === true)) && !still) {
      panelEl?.addEventListener('pointerdown', onCardDown);
      window.addEventListener('pointermove', onCardMove);
      window.addEventListener('pointerup', onCardUp);
      window.addEventListener('pointercancel', onCardUp);
      window.addEventListener('blur', endCardDrag);
    }
    window.addEventListener('resize', placeCross);
    if (clock !== null) program.set('step', clock.step());

    engine.current = {
      wake,
      visible: (on) => {
        visible = on;
        if (on) {
          if (ticking && program.sim?.auto === true && program.status === 'ready') program.act('run');
          /* Cogita zeigt nach der Antwort, was geschah: loslassen (auch ein Bild zum Vermuten). */
          if (start && (program.held || program.status === 'ready')) program.release();
          last = 0;
          wake();
        }
      },
      input,
      press,
      act,
      refresh: () => { sync.world(null); sync.marks(); placeCross(); },
      sceneStep: (pos, fly) => { applyScene(pos, fly); paint(); },
      setKind: (kind) => { if (scene !== null && scene.drawKinds().includes(kind)) { scene.drawKind = kind; for (const hear of listeners.current) hear(); } },
      dropCard: (slot) => slotTap(slot),
      tool,
      predict: predictAct,
      newTask: () => {
        if (!program.newTask()) return;
        camera('fit');
        paint();
        wake();
      }
    };
    if (start && (program.held || (program.status === 'ready' && program.sim !== null))) program.release();
    wake();

    return () => {
      if (raf !== 0) cancelAnimationFrame(raf);
      camMemory.current = { program, cams: built.cameras.map((c) => ({ shown: c.shown, at: { ...c.at } })) };
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerup', onUp);
      root.removeEventListener('pointercancel', onUp);
      root.removeEventListener('click', onClick);
      root.removeEventListener('wheel', onWheel);
      root.removeEventListener('focusin', onFocus);
      root.removeEventListener('touchstart', onTouchStart);
      host?.removeEventListener('keydown', onKey);
      offClock();
      if (flight !== 0) cancelAnimationFrame(flight);
      panelEl?.removeEventListener('pointerdown', onCardDown);
      window.removeEventListener('pointermove', onCardMove);
      window.removeEventListener('pointerup', onCardUp);
      window.removeEventListener('pointercancel', onCardUp);
      window.removeEventListener('blur', endCardDrag);
      window.removeEventListener('resize', placeCross);
      cardDrag?.ghost?.remove();
      for (const off of offs) off();
      engine.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [built, program, still, reduced, clock, locked, start, onProgram, identity, marksKey, graded, checkOutside]);

  /* 2026-12-18 — another step of a scene (own navigation): show it, the camera flies */
  useEffect(() => { if (clock === null || (program.world?.scene?.spec.steps.length ?? 0) === 0) engine.current?.sceneStep(sceneStep, true); }, [sceneStep, clock, program]);

  /* Ein anderes Ding gewählt: die Werkstatt ist neu gebaut — ihre Werte schreiben. */
  useLayoutEffect(() => { engine.current?.refresh(); }, [selected]);

  useEffect(() => { engine.current?.visible(phase !== 'away'); }, [phase, built]);

  useEffect(() => { onProblems?.(program.problems); }, [program, built, onProblems]);

  const sized = (drawing.max === null ? undefined : { '--an-max': `${drawing.max}rem` }) as CSSProperties | undefined;
  /* Der Knopf zum Vermuten: in der Werkstatt einer Welt bei den Werkzeugen, sonst vor der Bedienung — nicht, wenn draussen geprüft wird. */
  const predictHere = program.predict !== null && !checkOutside && !locked;
  /* „Nowe zadanie" — nicht, wenn draussen geprüft wird (Cogita hält den Zufall eines Versuchs fest) oder nur angesehen. */
  const newTask = program.redraws() && !checkOutside && !locked;
  const sayView = <p ref={say} className="lv-say" role="status" aria-live="polite" hidden />;
  const controlsView = (program.controls.length > 0 || (program.world === null && (predictHere || newTask))) && (
    <div className="lv-controls">
      {predictHere && program.world === null && (
        <button type="button" className={`wk-btn lv-control lv-predict${program.held ? '' : ' wk-btn-line'}`} data-w="predict" onClick={() => engine.current?.predict()}>
          {predictLabel(program)}
        </button>
      )}
      {newTask && program.world === null && (
        <button type="button" className="wk-btn wk-btn-line lv-control lv-new" data-w="task" onClick={() => engine.current?.newTask()}>{program.task?.again}</button>
      )}
      {program.controls.map((c, i) => (
        <ControlView key={i} c={c} i={i} program={program} locked={locked}
          onSet={(name, value) => engine.current?.input(name, value)} onPress={(n) => engine.current?.press(n)} />
      ))}
    </div>
  );
  const showPanel = !still && (program.controls.length > 0 || program.world !== null || program.predict !== null || program.hasGoal()
    || drawing.live?.rules.some((r) => r.say !== '') === true || drawing.live?.sim?.events.some((e) => e.say !== '') === true);

  return (
    <div ref={box} className={`lv${program.panel === 'side' ? ' is-side' : ''}${className === undefined ? '' : ` ${className}`}`} style={sized}>
      <div className="lv-in">
        <svg ref={svg} className="lv-stage" viewBox={`${round(built.box.x)} ${round(built.box.y)} ${round(built.box.w)} ${round(built.box.h)}`} role={drawing.alt === '' ? 'group' : 'img'}
          aria-label={drawing.alt === '' ? undefined : drawing.alt}>
          {built.defs.length > 0 && <defs>{built.defs}</defs>}
          {built.nodes}
        </svg>
        {removable && (
          <button ref={cross} type="button" className="sc-x" hidden aria-label={t('scene.tools.remove')}
            onPointerDown={(e) => e.stopPropagation()} onClick={() => engine.current?.act({ type: 'remove', id: selected! })}>×</button>
        )}
        {writing !== null && !locked && program.world?.scene != null && (
          <SceneField key={`${writing.id}.${writing.name}`} program={program} at={writing} svg={svg} onNext={setWriting}
            onWrite={(said) => engine.current?.tool({ type: 'write', id: writing.id, name: writing.name, said })} />
        )}
        {showPanel && (
          <div ref={panel} className="lv-panel" data-pz-hold="">
            {/* Eine Welt: was gegeben ist, was man ändert, die Werkzeuge — gleich unter dem Bild; dann die Meldung und die Bedienung („Dalej” gleich nach „Brawo!”). */}
            {program.world?.scene != null && (
              <SceneTools program={program} version={worldVersion} selected={selected} locked={locked} held={held} onHeld={setHeld} met={met}
                values={partValues} onValue={(i, v) => setPartValues((was) => ({ ...was, [i]: v }))} onTool={(a) => engine.current?.tool(a)} listeners={listeners} />
            )}
            {program.world !== null ? (
              <WorldMain program={program} selected={selected} version={worldVersion} locked={locked} cameras={built.cameras.length > 0}
                predict={predictHere} onAct={(a) => engine.current?.act(a)}>
                {sayView}
                {controlsView}
              </WorldMain>
            ) : (
              <>
                {controlsView}
                {sayView}
              </>
            )}
            {program.world?.scene != null && (
              <ScenePanel program={program} drawing={drawing} version={worldVersion} selected={selected} locked={locked}
                step={sceneStep} ownNav={clock === null} onStep={(i) => setSceneStep(Math.max(0, Math.min((program.world?.scene?.spec.steps.length ?? 1) - 1, i)))}
                card={heldOf(held)?.what === 'card' ? heldOf(held)!.id : null} onCard={(id) => setHeld(id === null ? null : `card:${id}`)} onKind={(k) => engine.current?.setKind(k)} listeners={listeners}
                side={(d, key) => <LiveDrawing key={key} drawing={d} identity={`${identity}#${key}`} still className="sc-side" />} />
            )}
            {program.world !== null && <WorldMore program={program} version={worldVersion} locked={locked} onAct={(a) => engine.current?.act(a)} />}
          </div>
        )}
      </div>
    </div>
  );
}

export default LiveDrawing;
