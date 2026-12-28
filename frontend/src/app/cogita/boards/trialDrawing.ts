/**
 * EVERY BOARD OF A FILE IS DRAWN ONCE BEFORE IT IS THERE (2026-12-28) — on a phone, held upright and sideways, and on a desktop: opened and as
 * its parents show it. Pure (no browser), so `check_import` tells an assistant the same as the preview of the app. Only boards the file
 * brings, and the parents of those; a large file is tried as far as the time goes, and the rest is counted.
 */

import { t } from '../../core/i18n';
import { faultsOf } from '../../pages/motion/scene/scheme/faults';
import { layoutScheme } from '../../pages/motion/scene/scheme/layout';
import type { ImportPlan } from '../json';
import { labelOf, type Entity, type KindDef, type Lookup } from '../schema';
import type { CogitaLibrary } from '../store';
import { boardsAfter } from './boardCheck';
import { schemeOf, type BoardLookup } from './boardScheme';
import { spelled } from '../../pages/motion/scene/scheme/spelled';

const SCREENS = [{ key: 'phone', width: 390, height: 640 }, { key: 'sideways', width: 844, height: 350 }, { key: 'desktop', width: 1280, height: 680 }] as const;
/** A browser needs about 5 ms for a board, the check of the service (Jint) and a busy machine many times that. */
const TIME_MS = 10_000;
const NAMES = 4;

export function tryDrawings(lib: CogitaLibrary, plan: Pick<ImportPlan, 'kinds' | 'entities' | 'docs' | 'removals'>, time = TIME_MS): string[] {
  const planned = new Set(plan.docs.filter((d) => d.kind === 'board').map((d) => d.id));
  if (planned.size === 0) return [];
  const { boards, book } = boardsAfter(lib, plan.docs, new Set((plan.removals ?? []).map((r) => r.id)));
  const kinds = new Map(plan.kinds.map((k) => [k.id, k.def]));
  const kindOf = (id: string): KindDef | undefined => kinds.get(id) ?? lib.kind(id);
  const ents = new Map(plan.entities.map((e): [string, Entity] => [e.id, { id: e.id, kinds: e.kinds, data: e.data }]));
  const look: Lookup = { kind: kindOf, entity: (id) => ents.get(id) ?? lib.entity(id) };
  const on: BoardLookup = { book, board: (id) => boards.get(id), card: (id) => { const e = look.entity(id); return e === undefined ? undefined : { text: labelOf(e, look) }; } };
  const list = [...boards.values()].filter((b) => planned.has(b.id) || b.items.some((x) => x.board !== undefined && planned.has(x.board)));
  const out: string[] = [];
  const until = Date.now() + time;
  for (const [n, b] of list.entries()) {
    if (Date.now() > until) { out.push(t('cogitaBoards.trial.rest', { count: list.length - n })); break; }
    const scheme = spelled(schemeOf(b, on), book);
    const name = b.name || b.id;
    const names = (ids: readonly string[]): string => `${[...new Set(ids)].slice(0, NAMES).map((x) => `"${x}"`).join(', ')}${new Set(ids).size > NAMES ? ' …' : ''}`;
    for (const s of SCREENS) {
      const f = faultsOf(layoutScheme(scheme, { width: s.width, height: s.height, book }), s);
      const where = { board: name, screen: t(`cogitaBoards.trial.${s.key}`) };
      if (f.overlaps.length > 0) out.push(t('cogitaBoards.trial.overlap', { ...where, list: names(f.overlaps.flat()) }));
      if (f.crossed.length > 0) out.push(t('cogitaBoards.trial.crossed', { ...where, list: names(f.crossed.map((c) => c.link)), over: names(f.crossed.map((c) => c.over)) }));
      const small = f.small[0];
      if (small !== undefined) out.push(t('cogitaBoards.trial.small', { ...where, list: names(f.small.flatMap((x) => x.ids)), px: Math.round(small.px) }));
    }
  }
  return out;
}
