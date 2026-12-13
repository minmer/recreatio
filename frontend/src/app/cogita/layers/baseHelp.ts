/**
 * 2026-12-11 — HILFE AUS DER BASIS (documentation/cogita-layers/DESIGN.md §4.1): wer in einer Schicht (Odcinek, Arkusz, Zajęcia)
 * falsch antwortet, bekommt die Hilfe der Basis — rein (ohne React). In dieser Reihenfolge:
 * <code>
 *   1. die Erklärung der Frage selbst ("explanation") und ihre Einträge ("explain")
 *   2. die Hilfe eines Ablaufs der Basis für den Fehler-Tag der Antwort: ein Schritt, der eine Basisfassung derselben Gruppe
 *      fragt, und seine Folien hinter „wrong:<tag>" / „retry:<tag>" ("onWrong.byTag", auch ausdrücklich gezogene Wege)
 *   3. sonst die allgemeine Nachhilfe dieses Schrittes ("onWrong.show", die Hilfsschritte hinter „wrong")
 *   4. sonst die Erklärung und die Einträge einer Basisfassung der Gruppe
 * </code>
 */

import type { Card } from '../cardBasics';
import type { Outcome } from '../check';
import type { CogitaLibrary } from '../store';
import type { Entity } from '../schema';
import { answerSignals, isRemedialNode } from '../adaptive';
import { readFlow, type Flow } from '../flow';
import { lines } from '../cardBasics';
import { readGroup } from '../variants';
import { isBoundScope, readScope } from './layers';
import { episodeBindingsOf, isEpisodeFlow } from '../story/storyCore';

/** Woher die Hilfe kommt. */
export type HelpSource = 'question' | 'tag' | 'step' | 'member' | 'none';

export interface BaseHelp {
  /** Die Erklärung (Zapis) — der Frage, sonst einer Basisfassung. */
  readonly explanation?: string;
  /** Einträge/Folien zum Lesen, ohne doppelte, in dieser Reihenfolge (Kennungen). */
  readonly slides: readonly string[];
  /** Die Fehler-Tags der Antwort. */
  readonly tags: readonly string[];
  /** Woher die Folien kommen (die stärkste Quelle). */
  readonly from: HelpSource;
  /** Die Basisfassung, deren Hilfe gilt (2–4). */
  readonly member?: string;
  /** Der Ablauf und Schritt, deren Nachhilfe gilt (2–3). */
  readonly flow?: string;
  readonly step?: string;
}

export const NO_HELP: BaseHelp = { slides: [], tags: [], from: 'none' };

/** Eine Kennung oder ein `@name` → die Kennung eines Eintrags dieser Baza (sonst `null`). */
function entryId(lib: CogitaLibrary, ref: unknown): string | null {
  if (typeof ref !== 'string' || ref.trim() === '') return null;
  const r = ref.trim();
  if (r.startsWith('@')) return lib.byImportRef(r.slice(1), 'entity')?.id ?? null;
  return lib.entity(r) !== undefined ? r : (lib.resolve(r) ?? null);
}

/** Die Fragen der Basis in derselben Gruppe (ohne die gefragte). */
export function baseMembers(lib: CogitaLibrary, group: string, except?: string): Entity[] {
  const name = group.startsWith('group:') ? group.slice('group:'.length) : group;
  return lib.ofKind('question').filter((e) => e.id !== except && readGroup(e.data.group) === name && !isBoundScope(readScope(e.data.scope)));
}

/** Die Folien einer Kette von Hilfsschritten ab `start` (Schritte „show"; bis zu einem anderen Schritt, höchstens 12). */
function chainSlides(lib: CogitaLibrary, flow: Flow, start: string | null): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  let at = start;
  while (at !== null && !seen.has(at) && out.length < 12) {
    seen.add(at);
    const node = flow.graph.nodes.find((n) => n.id === at);
    if (node === undefined || node.type !== 'show') break;
    const id = entryId(lib, node.config.of);
    if (id !== null) out.push(id);
    at = flow.graph.edges.find((e) => e.from === node.id && e.out === 'next')?.to ?? null;
  }
  return out;
}

/** Die Hilfe der Abläufe für eine dieser Fragen: zuerst je Tag, dann die allgemeine. */
function flowHelp(lib: CogitaLibrary, asks: ReadonlySet<string>, tags: readonly string[]): { slides: string[]; from: 'tag' | 'step'; flow: string; step: string; member: string } | null {
  let generic: { slides: string[]; from: 'step'; flow: string; step: string; member: string } | null = null;
  /* 2026-12-13 (Geschichten) — die Reaktionsfolien eines Odcinek-Ablaufs sind Teil SEINER Geschichte, keine Hilfe der Basis. */
  const bindings = episodeBindingsOf(lib);
  for (const doc of lib.docs('flow')) {
    if (isEpisodeFlow(bindings, doc.id)) continue;
    const flow = readFlow(doc.id, doc.data);
    for (const node of flow.graph.nodes) {
      if (node.type !== 'question') continue;
      const id = entryId(lib, typeof node.config.of === 'string' && node.config.of !== '' ? node.config.of : node.config.card);
      if (id === null || !asks.has(id)) continue;
      const out = (exit: string) => flow.graph.edges.find((e) => e.from === node.id && e.out === exit)?.to ?? null;
      for (const tag of tags) {
        const slides = [...chainSlides(lib, flow, out(`wrong:${tag}`)), ...chainSlides(lib, flow, out(`retry:${tag}`))];
        if (slides.length > 0) return { slides: [...new Set(slides)], from: 'tag', flow: flow.id, step: node.id, member: id };
      }
      if (generic === null) {
        const to = out('wrong');
        const first = to === null ? undefined : flow.graph.nodes.find((n) => n.id === to);
        if (first !== undefined && isRemedialNode(first)) {
          const slides = chainSlides(lib, flow, to);
          if (slides.length > 0) generic = { slides, from: 'step', flow: flow.id, step: node.id, member: id };
        }
      }
    }
  }
  return generic;
}

/**
 * DIE HILFE NACH EINER ANTWORT im Kontext: `outcome` wie `CardFace` es meldet, `given` die gegebene Antwort (für die Fehler-Tags).
 * Nach einer richtigen Antwort: keine (`NO_HELP`, nur die Erklärung der Frage, falls sie eine hat).
 */
export function baseHelpFor(lib: CogitaLibrary, card: Card, outcome: Pick<Outcome, 'correct' | 'correctness' | 'marks'>, given?: unknown): BaseHelp {
  const own = card.entity === undefined ? undefined : lib.entity(card.entity);
  const explanation = card.explanation !== undefined && card.explanation !== '' ? card.explanation : undefined;
  const ownSlides = card.explain.map((x) => entryId(lib, x)).filter((x): x is string => x !== null);
  if (outcome.correct) return { ...(explanation === undefined ? {} : { explanation }), slides: [], tags: [], from: explanation === undefined ? 'none' : 'question' };
  const tags = answerSignals(card, own?.data ?? null, given, outcome).tags;
  const members = card.group === undefined ? [] : baseMembers(lib, card.group, card.entity);
  const asks = new Set<string>([...(card.entity === undefined ? [] : [card.entity]), ...members.map((m) => m.id)]);
  const fromFlow = flowHelp(lib, asks, tags);
  const member = members[0];
  const memberSlides = member === undefined ? [] : lines(member.data.explain).map((x) => entryId(lib, x)).filter((x): x is string => x !== null);
  const memberExplanation = member === undefined || typeof member.data.explanation !== 'string' || member.data.explanation.trim() === '' ? undefined : member.data.explanation.trim();
  const slides = [...new Set([...ownSlides, ...(fromFlow?.slides ?? []), ...(fromFlow === null && ownSlides.length === 0 ? memberSlides : [])])];
  const text = explanation ?? memberExplanation;
  const from: HelpSource = fromFlow !== null ? fromFlow.from : ownSlides.length > 0 || explanation !== undefined ? 'question' : slides.length > 0 || text !== undefined ? 'member' : 'none';
  return {
    ...(text === undefined ? {} : { explanation: text }), slides, tags, from,
    ...(fromFlow !== null ? { member: fromFlow.member, flow: fromFlow.flow, step: fromFlow.step } : from === 'member' && member !== undefined ? { member: member.id } : {})
  };
}
