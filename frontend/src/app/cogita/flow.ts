/**
 * COGITA — ABLÄUFE: wie etwas erzählt wird (COGITA.md §8, §9).
 *
 * <b>Drei Schichten</b> [G1]: der Inhalt (Einträge, Wissen, Texte), der
 * Ablauf (dieser Graph) und das Aussehen (`look`). Ein Ablauf hat keinen
 * eigenen Text [G9]: was ein Lernender liest, ist ein Wissenssatz, ein Text
 * oder ein Eintrag. Überschriften der Schritte, Beschriftungen der Wahl und
 * Namen der Kapitel sind Daten des Ablaufs.
 *
 * <b>Die Schritte</b> [G5, F32]:
 *
 * <code>
 *   show        einen Eintrag, ein Wissen, ein Thema zeigen (oder ein Bild, einen Ton)
 *   question    eine Frage — mit Ausgang „dobrze" und „źle"
 *   choice      eine Wahl — je Möglichkeit ein Ausgang ("once": ein gegangener Weg steht beim Wiederkommen gesperrt — Vorgabe
 *               in Abläufen eines Odcinek, S18)
 *   condition   eine Bedingung der einen Logik — „tak" / „nie"
 *   set         Werte setzen oder ändern
 *   chapters    Kapitel: nur, was noch fehlt, wird angeboten; „gotowe", wenn alle durch sind
 *   chapterEnd  das Ende eines Kapitels — zurück zur Auswahl
 *   restart     das Kapitel von vorn
 *   subflow     ein anderer Ablauf, dann weiter
 *   each        für jeden Eintrag eines Zbiór ein Unterablauf (mit {item})
 *   expand      ein Begriff, an Ort und Stelle erklärt, wenn er noch nicht sitzt
 *   (2026-10-30: der frühere Schritt „Najpierw podstawy" — `prerequisite` — ist ein „Warunek" mit „Znajomość";
 *   ein alter wird beim Lesen zu ihm, `migratePrerequisites`)
 *   opening     ein Anfang: entdecken (erst fragen) oder erinnern (erst zeigen) [G13]
 *   line        eine Gestalt spricht (ihr Satz ist ein Wissen) [H2]
 *   handoff     weiter in einem anderen Ablauf (eine Übergabe)
 *   detour      (2026-11-04, Prompt 13) ein Abstecher in eine andere Erzählung, angeboten: „Wejdź" oder „Dalej bez tego";
 *               Ausgänge „done" (nach ihrem Ende) und „skip" (ausgelassen; fehlt bei "optional": false)
 *   review      (2026-11-05, Prompt 23, D4) der Przegląd als EIN Schritt: fragt die Fragen des Ablaufs, die noch nicht
 *               sitzen, einmal je Runde; Anteil des Gekonnten ≥ "threshold" → Ausgang „passed", sonst „notyet" (`reviewOf`)
 *   scene       (Schritt 12) eine Szene einer Präsentation — Ausgänge „dalej", die Frage
 *               auf ihr (dobrze / źle), ihre Knöpfe (b0, b1 …)
 *   end · return
 * </code>
 *
 * <b>Eine Erzählung</b> (2026-10-22, Schritt 12, COGITA.md §8): das Storyboard
 * einer Präsentation IST ein Ablauf im Aussehen `scenes` — gespeichert bleibt
 * es in der Seite; ein Ablauf der Baza zeigt nur auf sie (`presentation`), und
 * `pages/presentation/storyFlow.ts` liest es als diesen Graphen. Erzähler
 * (`narrators`) wählen sich nach den Werten.
 *
 * Jeder Schritt öffnet einen neuen Bildschirm oder klappt an Ort und Stelle
 * auf [G12]. Ein Ablauf darf zurückführen — ein Kapitel neu, zurück zur
 * Auswahl —, anders als die Graphen der Karten.
 *
 * <b>Erzählvorlagen</b> [G7]: ein Ablauf mit Platzhaltern (`{person}`); eine
 * Verwendung nennt die Vorlage, füllt die Platzhalter und darf Schritte
 * überschreiben — ändert sich die Vorlage, ändert sie sich in jeder Verwendung.
 */

import { paletteOf, readGraph, type Graph, type GraphNode, type NodeKind, type Port } from './graph';
import { t, texts } from '../core/i18n';
import { apply, holds, readAction, readCondition, type Action, type Condition, type Facts, type SessionAnswer, type SessionFacts, type ValueLimit } from './logic';
import { adaptiveOf, declareExits, decideAnswer, expandAdaptive, type AnswerDecision, type AnswerInput } from './adaptive';
import { branchFits, modeSkips, PLAY_MODES, readUse, skipExitsOf, type PlayMode, type UseOf } from './modes';
import { isEpisodeUse } from './modeWords';
import { readTransition, type SlideTransition } from './slideTransition';
import { isObject, str } from '../core/jsonKit';

export const STEP_TYPES = [
  'show', 'question', 'choice', 'condition', 'set', 'chapters', 'chapterEnd', 'restart', 'subflow', 'each',
  'expand', 'opening', 'line', 'handoff', 'detour', 'review', 'scene', 'end', 'return',
  /* 2026-11-12 — the former placement test, exit "done"; 2026-12-26: still read, never played (`enter` passes over it), not offered. */
  'explore'
] as const;
type StepType = (typeof STEP_TYPES)[number];

/** 2026-12-26 — steps old content still holds that nobody can add any more: the placement test (the arena took its place at every size). */
const RETIRED_STEPS: ReadonlySet<StepType> = new Set(['explore']);

export const STEP_LABEL: Record<StepType, string> = texts({
  show: 'cogitaEditFlow.stepLabel.show', question: 'cogitaEditFlow.stepLabel.question', choice: 'cogitaEditFlow.stepLabel.choice', condition: 'cogitaEditFlow.stepLabel.condition', set: 'cogitaEditFlow.stepLabel.set',
  chapters: 'cogitaEditFlow.stepLabel.chapters', chapterEnd: 'cogitaEditFlow.stepLabel.chapterEnd', restart: 'cogitaEditFlow.stepLabel.restart', subflow: 'cogitaEditFlow.stepLabel.subflow',
  each: 'cogitaEditFlow.stepLabel.each', expand: 'cogitaEditFlow.stepLabel.expand', opening: 'cogitaEditFlow.stepLabel.opening',
  line: 'cogitaEditFlow.stepLabel.line', handoff: 'cogitaEditFlow.stepLabel.handoff', detour: 'cogitaEditFlow.stepLabel.detour', review: 'cogitaEditFlow.stepLabel.review', scene: 'cogitaEditFlow.stepLabel.scene', end: 'cogitaEditFlow.stepLabel.end', return: 'cogitaEditFlow.stepLabel.return',
  explore: 'cogitaEditFlow.stepLabel.explore'
});

/** Was ein Schritt im Ablauf-Editor bedeutet — ein Satz, auch für die Beschreibung des JSON. */
export const STEP_SAYS: Record<StepType, string> = texts({
  show: 'cogitaEditFlow.stepSays.show',
  question: 'cogitaEditFlow.stepSays.question',
  choice: 'cogitaEditFlow.stepSays.choice',
  condition: 'cogitaEditFlow.stepSays.condition',
  set: 'cogitaEditFlow.stepSays.set',
  chapters: 'cogitaEditFlow.stepSays.chapters',
  chapterEnd: 'cogitaEditFlow.stepSays.chapterEnd',
  restart: 'cogitaEditFlow.stepSays.restart',
  subflow: 'cogitaEditFlow.stepSays.subflow',
  each: 'cogitaEditFlow.stepSays.each',
  expand: 'cogitaEditFlow.stepSays.expand',
  opening: 'cogitaEditFlow.stepSays.opening',
  line: 'cogitaEditFlow.stepSays.line',
  handoff: 'cogitaEditFlow.stepSays.handoff',
  detour: 'cogitaEditFlow.stepSays.detour',
  review: 'cogitaEditFlow.stepSays.review',
  scene: 'cogitaEditFlow.stepSays.scene',
  end: 'cogitaEditFlow.stepSays.end',
  return: 'cogitaEditFlow.stepSays.return',
  explore: 'cogitaEditFlow.stepSays.explore'
});

const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const port = (id: string, label: string, many = false): Port => ({ id, label, type: 'step', many });

/** Die Ausgänge eines Schrittes — sie hängen an seiner Einstellung (eine Wahl mit drei Möglichkeiten hat drei). */
export function exitsOf(type: string, config: Readonly<Record<string, unknown>>): Port[] {
  switch (type) {
    /*
      2026-11-20 (adaptive Abläufe, `adaptive.ts`) — dazu, was der Schritt erklärt: „teilweise" ("partialAt"), „richtig im zweiten
      Versuch" ("retry", "onWrong.then": "retry"), je Fehler-Tag "wrong:<tag>" ("tags"), je Möglichkeit "pick:<i>" ("picks").
      Ohne Weg fallen sie auf „dobrze"/„źle" zurück.
    */
    case 'question': {
      const a = adaptiveOf(config);
      const retry = a.retry !== null || a.onWrong?.then === 'retry';
      return [
        port('right', t('cogitaEditFlow.exit.right')), port('wrong', t('cogitaEditFlow.exit.wrong')),
        ...(a.partialAt === null ? [] : [port('partial', t('cogitaEditFlow.exit.partial'))]),
        ...(retry ? [port('rightOnRetry', t('cogitaEditFlow.exit.rightOnRetry'))] : []),
        ...a.tags.map((tag) => port(`wrong:${tag}`, t('cogitaEditFlow.exit.wrongTag', { tag }))),
        ...Array.from({ length: a.picks }, (_x, i) => port(`pick:${i}`, t('cogitaEditFlow.exit.pick', { n: i + 1 })))
      ];
    }
    /* 2026-11-22 (I4) — ein Zweig, den der gezählte Modus nicht spielt (`_dropped`, `modes.ts` `countedGraph`), ist kein Ausgang. */
    case 'choice': return (Array.isArray(config.options) ? config.options : []).flatMap((o, i) => (isObject(o) && o._dropped === true ? [] : [port(`o${i}`, str(isObject(o) ? o.label : o) || t('cogitaEditFlow.exit.option', { n: i + 1 }))]));
    case 'condition': return [port('yes', t('cogitaEditFlow.exit.yes')), port('no', t('cogitaEditFlow.exit.no'))];
    /* 2026-11-05 (Prompt 23, D4) — der Przegląd in einem Schritt: zdany oder noch nicht. */
    case 'review': return [port('passed', t('cogitaEditFlow.exit.passed')), port('notyet', t('cogitaEditFlow.exit.notYet'))];
    /* 2026-11-04 (Prompt 13) — ein Abstecher: nach der anderen Erzählung „done", ausgelassen „skip" (nur, wenn er freiwillig ist). */
    /* 2026-11-12 — the former placement test: one way on. */
    case 'explore': return [port('done', t('cogitaEditFlow.exit.explored'))];
    case 'detour': return config.optional === false || config.required === true ? [port('done', t('cogitaEditFlow.exit.afterStory'))] : [port('done', t('cogitaEditFlow.exit.afterStory')), port('skip', t('cogitaEditFlow.exit.skip'))];
    case 'chapters': return [...(Array.isArray(config.chapters) ? config.chapters : []).flatMap((c, i) => (isObject(c) && c._dropped === true ? [] : [port(`c${i}`, str(isObject(c) ? c.title : c) || t('cogitaEditFlow.exit.chapter', { n: i + 1 }))])), port('done', t('cogitaEditFlow.exit.allDone'))];
    /* 2026-10-22 (Schritt 12) — eine Szene: „dalej", die Frage auf ihr, ihre Knöpfe. */
    case 'scene': return [
      port('next', t('cogitaEditFlow.exit.next')),
      ...(config.question === true ? [port('right', t('cogitaEditFlow.exit.right')), port('wrong', t('cogitaEditFlow.exit.wrong'))] : []),
      ...(Array.isArray(config.buttons) ? config.buttons : []).flatMap((b) => (isObject(b) && str(b.exit) !== '' ? [port(str(b.exit), str(b.label) || str(b.exit))] : []))
    ];
    case 'end':
    case 'return':
    case 'chapterEnd':
    case 'restart':
    case 'handoff':
      return [];
    default: return [port('next', t('cogitaEditFlow.exit.next'))];
  }
}

type FlowCtx = Record<string, never>;

const STEP: (type: StepType) => NodeKind<FlowCtx> = (type) => ({
  type,
  get label() { return STEP_LABEL[type]; },
  get says() { return STEP_SAYS[type]; },
  get group() {
    return type === 'show' || type === 'line' || type === 'expand' || type === 'scene' ? t('cogitaEditFlow.group.content')
      : type === 'question' || type === 'choice' || type === 'opening' ? t('cogitaEditFlow.group.talk')
      : type === 'condition' || type === 'set' ? t('cogitaEditFlow.group.logic')
      : t('cogitaEditFlow.group.flow');
  },
  ports: (config) => ({ inputs: [port('in', t('cogitaEditFlow.exit.in'), true)], outputs: exitsOf(type, config) }),
  run: () => ({}),
  ...(RETIRED_STEPS.has(type) ? { retired: true } : {})
});

/** Die Palette des Ablauf-Editors — die Schritte als Knoten. */
export const FLOW_PALETTE = paletteOf<FlowCtx>('flow', STEP_TYPES.map(STEP));

/* -- Der Ablauf ------------------------------------------------------------------------- */

export const LOOK_TYPES = ['reading', 'slides', 'scenes', 'dialogue', 'flashcards', 'map'] as const;
export type LookType = (typeof LOOK_TYPES)[number];

export const LOOK_LABEL: Record<LookType, string> = texts({
  reading: 'cogitaEditFlow.look.reading', slides: 'cogitaEditFlow.look.slides', scenes: 'cogitaEditFlow.look.scenes',
  dialogue: 'cogitaEditFlow.look.dialogue', flashcards: 'cogitaEditFlow.look.flashcards', map: 'cogitaEditFlow.look.map'
});

export interface Slot {
  readonly id: string;
  readonly label: string;
  /** Welche Art der Platzhalter nimmt. */
  readonly kind?: string;
}

export interface Goal {
  readonly id: string;
  readonly title: string;
  readonly condition: Condition | null;
}

/** 2026-10-22 (Schritt 12) — ein Erzähler: die Gestalt, die erzählt, solange ihre Bedingung gilt (die erste, die gilt). */
export interface Narrator {
  readonly character: string;
  readonly condition: Condition | null;
}

/** Eine Zeile einer Gestalt, die von selbst fällt, wenn ihre Bedingung gilt [H2]. */
export interface CharacterLine {
  readonly character: string;
  readonly of: string;
  readonly condition: Condition | null;
  readonly once: boolean;
}

export interface Flow {
  readonly id: string;
  readonly name: string;
  readonly look: LookType;
  /** Ein Aussehen der Bibliothek (`look`), sonst das Vorgabe-Aussehen der Art. */
  readonly lookId?: string;
  readonly start: string | null;
  readonly graph: Graph;
  readonly slots: readonly Slot[];
  /** Eine Verwendung einer Erzählvorlage [G7]. */
  readonly template?: string;
  readonly fill: Readonly<Record<string, string>>;
  readonly overrides: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  /** Ziele — ein Ablauf mit Zielen ist eine Aufgabe (quest) [H6]. */
  readonly goals: readonly Goal[];
  readonly lines: readonly CharacterLine[];
  /** 2026-10-22 (Schritt 12) — wer erzählt, nach den Werten (der erste, dessen Bedingung gilt). */
  readonly narrators: readonly Narrator[];
  /** 2026-10-22 (Schritt 12) — ein Storyboard einer Präsentation (der Pfad der Seite): der Graph kommt aus ihr. */
  readonly presentation?: string;
  /**
   * 2026-11-26 (Eigentümer: „Türme gemeinsam, Pfade getrennt: welche für das Selbstlernen, welche nur sichtbar, wenn ich unterrichte")
   * — FÜR WEN DIESER PFAD IST: `self` (nur das Selbstlernen), `lesson` (nur, wer unterrichtet — und die Klasse, die ihm folgt);
   * fehlt er: beide. Die Weltkarte zeigt je Modus nur ihre Pfade (`worldmap/mapCore.ts`).
   */
  /*
    2026-12-13 (Geschichten) — `episode`: der Ablauf eines Odcinek ("use": "episode"; gebunden über `episode.flow`) — kein Pfad eines
    Turms, in keinem Modus eine Linie der Karte (`flowFitsMode`), ohne `unit` (`story/storyCore.ts`).
  */
  readonly use?: 'self' | 'lesson' | 'episode';
  /** 2026-11-26 — wie eine Folie kommt, wenn der Schritt nichts sagt (`slideGraphics.ts`: fade, slide, zoom, none). */
  readonly transition?: SlideTransition;
  /**
   * 2026-11-03 (G) — DIE EINHEIT, DIE DIESE ERZÄHLUNG IST (ein Eintrag der Baza): im Krajobraz EIN Feld — seine Ścieżka
   * ist die der Erzählung, und wer sie zu Ende bringt, senkt das Feld ins Tal.
   */
  readonly unit?: string;
  /**
   * 2026-11-03 (Prompt 5) — WO DER PRZEGLĄD BEGINNT: ein Schritt des eigenen Graphen (bei einer Präsentation der Schlüssel
   * einer Szene). „Powtórz przegląd" springt dorthin; ohne ihn an den Anfang.
   */
  readonly review?: string;
  /** 2026-11-04 (Prompt 13) — der bleibende Name aus dem Import („@bosko/krag"): so findet ein neu eingespielter Ablauf seine Stellen wieder. */
  readonly ref?: string;
}

/**
 * 2026-11-05 (Prompt 23, D4) — DER PRZEGLĄD ALS EIN SCHRITT (`{"type": "review", "of": "story", "threshold": 0.9}`):
 * <code>
 *   of         "story" — die Fragen DIESES Ablaufs (seine Schritte „question"); "@przebieg" / Kennung — die eines anderen
 *   threshold  Anteil der Fragen, die danach sitzen müssen (0–1; Vorgabe 0.9)
 *   value      wo das Ergebnis steht (1 zdany, 0 nie; Vorgabe "<bleibender Name ohne @ oder Kennung>.przeglad")
 *   goal       Name des Ziels, das ein Ablauf ohne eigene "goals" bekommt (Vorgabe „Przegląd zdany")
 * </code>
 * Ersetzt das Muster „set 0 → je Frage +1 → Bedingung ≥ N → zurück" (das weiter gilt).
 */
export interface ReviewConfig {
  readonly of: string;
  readonly threshold: number;
  readonly value: string;
  readonly goal: string;
}

/** Der Schlüssel des Ergebnisses eines Przegląd (bleibt bei einem neu eingespielten Ablauf derselbe, über den bleibenden Namen). */
const reviewKey = (flow: Pick<Flow, 'id' | 'ref'>): string => `${(flow.ref ?? flow.id).replace(/^@/, '')}.przeglad`;

export function reviewOf(flow: Pick<Flow, 'id' | 'ref'>, node: Pick<GraphNode, 'type' | 'config'>): ReviewConfig | null {
  if (node.type !== 'review') return null;
  const c = node.config;
  const th = typeof c.threshold === 'number' && Number.isFinite(c.threshold) ? c.threshold : 0.9;
  return {
    of: str(c.of).trim() || 'story',
    threshold: Math.max(0, Math.min(1, th > 1 ? th / 100 : th)),
    value: str(c.value).trim() || reviewKey(flow),
    goal: str(c.goal).trim() || t('cogitaEditFlow.reviewPassed')
  };
}

/** Der Schritt, zu dem kein Weg führt — `null`, wenn es keinen oder mehrere gibt. */
function entryOf(graph: Graph): string | null {
  const reached = new Set(graph.edges.filter((e) => e.from !== e.to).map((e) => e.to));
  const free = graph.nodes.filter((n) => !reached.has(n.id));
  return free.length === 1 ? free[0].id : null;
}

/**
 * `authored`: der Graph, wie der Autor ihn schrieb (für den Editor) — sonst mit den Kurzformen der Nachhilfe als Schritte
 * (`expandAdaptive`; der Spieler, die Ścieżka, die Karte und die Prüfung sehen so dieselben Wege).
 */
export function readFlow(id: string, raw: unknown, options: { readonly authored?: boolean } = {}): Flow {
  const d = isObject(raw) ? raw : {};
  const written = declareExits(exploreDone(migratePrerequisites(readGraph(d.graph, true))));
  const graph = options.authored === true ? written : expandAdaptive(written);
  const start = str(d.start);
  const fill: Record<string, string> = {};
  if (isObject(d.fill)) for (const [k, v] of Object.entries(d.fill)) if (typeof v === 'string' && v !== '') fill[k] = v;
  const overrides: Record<string, Record<string, unknown>> = {};
  if (isObject(d.overrides)) for (const [k, v] of Object.entries(d.overrides)) if (isObject(v)) overrides[k] = v;
  const goals = (Array.isArray(d.goals) ? d.goals : []).flatMap((g): Goal[] => (isObject(g) && str(g.id) !== '' ? [{ id: str(g.id), title: str(g.title) || str(g.id), condition: readCondition(g.condition) }] : []));
  /*
    2026-11-05 (Prompt 23, D4) — EIN SCHRITT „review": ohne eigene Ziele bekommt der Ablauf das Ziel „Przegląd zdany" (sein
    Ergebnis ist 1), und „Powtórz przegląd" springt zu ihm, wenn "review" nichts anderes nennt.
  */
  const reviewNode = graph.nodes.find((n) => n.type === 'review');
  const self = { id, ...(str(d._ref) === '' ? {} : { ref: str(d._ref) }) };
  const rc = reviewNode === undefined ? null : reviewOf(self, reviewNode);
  if (rc !== null && goals.length === 0) goals.push({ id: 'przeglad', title: rc.goal, condition: { type: 'value', value: rc.value, op: 'ge', than: 1 } as Condition });
  const reviewAt = str(d.review).trim() || (reviewNode?.id ?? '');
  /* 2026-12-13 (Geschichten) — ein Ablauf eines Odcinek ist keine Einheit (kein Feld im Krajobraz, kein Pfad eines Turms). */
  const episode = isEpisodeUse(d.use);
  return {
    ...self,
    name: str(d.name).trim() || 'Przebieg',
    look: (LOOK_TYPES as readonly string[]).includes(str(d.look)) ? (d.look as LookType) : 'reading',
    ...(str(d.lookId) === '' ? {} : { lookId: str(d.lookId) }),
    /* 2026-11-04 — ohne gültiges "start": der eine Schritt, zu dem nichts führt (sonst wie bisher der erste). */
    start: graph.nodes.some((n) => n.id === start) ? start : (entryOf(graph) ?? graph.nodes[0]?.id ?? null),
    graph,
    slots: (Array.isArray(d.slots) ? d.slots : []).flatMap((s): Slot[] => (isObject(s) && str(s.id) !== '' ? [{ id: str(s.id), label: str(s.label) || str(s.id), ...(str(s.kind) === '' ? {} : { kind: str(s.kind) }) }] : [])),
    ...(str(d.template) === '' ? {} : { template: str(d.template) }),
    fill,
    overrides,
    goals,
    lines: (Array.isArray(d.lines) ? d.lines : []).flatMap((l): CharacterLine[] => (isObject(l) && str(l.character) !== '' && str(l.of) !== '' ? [{ character: str(l.character), of: str(l.of), condition: readCondition(l.condition), once: l.once !== false }] : [])),
    narrators: (Array.isArray(d.narrators) ? d.narrators : []).flatMap((n): Narrator[] => (isObject(n) && str(n.character) !== '' ? [{ character: str(n.character), condition: readCondition(n.condition) }] : [])).slice(0, 12),
    ...(str(d.presentation).trim() === '' ? {} : { presentation: str(d.presentation).trim().replace(/^#?\/?/, '') }),
    ...(str(d.unit).trim() === '' || episode ? {} : { unit: str(d.unit).trim() }),
    ...(reviewAt === '' ? {} : { review: reviewAt }),
    ...(episode ? { use: 'episode' as const } : ((u) => (u === 'self' || u === 'lesson' ? { use: u } : {}))(readUse(d.use))),
    ...((tr) => (tr === null ? {} : { transition: tr }))(readTransition(d.transition))
  };
}

/** 2026-10-22 (Schritt 12) — wer jetzt erzählt: der erste Erzähler, dessen Bedingung gilt (ohne Bedingung: immer). */
export function narratorNow(flow: Pick<Flow, 'narrators'>, facts: Facts): Narrator | null {
  return flow.narrators.find((n) => holds(n.condition, facts)) ?? null;
}

/**
 * EINE VERWENDUNG AUFGELÖST [G7]: der Graph der Vorlage, die überschriebenen
 * Schritte, und jeder Platzhalter `{"slot": "person"}` in einer Einstellung
 * durch den Eintrag ersetzt, der ihn füllt.
 */
export function resolveFlow(flow: Flow, find: (id: string) => Flow | undefined, depth = 0): Flow {
  if (flow.template === undefined || depth > 4) return flow;
  const base = find(flow.template);
  if (base === undefined) return flow;
  const template = resolveFlow(base, find, depth + 1);
  const fill = (value: unknown): unknown => {
    if (isObject(value) && typeof value.slot === 'string' && Object.keys(value).length === 1) return flow.fill[value.slot] ?? '';
    if (Array.isArray(value)) return value.map(fill);
    if (isObject(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v)]));
    return value;
  };
  const nodes: GraphNode[] = template.graph.nodes.map((n) => {
    const over = flow.overrides[n.id] ?? {};
    /* 2026-10-30 — eine Verwendung, die einen früheren „Najpierw podstawy" überschrieb (`of`, `threshold`): dieselbe Bedingung. */
    const legacy = n.type === 'condition' && ('of' in over || 'threshold' in over) ? readCondition(n.config.condition) : null;
    const merged = legacy !== null && legacy.type === 'knowness' && legacy.rel === undefined
      ? prerequisiteCondition({ ...n.config, of: legacy.of, threshold: legacy.than, ...over })
      : { ...n.config, ...over };
    return { ...n, config: fill(merged) as Record<string, unknown> };
  });
  return { ...template, id: flow.id, name: flow.name || template.name, look: flow.look, ...(flow.lookId === undefined ? {} : { lookId: flow.lookId }), graph: { nodes, edges: template.graph.edges }, fill: flow.fill, overrides: flow.overrides, template: flow.template, narrators: flow.narrators.length > 0 ? flow.narrators : template.narrators,
    /* 2026-11-26 — für wen und wie: die eigenen Angaben der Verwendung gelten vor denen der Vorlage. */
    ...(flow.use === undefined ? {} : { use: flow.use }), ...(flow.transition === undefined ? {} : { transition: flow.transition }) };
}

/* -- Der Spieler -------------------------------------------------------------------------- */

export interface FlowState {
  readonly flow: string;
  readonly step: string | null;
  readonly visited: readonly string[];
  readonly values: Readonly<Record<string, number>>;
  /** Kapitel, die durch sind — je Auswahl-Schritt die Indizes. */
  readonly chapters: Readonly<Record<string, readonly number[]>>;
  /** Wo das laufende Kapitel begann (für „od nowa") und zu welcher Auswahl es gehört. */
  readonly chapter: { readonly hub: string; readonly index: number; readonly start: string } | null;
  /** Wohin ein Unterablauf zurückkehrt. */
  readonly stack: readonly { readonly flow: string; readonly step: string | null; readonly item?: string }[];
  /** Der Eintrag eines „dla każdego"-Durchlaufs. */
  readonly item?: string;
  /** Was „dla każdego" noch vor sich hat. */
  readonly queue?: readonly string[];
  readonly ended: boolean;
  /** Was die Gestalten schon gesagt haben (für „einmal"). */
  readonly said: readonly string[];
  /**
   * 2026-11-20 (adaptive Abläufe) — DIE ANTWORTEN DIESES LAUFS (für „session", „lastAnswer", „streak"), wo jeder Schritt und jede
   * Erzählung ("^<ablauf>") zuletzt betreten wurde (eine Stelle im Log), die Versuche je Frage ("retry") und was nach einer
   * richtigen Antwort übersprungen wird ("onRight.skip"). Nur im Lauf — nie gemerkt.
   */
  readonly log?: readonly SessionAnswer[];
  readonly at?: Readonly<Record<string, number>>;
  readonly tries?: Readonly<Record<string, number>>;
  readonly skipped?: readonly string[];
  /**
   * 2026-12-13 (Geschichten, S18) — GEGANGENE WEGE EINER WAHL "once": je Ablauf und Wahl-Schritt die Indizes der genommenen
   * Möglichkeiten. Kommt der Lernende zurück, stehen sie gesperrt da („już sprawdzone", `takenOptions`). Gemerkt in der Stelle
   * (`FlowPosition.took`), ein Neubeginn leert es.
   */
  readonly took?: Readonly<Record<string, Readonly<Record<string, readonly number[]>>>>;
}

/**
 * 2026-12-13 (S18) — GILT „EINMAL" FÜR DIESE WAHL? `"once": true|false` am Schritt; ohne: in einem Ablauf eines Odcinek ja (ein
 * gegangener Weg ist vorbei), sonst nein (gewöhnliche Abläufe wie bisher: jede Möglichkeit bleibt wählbar).
 */
export const choiceOnce = (flow: Pick<Flow, 'use'>, node: Pick<GraphNode, 'type' | 'config'>): boolean =>
  node.type === 'choice' && (node.config.once === true || (node.config.once !== false && flow.use === 'episode'));

/** Die genommenen Möglichkeiten (`o<i>`) einer Wahl in diesem Stand — wie gemerkt, ohne Rücksicht auf „einmal". */
export const tookAt = (state: Pick<FlowState, 'took'>, flow: string, step: string): Set<string> =>
  new Set((state.took?.[flow]?.[step] ?? []).map((i) => `o${i}`));

/**
 * 2026-12-13 (S18) — WELCHE MÖGLICHKEITEN DIESER WAHL GESPERRT SIND, weil der Lernende sie schon ging ("once"). `open`: die
 * Möglichkeiten, die sonst wählbar wären (Bedingung, Modus). Sind sie ALLE gegangen (ein Kreis, ein Fehler des Autors), ist keine
 * gesperrt — eine Wahl wird nie zur Sackgasse.
 */
export function takenOptions(flow: Pick<Flow, 'id' | 'use'>, node: Pick<GraphNode, 'id' | 'type' | 'config'>, state: Pick<FlowState, 'took'>, open: Iterable<string>): Set<string> {
  if (!choiceOnce(flow, node)) return new Set();
  const took = tookAt(state, flow.id, node.id);
  const list = [...open];
  if (list.length === 0 || list.every((x) => took.has(x))) return new Set();
  return took;
}

/** 2026-12-13 (S18) — die genommenen Möglichkeiten eines Ablaufs für die Stelle (`<schritt>:<index>`). */
export const tookKept = (state: Pick<FlowState, 'took'>, flow: string): string[] =>
  Object.entries(state.took?.[flow] ?? {}).flatMap(([step, list]) => list.map((i) => `${step}:${i}`));

/** … und zurück in den Stand (`FlowState.took` eines Ablaufs). */
export function tookOf(kept: readonly string[] | undefined): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const one of kept ?? []) {
    const at = one.lastIndexOf(':');
    const i = Number(one.slice(at + 1));
    if (at <= 0 || !Number.isInteger(i) || i < 0) continue;
    const list = (out[one.slice(0, at)] ??= []);
    if (!list.includes(i)) list.push(i);
  }
  return out;
}

/** 2026-11-20 — was die Bedingungen des Laufs über einen Stand wissen. */
export function sessionOf(state: Pick<FlowState, 'log' | 'at' | 'flow'>): SessionFacts {
  const log = state.log ?? [];
  return {
    log,
    from: (since) => (since === 'unit' ? 0 : since === 'flowStart' ? state.at?.[`^${state.flow}`] ?? 0 : state.at?.[since] ?? log.length)
  };
}

export interface PlayContext {
  readonly facts: (state: FlowState) => Facts;
  readonly flows: (id: string) => Flow | undefined;
  readonly members: (collectionOrKind: string) => readonly string[];
  readonly limits?: (value: string) => ValueLimit;
  /** In stories the learner answers every question on the chosen branch, even on a replay. */
  readonly askAllQuestions?: boolean;
  /**
   * 2026-11-04 (Prompt 10) — DIE REGEL DES SPIELERS: eine Frage, die der Lernende schon kann, wird still übersprungen —
   * über ihren Ausgang „dobrze", ohne Antwort und ohne den Plan der Karte zu ändern (`flowAsk.ts`).
   */
  readonly skip?: (node: GraphNode, state: FlowState) => boolean;
  /**
   * 2026-11-22 (I4) — der Wert "use" eines Eintrags (aus seinen Daten): welcher Modus seine Folie oder Frage spielt (`modes.ts`).
   * Der Modus selbst steht in den Fakten (`facts.mode`, Vorgabe `self`).
   */
  readonly useOf?: UseOf;
}

export function startFlow(flow: Flow, values: Readonly<Record<string, number>> = {}, at?: string | null): FlowState {
  const step = at !== undefined && at !== null && flow.graph.nodes.some((n) => n.id === at) ? at : flow.start;
  return { flow: flow.id, step, visited: step === null ? [] : [step], values, chapters: {}, chapter: null, stack: [], ended: step === null, said: [], at: { [`^${flow.id}`]: 0, ...(step === null ? {} : { [step]: 0 }) } };
}

/** 2026-11-20 — eine Erzählung beginnt (für „flowStart"): ab hier zählt sie die Antworten. */
const begun = (state: FlowState, flow: string): FlowState => ({ ...state, at: { ...state.at, [`^${flow}`]: state.log?.length ?? 0 } });

const nodeOf = (flow: Flow, id: string | null): GraphNode | undefined => (id === null ? undefined : flow.graph.nodes.find((n) => n.id === id));

/** Wohin ein Ausgang führt — `null`: nirgends (der Ablauf endet dort). */
export function follow(flow: Flow, from: string, exit: string): string | null {
  return flow.graph.edges.find((e) => e.from === from && e.out === exit)?.to ?? null;
}

const actionsOf = (raw: unknown): Action[] => (Array.isArray(raw) ? raw.map(readAction).filter((a): a is Action => a !== null) : []);

/** Den Schritt betreten — und, was von selbst weitergeht (Bedingung, Werte, Voraussetzung), gleich weitergehen. */
function enter(flow: Flow, state: FlowState, to: string | null, ctx: PlayContext, guard = 0): FlowState {
  if (guard > 600) return { ...state, step: to, ended: to === null };
  if (to === null) return leave(state, ctx, guard);
  const node = nodeOf(flow, to);
  if (node === undefined) return leave(state, ctx, guard);
  const visited = state.visited.includes(to) ? state.visited : [...state.visited, to];
  const here: FlowState = { ...state, step: to, visited, at: { ...state.at, [to]: state.log?.length ?? 0 } };
  const facts = ctx.facts(here);
  const c = node.config;

  /*
    2026-11-22 (I4) — WAS DER MODUS NICHT SPIELT (`"use": "lesson"` allein, `"self"` in einer Stunde — am Schritt oder an seinem
    Eintrag): übersprungen wie mit skipWhen — über „dalej", eine Frage über „dobrze", ein Abstecher über „skip" (sonst „done").
  */
  if (modeSkips(node, facts.mode ?? 'self', ctx.useOf)) {
    const next = skipExitsOf(node).map((x) => follow(flow, to, x)).find((x) => x !== null) ?? null;
    return enter(flow, here, next, ctx, guard + 1);
  }

  const keepQuestion = (node.type === 'question' || (node.type === 'scene' && c.question === true))
    && (ctx.askAllQuestions === true || flow.use === 'episode' || flow.unit !== undefined);
  /* 2026-11-20 — nach einer richtigen Antwort übersprungen ("onRight.skip": der Schritt oder der Eintrag, den er zeigt). */
  if (!keepQuestion && (here.skipped?.length ?? 0) > 0 && (here.skipped!.includes(to) || (typeof c.of === 'string' && here.skipped!.includes(c.of)))) {
    if (SKIPPABLE.has(node.type)) return enter(flow, here, follow(flow, to, 'next'), ctx, guard + 1);
    if (node.type === 'question') return enter(flow, here, follow(flow, to, 'right'), ctx, guard + 1);
  }
  /* Ein zweiter Versuch (retry) wird nie still übersprungen. */
  if (!keepQuestion && node.type === 'question' && (here.tries?.[to] ?? 0) === 0 && ctx.skip?.(node, here) === true) return enter(flow, here, follow(flow, to, 'right'), ctx, guard + 1);
  /*
    2026-11-10 (Eigentümer: „kein leerer Entscheidungsfolie") — EIN SCHRITT, DER SICH ERÜBRIGT:
      skipWhen  eine Bedingung an einem Schritt mit nur einem Ausgang „dalej" (show, opening, line, scene ohne Frage): gilt sie, geht
                es gleich weiter (wer es weiss, wer es kürzlich wiederholt hat, wer an einem Wert steht …)
      Wahl      bleibt von den Möglichkeiten genau EINE übrig (die anderen tragen eine Bedingung, die nicht gilt), wählt sie sich selbst;
                `"hold": true` hält die Wahl trotzdem an
  */
  if (SKIPPABLE.has(node.type) && !(node.type === 'scene' && c.question === true) && skips(c.skipWhen, facts)) {
    return enter(flow, here, follow(flow, to, 'next'), ctx, guard + 1);
  }
  /*
    2026-11-11 — eine Wahl mit eigener Folie ("of") wird immer gelesen: sie wählt nie selbst (wie "hold": true).
    2026-11-22 (I4) — AUSSER DER MODUS ENTSCHEIDET: bleibt im Modus genau ein Zweig (die anderen beginnen mit einem Schritt, den
    der Modus nicht spielt, oder ihre Bedingung „mode" gilt nicht), nimmt die App ihn — auch mit "hold" oder "of".
  */
  if (node.type === 'choice') {
    const open = openOptions(flow, node, facts, ctx);
    if (open.length === 1) {
      const anyMode = new Set(PLAY_MODES.flatMap((m) => openOptions(flow, node, { ...facts, mode: m }, ctx).map((o) => o.exit)));
      if (anyMode.size > 1 || (c.hold !== true && str(c.of) === '')) return takeOption(flow, here, node, open[0].exit, ctx, guard + 1);
    }
  }
  switch (node.type) {
    case 'condition': {
      const ok = holds(readCondition(c.condition), facts);
      return enter(flow, here, follow(flow, to, ok ? 'yes' : 'no'), ctx, guard + 1);
    }
    /* 2026-12-26 (the owner: "old steps import and are passed over") — the former placement test asks nothing any more: the learner goes
       on at once, also from a place kept on it (`startRun` enters it here). Its own slide spoke of the test: it is passed over too. */
    case 'explore':
      return enter(flow, here, skipExitsOf(node).map((x) => follow(flow, to, x)).find((x) => x !== null) ?? null, ctx, guard + 1);
    case 'set': {
      const done = apply(actionsOf(c.actions), here.values, ctx.limits);
      const next = done.go !== null && nodeOf(flow, done.go) !== undefined ? done.go : follow(flow, to, 'next');
      return enter(flow, { ...here, values: done.values }, next, ctx, guard + 1);
    }
    case 'expand': {
      /* Wer es kann, sieht die Erklärung nicht. */
      if (facts.knowness(str(c.of)) >= num(c.threshold, 1)) return enter(flow, here, follow(flow, to, 'next'), ctx, guard + 1);
      return here;
    }
    case 'chapterEnd': {
      if (here.chapter === null) return enter(flow, here, follow(flow, to, 'next'), ctx, guard + 1);
      const hub = here.chapter.hub;
      const done = [...new Set([...(here.chapters[hub] ?? []), here.chapter.index])];
      return enter(flow, { ...here, chapters: { ...here.chapters, [hub]: done }, chapter: null }, hub, ctx, guard + 1);
    }
    case 'restart':
      return here.chapter === null ? here : enter(flow, here, here.chapter.start, ctx, guard + 1);
    case 'chapters': {
      const all = Array.isArray(c.chapters) ? c.chapters.length : 0;
      const done = here.chapters[to] ?? [];
      /* 2026-11-22 (I4) — Kapitel, die der Modus nicht spielt, zählen nicht; bleibt keines: „gotowe"; bleibt durch den Modus eines: es beginnt. */
      const left = Array.from({ length: all }, (_x, i) => i).filter((i) => !done.includes(i));
      const fit = left.filter((i) => branchFitsMode(flow, node, `c${i}`, facts.mode ?? 'self', ctx));
      if (all > 0 && fit.length === 0) return enter(flow, here, follow(flow, to, 'done'), ctx, guard + 1);
      if (fit.length === 1 && left.length > 1) {
        const first = follow(flow, to, `c${fit[0]}`);
        if (first !== null) return enter(flow, { ...here, chapter: { hub: to, index: fit[0], start: first } }, first, ctx, guard + 1);
      }
      return here;
    }
    case 'subflow':
    case 'each':
    case 'handoff':
    case 'detour':
      return here;
    case 'return':
    case 'end':
      return leave(here, ctx, guard, node.type === 'end');
    default:
      return here;
  }
}

/** Aus dem Ablauf heraus: zurück in den, der ihn aufrief — sonst ist es zu Ende. */
function leave(state: FlowState, ctx: PlayContext, guard: number, hard = false): FlowState {
  if (hard || state.stack.length === 0) return { ...state, ended: true };
  const back = state.stack[state.stack.length - 1];
  const parent = ctx.flows(back.flow);
  const rest = state.stack.slice(0, -1);
  if (parent === undefined || back.step === null) return { ...state, stack: rest, ended: true };
  /* Ein „dla każdego" mit weiteren Einträgen: noch einmal hinein. */
  if (state.queue !== undefined && state.queue.length > 0) {
    const inner = ctx.flows(state.flow);
    if (inner !== undefined) {
      const [item, ...queue] = state.queue;
      return enter(inner, { ...state, item, queue, step: inner.start }, inner.start, ctx, guard + 1);
    }
  }
  const resumed: FlowState = { ...state, flow: back.flow, stack: rest, item: back.item, queue: undefined, chapter: null };
  return enter(parent, resumed, follow(parent, back.step, exitAfter(parent, back.step)), ctx, guard + 1);
}

/** 2026-11-04 (Prompt 13) — über welchen Ausgang es nach einer gerufenen Erzählung weitergeht: ein Abstecher „done", sonst „dalej". */
export const exitAfter = (flow: Flow, step: string): string => (nodeOf(flow, step)?.type === 'detour' ? 'done' : 'next');

/** 2026-11-04 (Prompt 13) — so tief dürfen Abstecher ineinander gehen (ein Abstecher in einem Abstecher in einem Abstecher). */
export const DETOUR_DEPTH = 3;

/** 2026-11-04 (Prompt 13) — wie viele Abstecher gerade offen sind (Rahmen des Stapels, die an einem „detour" warten). */
function detourDepth(state: Pick<FlowState, 'stack'>, flows: (id: string) => Flow | undefined): number {
  return state.stack.filter((x) => { const f = flows(x.flow); return x.step !== null && f !== undefined && nodeOf(f, x.step)?.type === 'detour'; }).length;
}

/**
 * 2026-11-04 (Prompt 13) — DARF DIESER ABSTECHER HINEIN? Nicht in eine Erzählung, die schon läuft oder ihn ruft (ein Kreis
 * A → B → A), und nicht tiefer als `DETOUR_DEPTH`. `null`: ja; sonst warum nicht.
 */
export function detourRefused(state: Pick<FlowState, 'flow' | 'stack'>, target: string, flows: (id: string) => Flow | undefined): 'cycle' | 'deep' | null {
  if (target === state.flow || state.stack.some((x) => x.flow === target)) return 'cycle';
  return detourDepth(state, flows) >= DETOUR_DEPTH ? 'deep' : null;
}

/**
 * WEITER — vom aktuellen Schritt über einen Ausgang (`right`, `o2`, `c1`, …;
 * ohne: `next`). Die Wahl eines Kapitels merkt sich, wo es begann.
 */
export function advance(flow: Flow, state: FlowState, exit: string | undefined, ctx: PlayContext): FlowState {
  if (state.ended || state.step === null) return state;
  const node = nodeOf(flow, state.step);
  if (node === undefined) return { ...state, ended: true };
  const c = node.config;

  if (node.type === 'subflow' || node.type === 'handoff' || node.type === 'each') {
    const inner = ctx.flows(str(c.flow));
    if (inner === undefined) return enter(flow, state, follow(flow, node.id, 'next'), ctx);
    if (node.type === 'handoff') return enter(inner, begun({ ...state, flow: inner.id, stack: [], chapter: null }, inner.id), inner.start, ctx);
    const items = node.type === 'each' ? ctx.members(str(c.collection) || str(c.kind)) : [];
    if (node.type === 'each' && items.length === 0) return enter(flow, state, follow(flow, node.id, 'next'), ctx);
    const [item, ...queue] = items;
    return enter(inner, begun({
      ...state, flow: inner.id, chapter: null,
      stack: [...state.stack, { flow: flow.id, step: node.id, ...(state.item === undefined ? {} : { item: state.item }) }],
      ...(node.type === 'each' ? { item, queue } : {})
    }, inner.id), inner.start, ctx);
  }

  /*
    2026-11-04 (Prompt 13) — EIN ABSTECHER: „enter" (oder kein Ausgang) geht hinein — die andere Erzählung von ihrem Anfang
    (der Spieler setzt danach ihre gemerkte Stelle); „done" / „skip" gehen weiter wie andere Ausgänge. Kreis oder zu tief: er
    bleibt stehen.
  */
  if (node.type === 'detour' && (exit === undefined || exit === 'enter')) {
    const inner = ctx.flows(str(c.flow));
    if (inner === undefined || detourRefused(state, inner.id, ctx.flows) !== null) return state;
    return enter(inner, begun({
      ...state, flow: inner.id, chapter: null, item: undefined, queue: undefined,
      stack: [...state.stack, { flow: flow.id, step: node.id, ...(state.item === undefined ? {} : { item: state.item }) }]
    }, inner.id), inner.start, ctx);
  }

  /* 2026-11-05 (Prompt 23, D4) — ein Przegląd: das Ergebnis (1 zdany, 0 nie) in seiner Wartość, dann weiter über „passed"/„notyet". */
  if (node.type === 'review' && (exit === 'passed' || exit === 'notyet')) {
    const rc = reviewOf(flow, node)!;
    return enter(flow, { ...state, values: { ...state.values, [rc.value]: exit === 'passed' ? 1 : 0 } }, follow(flow, node.id, exit), ctx);
  }
  const out = exit ?? 'next';
  const to = follow(flow, node.id, out);
  if (node.type === 'chapters' && /^c\d+$/.test(out)) {
    const index = Number(out.slice(1));
    return enter(flow, { ...state, chapter: to === null ? null : { hub: node.id, index, start: to } }, to, ctx);
  }
  if (node.type === 'choice' && /^o\d+$/.test(out)) return takeOption(flow, state, node, out, ctx);
  return enter(flow, state, to, ctx);
}

/** 2026-11-20 — wohin eine Antwort auf den laufenden Schritt „question" führen würde (ohne etwas zu ändern). */
export function previewAnswer(flow: Flow, state: FlowState, input: AnswerInput): AnswerDecision | null {
  const node = state.step === null ? undefined : nodeOf(flow, state.step);
  if (node === undefined || node.type !== 'question') return null;
  return decideAnswer(node, input, state.tries?.[node.id] ?? 0, (exit) => follow(flow, node.id, exit) !== null);
}

/**
 * 2026-11-20 (adaptive Abläufe) — EINE ANTWORT AUF DEN SCHRITT „question": ins Log des Laufs, dann über den Ausgang, den sie
 * wählt (`decideAnswer`: pick · right/rightOnRetry · partial · wrong:<tag> · wrong) — oder, solange Versuche übrig sind
 * ("retry"), zu den Folien vor dem nächsten Versuch (ohne Folien: dieselbe Frage gleich noch einmal). Ohne adaptive
 * Einstellungen genau wie `advance(…, 'right' | 'wrong')`.
 */
export function answerStep(flow: Flow, state: FlowState, input: AnswerInput, ctx: PlayContext): FlowState {
  const node = state.step === null || state.ended ? undefined : nodeOf(flow, state.step);
  const d = previewAnswer(flow, state, input);
  if (node === undefined || d === null) return advance(flow, state, (input.correct ?? input.score >= 0.999) ? 'right' : 'wrong', ctx);
  const entry: SessionAnswer = {
    flow: flow.id, step: node.id, score: Math.max(0, Math.min(1, input.score)), correct: d.correct, partial: d.partial,
    tags: [...(input.tags ?? [])], hints: input.hints ?? 0, ms: input.ms ?? 0, attempt: d.attempt
  };
  const logged: FlowState = { ...state, log: [...(state.log ?? []), entry].slice(-500) };
  if (d.exit === null) return enter(flow, { ...logged, tries: { ...state.tries, [node.id]: d.attempt + 1 } }, d.retryTo, ctx);
  const tries = { ...state.tries };
  delete tries[node.id];
  const skip = d.correct ? adaptiveOf(node.config).onRight?.skip ?? [] : [];
  const next: FlowState = { ...logged, tries, ...(skip.length === 0 ? {} : { skipped: [...new Set([...(state.skipped ?? []), ...skip])] }) };
  return enter(flow, next, follow(flow, node.id, d.exit), ctx);
}

/** Gilt `skipWhen`? Eine unlesbare Bedingung gilt nie (eine fehlende gälte immer — und überspränge jeden Schritt). */
const skips = (raw: unknown, facts: Facts): boolean => { const cond = raw === undefined ? null : readCondition(raw); return cond !== null && holds(cond, facts); };

/** Schritte mit einem Ausgang „dalej", die `skipWhen` tragen dürfen. */
const SKIPPABLE: ReadonlySet<string> = new Set(['show', 'opening', 'line', 'scene']);

/** Eine Möglichkeit einer Wahl nehmen (mit ihren Aktionen) — von Hand oder von selbst. */
function takeOption(flow: Flow, state: FlowState, node: GraphNode, exit: string, ctx: PlayContext, guard = 0): FlowState {
  const option = (Array.isArray(node.config.options) ? node.config.options : [])[Number(exit.slice(1))];
  const done = apply(isObject(option) ? actionsOf(option.actions) : [], state.values, ctx.limits);
  const to = follow(flow, node.id, exit);
  /*
    2026-12-13 (S18) — eine Wahl "once" merkt den gegangenen Weg. Waren schon alle wählbaren gegangen (alle wieder offen), beginnt
    die Liste neu: so steht beim nächsten Wiederkommen wieder gesperrt, was eben gegangen wurde.
  */
  let took = state.took;
  if (choiceOnce(flow, node)) {
    const index = Number(exit.slice(1));
    const had = state.took?.[flow.id]?.[node.id] ?? [];
    const open = openOptions(flow, node, ctx.facts(state), ctx).map((o) => o.exit);
    const reset = open.length > 0 && open.every((x) => had.includes(Number(x.slice(1))));
    const list = reset ? [index] : had.includes(index) ? had : [...had, index];
    took = { ...state.took, [flow.id]: { ...state.took?.[flow.id], [node.id]: list } };
  }
  return enter(flow, { ...state, values: done.values, ...(took === undefined ? {} : { took }) }, done.go ?? to, ctx, guard);
}

/**
 * 2026-11-22 (I4) — PASST EIN ZWEIG (`o<i>`, `c<i>`) ZUM MODUS? Sein erster Schritt wird im Modus gespielt, und seine Bedingung
 * kann im Modus gelten (`modes.ts`).
 */
export function branchFitsMode(flow: Flow, node: GraphNode, exit: string, mode: PlayMode, ctx: Pick<PlayContext, 'useOf'>): boolean {
  const first = nodeOf(flow, follow(flow, node.id, exit));
  return branchFits(node, exit, first, mode, ctx.useOf);
}

/**
 * 2026-11-22 (I4) — DIE ZWEIGE EINER WAHL, DIE DER MODUS SPIELT (die übrigen sieht niemand). Passt keiner, gelten alle — eine Wahl
 * bleibt nie ohne Weg.
 */
export function modeOptions(flow: Flow, node: GraphNode, mode: PlayMode, ctx: Pick<PlayContext, 'useOf'>): ReadonlySet<string> {
  const list = Array.isArray(node.config.options) ? node.config.options : [];
  const exits = list.map((_o, i) => `o${i}`);
  const fit = exits.filter((x) => branchFitsMode(flow, node, x, mode, ctx));
  return new Set(fit.length === 0 ? exits : fit);
}

/** Die Möglichkeiten, die jetzt gelten UND die der Modus spielt (`optionsOf` und `modeOptions`). */
export function openOptions(flow: Flow, node: GraphNode, facts: Facts, ctx: Pick<PlayContext, 'useOf'>): { exit: string; label: string }[] {
  const fits = modeOptions(flow, node, facts.mode ?? 'self', ctx);
  return optionsOf(node, facts).filter((o) => fits.has(o.exit));
}

/** Die Kapitel einer Auswahl, die noch fehlen UND die der Modus spielt [F32, I4]. */
export function chaptersLeftIn(flow: Flow, node: GraphNode, state: FlowState, mode: PlayMode, ctx: Pick<PlayContext, 'useOf'>): { exit: string; title: string }[] {
  return chaptersLeft(node, state).filter((ch) => branchFitsMode(flow, node, ch.exit, mode, ctx));
}

/** Die Möglichkeiten einer Wahl, die gerade gelten (eine Möglichkeit darf eine Bedingung tragen). */
export function optionsOf(node: GraphNode, facts: Facts): { exit: string; label: string }[] {
  const list = Array.isArray(node.config.options) ? node.config.options : [];
  return list.flatMap((o, i) => {
    const label = str(isObject(o) ? o.label : o) || t('cogitaEditFlow.exit.option', { n: i + 1 });
    const condition = isObject(o) ? readCondition(o.condition) : null;
    return holds(condition, facts) ? [{ exit: `o${i}`, label }] : [];
  });
}

/** Die Kapitel einer Auswahl, die noch fehlen [F32]. */
export function chaptersLeft(node: GraphNode, state: FlowState): { exit: string; title: string }[] {
  const done = new Set(state.chapters[node.id] ?? []);
  return (Array.isArray(node.config.chapters) ? node.config.chapters : [])
    .map((c, i) => ({ exit: `c${i}`, title: str(isObject(c) ? c.title : c) || t('cogitaEditFlow.chapterN', { n: i + 1 }), i }))
    .filter((c) => !done.has(c.i))
    .map(({ exit, title }) => ({ exit, title }));
}

/** Welche Zeilen der Gestalten jetzt fallen — und noch nicht gefallen sind (bei „einmal"). */
export function linesNow(flow: Flow, state: FlowState, facts: Facts): CharacterLine[] {
  return flow.lines.filter((l) => !(l.once && state.said.includes(`${l.character}:${l.of}`)) && holds(l.condition, facts));
}

export const markSaid = (state: FlowState, lines: readonly CharacterLine[]): FlowState =>
  lines.length === 0 ? state : { ...state, said: [...new Set([...state.said, ...lines.map((l) => `${l.character}:${l.of}`)])] };

/** Welche Ziele erreicht sind [H6]. */
export const goalsReached = (flow: Flow, facts: Facts): string[] => flow.goals.filter((g) => g.condition !== null && holds(g.condition, facts)).map((g) => g.id);

/**
 * Was Abläufe über Abhängigkeiten nahelegen [E5]: eine Voraussetzung, deren
 * Erklärung zu einem Eintrag führt — der Autor bestätigt sie oder nicht.
 */
export function proposedDependencies(flow: Flow): { parent: string; child: string }[] {
  const out: { parent: string; child: string }[] = [];
  for (const n of flow.graph.nodes) {
    /* 2026-10-30 — ein „Warunek", der fragt, ob man einen Eintrag kennt (wie der frühere „Najpierw podstawy"). */
    const c = n.type === 'condition' ? readCondition(n.config.condition) : null;
    if (c === null || c.type !== 'knowness' || c.rel !== undefined) continue;
    const parent = c.of ?? '';
    const next = follow(flow, n.id, 'yes');
    const child = next === null ? '' : str(nodeOf(flow, next)?.config.of);
    if (parent !== '' && child !== '' && parent !== child) out.push({ parent, child });
  }
  return out;
}

/**
 * 2026-11-12 — DIE EINSTUFUNG ("explore") HAT EINEN AUSGANG: "done". Ein Übergang aus Inhalten, die (vor der Korrektur der
 * Prüfung) "next" verbanden: steht nur "next" da, gilt es als "done"; stehen beide da, bleibt "next" ein zweiter Weg zum
 * selben Ziel (keine Warnung).
 */
function exploreDone(graph: Graph): Graph {
  const lone = new Set(graph.nodes.filter((n) => n.type === 'explore'
    && !graph.edges.some((e) => e.from === n.id && e.out === 'done') && graph.edges.some((e) => e.from === n.id && e.out === 'next')).map((n) => n.id));
  if (lone.size === 0) return graph;
  return { nodes: graph.nodes, edges: graph.edges.map((e) => (lone.has(e.from) && e.out === 'next' ? { ...e, out: 'done' } : e)) };
}

/** Der frühere Schritt „Najpierw podstawy" als die Bedingung, die er war: wer `of` kennt (ab `threshold`, sonst 1). */
const prerequisiteCondition = (config: Readonly<Record<string, unknown>>): Record<string, unknown> => {
  const { of, threshold, ...rest } = config;
  return { ...rest, condition: { type: 'knowness', of: of ?? '', op: 'ge', than: num(threshold, 1) } };
};

/**
 * 2026-10-30 — DER SCHRITT „Najpierw podstawy" (`prerequisite`) IST EINE BEDINGUNG der einen Logik: „wer `of` kennt"
 * ist ein „Warunek" mit „Znajomość". Ein alter Schritt wird beim Lesen zu ihm — Kennung und Platz bleiben, die
 * Ausgänge heissen nun „tak" (vorher „zna") und „nie" (vorher „wyjaśnij").
 */
export function migratePrerequisites(graph: Graph): Graph {
  const old = new Set(graph.nodes.filter((n) => n.type === 'prerequisite').map((n) => n.id));
  if (old.size === 0) return graph;
  return {
    nodes: graph.nodes.map((n) => (old.has(n.id) ? { ...n, type: 'condition', config: prerequisiteCondition(n.config) } : n)),
    edges: graph.edges.map((e) => (!old.has(e.from) ? e : e.out === 'known' ? { ...e, out: 'yes' } : e.out === 'explain' ? { ...e, out: 'no' } : e))
  };
}

/**
 * 2026-12-28 — THE LINE OVER THE OPTIONS OF A CHOICE ("ask"): the author's own words where the learner answers rather than chooses a road
 * (a conversation); `false` — no line; `undefined` — the app's own („Wybierz drogę (1 z 3):"). What waits behind an option ("1 slajd do
 * przeczytania") is left out with `"hideWork": true`.
 */
export function choiceAsk(config: Readonly<Record<string, unknown>>): string | false | undefined {
  if (config.ask === false) return false;
  return typeof config.ask === 'string' && config.ask.trim() !== '' ? config.ask.trim() : undefined;
}
