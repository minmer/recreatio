/**
 * 2026-12-06 — GRUPPEN VON FASSUNGEN („variant groups", COGITA.md §6.6): Fragen mit demselben `"group": "<name>"` prüfen dasselbe,
 * nur anders gefragt. Rein (ohne React), nie gespeichert; geprüft in `scripts/app-variants-check.mjs`.
 * <code>
 *   Zustand    der Zustand JEDER Fassung ist der der Gruppe: die gespeicherten Antworten ALLER Fassungen, nach der Zeit gemischt und
 *              mit demselben `stateOf` abgespielt. Die letzte Antwort auf irgendeine Fassung entscheidet (richtig zählt für die
 *              anderen, ein neuer Fehler wird von einem älteren Erfolg nicht verdeckt), und der Abstand rechnet ab der vorigen
 *              Antwort der Gruppe. Zwei Antworten im selben Augenblick (eine mitgezählte Antwort derselben Gruppe) sind eine — die
 *              schlechtere. Gespeichert wird nichts Neues: ohne den Schlüssel hat jede Frage wieder nur ihre eigene Geschichte.
 *   Einheit    überall, wo die Last des Lernenden gezählt wird, ist die Gruppe EINE Einheit (`unitOf`): Stapel und Folge einer
 *              Powtórka, fällige Zahlen, Durchgang und Stufen eines Turms, Einstufung; die Kenntnis eines Themas wiegt jede
 *              Fassung mit 1/n. Eine Frage ohne Gruppe ist eine Gruppe aus einer.
 *   Fassung    gefragt wird die am wenigsten gekonnte nach IHREN EIGENEN Antworten (`pickVariant`): zuerst eine nie beantwortete,
 *              dann eine zuletzt falsch beantwortete, dann die am längsten nicht beantwortete; Gleichstand zufällig.
 * </code>
 * Ein Schritt eines Ablaufs, der eine Frage nennt, fragt genau sie; die Gruppe entscheidet nur, ob er übersprungen wird.
 */

import type { Card } from './cardBasics';
import { gradeOf, type Mark } from './knowness';

/** Der gespeicherte Name einer Gruppe (`"group"` einer Frage, getrimmt) — `undefined`: keine. */
export const readGroup = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined);

/** Die Kennung der Gruppe in einer Karte (`Card.group`). */
export const groupId = (name: string): string => `group:${name}`;

/** Die Einheit einer Karte: ihre Gruppe, sonst sie selbst. */
export const unitOf = (card: Pick<Card, 'key' | 'group'>): string => card.group ?? card.key;

/* 2026-12-11 (Schichten) — `bound`: die gebundenen Fassungen derselben Gruppe, die eine Basisfassung mitträgt (`Card.bound`). */
type GroupCard = Pick<Card, 'key' | 'group'> & { readonly bound?: Card['bound'] };

/**
 * Je Gruppe ihre Fassungen (Schlüssel, ohne doppelte, in der Reihenfolge der Karten). Gemerkt je Liste. 2026-12-11 (Schichten): dazu
 * die gebundenen Fassungen, die eine Karte der Gruppe trägt (`Card.bound`) — ihre Antworten zählen für die Gruppe (`groupMarks`),
 * gewählt werden sie nie (sie stehen in keiner Liste von Karten).
 */
const INDEX = new WeakMap<readonly GroupCard[], ReadonlyMap<string, readonly string[]>>();
export function groupIndex(cards: readonly GroupCard[]): ReadonlyMap<string, readonly string[]> {
  let out = INDEX.get(cards);
  if (out !== undefined) return out;
  const m = new Map<string, string[]>();
  for (const c of cards) {
    if (c.group === undefined) continue;
    const list = m.get(c.group);
    if (list === undefined) m.set(c.group, [c.key]); else if (!list.includes(c.key)) list.push(c.key);
  }
  for (const c of cards) {
    if (c.group === undefined || c.bound === undefined) continue;
    const list = m.get(c.group)!;
    for (const b of c.bound) if (!list.includes(b.key)) list.push(b.key);
  }
  out = m;
  INDEX.set(cards, out);
  return out;
}

/**
 * 2026-12-11 (Schichten) — WIE VIELE KARTEN DER LISTE je Gruppe (ohne die mitgetragenen gebundenen): eine Gruppe wiegt in der Kenntnis
 * eines Themas 1/n über die Karten, die die Messung sieht — so bleibt das Ergebnis dasselbe wie ohne gebundene Fassungen.
 */
const SIZES = new WeakMap<readonly GroupCard[], ReadonlyMap<string, number>>();
export function groupSizes(cards: readonly GroupCard[]): ReadonlyMap<string, number> {
  let out = SIZES.get(cards);
  if (out !== undefined) return out;
  const keys = new Map<string, Set<string>>();
  for (const c of cards) {
    if (c.group === undefined) continue;
    const set = keys.get(c.group);
    if (set === undefined) keys.set(c.group, new Set([c.key])); else set.add(c.key);
  }
  out = new Map([...keys].map(([g, s]) => [g, s.size] as const));
  SIZES.set(cards, out);
  return out;
}

/** Hat die Liste überhaupt Gruppen? (Ohne: alles wie bisher, nichts wird umgerechnet.) */
export const hasGroups = (cards: readonly GroupCard[]): boolean => groupIndex(cards).size > 0;

/** Die Antworten mehrerer Fassungen als EINE Geschichte: nach der Zeit, gleichzeitige als eine (die schlechtere). */
export function mergeMarks(lists: readonly (readonly Mark[])[]): Mark[] {
  const all = lists.flat().filter((m) => Number.isFinite(m.at)).slice().sort((a, b) => a.at - b.at || a.correctness - b.correctness);
  const out: Mark[] = [];
  for (const m of all) if (out.length === 0 || out[out.length - 1].at !== m.at) out.push(m);
  return out;
}

/**
 * DIE ANTWORTEN EINER KARTE, WIE DIE KENNTNIS SIE BRAUCHT: in einer Gruppe die der ganzen Gruppe, sonst ihre eigenen. Ohne Gruppen in
 * `cards` genau `marks`. Gemerkt je Gruppe (eine Messung fragt jede Fassung).
 */
export function groupMarks(cards: readonly GroupCard[], marks: (key: string) => readonly Mark[]): (key: string) => readonly Mark[] {
  const index = groupIndex(cards);
  if (index.size === 0) return marks;
  const groupOf = new Map<string, string>();
  for (const [g, keys] of index) if (keys.length > 1) for (const k of keys) groupOf.set(k, g);
  const memo = new Map<string, readonly Mark[]>();
  return (key) => {
    const g = groupOf.get(key);
    if (g === undefined) return marks(key);
    let m = memo.get(g);
    if (m === undefined) { m = mergeMarks(index.get(g)!.map((k) => marks(k))); memo.set(g, m); }
    return m;
  };
}

/** Was über die eigenen Antworten einer Fassung zählt: wann zuletzt, und ob die letzte falsch war. `null`: nie beantwortet. */
export interface OwnLast {
  readonly at: number;
  readonly wrong: boolean;
}

/** Die letzte eigene Antwort aus den eigenen (nicht gemischten) Antworten. */
export function ownLast(marks: readonly Mark[]): OwnLast | null {
  let last: Mark | null = null;
  for (const m of marks) if (Number.isFinite(m.at) && (last === null || m.at >= last.at)) last = m;
  return last === null ? null : { at: last.at, wrong: gradeOf(last.correctness) === 'wrong' };
}

/**
 * WELCHE FASSUNG GEFRAGT WIRD: die am wenigsten gekonnte nach ihren eigenen Antworten — nie beantwortet vor zuletzt falsch vor dem am
 * längsten nicht Beantworteten; unter Gleichen entscheidet `tie` (eine Zahl je Schlüssel, z. B. ein Zufall des Laufs). Leer: `null`.
 * `shown`: Fassungen, die IN DIESEM LAUF schon gezeigt wurden — sie kommen nach allen anderen (eine Wiederholung nach einem Fehler zeigt eine
 * andere Fassung, solange es eine gibt; sonst gälte die eben falsch beantwortete als „zuletzt falsch“ und käme gleich wieder).
 */
export function pickVariant(members: readonly string[], own: (key: string) => OwnLast | null, tie: (key: string) => number, shown?: ReadonlySet<string>): string | null {
  let best: { key: string; rank: readonly number[] } | null = null;
  for (const key of members) {
    const o = own(key);
    const again = shown?.has(key) === true ? 1 : 0;
    const rank = o === null ? [again, 0, 0, tie(key)] : o.wrong ? [again, 1, o.at, tie(key)] : [again, 2, o.at, tie(key)];
    if (best === null || before(rank, best.rank)) best = { key, rank };
  }
  return best?.key ?? null;
}

/** Kommt Rang `a` vor Rang `b`? (lexikographisch, kleiner zuerst) */
function before(a: readonly number[], b: readonly number[]): boolean {
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}

/**
 * EINE KARTE JE EINHEIT, in der Reihenfolge der ersten Fassung: jede Gruppe wird durch die Fassung vertreten, die `choose` wählt
 * (sonst die erste). So zählt eine Liste von Karten eine Gruppe einmal.
 */
export function oneEach<C extends GroupCard>(cards: readonly C[], choose?: (members: readonly C[]) => C): C[] {
  const byUnit = new Map<string, C[]>();
  const order: string[] = [];
  for (const c of cards) {
    const u = unitOf(c);
    const list = byUnit.get(u);
    if (list === undefined) { byUnit.set(u, [c]); order.push(u); } else if (!list.some((x) => x.key === c.key)) list.push(c);
  }
  return order.map((u) => { const list = byUnit.get(u)!; return list.length === 1 || choose === undefined ? list[0] : choose(list); });
}

/** Wie viele Einheiten diese Karten sind. */
export const unitCount = (cards: readonly GroupCard[]): number => new Set(cards.map(unitOf)).size;

/** Die Fassungen der Gruppe dieser Karte in `cards` (sie selbst, wenn sie keine hat). */
export function membersOf(card: GroupCard, cards: readonly GroupCard[]): readonly string[] {
  if (card.group === undefined) return [card.key];
  return groupIndex(cards).get(card.group) ?? [card.key];
}

/**
 * WAS FÄLLIG IST, je Einheit gezählt (die Erinnerung des Dienstes, die Zahlen auf Startseite und Baustein): `due` gibt den Termin aus
 * den Antworten (die der Gruppe — `groupMarks`), `count` zählt jede Einheit einmal, `next` ist der früheste Termin.
 */
export function dueUnits<C extends GroupCard>(cards: readonly C[], marks: (key: string) => readonly Mark[], dueOf: (marks: readonly Mark[]) => number | null, now: number, take: (card: C) => boolean = () => true): { readonly count: number; readonly next: number | null } {
  const m = groupMarks(cards, marks);
  const seen = new Set<string>();
  let count = 0;
  let next: number | null = null;
  for (const c of cards) {
    const u = unitOf(c);
    if (seen.has(u) || !take(c)) continue;
    seen.add(u);
    const list = m(c.key);
    if (list.length === 0) continue;
    const due = dueOf(list);
    if (due === null) continue;
    if (due <= now) count += 1;
    if (next === null || due < next) next = due;
  }
  return { count, next };
}

/** Je Karte ihre Einheit — `null`, wenn keine Karte eine Gruppe hat (dann zählt alles wie bisher). */
export function unitMap(cards: readonly GroupCard[]): ReadonlyMap<string, string> | null {
  if (!hasGroups(cards)) return null;
  return new Map(cards.map((c) => [c.key, unitOf(c)] as const));
}

/**
 * EINE FASSUNG JE EINHEIT aus Schlüsseln (Einstufung, Durchgang ohne Bildschirm): je Gruppe die am wenigsten gekonnte nach ihren eigenen
 * Antworten (`own`), Gleichstand zufällig; die Reihenfolge der ersten Fassung bleibt.
 */
export function oneVariantEach(keys: readonly string[], byKey: ReadonlyMap<string, GroupCard>, own: (key: string) => readonly Mark[], random: () => number = Math.random): string[] {
  const cards = keys.map((k) => byKey.get(k) ?? { key: k });
  if (!cards.some((c) => c.group !== undefined)) return [...keys];
  return oneEach(cards, (list) => list.find((c) => c.key === pickVariant(list.map((x) => x.key), (k) => ownLast(own(k)), () => random())) ?? list[0]).map((c) => c.key);
}

/** Der Fingerabdruck einer Karte nach ihrem Schlüssel (gemerkt je Liste) — für `learner.marks` in Zählungen über Schlüssel. */
/* 2026-12-11 (Schichten) — auch die Fingerabdrücke der gebundenen Fassungen, die eine Karte mitträgt (`Card.bound`). */
type FpCard = Pick<Card, 'key' | 'fingerprint'> & { readonly bound?: Card['bound'] };
const FP = new WeakMap<readonly FpCard[], ReadonlyMap<string, string>>();
export function fpOf(cards: readonly FpCard[], key: string): string | undefined {
  let m = FP.get(cards);
  if (m === undefined) {
    const out = new Map(cards.map((c) => [c.key, c.fingerprint] as const));
    for (const c of cards) for (const b of c.bound ?? []) if (!out.has(b.key)) out.set(b.key, b.fingerprint);
    m = out;
    FP.set(cards, m);
  }
  return m.get(key);
}

/** Die Kennungen eines Verweisfelds (Text oder {value}) — für "about" der Fassungen in Vorschau und Abschrift. */
export const refList = (v: unknown): string[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v])
  .map((x) => (typeof x === 'string' ? x : typeof x === 'object' && x !== null && typeof (x as { value?: unknown }).value === 'string' ? (x as { value: string }).value : '')).filter((x) => x !== '');
