/**
 * 2026-12-22 — THE KITS OF THE BENCH IN AN IMPORT (order §4.5–§4.6; ledger K10 static part, K16, K17). Pure, no screen: the same code
 * runs in the app's import and on the server (`check_import`, Jint bundle).
 *
 * <code>
 *   takeKits          `"kits": [{ "take": "electronics" }, { "take": "bench-text", "as": "my-text" }]` → copies of the app's originals
 *                     with `basedOn` and version, put into the world; a kit the world already has is not taken twice; a newer original
 *                     is only reported
 *   benchKitProblems  every bench kit of the import read as a bench would read it: names, circles, five categories, three levels,
 *                     steps, choices, keys about rows and screens; worksheets with `use` (the lab is there, its open places filled);
 *                     the drawings of the import that try to change a kit of the world (a laboratory only narrows)
 * </code>
 * What would make a bench wrong blocks the import (a circle, a sixth category, a fourth level, an unknown lab, a laboratory that changes
 * how a kit works); everything else is a warning. What runs (the trials, every tool tried) happens in the browser's import dialog.
 */

import { t } from '../core/i18n';
import { isObject, record } from '../core/jsonKit';
import { canon, kitParts, readBenchKits, type KitNote } from '../pages/motion/bench/benchKits';
import { expandWorksheet, usesLab } from '../pages/motion/bench/labKits';
import { originalNames } from '../pages/motion/bench/originals';
import { isBenchKit, isTake, narrowingProblems, newerOriginals, takeOriginals, worldKitSource, type WorldKitDoc } from '../pages/motion/bench/worldKits';

type Raw = Record<string, unknown>;

/** Notes that make a bench wrong: the import stops. */
const BLOCKING: ReadonlySet<string> = new Set(['circle', 'tooDeep', 'sixCategories', 'fourthLevel']);
/** Notes about how a bench is put together, not about one kit (they are said where a bench is made, not here). */
const NOT_ABOUT_A_KIT: ReadonlySet<string> = new Set(['noToolbox', 'noDefaults', 'taskToolbox']);
/** At most so many lines per kit; the first explain the rest. */
const MAX = 12;

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : isObject(v) ? [v] : []);

/** One note in words. */
export function noteText(n: KitNote): string {
  return t('benchKits.check.line', { kit: n.kit || '—', problem: t(`benchKits.note.${n.code}`, { name: n.name }) });
}

/**
 * K17 — THE `"kits"` OF AN IMPORT WITH THE ORIGINALS IT ASKS FOR TAKEN: the written-out kits as they are, then the copies.
 * `world`: the kits the base already has. Sentences for what was not taken go into `warnings`.
 */
export function takeKits(raw: unknown, world: readonly Raw[], warnings: string[]): unknown[] {
  const all = list(raw);
  const wanted = all.filter(isTake);
  if (wanted.length === 0) return all;
  const written = all.filter((k) => !isTake(k));
  const res = takeOriginals(wanted, [...world, ...written.filter(isObject)]);
  for (const name of res.had) warnings.push(t('benchKits.take.had', { name }));
  for (const name of res.unknown) warnings.push(t('benchKits.take.unknown', { name, list: originalNames().join(', ') }));
  return [...written, ...res.take];
}

export interface BenchKitProblems {
  readonly blocking: readonly string[];
  readonly warnings: readonly string[];
}

export interface BenchImportInput {
  /** The kit documents of the import (after `takeKits`), with their ids where they have one. */
  readonly kits: readonly WorldKitDoc[];
  /** The kit documents the base has (a kit of the import with the same name stands in for its old one). */
  readonly world: readonly WorldKitDoc[];
  /** The worksheets of the import. */
  readonly worksheets?: readonly Raw[];
  /** Drawings of the import with where they are (a question's title, a graphic's name). */
  readonly drawings?: readonly { readonly where: string; readonly drawing: unknown }[];
}

/** THE STATIC CHECK OF THE BENCH KITS OF ONE IMPORT. Never throws. */
export function benchKitProblems(input: BenchImportInput): BenchKitProblems {
  const blocking: string[] = [];
  const warnings: string[] = [];
  const incoming = new Set(input.kits.map((k) => canon(k.data.ref ?? k.data._ref)).filter((r) => r !== ''));
  const ids = new Set(input.kits.map((k) => k.id));
  const afterDocs = [...input.kits, ...input.world.filter((k) => !incoming.has(canon(k.data.ref ?? k.data._ref)) && (k.id === undefined || !ids.has(k.id)))];
  const after = afterDocs.map((k) => k.data);
  /* The world after the import, its own kits only (the originals are not found inside a world that has bench kits). */
  const lookup = worldKitSource(afterDocs, false);

  for (const { data: doc } of input.kits) {
    if (!isBenchKit(doc)) continue;
    const ref = canon(doc.ref ?? doc._ref);
    const set = readBenchKits({ kits: [doc], lookup: (n) => (canon(n) === ref ? doc : lookup(n)) });
    const notes = set.notes.filter((n) => !NOT_ABOUT_A_KIT.has(n.code));
    const lines = [...new Set(notes.map((n) => ({ n, line: noteText(n) })).map((x) => JSON.stringify([BLOCKING.has(x.n.code), x.line])))].map((x) => JSON.parse(x) as [boolean, string]);
    for (const [blocks, line] of lines) if (blocks) blocking.push(line);
    const soft = lines.filter(([blocks]) => !blocks).map(([, line]) => line);
    warnings.push(...soft.slice(0, MAX));
    if (soft.length > MAX) warnings.push(t('benchKits.check.more', { kit: ref, count: soft.length - MAX }));
    /* a lab names its toolbox and kits: they must be in the world */
    for (const p of kitParts(doc)) if (p.kind === 'lab') {
      for (const name of [p.data.toolbox, ...list(p.data.kits)].filter((x): x is string => typeof x === 'string')) {
        if (lookup(name) === null && canon(name) !== ref) warnings.push(noteText({ code: 'unknownKit', kit: ref, name }));
      }
      if (list(p.data.tasks).length === 0 && list(p.data.phases).length === 0) warnings.push(noteText({ code: 'labNoTasks', kit: ref, name: ref }));
    }
  }

  /* worksheets that use a lab */
  for (const sheet of input.worksheets ?? []) {
    if (!usesLab(sheet)) continue;
    const where = text(sheet.ref) || text(sheet.name) || '—';
    const { notes } = expandWorksheet(sheet, lookup);
    for (const n of notes) {
      const line = t('benchKits.lab.line', { sheet: where, problem: t(`benchKits.lab.${n.code}`, { name: n.name }) });
      if (n.code === 'unknownLab' || n.code === 'notALab') blocking.push(line); else warnings.push(line);
    }
  }

  /* K16 — a laboratory only narrows the kits of its world: in a world of the workbench (it has bench kits, or copies of the originals);
     the scene kits of a world from before keep working as they did (WB-KITS decision). */
  if (after.some((k) => isBenchKit(k) || isObject(k.basedOn))) for (const d of input.drawings ?? []) blocking.push(...narrowingProblems(d.drawing, lookup, d.where));

  /* K17 — a newer original is reported, never taken over by itself */
  for (const n of newerOriginals(input.kits)) {
    warnings.push(t('benchKits.take.newer', { kit: n.kit, original: n.original, was: n.was || '—', now: n.now || '—', count: n.changes.length }));
  }
  return { blocking: [...new Set(blocking)], warnings: [...new Set(warnings)] };
}

/** The drawings of planned entries and graphics, with where they are (for `benchKitProblems`). */
export function drawingsOf(items: readonly { readonly title: string; readonly data: Readonly<Raw> }[]): { where: string; drawing: unknown }[] {
  const out: { where: string; drawing: unknown }[] = [];
  for (const it of items) {
    for (const d of [it.data.drawing, ...list(it.data.optionDrawings)]) {
      if (d === undefined || d === null) continue;
      if (typeof d === 'string' ? d.includes('"kits"') : isObject(d) && isObject(record(d).world)) out.push({ where: it.title, drawing: d });
    }
  }
  return out;
}

