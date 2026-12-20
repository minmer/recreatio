/**
 * 2026-12-21 (A2, A3) — WHAT ONE CAN KNOW ABOUT A PART, from its kit only (pure, no drawing): what can be measured on it (its
 * readouts — else what flows through it and stands across it), what a name of it means in words and units (for the checklist),
 * and its card: label, own words, the values one may set with unit and range, the ports, the limits in plain words, the sources.
 */

import { toNum } from '../expr';
import type { KindSpec } from '../liveModel';
import type { Thing } from '../liveThings';
import type { SceneRun } from './run';
import type { DomainSpec, KitSource, StateWordSpec } from './unitModel';
import { quantityText } from './numbers';
import { splitTop, unwrap } from './goal';

/** A value of a part one can read and put on a scope (`key` as in `MineTrace`). */
export interface Measurable {
  readonly key: string;
  readonly label: string;
  readonly unit: string;
}

/** The domain a part's branch belongs to (by the name of what flows), else the first that has a flow. */
function domainOf(scene: SceneRun, through: string | null): DomainSpec | null {
  const all = scene.spec.unit?.domains ?? [];
  return all.find((d) => d.through !== null && d.through.name === through) ?? all.find((d) => d.through !== null) ?? null;
}

/** WHAT CAN BE MEASURED ON A PART: its kit's readouts; without them what flows through it and what stands across it. */
export function measurablesOf(scene: SceneRun, t: Thing): Measurable[] {
  const own = t.kind.spec.readouts.map((r, i) => ({ key: `r${i}`, label: r.label || r.value, unit: r.unit }));
  if (own.length > 0) return own;
  const unit = scene.spec.unit;
  const branches = t.kind.spec.scene?.model?.branches ?? [];
  if (unit === null || (t.ends === null && branches.length === 0)) return [];
  const d = domainOf(scene, branches[0]?.through ?? null);
  if (d === null || d.through === null) return [];
  return [
    { key: 'through', label: unit.labels.through ?? d.through.label, unit: unit.units.through ?? d.through.unit },
    { key: 'across', label: unit.labels.across ?? d.across.label, unit: unit.units.across ?? d.across.unit }
  ];
}

/** A name of a part ("i", "u", "uc", "R") in words and its unit — for the lines of the checklist. */
export function quantityOf(scene: SceneRun, kind: KindSpec, name: string): { readonly label: string; readonly unit: string } {
  /* the kit's own readout of exactly this name first: its author's words ("i" → „Prąd", "uc" → „Napięcie na okładkach") */
  const r = kind.readouts.find((x) => bare(x.value) === name);
  if (r !== undefined) return { label: r.label || name, unit: r.unit };
  const branches = kind.scene?.model?.branches ?? [];
  const b = branches.find((x) => x.through === name || x.across === name);
  if (b !== undefined) {
    const d = domainOf(scene, b.through);
    if (d !== null && d.through !== null) return b.through === name ? { label: d.through.label, unit: d.through.unit } : { label: d.across.label, unit: d.across.unit };
  }
  const p = kind.props.find((x) => x.name === name);
  if (p !== undefined) return { label: p.label || p.name, unit: p.unit };
  const s = kind.scene?.states.find((x) => x.name === name);
  if (s !== undefined) return { label: s.label, unit: '' };
  /* the generic names every part has in a scene */
  if (name === 'through' || name === 'across' || name === 'power' || name === 'reading') {
    const unit = scene.spec.unit;
    const d = domainOf(scene, branches[0]?.through ?? null);
    const label = unit?.labels[name] ?? (name === 'through' ? d?.through?.label : name === 'across' ? d?.across.label : '') ?? '';
    return { label: label || name, unit: unit?.units[name] ?? (name === 'through' ? d?.through?.unit : name === 'across' ? d?.across.unit : '') ?? '' };
  }
  return { label: name, unit: '' };
}

const bare = (s: string): string => s.replace(/\s+/g, '');

/**
 * A READOUT BEHIND AN EXPRESSION of the checklist that is not one name of one part: "1000*c1.i" is the readout "1000*i" of c1
 * („Prąd ładowania", mA). Only when the expression names one part and is that readout written with the part's prefix.
 */
export function readoutIn(scene: SceneRun, source: string): { readonly thing: string; readonly label: string; readonly unit: string } | null {
  const ids = [...new Set([...source.matchAll(/\b([A-Za-z_][\w]*)\./g)].map((m) => m[1]!))];
  if (ids.length !== 1) return null;
  const id = ids[0]!;
  const t = scene.world.get(id);
  if (t === undefined) return null;
  const own = bare(source.split(`${id}.`).join(''));
  const r = t.kind.spec.readouts.find((x) => bare(x.value) === own);
  return r === undefined ? null : { thing: id, label: r.label || r.value, unit: r.unit };
}

/** How a part is called in a line: its own words when the author gave it some, else its id („led1"). */
export function partName(scene: SceneRun, id: string): string {
  const t = scene.world.get(id);
  if (t === undefined) return id;
  const own = t.data.text ?? scene.specOf(id)?.text ?? '';
  return own !== '' ? own : id;
}

/* -- the card of a part ------------------------------------------------------------------------------------------------------ */

export interface PartCardData {
  readonly label: string;
  readonly about: string;
  readonly kit: string;
  readonly props: readonly { readonly label: string; readonly value: string; readonly range: string }[];
  readonly ports: readonly string[];
  /** `assumed`: the kit says this limit is a teaching assumption (an unverified source of the kind names it). */
  readonly limits: readonly { readonly label: string; readonly when: string; readonly say: string; readonly damage: boolean; readonly assumed: boolean }[];
  readonly readouts: readonly { readonly label: string; readonly unit: string }[];
  readonly sources: readonly KitSource[];
}

/** Words of the card that come from the app (the caller's `t`). */
export interface CardWords {
  readonly or: string;
  readonly and: string;
  readonly not: (what: string) => string;
  readonly during: (seconds: string) => string;
}

const OPS = ['<=', '>=', '==', '!=', '<', '>'] as const;
const NUMBER = /^[-+]?(\d+(\.\d*)?|\.\d+)(e[-+]?\d+)?$/i;
const SHOWN_OP: Readonly<Record<string, string>> = { '<=': '≤', '>=': '≥', '==': '=', '!=': '≠', '<': '<', '>': '>' };

/** A condition of a kit in words: its names as the kit calls them, numbers with their unit („Napięcie < −1 V lub Napięcie > 25 V"). */
export function conditionWords(when: string, scene: SceneRun, kind: KindSpec, words: CardWords): string {
  const valueOf = (name: string): { text: string; unit: string } | null => {
    const p = kind.props.find((x) => x.name === name);
    return p === undefined ? null : { text: quantityText(p.value, p.unit), unit: p.unit };
  };
  const side = (s: string): { text: string; unit: string | null } => {
    const x = unwrap(s);
    if (NUMBER.test(x)) return { text: x, unit: null };
    const neg = x.startsWith('!') ? unwrap(x.slice(1)) : null;
    const name = neg ?? x;
    if (/^[\p{L}_][\p{L}\p{N}_]*$/u.test(name)) {
      const state = kind.scene?.states.find((st) => st.name === name);
      if (state !== undefined) return { text: neg === null ? state.label : words.not(state.label), unit: null };
      const v = valueOf(name);
      if (v !== null && neg === null) return { text: v.text, unit: null };
      const q = quantityOf(scene, kind, name);
      return { text: neg === null ? q.label : words.not(q.label), unit: q.unit };
    }
    return { text: x, unit: null };
  };
  const one = (s: string): string => {
    for (const op of OPS) {
      const parts = splitTop(s, op);
      if (parts.length !== 2 || (op.length === 1 && /[=<>]$/.test(parts[0]!))) continue;
      const a = side(parts[0]!);
      const b = side(parts[1]!);
      const num = (x: { text: string; unit: string | null }, unit: string | null) => (NUMBER.test(x.text) && unit !== null && unit !== '' ? quantityText(Number(x.text), unit) : x.text.replace(/^-/, '−'));
      return `${num(a, b.unit)} ${SHOWN_OP[op]} ${num(b, a.unit)}`;
    }
    return side(s).text;
  };
  return splitTop(unwrap(when), '||').map((or) => splitTop(unwrap(or), '&&').map(one).join(` ${words.and} `)).join(` ${words.or} `);
}

/** The sources of the kit that speak of this part (by its kind's name or label) — all of the kit when none does. */
function sourcesOf(all: readonly KitSource[], kind: KindSpec): KitSource[] {
  const names = [kind.name, kind.label].map((n) => n.toLowerCase()).filter((n) => n.length >= 3);
  const own = all.filter((s) => names.some((n) => s.what.toLowerCase().includes(n)));
  return own.length > 0 ? own : [...all];
}

/** THE CARD OF A KIND OF PART, built only from its kit. */
export function partCard(scene: SceneRun, kindName: string, words: CardWords): PartCardData | null {
  const kind = scene.world.spec.kinds.find((k) => k.name === kindName);
  if (kind === undefined) return null;
  const unit = scene.spec.unit;
  const kit = unit?.kits.find((k) => k.kinds.includes(kindName)) ?? null;
  const range = (min: string | null, max: string | null, u: string): string => {
    const lo = min === null ? null : toNum(Number(min));
    const hi = max === null ? null : toNum(Number(max));
    const f = (v: number) => quantityText(v, u);
    return lo !== null && Number.isFinite(lo) && hi !== null && Number.isFinite(hi) ? `${f(lo)} … ${f(hi)}`
      : lo !== null && Number.isFinite(lo) ? `≥ ${f(lo)}` : hi !== null && Number.isFinite(hi) ? `≤ ${f(hi)}` : '';
  };
  const own = kit === null ? [] : sourcesOf(kit.sources, kind);
  const unsure = own.filter((s) => !s.verified).map((s) => `${s.what} ${s.value}`.toLowerCase());
  /* a limit is a teaching assumption when an unverified source of the kind names its time ("0.5 s"), or it destroys and such a
     source speaks of destroying */
  const assumedOf = (s: StateWordSpec): boolean => {
    const time = s.for > 0 ? [`${s.for} s`, `${String(s.for).replace('.', ',')} s`] : [];
    return unsure.some((u) => time.some((x) => u.includes(x)) || (s.damage && /destr|damag|zerst|zniszcz|uszkod|burn/.test(u)));
  };
  const limits = (kind.scene?.states ?? []).filter((s: StateWordSpec) => s.when !== null && !s.quiet).map((s) => {
    const when = conditionWords(s.when!, scene, kind, words);
    return { label: s.label, when: s.for > 0 ? `${when} ${words.during(quantityText(s.for, 's'))}` : when, say: s.say, damage: s.damage, assumed: assumedOf(s) };
  });
  return {
    label: kind.label || kind.name,
    about: unit?.about[kindName] ?? '',
    kit: kit?.label ?? '',
    props: kind.props.filter((p) => !p.quiet && p.name !== 'x' && p.name !== 'y' && p.name !== 'turn').map((p) => ({ label: p.label || p.name, value: quantityText(p.value, p.unit), range: range(p.min, p.max, p.unit) })),
    ports: (kind.scene?.ports ?? []).map((p) => p.name),
    limits,
    readouts: kind.readouts.map((r) => ({ label: r.label, unit: r.unit })),
    sources: own
  };
}
