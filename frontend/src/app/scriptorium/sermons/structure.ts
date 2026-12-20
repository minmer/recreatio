/**
 * EINE STRUKTUR VON KAZANIA ANLEGEN UND FÜLLEN (2026-12-20) — Rekolekcje, Roraty, ein Zyklus: dieselben Projekte und Knoten wie
 * jedes Werk (`work/workModel.ts`), nur in einem Schritt gemacht.
 *
 * <code>
 *   Rekolekcje   Projekt → Tag 1 … n; jeder Tag teilt sich nach Hörern (split „audience"): Kinder · Jugend · Erwachsene
 *   Roraty       Projekt → Tag 1 … n
 *   dazu         ein Kazanie nur für Männer: ein Knoten mit eigenem Hörerkreis (tags), ohne Gegenstück, ausserhalb der Zählung
 * </code>
 */

import { newId } from '../../core/ids';
import { AUDIENCES, ids, itemsOf, str, type EntryData, type LibEntry } from '../../library/libraryKinds';
import type { SaveInput } from '../../library/libraryStore';
import { newNode, orderBetween, patchNode, type WorkLook, type WorkModel, type WorkNode } from '../work/workModel';
import { audienceDimension } from './sermonModel';

export const AUDIENCE = 'audience';

export interface NewStructure {
  readonly type: 'retreat' | 'roraty' | 'series';
  readonly title: string;
  readonly parts: number;
  /** Für welche Hörer jeder Tag ein eigenes Kazanie hat — leer oder einer: kein Teilen. */
  readonly audiences: readonly string[];
  /** Wie eine Stufe heisst („Tag", „Teil") und wie die Dimension der Hörer. */
  readonly level: string;
  readonly dimension: string;
}

const audienceName = (key: string): string => AUDIENCES.find((a) => a.value === key)?.label ?? key;
/** Ein Hörerkreis als Wort für `variant`: ein bekannter, sonst aus dem Namen gemacht. */
export const audienceKey = (word: string): string => AUDIENCES.find((a) => a.value === word || a.label.toLowerCase() === word.toLowerCase())?.value
  ?? (word.normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 40) || 'x');

export function structureInputs(one: NewStructure): { projectId: string; inputs: SaveInput[] } {
  const projectId = newId();
  const split = one.audiences.length > 1;
  const values = one.audiences.map((a) => ({ key: audienceKey(a), name: audienceName(a) }));
  const data: EntryData = {
    projectType: one.type, title: one.title.trim(), status: 'writing', kinds: one.type === 'series' ? [] : [one.type],
    levels: [{ name: one.level }], ...(split ? { dimensions: [{ key: AUDIENCE, name: one.dimension, values }] } : {})
  };
  const inputs: SaveInput[] = [{ id: projectId, kind: 'project', data }];
  for (let i = 1; i <= one.parts; i += 1) inputs.push(...stepInputs(projectId, i, split ? values : []));
  return { projectId, inputs };
}

function stepInputs(project: string, order: number, values: readonly { readonly key: string; readonly name: string }[], title = ''): SaveInput[] {
  const id = newId();
  return [
    { id, kind: 'node', data: { project, order, title, status: 'idea', ...(values.length === 0 ? {} : { split: AUDIENCE }) } },
    ...values.map((v, i): SaveInput => ({ id: newId(), kind: 'node', data: { project, parent: id, order: i + 1, title: v.name, variant: v.key, status: 'idea' } }))
  ];
}

/** Noch ein Tag — geteilt wie die übrigen. */
export function addStep(model: WorkModel, title: string): SaveInput[] {
  const last = model.roots[model.roots.length - 1];
  const dim = audienceDimension(model);
  const split = dim !== undefined && model.roots.some((n) => n.split === dim.key);
  return stepInputs(model.project.id, orderBetween(last?.order ?? null, null), split ? dim.values : [], title)
    .map((x) => (dim !== undefined && x.data.split === AUDIENCE ? { ...x, data: { ...x.data, split: dim.key } } : x));
}

/** Ein Kazanie nur für einen Kreis (Männer) — an einem Tag oder neben den Tagen. */
export const addExtra = (model: WorkModel, parent: WorkNode | null, audience: readonly string[], title: string, text = ''): SaveInput =>
  newNode(model, parent, null, { title, tags: [...audience], ...(text === '' ? {} : { text }) });

/** Ein Hörerkreis mehr: ein Wert der Dimension und an jedem geteilten Tag ein freier Platz. */
export function addAudience(model: WorkModel, word: string, dimension: string): SaveInput[] {
  const key = audienceKey(word);
  const dim = audienceDimension(model);
  if (dim?.values.some((v) => v.key === key)) return [];
  const value = { key, name: audienceName(word) };
  const dims = itemsOf(model.project.data, 'dimensions');
  const next = dim === undefined ? [...dims, { key: AUDIENCE, name: dimension, values: [value] }]
    : dims.map((d) => (str(d, 'key') === dim.key ? { ...d, values: [...itemsOf(d, 'values'), value] } : d));
  return [
    patchNode(model.project, { dimensions: next }),
    ...model.roots.filter((n) => dim !== undefined && n.split === dim.key).map((n) => newNode(model, n, null, { title: value.name, variant: key }))
  ];
}

/* -- Ein Kazanie an seinen Platz ---------------------------------------------------------------------------- */

export interface Slot { readonly model: WorkModel; readonly node: WorkNode; readonly path: readonly WorkNode[] }

/** Jeder Platz, an dem ein Kazanie stehen kann: ein Knoten ohne Kinder (der Tag selbst, oder seine Variante). */
export function slotsOf(model: WorkModel): Slot[] {
  const out: Slot[] = [];
  const walk = (nodes: readonly WorkNode[], path: readonly WorkNode[]): void => nodes.forEach((n) => {
    const at = [...path, n];
    if (n.children.length === 0 || n.text !== null) out.push({ model, node: n, path: at });
    walk(n.children, at);
  });
  walk(model.roots, []);
  return out;
}

/**
 * EIN KAZANIE AN EINEN PLATZ SETZEN: es verlässt den alten Platz derselben Struktur; wer vorher auf dem neuen stand, ist danach
 * frei (nie gelöscht). `null` als Platz: nur herausnehmen.
 */
export function placeInputs(textId: string, slot: { readonly model: WorkModel; readonly node: WorkNode } | null, models: readonly WorkModel[], look: WorkLook, from?: string): SaveInput[] {
  const out: SaveInput[] = [];
  for (const model of models) {
    if (slot !== null ? model.project.id !== slot.model.project.id : from !== undefined && model.project.id !== from) continue;
    for (const n of model.nodes.values()) {
      const entry: LibEntry | undefined = look.get(n.id);
      if (entry !== undefined && n.text === textId && n.id !== slot?.node.id) out.push(patchNode(entry, { text: '' }));
    }
  }
  const at = slot === null ? undefined : look.get(slot.node.id);
  if (at !== undefined && ids(at.data, 'text')[0] !== textId) out.push(patchNode(at, { text: textId }));
  return out;
}
