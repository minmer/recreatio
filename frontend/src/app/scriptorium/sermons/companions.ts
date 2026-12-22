/**
 * COMPANIONS OF A DAY (2026-12-23) — a Roraty day has the sermon and also the booklet day, the card, the picture, the leaflet and
 * later the article. They are materials WITH A ROLE (`role`: meditation, card, picture, youth, article, leaflet, original, draft)
 * on the node of the day (or its variants and the whole), pointing at a text, a node of another project (the booklet's day 5 —
 * the booklet stays its own work) or a file/link. The sermon page shows them under „Na ten dzień", the board around the day. Pure.
 */

import type { MediaRef } from '../../cogita/schema';
import { mediaOf } from '../../library/music';
import { COMPANION_ROLES, itemsOf, str, type LibEntry, type Lookup } from '../../library/libraryKinds';
import type { Place } from './sermonModel';

export interface Companion {
  /** `<owner id>:<item id>`. */
  readonly key: string;
  readonly role: string;
  /** The role's name (a known one translated, an own word as written). */
  readonly roleName: string;
  readonly label: string;
  /** The entry it points at (a text, a node of another project, a quote …), if any and readable. */
  readonly target: LibEntry | undefined;
  /** The text to open: the target if it is a text, the text of a target node. */
  readonly textId: string | null;
  readonly url: string;
  readonly file: MediaRef | null;
  readonly note: string;
  /** Where it hangs: a node of the place, the project, or the text itself. */
  readonly owner: string;
  readonly ownerLevel: 'text' | 'node' | 'project';
  readonly proposed: boolean;
}

export const roleName = (role: string): string => COMPANION_ROLES.find((r) => r.value === role)?.label ?? role;

/** A material is a companion when it has a role, or points at a text or node. */
function companionOf(item: Record<string, unknown>, owner: string, ownerLevel: Companion['ownerLevel'], look: Lookup): Companion | null {
  const ref = str(item, 'ref').trim();
  const target = ref === '' ? undefined : look.get(ref);
  const role = str(item, 'role').trim();
  if (role === '' && !(target !== undefined && (target.kind === 'text' || target.kind === 'node'))) return null;
  const textId = target === undefined ? null : target.kind === 'text' ? target.id : target.kind === 'node' ? (str(target.data, 'text').trim() || null) : null;
  const label = str(item, 'label').trim() || (target === undefined ? '' : str(target.data, 'title').trim());
  return {
    key: `${owner}:${str(item, 'id') || label}`, role, roleName: role === '' ? '' : roleName(role), label, target, textId,
    url: str(item, 'url').trim(), file: mediaOf(item.file), note: str(item, 'note').trim(), owner, ownerLevel, proposed: str(item, 'proposed') === 'yes'
  };
}

/** The companions of a text where it stands: its own, those of the nodes of its place (deepest first), then the structure's. */
export function companionsOf(text: LibEntry, place: Pick<Place, 'model' | 'path'> | null, look: Lookup): Companion[] {
  const out: Companion[] = [];
  const add = (entry: LibEntry | undefined, level: Companion['ownerLevel']) => {
    if (entry === undefined) return;
    for (const item of itemsOf(entry.data, 'materials')) {
      const c = companionOf(item, entry.id, level, look);
      if (c !== null && c.textId !== text.id && !out.some((o) => o.key === c.key)) out.push(c);
    }
  };
  add(text, 'text');
  if (place !== null) {
    for (let i = place.path.length - 1; i >= 0; i -= 1) add(look.get(place.path[i]!.id), 'node');
    add(look.get(place.model.project.id) ?? place.model.project, 'project');
  }
  return out;
}
