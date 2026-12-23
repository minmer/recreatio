/**
 * 2026-12-20 — IS A KIT RIGHT, before a scene uses it? (the import of a base or a page, `check_import`). One part of every kind is
 * put on an empty table with the kit in it, and everything the kit says is read and translated once:
 * <code>
 *   names     a name that does not exist in an equation, a state, a rule, an action, a caption
 *   twice     a kind, a curve or a value two kits call by the same name (the first one counts)
 *   kinds     nothing in it at all; a behaviour ("use") nobody describes; a name of a value that belongs to the scene
 *   sources   a kit that measures something and names no source for its values
 * </code>
 * Pure. Whether the parts then behave as they should, says a scene that runs (`trial.ts`, "run").
 */

import { t } from '../../../core/i18n';
import { isObject, record } from '../../../core/jsonKit';
import { drawingOf } from '../drawing';
import { problemsOf } from '../liveLint';
import { Program } from '../liveRun';
import { inWords, mergeKits, SHIPPED_KITS } from './kits';
import { kitName } from './kitRefs';
import { textKitProblems } from '../text/textCheck';
import { BENCH_KINDS } from '../bench/benchKits';

type Raw = Record<string, unknown>;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
/** At most so many per kit — the first ones usually explain the rest. */
const MAX = 12;

/** A kit that is there to be added to another one (`extend`) is tried together with the kits that have those kinds. */
function partners(kit: Raw, others: readonly Raw[]): unknown[] {
  const wanted = new Set(list(kit.extend).map((e) => text(record(e).kind)).filter((k) => k !== ''));
  for (const k of list(kit.kinds)) wanted.delete(text(record(k).name));
  const out: unknown[] = [];
  for (const other of [...others, ...Object.values(SHIPPED_KITS)]) {
    if (wanted.size === 0) break;
    const names = list(other.kinds).map((k) => text(record(k).name)).filter((n) => wanted.has(n));
    if (names.length === 0) continue;
    out.push(other);
    for (const n of names) wanted.delete(n);
  }
  return out;
}

export function kitProblems(value: unknown, others: readonly Raw[] = []): string[] {
  if (!isObject(value)) return [t('pageMotion.kitCheck.notObject')];
  /* 2026-12-21 — a kit of a text lab has no parts: its own check (`text/textCheck.ts`). */
  if (value.kind === 'text') return textKitProblems(value);
  const kit = value;
  const kinds = list(inWords(kit.kinds)).filter(isObject);
  /* A kit of behaviours alone ("models", curves, rules — like „network") is used by the kinds of others. */
  const shares = ['models', 'rules'].some((k) => isObject(kit[k])) || ['extend', 'curves', 'functions', 'constants', 'actions'].some((k) => list(kit[k]).length > 0);
  if (kinds.length === 0 && !shares) return [t('pageMotion.kitCheck.noKinds')];
  const out: string[] = [];
  const kits = [kit, ...partners(kit, others)];
  const { notes } = mergeKits({ kits });
  for (const n of notes) out.push(t(`pageMotion.layout.scene.kit.${n.code}`, { name: n.name, kit: n.kit }));
  const things: Raw[] = [];
  const put = (kind: string): string => { const i = things.length; const id = `part${i + 1}`; things.push({ id, kind, x: 80 + (i % 6) * 120, y: 80 + Math.floor(i / 6) * 120 }); return id; };
  for (const k of kinds) if (!isObject(k.link) && text(k.name) !== '') put(text(k.name));
  /* Every kind of connection once, between two parts whose ports it may join. */
  const ports = kinds.filter((k) => !isObject(k.link)).flatMap((k) => {
    const own = list(k.ports).map((p) => ({ kind: text(k.name), port: text(record(p).name), sort: text(record(p).sort) || 'node' }));
    return own.length > 0 ? own : [{ kind: text(k.name), port: '', sort: text(k.port) || 'node' }];
  });
  for (const k of kinds) {
    if (!isObject(k.link)) continue;
    const pairs = list(k.link.pairs).filter(Array.isArray) as unknown[][];
    const ends = pairs.length === 0 ? [ports[0], ports[0]] : pairs.map(([a, b]) => [ports.find((p) => p.sort === a), ports.find((p) => p.sort === b)]).find(([a, b]) => a !== undefined && b !== undefined) ?? [];
    const [a, b] = ends;
    if (a === undefined || b === undefined) continue;
    const at = (p: { kind: string; port: string }) => { const id = put(p.kind); return p.port === '' ? id : `${id}.${p.port}`; };
    things.push({ id: `link${things.length + 1}`, kind: text(k.name), a: at(a), b: at(b) });
  }
  const drawing = drawingOf({ size: [800, 600], elements: [], world: { kits, things } });
  if (drawing !== null && drawing.live !== null) {
    const seen = [...problemsOf(drawing), ...new Program(drawing.live, {}).problems];
    for (const p of seen) out.push(`${p.where}: ${p.error}${p.source === '' ? '' : ` („${p.source}”)`}`);
  }
  if (list(kit.sources).length === 0 && (list(kit.curves).length > 0 || list(kit.constants).length > 0)) out.push(t('pageMotion.kitCheck.noSources'));
  return [...new Set(out)];
}

/** THE WARNINGS ABOUT THE KITS OF AN IMPORT (documents of the kind `kit`, or the list "kits" of a page). */
export function kitImportWarnings(docs: readonly { readonly kind?: string; readonly data: Readonly<Raw> }[], base: readonly Raw[] = []): string[] {
  const kits = docs.filter((d) => d.kind === undefined || d.kind === 'kit');
  const out: string[] = [];
  for (const d of kits) {
    const own = text(d.data._ref) || text(d.data.ref);
    const name = kitName(d.data as Raw) || own || '—';
    const others = [...kits.filter((k) => k !== d).map((k) => k.data as Raw), ...base];
    /* 2026-12-22 (KITS) — a kit of the bench (tools, toolbox, marks …) has no parts to try here: its own check (`importCheck/benchKitCheck.ts`). */
    const inner = list(d.data.kits).filter(isObject);
    const benchDoc = text(d.data.kind) === '' && list(d.data.kinds).length === 0 && inner.length > 0
      && inner.every((k) => (BENCH_KINDS as readonly string[]).includes(text(k.kind)) || k.kind === 'text');
    const benchOnly = (BENCH_KINDS as readonly string[]).includes(text(d.data.kind)) || benchDoc;
    /* 2026-12-23 (KITS) — a text part beside the bench's kinds (`bench-text`) is checked as a text kit; one that only says what is
       offered on the things of a text (`options`) is not "empty". */
    const found = !benchOnly ? kitProblems(d.data, others)
      : inner.filter((k) => k.kind === 'text').flatMap((k) => textKitProblems(k).filter((p) => !isObject(k.options) || p !== t('textLab.check.empty')));
    /* A copy the import took from the app's originals (`{ "take": … }`) keeps the original's name on purpose. */
    const taken = text(record(d.data.basedOn).kit).replace(/^@/, '').toLowerCase() === own.replace(/^@/, '').toLowerCase();
    if (own === '') found.unshift(t('pageMotion.kitCheck.noName'));
    else if (!taken && Object.prototype.hasOwnProperty.call(SHIPPED_KITS, own)) found.unshift(t('pageMotion.kitCheck.shippedName', { name: own }));
    for (const p of found.slice(0, MAX)) out.push(t('pageMotion.kitCheck.line', { kit: name, problem: p }));
    if (found.length > MAX) out.push(t('pageMotion.layout.more', { name, count: found.length - MAX }));
  }
  return out;
}
