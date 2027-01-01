/**
 * WHAT AN IMPORT OF THE SCRIPTORIUM MUST NOT GET WRONG ABOUT SERMONS AND THE ARCHIVE (2026-12-23) — checked on the document
 * (with the stored entries it changes) before the import is planned; the same code runs in the app, the checks and the service
 * (`check_import`, via `importCheck/`). Errors stop the import, warnings are shown.
 *
 * <code>
 *   errors     a point in two groups of a board · an unknown link or note kind · a cycle of includes · a picture's focus outside 0–1 ·
 *              a "quoted" text into the Scriptorium of a public area
 *   warnings   unknown point ids (groups, links, ways, notes, coverage) · an include of a text that is not a block · skip/order naming
 *              points the block does not have · an unknown strand key · a picture without file and without package path ·
 *              places of service whose times overlap
 * </code>
 */

import { t } from '../../core/i18n';
import type { ImportBase } from '../../library/libraryJson';
import { itemsOf, str, tidyKey, type EntryData, type LibEntry, type Lookup } from '../../library/libraryKinds';
import { planOf } from '../sermon';
import { flatPlan, includeCycle, isBlock } from './blocks';
import { LINK_KINDS, mergeBoard, NOTE_KINDS } from './boardData';
import { readStation, stationName, stationOverlaps } from './stations';
import { strandKeysIn, strandsOf } from './strands';
import { passageProblems, type PassageLook } from './passages/passageCheck';
import { mainProblems } from './passages/homeCheck';
import { mergeItems } from './proposals';

export interface DocProblems { readonly errors: string[]; readonly warnings: string[] }

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const tokenOf = (x: unknown): string => (typeof x === 'string' ? x.trim().replace(/^@/, '') : '');

/** The document's entries over the stored ones: a lookup that resolves `@key`, keys and ids, with the import's data laid over. */
type Look = Lookup & { all(): readonly LibEntry[] };

function lookOver(list: readonly Record<string, unknown>[], base: ImportBase & { all?: () => readonly LibEntry[] }): { look: Look; mine: LibEntry[] } {
  const mine: LibEntry[] = [];
  list.forEach((raw, i) => {
    const kind = typeof raw.kind === 'string' ? raw.kind : '';
    const id = typeof raw.id === 'string' && raw.id.trim() !== '' ? raw.id.trim() : '';
    const key = tokenOf(raw.key);
    const stored = (id === '' ? undefined : base.get(id)) ?? (key === '' ? undefined : base.byKey(key) ?? base.byKey(tidyKey(key)));
    const before = stored?.kind === kind ? stored.data : {};
    const given = isObj(raw.data) ? raw.data : {};
    const data: EntryData = { ...before, ...given };
    /* a board and a picture change key by key (libraryJson mergeObjectField): check what the import will leave */
    if (isObj(given.board)) { const merged = mergeBoard(before.board, given.board); if (merged === undefined) delete (data as Record<string, unknown>).board; else (data as Record<string, unknown>).board = merged; }
    if (isObj(given.picture) && isObj(before.picture)) (data as Record<string, unknown>).picture = { ...before.picture, ...given.picture };
    /* 2026-12-27 — passages, boards and issues are merged by their ids: check what the import will leave */
    for (const list of ['passages', 'boards', 'issues'] as const) if (given[`${list}$`] !== 'replace' && Array.isArray(given[list]) && Array.isArray(before[list])) (data as Record<string, unknown>)[list] = mergeItems(itemsOf(before, list), itemsOf(given, list).filter((x) => x.remove !== true));
    mine.push({ id: stored?.id ?? (id || (key === '' ? `#${i + 1}` : `@${key}`)), kind, key: key || stored?.key, data } as LibEntry);
  });
  const find = (token: string): LibEntry | undefined => {
    const bare = token.replace(/^@/, '');
    if (bare === '') return undefined;
    const lower = bare.toLowerCase();
    return mine.find((e) => e.id === bare || e.id === `@${bare}` || (e.key ?? '').toLowerCase() === lower) ?? base.get(bare) ?? base.byKey(bare);
  };
  const all = (): LibEntry[] => [...mine, ...(base.all?.() ?? []).filter((e) => !mine.some((m) => m.id === e.id))];
  return { look: { get: find, byKey: find, all } as unknown as Look, mine };
}

const titleOf = (e: LibEntry): string => str(e.data, 'title').trim() || str(e.data, 'place').trim() || (e.key ?? e.id);

export function sermonDocProblems(list: readonly unknown[], base: ImportBase & { all?: () => readonly LibEntry[] }, options: { readonly isPublic?: boolean; readonly boards?: PassageLook } = {}): DocProblems {
  const errors: string[] = [];
  const warnings: string[] = [];
  const { look, mine } = lookOver(list.filter(isObj), base);
  const idsOf = new Map<string, Set<string>>();
  const pointIds = (text: LibEntry): Set<string> => {
    let ids = idsOf.get(text.id);
    if (ids === undefined) { ids = new Set(flatPlan(text, look, { keepSkipped: true }).map((p) => p.id)); idsOf.set(text.id, ids); }
    return ids;
  };
  const unknown = (text: LibEntry, where: string, ids: readonly string[]) => {
    const have = pointIds(text);
    if (have.size === 0) return;
    const missing = ids.filter((id) => id !== '' && !have.has(id));
    if (missing.length > 0) warnings.push(t('sermonImport.unknownPoints', { title: titleOf(text), where, list: missing.join(', ') }));
  };

  for (const e of mine) {
    const d = e.data;
    /* -- pictures (every kind that has one) -- */
    if (isObj(d.picture)) {
      const p = d.picture;
      if (!(isObj(p.file) && typeof p.file.file === 'string' && p.file.file !== '') && str(p, 'package').trim() === '') warnings.push(t('sermonImport.pictureNoFile', { title: titleOf(e) }));
      if (isObj(p.focus)) {
        const out = ['x', 'y'].filter((k) => { const n = Number((p.focus as Record<string, unknown>)[k]); return !Number.isFinite(n) || n < 0 || n > 1; });
        if (out.length > 0) errors.push(t('sermonImport.focusOutside', { title: titleOf(e), list: out.join(', ') }));
      }
    }
    if (e.kind === 'text') {
      /* -- origin -- */
      if (options.isPublic === true && str(d, 'origin') === 'quoted') errors.push(t('sermonImport.quotedPublic', { title: titleOf(e) }));
      /* -- includes -- */
      for (const p of planOf(d)) {
        if (p.include === undefined) continue;
        const block = look.get(p.include);
        if (block === undefined) continue;
        if (!isBlock(block)) warnings.push(t('sermonImport.notBlock', { title: titleOf(e), point: p.id, block: titleOf(block) }));
        const own = new Set(planOf(block.data).map((x) => x.id));
        const wrong = [...(p.skip ?? []), ...(p.order ?? [])].filter((id) => !own.has(id));
        if (wrong.length > 0) warnings.push(t('sermonImport.blockLacks', { title: titleOf(e), point: p.id, block: titleOf(block), list: [...new Set(wrong)].join(', ') }));
      }
      const cycle = includeCycle(e.id, (id) => { const x = look.get(id); return x === undefined ? undefined : planOf(x.data).map((p) => ({ ...p, include: p.include === undefined ? undefined : look.get(p.include)?.id ?? p.include })); });
      if (cycle !== null) errors.push(t('sermonImport.includeCycle', { list: cycle.map((id) => { const x = look.get(id); return x === undefined ? id : titleOf(x); }).join(' → ') }));
      if (options.boards !== undefined) warnings.push(...mainProblems(titleOf(e), d, options.boards));
      /* -- board -- */
      if (isObj(d.board)) {
        const groups = itemsOf(d.board, 'groups');
        const seen = new Map<string, string>();
        for (const g of groups) {
          const points = Array.isArray(g.points) ? g.points.filter((x): x is string => typeof x === 'string') : [];
          unknown(e, t('sermonImport.whereGroup', { group: str(g, 'title') || str(g, 'id') }), points);
          for (const p of points) {
            const was = seen.get(p);
            if (was !== undefined && was !== str(g, 'id')) errors.push(t('sermonImport.twoGroups', { title: titleOf(e), point: p }));
            seen.set(p, str(g, 'id'));
          }
        }
        for (const l of itemsOf(d.board, 'links')) {
          unknown(e, t('sermonImport.whereLink', { link: str(l, 'id') }), [str(l, 'from'), str(l, 'to')]);
          if (!LINK_KINDS.includes(str(l, 'kind'))) errors.push(t('sermonImport.linkKind', { title: titleOf(e), kind: str(l, 'kind'), list: LINK_KINDS.join(', ') }));
        }
        for (const w of itemsOf(d.board, 'ways')) unknown(e, t('sermonImport.whereWay', { way: str(w, 'name') || str(w, 'id') }), Array.isArray(w.points) ? w.points.filter((x): x is string => typeof x === 'string') : []);
      }
      /* -- notes to improve -- */
      for (const n of itemsOf(d, 'improve')) {
        if (!NOTE_KINDS.includes(str(n, 'kind'))) errors.push(t('sermonImport.noteKind', { title: titleOf(e), kind: str(n, 'kind'), list: NOTE_KINDS.join(', ') }));
        unknown(e, t('sermonImport.whereNote', { note: str(n, 'id') }), [str(n, 'point'), str(n, 'after')]);
      }
      /* -- strands: the project of the text (its own, or the project of a node that holds it) -- */
      const keys = strandKeysIn(str(d, 'body'));
      if (keys.length > 0) {
        const projectId = tokenOf((Array.isArray(d.project) ? d.project[0] : d.project));
        const holder = look.all().find((n) => n.kind === 'node' && [str(n.data, 'text')].some((x) => look.get(x)?.id === e.id));
        const project = look.get(projectId) ?? (holder === undefined ? undefined : look.get(str(holder.data, 'project')));
        const known = new Set(project === undefined ? [] : strandsOf(project.data).map((s) => s.key));
        const wrong = keys.filter((k) => !known.has(k));
        if (wrong.length > 0) warnings.push(t('sermonImport.unknownStrand', { title: titleOf(e), list: wrong.join(', '), project: project === undefined ? '—' : titleOf(project) }));
      }
    }
    /* -- coverage of a delivery against its text's plan -- */
    if (e.kind === 'delivery') {
      const texts = Array.isArray(d.texts) ? d.texts : [];
      const text = look.get(typeof texts[0] === 'string' ? texts[0] : '');
      const spoken = passageProblems([text === undefined ? '' : titleOf(text), str(d, 'date')].filter((x) => x !== '').join(' · ') || e.id, d, text?.data, options.boards ?? { board: () => undefined, idOf: (x) => x.replace(/^@/, '').toLowerCase() });
      errors.push(...spoken.errors);
      warnings.push(...spoken.warnings);
      if (text !== undefined) {
        const said = itemsOf(d, 'coverage').map((c) => str(c, 'point').trim());
        unknown(text, t('sermonImport.whereCoverage', { date: str(d, 'date') }), said);
        /* an include point has no words of its own: its coverage is per block point (`z5/t3`) */
        const includes = new Set(flatPlan(text, look, { keepSkipped: true }).filter((p) => p.kind === 'block').map((p) => p.id));
        const onInclude = said.filter((id) => includes.has(id));
        if (onInclude.length > 0) warnings.push(t('sermonImport.coverageOnInclude', { title: titleOf(text), date: str(d, 'date'), list: onInclude.join(', ') }));
      }
    }
  }
  /* -- places of service -- */
  const stations = look.all().filter((x) => x.kind === 'station').map(readStation);
  for (const [a, b] of stationOverlaps(stations)) {
    if (mine.some((m) => m.id === a.id || m.id === b.id)) warnings.push(t('sermonImport.stationOverlap', { a: stationName(a), b: stationName(b) }));
  }
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] };
}
