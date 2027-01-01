/**
 * WHAT THE OLDER FIELDS SAY ABOUT RIGHTS — the one place where they are translated. They stay where they are and keep their meaning for the parts that
 * read them; here they become the same answer everybody else gives (`rights.ts`).
 *
 * <code>
 *   text_edition.permitted_usage   private | print | share | live, with `license`
 *   text.origin                    own | adapted | quoted
 *   withheld: "yes"                not shown to everybody
 *   sourcetext.ai: false           not for the assistant
 *   voices                         a singer is heard: only with that singer's yes (`voiceFilesOf`), see `known.ts`
 * </code>
 * Nothing here ever says "free": an old field never said why. Pure — `scripts/app-rights-check.mjs`.
 */

import { isWithheld, str, type LibEntry } from '../libraryKinds';
import { said as plain, type Rights, type Use } from './rights';

const EDITION = 'lit_edition';

/** An edition of the Liturgia: what its licence permits. Shared means: whoever may read the group, also everybody. */
function edition(entry: LibEntry): Rights | null {
  const said = entry.data.permitted_usage;
  if (!Array.isArray(said) || said.length === 0) return null;
  const has = (u: string): boolean => said.includes(u);
  const uses = new Set<Use>(['read']);
  if (has('print')) uses.add('print');
  if (has('live')) uses.add('live');
  if (has('share')) { uses.add('class'); uses.add('public'); }
  const licence = str(entry.data, 'license').trim();
  return { state: has('share') ? 'permission' : 'protected', uses, why: 'edition', by: 'old', ...(licence === '' ? {} : { licence }) };
}

/** What an entry says about itself in the fields of before; `null`: nothing. */
export function oldRights(entry: LibEntry): Rights | null {
  let said: Rights | null = null;
  if (entry.kind === EDITION) said = edition(entry);
  else if (entry.kind === 'text') {
    const origin = str(entry.data, 'origin');
    if (origin === 'own' || origin === 'adapted') said = plain('own', 'ownText');
    else if (origin === 'quoted') said = plain('unclear', 'quotedText');
  }
  const without = new Set<Use>();
  if (isWithheld(entry)) without.add('public');
  if (entry.kind === 'sourcetext' && entry.data.ai === false) without.add('assistant');
  if (without.size === 0 || said === null) return said;
  return { ...said, uses: new Set([...said.uses].filter((u) => !without.has(u))) };
}

/** What an entry forbids although somebody else (its source, its record) allows it. */
export function oldNo(entry: LibEntry): ReadonlySet<Use> {
  const no = new Set<Use>();
  if (isWithheld(entry)) no.add('public');
  if (entry.kind === 'sourcetext' && entry.data.ai === false) no.add('assistant');
  return no;
}
