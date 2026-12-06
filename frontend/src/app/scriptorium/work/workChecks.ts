/**
 * DIE PRÜFUNG EINES WERKS (2026-11-15) — ein Bericht, nie eine Sperre. EINE Umsetzung für App und KI: die App zeigt
 * die Befunde, die Abschrift für den Dostęp dla AI trägt dieselben (`workBrief.ts`), und `get_work_checks` über MCP
 * gibt genau sie heraus.
 *
 * Geprüft wird je Weg (eine Ausgabe durch die Dimensionen), in seiner Lesereihenfolge. Jeder Befund nennt die Stelle
 * (Knoten, Eintrag, Regel), sagt, warum es ein Problem ist, und was es beheben würde:
 *
 *   eingeführt vor gebraucht   gebraucht, bevor es eingeführt ist · nie eingeführt (oder nur auf einem anderen Weg)
 *                              · eingeführt, nie gebraucht · zweimal eingeführt · eine Voraussetzung kommt später
 *   Regeln des Wissens         keine Definition / kein Beispiel, wo eine Regel es verlangt · Phase gilt hier nicht ·
 *                              verbotenes Synonym oder falsche Form eines Begriffs
 *   Rollen                     „neu" bringt nichts · Zusammenfassung bringt Neues oder nimmt Unbekanntes auf
 *   Gestalt                    Länge weit vom Ziel · ohne Zweck / ohne Rolle · Lücke in der Tabelle · Vorlage
 *                              geändert oder Teile fehlen
 *   Regeln am Wortlaut         Satzlänge, Wörter höchstens/mindestens, verbotene/verlangte Wendungen, genau ein Neues
 *   Quellen                    Zitat ohne Ziel · Zitat weicht vom vollen Text der Bibliothek ab
 *   Abschnitte (2026-12-06)    was die Art verlangt (Quelle, Stelle, voller Text, früherer Teil, vorher eingeführt,
 *                              höchstens N Verweise, keine Zitate) · Quelle ausserhalb der Quellen des Werks · Plan
 *                              nicht geliefert · Anker abgelöst · Urteile des Autors und Vorschläge der KI
 */

import { t, withLang, type Lang } from '../../core/i18n';
import { ids, isSource, markupsOf, refTarget, str, wordCount, type LibEntry, type Lookup } from '../../library/libraryKinds';
import { parseMarkup, walkBlocks } from '../../library/libraryMarkup';
import { EMPTY_KNOWLEDGE, type WorkKnowledge } from './workKnowledge';
import {
  analyseConcepts,
  beforeIntro,
  hasProse,
  introducedElsewhere,
  plainOfNode,
  registerOf,
  textOf,
  type ConceptAnalysis,
  type MarkLook,
  type Occurrence,
  type Placement,
  type Register
} from './workMarks';
import { hasPhrase, numberParam, phrasesOf, rulesAt, rulesOf, sentencesOf, type WorkRule } from './workRules';
import { hashOf, missingParts, readTemplate, templateSig, type UnitTemplate } from './workTemplates';
import { ancestors, pathsOf, roleOf, targetOf, wordsOf, type Placed, type WorkModel, type WorkPath } from './workModel';
import { analysePassages, type PassageAnalysis, type PassageOptions, type PassageStatus } from './workPassages';

export type Weight = 'must' | 'should' | 'info';

const FINDING_CODES = [
  'usedBeforeIntro', 'notIntroducedHere', 'neverIntroduced', 'introducedNotUsed', 'introducedTwice', 'prerequisiteLate',
  'noDefinition', 'noExample', 'phaseInvalid', 'forbiddenForm', 'newBringsNothing', 'summaryIntroduces', 'summaryRecallsUnknown',
  'lengthOff', 'noPurpose', 'noRole', 'dimensionGap', 'templateChanged', 'templateMissingParts',
  'ruleSentence', 'ruleMaxWords', 'ruleMinWords', 'ruleForbid', 'ruleRequire', 'ruleOneNew', 'citationMissing', 'quoteMismatch',
  /* 2026-12-06 — Plan gegen Text. */
  'plannedNotDelivered', 'unplannedIntro',
  /* 2026-12-06 — Abschnitte und ihre Arten (`workPassages.ts`). */
  'passageSourceMissing', 'passageRefMissing', 'passagePlaceMissing', 'sourceNoFullText', 'passageSourceUnresolved', 'placeNotFound',
  'sourceOutOfScope', 'partNotEarlier', 'entryNotIntroduced', 'passageForbidden', 'passageNotDelivered', 'passageDetached',
  'passageMaxRefs', 'claimUnsupported', 'claimContradicts', 'claimStale', 'claimProposal'
] as const;
type FindingCode = (typeof FINDING_CODES)[number];

export interface Finding {
  /** Bleibt gleich, solange derselbe Befund an derselben Stelle steht. */
  readonly id: string;
  readonly code: FindingCode;
  readonly weight: Weight;
  readonly path: string;
  readonly node?: string;
  readonly entity?: string;
  readonly rule?: string;
  /** 2026-12-06 — der Abschnitt (`passages[].id` am Knoten), wenn der Befund einen betrifft. */
  readonly passage?: string;
  /** Lesbar, in der Sprache der App: was, warum, was es behebt. */
  readonly message: string;
  readonly why: string;
  readonly fix: string;
}

interface CheckInput {
  readonly model: WorkModel;
  readonly look: MarkLook;
  readonly knowledge?: WorkKnowledge;
  /** Schon gerechnet (sonst hier). */
  readonly occurrences?: readonly Occurrence[];
  /** 2026-12-06 — Plan gegen Text, schon gerechnet (sonst hier). */
  readonly analysis?: ConceptAnalysis;
  readonly rules?: readonly WorkRule[];
  /** Der volle Text eines Werks der Bibliothek, wenn er offen ist — für den Vergleich eines Zitats. */
  readonly sourcePlain?: (workId: string) => string | undefined;
  /** 2026-12-06 — die Abschnitte, schon gerechnet (sonst hier, mit `placeOf`). */
  readonly passages?: PassageAnalysis;
  /** Wo eine Stelle im vollen Text eines Werks steht (Standard: `placeFor` über den `look`). */
  readonly placeOf?: PassageOptions['place'];
  /**
   * 2026-12-06 — die Sprache der Befunde. Ohne: die des Werks (Druck, Abschrift für die KI). Die Oberfläche gibt ihre
   * eigene (`useWork`): alles um den Inhalt des Autors steht in EINER Sprache — der der App, oder auf Wunsch der des Werks.
   */
  readonly lang?: Lang;
}

export interface CheckReport {
  readonly path: WorkPath;
  readonly findings: readonly Finding[];
  readonly register: Register;
}

/** Wie gross die Abweichung von der Ziellänge sein darf, bevor sie gemeldet wird. */
const LENGTH_TOLERANCE = 0.25;

/** Wie ein Knoten in einem Befund heisst: Nummer und Titel. */
function nodeName(model: WorkModel, placed: readonly Placed[], id: string): string {
  const p = placed.find((x) => x.node.id === id);
  const node = p?.node ?? model.nodes.get(id);
  if (node === undefined) return t('work.check.someNode');
  const title = node.title || t('work.untitled');
  return p === undefined ? title : `${p.number} ${title}`; // i18n-ignore — Nummer und Titel
}

/** Die Templates eines Werks (alle des Skryptorium). */
export function templatesOf(look: MarkLook): Map<string, UnitTemplate> {
  return new Map(look.all().filter((e) => e.kind === 'unittemplate').map((e) => [e.id, readTemplate(e)]));
}

/** ALLE WEGE eines Werks geprüft. */
export function checkWork(input: CheckInput): CheckReport[] {
  const analysis = input.analysis ?? analyseConcepts(input.model, input.look, input.knowledge);
  const occurrences = input.occurrences ?? analysis.occurrences;
  const rules = input.rules ?? rulesOf(input.model, input.look);
  const passages = input.passages ?? analysePassages(input.model, input.look, input.knowledge, input.placeOf === undefined ? {} : { place: input.placeOf });
  return pathsOf(input.model).map((path) => checkPath({ ...input, occurrences, rules, analysis, passages }, path));
}

/**
 * 2026-12-06 — IN DER SPRACHE DES WERKS: Befunde, Rollen und Druck folgen der Sprache des Projekts, nicht der des
 * Browsers (ist sie geladen — sonst Englisch, der Rückfall jeder Sprache).
 */
export const inWorkLang = <R>(model: WorkModel, fn: () => R): R => (model.lang === '' ? fn() : withLang(model.lang, fn));

/** EIN WEG geprüft. */
export function checkPath(input: CheckInput, path: WorkPath): CheckReport {
  return input.lang !== undefined ? withLang(input.lang, () => checkPathIn(input, path)) : inWorkLang(input.model, () => checkPathIn(input, path));
}

function checkPathIn(input: CheckInput, path: WorkPath): CheckReport {
  const { model, look } = input;
  const analysis = input.analysis ?? analyseConcepts(model, look, input.knowledge);
  const knowledge = input.knowledge ?? EMPTY_KNOWLEDGE;
  const occurrences = input.occurrences ?? analysis.occurrences;
  const rules = input.rules ?? rulesOf(model, look);
  const register = registerOf(model, path, occurrences);
  /* Ob nach einer Stelle noch Prosa kommt: erst dann kann „nie gebraucht" etwas sagen (vorher urteilt nur der Plan). */
  const proseFrom: boolean[] = [];
  for (let i = register.placed.length - 1; i >= 0; i -= 1) proseFrom[i] = hasProse(register.placed[i].node, look) || (proseFrom[i + 1] ?? false);
  const placed = register.placed;
  const templates = templatesOf(look);
  const out: Finding[] = [];
  const nameOf = (id: string) => nodeName(model, placed, id);
  const entityName = (id: string) => knowledge.get(id)?.label ?? look.get(id)?.data.title?.toString() ?? t('work.check.someEntry');
  const add = (code: FindingCode, weight: Weight, where: { node?: string; entity?: string; rule?: WorkRule; passage?: string }, params: Record<string, string | number> = {}) => {
    const full = {
      ...params,
      ...(where.node === undefined ? {} : { node: nameOf(where.node) }),
      ...(where.entity === undefined ? {} : { entity: entityName(where.entity) }),
      ...(where.rule === undefined ? {} : { rule: where.rule.rule })
    };
    out.push({
      id: hashOf([path.key, code, where.node ?? '', where.entity ?? '', where.rule?.id ?? '', where.passage ?? '', JSON.stringify(params)].join('|')),
      code, weight, path: path.key,
      ...(where.passage === undefined ? {} : { passage: where.passage }),
      ...(where.node === undefined ? {} : { node: where.node }),
      ...(where.entity === undefined ? {} : { entity: where.entity }),
      ...(where.rule === undefined ? {} : { rule: where.rule.id }),
      message: t(`work.check.${code}.message`, full),
      why: where.rule !== undefined && where.rule.why !== '' && code.startsWith('rule') ? where.rule.why : t(`work.check.${code}.why`, full),
      fix: t(`work.check.${code}.fix`, full)
    });
  };

  /* Nur Einträge, die irgendwo ausdrücklich markiert sind, zählen für „eingeführt vor gebraucht". */
  const registered = new Set(occurrences.filter((o) => o.where !== 'implicit').map((o) => o.entity));
  for (const u of analysis.undelivered) registered.add(u.entity);
  const posNode = (pos: number) => placed[pos]?.node;
  /* Wo eingeführt wird — im selben Knoten mit dem Akapit. */
  const atName = (first: Placement, o: Placement): string =>
    first.pos === o.pos && first.para !== undefined ? `${nameOf(posNode(first.pos)!.id)} ¶${first.para + 1}` : nameOf(posNode(first.pos)!.id); // i18n-ignore — Nummer und Akapit

  /* -- Eingeführt, bevor es gebraucht wird ----------------------------------------------------------- */
  for (const [entity, reg] of register.byEntity) {
    if (!registered.has(entity)) continue;
    const intros = reg.roles.intro;
    const first = reg.firstIntro;
    const reported = new Set<string>();
    for (const o of reg.occ) {
      if (o.role === 'intro' || reported.has(o.node)) continue;
      if (first !== null && !beforeIntro(o, reg.first)) continue;
      /* Eine Wiederaufnahme ohne Einführung meldet die Zusammenfassung selbst (summaryRecallsUnknown). */
      if (o.role === 'recall' && roleOf(model, model.nodes.get(o.node)?.role ?? '')?.brings === 'nothing') continue;
      reported.add(o.node);
      const weight: Weight = o.where === 'implicit' ? 'should' : 'must';
      if (first !== null) add('usedBeforeIntro', weight, { node: o.node, entity }, { at: atName(reg.first!, o) });
      else {
        const elsewhere = introducedElsewhere(occurrences, entity, register);
        if (elsewhere.length > 0) add('notIntroducedHere', weight, { node: o.node, entity }, { elsewhere: elsewhere.map((id) => nodeName(model, [], id)).join(', ') });
        else add('neverIntroduced', weight, { node: o.node, entity });
      }
    }
    if (intros.length > 0 && (proseFrom[intros[0].pos + 1] ?? false) && !reg.occ.some((o) => o.role !== 'intro' && beforeIntro(intros[0], o))) {
      add('introducedNotUsed', 'should', { node: intros[0].node, entity });
    }
    const introNodes = [...new Set(intros.map((o) => o.node))];
    if (introNodes.length > 1) add('introducedTwice', 'should', { node: introNodes[1], entity }, { first: nameOf(introNodes[0]) });
    /* Eine Voraussetzung kommt später (oder gar nicht). */
    const e = knowledge.get(entity);
    if (e !== undefined && first !== null) {
      for (const need of e.requires) {
        if (!registered.has(need)) continue;
        const needFirst = register.byEntity.get(need)?.firstIntro ?? null;
        if (needFirst === null || needFirst > first) {
          add('prerequisiteLate', 'must', { node: posNode(first)!.id, entity }, { needs: entityName(need), at: needFirst === null ? t('work.check.nowhere') : nameOf(posNode(needFirst)!.id) });
        }
      }
    }
    /* Phasen: gilt hier eine? */
    const phases = knowledge.phasesOf(entity);
    if (phases.length > 0) {
      const ranges = phases.map((ph) => rangeOf(model, register, ph.from, ph.until)).filter((r): r is [number, number] => r !== null);
      if (ranges.length > 0) {
        const seen = new Set<string>();
        for (const o of reg.occ) {
          if (seen.has(o.node) || ranges.some(([a, b]) => o.pos >= a && o.pos <= b)) continue;
          seen.add(o.node);
          add('phaseInvalid', 'should', { node: o.node, entity });
        }
      }
    }
  }
  /* Ein Vorkommen, das direkt auf eine Phase zeigt, ausserhalb ihres Bereichs. */
  for (const o of occurrences) {
    const ph = knowledge.get(o.entity);
    if (ph?.phaseOf === undefined || !register.posOf.has(o.node)) continue;
    const range = rangeOf(model, register, ph.from, ph.until);
    const pos = register.posOf.get(o.node)!;
    if (range !== null && (pos < range[0] || pos > range[1])) add('phaseInvalid', 'should', { node: o.node, entity: o.entity });
  }

  /* -- Knoten für Knoten ------------------------------------------------------------------------------- */
  for (const at of placed) {
    const node = at.node;
    const here = register.atNode.get(node.id) ?? [];
    const entitiesHere = new Set(here.map((o) => o.entity));
    const role = roleOf(model, node.role);
    if (node.purpose === '' && !node.virtual) add('noPurpose', 'info', { node: node.id });
    if (node.role === '' && !node.virtual) add('noRole', 'info', { node: node.id });
    if (role?.brings === 'new') {
      const below = subtreeOnPath(at, placed);
      const brings = below.some((p) => (register.atNode.get(p.node.id) ?? []).some((o) => o.role === 'intro' || o.role === 'def'));
      if (!brings) add('newBringsNothing', 'should', { node: node.id });
    }
    if (role?.brings === 'nothing') {
      for (const o of here) {
        if (o.role === 'intro') add('summaryIntroduces', 'must', { node: node.id, entity: o.entity });
        if (o.role === 'recall') {
          const first = register.byEntity.get(o.entity)?.firstIntro ?? null;
          if (first === null || first > at.pos) add('summaryRecallsUnknown', 'must', { node: node.id, entity: o.entity });
        }
      }
    }
    /* Länge gegen Ziel. */
    const target = targetOf(node) ?? (node.template === null ? null : templateTarget(templates.get(node.template)));
    const words = wordsOf(node, look);
    if (target !== null && words > 0 && Math.abs(words - target) > target * LENGTH_TOLERANCE) add('lengthOff', 'should', { node: node.id }, { words, target });
    /* Lücken einer Teilung auf diesem Weg. */
    if (node.split !== '') {
      const value = at.through[node.split] ?? path.choose[node.split] ?? model.dimensions.find((d) => d.key === node.split)?.values[0]?.key;
      const dim = model.dimensions.find((d) => d.key === node.split);
      if (value !== undefined && dim !== undefined && !node.children.some((c) => c.variant === value) && !node.skip.some((s) => s.value === value)) {
        add('dimensionGap', 'should', { node: node.id }, { dimension: dim.name, value: dim.values.find((v) => v.key === value)?.name ?? value });
      }
    }
    /* Vorlage. */
    if (node.template !== null) {
      const tpl = templates.get(node.template);
      if (tpl !== undefined) {
        if (node.templateSig !== '' && node.templateSig !== templateSig(tpl)) add('templateChanged', 'should', { node: node.id }, { template: tpl.name });
        const missing = missingParts(textOf(node, look), tpl);
        if (missing.length > 0 && textOf(node, look) !== undefined) add('templateMissingParts', 'should', { node: node.id }, { template: tpl.name, parts: missing.map((p) => p.title || p.id).join(', ') });
      }
    }
    /* Quellen. */
    const text = textOf(node, look);
    if (text !== undefined) {
      for (const key of missingCitations(text, look)) add('citationMissing', 'must', { node: node.id }, { key });
      if (input.sourcePlain !== undefined) for (const q of quoteMismatches(text, look, input.sourcePlain)) add('quoteMismatch', 'should', { node: node.id }, { quote: q });
    }
    /* Verbotene Formen der Begriffe, die das Werk kennt. */
    const plain = plainOfNode(node, look);
    if (plain !== '') {
      for (const e of knowledge.all()) {
        if (!registered.has(e.id)) continue;
        for (const form of e.forbidden) if (hasPhrase(plain, form)) add('forbiddenForm', 'should', { node: node.id, entity: e.id }, { form, preferred: e.preferred || e.label });
      }
    }
    /* Die Regeln, die hier gelten. */
    for (const rule of rulesAt(model, rules, at, path, entitiesHere)) ruleCheck(rule, at, plain, here, add, words);
  }

  /* -- Regeln über Einträge: Definition und Beispiel -------------------------------------------------- */
  for (const rule of rules) {
    if (rule.check !== 'needsDefinition' && rule.check !== 'needsExample') continue;
    for (const [entity, reg] of register.byEntity) {
      if (!registered.has(entity) || reg.firstIntro === null) continue;
      if (rule.entity !== null && rule.entity !== entity) continue;
      const introAt = placed[reg.firstIntro];
      if (rule.entity === null && !rulesAt(model, [rule], introAt, path, new Set([entity])).length) continue;
      const wanted = rule.check === 'needsDefinition' ? reg.roles.def : reg.roles.ex;
      if (wanted.length === 0) add(rule.check === 'needsDefinition' ? 'noDefinition' : 'noExample', rule.weight, { node: introAt.node.id, entity, rule });
    }
  }

  /* -- 2026-12-06: Plan gegen Text ----------------------------------------------------------------------- */
  for (const u of analysis.undelivered) {
    if (!register.posOf.has(u.node)) continue;
    add('plannedNotDelivered', 'should', { node: u.node, entity: u.entity }, { role: t(`libraryKinds.markRoles.${u.role}`) });
  }
  for (const o of analysis.unplanned) {
    if (!register.posOf.has(o.node)) continue;
    add('unplannedIntro', 'info', { node: o.node, entity: o.entity }, { para: (o.para ?? 0) + 1 });
  }

  /* -- 2026-12-06: Abschnitte — Quellen, Stellen, Verweise, Urteile ---------------------------------------- */
  const passages = input.passages ?? analysePassages(model, look, input.knowledge, input.placeOf === undefined ? {} : { place: input.placeOf });
  passageChecks(model, look, passages, register, add, nameOf);

  const weightOrder: Readonly<Record<Weight, number>> = { must: 0, should: 1, info: 2 };
  const seen = new Set<string>();
  const unique = out.filter((f) => (seen.has(f.id) ? false : (seen.add(f.id), true)));
  const pos = (f: Finding) => (f.node === undefined ? -1 : register.posOf.get(f.node) ?? 1e9);
  return { path, register, findings: unique.sort((a, b) => weightOrder[a.weight] - weightOrder[b.weight] || pos(a) - pos(b)) };
}

/** Die Stellen unter einem Knoten auf dem Weg (er selbst eingeschlossen). */
function subtreeOnPath(at: Placed, placed: readonly Placed[]): Placed[] {
  const out: Placed[] = [at];
  for (let i = at.pos + 1; i < placed.length && placed[i].node.depth > at.node.depth; i += 1) out.push(placed[i]);
  return out;
}

const templateTarget = (tpl: UnitTemplate | undefined): number | null =>
  tpl === undefined ? null : tpl.targetWords ?? (tpl.targetMinutes === null ? null : Math.round(tpl.targetMinutes * 130));

/**
 * DER BEREICH einer Phase auf dem Weg: ab dem ersten Knoten von `from` (ein Knoten — mit allem darunter — oder ein
 * Text, dann seine Knoten) bis zum letzten von `until`. Fehlt eine Grenze: Anfang oder Ende. Liegt eine Grenze nicht
 * auf dem Weg: keine Aussage (`null`).
 */
export function rangeOf(model: WorkModel, register: Register, from: string | undefined, until: string | undefined): [number, number] | null {
  const span = (id: string): [number, number] | null => {
    const nodes = model.nodes.has(id) ? [id] : [...model.nodes.values()].filter((n) => n.text === id).map((n) => n.id);
    let lo = Infinity;
    let hi = -Infinity;
    for (const start of nodes) {
      const p = register.posOf.get(start);
      if (p === undefined) continue;
      lo = Math.min(lo, p);
      hi = Math.max(hi, p);
      const depth = model.nodes.get(start)!.depth;
      for (let i = p + 1; i < register.placed.length && register.placed[i].node.depth > depth; i += 1) hi = Math.max(hi, i);
    }
    return lo === Infinity ? null : [lo, hi];
  };
  const a = from === undefined ? [0, 0] as [number, number] : span(from);
  const b = until === undefined ? [register.placed.length - 1, register.placed.length - 1] as [number, number] : span(until);
  if (a === null || b === null) return null;
  return [a[0], b[1]];
}

/** Die Schlüssel, die ein Text zitiert, aber niemand auflöst. */
function missingCitations(text: LibEntry, look: Pick<Lookup, 'get' | 'byKey'>): string[] {
  const missing = new Set<string>();
  for (const source of markupsOf(text)) {
    walkBlocks(parseMarkup(source),
      (b) => { if (b.t === 'embed' && refTarget(look as Lookup, b.key) === undefined) missing.add(b.key); },
      (i) => { if (i.t === 'cite') for (const item of i.items) if (refTarget(look as Lookup, item.key) === undefined) missing.add(item.key); });
  }
  return [...missing];
}

const norm = (s: string): string => s.toLowerCase().normalize('NFKC').replace(/[„”"«»‚‘’'`]/g, '').replace(/[\s ]+/g, ' ').replace(/[\s.,;:!?…–—-]+$/u, '').trim();

/** Eingebettete Zitate, deren Wortlaut im vollen Text ihres Werks nicht steht (wo die Bibliothek ihn hat). */
function quoteMismatches(text: LibEntry, look: MarkLook, sourcePlain: (workId: string) => string | undefined): string[] {
  const out: string[] = [];
  for (const source of markupsOf(text)) {
    walkBlocks(parseMarkup(source), (b) => {
      if (b.t !== 'embed') return;
      const quote = refTarget(look as Lookup, b.key);
      if (quote === undefined || quote.kind !== 'quote' || !isSource(quote)) return;
      const work = ids(quote.data, 'work')[0];
      const full = work === undefined ? undefined : sourcePlain(work);
      const said = norm(str(quote.data, 'text'));
      if (full === undefined || said === '') return;
      if (!norm(full).includes(said)) out.push(str(quote.data, 'text').slice(0, 80));
    }, () => undefined);
  }
  return out;
}

type Add = (code: FindingCode, weight: Weight, where: { node?: string; entity?: string; rule?: WorkRule; passage?: string }, params?: Record<string, string | number>) => void;

/** Wie ein Abschnitt in einem Befund heisst: der Anfang seines Wortlauts (oder, im Plan, dessen, was er sagen soll). */
const passageName = (s: PassageStatus): string => {
  const words = (s.passage.at || s.passage.says || s.passage.id).replace(/\s+/gu, ' ').trim();
  return words.length > 60 ? `${words.slice(0, 59)}…` : words;
};

/** Die Quellen, die das Werk für einen Knoten nennt: an ihm, an seinen Vorfahren, am Ganzen (aufgelöst; ein Zitat auch als sein Werk). */
function sourcesInScope(model: WorkModel, look: MarkLook, nodeId: string): Set<string> {
  const node = model.nodes.get(nodeId);
  const lists = [model.sources, ...(node === undefined ? [] : [node.sources, ...ancestors(model, node).map((a) => a.sources)])];
  const out = new Set<string>();
  for (const list of lists) {
    for (const s of list) {
      if (s.source === '') continue;
      const hit = look.get(s.source) ?? look.byKey(s.source.replace(/^@/u, ''));
      out.add(s.source);
      if (hit !== undefined) { out.add(hit.id); if (hit.kind === 'quote') for (const w of ids(hit.data, 'work')) out.add(w); }
    }
  }
  return out;
}

/**
 * 2026-12-06 — DIE PRÜFUNG DER ABSCHNITTE auf einem Weg: was die Art verlangt (Quelle, Stelle, voller Text, ein früherer
 * Teil, ein vorher eingeführter Eintrag, höchstens N Verweise, keine Zitate), ob der Text den Plan liefert, ob der
 * Anker noch steht, und die Urteile des Autors (nicht gestützt, widerspricht, überholt) und Vorschläge der KI.
 * Unmarkierter Text erzeugt keine Befunde. Der volle Text: geprüft wird, was synchron erreichbar ist — das Verzeichnis
 * eines Textes (ob es ihn gibt, in welchen Teil die Stelle fällt), nicht der Wortlaut der Teile (`PassageOptions`).
 */
function passageChecks(model: WorkModel, look: MarkLook, analysis: PassageAnalysis, register: Register, add: Add, nameOf: (id: string) => string): void {
  const listsSources = model.sources.some((s) => s.source !== '') || [...model.nodes.values()].some((n) => n.sources.some((s) => s.source !== ''));
  for (const at of register.placed) {
    const list = analysis.byNode.get(at.node.id) ?? [];
    if (list.length === 0) continue;
    const node = at.node.id;
    const scope = listsSources ? sourcesInScope(model, look, node) : null;
    for (const s of list) {
      const p = s.passage;
      const k = s.kind;
      const where = { node, passage: p.id };
      const name = passageName(s);
      const kindName = k?.name ?? s.kindKey;
      const sources = s.refs.filter((r) => r.ref.to === 'source');
      if (sources.length === 0 && (k?.source === 'required' || p.needsSource)) add('passageSourceMissing', 'must', where, { passage: name, kind: kindName });
      for (const to of ['part', 'entry'] as const) {
        const need = to === 'part' ? k?.part : k?.entry;
        if (need === 'required' && !s.refs.some((r) => r.ref.to === to)) add('passageRefMissing', 'should', where, { passage: name, kind: kindName, to: t(`work.check.refTo.${to}`) });
      }
      for (const r of s.refs) if (r.id === null) add('passageSourceUnresolved', 'must', where, { passage: name, target: r.ref.target, to: t(`work.check.refTo.${r.ref.to}`) });
      for (const r of sources) {
        if (r.id === null) continue;
        if (k?.sourcePlace === true && (r.locator ?? '') === '') add('passagePlaceMissing', 'should', where, { passage: name, source: r.title });
        if (k?.sourceFullText === true && r.fullText !== true) add('sourceNoFullText', 'should', where, { passage: name, source: r.title });
        if (r.placeFound === false) add('placeNotFound', 'should', where, { passage: name, source: r.title, place: r.locator ?? '' });
        if (scope !== null && !scope.has(r.id) && (r.workId === undefined || !scope.has(r.workId))) add('sourceOutOfScope', 'should', where, { passage: name, source: r.title });
      }
      if (k?.partEarlier === true) {
        for (const r of s.refs) {
          if (r.ref.to !== 'part' || r.id === null) continue;
          const there = register.posOf.get(r.id);
          let earlier = there !== undefined && there < at.pos;
          if (there === at.pos && r.passageId !== undefined && s.para !== null) {
            const target = (analysis.byNode.get(r.id) ?? []).find((x) => x.passage.id === r.passageId);
            earlier = target !== undefined && target.para !== null && target.para < s.para;
          }
          if (!earlier) add('partNotEarlier', 'must', where, { passage: name, part: there === undefined ? r.title : nameOf(r.id) });
        }
      }
      if (k?.entryEarlier === true) {
        for (const r of s.refs) {
          if (r.ref.to !== 'entry' || r.id === null) continue;
          const first = register.byEntity.get(r.id)?.first ?? null;
          if (first === null || beforeIntro({ pos: at.pos, ...(s.para === null ? {} : { para: s.para }) }, first)) {
            add('entryNotIntroduced', 'must', { ...where, entity: r.id }, { passage: name });
          }
        }
      }
      if (!p.plan && k !== undefined) {
        if (k.forbid.includes('quote') && s.quotes) add('passageForbidden', 'must', where, { passage: name, kind: k.name, what: t('work.check.forbidWhat.quote') });
        if (k.forbid.includes('cite') && s.cites) add('passageForbidden', 'must', where, { passage: name, kind: k.name, what: t('work.check.forbidWhat.cite') });
      }
      if (k !== undefined && k.maxRefs !== null && s.refs.length > k.maxRefs) add('passageMaxRefs', 'should', where, { passage: name, kind: k.name, count: s.refs.length, max: k.maxRefs });
      if (s.delivered === false) add('passageNotDelivered', 'should', where, { passage: name, kind: kindName });
      if (s.anchoring === 'detached') add('passageDetached', 'should', where, { passage: name });
      if (s.check === 'unsupported') add('claimUnsupported', 'must', where, { passage: name, note: p.verdictNote });
      if (s.check === 'contradicts') add('claimContradicts', 'must', where, { passage: name, note: p.verdictNote });
      if (s.check === 'stale') add('claimStale', 'should', where, { passage: name, verdict: t(`libraryKinds.verdicts.${p.verdict}`) });
      if (s.proposalWaiting) add('claimProposal', 'info', where, { passage: name, proposal: t(`libraryKinds.verdicts.${p.proposal}`), note: p.proposalNote });
    }
  }
}

/** Was eine Regel am Wortlaut prüft. */
function ruleCheck(rule: WorkRule, at: Placed, plain: string, here: readonly Occurrence[], add: Add, words: number): void {
  const node = at.node.id;
  const n = numberParam(rule.param);
  switch (rule.check) {
    case 'sentenceWords': {
      if (n === null || plain === '') return;
      const long = sentencesOf(plain).filter((s) => wordCount(s) > n);
      if (long.length > 0) add('ruleSentence', rule.weight, { node, rule }, { count: long.length, max: n, example: long[0].slice(0, 80) });
      return;
    }
    case 'maxWords':
      if (n !== null && words > n) add('ruleMaxWords', rule.weight, { node, rule }, { words, max: n });
      return;
    case 'minWords':
      if (n !== null && words > 0 && words < n) add('ruleMinWords', rule.weight, { node, rule }, { words, min: n });
      return;
    case 'forbid':
      for (const phrase of phrasesOf(rule.param)) if (plain !== '' && hasPhrase(plain, phrase)) add('ruleForbid', rule.weight, { node, rule }, { phrase });
      return;
    case 'require':
      if (plain === '') return;
      for (const phrase of phrasesOf(rule.param)) if (!hasPhrase(plain, phrase)) add('ruleRequire', rule.weight, { node, rule }, { phrase });
      return;
    case 'oneNew': {
      if (at.node.children.length > 0) return;
      const intros = new Set(here.filter((o) => o.role === 'intro').map((o) => o.entity)).size;
      if (intros !== 1) add('ruleOneNew', rule.weight, { node, rule }, { count: intros });
      return;
    }
    default:
  }
}

/** Was eine Liste von Befunden zählt — für Kopfzeilen. */
export function countFindings(findings: readonly Finding[]): Readonly<Record<Weight, number>> {
  return {
    must: findings.filter((f) => f.weight === 'must').length,
    should: findings.filter((f) => f.weight === 'should').length,
    info: findings.filter((f) => f.weight === 'info').length
  };
}

