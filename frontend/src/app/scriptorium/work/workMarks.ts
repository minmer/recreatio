/**
 * EINGEFÜHRT, BEVOR ES GEBRAUCHT WIRD — das Register der Vorkommen (2026-11-15).
 *
 * Jeder Begriff, jede Idee, Person, jeder Ort hat Vorkommen mit einer Rolle: eingeführt (`intro`), definiert
 * (`def`), Beispiel (`ex`), gebraucht (`use`), wieder aufgenommen (`recall`, in einer Zusammenfassung). Woher sie
 * kommen:
 *   - am Knoten (`marks`) — so geht es, bevor es Prosa gibt;
 *   - im Zapis seines Textes, in Plan und Treść: `[[Anna|@anna|intro]]` (ohne Rolle: gebraucht);
 *   - ohne Link: ein Wort des Textes ist eine Form eines Eintrags (`formsOf`) — gebraucht, aber nur für Einträge,
 *     die irgendwo im Werk ausdrücklich markiert sind (sonst spräche jeder Name, der zufällig passt).
 *
 * Das Register gilt je Weg: dieselben Vorkommen, in der Lesereihenfolge des Weges.
 */

import { ids, refTarget, str, wordCount, type LibEntry, type Lookup } from '../../library/libraryKinds';
import { parseMarkup, plainText, walkBlocks, walkInline, type Block, type Inline } from '../../library/libraryMarkup';
import { planOf } from '../sermon';
import { formsOf, type WorkKnowledge } from './workKnowledge';
import { appLang } from '../../core/i18n';
import { exactPattern, inflectedPattern, wordKey, type InflectLang } from './workInflect';
import { isMarkRole, linear, type MarkRole, type Placed, type WorkLook, type WorkModel, type WorkNode, type WorkPath } from './workModel';

export type Where = 'node' | 'plan' | 'body' | 'implicit';

export interface Occurrence {
  readonly entity: string;
  readonly node: string;
  readonly role: MarkRole;
  readonly where: Where;
  /** Der Punkt des Plans, in dem es steht. */
  readonly point?: string;
  /**
   * 2026-11-15 — DAS AKAPIT (Absatz des Textes, 0, 1, 2 …), in dem es steht (`unitsOf`). Fehlt es, gilt das Vorkommen
   * für den ganzen Knoten (eine Marke am Knoten, ein Punkt des Plans neben einer Treść) — es steht an seinem Anfang.
   */
  readonly para?: number;
  /** 2026-12-06 — geplant (eine Marke am Knoten, ein Plan ohne Treść) oder im Text gefunden. */
  readonly source?: 'plan' | 'text';
  /** Eine geplante Marke, die der Text einlöst. */
  readonly planned?: boolean;
  /** Wie es eingeführt wird (aus der Marke des Plans). */
  readonly how?: string;
}

export type MarkLook = WorkLook & Pick<Lookup, 'byKey'>;

/** Ein Ziel im Zapis (Kennung oder Schlüssel) als Kennung — oder wie es steht. */
function idOf(look: MarkLook, token: string): string {
  const hit = refTarget(look as Lookup, token);
  return hit?.id ?? token;
}

/** Der Text eines Knotens, wenn es einer ist. */
export function textOf(node: WorkNode, look: WorkLook): LibEntry | undefined {
  const text = node.text === null ? undefined : look.get(node.text);
  return text?.kind === 'text' ? text : undefined;
}

/** Die Vorkommen in einem Zapis (oder in schon gelesenen Blöcken) — die Links mit oder ohne Rolle. */
function inMarkup(source: string | readonly Block[], node: string, where: Where, look: MarkLook, point?: string, para?: number): Occurrence[] {
  const out: Occurrence[] = [];
  walkBlocks(typeof source === 'string' ? parseMarkup(source) : source, () => undefined, (i) => {
    if (i.t !== 'ref' || i.key.startsWith('@@')) return;
    out.push({ entity: idOf(look, i.key), node, role: isMarkRole(i.mark) ? i.mark : 'use', where, ...(point === undefined ? {} : { point }), ...(para === undefined ? {} : { para }) });
  });
  return out;
}

/* -- 2026-11-15: Akapity ------------------------------------------------------------------------------ */

export type UnitKind = 'p' | 'h' | 'quote' | 'list' | 'embed' | 'point';

/** Ein Akapit eines Textes: ein Block der Treść — oder, solange es keine Treść gibt, ein Punkt des Plans. */
interface TextUnit {
  readonly index: number;
  readonly kind: UnitKind;
  /** Was man liest, ohne Zeichen. */
  readonly plain: string;
  readonly words: number;
  readonly blocks: readonly Block[];
  /** Bei einem Punkt des Plans: seine Kennung. */
  readonly point?: string;
}

const kindOfBlock = (b: Block): UnitKind => (b.t === 'h' ? 'h' : b.t === 'quote' || b.t === 'details' ? 'quote' : b.t === 'list' ? 'list' : b.t === 'embed' ? 'embed' : 'p');

/**
 * DIE AKAPITY EINES KNOTENS in ihrer Reihenfolge: jeder Block der Treść (Absatz, Überschrift, Zitat, Liste) ist eines;
 * ohne Treść die Punkte des Plans (so ist auch ein Text, der erst geplant ist, schon gegliedert).
 */
export function unitsOf(node: WorkNode, look: WorkLook): TextUnit[] {
  const text = textOf(node, look);
  if (text === undefined) return [];
  const body = str(text.data, 'body');
  if (body.trim() !== '') {
    return parseMarkup(body).map((b, index) => {
      const plain = blockPlain(b);
      return { index, kind: kindOfBlock(b), plain, words: wordCount(plain), blocks: [b] };
    });
  }
  return planOf(text.data).map((p, index) => {
    const plain = plainText(p.text);
    return { index, kind: 'point' as const, plain, words: wordCount(plain), blocks: parseMarkup(p.text), point: p.id };
  });
}

/** Der lesbare Text eines Blocks. */
function blockPlain(b: Block): string {
  const parts: string[] = [];
  const inline = (list: readonly Inline[]) => walkInline(list, (i) => { if (i.t === 'text') parts.push(i.v); else if (i.t === 'br') parts.push(' '); });
  switch (b.t) {
    case 'p': case 'h': inline(b.c); break;
    case 'list': for (const item of b.items) { inline(item); parts.push(' '); } break;
    case 'quote': for (const one of b.c) parts.push(blockPlain(one), ' '); break;
    case 'details': inline(b.summary); parts.push(' '); for (const one of b.c) parts.push(blockPlain(one), ' '); break;
    default:
  }
  return parts.join('').replace(/\s+/g, ' ').trim();
}

/** Der lesbare Text eines Knotens (Plan und Treść), für Prüfungen am Wortlaut. */
export function plainOfNode(node: WorkNode, look: WorkLook): string {
  const text = textOf(node, look);
  if (text === undefined) return '';
  return [...planOf(text.data).map((p) => plainText(p.text)), plainText(str(text.data, 'body'))].join('\n');
}

/** 2026-12-06 — Hat der Knoten Prosa (eine Treść, nicht nur einen Plan)? Erst dann entscheidet der Text. */
export function hasProse(node: WorkNode, look: WorkLook): boolean {
  const text = textOf(node, look);
  return text !== undefined && str(text.data, 'body').trim() !== '';
}

/** Eine Marke des Plans an einem Knoten, die der Text (noch) nicht einlöst. */
export interface PlannedMark {
  readonly entity: string;
  readonly node: string;
  readonly role: MarkRole;
  readonly how?: string;
}

/** Was die Analyse der Begriffe ergibt: die wirksamen Vorkommen, und was Plan und Text einander schuldig bleiben. */
export interface ConceptAnalysis {
  readonly occurrences: readonly Occurrence[];
  /** Im Plan eingeführt (oder definiert), im Text des Knotens nicht zu finden. */
  readonly undelivered: readonly PlannedMark[];
  /** Im Text ausdrücklich eingeführt, im Plan des Knotens (der einen Plan hat) nicht vorgesehen. */
  readonly unplanned: readonly Occurrence[];
  /**
   * 2026-12-06 — ÄHNLICHE WÖRTER: ein Wort des Textes, das wie eine Form eines Eintrags aussieht („anamnezie" →
   * „anamneza"), aber weder seine Form ist noch vom Autor bestätigt. Es zählt NICHT; der Autor entscheidet.
   */
  readonly similar: readonly SimilarWord[];
}

export interface SimilarWord { readonly entity: string; readonly word: string; readonly places: readonly { readonly node: string; readonly para: number }[] }

/**
 * ALLE VORKOMMEN DES WERKS — unabhängig vom Weg (der Weg ordnet sie erst im Register). `knowledge`: mit ihr kommen
 * die Vorkommen ohne Link dazu (gebeugt erkannt, `workInflect.ts`).
 */
export function occurrencesOf(model: WorkModel, look: MarkLook, knowledge?: WorkKnowledge): Occurrence[] {
  return [...analyseConcepts(model, look, knowledge).occurrences];
}

/**
 * 2026-12-06 — EIN SYSTEM DER MARKEN, ZWEI QUELLEN: die Marken am Knoten sind der PLAN (`source: 'plan'`), was im Text
 * steht — Links mit oder ohne Rolle, und Formen eines Eintrags ohne Link — ist das GEFUNDENE (`source: 'text'`).
 *
 *   - Ohne Prosa gilt der Plan: seine Marken stehen am Anfang des Knotens (Punkte eines Plans ohne Treść je Punkt).
 *   - Mit Prosa entscheidet der Text: eine geplante Einführung (oder Definition, Beispiel, Aufnahme) steht dort, wo der
 *     Eintrag im Text des Knotens zuerst vorkommt; kommt er nicht vor, ist sie NICHT EINGELÖST (`undelivered`) und
 *     zählt nicht. Geplante Gebräuche entscheidet der Text allein. Eine ausdrückliche Einführung im Text, die der Plan
 *     eines geplanten Knotens nicht vorsieht, ist UNGEPLANT (`unplanned`).
 */
export function analyseConcepts(model: WorkModel, look: MarkLook, knowledge?: WorkKnowledge): ConceptAnalysis {
  const nodes = [...model.nodes.values()];
  const lang: InflectLang = model.lang !== '' ? model.lang : appLang();
  /* Erst: was im Werk ausdrücklich steht — am Knoten und im Text. */
  const explicit = new Map<string, Occurrence[]>();
  const prose = new Map<string, boolean>();
  for (const node of nodes) {
    const list: Occurrence[] = [];
    const text = textOf(node, look);
    const units = text === undefined ? [] : unitsOf(node, look);
    const withBody = units.some((u) => u.kind !== 'point');
    prose.set(node.id, withBody);
    if (text !== undefined) {
      /* Der Plan neben einer Treść ist ein Gerüst (Plan); ohne Treść ist er der Text des Plans — Punkt für Punkt. */
      if (withBody) for (const p of planOf(text.data)) list.push(...inMarkup(p.text, node.id, 'plan', look, p.id).map((o) => ({ ...o, source: 'plan' as const })));
      for (const u of units) list.push(...inMarkup(u.blocks, node.id, withBody ? 'body' : 'plan', look, u.point, u.index).map((o) => ({ ...o, source: withBody ? 'text' as const : 'plan' as const })));
    }
    explicit.set(node.id, list);
  }
  /* Ohne Link: nur Einträge, die irgendwo ausdrücklich markiert sind (am Knoten oder im Text). */
  const marked = new Set<string>();
  for (const node of nodes) for (const m of node.marks) marked.add(idOf(look, m.entry));
  for (const list of explicit.values()) for (const o of list) marked.add(o.entity);
  /*
   * 2026-12-06 — gezählt wird nur, was der Eintrag selbst als Form nennt, und was der Autor bestätigt hat
   * (`wordForms`, join). Ein ähnliches Wort (gebeugt erkannt) ist nur ein VORSCHLAG — bis der Autor entscheidet.
   */
  const joined = new Map<string, string[]>();
  const refused = new Set<string>();
  for (const w of model.wordForms) {
    const entity = idOf(look, w.entry);
    if (w.join) joined.set(entity, [...(joined.get(entity) ?? []), w.word]);
    else refused.add(`${w.word}\u0000${entity}`);
  }
  const patterns = knowledge === undefined ? [] : [...marked].map((id) => knowledge.get(id)).filter((e) => e !== undefined)
    .map((e) => {
      const forms = [...formsOf(e), ...(joined.get(e.id) ?? [])];
      return { id: e.id, exact: exactPattern(forms), similar: inflectedPattern(forms, lang, true) };
    }).filter((p) => p.exact !== null || p.similar !== null);
  const similar = new Map<string, { entity: string; word: string; places: { node: string; para: number }[] }>();
  /** Die Einträge, die in einem Akapit ohne Link zählen — und nebenbei die ähnlichen Wörter als Vorschläge. */
  const scan = (plain: string, node: string, para: number, skip: ReadonlySet<string>): string[] => {
    const hits: string[] = [];
    for (const p of patterns) {
      if (skip.has(p.id)) continue;
      if (p.exact !== null && p.exact.test(plain)) { hits.push(p.id); continue; }
      if (p.similar === null) continue;
      for (const m of plain.matchAll(p.similar)) {
        const word = wordKey(m[0]);
        const key = `${word}\u0000${p.id}`;
        if (refused.has(key)) continue;
        const was = similar.get(key) ?? { entity: p.id, word, places: [] };
        if (!was.places.some((x) => x.node === node && x.para === para)) was.places.push({ node, para });
        similar.set(key, was);
      }
    }
    return hits;
  };
  const linkedIn = (own: readonly Occurrence[], para: number) => new Set(own.filter((o) => o.para === para).map((o) => o.entity));

  const out: Occurrence[] = [];
  const undelivered: PlannedMark[] = [];
  const unplanned: Occurrence[] = [];
  for (const node of nodes) {
    const own = explicit.get(node.id) ?? [];
    /* Gefunden ohne Link, je Akapit — nur wo der Eintrag in diesem Akapit nicht schon verlinkt ist. */
    const found: Occurrence[] = [...own.filter((o) => o.source === 'text')];
    if (prose.get(node.id) === true && patterns.length > 0) {
      for (const u of unitsOf(node, look)) {
        if (u.plain === '') continue;
        for (const id of scan(u.plain, node.id, u.index, linkedIn(own, u.index))) found.push({ entity: id, node: node.id, role: 'use', where: 'implicit', para: u.index, source: 'text' });
      }
    }
    const plan = node.marks.map((m) => ({ entity: idOf(look, m.entry), role: m.role, ...(m.how === undefined ? {} : { how: m.how }) }));
    if (prose.get(node.id) !== true) {
      /* Ohne Prosa: der Plan — Marken am Knoten, Links in den Punkten eines Plans. */
      for (const m of plan) out.push({ entity: m.entity, node: node.id, role: m.role, where: 'node', source: 'plan', ...(m.how === undefined ? {} : { how: m.how }) });
      out.push(...own);
      if (knowledge !== undefined) {
        /* Punkte eines Plans (ohne Treść) erkennen Formen auch ohne Link. */
        for (const u of unitsOf(node, look)) {
          if (u.plain === '') continue;
          for (const id of scan(u.plain, node.id, u.index, linkedIn(own, u.index))) out.push({ entity: id, node: node.id, role: 'use', where: 'implicit', para: u.index, source: 'plan' });
        }
      }
      continue;
    }
    /* Mit Prosa: der Text entscheidet; geplante Einführungen stehen dort, wo der Eintrag zuerst vorkommt. */
    out.push(...found);
    out.push(...own.filter((o) => o.source === 'plan'));
    for (const m of plan) {
      if (m.role === 'use') continue;
      const hits = found.filter((o) => o.entity === m.entity).sort((a, b) => (a.para ?? -1) - (b.para ?? -1));
      const already = found.some((o) => o.entity === m.entity && o.role === m.role);
      if (already) continue;
      if (hits.length === 0) { undelivered.push({ entity: m.entity, node: node.id, role: m.role, ...(m.how === undefined ? {} : { how: m.how }) }); continue; }
      out.push({ entity: m.entity, node: node.id, role: m.role, where: 'body', source: 'text', planned: true, ...(hits[0].para === undefined ? {} : { para: hits[0].para }), ...(m.how === undefined ? {} : { how: m.how }) });
    }
    if (plan.length > 0) {
      for (const o of found) {
        if ((o.role === 'intro' || o.role === 'def') && o.where !== 'implicit' && !plan.some((m) => m.entity === o.entity && (m.role === o.role || m.role === 'intro'))) unplanned.push(o);
      }
    }
  }
  return { occurrences: out, undelivered, unplanned, similar: [...similar.values()].sort((a, b) => b.places.length - a.places.length || a.word.localeCompare(b.word)) };
}

export interface Placement extends Occurrence { readonly pos: number }

interface EntityRegister {
  readonly entity: string;
  /** In Lesereihenfolge. */
  readonly occ: readonly Placement[];
  readonly firstIntro: number | null;
  /** 2026-11-15 — die erste Einführung selbst (mit ihrem Akapit). */
  readonly first: Placement | null;
  readonly roles: Readonly<Record<MarkRole, readonly Placement[]>>;
}

export interface Register {
  readonly path: WorkPath;
  readonly placed: readonly Placed[];
  readonly posOf: ReadonlyMap<string, number>;
  readonly byEntity: ReadonlyMap<string, EntityRegister>;
  /** Die Vorkommen je Knoten (nur auf dem Weg). */
  readonly atNode: ReadonlyMap<string, readonly Placement[]>;
}

/** DAS REGISTER EINES WEGES: jedes Vorkommen an seiner Stelle der Lesereihenfolge. */
export function registerOf(model: WorkModel, path: WorkPath, occurrences: readonly Occurrence[]): Register {
  const placed = linear(model, path);
  const posOf = new Map(placed.map((p) => [p.node.id, p.pos]));
  const order: Readonly<Record<MarkRole, number>> = { intro: 0, def: 1, ex: 2, use: 3, recall: 4 };
  /* In Lesereihenfolge: Knoten, dann Akapit (was für den ganzen Knoten gilt, steht an seinem Anfang), dann Rolle. */
  const on = occurrences.filter((o) => posOf.has(o.node)).map((o) => ({ ...o, pos: posOf.get(o.node)! }))
    .sort((a, b) => a.pos - b.pos || (a.para ?? -1) - (b.para ?? -1) || order[a.role] - order[b.role]);
  type Mutable = { entity: string; occ: Placement[]; firstIntro: number | null; first: Placement | null; roles: Record<MarkRole, Placement[]> };
  const byEntity = new Map<string, Mutable>();
  const atNode = new Map<string, Placement[]>();
  for (const o of on) {
    let was = byEntity.get(o.entity);
    if (was === undefined) { was = { entity: o.entity, occ: [], firstIntro: null, first: null, roles: { intro: [], def: [], ex: [], use: [], recall: [] } }; byEntity.set(o.entity, was); }
    was.occ.push(o);
    was.roles[o.role].push(o);
    if (was.first === null && o.role === 'intro') { was.first = o; was.firstIntro = o.pos; }
    const list = atNode.get(o.node);
    if (list === undefined) atNode.set(o.node, [o]); else list.push(o);
  }
  return { path, placed, posOf, byEntity, atNode };
}

/**
 * 2026-11-15 — STEHT DIESES VORKOMMEN VOR DER EINFÜHRUNG? Ein früherer Knoten ja; im selben Knoten entscheidet das
 * Akapit — innerhalb eines Akapit gilt die Einführung für das ganze Akapit (der Satz, der ein Wort einführt, gebraucht
 * es oft selbst). Was für den ganzen Knoten gilt (eine Marke am Knoten, der Plan neben der Treść), ist im eigenen Knoten
 * nie „zu früh".
 */
export function beforeIntro(o: Pick<Placement, 'pos' | 'para'>, first: Pick<Placement, 'pos' | 'para'> | null): boolean {
  if (first === null) return true;
  if (o.pos !== first.pos) return o.pos < first.pos;
  return o.para !== undefined && first.para !== undefined && o.para < first.para;
}

/** Wo ein Eintrag auf ANDEREN Wegen eingeführt wird (für „nur in der Fassung für Erwachsene eingeführt"). */
export function introducedElsewhere(occurrences: readonly Occurrence[], entity: string, register: Register): string[] {
  return [...new Set(occurrences.filter((o) => o.entity === entity && o.role === 'intro' && !register.posOf.has(o.node)).map((o) => o.node))];
}

/** Die Kennungen der Einträge, auf die das Werk zeigt (für das Laden des Wissens). */
export function entitiesOf(occurrences: readonly Occurrence[]): string[] {
  return [...new Set(occurrences.map((o) => o.entity))];
}

/** Die Knoten eines Textes — für den Editor eines Textes, der zu einem Werk gehört. */
export function nodesOfText(look: WorkLook, textId: string): LibEntry[] {
  return look.all().filter((e) => e.kind === 'node' && ids(e.data, 'text').includes(textId));
}
