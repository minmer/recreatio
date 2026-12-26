/**
 * COGITA — EINE WIEDERHOLUNG LAUFEN LASSEN (COGITA.md §6, §7).
 *
 * Der Graph der Wiederholung wählt die Karten und den Weg (zufällig, einmal
 * alle, Stufen, nach der Kenntnis); der Lauf fragt sie nacheinander, hält jede
 * Antwort fest (versiegelt, an den Speicherbereich) und sagt am Ende, wann
 * die nächste fällig ist. Ohne Netz läuft er aus der Abschrift des Geräts.
 */

import { RunClosing, type Closing } from './RunClosing';
import { baseLang, words } from './lang';
import { LangScope, tFor, useT, type T } from '../core/i18n';
import { Fragment, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { useCardsAhead } from './ahead';
import { answerText, CardFace, givenText, storedGiven } from './CardFace';
import type { Card } from './cardBasics';
import { answerEvidence, redrawCard } from './cards';
import type { Outcome } from './check';
import { TopicIntro } from './EntityReading';
import { readGraph } from './graph';
import { learnerFlows } from './flowFacts';
import { type Dependency } from './knowness';
import { spacingFor } from './spacing';
import { reviewScopeFor } from './worldmap/wmReview';
import { reviewable, type ReviewScope } from './worldmap/wmState';
import { renamer, sendReport, type Learner } from './learn';
import { answerIndex } from './measures';
import { later } from '../ui/later';
import { Loading } from '../ui/Loading';
import { NextQuestion, Swap, useFirstQuestion } from '../ui/swap';
import { toBase64Url } from '../core/crypto';
import { answersFor, keepOffline, needsFiles, offlineList, type OfflineRevision } from './offline';
import { AWAY_HERE } from '../core/away';
import { keepsKey, type Who } from '../core/session';
import { toast } from '../ui/dialogs';
import { impliedOfBase, namedBasics } from './implied';
import { answer, emptyReason, lessonProgress, levelsOf, planOf, practicePlan, progress, readPlan, skip, skippedIn, start, waiting, whyDetail, whyText, type EmptyReason, type Plan, type Session } from './revision';
import { cardsAbout } from './prerequisites';
import { conditionText } from './logic';
import type { CogitaLibrary } from './store';
import { Bar, CogitaContext, entityNameTex } from './ui';
import { TexText } from '../ui/tex/Tex';
import { DailyGoal } from './DailyGoal';
import { LessonSummary, MissedCards } from './LessonEnd';
import { EMPTY_LOG, logAnswer, logSummary, logTick, nextLesson, type Missed, type RunLog } from './lessons';
import { DEFAULT_REWARDS, type RewardRules } from './rewards';
import { RewardBoard, RewardHud, RewardIcon } from './RewardViews';
import { freshlyKnown } from './knownNow';
import { motionWords } from './motionWords';
import { celebrateKnown } from './rewardBus';
import { SessionSummary } from './SessionSummary';
import { SelfCheckSummary } from './SelfCheckSummary';
import { selfCheckWords } from './selfCheckWords';
import { ReadingList } from './ReadingList';
import { CalcKeeper } from './calc/calcHost';
import { benchWho } from './InteractiveAnswer';
import type { ReadAnswer } from './toReadList';

/* 2026-10-31 — die Statystyki am Ende einer Powtórka: erst geladen, wenn man sie aufklappt. */
const RunStats = later(() => import('./KnowCharts').then((m) => m.KnowledgeStats));
/* 2026-11-01 — nach jeder Antwort: wie sich die Kenntnis DIESER Karte entwickelt hat (dieselbe Datei, erst nach der ersten Antwort geladen). */
const CardHistory = later(() => import('./KnowCharts').then((m) => m.CardHistoryChart));
/** 2026-12-19 — why a run asked nothing although cards wait (`emptyReason`). */
const EMPTY_TITLE: Readonly<Record<EmptyReason, (t: T) => string>> = {
  notReviewable: (t) => t('cogitaLearnRun.run.empty.notReviewable'),
  implied: (t) => t('cogitaLearnRun.run.empty.implied'),
  waiting: (t) => t('cogitaLearnRun.run.empty.waiting'),
  skipped: (t) => t('cogitaLearnRun.run.empty.skipped')
};

export interface RunSource {
  /** Aus der Bibliothek: die Wiederholung (ihr Graph wählt). */
  readonly revisionId?: string;
  /** Schon gewählt (eine öffentliche Wiederholung, die Abschrift ohne Netz). */
  readonly plan?: Plan;
  readonly cards?: readonly Card[];
  readonly deps?: readonly Dependency[];
  readonly title?: string;
  /**
   * 2026-11-09 (Weltkarte) — eine Wiederholung (fällige Karten, „Najpierw powtórz", Üben eines Feldes): mit Stufen nur Karten
   * eroberter Orte (`reviewable`). Eine Powtórka der Baza (`revisionId`) ist es immer; ein Lauf zum Lernen nie.
   */
  readonly review?: boolean;
  /** Step 3 · 3 — ohne Baza (die Abschrift ohne Netz): was wiederholt werden darf, aus der Abschrift (`offlineSource`). */
  readonly scope?: ReviewScope | null;
}

/** Den Plan einer Wiederholung der Bibliothek rechnen — mit dem Fortschritt dieses Lernenden. */
export async function planFor(lib: CogitaLibrary, revisionId: string, learner: Learner | null, seed: string, now = Date.now()): Promise<{ plan: Plan | null; problems: string[]; cards: Card[] }> {
  const entry = lib.docs('revision').find((e) => e.id === revisionId);
  if (entry === undefined) return { plan: null, problems: [tFor(baseLang(lib))('cogitaLearnRun.run.noRevision')], cards: [] };
  const { cards } = await lib.cards(seed);
  const rename = renamer(lib.merges());
  const fp = new Map(cards.map((c) => [c.key, c.fingerprint]));
  const result = await planOf(readGraph(entry.data.graph), lib.revisionContext(cards, (key) => learner?.marks(key, fp.get(key), rename) ?? [], now, learnerFlows(lib, learner?.progress.positions), spacingFor(lib, learner)));
  const plan = result.plan === null || learner === null ? result.plan : { ...result.plan, cards: result.plan.cards.filter((c) => !learner.progress.suspended.has(c.key)) };
  return { plan, problems: result.problems, cards };
}

type RunProps = Parameters<typeof RevisionRunIn>[0];

/** 2026-11-05 — der Lauf spricht die Sprache der Baza (ohne Baza: die der Anwendung). */
export function RevisionRun(props: RunProps) {
  /* 2026-12-23 (STORY, R10) — the learner's calculator strip stays with the learner in a review run too (as in a story). */
  const ctx = useContext(CogitaContext);
  return (
    <LangScope lang={props.lib === null ? null : baseLang(props.lib)}>
      <CalcKeeper learner={props.learner} who={benchWho(ctx?.who?.accountId ?? ctx?.seat ?? '')}><RevisionRunIn {...props} /></CalcKeeper>
    </LangScope>
  );
}

function RevisionRunIn({ lib, source: outer, learner, onClose, keep = false, via, onAnswer, onOpenRevision, lesson = false, rewards = null, onDone, doneNow = false, closing, backToMap, onTopic, headless = false }: {
  lib: CogitaLibrary | null;
  source: RunSource;
  learner: Learner | null;
  onClose?: () => void;
  /**
   * Die Powtórka ist für die Zeit ohne Netz markiert („Trzymaj na urządzeniach bez internetu") — dann behält das
   * Gerät eine Abschrift, wenn das Konto seinen Schlüssel hier behält (`kept`); sonst sagt der Lauf, warum nicht.
   */
  keep?: boolean;
  /** Wohin die Antworten gehören (eine Sitzung, ein Ablauf) — sonst die Wiederholung. */
  via?: string;
  /** 0109 — jede Antwort auch nach aussen (eine Sitzung im eigenen Tempo zeigt sie dem Gastgeber). */
  onAnswer?: (card: Card, correctness: number, given: unknown) => void;
  /**
   * 2026-11-01 — „Następna lekcja": die Powtórka, die diese nennt (`next`), öffnen — der Baustein einer Seite stellt sich
   * auf sie um, die Nauka geht zu ihrer Adresse. Fehlt es: im Arbeitsbereich zur Adresse der Powtórka, sonst läuft sie
   * hier weiter.
   */
  onOpenRevision?: (revisionId: string, title: string) => void;
  /** 2026-11-01 — den Fortschritt „x z y kart" auch bei Stufen zeigen (das Üben am Ende einer Lektion). */
  lesson?: boolean;
  /**
   * 2026-11-02 — NAGRODY IM LAUF (`rewards.ts`): über den Karten Punkte, Serie und Tagesziel, nach jeder Antwort „+10";
   * am Ende die ganze Tafel. Welche Regel, sagt der Ort (der Baustein, die Ustawienia der Baza); `null`: keine.
   */
  rewards?: RewardRules | null;
  /**
   * 2026-11-03 — DIE FORTSETZUNG: endet der Lauf von selbst (nicht mit „Zakończ"), geht der Aufrufer gleich weiter —
   * der Krajobraz: erst die Wiederholung der Kette, dann direkt das Neue.
   */
  onDone?: () => void;
  /** 2026-11-20 (Eigentümer: „statt der Folie „Koniec" gleich zur Karte") — von selbst zu Ende: sofort `onDone`, ohne die kurze Tafel. */
  doneNow?: boolean;
  /**
   * 2026-11-04 (Prompt 9) — DAS ENDE EINER POWTÓRKA: was der Gastgeber nach ihr anbietet (der Krajobraz: das Thema, das sie
   * verlangt hat, der nächste Schritt zum Ziel, die Karte). Ohne: was diese Powtórka freigeschaltet hat, zum Üben hier.
   */
  closing?: Closing;
  /** 2026-11-05 (Prompt 17) — zurück zur Landschaft (sie spielt dort ab, was sich änderte): „Wróć do mapy” am Ende. */
  backToMap?: () => void;
  /** 2026-11-05 (Prompt 23, C6) — in der Übersicht je Thema: ein Thema zeigen (fehlt es: zum Eintrag). */
  onTopic?: (id: string) => void;
  /** 2026-12-23 (STORY, W4) — in a place of the world: the stage's header carries the name (one header for all), no own title. */
  headless?: boolean;
}) {
  const ctx = useContext(CogitaContext);
  const t = useT();
  /*
   * 2026-11-01 — DIE NÄCHSTE LEKTION AN ORT UND STELLE: ohne `onOpenRevision` und ausserhalb des Arbeitsbereichs (eine
   * Seite, ein Link) läuft sie in diesem Lauf weiter. Kommt von aussen eine andere Quelle, gilt wieder sie.
   */
  const [chain, setChain] = useState<{ readonly revisionId: string; readonly title: string } | null>(null);
  useEffect(() => { setChain(null); }, [outer.revisionId, outer.plan]);
  const source: RunSource = chain === null ? outer : { revisionId: chain.revisionId, title: chain.title, ...(outer.deps === undefined ? {} : { deps: outer.deps }) };
  /* Die Abschrift ohne Netz: was der Aufrufer für seine Powtórka sagt — für eine weitere Lektion, was die Baza sagt. */
  const keepThis = chain === null ? keep : ctx?.who != null && lib !== null && lib.settings().offline.includes(chain.revisionId);
  /* 2026-11-01 — was dieser Lauf über sich weiss (Zeit, erste Antworten, was nicht sass) und das Üben danach. */
  const [log, setLog] = useState<RunLog>(EMPTY_LOG);
  const [practice, setPractice] = useState<{ readonly plan: Plan; readonly title: string } | null>(null);
  const [round, setRound] = useState(0);
  const seed = useMemo(() => `${Date.now().toString(36)}:${round}`, [round]);
  const [state, setState] = useState<{ session: Session; all: readonly Card[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [stats, setStats] = useState({ answered: 0, correct: 0 });
  /* 2026-11-05 (Prompt 17) — gute Antworten hintereinander in diesem Lauf („5 z rzędu”) und wann er begann (das Ende rechnet ab dort). */
  const [inRow, setInRow] = useState(0);
  const startedAt = useRef(Date.now());
  const MW = motionWords(t.lang);
  const [due, setDue] = useState<{ next: number | null; count: number } | null>(null);
  /* Die nächste Stelle des Laufs — erst nach „Dalej", damit das Urteil stehen bleibt. */
  const [pending, setPending] = useState<Session | null>(null);
  const [note, setNote] = useState<string | null>(null);
  /* 2026-11-01 — „Zakończ”: das Ende des Laufs (Zusammenfassung, Statystyki), auch mitten im Stapel. */
  const [stopped, setStopped] = useState(false);
  /* 2026-11-04 (Prompt 9) — „Ćwicz dalej": nach dem Ende weiter, mit dem, was man am schwächsten kann („na zapas"). */
  const [onward, setOnward] = useState(false);
  const [handing, setHanding] = useState(false);
  const askedKeys = useRef(new Set<string>());
  /* 2026-12-19 — this run's own answers (key, time, correctness, hints): the list "Do przeczytania" at the end is built from them. */
  const runAnswers = useRef<ReadAnswer[]>([]);
  const W = words(t.lang);
  const SC = selfCheckWords(t.lang);
  /* 2026-10-31 — die Antwort auf die Karte, die gerade dasteht (für „Zgłoś problem”), und das offene Zgłoszenie. */
  const [last, setLast] = useState<{ readonly outcome: Outcome; readonly given: unknown } | null>(null);
  const [flag, setFlag] = useState<string | null>(null);
  /* 2026-10-31 — die Themen, die dieser Lauf schon vorgestellt hat („Nowy temat” nur vor der ersten Frage). */
  const [introduced, setIntroduced] = useState<ReadonlySet<string>>(new Set());
  /* Gerechnet, wenn die Karte kommt — nach der Antwort hat das Thema Antworten, und die Vorstellung bliebe doch stehen. */
  const intro = useRef<{ at: string; ids: readonly string[] }>({ at: '', ids: [] });
  /* 2026-11-01 — eine Frage mit Parametern: bei jedem Zeigen neue Zahlen (`redrawCard`), gemerkt für dieses Zeigen. */
  const drawn = useRef<{ at: string; card: Card } | null>(null);
  /*
   * 2026-11-03 — AUCH EIN SZABLON MIT ZUFALL (Generator): kommt seine Karte in diesem Lauf wieder, entsteht eine neue
   * Fassung (`lib.redrawn`, asynchron — vor „Dalej” gerechnet); beim ersten Zeigen gilt die des Plans. Je Stelle gemerkt.
   */
  const instances = useRef(new Map<string, Card>());
  /* Je Karte die zuletzt gefragte Fassung (mit ihren Werten). */
  const askedLast = useRef(new Map<string, Card>());
  const shownKeys = useRef(new Set<string>());
  /* Für welche Powtórka die Abschrift schon gemacht ist (eine weitere Lektion im selben Lauf bekommt ihre eigene). */
  const saved = useRef<string | null>(null);
  /*
   * 2026-10-28 — die Abschrift für die Zeit ohne Netz, wie sie abgelegt wurde: am Ende des Laufs (und beim
   * Verlassen) kommt auch hinein, was JETZT beantwortet wurde — sonst finge die erste Runde ohne Netz bei dem an,
   * was vor diesem Lauf galt.
   */
  const keptCopy = useRef<{ copy: OfflineRevision; who: Who } | null>(null);
  /* 2026-11-09 (Weltkarte) — der Bereich der Wiederholungen dieses Laufs (auch für die Erinnerung des Dienstes). */
  const reviewScope = useRef<ReviewScope | null>(null);
  const learnerNow = useRef(learner);
  learnerNow.current = learner;
  const renameNow = useRef<((key: string) => string) | undefined>(undefined);
  const refreshKept = () => {
    const had = keptCopy.current;
    const who = learnerNow.current;
    if (had === null || who === null) return;
    void keepOffline({ ...had.copy, answers: answersFor(had.copy.cards, who.progress.answers.values(), renameNow.current), savedAt: Date.now() }, had.who).catch(() => false);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- liest nur Refs
  useEffect(() => () => refreshKept(), []);
  /* Wie oft jede Karte kam und wie oft falsch — am Ende ohne Namen an die Autoren [Q8]. */
  const tally = useRef(new Map<string, { asked: number; wrong: number }>());
  const rename = useMemo(() => (lib === null ? undefined : renamer(lib.merges())), [lib]);
  renameNow.current = rename;

  /*
   * 2026-10-31 — DER LERNENDE KOMMT OFT NACH DEM LAUF: `useLearner` lädt erst seine Antworten, und eine Powtórka mit
   * eigenem Bereich für Antworten bekommt ihren Lernenden erst beim Öffnen. Bis dahin plante der Lauf ohne den
   * Fortschritt, nahm keine Antwort an — und die Abschrift für die Zeit ohne Netz entstand nie (Nauka bez internetu:
   * „Nic"). Kommt er, bevor etwas beantwortet ist, plant der Lauf neu, mit ihm; war schon geantwortet, bleibt der Lauf,
   * und nur die Abschrift kommt jetzt.
   */
  const [arrived, setArrived] = useState(learner !== null);
  useEffect(() => { if (learner !== null) setArrived(true); }, [learner]);
  const answeredHere = useRef(0);
  const planned = useRef<{ readonly plan: Plan; readonly withLearner: boolean } | null>(null);
  /** Wie es um die Abschrift steht — gesagt am Ende des Laufs (in der App; im Browser hilft sie nur dem offenen Tab). */
  const [kept, setKept] = useState<'saved' | 'no-key' | 'failed' | null>(null);

  /**
   * DIE ABSCHRIFT FÜR DIE ZEIT OHNE NETZ — sobald Plan UND Lernender da sind. 2026-10-27: die Karten ohne Dateien (die
   * öffnen sich nur online), der Schlüssel der Annahme (sonst liest der Kurs die Antworten nie) und was schon
   * beantwortet ist (sonst hielte ein „Filtr znajomości" ohne Netz alles zurück; seine Bedingungen liegen im Plan).
   * 2026-10-28 — und wer lernt (die Person mit ihrem öffentlichen Schlüssel): ohne Netz und ohne offenen
   * Schlüsselbund wird für sie versiegelt.
   */
  const keepCopy = (plan: Plan, made: Learner): void => {
    const keeper = ctx?.who ?? null;
    if (!keepThis || saved.current === (source.revisionId ?? null) || lib === null || source.revisionId === undefined || keeper === null || made.holder.kind !== 'role') return;
    saved.current = source.revisionId;
    if (!keepsKey(keeper)) {
      if (AWAY_HERE) {
        setKept('no-key');
        toast(t('cogitaLearnRun.run.keyNotKept'));
      }
      return;
    }
    const { cards: _cards, ...config } = plan;
    /* 2026-11-09 (Weltkarte) — ohne Netz gibt es keine Baza: was wiederholt werden darf, nimmt die Abschrift gleich mit. */
    const scope = reviewScopeFor(lib, plan.cards, made);
    const cards = plan.cards.filter((c) => !needsFiles(c) && (reviewable(c.key, scope) || made.marks(c.key, c.fingerprint, rename).length === 0));
    const copy: OfflineRevision = {
      libraryId: lib.libraryId, revisionId: source.revisionId, name: source.title ?? t('cogitaLearnRun.run.revision'), plan: config as Record<string, unknown>,
      cards, deps: lib.dependencies(),
      target: made.target === null ? null : { areaId: made.target.areaId, intake: made.target.intake === null ? null : toBase64Url(made.target.intake) },
      holder: { roleId: made.holder.roleId, wrapPublicKey: toBase64Url(made.holder.wrapPublicKey) },
      answers: answersFor(cards, made.progress.answers.values(), rename),
      /* 2026-11-05 (Durchsicht) — die Abstände, die jetzt gelten (ohne Netz rechnete der Lauf sonst mit der Vorgabe). */
      spacing: { ...spacingFor(lib, made), locked: lib.settings().spacing?.locked === true },
      /* Step 3 · 3 — ohne Netz rechnet niemand Orte: was wiederholt werden darf, geht als Liste mit. */
      ...(scope === null ? {} : { reviewable: cards.filter((c) => reviewable(c.key, scope)).map((c) => c.key) }),
      savedAt: Date.now()
    };
    keptCopy.current = { copy, who: keeper };
    const libraryId = lib.libraryId;
    const revisionId = source.revisionId;
    void (async () => {
      const before = await offlineList(keeper.accountId).catch(() => []);
      const ok = await keepOffline(copy, keeper).catch(() => false);
      if (!AWAY_HERE) return;
      setKept(ok ? 'saved' : 'failed');
      if (!ok) toast(t('cogitaLearnRun.run.keepFailed'));
      else if (!before.some((r) => r.libraryId === libraryId && r.revisionId === revisionId)) {
        toast(t('cogitaLearnRun.run.keptHere'));
      }
    })();
  };

  useEffect(() => {
    /* Der Lernende kam, als schon geantwortet wurde: der Lauf bleibt, wie er ist — nur die Abschrift entsteht jetzt. */
    const was = planned.current;
    if (was !== null && !was.withLearner && learner !== null && answeredHere.current > 0) {
      planned.current = { ...was, withLearner: true };
      keepCopy(was.plan, learner);
      return undefined;
    }
    let alive = true;
    planned.current = null;
    answeredHere.current = 0;
    setState(null);
    setFailed(null);
    setStats({ answered: 0, correct: 0 });
    setInRow(0);
    startedAt.current = Date.now();
    setDue(null);
    setStopped(false);
    setLog(EMPTY_LOG);
    setPractice(null);
    runAnswers.current = [];
    void (async () => {
      try {
        let plan = source.plan ?? null;
        let all: readonly Card[] = source.cards ?? [];
        if (plan === null && lib !== null && source.revisionId !== undefined) {
          const made = await planFor(lib, source.revisionId, learner, seed);
          if (!alive) return;
          if (made.plan === null) { setFailed(made.problems.join(' ') || t('cogitaLearnRun.run.noPlan')); return; }
          plan = made.plan;
          all = made.cards;
          planned.current = { plan, withLearner: learner !== null };
          if (learner !== null) keepCopy(plan, learner);
        }
        if (plan === null) { if (alive) setFailed(t('cogitaLearnRun.run.nothing')); return; }
        if (plan.cards.length === 0) { if (alive) setFailed(t('cogitaLearnRun.run.noCards')); return; }
        const fp = new Map(all.map((c) => [c.key, c.fingerprint]));
        /* 2026-11-09 (Weltkarte, Korrektur 5) — eine Wiederholung: mit Stufen nur Karten eroberter Orte. */
        const scope: ReviewScope | null = source.scope !== undefined ? source.scope
          : source.revisionId !== undefined || source.review === true ? reviewScopeFor(lib, all.length > 0 ? all : plan.cards, learner) : null;
        reviewScope.current = scope;
        const session = start({
          review: scope,
          plan, all: all.length > 0 ? all : plan.cards, deps: source.deps ?? lib?.dependencies() ?? [], now: Date.now(), seed,
          marks: (key) => learner?.marks(key, fp.get(key), rename) ?? [],
          /*
           * 2026-11-04 (Prompt 15) — die Abstände, die für diesen Lernenden gelten: jeder Schritt im Lauf rechnet mit ihnen.
           * 2026-11-05 (Durchsicht) — ohne Baza (die Abschrift ohne Netz): die des Lernenden — `areaSpacing` aus der Abschrift.
           */
          spacing: lib === null && learner !== null ? learner.spacing : spacingFor(lib, learner),
          /* 2026-12-04 (Mitgewusst, `implied.ts`) — mit der Baza: was der Lernende durch das Spätere kennt, kommt nicht (Stichproben doch). */
          implied: lib === null ? null : impliedOfBase(lib, learner),
          /* 2026-12-26 — the extra question after a mistake comes only from what the question itself names (a template card names nothing). */
          ...(lib === null ? {} : { names: (c: Card) => { const q = lib.entity(c.question); return q !== undefined && q.kinds.includes('question') ? namedBasics(q.data) : []; } })
        });
        if (alive) {
          setState({ session, all: all.length > 0 ? all : plan.cards });
          /* Die erste Karte ist da: von hier an zählt die Zeit. */
          setLog(logTick(EMPTY_LOG, Date.now()));
        }
      } catch (e) {
        if (alive) setFailed(e instanceof Error ? e.message : t('cogitaLearnRun.run.prepareFailed'));
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `arrived`: einmal, wenn der Lernende da ist (oben)
  }, [lib?.libraryId, source.revisionId, source.plan, round, arrived]);

  /* 2026-11-01 — ein Lauf nach den Bändern endet oft nicht von selbst („na zapas”): „Zakończ” zeigt dasselbe Ende. */
  /*
    2026-11-04 (Prompt 9) — EINE POWTÓRKA HAT EIN ENDE: sobald alles, was fällig oder unbekannt war, zugleich gekonnt ist (ab
    100 %) — dieselbe Regel wie der Przegląd einer Erzählung —, ist sie zu Ende; was sie dann „na zapas" nähme, kommt nur
    nach „Ćwicz dalej".
  */
  const complete = state !== null && state.session.current !== null && state.session.why?.reason === 'ahead' && !onward;
  const ownEnd = state !== null && !stopped && (state.session.current === null || complete);
  const finished = state !== null && (state.session.current === null || stopped || complete);
  /* 2026-11-03 — von selbst zu Ende: einmal weitergeben (`onDone`); nach „Zakończ" nicht. */
  const doneFor = useRef<object | null>(null);
  /*
    2026-11-05 (Durchsicht) — der Zeitgeber hängt nicht mehr am Effekt: eine neue `onDone`-Funktion des Elternteils (bei
    jedem Rendern) räumte ihn ab, und der Lauf blieb auf „handing" stehen. Jetzt gilt die letzte `onDone`, und nur das
    Verlassen räumt ab.
  */
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const hasDone = onDone !== undefined;
  const doneTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(doneTimer.current), []);
  useEffect(() => {
    if (!hasDone || state === null || !ownEnd || doneFor.current === state) return;
    doneFor.current = state;
    void learner?.flush().catch(() => undefined);
    /* 2026-11-04 — kurz sagen, dass sie zu Ende ist, dann gleich weiter zum Thema, das sie verlangt hat (nicht zur Karte). */
    window.clearTimeout(doneTimer.current);
    if (doneNow) { onDoneRef.current?.(); return; }
    setHanding(true);
    doneTimer.current = window.setTimeout(() => onDoneRef.current?.(), 1300);
  }, [state, ownEnd, hasDone, learner, doneNow]);
  useEffect(() => {
    if (!finished || learner === null || state === null) return;
    void (async () => {
      await learner.flush().catch(() => undefined);
      refreshKept();
      setDue(await learner.reportDue(state.all, rename, undefined, reviewScope.current ?? reviewScopeFor(lib, state.all, learner)).catch(() => null));
    })();
  }, [finished, learner, state, rename]);

  /*
   * 0109 — DIE ZAHLEN DES LAUFS, OHNE NAMEN: je Karte gefragt und falsch, an
   * die Annahme der Bibliothek. Die Autoren sehen in „Do zrobienia", welche
   * Karte die meisten stolpern lässt — nicht, wer. Ohne Bibliothek (eine
   * öffentliche Seite) gibt es keinen Weg dorthin.
   */
  useEffect(() => {
    if (!finished || lib === null || tally.current.size === 0) return;
    const cards: Record<string, { asked: number; wrong: number }> = {};
    for (const [key, v] of tally.current) cards[key] = v;
    tally.current = new Map();
    void sendReport(lib.libraryId, lib.areaId, 'counts', { cards }, ctx?.seat).catch(() => undefined);
  }, [finished, lib, ctx?.seat]);

  /**
   * 2026-11-01 — „NASTĘPNA LEKCJA" öffnen: der Aufrufer weiss wie (ein Baustein stellt sich um, die Nauka geht zur
   * Adresse); sonst im Arbeitsbereich zur Adresse der Powtórka; sonst (eine Seite, ein Link) läuft sie hier weiter.
   */
  const openRevision = (id: string, name: string) => {
    refreshKept();
    if (onOpenRevision !== undefined) { onOpenRevision(id, name); return; }
    const to = ctx?.href('nauka', id) ?? '#';
    if (to !== '#' && typeof window !== 'undefined' && window.location.hash.startsWith('#/workspace')) { window.location.hash = to; return; }
    setChain({ revisionId: id, title: name });
  };

  /* 2026-12-20 — was die nächsten Fragen brauchen (die Folge, sonst der Stapel — aus ihm kommt die nächste), während diese beantwortet wird. */
  useCardsAhead(() => {
    const s = state?.session;
    if (s === undefined) return [];
    const keys = [...s.queue.slice(0, 8), ...s.active.slice(0, 12)].filter((k) => k !== s.current);
    const wanted = new Set(keys);
    const byKey = new Map(s.plan.cards.filter((c) => wanted.has(c.key)).map((c) => [c.key, c] as const));
    return keys.map((k) => byKey.get(k));
  }, state === null ? null : state.session.step);

  /*
    2026-12-24 (MOTION-ORDER M7, M9) — while the run is prepared, a placeholder of a question stands where it will be (`Swap`, the same
    element in both returns below, so the question fades in over it); every question after the first fades in rising 6 px (`NextQuestion`).
  */
  const questionKey = state === null || state.session.current === null ? null : `${state.session.current}#${state.session.step}#${skippedIn(state.session)}`;
  const firstQuestion = useFirstQuestion(questionKey, `${round}|${chain?.revisionId ?? ''}`);
  /* the shape has the card's rows below the options too (its skip line when it can skip, its foot), in the card's own classes: the same height */
  const questionShape = (
    <Loading shape="question" label={t('cogitaLearnRun.run.preparing')} extra={(
      <>
        {onAnswer === undefined && <div className="cg-skip-row" aria-hidden="true"><button type="button" className="wk-link-btn cg-skip" tabIndex={-1} disabled>{'\u00a0'}</button></div>}
        <div className="cg-card-foot" aria-hidden="true"><div className="cg-row-between"><span className="cg-muted cg-why">{'\u00a0'}</span></div></div>
      </>
    )} />
  );

  if (failed !== null) return <div className="cg"><p className="wk-error">{failed}</p>{onClose !== undefined && <button type="button" className="wk-btn" onClick={onClose}>{t('cogitaLearnRun.run.back')}</button>}</div>;
  if (state === null) return <Swap ready={false} keep placeholder={questionShape} attrs={{ 'data-run-swap': '' }} />;

  /* 2026-11-01 — „Ćwicz te jeszcze raz": genau diese Karten, bis jede sitzt; „Wróć" führt zurück zum Ende dieses Laufs. */
  if (practice !== null) {
    return (
      <RevisionRunIn lib={lib} learner={learner} source={{ plan: practice.plan, cards: state.all, ...(source.deps === undefined ? {} : { deps: source.deps }), title: practice.title }}
        via={via ?? source.revisionId} onAnswer={onAnswer} onClose={onClose ?? (() => setPractice(null))} lesson rewards={rewards} {...(closing === undefined ? {} : { closing })}
        {...(onTopic === undefined ? {} : { onTopic })} />
    );
  }

  const session = state.session;
  const card = session.current === null ? undefined : state.all.find((c) => c.key === session.current) ?? session.plan.cards.find((c) => c.key === session.current);
  const p = progress(session);
  /* 2026-11-01 — eine Lektion (endet von selbst, wenn nichts mehr wartet) zeigt „x z y kart"; Stufen nur beim Üben. */
  const lessonNow = session.plan.mode === 'temporal' || lesson ? lessonProgress(session, Date.now()) : null;

  if (handing) {
    return (
      <section className="cg-face" data-run-end="handing" role="status">
        <h2>{W.runDone(askedKeys.current.size)}</h2>
        {closing?.origin != null && <p className="cg-muted">{W.nowOpening(closing.label(closing.origin))}</p>}
      </section>
    );
  }
  if (session.current === null || card === undefined || stopped || complete) {
    const levels = levelsOf(session.plan, (key) => learner?.marks(key, undefined, rename) ?? [], Date.now(), spacingFor(lib, learner));
    /* 2026-10-30 — was noch wartet, weil seine Bedingung (noch) nicht gilt: was zuerst sitzen muss, und andere Bedingungen. */
    const held = waiting(session, Date.now());
    /* 2026-11-01 — was nicht sass (falsch, oder nur mit Podpowiedź), in der Folge, in der es geschah. */
    const missed = [...log.missed.entries()]
      .map(([key, why]) => ({ card: askedLast.current.get(key) ?? state.all.find((c) => c.key === key) ?? session.plan.cards.find((c) => c.key === key), why }))
      .filter((x): x is { card: Card; why: Missed } => x.card !== undefined);
    const summary = logSummary(log);
    /* 2026-12-19 — nothing asked although cards wait: say why, never „0 cards, all at 100 %". */
    const empty = ownEnd && askedKeys.current.size === 0 && stats.answered === 0 ? emptyReason(session, Date.now()) : null;
    /* In einer Sitzung entscheidet die Leitung, was als Nächstes kommt — dort keine „Następna lekcja". */
    const next = lib === null || source.revisionId === undefined || onAnswer !== undefined ? null : nextLesson(lib.docs('revision'), source.revisionId);
    return (
      <section className="cg-face" data-run-end={ownEnd ? 'complete' : 'stopped'}>
        <h2 data-run-end-title="" {...(empty === null ? {} : { 'data-run-empty': empty })}>{empty !== null ? EMPTY_TITLE[empty](t) : ownEnd ? W.runDone(askedKeys.current.size) : W.runStopped}</h2>
        {/* 2026-11-05 (Prompt 17) — das Ende in einer Karte: Karten, richtig, Punkte, Themen, Wiederholungen, Tagesziel — und zur Karte. */}
        {stats.answered > 0 && (
          <SessionSummary learner={learner} cards={state.all} asked={[...askedKeys.current]} startedAt={startedAt.current} answered={stats.answered} correct={stats.correct}
            rewards={rewards} rename={rename} spacing={spacingFor(lib, learner)} onBackToMap={backToMap ?? null} MW={MW} />
        )}
        {ownEnd && lib !== null && (
          <RunClosing lib={lib} learner={learner} cards={state.all} asked={[...askedKeys.current]} closing={closing} W={W}
            onPractise={(id) => setPractice({ plan: readPlan(cardsAbout(state.all, id), { mode: 'temporal', order: 'general', pick: 'next', stackSize: 20, endWhenDone: true }), title: lib.label(lib.entity(id)!) })}
            onOnward={complete ? () => setOnward(true) : null} onBack={onClose ?? null} />
        )}
        {/* 2026-12-19 (Pomiń) — skips are only said, never counted against anything. */}
        {skippedIn(session) > 0 && <p className="cg-muted" data-run-skipped={skippedIn(session)}>{t('cogitaLearnRun.run.skipped', { count: skippedIn(session) })}</p>}
        <p>{stats.answered > 0 ? t('cogitaLearnRun.run.answersPct', { answered: stats.answered, correct: stats.correct, pct: Math.round((stats.correct / stats.answered) * 100) }) : t('cogitaLearnRun.run.answers', { answered: stats.answered, correct: stats.correct })}</p>
        <LessonSummary answers={log.answers} cards={summary.cards} firstTry={summary.firstTry} activeMs={log.activeMs} done={lessonNow} />
        {/* 2026-11-05 (Prompt 23, C1/C6) — nach einem Lauf „każda raz“ (z. B. „Sprawdź, co wiesz“): je Thema „umiesz“ oder „luka“. */}
        {session.plan.mode === 'once' && lib !== null && stats.answered > 0 && (
          <SelfCheckSummary lib={lib} cards={state.all} asked={[...askedKeys.current]} missed={new Set(log.missed.keys())} seed={seed}
            {...(onTopic === undefined ? {} : { onTopic })}
            onFill={(list) => setPractice({ plan: readPlan(list, { mode: 'once', order: 'general', pick: 'next' }), title: SC.fillTitle(source.title ?? '') })} />
        )}
        <p className="cg-muted">{(['known', 'learning', 'unseen'] as const).map((l) => `${t(`cogitaLearnLogic.level.${l}`)}: ${levels[l]}`).join(' · ')}</p>
        {due !== null && <p className="cg-muted">{due.next === null ? t('cogitaLearnRun.run.nothingWaits') : t('cogitaLearnRun.run.nextReview', { date: new Date(due.next).toLocaleString(t.locale, { dateStyle: 'medium', timeStyle: 'short' }) })}</p>}
        {held.cards > 0 && (
          <p className="wk-note" data-held-back={held.cards}>
            {t('cogitaLearnRun.run.heldCards', { count: held.cards })}
            {/* 2026-11-01 — die Namen mit ihren Wzory (`entityNameTex`). */}
            {held.needs.length > 0 && <>{t('cogitaLearnRun.run.heldNeeds')}{lib !== null && <>{t('cogitaLearnRun.run.heldFirst')}{held.needs.slice(0, 4).map((id, i) => <Fragment key={id}>{i > 0 && ', '}<TexText text={entityNameTex(lib, id)} /></Fragment>)}</>}</>}
            {held.conditions.length > 0 && <>{held.needs.length > 0 ? '; ' : ' — '}{t('cogitaLearnRun.run.heldCondition')}<TexText text={held.conditions.slice(0, 2).map((c) => conditionText(c, (id) => (lib === null ? id : entityNameTex(lib, id)))).join('; ')} /></>}
            {t('cogitaLearnRun.run.heldEnd')}
          </p>
        )}
        {learner !== null && learner.waiting > 0 && <p className="wk-note">{t('cogitaLearnRun.run.packetsWaiting', { count: learner.waiting })}</p>}
        {kept === 'saved' && <p className="cg-muted" data-offline-kept="saved">{t('cogitaLearnRun.run.keptSaved')}</p>}
        {kept === 'no-key' && <p className="wk-note" data-offline-kept="no-key">{t('cogitaLearnRun.run.keptNoKey')}</p>}
        {kept === 'failed' && <p className="wk-note" data-offline-kept="failed">{t('cogitaLearnRun.run.keepFailed')}</p>}
        {learner === null && <p className="wk-hint">{t('cogitaLearnRun.run.noAccount')}</p>}
        {/* 2026-12-19 — „Do przeczytania”: the slides that explain what went wrong or needed a hint (the self-check above keeps its own summary). */}
        {session.plan.mode !== 'once' && lib !== null && <ReadingList lib={lib} cards={state.all} answers={runAnswers.current} learner={learner} />}
        <MissedCards lib={lib} missed={missed}
          onPractice={() => setPractice({ plan: practicePlan(missed.map((m) => m.card)), title: t('cogitaLearnRun.run.practiceTitle', { name: source.title ?? t('cogitaLearnRun.run.revision') }) })} />
        {/* 2026-11-01 — die Powtórka nennt die nächste (`next`): dorthin, in der Nauka, auf der Seite, über den Link. */}
        {next !== null && (
          <div className="cg-lesson-next" data-lesson-next={next.id}>
            <span className="cg-muted">{t('cogitaLearnRun.run.nextLesson')}</span>
            <strong><TexText text={next.name} /></strong>
            <button type="button" className="wk-btn" data-lesson-next-open="" onClick={() => openRevision(next.id, next.name)}>{t('cogitaLearnRun.run.nextLesson')}</button>
          </div>
        )}
        {/* 2026-11-01 (2.11) — nur mit „Serie dni nauki" in den Ustawienia der Baza; 2026-11-02 mit Nagrody statt dessen die Tafel. */}
        {rewards !== null && learner !== null ? <RewardBoard learner={learner} rules={rewards} rename={rename} shape="block" live={false} />
          : lib !== null && <DailyGoal lib={lib} learner={learner} compact />}
        <div className="wk-actions">
          <button type="button" className={next === null ? 'wk-btn' : 'wk-btn wk-btn-line'} onClick={() => setRound((n) => n + 1)}>{t('cogitaLearnRun.run.again')}</button>
          {onClose !== undefined && <button type="button" className="wk-link-btn" onClick={onClose}>{t('cogitaLearnRun.run.back')}</button>}
        </div>
        {/* 2026-10-31 — was ich in dieser Powtórka kann, als Diagramme (auch auf einer Seite, für die mit dem Link). */}
        {learner !== null && lib !== null && (
          <details className="cg-run-stats" data-run-stats="">
            <summary>{t('cogitaLearnRun.run.stats')}</summary>
            <RunStats lib={lib} cards={state.all} answers={answerIndex(learner.progress, rename)} spacing={spacingFor(lib, learner)} />
          </details>
        )}
      </section>
    );
  }

  const share = p.total === null ? null : p.answered / Math.max(1, p.total);
  /*
   * 2026-10-31 — EIN NEUES THEMA KOMMT NICHT AUS DEM NICHTS: vor der ersten Frage über ein Thema („O czym”), das dieser
   * Lernende noch nie hatte (keine Karte darüber beantwortet) und das dieser Lauf noch nicht vorgestellt hat, steht es
   * da — Titel, Streszczenie, der Text zum Aufklappen. Nur bei „O czym”: eine Karte aus einem Szablon fragt oft nach
   * dem Namen des Eintrags selbst, sein Titel verriete die Antwort. Darum zählen als „schon gehabt” auch nur Fragen
   * über das Thema: kam zuerst eine Karte „Który to temat?”, steht das Thema vor seiner ersten Frage trotzdem da.
   */
  const now = Date.now();
  const at = `${card.key}#${session.step}`;
  if (intro.current.at !== at) {
    intro.current = {
      at,
      ids: lib === null ? [] : (card.about ?? []).filter((id) => id !== card.entity && !introduced.has(id) && lib.entity(id) !== undefined
        && state.all.filter((c) => (c.about ?? []).includes(id)).every((c) => (learner?.marks(c.key, c.fingerprint, rename).length ?? 0) === 0))
    };
  }
  const fresh = intro.current.ids;
  /* 2026-11-03 — ein Pytanie mit Generator: neu gezogen mit der Baza (`genWorld` — auch Einträge); ein Szablon: siehe `instances`. */
  const redraws = card.template === undefined && (card.params !== undefined || card.seed !== undefined);
  if (redraws && lib !== null && drawn.current?.at !== at) drawn.current = { at, card: redrawCard(card, card.entity === undefined ? undefined : lib.entity(card.entity), `${seed}#${session.step}`, lib.genWorldFor(card)) };
  const asked: Card = instances.current.get(at) ?? (redraws && drawn.current?.at === at ? drawn.current.card : card);
  const promptText = (asked.answer.form === 'gap' ? asked.answer.shown : asked.prompt.map((x) => x.text).join(' ')).replace(/\s+/g, ' ').trim().slice(0, 500);
  const sendFlag = (text: string) => {
    if (lib === null) return;
    setFlag(null);
    void sendReport(lib.libraryId, lib.areaId, 'flags', {
      card: card.key, question: card.question, text: text.trim().slice(0, 1000),
      prompt: promptText, given: last === null ? '' : givenText(asked, last.given).slice(0, 500), expected: answerText(asked).slice(0, 500),
      correctness: last === null ? null : last.outcome.correctness
    }, ctx?.seat)
      .then((ok) => setNote(ok ? t('cogitaLearnRun.run.flagThanks') : t('cogitaLearnRun.run.flagClosed')), () => setNote(t('cogitaLearnRun.run.flagFailed')));
  };
  return (
    <Swap keep placeholder={questionShape} attrs={{ 'data-run-swap': '' }}>
    <div className="cg">
      {rewards !== null && learner !== null && <RewardHud learner={learner} rules={rewards} rename={rename} />}
      <div className="cg-run-head">
        {!headless && <strong><TexText text={source.title ?? t('cogitaLearnRun.run.revision')} /></strong>}
        <span className="cg-row">
          {/* 2026-11-01 — eine Lektion: wie viele Karten erledigt sind, von allen, die jetzt dazugehören (`lessonProgress`). */}
          {lessonNow !== null ? (
            <span className="cg-lesson-progress" data-lesson-progress={`${lessonNow.done}/${lessonNow.total}`} data-ask-left={Math.max(0, lessonNow.total - lessonNow.done)}>
              <Bar value={lessonNow.total === 0 ? 1 : lessonNow.done / lessonNow.total} label={W.left(Math.max(0, lessonNow.total - lessonNow.done))} />
              <strong data-ask-counter="">{onward ? W.whyAhead : W.left(Math.max(0, lessonNow.total - lessonNow.done))}</strong>
            </span>
          ) : (
            <>
              {share !== null && <Bar value={share} label={t('cogitaLearnRun.run.progress')} />}
              <span className="cg-muted">{p.total === null ? t('cogitaLearnRun.run.answered', { count: p.answered }) : W.progressOf(p.answered, p.total)}</span>
            </>
          )}
          {/* 2026-11-05 (Prompt 17) — ab drei guten hintereinander ein leiser Zähler; bei 5, 10, 20 leuchtet er kurz. */}
          {inRow >= 3 && <span key={inRow} className={`cg-run-streak${inRow === 5 || inRow === 10 || inRow === 20 ? ' is-glow' : ''}`} data-run-streak={inRow}><RewardIcon name="flame" />{MW.inRow(inRow)}</span>}
          <button type="button" className="wk-link-btn" data-run-stop="" onClick={() => { void learner?.flush().catch(() => undefined); setLog((l) => logTick(l, Date.now())); setStopped(true); }}>{t('cogitaLearnRun.run.stop')}</button>
        </span>
      </div>
      <NextQuestion key={questionKey ?? ''} is={!firstQuestion}>
      <CardFace
        /* 2026-10-30 — jede Frage neu: kommt dieselbe Karte gleich wieder (allein im Stapel), steht sonst noch die alte Antwort da. */
        key={`${card.key}#${session.step}#${skippedIn(session)}`}
        card={asked}
        rule={session.plan.rule}
        lib={lib ?? undefined}
        stats={learner === null ? null : { marks: () => learner.marks(card.key, card.fingerprint, rename), spacing: learner.spacing }}
        head={lib === null || fresh.length === 0 ? undefined : (
          /* 2026-10-31 — kurz, damit die Frage im Blick bleibt; mehrere Themen auf einmal je zwei Zeilen. Aufgeklappter Text wird nicht vorgelesen (aria-live der Karte). */
          <section className="cg-topic-intro" data-topic-intro={fresh.join(' ')} data-many={fresh.length > 1 ? '' : undefined} aria-label={t('cogitaLearnRun.run.newTopic')} aria-live="off">
            <span className="cg-topic-tag">{fresh.length > 1 ? t('cogitaLearnRun.run.newTopics') : t('cogitaLearnRun.run.newTopic')}</span>
            {fresh.map((id) => { const e = lib.entity(id); return e === undefined ? null : <TopicIntro key={id} lib={lib} entity={e} />; })}
          </section>
        )}
        onAnswered={(outcome, given, ms) => {
          answeredHere.current += 1;
          setLast({ outcome, given });
          /*
           * 2026-11-01 — KARTEN ARBEITEN ZUSAMMEN (`answerEvidence`): was die Antwort über einen Fakt sagt, zählt für jede
           * Karte, die ihn fragt — jedes gezeigte Paar einer langen Liste für seine Karte, zwei Vorlagen mit demselben
           * `asks` füreinander. Die gefragte Karte zählt mit dem, was über IHREN Fakt gesagt wurde.
           */
          const evidence = answerEvidence(asked, given, outcome, state.all);
          /* 2026-12-06 (Fassungen) — eine Fassung derselben Gruppe bekommt keine Abschrift: die Gruppe hat die Antwort schon. */
          const others = evidence.slice(1).filter((x) => asked.group === undefined || x.card.group !== asked.group);
          const q = evidence[0].correctness;
          const from = via ?? source.revisionId;
          /* 2026-11-01 — mit der Antwort: wie viele Podpowiedzi, welche Zahlen gezogen waren. */
          /* 2026-11-03 — und mit welchem Samen: dieselbe Aufgabe lässt sich wieder erzeugen (Postępy, Ćwicz te jeszcze raz). */
          askedKeys.current.add(card.key);
          /* 2026-11-04 (Prompt 10) — ein Przerywnik: richtig — nichts wird gespeichert (der Plan der Karte bleibt). */
          const spacerRight = session.why?.reason === 'spacer' && q >= session.plan.minCorrectness - 1e-9;
          if (spacerRight) { askedKeys.current.delete(card.key); setPending(answer(session, q, Date.now()).session); return; }
          /* 2026-12-20 — alles, was diese Antwort sagt, ist EINE Änderung (`together`). */
          learner?.together(() => {
            const main = learner.record(asked, q, { given: storedGiven(asked, given), ms, via: from, ...(outcome.hints === undefined ? {} : { hints: outcome.hints }), ...(asked.params === undefined ? {} : { params: asked.params }), ...(asked.seed === undefined ? {} : { seed: asked.seed }) });
            /* 2026-11-02 — mitgezählt mit dieser Antwort (`lead`): Punkte für „eine Antwort" gibt es nur einmal (`rewards.ts`). */
            for (const p of others) learner.record(p.card, p.correctness, { ...(p.given === '' ? {} : { given: p.given }), via: from, lead: main.answer.id });
          });
          /* 2026-11-03 — „Do poćwiczenia” am Ende zeigt die Fassung, nach der gefragt wurde (nicht die des Plans). */
          askedLast.current.set(card.key, asked);
          runAnswers.current = [...runAnswers.current, { key: card.key, at: Date.now(), correctness: q, ...(outcome.hints === undefined ? {} : { hints: outcome.hints }) }];
          const had = tally.current.get(card.key) ?? { asked: 0, wrong: 0 };
          tally.current.set(card.key, { asked: had.asked + 1, wrong: had.wrong + (outcome.correct ? 0 : 1) });
          onAnswer?.(card, outcome.correctness, given);
          setStats((s) => ({ answered: s.answered + 1, correct: s.correct + (outcome.correct ? 1 : 0) }));
          setInRow((n) => (outcome.correct ? n + 1 : 0));
          /* 2026-11-05 (Prompt 17) — eben utrwalona (wie „utrwalona karta” der Punkte): die Karte zeigt es einmal. */
          if (learner !== null && outcome.correct && freshlyKnown(learner.marks(asked.key, asked.fingerprint, rename), (rewards ?? DEFAULT_REWARDS).known.days)) celebrateKnown(asked.key);
          /* 2026-11-01 — für das Ende: die erste Antwort je Karte, was nicht sass, die Zeit. */
          setLog((l) => logAnswer(l, card.key, outcome, Date.now()));
          setPending(answer(session, q, Date.now(), others.map((p) => ({ key: p.card.key, correctness: p.correctness }))).session);
        }}
        /*
          2026-12-19 (owner: "skip a question without any bad consequences") — „Pomiń”: no record, no tally, no log, no stats, the streak
          stays; the run moves the card to its end once, a second skip lets it leave the run (`revision.skip`). Not in a class session
          (`onAnswer`: the host follows every answer) — except an extra question, which can always be left out (2026-12-26).
        */
        skipExtra={session.why?.reason === 'check'}
        {...(onAnswer !== undefined && session.why?.reason !== 'check' ? {} : { onSkip: () => {
          setNote(null); setLast(null); setFlag(null);
          if (fresh.length > 0) setIntroduced((was) => new Set([...was, ...fresh]));
          setState((was) => (was === null ? was : { ...was, session: skip(was.session, Date.now()) }));
        } })}
        onNext={() => {
          const advance = () => {
            if (pending !== null) setState((was) => (was === null ? was : { ...was, session: pending }));
            setPending(null); setNote(null); setLast(null); setFlag(null);
            setLog((l) => logTick(l, Date.now()));
            if (fresh.length > 0) setIntroduced((was) => new Set([...was, ...fresh]));
          };
          /* 2026-11-03 — kommt als Nächstes eine Karte eines Szablon mit Zufall wieder: erst ihre neue Fassung, dann weiter. */
          shownKeys.current.add(card.key);
          const nextKey = pending?.current ?? null;
          const nextCard = pending === null || nextKey === null ? undefined : state.all.find((c) => c.key === nextKey) ?? pending.plan.cards.find((c) => c.key === nextKey);
          if (lib !== null && pending !== null && nextCard !== undefined && nextCard.template !== undefined && nextCard.varies && shownKeys.current.has(nextCard.key)) {
            const nextAt = `${nextCard.key}#${pending.step}`;
            void lib.redrawn(nextCard, `${seed}#${pending.step}`).then((fresh2) => { instances.current.set(nextAt, fresh2); advance(); }, advance);
            return;
          }
          advance();
        }}
        foot={(
          <div className="cg-card-foot">
            <div className="cg-row-between">
              {/* 2026-10-30 — jede Wahl erklärbar: warum gerade diese Karte; 2026-10-31 kurz, das Ganze als Hinweis. */}
              <span className="cg-muted cg-why" data-why={session.why?.reason ?? ''} title={session.why === null ? undefined : whyDetail(session.why, now, t.lang)}>{card.answer.form === 'flash' ? t('cogitaLearnRun.run.rateYourself') : ''}{(() => { const id = (card.about ?? [])[0]; const e = id === undefined || lib === null ? undefined : lib.entity(id); return e === undefined || lib === null ? '' : `${W.topicIs}: ${lib.label(e)} · `; })()}{card.core === true && <span className="cg-core-badge" title={SC.coreHint} data-card-core="">{SC.core}</span>}{card.core === true ? ' · ' : ''}{session.why === null ? '' : whyText(session.why, now, t.lang)}</span>
              <span className="cg-row">
                {learner !== null && <button type="button" className="wk-link-btn" onClick={() => { void learner.suspend(card.key, true); setNote(t('cogitaLearnRun.run.suspended')); }}>{t('cogitaLearnRun.run.suspend')}</button>}
                {lib !== null && <button type="button" className="wk-link-btn" aria-expanded={flag !== null} data-flag-open="" onClick={() => setFlag((was) => (was === null ? '' : null))}>{t('cogitaLearnRun.run.flag')}</button>}
              </span>
            </div>
            {flag !== null && (
              <form className="cg-flag" data-flag-form="" onSubmit={(e) => { e.preventDefault(); if (flag.trim() !== '') sendFlag(flag); }}>
                <label className="wk-field">
                  <span>{t('cogitaLearnRun.run.flagAsk')}</span>
                  <textarea rows={3} value={flag} autoFocus maxLength={1000} onChange={(e) => setFlag(e.target.value)} />
                </label>
                <div className="cg-row">
                  <button type="submit" className="wk-btn" disabled={flag.trim() === ''}>{t('common.send')}</button>
                  <button type="button" className="wk-link-btn" onClick={() => setFlag(null)}>{t('common.cancel')}</button>
                </div>
              </form>
            )}
            {note !== null && <p className="wk-note" role="status" data-flag-note="">{note}</p>}
            {/* 2026-11-01 — nach der Antwort: die Kenntnis dieser Karte über die Zeit, mit der eben gegebenen Antwort. */}
            {last !== null && learner !== null && (<div className="cg-card-history" data-card-history=""><CardHistory marks={learner.marks(card.key, card.fingerprint, rename)} spacing={spacingFor(lib, learner)} /></div>)}
          </div>
        )}
      />
      </NextQuestion>
    </div>
    </Swap>
  );
}
