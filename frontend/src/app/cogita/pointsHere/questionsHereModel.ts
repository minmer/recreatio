/**
 * 2026-12-25 — „IN MY QUESTIONS" (Cogita package 4): the questions of my index that name this tower in `about` — a node of an index
 * of the Scriptorium (`project` → a project with `projectType` `index`; its `entrance` `theme` is the shelf's Temat, `occasion` its
 * Dla kogo), each a link to its page on the shelf (`#/library/polka/<temat|dla-kogo>/<library>/<node>`, the page whose „Ucz się" opens
 * the tower). Computed from what points here (joint 2), never stored. Pure — `scripts/app-learn-here-check.mjs`.
 */

import { viewPath } from '../../routes';

/** One thing that points here (a `pointsAt` hit, reduced). */
export interface PointingThing {
  readonly thing: { readonly id: string; readonly kind: string; readonly data: Readonly<Record<string, unknown>> };
  readonly libraryId: string;
  readonly field: string;
}

export interface QuestionHere {
  readonly key: string;
  readonly libraryId: string;
  readonly nodeId: string;
  readonly title: string;
  readonly href: string;
}

const text = (data: Readonly<Record<string, unknown>>, key: string): string => (typeof data[key] === 'string' ? (data[key] as string) : '');
const refs = (data: Readonly<Record<string, unknown>>, key: string): string[] => {
  const v = data[key];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x !== '') : typeof v === 'string' && v !== '' ? [v] : [];
};

/** `entryOf(library, id)`: an entry of that open store. Each question once, in the order of the hits. */
export function questionsHere(hits: readonly PointingThing[], entryOf: (libraryId: string, id: string) => { readonly kind: string; readonly data: Readonly<Record<string, unknown>> } | undefined): QuestionHere[] {
  const out: QuestionHere[] = [];
  const seen = new Set<string>();
  for (const h of hits) {
    if (h.thing.kind !== 'node' || h.field !== 'about') continue;
    const key = `${h.libraryId}:${h.thing.id}`.toLowerCase();
    if (seen.has(key)) continue;
    const index = refs(h.thing.data, 'project').map((p) => entryOf(h.libraryId, p)).find((p) => p !== undefined && p.kind === 'project' && text(p.data, 'projectType') === 'index');
    if (index === undefined) continue;
    seen.add(key);
    const route = text(index.data, 'entrance') === 'occasion' ? 'dla-kogo' : 'temat';
    out.push({ key, libraryId: h.libraryId, nodeId: h.thing.id, title: text(h.thing.data, 'title').trim(), href: viewPath('library', 'polka', route, h.libraryId, h.thing.id) });
  }
  return out;
}
