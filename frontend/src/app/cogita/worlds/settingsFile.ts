/**
 * 2026-12-26 — WHAT A FILE SAYS OF A WORLD'S PLACE AMONG THE OTHERS (documentation/COGITA-WORLDS.md, 4e; `settings` in `json.ts`).
 * <code>
 *   out   groups, worlds, handle as they are · home "@@handle" (an addition), from, movedTo [{id, at}] — for reading only
 *         never `before` (the bookkeeping of a cut) and never the entry `circle`
 *   in    home, from, movedTo, before, circle are left out: a file makes no addition and invents no origin; it is said only when the file
 *         says something else than the base (`cogitaWorlds.import.readOnly`)
 *         groups: a name is enough; the id of the same group is found by its name, `at` is now when something is new
 *         worlds: added to those the base knows, none is taken away — a copy for AI leaves out the ones its reader may not know
 *         sources: a name that is missing is taken from the base (the same reason); the base in which a divided world keeps its kinds and
 *         templates (`commonOf`, 4d) stays: a file from before the cut does not know it, and without it no tower has a question any more
 * </code>
 * Pure; checked in `scripts/app-worlds-ai-check.mjs`.
 */

import { t } from '../../core/i18n';
import { isObject } from '../../core/jsonKit';
import { readSources, readWorlds, WORLDS_MAX, type CogitaLibrary } from '../store';
import { readFrom } from './cut/before';
import { readGroups } from './groups';
import { homeIdOf } from './home';
import { GROUPS_MAX, type WorldGroup } from './types';

type Data = Readonly<Record<string, unknown>>;
type Base = Pick<CogitaLibrary, 'store' | 'settings' | 'settingsEntry' | 'libraryId'> & Partial<Pick<CogitaLibrary, 'sourceList'>>;

/** For reading only: an import takes none of it. */
const READ_ONLY = ['home', 'from', 'movedTo'] as const;
const rows = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);

/** Does this source hold what a world that was divided shares with the others (`cut/plan.ts` COMMON_OF)? It is no source to be taken away. */
export const isShared = (lib: Base, id: string): boolean => lib.sourceList?.().some((s) => s.store.libraryId === id && s.store.all().some((e) => e.kind === 'settings' && rows(e.data.commonOf).includes(lib.libraryId))) === true;

/** The settings of this base as they go into a file. */
export function settingsOut(lib: Base, data: Data): Record<string, unknown> {
  const { before: _b, circle: _c, home: _h, from: _f, movedTo, ...rest } = data;
  const home = homeIdOf(lib.store);
  const from = readFrom(data).map(({ id, at }) => ({ id, at }));
  return {
    ...rest,
    ...(home === null ? {} : { home: `@@${lib.settings().worlds.find((w) => w.id.toLowerCase() === home.toLowerCase())?.handle ?? home}` }),
    ...(from.length === 0 ? {} : { from }), ...(rows(movedTo).length === 0 ? {} : { movedTo })
  };
}

const said = (v: unknown): string => String(v).replace(/\s+/g, ' ').trim();

/** The groups of a file: `{id, name}`, or only a name. */
function groupsIn(raw: unknown, had: readonly WorldGroup[], now: string, mint: (slot: string) => string): WorldGroup[] {
  const out: WorldGroup[] = [];
  for (const one of rows(raw)) {
    const o: Data = typeof one === 'string' ? { name: one } : isObject(one) ? one : {};
    const name = typeof o.name === 'string' ? said(o.name) : '';
    const id = typeof o.id === 'string' && o.id.trim() !== '' ? o.id.trim().toLowerCase() : had.find((g) => g.name.toLowerCase() === name.toLowerCase())?.id ?? mint(`g:${name.toLowerCase()}`);
    const before = had.find((g) => g.id === id);
    out.push(before !== undefined && (name === '' || before.name === name) ? before : { id, name, at: now });
  }
  return readGroups(out);
}

/** The settings of a file as the base takes them. `mint`: a new id, the same one whenever this document is planned again. */
export function settingsIn(lib: Base, raw: Data, warnings: string[], mint: (slot: string) => string, now = new Date().toISOString()): Record<string, unknown> {
  const { before: _b, circle, home: _h, from: _f, movedTo: _m, ...rest } = raw;
  const mine = settingsOut(lib, lib.settingsEntry()?.data ?? {});
  const other: string[] = READ_ONLY.filter((k) => raw[k] !== undefined && raw[k] !== null && JSON.stringify(raw[k]) !== JSON.stringify(mine[k]));
  if (circle !== undefined) other.push('circle');
  if (other.length > 0) warnings.push(t('cogitaWorlds.import.readOnly', { keys: other.map((k) => `"${k}"`).join(', ') }));
  const had = lib.settings();
  const out: Record<string, unknown> = { ...rest };
  if (raw.groups !== undefined && raw.groups !== null) {
    out.groups = groupsIn(raw.groups, had.groups ?? [], now, mint);
    if (rows(raw.groups).length > GROUPS_MAX) warnings.push(t('cogitaWorlds.import.groupsMax', { max: GROUPS_MAX }));
  }
  if (Array.isArray(raw.worlds)) {
    const worlds = readWorlds(raw.worlds);
    out.worlds = [...worlds, ...had.worlds.filter((w) => !worlds.some((x) => x.id === w.id || x.handle === w.handle))].slice(0, Math.max(WORLDS_MAX, worlds.length));
  }
  if (Array.isArray(raw.sources)) {
    const names = new Map(had.sources.map((s) => [s.id, s.name] as const));
    const nameless = new Set(raw.sources.filter((s): s is Data => isObject(s) && (typeof s.name !== 'string' || s.name.trim() === '')).map((s) => s.id));
    if (nameless.size > 0) out.sources = readSources(raw.sources).map((s) => (nameless.has(s.id) && names.has(s.id) ? { ...s, name: names.get(s.id)! } : s));
  }
  if (raw.sources !== undefined) {
    const said_ = readSources(out.sources), shared = had.sources.filter((s) => !said_.some((x) => x.id === s.id) && isShared(lib, s.id));
    if (shared.length > 0) {
      out.sources = [...said_, ...shared];
      warnings.push(t('cogitaWorlds.import.sharedStays', { name: shared.map((s) => s.name).join(', ') }));
    }
  }
  return out;
}
