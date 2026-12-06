/**
 * DAS WERK FÜR EINE KI (2026-11-15) — die Lage eines Projekts als ein lesbares Dokument: das Regelbuch mit den
 * Gründen, der Baum mit Zweck, Rolle, Ziel und Dimensionen, die Vorlagen, das Wissen des Werks (mit Phasen und
 * Verweisen auf den Text), das Register aller Vorkommen und der Bericht der Prüfung — je Weg.
 *
 * Gebaut im Browser aus DEMSELBEN Code, den die App zeigt (`workModel`, `workMarks`, `workChecks`, `workContext`),
 * und so in die Abschrift des Skryptorium gelegt (`aiAccess/aiSnapshot.ts`, `works`). Der Dienst liest daraus
 * `get_work_briefing`, `get_work_context` und `get_work_checks` (AiMcp.Works.cs) — er rechnet keine Prüfung selbst,
 * er filtert nur, was hier gerechnet ist: die Befunde sind dieselben wie in der App.
 */

import { ids, str, type LibEntry } from '../../library/libraryKinds';
import { checkWork, inWorkLang, templatesOf, type Finding } from './workChecks';
import { contextAt } from './workContext';
import { EMPTY_KNOWLEDGE, type WorkEntity, type WorkKnowledge } from './workKnowledge';
import { analyseConcepts, hasProse, occurrencesOf, type MarkLook } from './workMarks';
import { rulesAt, rulesOf } from './workRules';
import { templateSig, type UnitTemplate } from './workTemplates';
import { workGuide, type Guide, type GuideStep } from './workGuide';
import { analysePassages, NO_COUNTS, type Passage, type PassageAnalysis, type PassageStatus } from './workPassages';
import { workProgress, type WorkProgress } from './workProgress';
import {
  allNodes, levelOf, nodeStage, openNotes, readDecisions, readQuestions, readReview, readThread, readWork, roleOf, stageOf, stageProgress, wordsOf, workingLevel,
  type WorkModel
} from './workModel';

const WORK_BRIEF_VERSION = 1;

interface WorkBriefPath {
  readonly key: string;
  readonly name: string;
  readonly choose: Readonly<Record<string, string>>;
  /** Die Knoten in Lesereihenfolge, mit ihrer Nummer auf diesem Weg. */
  readonly order: readonly string[];
  readonly numbers: readonly string[];
  /** Wo jeder Eintrag zuerst eingeführt wird (Kennung des Knotens). */
  readonly firstIntro: Readonly<Record<string, string>>;
  readonly findings: readonly Finding[];
  /** Regeln, die auf diesem Weg an JEDER Stelle gelten. */
  readonly rulesEverywhere: readonly string[];
  /** Je Knoten: weitere Regeln, die hier gelten; Phasen, die hier gelten; was er einführen soll. */
  readonly context: Readonly<Record<string, { readonly rules?: readonly string[]; readonly phases?: readonly string[]; readonly deliver?: readonly string[] }>>;
}

export interface WorkBrief {
  readonly v: typeof WORK_BRIEF_VERSION;
  readonly project: string;
  readonly key?: string;
  readonly title: string;
  readonly projectType: string;
  readonly description: string;
  readonly lang: string;
  readonly levels: readonly { readonly depth: number; readonly name: string; readonly latex: string }[];
  readonly dimensions: WorkModel['dimensions'];
  readonly roles: readonly { readonly value: string; readonly label: string; readonly brings: string }[];
  readonly bases: readonly string[];
  readonly fromOutline: boolean;
  /** 2026-12-06 — das Ganze, die Stufen je Ebene und die Ebene, an der gerade gearbeitet wird. */
  readonly whole: Record<string, unknown>;
  readonly stages: readonly Record<string, unknown>[];
  readonly workingLevel: number;
  /** 2026-11-16 — wie weit der Autor die Struktur durchgesehen hat. */
  readonly review: { readonly nodes: number; readonly accepted: number; readonly revise: number; readonly remove: number; readonly unreviewed: number; readonly openNotes: number };
  readonly rules: readonly Record<string, unknown>[];
  readonly templates: readonly Record<string, unknown>[];
  readonly nodes: readonly Record<string, unknown>[];
  readonly knowledge: readonly Record<string, unknown>[];
  readonly paths: readonly WorkBriefPath[];
  /**
   * 2026-12-06 (C49) — WO DAS WERK STEHT UND WAS ALS NÄCHSTES: das Ganze, die Zahlen je Zustand, die Balance je Ebene, die
   * letzte Arbeit (`workProgress.ts`) und der Schritt des Wegweisers (`workGuide.ts`, auf dem ersten Weg). Der Zustand
   * jedes Knotens steht AM KNOTEN (`state`, `active`, `lastAt`, `read`, `balance` bei Knoten mit Kindern) — so bleibt
   * die Abschrift auch bei tausend Knoten klein, und `get_work_progress` liest ihn in Lesereihenfolge.
   */
  readonly progress?: Record<string, unknown>;
  readonly guide?: Record<string, unknown>;
  /** 2026-12-06 (C49) — die Arten der Abschnitte des Werks, die Art für Unmarkiertes, die Quellen und der Kernwortschatz des Ganzen. */
  readonly passageKinds?: readonly Record<string, unknown>[];
  readonly defaultKind?: string;
  readonly sources?: readonly Record<string, unknown>[];
  readonly wholeMarks?: readonly Record<string, unknown>[];
  /** Die Abschnitte gezählt: das ganze Werk und je Ebene. */
  readonly passages?: Record<string, unknown>;
  /**
   * Jede Quelle, die ein Abschnitt, ein Knoten oder das Ganze nennt (so wie geschrieben: Kennung oder `@schlüssel`), aufgelöst
   * auf den Eintrag der Bibliothek: Kennung, Art, Titel, das Werk (bei einem Zitat das Werk des Zitats) und die Stelle des
   * Zitats. `get_work_sources` sucht damit den vollen Text (`read_text`).
   */
  readonly sourceIndex?: Readonly<Record<string, Record<string, unknown>>>;
}

const put = (out: Record<string, unknown>, key: string, value: unknown) => {
  if (value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0)) return;
  out[key] = value;
};

/** DAS WERK EINES PROJEKTS für die Abschrift. `knowledge`: nur, was dieser Link lesen darf. */
export function workBrief(project: LibEntry, look: MarkLook, knowledge: WorkKnowledge = EMPTY_KNOWLEDGE): WorkBrief {
  const model = readWork(project, look);
  /* 2026-12-06 — Rollen und Befunde in der Sprache des Werks. */
  return inWorkLang(model, () => briefOf(model, project, look, knowledge));
}

function briefOf(model: WorkModel, project: LibEntry, look: MarkLook, knowledge: WorkKnowledge): WorkBrief {
  const analysis = analyseConcepts(model, look, knowledge);
  const occurrences = [...analysis.occurrences];
  const rules = rulesOf(model, look);
  const reports = checkWork({ model, look, knowledge, occurrences, rules, analysis });
  const templates = templatesOf(look);
  const usedTemplates = new Set(allNodes(model).map((n) => n.template).filter((x): x is string => x !== null));
  for (const r of rules) if (r.template !== null) usedTemplates.add(r.template);
  /* 2026-12-06 (C49) — Fortschritt, Abschnitte, Wegweiser: was davon nicht rechnet, nimmt der Abschrift nicht das Werk. */
  const progress = safely<WorkProgress | null>(() => workProgress(model, look), null);
  const passages = safely<PassageAnalysis | null>(() => analysePassages(model, look), null);
  const statusesOf = new Map<string, PassageStatus[]>();
  for (const s of passages?.statuses ?? []) statusesOf.set(s.node, [...(statusesOf.get(s.node) ?? []), s]);
  const sourceIndex: Record<string, Record<string, unknown>> = {};
  const noteSource = (token: string) => { if (token !== '' && sourceIndex[token] === undefined) sourceIndex[token] = sourceInfo(token, look); };
  for (const s of model.sources) noteSource(s.source);

  const nodes = allNodes(model).map((n) => {
    const out: Record<string, unknown> = { id: n.id };
    put(out, 'key', n.key);
    put(out, 'parent', n.parent);
    out.order = n.order;
    out.depth = n.depth;
    put(out, 'level', levelOf(model, n.depth).name);
    put(out, 'title', n.title);
    put(out, 'purpose', n.purpose);
    put(out, 'synopsis', n.synopsis);
    put(out, 'role', n.role);
    put(out, 'roleLabel', roleOf(model, n.role)?.label);
    put(out, 'brings', n.brings);
    put(out, 'targetWords', n.targetWords);
    put(out, 'targetMinutes', n.targetMinutes);
    put(out, 'status', n.status);
    out.words = wordsOf(n, look);
    put(out, 'text', n.text);
    put(out, 'split', n.split);
    put(out, 'variant', n.variant);
    put(out, 'skip', n.skip);
    put(out, 'template', n.template);
    put(out, 'notes', n.notes);
    /* 2026-11-16 — was der Autor zu diesem Knoten sagt: angenommen / überarbeiten / streichen, und das Gespräch. */
    put(out, 'review', n.review);
    put(out, 'thread', n.thread.map((x) => ({ ...x, ...(x.para === undefined ? {} : { para: x.para + 1 }) })));
    put(out, 'marks', occurrences.filter((o) => o.node === n.id && o.where !== 'implicit').map((o) => ({ entity: o.entity, role: o.role, where: o.where, ...(o.point === undefined ? {} : { point: o.point }), ...(o.para === undefined ? {} : { para: o.para }) })));
    put(out, 'usesUnmarked', [...new Set(occurrences.filter((o) => o.node === n.id && o.where === 'implicit').map((o) => o.entity))]);
    /* 2026-12-06 — was das Gespräch festhält, die Stufe, der Plan der Begriffe (mit „wie") und was der Text nicht einlöst. */
    put(out, 'why', n.why);
    put(out, 'targetPages', n.targetPages);
    put(out, 'sources', n.sources);
    put(out, 'decisions', n.decisions);
    put(out, 'questions', n.questions);
    out.stage = nodeStage(n, look);
    if (hasProse(n, look)) out.prose = true;
    put(out, 'plan', n.marks.map((m) => ({ entity: m.entry, role: m.role, ...(m.how === undefined ? {} : { how: m.how }) })));
    put(out, 'undelivered', analysis.undelivered.filter((u) => u.node === n.id).map((u) => ({ entity: u.entity, role: u.role })));
    /* 2026-12-06 (C49) — der Zustand (wie der Autor arbeitet) und die Abschnitte mit Art, Verweisen, Prüfung und Vorschlag. */
    const np = progress?.nodes.get(n.id);
    if (np !== undefined) {
      out.state = np.state;
      if (np.active) out.active = true;
      put(out, 'lastAt', np.lastAt);
      put(out, 'lastWhat', np.lastWhat);
      if (np.read) out.read = true;
    }
    const branch = progress?.branches.get(n.id);
    if (branch !== undefined && n.children.length > 0) out.balance = { ...branch };
    for (const s of n.sources) noteSource(s.source);
    const mine = statusesOf.get(n.id) ?? [];
    for (const p of n.passages) for (const r of p.refs) if (r.to === 'source') noteSource(r.target);
    put(out, 'passages', n.passages.map((p) => passageOut(p, mine.find((s) => s.passage.id === p.id))));
    return out;
  });

  const shown = new Set(occurrences.map((o) => o.entity));
  for (const e of knowledge.all()) shown.add(e.id);
  const knowledgeOut = [...shown].map((id) => knowledge.get(id)).filter((e): e is WorkEntity => e !== undefined && e.phaseOf === undefined).map((e) => {
    const out: Record<string, unknown> = { id: e.id, label: e.label, kind: e.kind };
    put(out, 'base', e.base);
    put(out, 'definition', e.definition);
    put(out, 'usage', e.usage);
    put(out, 'preferred', e.preferred);
    put(out, 'forbidden', e.forbidden);
    put(out, 'forms', e.forms);
    put(out, 'description', e.description);
    put(out, 'requires', e.requires);
    put(out, 'relations', e.relations);
    put(out, 'phases', knowledge.phasesOf(e.id).map((p) => {
      const ph: Record<string, unknown> = { id: p.id, label: p.label };
      put(ph, 'from', p.from);
      put(ph, 'until', p.until);
      put(ph, 'storyFrom', p.storyFrom);
      put(ph, 'storyUntil', p.storyUntil);
      put(ph, 'description', p.description);
      return ph;
    }));
    return out;
  });

  const paths: WorkBriefPath[] = reports.map((report) => {
    const placed = report.register.placed;
    const firstIntro: Record<string, string> = {};
    for (const [entity, reg] of report.register.byEntity) if (reg.firstIntro !== null) firstIntro[entity] = placed[reg.firstIntro].node.id;
    const at = placed.map((p) => rulesAt(model, rules, p, report.path, new Set((report.register.atNode.get(p.node.id) ?? []).map((o) => o.entity))).map((r) => r.id));
    const everywhere = rules.map((r) => r.id).filter((id) => at.length > 0 && at.every((list) => list.includes(id)));
    const context: Record<string, { rules?: string[]; phases?: string[]; deliver?: string[] }> = {};
    placed.forEach((p, i) => {
      const ctx = contextAt(model, report.register, p.node, look, knowledge, rules, []);
      const extra = at[i].filter((id) => !everywhere.includes(id));
      const one: { rules?: string[]; phases?: string[]; deliver?: string[] } = {};
      if (extra.length > 0) one.rules = extra;
      if (ctx.phases.length > 0) one.phases = ctx.phases.map((ph) => ph.phase);
      const deliver = (report.register.atNode.get(p.node.id) ?? []).filter((o) => o.role === 'intro').map((o) => o.entity);
      if (deliver.length > 0) one.deliver = [...new Set(deliver)];
      if (Object.keys(one).length > 0) context[p.node.id] = one;
    });
    return {
      key: report.path.key, name: report.path.name, choose: report.path.choose,
      order: placed.map((p) => p.node.id), numbers: placed.map((p) => p.number),
      firstIntro, findings: report.findings, rulesEverywhere: everywhere, context
    };
  });

  /* 2026-12-06 (C49) — der nächste Schritt auf dem ersten Weg (die Leiste der App zeigt denselben). */
  const firstReport = reports[0];
  const guide = progress === null ? null : safely<Guide | null>(() => workGuide(model, look, progress, {
    findings: firstReport?.findings ?? [], passages: passages?.overview ?? null, pathKey: firstReport?.path.key ?? ''
  }), null);
  const numberOf = new Map<string, string>();
  if (firstReport !== undefined) for (const p of firstReport.register.placed) numberOf.set(p.node.id, p.number);
  const stepOut = (s: GuideStep): Record<string, unknown> => {
    const o: Record<string, unknown> = { action: s.action, tab: s.tab };
    put(o, 'node', s.node);
    put(o, 'number', s.number || (s.node === null ? '' : numberOf.get(s.node) ?? ''));
    put(o, 'title', s.title);
    if (s.depth !== null) o.depth = s.depth;
    put(o, 'levelName', s.levelName);
    if (s.count > 0) o.count = s.count;
    return o;
  };
  const extra: Record<string, unknown> = {};
  if (progress !== null) {
    extra.progress = {
      whole: { ...progress.whole, balance: { ...progress.whole.balance } },
      counts: { ...progress.counts },
      levels: progress.levels.map((l) => ({ depth: l.depth, name: l.name, balance: { ...l.balance } })),
      recent: progress.recent.map((r) => ({ ...r, ...(numberOf.has(r.node) ? { number: numberOf.get(r.node) } : {}) }))
    };
  }
  if (guide !== null) extra.guide = { stand: { ...guide.stand }, next: stepOut(guide.next), also: guide.also.map(stepOut) };
  put(extra, 'passageKinds', model.passageKinds.map((k) => {
    const o: Record<string, unknown> = { key: k.key, name: k.name, color: k.color, source: k.source, part: k.part, entry: k.entry };
    put(o, 'says', k.says);
    put(o, 'mark', k.mark);
    if (k.sourcePlace) o.sourcePlace = true;
    if (k.sourceFullText) o.sourceFullText = true;
    if (k.partEarlier) o.partEarlier = true;
    if (k.entryEarlier) o.entryEarlier = true;
    if (k.maxRefs !== null) o.maxRefs = k.maxRefs;
    put(o, 'forbid', k.forbid);
    return o;
  }));
  put(extra, 'defaultKind', model.defaultKind);
  put(extra, 'sources', model.sources.map((s) => ({ ...s })));
  put(extra, 'wholeMarks', model.wholeMarks.map((m) => ({ entity: m.entry, role: m.role, ...(m.how === undefined ? {} : { how: m.how }) })));
  if (passages !== null && passages.overview.total.claims + passages.statuses.length > 0) {
    extra.passages = { total: { ...passages.overview.total }, levels: passages.overview.levels.map((l) => ({ depth: l.depth, counts: { ...l.counts } })) };
  } else if (allNodes(model).some((n) => n.passages.length > 0)) {
    extra.passages = { total: { ...NO_COUNTS, claims: allNodes(model).reduce((k, n) => k + n.passages.length, 0) }, levels: [] };
  }
  if (Object.keys(sourceIndex).length > 0) extra.sourceIndex = sourceIndex;

  const d = project.data;
  return {
    ...extra,
    v: WORK_BRIEF_VERSION,
    project: project.id,
    ...(project.key === undefined ? {} : { key: project.key }),
    title: str(d, 'title'),
    projectType: str(d, 'projectType'),
    description: str(d, 'description'),
    lang: model.lang,
    levels: model.levels.map((l, depth) => ({ depth, name: l.name, latex: l.latex })),
    dimensions: model.dimensions,
    roles: model.roles.map((r) => ({ value: r.value, label: r.label, brings: r.brings })),
    bases: model.bases,
    fromOutline: model.fromOutline,
    review: reviewSummary(model),
    whole: wholeOf(project, look),
    stages: stageProgress(model, look).map((p) => ({ ...p })),
    workingLevel: workingLevel(stageProgress(model, look)),
    rules: rules.map((r) => {
      const out: Record<string, unknown> = { id: r.id, scope: r.project === null ? 'rulebook' : 'project', rule: r.rule, weight: r.weight };
      for (const k of ['key', 'why', 'node', 'role', 'template', 'dimension', 'value', 'entity', 'good', 'bad', 'check', 'param'] as const) put(out, k, r[k]);
      return out;
    }),
    templates: [...usedTemplates].map((id) => templates.get(id)).filter((x): x is UnitTemplate => x !== undefined).map((tpl) => ({
      id: tpl.id, name: tpl.name, description: tpl.description, role: tpl.role, targetWords: tpl.targetWords, targetMinutes: tpl.targetMinutes,
      parts: tpl.parts, sig: templateSig(tpl)
    })),
    nodes,
    knowledge: knowledgeOut,
    paths
  };
}

/** Alle Werke eines Skryptorium (Projekte mit Knoten oder Gliederung). */
export function workBriefs(projects: readonly LibEntry[], look: MarkLook, knowledgeFor: (bases: readonly string[], extra: readonly string[]) => WorkKnowledge): WorkBrief[] {
  return projects.filter((p) => p.kind === 'project').map((p) => {
    const model = readWork(p, look);
    if (model.nodes.size === 0) return null;
    const named = [...new Set(occurrencesOf(model, look).map((o) => o.entity))];
    return workBrief(p, look, knowledgeFor(model.bases, named));
  }).filter((b): b is WorkBrief => b !== null);
}

/** 2026-12-06 — DAS GANZE als oberste Stufe: was das Werk ist, für wen, warum, wie gebaut; Entscheidungen, Fragen, Urteil, Gespräch. */
function wholeOf(project: LibEntry, look: MarkLook): Record<string, unknown> {
  const d = project.data;
  const out: Record<string, unknown> = {};
  for (const k of ['description', 'audience', 'purpose', 'synopsis', 'approach'] as const) put(out, k, str(d, k).trim());
  put(out, 'decisions', readDecisions(d));
  put(out, 'questions', readQuestions(d));
  const review = readReview(d);
  out.stage = stageOf(review, str(d, 'acceptedSig'), d);
  put(out, 'review', review);
  put(out, 'thread', readThread(d).map((x) => ({ ...x, ...(x.para === undefined ? {} : { para: x.para + 1 }) })));
  void look;
  return out;
}

/** 2026-11-16 — die Durchsicht in Zahlen. */
function reviewSummary(model: WorkModel): WorkBrief['review'] {
  const all = allNodes(model);
  return {
    nodes: all.length,
    accepted: all.filter((n) => n.review === 'accepted').length,
    revise: all.filter((n) => n.review === 'revise').length,
    remove: all.filter((n) => n.review === 'remove').length,
    unreviewed: all.filter((n) => n.review === '').length,
    openNotes: all.reduce((k, n) => k + openNotes(n).length, 0)
  };
}

/** 2026-12-06 (C49) — ein Teil, der nicht rechnet, fehlt in der Abschrift; das Werk bleibt. */
function safely<T>(run: () => T, fallback: T): T {
  try { return run(); } catch { return fallback; }
}

/**
 * Ein Abschnitt für die KI: Art, Anker (`at` = der genaue Wortlaut), Plan oder Text, Aussage, Verweise, das Urteil des
 * Autors und ein Vorschlag einer KI; dazu, wie er im Text steht (`anchoring`), im wievielten Akapit (`para`, ab 1, wie
 * die Notizen) und der Zustand der Prüfung (`check`: ein Urteil, `stale` = seit dem Urteil geändert, `open`).
 */
function passageOut(p: Passage, s: PassageStatus | undefined): Record<string, unknown> {
  const o: Record<string, unknown> = { id: p.id, kind: p.kind };
  put(o, 'kindName', s?.kind?.name);
  if (p.plan) o.plan = true;
  put(o, 'at', p.at);
  put(o, 'says', p.says);
  put(o, 'refs', p.refs.map((r) => {
    const x: Record<string, unknown> = { to: r.to, target: r.target };
    put(x, 'place', r.place);
    put(x, 'note', r.note);
    return x;
  }));
  if (p.needsSource) o.needsSource = true;
  put(o, 'verdict', p.verdict);
  put(o, 'verdictNote', p.verdictNote);
  put(o, 'verdictAt', p.verdictAt);
  put(o, 'proposal', p.proposal);
  put(o, 'proposalNote', p.proposalNote);
  put(o, 'proposalAt', p.proposalAt);
  if (s !== undefined) {
    o.anchoring = s.anchoring;
    o.check = s.check;
    if (s.para !== null) o.para = s.para + 1;
    if (s.sourced) o.sourced = true;
  }
  return o;
}

/** Eine genannte Quelle, aufgelöst auf die Bibliothek (nur, was dieser Blick lesen kann; sonst nur `unresolved`). */
function sourceInfo(token: string, look: MarkLook): Record<string, unknown> {
  const clean = token.trim();
  const hit = look.get(clean) ?? look.byKey(clean.replace(/^@/u, ''));
  if (hit === undefined) return { unresolved: true };
  const o: Record<string, unknown> = { id: hit.id, kind: hit.kind };
  put(o, 'key', hit.key);
  put(o, 'title', str(hit.data, 'title') || str(hit.data, 'name') || str(hit.data, 'text').slice(0, 80));
  const work = hit.kind === 'work' ? hit.id : hit.kind === 'quote' ? ids(hit.data, 'work')[0] : undefined;
  put(o, 'work', work);
  if (hit.kind === 'quote') put(o, 'locator', str(hit.data, 'locator'));
  return o;
}
