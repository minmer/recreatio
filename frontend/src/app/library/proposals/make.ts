/** PROPOSALS — one proposal, with a name that stays the same as long as the same things are meant. */
import type { GroupId, Kind, Member, Proposal, Reach, Way } from './model';

/** 53 bits of a text, for a name and nothing else (cyrb53). */
export function nameFor(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

interface More { readonly sure?: boolean; readonly count?: number; readonly won?: number; readonly reach?: Reach; readonly ways: readonly Way[]; /** It means a whole kind of thing: its name does not hang on who is in it. */ readonly wide?: boolean }
export function proposal(group: GroupId, kind: Kind, about: string, members: readonly Member[], { sure = false, count = members.length, won, reach, ways, wide = false }: More): Proposal {
  const id = `${kind}-${nameFor(wide ? kind : `${kind}|${members.map((m) => m.id.toLowerCase()).sort().join('|')}`)}`;
  return { id, group, kind, about, sure, members, count, ways, ...(won === undefined ? {} : { won }), ...(reach === undefined ? {} : { reach }) };
}
