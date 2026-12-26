/**
 * 2026-12-26 — WRITTEN WHILE EVERYTHING MOVED (documentation/COGITA-WORLDS.md, 4d): between the last look at the old base and the commit somebody
 * may write a new entry there, a question to a tower or a remark. The commit cannot know it, and it would stay behind, away from its tower. So
 * `run.ts` (finish) looks once more after the commit and carries it along, on any device, as often as it likes: the second time there is nothing.
 *
 * <code>
 *   late       created after `seen` (of the record: the youngest entry the plan knew) and not one the plan made itself
 *   cut        goes to the new world when more of what it names is there than here ("about" says it alone, if it says anything); one that stays is
 *              left as it is
 *   join       everything goes; what it says of a copy that fell together with its original means the original
 *   names      what it names on the other side of the new border gets its name across ("@@handle:@name", without a lasting name its id)
 * </code>
 * An entry that was there already and was changed meanwhile stops the commit itself (`stale`). Pure; checked in `scripts/app-worlds-cut-check.mjs`.
 */

import type { Entry } from '../../../library/libraryStore';
import { entityOf, isDocKind } from '../../kinds';
import { crossOf, crossText } from '../outerRefs';
import { readFrom } from './before';
import { homeFiles } from './join';
import { withLibrary } from './plan';
import type { CutRecord } from './records';
import { idsAnywhere, isId, mapRefs } from './refs';

/** `data` is the entry's own object when nothing in it changes: then it goes as it lies there. */
export interface Late { readonly entry: Entry; readonly data: Record<string, unknown> }

const NEVER: ReadonlySet<string> = new Set(['settings', 'worldindex', 'worldmap', 'qpath', 'importlog']);
const handleOf = (list: readonly Entry[]): string => { const h = list.find((e) => e.kind === 'settings')?.data.handle; return typeof h === 'string' ? h.toLowerCase() : ''; };
const refOf = (e: Entry | undefined): string => (typeof e?.data._ref === 'string' ? e.data._ref.replace(/^@/, '') : '');

/** What came late into `old` and belongs into `next` (cutting: the new world; joining: the one that holds everything). Both as they are now. */
export function lateOf(r: Pick<CutRecord, 'what' | 'seen' | 'newIds' | 'into' | 'gone'>, old: readonly Entry[], next: readonly Entry[], ids: { readonly old: string; readonly next: string }): Late[] {
  const seen = Date.parse(r.seen ?? '');
  if (!Number.isFinite(seen)) return [];
  const made = new Set([...Object.values(r.newIds.made), r.newIds.record]);
  const late = old.filter((e) => Date.parse(e.createdAt) > seen && !made.has(e.id) && !NEVER.has(e.kind) && (isDocKind(e.kind) || entityOf(e) !== null));
  if (late.length === 0) return [];
  const here = new Map(old.map((e) => [e.id, e] as const)), there = new Map(next.map((e) => [e.id, e] as const));
  const named = new Map(next.flatMap((e) => (refOf(e) === '' ? [] : [[refOf(e), e.id] as const])));

  if (r.what === 'join') {
    const now = new Map<string, string>();
    for (const f of readFrom(next.find((e) => e.kind === 'settings')?.data)) if (f.id === ids.old || f.id === ids.next) for (const [to, was] of Object.entries(f.was)) if (there.has(to) && !there.has(was)) now.set(was, to);
    const handles = new Set([handleOf(old), handleOf(next)].filter((h) => h !== ''));
    return late.map((entry) => {
      const data = mapRefs(entry.data as Record<string, unknown>, (x) => {
        const cross = x.token.startsWith('@@') ? crossOf(x.token) : null;
        if (cross === null) return now.get(x.token);
        if (!handles.has(cross.handle)) return undefined;
        const ref = cross.ref.replace(/^@/, '');
        return named.get(ref) ?? now.get(ref) ?? (there.has(ref) ? ref : undefined);
      });
      return { entry, data: homeFiles(withLibrary(data, ids.old).data, ids.next) };
    });
  }

  const goes = new Set<string>();
  const far = (id: string): boolean => goes.has(id) || (there.has(id) && !here.has(id));
  const wants = (e: Entry): boolean => {
    const count = (v: unknown) => { const n = { here: 0, there: 0 }; for (const id of idsAnywhere(v)) if (far(id)) n.there += 1; else if (here.has(id)) n.here += 1; return n; };
    const about = count(e.data.about), by = about.here + about.there > 0 ? about : count(e.data);
    return by.there > by.here;
  };
  /* A slide of a path that came late, too: until nothing more follows. */
  for (let more = true; more;) { more = false; for (const e of late) if (!goes.has(e.id) && wants(e)) { goes.add(e.id); more = true; } }
  const handle = handleOf(old);
  return late.filter((e) => goes.has(e.id)).map((entry) => {
    const data = mapRefs(entry.data as Record<string, unknown>, (x) => {
      const e = isId(x.token) && x.form !== 'part' && !far(x.token) && !there.has(x.token) ? here.get(x.token) : undefined;
      return e === undefined || handle === '' ? undefined : crossText({ handle, ref: refOf(e) === '' ? e.id : `@${refOf(e)}` });
    });
    return { entry, data: withLibrary(data, ids.old).data };
  });
}
