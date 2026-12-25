/**
 * 2026-12-25 — THE LASTING ADDRESS OF A TOWER (Common goal, Cogita package 2; COGITA.md §14 „Addresses"):
 * `#/workspace/learn/<base>/swiat/wieza/<id>` — the base by its UUID, the tower by its id. It stays valid while improved versions of
 * the world are imported into the same base (DECISIONS.md decision 13: the import keeps the ids of the entries it knows by their
 * lasting names). The view stands in it only when the map shows another one than the base's own world. Pure.
 * <code>
 *   towerHash(href, id, view, defaultView)   the hash, through the base's own `href` (`cogitaPath`)
 *   fullAddress(hash, at)                    what „Copy address" copies: origin + path + that hash
 * </code>
 * A lasting name works in its place too (`…/wieza/@zs%2Ft%2Fkrzyz`, resolved through `byImportRef`); each segment is decoded, so a
 * name with „/" must be percent-encoded.
 */

import { worldTrail } from '../../ui/stage/stageModel';

export function towerHash(href: (...tail: readonly string[]) => string, id: string, view: string | null, defaultView: string | null): string {
  return href('swiat', ...worldTrail(view !== null && view !== defaultView ? view : null, { kind: 'tower', id }));
}

/** The page's own address with this hash (a `file:` page has no origin: then the address up to its query). */
export function fullAddress(hash: string, at: Pick<Location, 'origin' | 'pathname' | 'href'>): string {
  const base = at.origin !== '' && at.origin !== 'null' ? `${at.origin}${at.pathname}` : at.href.replace(/[?#].*$/, '');
  return `${base}${hash.startsWith('#') ? hash : `#${hash}`}`;
}
