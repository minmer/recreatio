/**
 * 2026-12-22 — A WHOLE METHOD, USED AGAIN (order §4.4, §9; ledger K12, K5). A kit of kind `lab` holds a method: its tasks, its toolbox,
 * its marks and checks, its help — with OPEN PLACES for the material (`params`). A worksheet names it and fills the places:
 *
 * <code>
 *   { "ref": "@lab/compare-texts", "kind": "lab", "name": …, "toolbox": "@lab/compare-toolbox", "kits": [ … ], "defaults": { … },
 *     "params": [ { "name": "main", "type": "text" }, { "name": "actors", "type": "targets" }, { "name": "pace", "type": "value", "default": 1 } ],
 *     "tasks":  [ { "id": "who", "text": "… {main.label} …", "lay": ["main"], "check": { "use": "every-place", "params": { "of": "actors" } } } ] }
 *
 *   { "ref": "@bib/ark/nazaret", "use": "@lab/compare-texts", "params": { "main": { … }, "actors": { … } }, "name"?: …, "requires"?: … }
 * </code>
 * `expandWorksheet` gives the worksheet as it would be written out by hand: the lab's tasks with the material put in, STABLE task ids
 * (those of the lab — progress is kept by them, so a better lab reaches every worksheet and nobody loses what was done), the bench
 * (objects from the parameters of a sort of object, the lab's kits and toolbox, its defaults under the worksheet's), the targets, and
 * `basedOn: { lab, version }`. The worksheet's own keys win (nearest wins). It is done every time a worksheet is read: the lab is NAMED,
 * never copied into the worksheet.
 */

import { isObject, record } from '../../../core/jsonKit';
import { canon, withParams, type KitSource } from './benchKits';
import { versionText } from './originals';

type Raw = Record<string, unknown>;

export interface LabNote { readonly code: 'unknownLab' | 'notALab' | 'missingParam' | 'unknownParam' | 'taskNoId' | 'twoTaskIds' | 'badParam'; readonly name: string }

export interface ExpandedWorksheet {
  /** The worksheet as written out (`null`: it names no lab, or the lab is not there — then the worksheet is read as it stands). */
  readonly sheet: Raw | null;
  readonly notes: readonly LabNote[];
}

/** The sorts of a parameter: a thing on the bench (any sort an object maker knows), the targets of the checks, or a plain value. */
const PLAIN_TYPES = new Set(['targets', 'value', 'words', 'number', 'list']);
/** The keys of a lab that describe the kit itself (they never go into a worksheet as they are). */
const KIT_KEYS = new Set(['ref', '_ref', 'kind', 'name', 'about', 'params', 'version', 'basedOn', 'trials', 'tasks', 'phases', 'kits', 'toolbox', 'marks', 'checks', 'defaults', 'use', 'extend']);
/** The keys of the worksheet that are about using the lab (they do not stay in the written-out worksheet). */
const USE_KEYS = new Set(['use', 'params']);

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Does a worksheet use a lab? */
export const usesLab = (sheet: unknown): boolean => isObject(sheet) && typeof sheet.use === 'string' && sheet.use.trim() !== '';

/** The `lab` part of a kit document (a document may carry several kinds in `"kits"`). */
function labPart(doc: Raw, name: string): Raw | null {
  if (text(doc.kind) === 'lab') return doc;
  for (const k of list(doc.kits)) if (isObject(k) && text(k.kind) === 'lab' && (canon(k.ref) === '' || canon(k.ref) === canon(name))) return k;
  return null;
}

/** The tasks of a lab with their ids made stable: its own id, or one made from its place (with a note). */
function stableTasks(raw: readonly unknown[], prefix: string, note: (n: LabNote) => void, seen: Set<string>): Raw[] {
  return raw.filter(isObject).map((t0, i) => {
    let id = text(t0.id);
    if (id === '') { id = `${prefix}${i + 1}`; note({ code: 'taskNoId', name: id }); }
    if (seen.has(id)) { note({ code: 'twoTaskIds', name: id }); id = `${id}-${i + 1}`; }
    seen.add(id);
    return { ...t0, id };
  });
}

/**
 * THE WORKSHEET WRITTEN OUT. `lookup`: the world's kits by lasting name (`worldKits.ts`). Never throws.
 */
export function expandWorksheet(sheet: unknown, lookup: KitSource): ExpandedWorksheet {
  if (!usesLab(sheet)) return { sheet: null, notes: [] };
  const ws = sheet as Raw;
  const name = text(ws.use);
  const notes: LabNote[] = [];
  const note = (n: LabNote) => { if (notes.length < 60) notes.push(n); };
  const doc = lookup(name);
  if (doc === null) return { sheet: null, notes: [{ code: 'unknownLab', name }] };
  const lab = labPart(doc, name);
  if (lab === null) return { sheet: null, notes: [{ code: 'notALab', name }] };

  /* the open places, filled */
  const declared = list(lab.params).filter(isObject).map((p) => ({ name: text(p.name), type: text(p.type) || 'value', default: p.default }))
    .filter((p) => /^[A-Za-z_]\w*$/.test(p.name));
  for (const p of list(lab.params)) if (!isObject(p) || !/^[A-Za-z_]\w*$/.test(text(p.name))) note({ code: 'badParam', name: JSON.stringify(p).slice(0, 40) });
  const given = record(ws.params);
  const values: Raw = {};
  for (const p of declared) {
    const v = given[p.name] ?? p.default;
    if (v === undefined) note({ code: 'missingParam', name: p.name });
    else values[p.name] = v;
  }
  for (const k of Object.keys(given)) if (!declared.some((p) => p.name === k)) note({ code: 'unknownParam', name: k });
  const fill = (v: unknown): unknown => withParams(v, values);

  /* the tasks (a lab writes `tasks`, or `phases` with tasks) — ids stay those of the lab */
  const seen = new Set<string>();
  const labRef = canon(lab.ref) || canon(doc.ref ?? doc._ref) || canon(name);
  const phases = list(lab.phases).filter(isObject).length > 0
    ? list(lab.phases).filter(isObject).map((p, i) => ({ ...p, id: text(p.id) || `p${i + 1}`, tasks: stableTasks(list(p.tasks), `p${i + 1}t`, note, seen) }))
    : [{ id: 'lab', name: lab.name ?? doc.name ?? labRef, tasks: stableTasks(list(lab.tasks), 't', note, seen) }];

  /* the bench: an object for every parameter of a sort of object, laid out as the lab says; the lab's kits and toolbox */
  const objects = declared.filter((p) => !PLAIN_TYPES.has(p.type) && values[p.name] !== undefined)
    .map((p) => ({ name: p.name, sort: p.type, ...(isObject(values[p.name]) ? values[p.name] as Raw : { value: values[p.name] }) }));
  const targets = Object.fromEntries(declared.filter((p) => p.type === 'targets' && values[p.name] !== undefined).map((p) => [p.name, values[p.name]]));
  const ownBench = record(ws.bench);
  const bench: Raw = {
    objects, kits: [...list(lab.kits).filter((k) => typeof k === 'string'), labRef],
    ...(lab.toolbox === undefined ? {} : { toolbox: lab.toolbox }),
    /* the lab as a layer of the bench (`BenchLayer`, nearest wins: the worksheet and its tasks come after it) */
    layers: [{ level: 'lab', name: labRef, ...(lab.toolbox === undefined ? {} : { toolbox: lab.toolbox }), ...(isObject(lab.defaults) ? { defaults: lab.defaults } : {}) }],
    ...ownBench
  };

  /* the lab's other keys (help, requires …) with the material put in; the worksheet's own keys win */
  const rest = Object.fromEntries(Object.entries(lab).filter(([k]) => !KIT_KEYS.has(k)));
  const own = Object.fromEntries(Object.entries(ws).filter(([k]) => !USE_KEYS.has(k) && k !== 'bench'));
  const out: Raw = {
    ...(fill(rest) as Raw),
    name: lab.name ?? doc.name ?? labRef,
    phases: fill(phases),
    bench: fill(bench),
    ...(Object.keys(targets).length === 0 ? {} : { targets }),
    basedOn: { lab: labRef, ...(versionText(lab.version ?? doc.version) === '' ? {} : { version: versionText(lab.version ?? doc.version) }) },
    ...own
  };
  return { sheet: out, notes };
}

/** The task ids of a lab (what progress is kept by): a change of the lab that keeps them keeps every learner's progress. */
export function labTaskIds(sheet: Raw | null): string[] {
  if (sheet === null) return [];
  return list(sheet.phases).filter(isObject).flatMap((p) => list(p.tasks).filter(isObject).map((t0) => text(t0.id)));
}
