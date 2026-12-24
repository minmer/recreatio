/**
 * 2026-12-22 (WB-SCENE) — A SCENE (a circuit, a lab with parts) AS AN OBJECT ON THE BENCH (order story 2.2, §4.2 `options`, §6.4,
 * §6.6, §8). The scene's own engine stays as it is (`liveRun.ts` → `Program`, `liveWorld.ts` → `World`, `liveEdit.ts` → `Workshop`);
 * this file only says, in the words of the bench (`benchTypes.ts`), what can be done with it:
 *
 *   steps       insert (a thing of the stock at a place) · connect (terminal to terminal) · set (`a.R`, `a.rot` turns) · move (into a
 *               place, onto a point, onto a partner: the kit's action) · remove (back into the box) · renew · run · mark (a part into
 *               a group, with fields) · write (a note, a field) · find · show · check (the scene's own marks)
 *   options     a kind's `options` (written in its kit) — else, read from the kit's data: its values (`can.edit`, the value of a part
 *               out of the box), turning, the kit's actions, a note, renewing, removing. In the kit's order, never by use.
 *   properties  readouts, values, the state in the kit's words („Opornik r1 · 18 kΩ", „Stan · Przepalona" …)
 *   snapshot    the `WorldShot` (old stored benches load unchanged) + the parts' groups, the notes, the cards on blank callouts
 *   View        the scene's canvas ONLY (`LiveDrawing` in its object mode): no box, no inspector, no panel — the frame does that.
 *
 * Words come from the kit (labels of kinds, props, actions) or from `scene.json`; nothing here knows a subject.
 */

import { createElement, type ComponentType } from 'react';

import { appLang, tIn } from '../../../../core/i18n';
import { compile, isExprError, makeRecord, toNum, truth, type Env, type KitFunction, type Val } from '../../expr';
import type { Drawing } from '../../drawing';
import { Program } from '../../liveRun';
import { readShot, type Thing, type ThingShot, type WorldShot } from '../../liveThings';
import { LiveDrawing, type SceneObjectHost } from '../../LiveDrawing';
import { withUnit } from '../../LivePanel';
import { SceneMeasures } from './SceneMeasures';
import { stateOf } from '../../scene/draw';
import { measurablesOf, partName, quantityOf } from '../../scene/inspect';
import { quantityText, sigText } from '../../scene/numbers';
import { placeCard } from '../../scene/task';
import type { Listeners } from '../../scene/tools';
import type { ActionSpec } from '../../scene/unitModel';
import type { Address, Ask, BenchGroup, BenchKitSet, BenchMember, BenchObject, BenchView, DrivenObject, DrivenValue, MeasureValue, ObjectNotice, ObjectViewProps, Step, StepName, ToolSpec } from '../benchTypes';

/** The lasting names of the generic tools of the kits `bench-base` / `bench-scene` a scene's options name (DECISIONS WB-SCENE-2).
 *  A value of a kind is `value.<prop>`, an action of a scene kit its own name. */
export const SCENE_TOOL = {
  turn: 'bench-scene#turn',
  note: 'bench-base#noteOn',
  toBox: 'bench-scene#toBox',
  renew: 'bench-scene#renew',
  remove: 'bench-base#remove'
} as const;
/** The tool that sets one value of one kind (the template `value` of `bench-scene`, one per kind and value: `benchKits.ts`). */
export const valueTool = (kind: string, prop: string): string => `bench-scene#value.${kind}.${prop}`;
/** The bare id of a lasting name (`bench-scene#turn` → `turn`). */
const bareId = (name: string): string => name.slice(name.lastIndexOf('#') + 1);

/** The functions a goal line may use about the bench's groups on this scene (besides the scene's own names). */
const GROUP_FUNCTIONS = ['members', 'inGroup', 'memberCount', 'noteOf'] as const;

export interface SceneObjectOptions {
  readonly id: string;
  /** What the header says ("Migacz"). */
  readonly name: string;
  readonly drawing: Drawing;
  /** Values that stand (a drawn task); the seed of `random`. */
  readonly fixed?: Readonly<Record<string, number>> | null;
  readonly seed?: (() => number) | null;
  /** A stored state to start from: this object's snapshot, an old `WorldShot`, or an old `{ sign, shot }`. */
  readonly start?: unknown;
  /** Only looking (a replay): nothing is performed. */
  readonly locked?: boolean;
  /** The bench's kits as read (`benchKits.ts`): the options of kinds written there (or made by `fromCan`), and the lasting names of
   *  their tools — an option this object derives itself is named as the kits name it. Without them: the names of the original kits. */
  readonly kits?: Pick<BenchKitSet, 'tools' | 'options'> | null;
}

/** A member as this object keeps it: a part (by id) in a group. */
interface PartMember {
  readonly group: string;
  readonly part: string;
  readonly fields?: Readonly<Record<string, string>>;
}

/** The object's own state as stored: a `WorldShot` with what the bench added to its parts. */
interface SceneSnapshot extends WorldShot {
  readonly members?: readonly PartMember[];
  readonly notes?: Readonly<Record<string, string>>;
  readonly cards?: Readonly<Record<string, string>>;
}

export interface SceneBenchObject extends BenchObject {
  readonly program: Program;
  readonly drawing: Drawing;
  /** Tools read from the scene kit's DATA (a value of a kind, a kit action) — the frame adds them to the kits' tools. */
  tools(): readonly ToolSpec[];
  /** A goal line as the scene computes it (it may look back over time: `period(led1.i)`; and the group functions). */
  line(when: string): { readonly run: () => Val } | null;
  /** The thing the last `insert` made (thing first after laying it). */
  lastMade(): Address | null;
}

const word = (key: string, params?: Readonly<Record<string, string | number>>): string => tIn(appLang(), `scene.${key}`, params);
const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '');
const isAddr = (v: unknown): v is Address => typeof v === 'object' && v !== null && typeof (v as Address).object === 'string' && typeof (v as Address).at === 'object';
const point = (at: Address['at']): readonly [number, number] | null => {
  const p = at.point;
  return Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === 'number' && Number.isFinite(x)) ? [p[0] as number, p[1] as number] : null;
};

/** Units read in kilo and mega when large ("18 kΩ", "2,2 MΩ"); the rest as the inspector reads them (`numbers.ts`). */
const BIG: ReadonlySet<string> = new Set(['Ω', 'Hz', 'W', 'J', 'N', 'Pa']);
export function valueText(value: number, unit: string): string {
  const u = unit.trim();
  const a = Math.abs(value);
  if (!Number.isFinite(value) || a < 1000 || !BIG.has(u)) return quantityText(value, unit);
  const [k, p] = a >= 1e6 ? [1e6, 'M'] : [1e3, 'k'];
  return `${sigText(value / k, 3)}\u00a0${p}${u}`;
}

/** Build the object — `null` when the drawing is no scene with parts (a text lab is `textObject.ts`). */
export function sceneObject(options: SceneObjectOptions): SceneBenchObject | null {
  const { id, drawing } = options;
  const program = new Program(drawing.live, { fixed: options.fixed ?? undefined, random: options.seed ?? undefined });
  const world = program.world;
  const scene = world?.scene ?? null;
  const shop = program.workshop;
  if (world === null || scene === null || shop === null || program.text !== null) return null;
  program.settle();

  let members: PartMember[] = [];
  const notes = new Map<string, string>();
  let made: Address | null = null;
  /* 2026-12-23 (PROGRAM, WB-PROGRAM-13) — what a program's playback shows on the parts: their own values, to give back, and the world as
     the learner left it (the snapshot while it shows: the playback is never the learner's work) */
  const shownFrom = new Map<string, number>();
  let ownWorld: WorldShot | null = null;
  const listeners: Listeners = { current: new Set<() => void>() };
  const reveals = new Set<(at: Address) => void>();
  /* who hears of a change: the bench (through `subscribe`, at most every 100 ms while it runs) and the canvas (at once, `onChange`) */
  const changes = new Set<() => void>();
  const notify = () => { for (const hear of [...changes]) hear(); for (const hear of [...listeners.current]) hear(); };
  const locked = options.locked === true;

  /* -- what stands where ----------------------------------------------------------------------------------------------------- */

  const thingAt = (at: Address['at']): Thing | undefined => {
    const ref = str(at.part) || str(at.link);
    return ref === '' ? undefined : world.get(ref);
  };
  const addrsOf = (v: unknown): Address[] => (Array.isArray(v) ? v.filter((a): a is Address => isAddr(a) && a.object === id) : []);
  const kitOf = (kind: string): string => scene.spec.unit?.kits.find((k) => k.kinds.includes(kind))?.name ?? 'scene';
  const actionSpecs = (): readonly ActionSpec[] => scene.spec.unit?.actions ?? [];
  /** The value a part out of the box was chosen with (its entry's `prop`), and the values it may have. */
  const boxProp = (t: Thing): { readonly prop: string; readonly values: readonly number[] } | null => {
    const p = t.part === null ? undefined : scene.spec.parts[t.part];
    return p === undefined || p.prop === null || p.values.length === 0 ? null : { prop: p.prop, values: p.values };
  };
  const settable = (t: Thing, prop: string): boolean => world.canEdit(t, prop) || boxProp(t)?.prop === prop;
  const damageable = (t: Thing): boolean => (t.kind.spec.scene?.states ?? []).some((s) => s.damage);
  const boxable = (t: Thing): boolean => t.ends === null && world.movable(t) && (t.part !== null || world.fromTray(t));
  /** A part's name for a learner (the letters of an id say nothing): its own words, else its kind and its place ("Opornik Rb1"), else
   *  its kind and its number among the parts of that kind ("Opornik 3"). */
  const nameOf = (t: Thing): string => {
    const label = t.kind.spec.label;
    if (t.ends !== null) return label;
    const own = partName(scene, t.id);
    if (own !== t.id) return own;
    const place = t.place === null ? t.id : partName(scene, t.place.id);
    if (t.place !== null && place !== t.place.id) return word('object.at', { kind: label, place });
    const same = world.ordered().filter((x) => x.ends === null && x.kind === t.kind);
    return same.length <= 1 ? label : word('object.nth', { kind: label, n: same.indexOf(t) + 1 });
  };
  /** The part as a record for expressions: its values, `rot` (how far it is turned), its words. */
  const recordOf = (t: Thing): Val => {
    const fields: Record<string, Val> = { id: t.id, kind: t.kind.spec.name, label: t.kind.spec.label, name: nameOf(t), rot: toNum(t.env.turn ?? 0), turn: toNum(t.env.turn ?? 0) };
    for (const p of t.kind.spec.props) fields[p.name] = toNum(t.env[p.name]);
    for (const [k, v] of Object.entries(t.data)) if (!(k in fields)) fields[k] = v;
    for (const m of measurablesOf(scene, t)) fields[m.key] = scene.readValue(t.id, m.key);
    if (typeof t.env.state === 'string') fields.state = t.env.state;
    return makeRecord(fields);
  };
  const portRef = (a: Address, towards: Address | null): string | null => {
    const t = thingAt(a.at);
    if (t === undefined || t.ends !== null) return null;
    const ports = scene.portsOf(t);
    const named = str(a.at.port);
    if (named !== '') return ports.find((p) => p.name === named)?.ref ?? null;
    if (ports.length <= 1) return ports[0]?.ref ?? null;
    /* several terminals and none named: the free one nearest to the other end */
    const other = towards === null ? undefined : thingAt(towards.at);
    const ox = other === undefined ? toNum(t.env.x) : toNum(other.env.x);
    const oy = other === undefined ? toNum(t.env.y) : toNum(other.env.y);
    const free = ports.filter((p) => p.max === 0 || scene.used(p.ref) < p.max);
    const pool = free.length > 0 ? free : ports;
    return pool.reduce((x, y) => (Math.hypot(x.x - ox, x.y - oy) <= Math.hypot(y.x - ox, y.y - oy) ? x : y)).ref;
  };

  /* -- the steps ------------------------------------------------------------------------------------------------------------- */

  const steps = new Set<StepName>(['mark', 'set', 'move', 'remove', 'renew', 'write', 'find', 'show']);
  if (scene.drawKinds().length > 0) steps.add('connect');
  if (scene.spec.parts.length > 0 || scene.trayed().length > 0 || scene.spec.cards.length > 0) steps.add('insert');
  if (program.sim !== null) steps.add('run');
  if (scene.marks.any) steps.add('check');

  /** An expression of a tool's step over its names (`a.R`, `R`, `(a.rot + 90) % 360`): `a` and `b` are the parts as records. */
  const evaluate = (source: string, names: Readonly<Record<string, unknown>>, a: Thing | undefined): Val | null => {
    const made2 = compile(source, { lists: true, known: () => true });
    if (isExprError(made2)) return null;
    const env = envOf(names);
    if (a !== undefined) env.a = recordOf(a);
    return made2.run(env);
  };
  /** The tool's names for an expression: numbers, choices ("18000" stays a number), the first part of an address list as a record. */
  const envOf = (names: Readonly<Record<string, unknown>>): Env => {
    const env: Env = Object.create(null) as Env;
    for (const [k, v] of Object.entries(names)) {
      if (typeof v === 'number') env[k] = v;
      /* a choice is written as text ("18000"): a number stays a number */
      else if (typeof v === 'string') env[k] = v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : v;
      else if (typeof v === 'boolean') env[k] = v ? 1 : 0;
      else {
        const one = addrsOf(v)[0];
        const t = one === undefined ? undefined : thingAt(one.at);
        if (t !== undefined) env[k] = recordOf(t);
      }
    }
    return env;
  };

  /** One value of one part: turning, a value of its kind (in its limits, or one of the box's values), a field. */
  const setOne = (t: Thing, prop: string, raw: Val): boolean => {
    if (prop === 'rot' || prop === 'turn') {
      const to = toNum(raw);
      if (!Number.isFinite(to)) return false;
      if (((Math.round(to / 90) % 4) + 4) % 4 === ((Math.round(toNum(t.env.turn) / 90) % 4) + 4) % 4) return true;
      return world.canTurn(t) && shop.mutate((w) => w.turn(t, to));
    }
    if ((t.kind.spec.scene?.fields ?? []).some((f) => f.name === prop)) return world.canWrite(t, prop) && (shop.write(t, prop, str(raw)) || (t.written[prop] ?? '') === str(raw));
    const v = toNum(raw);
    if (!Number.isFinite(v) || !t.kind.props.has(prop)) return false;
    if (world.canEdit(t, prop)) {
      if (toNum(t.env[prop]) === v) return true;
      shop.endEdit();
      const done = shop.editProp(t, prop, v);
      shop.endEdit();
      return done;
    }
    const box = boxProp(t);
    if (box === null || box.prop !== prop) return false;
    /* a part out of the box keeps the box's choice: the nearest of its values */
    const near = box.values.reduce((x, y) => (Math.abs(y - v) < Math.abs(x - v) ? y : x));
    if (toNum(t.env[prop]) === near) return true;
    return shop.mutate((w) => w.setProp(t, prop, near, 'rule'));
  };

  const hasPlaces = (): boolean => world.ordered().some((x) => scene.sceneOf(x)?.slot != null);
  const memberIn = (part: string, group: string) => members.some((m) => m.part === part && m.group === group);

  const perform = (step: Step, names: Readonly<Record<string, readonly Address[] | number | string>>): boolean => {
    if (locked) return false;
    /* the learner's own step: what a program shows goes first (WB-PROGRAM-13) */
    unshow();
    const done = performStep(step, names);
    if (done) { program.settle(); notify(); }
    return done;
  };

  const performStep = (step: Step, names: Readonly<Record<string, readonly Address[] | number | string>>): boolean => {
    const value = (name: string): unknown => names[name];
    if ('mark' in step) {
      const group = str(value(step.in)) || step.in;
      if (group === '') return false;
      const fields: Record<string, string> = {};
      for (const [k, source] of Object.entries(step.fields ?? {})) fields[k] = str(evaluate(source, names, undefined));
      let any = false;
      for (const a of addrsOf(value(step.mark))) {
        const t = thingAt(a.at);
        if (t === undefined || t.ends !== null || t.tray) continue;
        const was = str(a.at.group);
        /* `mark` only puts the part into `group`: a mark it has stays where it is (a tool that gives a mark to another group marks it
           there and then removes `a`, as `bench-base#give` does). A mark of another group whose part is already in this one is there:
           done, so the next step may take the old one away; a mark into its own group is nothing to do. */
        if (memberIn(t.id, group)) { if (Object.keys(fields).length > 0) { members = members.map((m) => (m.part === t.id && m.group === group ? { ...m, fields } : m)); any = true; } else if (was !== '' && was !== group) any = true; continue; }
        members = [...members, { group, part: t.id, ...(Object.keys(fields).length > 0 ? { fields } : {}) }];
        any = true;
      }
      return any;
    }
    if ('connect' in step) {
      const a = addrsOf(value(step.connect[0]))[0];
      const b = addrsOf(value(step.connect[1]))[0];
      if (a === undefined || b === undefined) return false;
      const kinds = scene.drawKinds();
      const asked = step.as === undefined ? '' : str(value(step.as)) || step.as;
      const kind = kinds.includes(asked) ? asked : scene.drawKind !== null && kinds.includes(scene.drawKind) ? scene.drawKind : kinds[0] ?? '';
      const ra = portRef(a, b);
      const rb = portRef(b, a);
      if (ra === null || rb === null || kind === '') { program.say(word('connect.unknownPort'), 'miss'); return false; }
      const no = scene.cannotConnect(kind, ra, rb, 'hand');
      if (no !== null) { program.say(word(`connect.${no}`), 'miss'); return false; }
      return shop.connect(kind, ra, rb);
    }
    if ('insert' in step) {
      const what = str(value(step.insert));
      const place = addrsOf(value(step.at ?? 'a'))[0] ?? addrsOf(value('p'))[0] ?? null;
      return insert(what, place, names);
    }
    if ('set' in step) {
      let any = false;
      for (const [key, source] of Object.entries(step.set)) {
        const dot = key.indexOf('.');
        const who = dot < 0 ? 'a' : key.slice(0, dot);
        const prop = dot < 0 ? key : key.slice(dot + 1);
        for (const a of addrsOf(value(who))) {
          const field = str(a.at.field);
          const t = thingAt(a.at);
          if (t === undefined) continue;
          const v = evaluate(source, names, t);
          if (v === null) continue;
          if (setOne(t, field !== '' && (prop === 'text' || prop === 'value') ? field : prop, v)) any = true;
        }
      }
      return any;
    }
    if ('move' in step) {
      const to = addrsOf(value(step.to))[0];
      let any = false;
      for (const a of addrsOf(value(step.move))) {
        const t = thingAt(a.at);
        if (t === undefined || t.ends !== null) continue;
        if (moveOne(t, to ?? null, step.as === undefined ? null : str(value(step.as)) || step.as, names)) any = true;
      }
      return any;
    }
    if ('remove' in step) {
      let any = false;
      for (const a of addrsOf(value(step.remove))) {
        const group = str(a.at.group);
        const slot = str(a.at.slot);
        const field = str(a.at.field);
        const t = thingAt(a.at);
        if (group !== '' && t !== undefined) { if (memberIn(t.id, group)) { members = members.filter((m) => !(m.part === t.id && m.group === group)); any = true; } continue; }
        if (slot !== '') { if (placeCard(program, null, slot)) any = true; continue; }
        if (t === undefined) continue;
        if (field !== '') { if (shop.write(t, field, '')) any = true; continue; }
        const gone = boxable(t) ? shop.toBox(t) : world.canRemove(t) && shop.removeThing(t);
        if (!gone) continue;
        any = true;
        const left = new Set(world.ordered().map((x) => x.id));
        members = members.filter((m) => left.has(m.part));
        for (const k of [...notes.keys()]) if (!left.has(k)) notes.delete(k);
      }
      return any;
    }
    if ('renew' in step) {
      let any = false;
      for (const a of addrsOf(value(step.renew))) {
        const t = thingAt(a.at);
        if (t === undefined || t.ends !== null) continue;
        shop.renew(t);
        any = true;
      }
      return any;
    }
    if ('write' in step) {
      const given = value(step.text);
      const said = (typeof given === 'string' || typeof given === 'number' ? str(given) : step.text).slice(0, 400);
      let any = false;
      for (const a of addrsOf(value(step.write))) {
        const t = thingAt(a.at);
        if (t === undefined) continue;
        const field = str(a.at.field);
        if (field !== '') { if (shop.write(t, field, said) || (t.written[field] ?? '') === said) any = true; continue; }
        if (said.trim() === '') { if (notes.delete(t.id)) any = true; } else if (notes.get(t.id) !== said) { notes.set(t.id, said); any = true; }
      }
      return any;
    }
    if ('run' in step) {
      if (program.sim === null) return false;
      const going = program.status === 'running' || program.sleeping;
      if (step.run === 'start') program.act('run');
      else if (step.run === 'pause') program.act('pause');
      else if (step.run === 'step') program.single();
      else { program.restart(); if (going) program.act('run'); }
      program.wake();
      return true;
    }
    if ('check' in step) { shop.check(); return true; }
    /* find, show (view only: the bench draws them through `BenchView`), and what the bench does itself */
    return 'find' in step || 'show' in step;
  };

  /** A THING OF THE STOCK at a place: a part of the box, a thing lying in the scene's box, a name card on a blank callout. */
  const insert = (what: string, place: Address | null, names: Readonly<Record<string, unknown>>): boolean => {
    const colon = what.indexOf(':');
    const sort = colon < 0 ? 'part' : what.slice(0, colon);
    const key = colon < 0 ? what : what.slice(colon + 1);
    const into = place === null ? undefined : thingAt(place.at);
    const at = place === null ? null : point(place.at);
    if (sort === 'card') {
      const slot = place === null ? '' : str(place.at.slot);
      if (slot === '' || !placeCard(program, key, slot)) return false;
      program.touchedByUser();
      return true;
    }
    if (sort === 'tray') {
      const t = world.get(key);
      if (t === undefined || !t.tray) return false;
      const done = into !== undefined ? shop.put(t, into) : at !== null ? shop.lay(t, at[0], at[1]) : false;
      if (done) made = { object: id, at: { part: t.id } };
      return done;
    }
    const index = Number(key);
    const entry = Number.isInteger(index) ? scene.spec.parts[index] : undefined;
    if (entry === undefined || world.left(index) <= 0) return false;
    const chosen = names.value ?? (entry.prop === null ? undefined : names[entry.prop]);
    const v = typeof chosen === 'number' ? chosen : typeof chosen === 'string' && chosen !== '' && Number.isFinite(Number(chosen)) ? Number(chosen) : null;
    const free = world.kinds.get(entry.kind)?.spec.scene?.drag === true;
    /* a place is a free place (a socket), or a point where a part that is laid freely may lie; a scene without places sets it itself */
    if (place !== null && into === undefined && at === null) return false;
    if (into !== undefined && scene.sceneOf(into)?.slot == null) return false;
    if (into === undefined && at !== null && !free && hasPlaces()) { program.say(word('box.noPlace'), 'miss'); return false; }
    const t = shop.take(index, v, into ?? (at !== null && free ? at : null));
    if (t === null) { program.say(word('box.noPlace'), 'miss'); return false; }
    made = { object: id, at: { part: t.id } };
    return true;
  };

  /** A free point of the scene for a thing laid without a touch: the middle of its frame, else the nearest spot no part covers. */
  const freePoint = (): readonly [number, number] => {
    const box = scene.frameBox;
    const mid: readonly [number, number] = [box.x + box.w / 2, box.y + box.h / 2];
    const step = Math.max(1, Math.min(box.w, box.h) / 9);
    const taken = scene.elements().map((t) => ({ x: toNum(t.env.x), y: toNum(t.env.y), size: scene.sizeOf(t) }));
    const free = (x: number, y: number) => taken.every((o) => Math.abs(o.x - x) > o.size[0] / 2 + step * 0.8 || Math.abs(o.y - y) > o.size[1] / 2 + step * 0.8);
    for (let ring = 0; ring <= 4; ring += 1) for (let i = -ring; i <= ring; i += 1) for (let j = -ring; j <= ring; j += 1) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
      const x = mid[0] + i * step;
      const y = mid[1] + j * step;
      if (free(x, y)) return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
    }
    return mid;
  };

  /**
   * WHERE A THING OF THE STOCK CAN BE LAID (WB-SCENE-15) — the places the hand lights and the import check tries it at, so that nobody
   * outside builds a scene's addresses: a name card on the blank callouts (the empty ones; when all are full, the others — it takes
   * their place), a part or a thing of the box into the free places that take its kind (when none is free, the full ones — laying there
   * replaces), and one free point for a thing that may lie freely, for a thing of the box, and in a scene without places.
   */
  const insertPlaces = (stockId: string): readonly Address[] => {
    const colon = stockId.indexOf(':');
    const sort = colon < 0 ? 'part' : stockId.slice(0, colon);
    const key = colon < 0 ? stockId : stockId.slice(colon + 1);
    const at = (where: Record<string, unknown>): Address => ({ object: id, at: where });
    if (sort === 'card') {
      if (!scene.spec.cards.some((c) => c.id === key)) return [];
      const blanks = scene.spec.callouts.filter((c) => c.blank);
      const empty = blanks.filter((c) => !scene.cards.has(c.id));
      return (empty.length > 0 ? empty : blanks.filter((c) => scene.cards.get(c.id) !== key)).map((c) => at({ slot: c.id }));
    }
    const lying = sort === 'tray' ? world.get(key) : undefined;
    if (sort === 'tray' && lying?.tray !== true) return [];
    const index = Number(key);
    if (sort === 'part' && (!Number.isInteger(index) || scene.spec.parts[index] === undefined || world.left(index) <= 0)) return [];
    if (sort !== 'part' && sort !== 'tray') return [];
    const kind = lying !== undefined ? lying.kind.spec.name : scene.spec.parts[index]!.kind;
    const takes = scene.elements().filter((t) => {
      const slot = scene.sceneOf(t)?.slot ?? null;
      return slot !== null && t.lock !== true && (slot.accepts.length === 0 || slot.accepts.includes(kind));
    });
    const empty = takes.filter((t) => t.contents.length === 0);
    const places = (empty.length > 0 ? empty : takes).map((t) => at({ part: t.id }));
    const free = world.kinds.get(kind)?.spec.scene?.drag === true;
    return free || lying !== undefined || !hasPlaces() ? [...places, at({ point: freePoint() })] : places;
  };

  /** A part to another place: into a place, onto a point, or onto a partner (the kit's action between the two). */
  const moveOne = (t: Thing, to: Address | null, named: string | null, names: Readonly<Record<string, unknown>>): boolean => {
    const actions = world.actions;
    const target = to === null ? undefined : thingAt(to.at);
    const at = to === null ? null : point(to.at);
    const runAction = (b: Thing | null): boolean => {
      if (actions === null) return false;
      const offers = actions.offers(t, b).filter((o) => (b === null) !== o.two);
      const offer = named === null || named === '' ? (offers.length === 1 ? offers[0] : undefined) : offers.find((o) => o.name === named || bareId(named) === o.name);
      if (offer === undefined) return false;
      const amount = offer.ask === null ? null : (() => { const spec = actionSpecs().find((s) => s.name === offer.name)?.ask ?? null; const v = spec === null ? undefined : names[spec.name]; return typeof v === 'number' ? v : typeof v === 'string' && v !== '' ? Number(v) : null; })();
      return shop.act(offer.name, t, b, amount !== null && Number.isFinite(amount) ? amount : null);
    };
    if (target === t || (to === null && named !== null)) return runAction(null);
    if (target !== undefined) {
      if (scene.sceneOf(target)?.slot != null && world.canPut(t, target)) return shop.put(t, target);
      return runAction(target);
    }
    if (at !== null) {
      if (world.movable(t) && (t.part !== null || t.kind.spec.scene?.drag === true)) return shop.lay(t, at[0], at[1]);
      if (!world.canDrag(t)) return false;
      return shop.mutate((w) => w.drag(t, at[0], at[1]));
    }
    return false;
  };

  /* -- what a thing is, what it offers, how it reads -------------------------------------------------------------------------- */

  const kindsAt = (a: Address): readonly string[] => {
    const at = a.at;
    if (point(at) !== null) return ['place', 'point'];
    if (str(at.slot) !== '') return scene.cards.has(str(at.slot)) ? ['slot', 'place', 'part'] : ['slot', 'place'];
    const t = thingAt(at);
    if (t === undefined) return [];
    if (str(at.group) !== '') return ['mark'];
    if (str(at.field) !== '') return ['field'];
    if (str(at.port) !== '') return ['port'];
    const kind = t.kind.spec.name;
    if (t.ends !== null) return [kind, 'link'];
    return [kind, 'part', ...(scene.sceneOf(t)?.slot != null ? ['place'] : []), ...(t.tray ? ['stock'] : [])];
  };

  /** A name as the bench's kits hold it: the same lasting name, else the tool of the same id in another kit, else as it is. */
  const resolve = (name: string): string => {
    const all = options.kits?.tools;
    if (all === undefined || all.has(name)) return name;
    const id2 = bareId(name);
    let hit: string | null = null;
    for (const k of all.keys()) if (bareId(k) === id2) hit = k;
    return hit ?? name;
  };
  /** The options the kits give a kind (written in its kit, or made by the rule `fromCan` from its `can` and the kit's actions). */
  const declared = (t: Thing): readonly string[] | null => options.kits?.options?.get(t.kind.spec.name) ?? null;
  /** The value a part was chosen with out of the box (the scene's `parts[].prop`, not its kind's `can`): offered first, beside any written options. */
  const boxValues = (t: Thing): string[] => { const b = boxProp(t); return b === null || world.canEdit(t, b.prop) ? [] : [resolve(valueTool(t.kind.spec.name, b.prop))]; };

  const optionsAt = (a: Address): readonly string[] => {
    const at = a.at;
    if (str(at.slot) !== '') return scene.cards.has(str(at.slot)) ? [SCENE_TOOL.toBox] : [];
    const t = thingAt(at);
    if (t === undefined || str(at.group) !== '' || str(at.port) !== '') return [];
    if (str(at.field) !== '') return world.canWrite(t, str(at.field)) ? [SCENE_TOOL.note] : [];
    const own = declared(t);
    if (own !== null) return [...new Set([...boxValues(t), ...own])];
    const kind = t.kind.spec.name;
    const out: string[] = [];
    if (t.ends === null) {
      for (const p of t.kind.spec.props) if (settable(t, p.name)) out.push(valueTool(kind, p.name));
      if (t.kind.spec.scene?.turn === true) out.push(SCENE_TOOL.turn);
      for (const s of actionSpecs()) if (s.on.includes(kind)) out.push(`${kitOf(kind)}#${s.name}`);
    }
    out.push(SCENE_TOOL.note);
    if (t.ends === null && damageable(t)) out.push(SCENE_TOOL.renew);
    if (t.ends !== null) { if (world.canRemove(t)) out.push(SCENE_TOOL.remove); } else if (boxable(t) || world.canRemove(t)) out.push(SCENE_TOOL.toBox);
    return [...new Set(out.map(resolve))];
  };

  /** The main value of a part for its chip: a value one sets, else its caption, else its state. */
  const mainValue = (t: Thing): string => {
    const prop = t.kind.spec.props.find((p) => settable(t, p.name));
    if (prop !== undefined) return valueText(toNum(t.env[prop.name]), prop.unit);
    const caption = scene.captionOf(t);
    if (caption !== '') return caption.split('\n')[0]!;
    const st = stateOf(scene, t.env.state, word, t);
    return st === null ? '' : st.label;
  };

  const properties = (a: Address): readonly { readonly label: string; readonly value: string }[] => {
    const at = a.at;
    const slot = str(at.slot);
    if (slot !== '') {
      const card = scene.cards.get(slot);
      return [{ label: word('object.slot'), value: card === undefined ? '' : scene.spec.cards.find((c) => c.id === card)?.text ?? '' }];
    }
    const t = thingAt(at);
    if (t === undefined) return [];
    const field = str(at.field);
    if (field !== '') {
      const f = scene.sceneOf(t)?.fields.find((x) => x.name === field);
      return [{ label: word('object.of', { part: nameOf(t), what: f?.label || field }), value: t.written[field] ?? '' }];
    }
    const port = str(at.port);
    if (port !== '') {
      const ref = `${t.id}.${port}`;
      const branch = t.kind.spec.scene?.model?.branches[0];
      const across = branch === undefined ? null : quantityOf(scene, t.kind.spec, branch.across);
      const through = branch === undefined ? null : quantityOf(scene, t.kind.spec, branch.through);
      const level = scene.levelAt(ref);
      const flow = scene.flowAt(ref);
      return [
        { label: word('inspect.port', { part: nameOf(t), port }), value: level === undefined ? '' : quantityText(level, across?.unit ?? scene.spec.unit?.domains[0]?.across.unit ?? '') },
        ...(flow === undefined ? [] : [{ label: word('inspect.flow'), value: quantityText(flow, through?.unit ?? scene.spec.unit?.domains[0]?.through?.unit ?? '') }])
      ];
    }
    const out: { label: string; value: string }[] = [];
    if (t.ends !== null) {
      const ends = t.ends.map((e) => { const x = world.get(e.split('.')[0] ?? ''); return x === undefined ? e : e.includes('.') ? word('object.of', { part: nameOf(x), what: e.split('.')[1] ?? '' }) : nameOf(x); });
      out.push({ label: nameOf(t), value: ends.join(' – ') });
    } else out.push({ label: nameOf(t), value: mainValue(t) });
    const st = stateOf(scene, t.env.state, word, t);
    if (st !== null && st.label !== '' && st.quiet !== true) out.push({ label: word('object.state'), value: st.label });
    for (const m of measurablesOf(scene, t)) {
      const v = scene.readValue(t.id, m.key);
      out.push({ label: m.label, value: Number.isFinite(v) ? quantityText(v, m.unit) : '–' });
    }
    for (const p of t.kind.spec.props) if (settable(t, p.name)) out.push({ label: p.label || p.name, value: valueText(toNum(t.env[p.name]), p.unit) });
    for (const [k, v] of Object.entries(t.data)) if (k !== 'text' && k !== 'key' && k !== 'role') out.push({ label: scene.spec.unit?.labels[k] ?? k, value: v });
    const note = notes.get(t.id);
    if (note !== undefined) out.push({ label: word('object.note'), value: note });
    return out;
  };

  const words = (a: Address): string => {
    const at = a.at;
    const p = point(at);
    if (p !== null) return word('object.point');
    const slot = str(at.slot);
    if (slot !== '') return scene.spec.callouts.find((c) => c.id === slot)?.text || word('object.slot');
    const t = thingAt(at);
    if (t === undefined) return '';
    const group = str(at.group);
    if (group !== '') return word('object.mark', { part: nameOf(t) });
    if (str(at.port) !== '') return word('inspect.port', { part: nameOf(t), port: str(at.port) });
    if (str(at.field) !== '') return word('object.of', { part: nameOf(t), what: scene.sceneOf(t)?.fields.find((f) => f.name === str(at.field))?.label || str(at.field) });
    /* the chip of the bench is these words and the first value ("Opornik Rb1 · 18 kΩ") */
    return nameOf(t);
  };

  /** FIND: `"1"` is every place (the contract, WB-KITS-1: the import check tries the tools on them); an expression over `it` and the
   *  tool's names (`it.kind == a.kind && it.R > 1000`); else words in a part's name, kind or id. */
  const find = (query: string, names?: Readonly<Record<string, readonly Address[] | number | string>>): readonly Address[] => {
    const q = query.trim();
    if (q === '') return [];
    const all = world.ordered().filter((t) => !t.tray);
    const addrOf = (t: Thing): Address => ({ object: id, at: t.ends === null ? { part: t.id } : { link: t.id } });
    if (q === '1') return all.map(addrOf);
    const made2 = compile(q, { lists: true, known: () => true });
    if (!isExprError(made2) && made2.reads.includes('it')) {
      const env = envOf(names ?? {});
      return all.filter((t) => { env.it = recordOf(t); const v = made2.run(env); return typeof v === 'number' ? v !== 0 && !Number.isNaN(v) : typeof v === 'string' ? v !== '' : false; }).map(addrOf);
    }
    const low = q.toLocaleLowerCase();
    return all.filter((t) => [nameOf(t), t.kind.spec.label, t.kind.spec.name, t.id, scene.captionOf(t)].some((w) => w.toLocaleLowerCase().includes(low))).map(addrOf);
  };

  const stock = () => [
    ...scene.spec.parts.map((p, i) => {
      const left = world.left(i);
      return { id: `part:${i}`, label: p.label || world.kinds.get(p.kind)?.spec.label || p.kind, icon: p.kind, left: Number.isFinite(left) ? left : null };
    }),
    ...scene.trayed().map((t) => ({ id: `tray:${t.id}`, label: scene.textOf(t), icon: t.kind.spec.name, left: 1 })),
    ...scene.spec.cards.filter((c) => ![...scene.cards.values()].includes(c.id)).map((c) => ({ id: `card:${c.id}`, label: c.text, icon: 'card', left: 1 }))
  ];

  const layers = () => {
    const out: { id: string; label: string }[] = [];
    if (program.controls.some((c) => c.type === 'readout')) out.push({ id: 'readouts', label: word('object.readouts') });
    if (scene.spec.scopes.length > 0) out.push({ id: 'scopes', label: word('object.scopes') });
    for (const t of scene.elements()) for (const m of measurablesOf(scene, t)) out.push({ id: `${t.id}.${m.key}`, label: word('object.of', { part: nameOf(t), what: m.label }) });
    return out;
  };

  const benchMembers = (): readonly BenchMember[] => {
    const here = new Set(world.ordered().map((t) => t.id));
    return members.filter((m) => here.has(m.part)).map((m) => ({ group: m.group, at: { object: id, at: { part: m.part } }, ...(m.fields === undefined ? {} : { fields: m.fields }) }));
  };

  /* -- goals: the scene's names, and the bench's groups on its parts --------------------------------------------------------- */

  const groupIdOf = (g: Val, groups: readonly BenchGroup[]): string => {
    const s = str(g);
    const low = s.toLocaleLowerCase();
    return groups.find((x) => x.id === s)?.id ?? groups.find((x) => x.name.toLocaleLowerCase() === low || x.letter === s)?.id ?? s;
  };
  let lastGroups: readonly BenchGroup[] = [];
  const groupFunctions = (groups: readonly BenchGroup[]): Map<string, KitFunction> => {
    const partsOf = (g: Val): string[] => { const gid = groupIdOf(g, groups); return benchMembers().filter((m) => m.group === gid).map((m) => str(m.at.at.part)); };
    return new Map<string, KitFunction>([
      ['members', { min: 1, max: 1, live: true, run: ([g]) => partsOf(g ?? '') }],
      ['memberCount', { min: 1, max: 1, live: true, run: ([g]) => partsOf(g ?? '').length }],
      ['inGroup', { min: 2, max: 2, live: true, run: ([p, g]) => (partsOf(g ?? '').includes(str(p)) ? 1 : 0) }],
      ['noteOf', { min: 1, max: 1, live: true, run: ([p]) => notes.get(str(p)) ?? '' }]
    ]);
  };

  const env = (view: Pick<BenchView, 'groups' | 'members'>) => {
    lastGroups = view.groups;
    return { names: program.env as Readonly<Record<string, unknown>>, functions: groupFunctions(view.groups) as ReadonlyMap<string, unknown> };
  };

  const line = (when: string): { readonly run: () => Val } | null => {
    const mentions = GROUP_FUNCTIONS.some((f) => new RegExp(`(^|[^\\p{L}\\p{N}_.])${f}\\s*\\(`, 'u').test(when));
    if (!mentions) {
      const e = program.compile(when, 'bench.goal', [], true);
      return e === null ? null : { run: () => e.run(program.env) };
    }
    const e = compile(when, { known: () => true, lists: true, functions: groupFunctions(lastGroups) });
    if (isExprError(e)) return null;
    return { run: () => e.run(program.env) };
  };

  /* -- tools read from the scene kit's data ---------------------------------------------------------------------------------- */

  const tools = (): readonly ToolSpec[] => {
    const out = new Map<string, ToolSpec>();
    for (const k of world.spec.kinds) {
      if (k.scene?.link != null) continue;
      const fromBox = scene.spec.parts.filter((p) => p.kind === k.name && p.prop !== null);
      for (const p of k.props) {
        const editable = world.spec.allow.edit && k.edit.includes(p.name);
        const values = [...new Set(fromBox.filter((b) => b.prop === p.name).flatMap((b) => b.values))].sort((x, y) => x - y);
        if (!editable && values.length === 0) continue;
        const name = valueTool(k.name, p.name);
        const ask: Ask = editable
          ? { name: 'v', label: p.label || p.name, number: true, unit: p.unit, ...(p.min === null ? {} : { min: Number.isFinite(Number(p.min)) ? Number(p.min) : p.min }), ...(p.max === null ? {} : { max: Number.isFinite(Number(p.max)) ? Number(p.max) : p.max }), ...(p.step === null ? {} : { step: p.step }), value: `a.${p.name}` }
          : { name: 'v', label: p.label || p.name, choose: values.map((v) => ({ id: String(v), label: valueText(v, p.unit) })), value: `a.${p.name}` };
        out.set(name, { id: name, label: p.label || p.name, icon: 'value', on: [k.name], with: null, when: null, why: '', ask: [ask], do: [{ set: { [`a.${p.name}`]: 'v' } }], keep: false, say: '', kit: 'bench-scene' });
      }
    }
    for (const s of actionSpecs()) {
      const kit = kitOf(s.on[0] ?? '');
      const name = `${kit}#${s.name}`;
      const ask: Ask[] = s.ask === null ? [] : [{ name: s.ask.name, label: s.ask.label, number: true, unit: s.ask.unit, min: s.ask.min, max: s.ask.max, ...(s.ask.step === null ? {} : { step: s.ask.step }), value: s.ask.value }];
      out.set(name, { id: name, label: s.label, icon: 'action', on: s.on, with: s.with, when: null, why: '', ask, do: [{ move: 'a', to: s.with === null ? 'a' : 'b', as: s.name }], keep: false, say: '', kit });
    }
    return [...out.values()];
  };

  /* -- stored state ---------------------------------------------------------------------------------------------------------- */

  /*
   * WHAT IS STORED BUT CANNOT BE SHOWN (WB-SCENE-16) — a thing of a kind today's kits do not have, a connection whose end is such a
   * thing, more than the world takes, a value its kind no longer knows, and the groups, notes and name cards of those: kept as they
   * came and written back with every snapshot, so that a kit that knows them again shows them. Nothing the learner made is lost
   * because a kit changed.
   */
  let unshown: { things: ThingShot[]; props: Map<string, { readonly thing: Thing; readonly values: Readonly<Record<string, number>> }>; members: PartMember[]; notes: Map<string, string>; cards: Map<string, string> } =
    { things: [], props: new Map(), members: [], notes: new Map(), cards: new Map() };

  const snapshot = (): SceneSnapshot => {
    const shot = ownWorld ?? program.worldSnapshot() ?? { things: [] };
    const here = new Set(world.ordered().map((t) => t.id));
    const kept = members.filter((m) => here.has(m.part));
    /* a kept thing whose id a new thing took meanwhile goes back under a free one (only a connection can meet that: ids are per kind) */
    const taken = new Set([...here, ...shot.things.map((t) => t.id)]);
    for (const [i, t] of unshown.things.entries()) {
      if (!taken.has(t.id)) { taken.add(t.id); continue; }
      let n = 2;
      while (taken.has(`${t.id}~${n}`)) n += 1;
      const id = `${t.id}~${n}`;
      taken.add(id);
      const note = unshown.notes.get(t.id);
      if (note !== undefined) { unshown.notes.delete(t.id); unshown.notes.set(id, note); }
      unshown.members = unshown.members.map((m) => (m.part === t.id ? { ...m, part: id } : m));
      unshown.things[i] = { ...t, id };
    }
    const things = unshown.props.size === 0 ? shot.things : shot.things.map((t) => {
      const extra = unshown.props.get(t.id);
      return extra === undefined || world.get(t.id) !== extra.thing ? t : { ...t, props: { ...Object.fromEntries(Object.entries(extra.values).filter(([k]) => !(k in t.props))), ...t.props } };
    });
    const allMembers = [...kept.map((m) => ({ ...m })), ...unshown.members.filter((m) => !here.has(m.part))];
    const allNotes = { ...Object.fromEntries([...unshown.notes].filter(([k]) => !here.has(k))), ...Object.fromEntries(notes) };
    const allCards = { ...Object.fromEntries([...unshown.cards].filter(([slot]) => !scene.cards.has(slot))), ...Object.fromEntries(scene.cards) };
    return {
      ...shot,
      things: [...things, ...unshown.things],
      ...(allMembers.length === 0 ? {} : { members: allMembers }),
      ...(Object.keys(allNotes).length === 0 ? {} : { notes: allNotes }),
      ...(Object.keys(allCards).length === 0 ? {} : { cards: allCards })
    };
  };

  const loadState = (state: unknown): void => {
    /* what is loaded is the learner's own: nothing a program showed is given back over it */
    shownFrom.clear();
    ownWorld = null;
    const raw = typeof state === 'object' && state !== null && !Array.isArray(state) && typeof (state as { sign?: unknown }).sign === 'string' && typeof (state as { shot?: unknown }).shot === 'object'
      ? (state as { shot: unknown }).shot : state;
    const read = readShot(raw);
    /* "nothing stored" is not "stored empty": a scene the learner emptied stays empty (on load, on undo, after a tool that failed) */
    const listed = Array.isArray(raw) ? raw : typeof raw === 'object' && raw !== null && Array.isArray((raw as { things?: unknown }).things) ? (raw as { things: unknown[] }).things : null;
    const shot = read ?? (listed !== null && listed.length === 0 ? { things: [] } : world.initialShot());
    shop.load(shot);
    const r = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
    const here = new Set(world.ordered().map((t) => t.id));
    /* what was stored and cannot be shown now is kept as it came (WB-SCENE-16) */
    const extra = new Map<string, { readonly thing: Thing; readonly values: Readonly<Record<string, number>> }>();
    for (const t of read?.things ?? []) {
      const now = here.has(t.id) ? world.get(t.id) : undefined;
      if (now === undefined || now.kind.spec.name !== t.kind) continue;
      const own = Object.fromEntries(Object.entries(t.props).filter(([k]) => !now.kind.props.has(k)));
      if (Object.keys(own).length > 0) extra.set(t.id, { thing: now, values: own });
    }
    const away = new Set<string>();
    unshown = { things: (read?.things ?? []).filter((t) => { if (here.has(t.id) || away.has(t.id)) return false; away.add(t.id); return true; }), props: extra, members: [], notes: new Map(), cards: new Map() };
    members = [];
    for (const m of (Array.isArray(r.members) ? r.members : []).slice(0, 400)) {
      if (typeof m !== 'object' || m === null) continue;
      const o = m as Record<string, unknown>;
      const group = str(o.group).slice(0, 64);
      const part = str(o.part).slice(0, 32);
      if (group === '' || part === '') continue;
      const fields = typeof o.fields === 'object' && o.fields !== null && !Array.isArray(o.fields)
        ? Object.fromEntries(Object.entries(o.fields as Record<string, unknown>).slice(0, 12).filter((e): e is [string, string] => typeof e[1] === 'string').map(([k, v]) => [k.slice(0, 32), v.slice(0, 200)])) : null;
      const one: PartMember = { group, part, ...(fields === null || Object.keys(fields).length === 0 ? {} : { fields }) };
      if (here.has(part)) members.push(one);
      else if (away.has(part)) unshown.members.push(one);
    }
    notes.clear();
    if (typeof r.notes === 'object' && r.notes !== null && !Array.isArray(r.notes)) for (const [k, v] of Object.entries(r.notes as Record<string, unknown>).slice(0, 200)) {
      if (typeof v !== 'string') continue;
      if (here.has(k)) notes.set(k, v.slice(0, 400));
      else if (away.has(k)) unshown.notes.set(k, v.slice(0, 400));
    }
    scene.cards.clear();
    if (typeof r.cards === 'object' && r.cards !== null && !Array.isArray(r.cards)) for (const [slot, card] of Object.entries(r.cards as Record<string, unknown>).slice(0, 200)) {
      if (typeof card === 'string' && !placeCard(program, card, slot)) unshown.cards.set(slot.slice(0, 64), card.slice(0, 64));
    }
    program.touch('#cards');
    program.settle();
  };

  if (options.start !== undefined && options.start !== null) loadState(options.start);

  /* -- driven by a program beside it (PROGRAM, WB-PROGRAM-13) -------------------------------------------------------------- */

  const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : null);
  const valueParts = (): DrivenValue[] => world.ordered().filter((t) => t.ends === null && !t.tray).flatMap((t) => {
    const props = [...t.kind.props.values()].map((p) => p.spec).filter((p) => !p.quiet);
    return props.map((p) => {
      const key = `${t.id}.${p.name}`;
      return { id: key, kind: t.kind.spec.name, label: props.length === 1 ? nameOf(t) : word('object.of', { part: nameOf(t), what: p.label || p.name }), unit: p.unit, min: numOrNull(p.min), max: numOrNull(p.max), step: p.step, value: shownFrom.get(key) ?? toNum(t.env[p.name]) };
    });
  });
  /** The values a program's playback shows on the parts, given back (`perform` calls it, later than this is made). */
  const unshow = (): void => {
    if (ownWorld === null && shownFrom.size === 0) return;
    const back = [...shownFrom];
    shownFrom.clear();
    ownWorld = null;
    let any = false;
    for (const [key, v] of back) {
      const dot = key.lastIndexOf('.');
      const t = world.get(key.slice(0, dot));
      if (t !== undefined && world.setProp(t, key.slice(dot + 1), v, 'rule')) any = true;
    }
    if (any) { program.settle(); notify(); }
  };
  const drivenApi: DrivenObject = {
    parts: valueParts,
    drawing: () => ({ live: drawing.live, shot: ownWorld ?? program.worldSnapshot() ?? { things: [] } }),
    show: (values) => {
      if (values === null) { unshow(); return; }
      if (ownWorld === null) ownWorld = program.worldSnapshot() ?? { things: [] };
      let any = false;
      for (const [key, v] of Object.entries(values)) {
        const dot = key.lastIndexOf('.');
        const t = dot < 0 ? undefined : world.get(key.slice(0, dot));
        const prop = key.slice(dot + 1);
        if (t === undefined || t.ends !== null || !t.kind.props.has(prop) || typeof v !== 'number' || !Number.isFinite(v)) continue;
        if (!shownFrom.has(key)) shownFrom.set(key, toNum(t.env[prop]));
        if (world.setProp(t, prop, v, 'rule')) any = true;
      }
      if (any) { program.settle(); notify(); }
    }
  };

  /* -- 2026-12-24 (SCREEN §8, §9) — the wires the learner drew, what the scene measures and reports --------------------------- */

  /** The connections the author wrote (by id, with their ends): a connection the learner drew is any other one. */
  const given = new Map(world.spec.things.filter((x) => x.ends !== null).map((x) => [x.id, [...x.ends!].sort().join('|')] as const));
  const endAddr = (ref: string): Address => {
    const dot = ref.indexOf('.');
    return { object: id, at: dot < 0 ? { part: ref } : { part: ref.slice(0, dot), port: ref.slice(dot + 1) } };
  };
  /** THE LINKS (WB-FRAME-24, SCREEN §8): every wire the learner drew, its two terminals and its own address (`{ link }`). */
  const links = (): { readonly kind: string; readonly a: Address; readonly b: Address; readonly at: Address }[] => world.ordered()
    .filter((t) => t.ends !== null && !t.tray && given.get(t.id) !== [...t.ends].sort().join('|'))
    .map((t) => ({ kind: t.kind.spec.name, a: endAddr(t.ends![0]), b: endAddr(t.ends![1]), at: { object: id, at: { link: t.id } } }));

  /** EVERYTHING IT MEASURES NOW: the readouts the author wrote (those shown), then the measurements switched on (the learner's lines). */
  const measuresAll = (): MeasureValue[] => {
    const out: MeasureValue[] = [];
    const env = program.env;
    program.controls.forEach((c, i) => {
      if (c.type !== 'readout') return;
      const show = program.controlShows[i];
      if (show != null && !truth(show.run(env))) return;
      const e = program.controlValues[i];
      if (e == null) return;
      const raw = e.run(env);
      out.push({ id: `readout:${i}`, label: c.label, value: typeof raw === 'string' ? raw : withUnit(toNum(raw), c.digits ?? 2, c.unit) });
    });
    for (const s of scene.mine) for (const tr of s.traces) {
      const v = scene.readValue(tr.thing, tr.key);
      out.push({ id: `${tr.thing}.${tr.key}`, label: tr.label, value: Number.isFinite(v) ? quantityText(v, s.unit) : '–' });
    }
    return out;
  };

  /** WHAT THE SCENE REPORTS NOW: a short circuit or a part that is damaged (danger), else what it said last. */
  const notice = (): ObjectNotice | null => {
    let broken: Thing | null = null;
    for (const t of world.ordered()) {
      if (t.tray) continue;
      if (t.env.state === 'short') return { text: word('object.short'), danger: true };
      if (broken === null && t.ends === null && stateOf(scene, t.env.state, word, t)?.tone === 'danger') broken = t;
    }
    if (broken !== null) return { text: word('object.broken', { part: nameOf(broken), state: stateOf(scene, broken.env.state, word, broken)?.label ?? '' }), danger: true };
    const said = program.said();
    return said === null || said.text.trim() === '' ? null : { text: said.text, danger: false };
  };

  /* -- the view -------------------------------------------------------------------------------------------------------------- */

  /* where its things stand on the screen: the canvas fills it in while it is drawn (SCREEN §7) */
  const rects: NonNullable<SceneObjectHost['rects']> = { current: null };
  const host: SceneObjectHost = {
    id,
    listeners,
    rects,
    notes: () => notes,
    properties,
    stockKind: (stockId: string) => {
      const colon = stockId.indexOf(':');
      const sort = colon < 0 ? 'part' : stockId.slice(0, colon);
      const key = colon < 0 ? stockId : stockId.slice(colon + 1);
      if (sort === 'part') return scene.spec.parts[Number(key)]?.kind ?? null;
      if (sort === 'tray') return world.get(key)?.kind.spec.name ?? null;
      return sort === 'card' ? '#card' : null;
    },
    onReveal: (hear) => { reveals.add(hear); return () => { reveals.delete(hear); }; },
    onChange: (hear) => { changes.add(hear); return () => { changes.delete(hear); }; },
    snapshot: () => snapshot(),
    loadQuiet: (state: unknown) => loadState(state),
    perform: (step, names) => perform(step, names),
    insertPlaces: (stockId: string) => insertPlaces(stockId),
    ghostOf: (ghost: unknown) => readShot(typeof ghost === 'object' && ghost !== null && 'shot' in (ghost as object) ? (ghost as { shot: unknown }).shot : ghost)
  };

  const View: ComponentType<ObjectViewProps> = (props: ObjectViewProps) => createElement(LiveDrawing, {
    drawing, identity: `bench:${id}`, program, locked, object: { ...props, host }
  });
  View.displayName = 'SceneObjectView';
  /* the measurements in the bench's one box (SCREEN §9) */
  const MeasureView: NonNullable<BenchObject['MeasureView']> = (props) => createElement(SceneMeasures, { ...props, program, listeners, rows: measuresAll });
  MeasureView.displayName = 'SceneMeasureView';

  return {
    id,
    name: options.name,
    program,
    drawing,
    steps,
    runs: program.sim !== null,
    perform,
    kindsAt,
    options: optionsAt,
    properties,
    find,
    /* 2026-12-22 (KITS, WB-KITS-1) — the values of a part as a tool's expressions read them (`a.R`, `a.rot`): its record's numbers and words. */
    valuesAt: (at: Address): Readonly<Record<string, number | string>> => {
      const t = at.object === id ? thingAt(at.at) : undefined;
      if (t === undefined) return {};
      const r = recordOf(t);
      const out: Record<string, number | string> = {};
      if (typeof r === 'object' && r !== null && !Array.isArray(r)) for (const [k, v] of Object.entries((r as { fields: Record<string, Val> }).fields)) if (typeof v === 'number' || typeof v === 'string') out[k] = v;
      return out;
    },
    reveal: (at: Address) => { if (at.object === id) for (const hear of [...reveals]) hear(at); },
    stock,
    insertPlaces,
    linkKinds: () => scene.drawKinds().map((k) => ({ id: k, label: world.kinds.get(k)?.spec.label ?? k })),
    layers,
    members: benchMembers,
    words,
    env,
    snapshot,
    load: (state: unknown) => { loadState(state); notify(); },
    subscribe: (listener: () => void) => {
      /* the canvas tells the listeners with every picture while the scene runs: the bench hears it at most every 100 ms */
      let last = 0;
      let later = 0;
      const hear = () => {
        const now = Date.now();
        if (now - last >= 100) { last = now; listener(); return; }
        if (later === 0) later = setTimeout(() => { later = 0; last = Date.now(); listener(); }, 100 - (now - last)) as unknown as number;
      };
      listeners.current.add(hear);
      return () => { listeners.current.delete(hear); if (later !== 0) clearTimeout(later); };
    },
    View,
    links,
    rectOf: (at: Address) => (at.object === id ? rects.current?.(at) ?? null : null),
    measures: () => measuresAll(),
    MeasureView,
    notice,
    tools,
    line,
    lastMade: () => made,
    /* a program beside it drives its parts (WB-PROGRAM-13) */
    driven: () => (locked ? null : drivenApi),
    /* a circuit opens showing everything (WB-FRAME-18); the learner zooms in from there */
    zoomStart: 0,
    /* the header of the bench shows ⏸ while the scene runs, also when a tool started it or a task's run ends by itself */
    running: () => program.sim !== null && (program.status === 'running' || program.sleeping),
    dispose: () => { listeners.current.clear(); changes.clear(); reveals.clear(); program.ahead = null; }
  };
}
