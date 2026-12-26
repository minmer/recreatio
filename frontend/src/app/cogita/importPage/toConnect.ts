/**
 * 2026-12-26 — WHAT STILL HAS TO BE CONNECTED (documentation/COGITA-ORDER.md, C5): one list, read from the base as it is — so it is true
 * right after an import and still true tomorrow (it stands on the import page and at the top of "To do"). Pure: what only the screen can
 * know (which other worlds open, which sources are readable, what the last import changed in the Scriptorium) comes in as `around`.
 *
 * <code>
 *   media        a picture, a sound, a film that is named but has no file yet
 *   sources      a source of this base that cannot be opened here
 *   references   an entry that names a source or an entry nobody can find
 *   worlds       a link into another world that leads nowhere ("@@…")
 *   feedback     a remark nobody has answered yet
 *   texts        works in the Scriptorium that were changed together with the last import: worth a look
 * </code>
 */

import type { FeedbackKind } from '../feedback';
import { feedbackOf } from '../feedback';
import { readMediaDoc, type MediaDoc } from '../layers/layers';
import { fieldsOf } from '../schema';
import type { CogitaLibrary, SourceRef } from '../store';
import { targets } from '../structure';
import { isObject, trimmed } from '../../core/jsonKit';

export type ConnectKind = 'media' | 'sources' | 'references' | 'worlds' | 'feedback' | 'texts';

export interface ConnectItem {
  readonly key: string;
  /** What it is, by name (a formula in it as `$…$`). */
  readonly title: string;
  /** What is missing there: the name of the source, the link, the path of the file. */
  readonly missing?: string;
  /** Where it is repaired: an entry or a flow of this base. */
  readonly entry?: string;
  readonly flow?: string;
  readonly media?: MediaDoc;
  /** A link into another world: why it leads nowhere (the target is gone, the world is not readable here, or its name is not known). */
  readonly link?: { readonly why: 'unknown' | 'unreadable' | 'broken'; readonly world: string; readonly handle: string; readonly ref: string };
  readonly feedback?: FeedbackKind;
}
export interface ConnectLine { readonly kind: ConnectKind; readonly count: number; readonly items: readonly ConnectItem[] }

export interface ConnectAround {
  /** Links into other worlds that lead nowhere; `null`: the other worlds are still being opened. */
  readonly broken: readonly { readonly from: string; readonly fromTitle: string; readonly ref: { readonly handle: string; readonly ref: string }; readonly why: 'unknown' | 'unreadable' | 'broken'; readonly world: string }[] | null;
  /** Sources of the base that cannot be read here. */
  readonly missingSources?: readonly SourceRef[];
  /** What the last import changed in the Scriptorium, a line each. */
  readonly followed?: readonly string[];
}

/** Every own reference that finds nothing. Only when all sources are open: before that "not found" would only mean "not loaded". */
function lostReferences(lib: CogitaLibrary): ConnectItem[] {
  if (!lib.sourcesLoaded()) return [];
  const known = new Map<string, boolean>();
  const found = (id: string): boolean => {
    let yes = known.get(id);
    if (yes === undefined) { yes = lib.entity(id) !== undefined || lib.entry(id) !== undefined || lib.resolve(id.replace(/^@/, '')) !== undefined; known.set(id, yes); }
    return yes;
  };
  const out: ConnectItem[] = [];
  for (const e of lib.entities()) {
    if (!lib.isOwn(e.id)) continue;
    const lost = new Set<string>();
    for (const f of fieldsOf(e, lib.look)) if (f.type === 'ref') for (const id of targets(e, f)) if (!id.startsWith('@@') && !found(id)) lost.add(id);
    /* A question about a passage names its work beside the fields. */
    const work = isObject(e.data.passage) ? trimmed(e.data.passage.work) : '';
    if (work !== '' && !found(work)) lost.add(work);
    if (lost.size > 0) out.push({ key: e.id, title: lib.labelTex(e), missing: [...lost].join(', '), entry: e.id });
  }
  return out;
}

/** The open lines, in the order in which they matter; empty: everything is connected. */
export function toConnect(lib: CogitaLibrary, around: ConnectAround): ConnectLine[] {
  const media = lib.docs('media').filter((d) => lib.isOwn(d.id)).map((d) => readMediaDoc(d.id, d.data)).filter((m) => m.file === undefined)
    .map((m): ConnectItem => ({ key: m.id, title: m.name || m.id, ...(m.package === undefined || m.package === '' ? {} : { missing: m.package }), media: m }));
  const flows = new Set(lib.docs('flow').map((d) => d.id));
  const worlds = (around.broken ?? []).map((b): ConnectItem => ({
    key: `${b.from}|${b.ref.handle}:${b.ref.ref}`, title: b.fromTitle, missing: `@@${b.ref.handle}:${b.ref.ref}`, link: { why: b.why, world: b.world, handle: b.ref.handle, ref: b.ref.ref }, ...(flows.has(b.from) ? { flow: b.from } : { entry: b.from })
  }));
  const feedback = feedbackOf(lib).filter((f) => f.state === 'open').map((f): ConnectItem => ({
    key: f.id, title: f.target.label || f.text.slice(0, 80) || '—', ...(f.text.trim() === '' ? {} : { missing: f.text }), feedback: f.category,
    ...(f.target.entity !== undefined && lib.entity(f.target.entity) !== undefined ? { entry: f.target.entity } : f.target.flow !== undefined && flows.has(f.target.flow) ? { flow: f.target.flow } : {})
  }));
  const lines: [ConnectKind, ConnectItem[]][] = [
    ['media', media],
    ['sources', (around.missingSources ?? []).map((s) => ({ key: s.id, title: s.name || s.id }))],
    ['references', lostReferences(lib)],
    ['worlds', worlds],
    ['feedback', feedback],
    ['texts', (around.followed ?? []).map((line, i) => ({ key: String(i), title: line }))]
  ];
  return lines.filter(([, items]) => items.length > 0).map(([kind, items]) => ({ kind, count: items.length, items }));
}
