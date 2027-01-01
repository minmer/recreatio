/**
 * WHAT IS OUTSIDE ALREADY — in every open library that others read: whole texts and files that are protected or of which nobody knows, unusually long
 * quotations, and public things that name something private. Shown, nothing is changed.
 *
 * Pure — `scripts/app-rights-check.mjs`.
 */

import { ids, str } from '../libraryKinds';
import { hiddenIn, type PublicWorld } from '../../refs/publicOnly';
import { closed } from './rights';
import { longQuote } from './decide';
import { RIGHTS_KIND } from './kind';
import type { Known } from './known';
import type { Placed } from './run';

/** Whom a library reaches: everybody, or members, classes, whoever has a link. */
export type Open = 'everybody' | 'others';
export type Reason = 'protected' | 'unclear' | 'long' | 'log' | 'names' | 'points';
export interface Finding { readonly entry: Placed; readonly open: Open; readonly why: Reason; /** What it names or points at. */ readonly at?: string }

export interface OutsideFrom {
  readonly entries: readonly Placed[];
  /** `null`: nobody but whoever writes there. */
  readonly openOf: (library: string) => Open | null;
  readonly known: Known;
  readonly filesOf: (entry: Placed) => readonly { readonly file: string; readonly voice: boolean }[];
  readonly world: PublicWorld;
  /** A library that keeps rights: does the service hold all of these back from everybody but whoever writes there? Then they are not outside. */
  readonly heldBack?: (library: string, ids: readonly string[]) => boolean;
}

const TEXTS: ReadonlySet<string> = new Set(['sourcetext', 'wording', 'lit_edition']);

/** Every string of an entry, however deep. */
function* strings(value: unknown, depth = 0): Generator<string> {
  if (typeof value === 'string') yield value;
  else if (depth < 8 && typeof value === 'object' && value !== null) for (const one of Object.values(value)) yield* strings(one, depth + 1);
}

export function outside({ entries, openOf, known, filesOf, world, heldBack = () => false }: OutsideFrom): Finding[] {
  const out: Finding[] = [];
  /* Short names of things only I can read. One without a number or a hyphen may be a word of the language, and is left out. */
  const secret = new Map<string, Placed>();
  for (const e of entries) if (openOf(e.libraryId) === null && e.key !== undefined && e.key.length >= 6 && /[\d-]/.test(e.key)) secret.set(e.key.toLowerCase(), e);
  for (const e of entries) {
    const open = openOf(e.libraryId);
    if (open === null || e.kind === RIGHTS_KIND) continue;
    /* The note about an import keeps the whole imported words once more. A library that keeps rights never gives one out, marked or not. */
    if (e.kind === 'importlog') { if (!heldBack(e.libraryId, [])) out.push({ entry: e, open, why: 'log' }); continue; }
    if (TEXTS.has(e.kind)) {
      const parts = e.kind === 'sourcetext' && Array.isArray(e.data.parts) ? (e.data.parts as { id?: unknown }[]).flatMap((p) => (typeof p?.id === 'string' ? [p.id] : [])) : [];
      const rights = known.whole(e.id, parts);
      if ((rights === null || closed(rights.state)) && !(parts.length > 0 || e.kind === 'wording' ? heldBack(e.libraryId, parts.length > 0 ? parts : [e.id]) : false)) out.push({ entry: e, open, why: rights?.state === 'protected' ? 'protected' : 'unclear' });
    }
    if (e.kind === 'work') {
      const all = filesOf(e).filter((f) => !heldBack(e.libraryId, [f.file])).map((f) => known.file(e.id, f.file, f.voice));
      if (all.some((r) => r === null || closed(r.state))) out.push({ entry: e, open, why: all.some((r) => r?.state === 'protected') ? 'protected' : 'unclear' });
    }
    if (e.kind === 'quote' && longQuote(str(e.data, 'text'), known.of(e.id))) out.push({ entry: e, open, why: 'long' });
    if (open !== 'everybody') continue;
    for (const h of hiddenIn(e.kind, e.data, world)) { out.push({ entry: e, open, why: 'points', at: h.title }); break; }
    if (secret.size > 0) {
      const named = [...strings(e.data)].flatMap((s) => s.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}_-]{4,}[\p{L}\p{N}]/gu) ?? []).find((w) => secret.has(w));
      if (named !== undefined) out.push({ entry: e, open, why: 'names', at: named });
    }
  }
  return out;
}

/** The works that need a word: books, scores, recordings and so on; a piece, a periodical only hold others together. */
export const needsWord = (e: Placed): boolean => e.kind === 'work' ? !['periodical', 'album'].includes(str(e.data, 'workType')) : e.kind === 'lit_edition' || (e.kind === 'sourcetext' && ids(e.data, 'work').length === 0);
