/**
 * WHAT IS DONE WITH A SCENE, as data: parts added, connected, laid into places, words written, values set, something poured.
 * One vocabulary for two uses: the author's solution of a task (`solved`, see `solved.ts`) and what the teacher does in a
 * step of a story (`"steps": [{ "do": { … } }]`). It is done with the learner's own hands: what he may not do (a fixed part, a
 * kind of connection that does not exist, a value outside the limits) this cannot do either — and that is what the checks
 * report.
 *
 * <code>
 *   { "remove": ["w3"],
 *     "add":     [{ "id": "R1", "kind": "resistor", "set": { "R": 150 }, "at": [120, 40] | "place": "slot1" }],
 *     "connect": [["B1.plus", "R1.a"], { "kind": "wire", "a": "R1.b", "b": "B1.minus" }],   without a kind: the one the learner draws
 *     "put":     { "card3": "node1" },              cards into places
 *     "write":   { "node1.date": "25 March" },      into the fields
 *     "set":     { "R2.R": 15000, "U": 4.5 },       values of things and of the drawing
 *     "order":   ["a", "b", "c"],
 *     "act":     [{ "name": "pour", "a": "acid", "b": "base", "value": 10, "t": 0 }],     what the kits let one do (t: in a solution, when)
 *     "text":    { "segments": [{ "id", "text", "loc", "words": [a, b], "cat" }], "links": [["s1", "s2", "citation"]], "builds": { "tower": [["s3"], ["s1", "s5"]] }, "layers": ["shared"] } }
 *                                                a text lab (`text/textRun.ts` `apply`)
 * </code>
 */

import { isObject, record } from '../../../core/jsonKit';
import { toNum } from '../expr';
import type { Program } from '../liveRun';
import type { ActShot, Thing } from '../liveThings';

export interface SolvedSpec {
  readonly remove: readonly string[];
  readonly add: readonly { readonly id: string | null; readonly kind: string; readonly set: Readonly<Record<string, number>>; readonly at: readonly [number, number] | null; readonly place: string | null }[];
  readonly connect: readonly { readonly kind: string; readonly a: string; readonly b: string }[];
  readonly put: readonly (readonly [string, string])[];
  readonly write: Readonly<Record<string, string>>;
  readonly set: Readonly<Record<string, number>>;
  readonly order: readonly string[];
  readonly act: readonly ActShot[];
  /** 2026-12-21 — what is done in a text lab (segments by address, links, stones, layers) — `null`: nothing. */
  readonly text?: Readonly<Record<string, unknown>> | null;
}

const str = (v: unknown): string => (typeof v === 'string' ? v.trim().slice(0, 80) : '');
const finite = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const numbers = (v: unknown, max: number): Record<string, number> => Object.fromEntries(Object.entries(record(v)).slice(0, max).flatMap(([k, x]) => { const n = x === true ? 1 : x === false ? 0 : finite(x); return n === null ? [] : [[k.trim(), n] as const]; }));
const texts = (v: unknown): string[] => (Array.isArray(v) ? v : [v]).map(str).filter((x) => x !== '').slice(0, 60);

/** The solution out of a loose value — `null` when it holds nothing usable. */
export function readSolved(v: unknown): SolvedSpec | null {
  if (!isObject(v)) return null;
  const spec: SolvedSpec = {
    remove: texts(v.remove),
    add: (Array.isArray(v.add) ? v.add : []).slice(0, 60).flatMap((raw) => {
      const a = typeof raw === 'string' ? { kind: raw } as Record<string, unknown> : record(raw);
      const at = Array.isArray(a.at) && finite(a.at[0]) !== null && finite(a.at[1]) !== null ? [a.at[0] as number, a.at[1] as number] as const : null;
      return str(a.kind) === '' ? [] : [{ id: str(a.id) || null, kind: str(a.kind), set: numbers(a.set, 16), at, place: str(a.place) || null }];
    }),
    connect: (Array.isArray(v.connect) ? v.connect : []).slice(0, 120).flatMap((raw) => { const c = Array.isArray(raw) ? { a: raw[0], b: raw[1], kind: raw[2] } as Record<string, unknown> : record(raw); return str(c.a) !== '' && str(c.b) !== '' ? [{ kind: str(c.kind), a: str(c.a), b: str(c.b) }] : []; }),
    put: Object.entries(record(v.put)).slice(0, 80).flatMap(([id, place]) => (str(place) === '' ? [] : [[id.trim(), str(place)] as const])),
    write: Object.fromEntries(Object.entries(record(v.write)).slice(0, 80).flatMap(([k, x]) => (typeof x === 'string' || typeof x === 'number' ? [[k.trim(), String(x).slice(0, 120)] as const] : []))),
    set: numbers(v.set, 60), order: v.order === undefined ? [] : texts(v.order),
    act: (Array.isArray(v.act) ? v.act : []).slice(0, 60).flatMap((raw): ActShot[] => {
      const a = record(raw);
      if (str(a.name) === '' || str(a.a) === '') return [];
      return [{ name: str(a.name), a: str(a.a), ...(str(a.b) === '' ? {} : { b: str(a.b) }), ...(finite(a.value) === null ? {} : { value: a.value as number }), t: Math.max(0, finite(a.t) ?? 0) }];
    }),
    text: isObject(v.text) ? v.text : null
  };
  return spec.remove.length + spec.add.length + spec.connect.length + spec.put.length + Object.keys(spec.write).length + Object.keys(spec.set).length + spec.order.length + spec.act.length === 0 && (spec.text ?? null) === null ? null : spec;
}

/** Something that did not work: the word of the format ("put", "connect" …) and what it was about. */
export interface SolvedProblem { readonly step: string; readonly what: string }

/**
 * DO IT in this program's world. `now`: what is poured is poured at once (else the caller keeps it for later). `teacher`: a step
 * of the scene (`world.steps`) — the teacher may turn a value of a part the learner may not touch (a locked switch).
 */
export function applyDeeds(p: Program, solved: SolvedSpec, now: boolean, teacher = false): { readonly vars: Record<string, number>; readonly problems: SolvedProblem[] } {
  const { world } = p;
  const problems: SolvedProblem[] = [];
  const vars: Record<string, number> = {};
  if (world === null) return { vars, problems };
  /* 2026-12-21 — a text lab: segments, links, stones, layers — what does not fit is said like anything else. */
  if (solved.text != null) {
    if (p.text === null) problems.push({ step: 'text', what: '' });
    else for (const what of p.text.apply(solved.text)) problems.push({ step: 'text', what });
  }
  const no = (step: string, what: string) => { problems.push({ step, what }); };
  const find = (id: string): Thing | undefined => world.get(id);
  for (const id of solved.remove) { const t = find(id); if (t === undefined || !world.remove(t)) no('remove', id); }
  for (const a of solved.add) {
    const parts = world.scene?.spec.parts ?? [];
    /* The entry of the box that has this value (several boxes may hold the same kind). */
    const fits = (i: number): boolean => { const one = parts[i]!; return one.kind === a.kind && world.left(i) > 0 && Object.entries(a.set).every(([k, v]) => (k === one.prop ? one.values.some((x) => Math.abs(x - v) <= 1e-9 * Math.abs(v)) : k in one.set ? one.set[k] === v : true)); };
    const index = parts.findIndex((_one, i) => fits(i));
    const made = index < 0 ? world.add(a.kind, null) : world.take(index, parts[index]!.prop === null ? null : a.set[parts[index]!.prop!] ?? null, a.at, a.id ?? undefined);
    if (made === null) { no('add', a.id ?? a.kind); continue; }
    for (const [k, v] of Object.entries(a.set)) if (toNum(made.env[k]) !== v && !world.setProp(made, k, v, 'edit')) no('add', `${a.id ?? a.kind}.${k}`);
    if (a.place !== null) { const place = find(a.place); if (place === undefined || !world.put(made, place)) no('add', `${a.id ?? a.kind} → ${a.place}`); }
  }
  /* Not possible by hand: said — and made all the same, so that the rest can be looked at. */
  const drawn = world.scene?.drawKinds()[0] ?? world.spec.kinds.find((k) => k.scene?.link != null)?.name ?? '';
  for (const c of solved.connect) { const kind = c.kind || drawn; if (world.connect(kind, c.a, c.b, 'hand') === null) { no('connect', `${kind} ${c.a}–${c.b}`); world.connect(kind, c.a, c.b, 'rule'); } }
  for (const [id, to] of solved.put) { const t = find(id); const place = find(to); if (t === undefined || place === undefined || (t.place !== place && !world.put(t, place))) no('put', `${id} → ${to}`); }
  for (const [key, said] of Object.entries(solved.write)) { const dot = key.indexOf('.'); const t = find(dot < 0 ? key : key.slice(0, dot)); const name = dot < 0 ? t?.kind.spec.scene?.fields[0]?.name ?? '' : key.slice(dot + 1); if (t === undefined || ((t.written[name] ?? '') !== said && !world.write(t, name, said))) no('write', key); }
  for (const [key, v] of Object.entries(solved.set)) {
    const dot = key.indexOf('.');
    if (dot < 0) { if (p.varOf(key) === undefined) no('set', key); else { p.set(key, v); vars[key] = p.value(key); } continue; }
    const t = find(key.slice(0, dot));
    const name = key.slice(dot + 1);
    if (t === undefined || (Math.abs(toNum(t.env[name]) - v) > 1e-9 * Math.abs(v) && !world.setProp(t, name, v, 'edit') && !world.setProp(t, name, v, 'drag') && !(teacher && world.setProp(t, name, v, 'rule')))) no('set', key);
  }
  solved.order.forEach((id, i) => { const t = find(id); if (t === undefined || !world.canDrag(t)) { no('order', id); return; } world.moveTo(t, i); });
  for (const a of solved.act) {
    const t = find(a.a);
    const b = a.b === undefined ? null : find(a.b);
    const known = t !== undefined && b !== undefined && (world.scene?.spec.unit?.actions.some((x) => x.name === a.name) ?? false);
    if (!known || (now && !(world.actions?.run(a.name, t, b, a.value ?? null) ?? false))) no('act', `${a.name} ${a.a}${a.b === undefined ? '' : ` → ${a.b}`}`);
  }
  return { vars, problems };
}
