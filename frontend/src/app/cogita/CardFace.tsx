/**
 * COGITA — EINE KARTE: die Frage, die Antwort in ihrer Form (zwölf Formen,
 * [D3]), und danach, was richtig war — mit dem Vergleich Zeichen für Zeichen
 * und dem Wissen, das sie erklärt [D14].
 */

import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { afterPaint, type AfterPaint } from '../core/afterPaint';
import { appLang, rich, t, tFor, useT } from '../core/i18n';

import { checkCard } from './cards';
import { HINT_COST, shownOrder, shuffleAway, type Card, type PromptPart } from './cardBasics';
import { choseNone, DATE_UNREAD, dateAsked, NONE_OF_THESE, PRECISION_ASK, readDateAnswer, spansOf, withHints, type DatePartMark, type Outcome, type TextRule } from './check';
import { BuildAnswer } from './BuildAnswer';
import { ReadingAnswer } from './reading/ReadingAnswer';
import { readingAnswerText, readingGivenText } from './reading/readingSpec';
import { CodeAnswer, CodeResult, storedCodeGiven } from './CodeAnswer';
import { ExplainList } from './EntityReading';
import { isSlideEntity } from './slideLib';
import { leadingSlides } from './slideLinks';
import { GapAnswer } from './GapAnswer';
import { OrderAnswer } from './OrderAnswer';
import { MapView } from '../ui/geo/MapView';
import { DEFAULT_POINT_MAP } from '../ui/geo/mapSpec';
import { useExplainAhead } from './ahead';
import { InteractiveAnswer, InteractiveReplay } from './InteractiveAnswer';
import type { QuestionHints } from './LabQuestionBench';
import { givenValuesText, solutionText } from './interactive';
import { datePartText, dateText, fieldText, fieldsOf, labelOf, readDate, richBlocks, type Entity } from './schema';
import type { CogitaLibrary } from './store';
import { CogitaContext, Markup, MediaView, percent } from './ui';
import { FeedbackButton } from './FeedbackButton';
import { CardDrawing, OptionDrawing } from './CardDrawing';
import { cardTarget } from './feedback';
import { StatementCard } from '../library/markupView';
import { blocksField } from './statements';
import { TexText } from '../ui/tex/Tex';
import { VisualInQuestion } from '../library/visualPlace';
import { useCrossOut } from './crossOut';
import { answerWords, CHOICE_CLASS, CHOICE_GLYPH, choiceMark, choiceWords, noneWords, type ChoiceMark } from './choiceMarks';
import { baseLang, type Lang } from './lang';
import { motionWords } from './motionWords';
import { noteAnswerSource, onKnown } from './rewardBus';
import { RewardIcon } from './RewardViews';
import { later } from '../ui/later';
import type { Mark, Spacing } from './knowness';
import { scoreRef } from './scoreColour';
import { CalcWay, useCalcField } from './calc/calcHost';
import { calcTakesFocus } from './calc/calcHub';
import { BaseCalcScope } from './calc/calcLib';
import { cardAsksNumber, ownCalcOf } from './calc/calcRule';

/** 2026-11-10 — die Geschichte einer Karte (Kenntnis nach jeder Antwort), erst geladen, wenn man sie öffnet. */
const CardHistory = later(() => import('./KnowCharts').then((m) => m.CardHistoryChart));

/** Was „Statistik dieser Karte" braucht: die Antworten des Lernenden auf sie und seine Abstände. */
export interface CardStats { readonly marks: () => readonly Mark[]; readonly spacing?: Spacing }

/* -- Die Frage ----------------------------------------------------------------------- */

/**
 * 2026-12-10 — EIN TEXT DER KARTE (Möglichkeit, Paar): eine Zeile mit Wzory wie bisher (`TexText`); hat er eine Grafik oder
 * Tabelle (`richBlocks`), wird er gezeichnet wie auf einer Folie — nie als ihre Beschreibung.
 */
export function RichText({ text }: { text: string }) {
  return richBlocks(text) === null ? <TexText text={text} lines /> : <VisualInQuestion.Provider value><Markup text={text} /></VisualInQuestion.Provider>;
}

export function CardPrompt({ parts }: { parts: readonly PromptPart[] }) {
  if (parts.length === 0) return null;
  /*
   * 2026-12-03 — eine Frage mit Zeilen („\n", von ihrem Autor gesetzt) steht als Block linksbündig (zentrierte Zeilen verschiedener
   * Länge lesen sich schlecht); ein Wzór für sich bleibt in der Mitte (`tex.css`). Ohne Zeilenwende bleibt alles wie bisher.
   */
  const multi = parts.some((p) => p.text.includes('\n') || p.markup !== undefined);
  return (
    <div className={`cg-prompt${multi ? ' is-lines' : ''}`} data-prompt-lines={multi ? '' : undefined}>
      {parts.map((p, i) => (
        <div key={i} className="cg-prompt-media">
          {p.media !== undefined && <MediaView media={p.media} />}
          {/* 2026-12-10 — in der Frage verrät ein Wykres nichts (ohne „Dane“, Zeiger, Formel; `visualPlace.ts`). */}
          {(p.markup ?? p.text) !== '' && <VisualInQuestion.Provider value><Markup text={p.markup ?? p.text} /></VisualInQuestion.Provider>}
        </div>
      ))}
    </div>
  );
}

/**
 * 2026-11-03 — EINE GERECHNETE ZAHL, WIE MAN SIE SAGT: so genau, wie die Toleranz es verlangt (1 % → drei gültige
 * Ziffern, ± 0,01 → zwei Stellen), ohne Toleranz höchstens sechs gültige Ziffern — nie „8,0487804878" (Generatoren).
 */
function shownNumber(v: number, tolerance: number, relative: boolean): string {
  if (!Number.isFinite(v)) return String(v);
  let out: number;
  if (tolerance > 0 && relative) out = Number(v.toPrecision(Math.max(2, Math.min(12, Math.ceil(-Math.log10(tolerance)) + 1))));
  else if (tolerance > 0) out = Number(v.toFixed(Math.max(0, Math.min(10, Math.ceil(-Math.log10(tolerance))))));
  else out = Number(v.toPrecision(6));
  /* 2026-12-14 — das Dezimalzeichen der Sprache (englisch der Punkt), wie die Toleranz in der Notiz (`check.ts`). */
  return appLang() === 'en' ? String(out) : String(out).replace('.', ',');
}

/** Was als richtig galt, in Worten. */
export function answerText(card: Card): string {
  const a = card.answer;
  switch (a.form) {
    case 'text': return a.accepted[0] ?? '';
    case 'gap': return gapWords(card) ?? a.accepted[0] ?? '';
    case 'number': return `${a.values[0] === undefined ? '' : shownNumber(a.values[0], a.tolerance, a.relative)}${a.unit === '' ? '' : ` ${a.unit}`}`;
    /* 2026-11-01 — wie man ein Datum sagt („listopad 1829"), nicht wie es gespeichert ist („1829-11"). */
    case 'date': { const d = readDate(a.values[0]); return d === null ? a.values[0] ?? '' : dateText(d); }
    case 'one': return a.options[a.correct] ?? '';
    /* 2026-12-26 — keine ist richtig: dann heisst die richtige Antwort „nichts davon". */
    case 'many': return a.correct.length === 0 ? t('cogitaLearn.choice.none') : a.correct.map((i) => a.options[i]).join(', ');
    case 'truefalse': return a.value ? t('cogitaLearnRun.card.true') : t('cogitaLearnRun.card.false');
    case 'order': return a.items.join(' → ');
    case 'match': return a.pairs.map(([l, r]) => `${a.left[l]} — ${a.right[r]}`).join('; ');
    case 'flash': return a.back.join(' · ');
    case 'code': return t('cogitaLearnRun.card.codeAnswer');
    case 'point': return 'lat' in a.target ? `${a.target.lat.toFixed(4)}, ${a.target.lon.toFixed(4)}` : t('cogitaLearnRun.card.pointAnswer');
    case 'interactive': return solutionText(a) ?? t('cogitaLearnRun.card.drawingAnswer');
    case 'build': return a.items.join(a.join);
    case 'lines': case 'label': case 'span': return readingAnswerText(a, { line: t('cogitaReading.line') });
  }
}

/** 2026-11-01 — was zu einer Lücke gehört: bei mehreren Lücken jede mit ihrem Wort. */
const gapWords = (card: Card): string | null => (card.answer.form === 'gap' && card.answer.gaps !== undefined ? card.answer.gaps.map((g) => g.accepted[0] ?? '').join(' · ') : null);

/**
 * 2026-11-01 — WAS GESPEICHERT WIRD. Eine Wahl und Paare als TEXT: die Stellen gelten nur für die Karte dieses Laufs (die
 * Möglichkeiten sind gemischt) — das Protokoll der Lehrerin und „die häufigste falsche Antwort" lesen sie später mit
 * einer anders gemischten Karte. Eine Antwort in Code ohne ihre Fälle (die sind nur zum Anschauen).
 */
export function storedGiven(card: Card, given: unknown): string {
  if (typeof given === 'string') return given;
  const a = card.answer;
  if (a.form === 'one' && typeof given === 'number') return JSON.stringify(a.options[given] ?? given);
  if (a.form === 'many' && Array.isArray(given)) return JSON.stringify(given.map((i) => (typeof i === 'number' ? a.options[i] ?? i : i)));
  if (a.form === 'match' && Array.isArray(given)) return JSON.stringify(given.map((p) => (Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number' ? [a.left[p[0]] ?? p[0], a.right[p[1]] ?? p[1]] : p)));
  return JSON.stringify(a.form === 'code' ? storedCodeGiven(given) : given) ?? '';
}

/** Was gegeben wurde, kurz — für die Antwort, die gespeichert wird. */
export function givenText(card: Card, given: unknown): string {
  const a = card.answer;
  if (typeof given === 'string') return given;
  if (a.form === 'one' && typeof given === 'number') return a.options[given] ?? '';
  /* 2026-11-01 — gespeichert wird der Text der Wahl (`storedGiven`); alte Antworten tragen noch die Stelle. */
  if (a.form === 'many' && Array.isArray(given)) return choseNone(given) ? t('cogitaLearn.choice.none') : given.map((i) => (typeof i === 'number' ? a.options[i] ?? '' : String(i))).join(', ');
  if (a.form === 'truefalse') return given === true ? t('cogitaLearnRun.card.true') : given === false ? t('cogitaLearnRun.card.false') : '';
  if (a.form === 'order' && Array.isArray(given)) return given.join(' → ');
  if (a.form === 'match' && Array.isArray(given)) return given.map((p) => (!Array.isArray(p) ? '' : typeof p[0] === 'number' ? `${a.left[p[0]]}—${a.right[p[1]]}` : `${String(p[0])}—${String(p[1])}`)).join('; ');
  if (a.form === 'code' && typeof given === 'object' && given !== null) return `${(given as { passed?: number }).passed ?? 0}/${(given as { total?: number }).total ?? 0}`;
  if (a.form === 'point' && typeof given === 'object' && given !== null) return JSON.stringify(given);
  if (a.form === 'interactive') return givenValuesText(a, given);
  /* 2026-11-01 — gebaut: die Kacheln in ihrer Folge; mehrere Lücken: je Lücke, was dort stand. */
  if (a.form === 'build' && Array.isArray(given)) return given.map(String).join(a.join);
  if (a.form === 'gap' && Array.isArray(given)) return given.map((g) => (typeof g === 'string' && g.trim() !== '' ? g : '—')).join(' · ');
  /* 2026-11-22 (Homer-Einheit) — Lektüre: die Zeilen, die Zuordnung, der Bereich. */
  if (a.form === 'lines' || a.form === 'label' || a.form === 'span') return readingGivenText(a, given);
  return given === undefined || given === null ? '' : String(given);
}

/* -- Die Antwort ------------------------------------------------------------------------ */

/** Die Paare, und was gerade auf sein Gegenstück wartet — EIN Zustand, damit schnelles Tippen nichts verliert. */
interface Pairing {
  readonly pairs: Readonly<Record<number, number>>;
  readonly pick: { readonly side: 'l' | 'r'; readonly at: number } | null;
}

const NO_PAIRS: Pairing = { pairs: {}, pick: null };

/*
  2026-10-18 — PAARE DURCH ANTIPPEN: ein Wort auf einer Seite, dann sein
  Gegenstück auf der anderen (gleich, auf welcher man beginnt). Ein schon
  verbundenes antippen löst sein Paar und wählt es neu — so korrigiert man;
  das gewählte noch einmal antippen wählt es ab.
*/
function tapPair(was: Pairing, side: 'l' | 'r', at: number): Pairing {
  const without = (drop: (l: number, r: number) => boolean): Record<number, number> =>
    Object.fromEntries(Object.entries(was.pairs).filter(([l, r]) => !drop(Number(l), r)));
  const { pick } = was;
  if (pick !== null && pick.side !== side) {
    const l = side === 'l' ? at : pick.at;
    const r = side === 'r' ? at : pick.at;
    return { pairs: { ...without((x, y) => x === l || y === r), [l]: r }, pick: null };
  }
  if (pick !== null && pick.at === at) return { pairs: was.pairs, pick: null };
  return { pairs: without((x, y) => (side === 'l' ? x === at : y === at)), pick: { side, at } };
}

/** 2026-12-26 — the order a card shows its parts in, kept by whoever shows the SAME open question again later (a challenge's guardian the
 *  learner comes back to): filled at the first showing, used at every later one. Absent: every showing mixes anew. */
export interface Arranged { view?: { readonly options: readonly number[]; readonly left: readonly number[]; readonly right: readonly number[]; readonly start: readonly string[] } }

/** 2026-10-31 — die rechte Spalte der Paare: Stelle auf dem Bildschirm → Stelle in der Karte; ab zwei nie gerade gegenüber. */
const awayOrder = (n: number): number[] => shuffleAway(Array.from({ length: n }, (_, i) => i), Math.random);

/** ✓ an dem, was richtig ist (gewählt oder nicht), ✗ an dem, was falsch gewählt ist — die Farbe ist nie das einzige Zeichen. */
const glyph = (right: boolean, chosen: boolean): string => (right ? '✓' : chosen ? '✗' : '');

/**
 * 2026-12-26 — was bei „kilka z kilku" angekreuzt ist: aus der gegebenen Antwort (nach dem Aufdecken, oder abgeschickt in einer Stunde),
 * auch wenn sie als Text gespeichert war (`storedGiven`); `null` — es gibt noch keine, es gilt, was gerade angekreuzt ist.
 */
function pickedOf(options: readonly string[], given: unknown): ReadonlySet<number> | null {
  if (!Array.isArray(given)) return null;
  return new Set(given.flatMap((g) => (typeof g === 'number' ? [g] : typeof g === 'string' && options.includes(g) ? [options.indexOf(g)] : [])));
}

/** 2026-12-26 — ein Haken gesetzt oder genommen; „nichts davon" und die Haken schliessen einander aus. */
function togglePick(was: ReadonlySet<number>, i: number): ReadonlySet<number> {
  if (was.has(i)) return new Set([...was].filter((x) => x !== i));
  return i === NONE_OF_THESE ? new Set([NONE_OF_THESE]) : new Set([...was, i].filter((x) => x !== NONE_OF_THESE));
}

/** Was der Lernende bei einer Datumsfrage eintippt — zur verlangten Genauigkeit. */
const DATE_HINT: Readonly<Record<'year' | 'month' | 'day', string>> = {
  year: 'cogitaLearnRun.card.dateHint.year',
  month: 'cogitaLearnRun.card.dateHint.month',
  day: 'cogitaLearnRun.card.dateHint.day'
};

/** 2026-11-01 — so nennt die Karte die Teile eines Datums. */
const PART_NAME: Readonly<Record<'year' | 'month' | 'day', string>> = { year: 'cogitaLearnRun.card.datePart.year', month: 'cogitaLearnRun.card.datePart.month', day: 'cogitaLearnRun.card.datePart.day' };

/**
 * 2026-11-01 — DAS DATUM TEIL FÜR TEIL nach der Prüfung: je Tag, Monat, Jahr, was gegeben war und ob es stimmt (✓),
 * nah ist (≈, um eins daneben) oder nicht (✗) — mit dem richtigen Wert daneben. Die Farbe ist nie das einzige Zeichen.
 */
function DateParts({ parts }: { parts: readonly DatePartMark[] }) {
  const t = useT();
  return (
    <ul className="cg-date-parts" data-date-parts="">
      {parts.map((p) => {
        const level = p.score === 1 ? 'is-right' : p.score > 0 ? 'is-near' : 'is-wrong';
        return (
          <li key={p.part} className={level} data-date-part={p.part} data-score={p.score}>
            <span className="cg-option-mark" aria-hidden>{p.score === 1 ? '✓' : p.score > 0 ? '≈' : '✗'}</span>
            <span className="cg-date-part-name">{t(PART_NAME[p.part])}</span>
            {p.given === null ? <em className="cg-muted">{t('cogitaLearnRun.card.none')}</em> : <strong className={p.score === 1 ? undefined : 'cg-struck'}>{datePartText(p.part, p.given)}</strong>}
            {p.score < 1 && <span className="cg-date-part-fix">{p.score > 0 ? t('cogitaLearnRun.card.near') : ''}{t('cogitaLearnRun.card.rightIs')}<strong>{datePartText(p.part, p.expected)}</strong></span>}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * 2026-12-22 — the question's name on the thin line between its calculations (`calc/`): its words, short.
 * 2026-12-23 — at most about 40 characters, ended after a whole word (two lines of the answer slot at 360 px; never "rzuci…").
 */
const cardNameOf = (card: Card): string => {
  const words = (card.answer.form === 'gap' ? card.answer.shown : card.prompt.map((p) => p.text).join(' ')).replace(/\s+/g, ' ').trim();
  if (words.length <= 40) return words;
  const space = words.slice(0, 41).lastIndexOf(' ');
  return `${(space >= 16 ? words.slice(0, space) : words.slice(0, 40)).replace(/[\s,;:.!?–—-]+$/u, '')}…`;
};

export function AnswerInput({ card, disabled, onSubmit, autoFocus = true, reveal, onNext, nextLabel, lang: asked0, chosen, calc: ownCalc, onGraded, hints: lead, arranged }: {
  card: Card;
  /** 2026-12-26 — the order of its parts, kept by whoever shows this open question again (`Arranged`). */
  arranged?: Arranged;
  /**
   * 2026-12-23 (WORKSHEET W10) — a lab question opens as the bench: it tells by which card its answer is graded (the world's
   * constraints, `withSceneKits`), and shows the card's hints one after another (`lead`: those of the card around it).
   */
  onGraded?: (card: Card) => void;
  hints?: QuestionHints;
  /**
   * 2026-12-22 (WORKBENCH-ORDER.md §10.1) — the question's own `"calculator"` as written (true / false / a key set / { keys, also,
   * constants }); left out: what the card carries, else the rule (a number asked → the calculator is there).
   */
  calc?: unknown;
  /** 2026-11-04 (Prompt 15) — die Sprache der Baza, für die Worte am Ergebnis einer Wahl (`choiceMarks.ts`). */
  lang?: Lang;
  disabled?: boolean;
  onSubmit: (given: unknown) => void;
  autoFocus?: boolean;
  /** 2026-10-18 — nach der Antwort bleibt alles, wo es war: gesperrt, die richtigen grün, die falsch gewählten rot. */
  reveal?: { readonly outcome: Outcome; readonly given: unknown };
  /** 2026-10-31 — nach der Prüfung wird „Sprawdź” an derselben Stelle zu „Dalej”. */
  onNext?: () => void;
  nextLabel?: string;
  /** 2026-11-25 (Stunde) — abgeschickt, noch nicht aufgedeckt: die eigene Wahl bleibt markiert, ohne richtig/falsch. */
  chosen?: unknown;
}) {
  const tScope = useT();
  const t = asked0 === undefined ? tScope : tFor(asked0);
  const lang = t.lang;
  const a = card.answer;
  const shut = disabled === true || reveal !== undefined;
  /*
    Grün, was richtig ist; rot, was gewählt und falsch ist. 2026-11-05 (Prompt 17): dazu, was gewählt war (`is-hit`: blitzt
    kurz grün mit dem ✓, oder rot mit einem kleinen Schütteln) und die richtige, die nicht gewählt war (`is-answer`: leuchtet
    danach sanft grün) — `cogita.css`.
  */
  const mark = (right: boolean, chosen: boolean): string => (reveal === undefined ? '' : right ? (chosen ? ' is-right is-hit' : ' is-right is-answer') : chosen ? ' is-wrong is-hit' : '');
  /* 2026-11-05 (Prompt 17) — die Antwort ist geprüft: ihre Teile zeigen ihr Ergebnis (nacheinander, `cogita.css`). */
  const revealed = reveal === undefined ? '' : ` is-revealed is-${reveal.outcome.correct ? 'right' : reveal.outcome.correctness > 0 ? 'partly' : 'wrong'}`;
  const [text, setText] = useState('');
  /* 2026-11-01 — eine Datumsantwort, die sich nicht lesen liess: gesagt, nicht gezählt. */
  const [unread, setUnread] = useState(false);
  const [many, setMany] = useState<ReadonlySet<number>>(new Set());
  /* 2026-12-28 — options the learner crossed out (held, right-clicked): a note for the one who thinks, never part of the answer. */
  const crossed = useCrossOut(`${card.key}:${card.fingerprint}`, (i) => setMany((was) => (was.has(i) ? togglePick(was, i) : was)));
  const [order, setOrder] = useState<readonly string[]>([]);
  const [pairing, setPairing] = useState<Pairing>(NO_PAIRS);
  const [flipped, setFlipped] = useState(false);
  const [point, setPoint] = useState<{ lat: number; lon: number } | null>(null);
  /* 2026-12-06 — der gewählte Ort: der eben gesetzte, sonst (eine schon beantwortete Karte) der aus der Antwort. */
  const revealedPoint = reveal !== undefined && typeof reveal.given === 'object' && reveal.given !== null && typeof (reveal.given as { lat?: unknown }).lat === 'number' ? reveal.given as { lat: number; lon: number } : null;
  const pointGiven = point ?? revealedPoint;
  const field = useRef<HTMLInputElement | null>(null);
  /*
   * 2026-10-31 — JEDES ZEIGEN NEU GEMISCHT: die Möglichkeiten einer Wahl, die rechte Spalte der Paare, die Startfolge
   * beim Ordnen (nie die richtige). Die linke Spalte steht, wie die Karte sie mischte (`shuffledPairs`: nie in der
   * gespeicherten, oft zeitlichen Folge — ein zweites Mischen hier könnte genau sie zurückbringen). Gegeben wird weiter
   * in den Stellen der Karte — Prüfung und Wortlaut bleiben gleich.
   */
  const view = useMemo(() => (arranged?.view !== undefined ? arranged.view : {
    options: a.form === 'one' || a.form === 'many' ? shownOrder(a.options.length) : [],
    left: a.form === 'match' ? a.left.map((_l, i) => i) : [],
    right: a.form === 'match' ? awayOrder(a.right.length) : [],
    /* 2026-12-04 — in einer Sitzung kommt die Karte ohne die richtige Folge (`stripCard`: `items` leer): dann beginnt die Liste mit den Stücken, wie die Leinwand sie zeigt (`shown`) — vorher stand auf dem Telefon nur „Sprawdź". */
    start: a.form === 'order' ? (a.items.length > 0 ? shuffleAway(a.items, Math.random) : [...a.shown]) : []
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [card.key, card.fingerprint]);
  if (arranged !== undefined) arranged.view = view;
  /* 2026-12-10 — pictures on the options (`optionDrawings`, in the order of `a.options` — the shown order follows `view.options`). */
  const pictured = (a.form === 'one' || a.form === 'many') && (card.optionDrawings?.some((x) => x !== '') ?? false);

  useEffect(() => {
    setText(''); setUnread(false); setMany(new Set()); setOrder(view.start); setPairing(NO_PAIRS); setFlipped(false);
    setPoint(null);
    /* 2026-12-23 (WORKSHEET) — the field takes the focus without scrolling the page (a bench, a stage: the object stays where it is). */
    /* 2026-12-27 — with the calculator standing open for it the strip has the focus (a new question starts there, not in the answer). */
    if (autoFocus) window.setTimeout(() => { if (!calcTakesFocus()) field.current?.focus({ preventScroll: true }); }, 30);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.key, card.fingerprint]);
  /* 2026-11-01 — nach der Antwort: der Satz zu einer Möglichkeit, unter der gewählten und unter jeder richtigen (✓/✗, nie nur Farbe). */
  const said = (i: number, right: boolean, chosen: boolean, choice?: ChoiceMark): ReactNode => {
    const text = reveal === undefined ? '' : (card.feedback?.[i] ?? '').trim();
    if (text === '' || (!right && !chosen)) return null;
    /* 2026-11-04 (Prompt 15) — unter einer übersehenen richtigen: bernsteinfarben, ohne ✓ (sie wurde nicht gewählt). */
    if (choice === 'missed') {
      return (
        <div className="cg-option-said is-missed" data-option-said="missed">
          <Markup text={text} />
        </div>
      );
    }
    return (
      <div className={`cg-option-said ${right ? 'is-right' : 'is-wrong'}`} data-option-said={right ? 'right' : 'wrong'}>
        <span className="cg-option-mark" aria-label={right ? answerWords(lang).right : answerWords(lang).wrong}>{right ? '✓' : '✗'}</span>
        <Markup text={text} />
      </div>
    );
  };

  const submit = (given: unknown) => { if (!shut) onSubmit(given); };
  /*
    2026-12-22 (WORKBENCH-ORDER.md §10) — THE CALCULATOR beside a field that asks for a number (or wherever the question says so): its
    results are dragged or tapped into the field, which follows its line until it is checked. Several gaps carry their own fields.
  */
  const multiGap = a.form === 'gap' && a.gaps !== undefined && a.pieces !== undefined;
  const typed = a.form === 'text' || a.form === 'number' || (a.form === 'gap' && !multiGap);
  const calc = useCalcField({
    key: card.key, name: card.label ?? cardNameOf(card), own: multiGap ? false : ownCalc ?? ownCalcOf(card), asks: cardAsksNumber(a), lang,
    text, setText, locked: shut, unit: a.form === 'number' ? a.unit : '', submit: () => submit(text), bare: !typed
  });
  const tap = (side: 'l' | 'r', at: number) => setPairing((was) => tapPair(was, side, at));
  /* Nach der Prüfung: „Dalej” an der Stelle von „Sprawdź” (oder dort, wo es stünde), gleich im Fokus. */
  /* 2026-11-14 (Eigentümer: „noch immer verrutscht es“) — „Dalej“ bekommt den Fokus, OHNE dass die Seite dorthin rollt (es steht ohnehin im Bild, unten angeheftet). */
  const focusNext = useCallback((el: HTMLButtonElement | null) => { el?.focus({ preventScroll: true }); }, []);
  const next = reveal !== undefined && onNext !== undefined
    /* Ein eigener Schlüssel: React baut den Knopf neu, statt „Sprawdź” umzubeschriften — nur so greift `autoFocus`. */
    ? <button key="next" type="button" className="wk-btn cg-next" ref={focusNext} data-card-next="" onClick={onNext}>{nextLabel ?? t('common.next')}</button>
    : null;
  const nextRow = next === null ? null : <div className="cg-answer-actions">{next}</div>;
  /* what the bench of a lab question takes from the card around it (W10) */
  const lab = {
    ...(reveal === undefined ? {} : { reveal }), ...(onNext === undefined ? {} : { onNext }), ...(nextLabel === undefined ? {} : { nextLabel }),
    ...(onGraded === undefined ? {} : { onGraded }), ...(lead === undefined ? {} : { hints: lead }), autoFocus
  };

  /* 2026-12-27 (owner) — estimate, in the head, or with the calculator: seen at once, quiet, beside the answer. */
  const mode = card.mode === undefined ? null : <span className="cg-mode" data-card-mode={card.mode}>{t(`cogitaLearnRun.card.mode.${card.mode}`)}</span>;

  const body = ((): ReactNode => { switch (a.form) {
    case 'text':
    case 'number':
    case 'date':
    case 'gap': {
      /* 2026-11-01 — mehrere Lücken (oder Lücken zum Wählen): jede an ihrer Stelle im Text. */
      if (a.form === 'gap' && a.gaps !== undefined && a.pieces !== undefined) {
        return (
          <GapAnswer key={`${card.key}:${card.fingerprint}`} pieces={a.pieces} gaps={a.gaps} locked={shut} autoFocus={autoFocus}
            calc={{ key: card.key, name: card.label ?? cardNameOf(card), own: ownCalc ?? ownCalcOf(card), lang }}
            {...(reveal === undefined ? {} : { given: Array.isArray(reveal.given) ? reveal.given.map((g) => (typeof g === 'string' ? g : '')) : [], marks: reveal.outcome.marks ?? [] })}
            onSubmit={submit} action={next} />
        );
      }
      /* 2026-11-01 — ein Datum, wie es gelesen wird: steht etwas da, das sich nicht lesen lässt, zählt es nicht als Antwort. */
      const asked = a.form === 'date' ? dateAsked(a) : null;
      const reading = a.form === 'date' && text.trim() !== '' ? readDateAnswer(text) : null;
      const readText = reading === null ? '' : dateText(reading);
      return (
        <form className={`cg-answer${revealed}`} onSubmit={(e) => {
          e.preventDefault();
          if (a.form === 'date' && text.trim() !== '' && reading === null) { setUnread(true); return; }
          submit(text);
        }}>
          {a.form === 'gap' && <div className={`cg-prompt${a.shown.includes('\n') ? ' is-lines' : ''}`}><TexText text={a.shown} lines /></div>}
          {/* 2026-10-31 — jede Datumsfrage sagt, wie genau: das Jahr genügt, oder der Tag. */}
          {asked !== null && <p className="cg-precision" data-precision={asked}>{PRECISION_ASK[asked]}</p>}
          <div className="cg-row">
            {mode}
            <input ref={field} type="text" className={reveal === undefined ? undefined : reveal.outcome.correct ? 'is-right' : reveal.outcome.near === true || reveal.outcome.correctness > 0.5 ? 'is-near' : 'is-wrong'} inputMode={a.form === 'number' ? 'decimal' : undefined} value={text} disabled={shut}
              placeholder={asked !== null ? t(DATE_HINT[asked]) : a.form === 'number' ? (a.quantity === undefined ? t('cogitaLearnRun.card.number') : t('cogitaLearnRun.card.numberUnit')) : t('cogitaLearnRun.card.answerPlaceholder')}
              aria-label={asked !== null ? t('cogitaLearnRun.card.answerHow', { how: PRECISION_ASK[asked].toLowerCase() }) : t('cogitaLearnRun.card.answer')} aria-invalid={unread || undefined}
              onChange={(e) => { calc.cut(); setText(e.target.value); setUnread(false); }} autoComplete="off" autoCapitalize="off" spellCheck={false} {...calc.input} />
            {a.form === 'number' && a.unit !== '' && <span>{a.unit}</span>}
            {calc.button}
            {next ?? <button key="check" type="submit" className="wk-btn" disabled={shut}>{t('cogitaLearnRun.card.check')}</button>}
          </div>
          {/* Wie das Datum gelesen wird — nur, wenn es anders aussieht als getippt („1829 11" → listopad 1829). */}
          {a.form === 'date' && reveal === undefined && readText !== '' && readText !== text.trim() && <p className="cg-date-read" data-date-read="">= {readText}</p>}
          {unread && reveal === undefined && <p className="cg-date-problem" role="alert" data-date-unread="">{DATE_UNREAD}</p>}
        </form>
      );
    }
    case 'one':
      return (
        <div className={`cg-answer${revealed}`}>
          <div className={`cg-options${pictured ? ' has-drawings' : ''}`} role="radiogroup">
            {view.options.map((i) => {
              const g = reveal === undefined ? '' : glyph(i === a.correct, reveal.given === i);
              const button = (
                <button key={i} type="button" role="radio" aria-checked={(reveal?.given ?? chosen) === i} className={`cg-option${mark(i === a.correct, reveal?.given === i)}${reveal === undefined && chosen === i ? ' is-on' : ''}`} disabled={shut} onClick={() => submit(i)}>
                  <span className="cg-option-text">{pictured && <OptionDrawing text={card.optionDrawings?.[i] ?? ''} identity={`${card.key}:o${i}`} />}<RichText text={a.options[i] ?? ''} /></span>
                  {g !== '' && <span className="cg-option-mark" aria-label={g === '✓' ? answerWords(lang).right : answerWords(lang).wrong}>{g}</span>}
                </button>
              );
              /* 2026-11-01 — der Satz zur Möglichkeit steht unter ihr (in derselben Zelle — die Möglichkeiten bleiben gleich breit). */
              const note = said(i, i === a.correct, reveal?.given === i);
              return note === null ? button : <div key={i} className="cg-option-cell">{button}{note}</div>;
            })}
          </div>
          {nextRow}
        </div>
      );
    case 'many': {
      const words = choiceWords(lang);
      const none = noneWords(lang);
      const picked = pickedOf(a.options, reveal === undefined ? chosen : reveal.given) ?? many;
      const toggle = (i: number) => setMany((was) => togglePick(was, i));
      const noPick = picked.has(NONE_OF_THESE);
      const isOut = (i: number) => !shut && crossed.out.has(i);
      const box = (i: number) => (picked.has(i) ? '☑' : isOut(i) ? '☒' : '☐');
      const outNote = (i: number) => (isOut(i) ? <span className="cg-sr"> — {t('cogitaLearn.choice.out')}</span> : null);
      const hold = (i: number) => (shut ? {} : { ...crossed.holdOf(i), title: t('cogitaLearn.choice.outHow'), 'data-choice-out': isOut(i) ? '1' : '0' });
      const noneMark = reveal === undefined ? null : choiceMark(a.correct.length === 0, noPick);
      return (
        <div className={`cg-answer${revealed}`}>
          <div className={`cg-options${pictured ? ' has-drawings' : ''}`} role="group" aria-label={none.all}>
            {view.options.map((i) => {
              /* 2026-11-04 (Prompt 15) — nach der Prüfung die Entscheidung des Lernenden: übersehen ist bernsteinfarben, ohne ✓ (`choiceMarks.ts`). */
              const m = reveal === undefined ? null : choiceMark(a.correct.includes(i), picked.has(i));
              const g = m === null ? '' : CHOICE_GLYPH[m];
              const button = (
                <button key={i} type="button" className={`cg-option${m === null ? (picked.has(i) ? ' is-on' : isOut(i) ? ' is-out' : '') : CHOICE_CLASS[m]}`} aria-pressed={picked.has(i)} disabled={shut}
                  data-choice={m ?? undefined} {...hold(i)} onClick={(e) => { if (crossed.tapped(i, e)) toggle(i); }}>
                  <span aria-hidden>{box(i)}</span>
                  <span className="cg-option-text">{pictured && <OptionDrawing text={card.optionDrawings?.[i] ?? ''} identity={`${card.key}:o${i}`} />}<RichText text={a.options[i] ?? ''} />{outNote(i)}
                    {(m === 'missed' || m === 'left') && <span className={`cg-option-note${m === 'left' ? ' is-quiet' : ''}`}>{words[m]}</span>}
                  </span>
                  {m !== null && g !== '' && <span className="cg-option-mark" aria-label={words[m]}>{g}</span>}
                </button>
              );
              const note = m === null ? null : said(i, a.correct.includes(i), picked.has(i), m);
              return note === null ? button : <div key={i} className="cg-option-cell">{button}{note}</div>;
            })}
            {/* 2026-12-26 — „nichts davon": an every „many" question (its presence never gives the answer away), last in the group. */}
            <button type="button" className={`cg-option cg-option-none${noneMark === null ? (noPick ? ' is-on' : isOut(NONE_OF_THESE) ? ' is-out' : '') : CHOICE_CLASS[noneMark]}`} aria-pressed={noPick} disabled={shut}
              data-choice-none={noneMark ?? ''} {...hold(NONE_OF_THESE)} onClick={(e) => { if (crossed.tapped(NONE_OF_THESE, e)) toggle(NONE_OF_THESE); }}>
              <span aria-hidden>{box(NONE_OF_THESE)}</span>
              <span className="cg-option-text">{none.button}{outNote(NONE_OF_THESE)}{noneMark === 'missed' && <span className="cg-option-note">{none.missed}</span>}</span>
              {noneMark !== null && CHOICE_GLYPH[noneMark] !== '' && <span className="cg-option-mark" aria-label={words[noneMark]}>{CHOICE_GLYPH[noneMark]}</span>}
            </button>
          </div>
          {next ?? <button key="check" type="button" className="wk-btn" disabled={shut} onClick={() => submit([...many].sort((x, y) => x - y))}>{t('cogitaLearnRun.card.check')}</button>}
        </div>
      );
    }
    case 'truefalse': {
      const tf = (value: boolean, label: string) => {
        const g = reveal === undefined ? '' : glyph(a.value === value, reveal.given === value);
        return (
          <button type="button" aria-pressed={reveal === undefined && chosen !== undefined ? chosen === value : undefined} className={`cg-option${mark(a.value === value, reveal?.given === value)}${reveal === undefined && chosen === value ? ' is-on' : ''}`} disabled={shut} onClick={() => submit(value)}>
            <span className="cg-option-text">{label}</span>{g !== '' && <span className="cg-option-mark" aria-hidden>{g}</span>}
          </button>
        );
      };
      return (
        <div className={`cg-answer${revealed}`}>
          <div className="cg-options cg-options-two">{tf(true, t('cogitaLearnRun.card.trueLabel'))}{tf(false, t('cogitaLearnRun.card.falseLabel'))}</div>
          {nextRow}
        </div>
      );
    }
    case 'order':
      return (
        <div className={`cg-answer${revealed}`}>
          {/* Der Knopf steht zwischen der Liste und ihrem Ergebnis: „Dalej” bleibt genau dort, wo „Sprawdź” war. */}
          <OrderAnswer key={`${card.key}:${card.fingerprint}`} start={view.start} correct={a.items} locked={shut}
            {...(a.preview === undefined ? {} : { preview: a.preview, join: a.join ?? ' ' })}
            {...(reveal === undefined ? {} : { given: Array.isArray(reveal.given) ? reveal.given.map(String) : [] })} onOrder={setOrder}
            action={next ?? <button key="check" type="button" className="wk-btn" disabled={shut} onClick={() => submit(order)}>{t('cogitaLearnRun.card.check')}</button>} />
        </div>
      );
    case 'match': {
      const { pairs, pick } = pairing;
      if (reveal !== undefined) return <MatchResult card={card} given={reveal.given} leftOrder={view.left} next={next} />;
      /* Ein Paar trägt auf beiden Seiten dieselbe Nummer — gezählt in der Folge der linken Spalte, wie sie dasteht. */
      const lefts = view.left.filter((l) => pairs[l] !== undefined);
      const leftOf = (r: number) => lefts.find((l) => pairs[l] === r);
      const item = (side: 'l' | 'r', at: number, label: string, paired: number | undefined) => {
        const on = pick?.side === side && pick.at === at;
        const n = paired === undefined ? 0 : lefts.indexOf(paired) + 1;
        return (
          <button key={at} type="button" className={`cg-option${on ? ' is-on' : ''}${n > 0 ? ' is-paired' : ''}`} aria-pressed={on} disabled={shut}
            aria-label={n > 0 ? t('cogitaLearnRun.card.pairOf', { label, n }) : label} onClick={() => tap(side, at)}>
            {/* 2026-11-14 (Eigentümer: „das Skalieren“) — der Platz der Nummer ist immer da: ein Paar macht die Zeilen nicht breiter oder höher. */}<span className={`cg-match-n${n > 0 ? '' : ' is-empty'}`} aria-hidden>{n > 0 ? n : ''}</span><span className="cg-option-text"><RichText text={label} /></span>
          </button>
        );
      };
      return (
        <div className={`cg-answer${revealed}`}>
          <p className="cg-muted">{t('cogitaLearnRun.card.matchHint')}</p>
          <div className="cg-match">
            {/* 2026-10-27 — was die Spalten sind („Rok” — „Wydarzenie”). 2026-10-31 — beide Spalten gemischt, jede für sich. */}
            <div className="cg-match-side" data-match-side="left">{a.heads !== undefined && a.heads[0] !== '' && <span className="cg-match-head">{a.heads[0]}</span>}{view.left.map((i) => item('l', i, a.left[i]!, pairs[i] === undefined ? undefined : i))}</div>
            <div className="cg-match-side" data-match-side="right">{a.heads !== undefined && a.heads[1] !== '' && <span className="cg-match-head">{a.heads[1]}</span>}{view.right.map((j) => item('r', j, a.right[j]!, leftOf(j)))}</div>
          </div>
          <button type="button" className="wk-btn cg-check" disabled={shut || lefts.length === 0} onClick={() => submit(lefts.map((l) => [l, pairs[l]]))}>
            {lefts.length > 0 && lefts.length < a.left.length ? t('cogitaLearnRun.card.checkSome', { k: lefts.length, n: a.left.length }) : t('cogitaLearnRun.card.check')}
          </button>
        </div>
      );
    }
    case 'flash':
      return flipped || reveal !== undefined ? (
        <div className={`cg-answer${revealed}`}>
          {/* 2026-10-27 — ein Block je Zeile, kein <p>: der Zapis bringt seine eigenen Absätze mit (<p> in <p> ist kein HTML). */}
          <div className="cg-flash-back">{a.back.map((b, i) => <div key={i}><Markup text={b} /></div>)}</div>
          <div className="cg-row">
            {/* 2026-11-05 (Prompt 17) — die eigene Einschätzung zeigt sich wie eine Antwort: grün, rot mit kleinem Schütteln, teilweise. */}
            <button type="button" className={`cg-option${reveal?.given === 'knew' ? ' is-right is-hit' : ''}`} disabled={shut} onClick={() => submit('knew')}>{t('cogitaLearnRun.card.knew')}</button>
            <button type="button" className={`cg-option${reveal?.given === 'partly' ? ' is-on is-hit' : ''}`} disabled={shut} onClick={() => submit('partly')}>{t('cogitaLearnRun.card.partly')}</button>
            <button type="button" className={`cg-option${reveal?.given === 'not' ? ' is-wrong is-hit' : ''}`} disabled={shut} onClick={() => submit('not')}>{t('cogitaLearnRun.card.notKnew')}</button>
          </div>
          {nextRow}
        </div>
      ) : (
        <button type="button" className="wk-btn" disabled={shut} onClick={() => setFlipped(true)}>{t('cogitaLearnRun.card.showAnswer')}</button>
      );
    case 'code':
      /* 2026-11-01 — eigene Datei: Beispiele vorher, die Fälle danach als Tabelle (`CodeAnswer.tsx`); 2026-12-23 (W10) — answered, on the bench. */
      return <div className={`cg-answer${revealed}`}><CodeAnswer key={`${card.key}:${card.fingerprint}`} card={card} locked={shut} onSubmit={submit} next={next} {...lab} /></div>;
    case 'build':
      /* 2026-11-01 — aus Kacheln bauen, mit der Vorschau darüber (`BuildAnswer.tsx`). */
      return (
        <div className={`cg-answer${revealed}`}>
          <BuildAnswer key={`${card.key}:${card.fingerprint}`} card={card} locked={shut} autoFocus={autoFocus}
            {...(reveal === undefined ? {} : { given: Array.isArray(reveal.given) ? reveal.given.map(String) : [], outcome: reveal.outcome })}
            onSubmit={submit} action={next} />
        </div>
      );
    case 'point':
      return (
        <div className={`cg-answer${revealed}`}>
          {a.on === 'map' ? (
            /*
              2026-12-06 — die Karte aus OpenFreeMap mit der Beschreibung der Frage ("map": Blick, Bereich, Zoom, Ebenen — ohne Angabe ohne
              Namen); nach der Antwort die Lösung (grün) neben dem gewählten Ort.
            */
            <MapView spec={card.map ?? DEFAULT_POINT_MAP} size="tall" onPick={shut ? undefined : (at) => setPoint({ lat: at[0], lon: at[1] })}
              pick={pointGiven === null ? null : [pointGiven.lat, pointGiven.lon]}
              overlays={reveal === undefined || !('lat' in a.target) ? [] : [{ tone: 'solution', shape: { kind: 'circle', at: [a.target.lat, a.target.lon], r: a.target.r, label: '' } }]} />
          ) : <p className="cg-muted">{t('cogitaLearnRun.card.pointHint')}</p>}
          {next ?? <button key="check" type="button" className="wk-btn" disabled={shut || point === null} onClick={() => submit(point)}>{t('cogitaLearnRun.card.check')}</button>}
        </div>
      );
    case 'interactive':
      /* 2026-12-23 (W10) — a lab task is the bench (`LabQuestionBench.tsx`): full screen at once where the learner is on this card */
      return <div className={`cg-answer${revealed}`}><InteractiveAnswer key={`${card.key}:${card.fingerprint}`} card={card} disabled={shut} onSubmit={submit} {...lab} />{nextRow}</div>;
    /* 2026-11-22 (Homer-Einheit) — Lektüre: der Abschnitt aus der Bibliothek, Zeilen wählen, zuordnen, ein Mittel finden. */
    case 'lines':
    case 'label':
    case 'span':
      return <ReadingAnswer key={`${card.key}:${card.fingerprint}`} card={card} locked={shut} onSubmit={submit} action={next}
        {...(reveal === undefined ? {} : { reveal: { given: reveal.given, outcome: reveal.outcome } })} />;
  } })();
  /* 2026-12-22 — a question without a number field that still has the calculator (`"calculator": true`): its button under the answer. */
  const labelled = mode === null || typed || a.form === 'date' ? body : <><p className="cg-mode-line">{mode}</p>{body}</>;
  return typed || !calc.on ? labelled : <>{labelled}<div className="calc-beside">{calc.button}</div></>;
}

/**
 * 2026-10-31 — PAARE NACH DER PRÜFUNG, auf der eigenen Antwort: je linkes Stück, womit es verbunden wurde, ✓ oder ✗;
 * ein falsches (oder fehlendes) Paar nennt sein richtiges Gegenstück. Darüber, wie viele Paare stimmen.
 */
function MatchResult({ card, given, leftOrder, next }: { card: Card; given: unknown; leftOrder: readonly number[]; next: ReactNode }) {
  const t = useT();
  const a = card.answer;
  if (a.form !== 'match') return null;
  const mine = new Map<number, number>();
  for (const p of Array.isArray(given) ? given : []) if (Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number') mine.set(p[0], p[1]);
  const truth = new Map(a.pairs.map(([l, r]) => [l, r]));
  const right = a.pairs.filter(([l, r]) => mine.get(l) === r).length;
  return (
    <div className="cg-answer is-revealed">
      <p className="cg-order-count" data-match-count={right}>{t('cogitaLearnRun.card.pairsRight', { right, count: a.pairs.length })}</p>
      {a.heads !== undefined && (a.heads[0] !== '' || a.heads[1] !== '') && <div className="cg-match-row is-head" aria-hidden><span /><span>{a.heads[0]}</span><span>{a.heads[1]}</span></div>}
      <ul className="cg-match-result" data-match-result="">
        {leftOrder.map((l) => {
          const chosen = mine.get(l);
          const want = truth.get(l);
          const ok = chosen !== undefined && chosen === want;
          return (
            <li key={l} className={`cg-match-row ${ok ? 'is-right' : 'is-wrong'}`} data-match-pair={ok ? 'right' : chosen === undefined ? 'missing' : 'wrong'}>
              <span className="cg-option-mark" aria-label={ok ? t('cogitaLearnRun.card.right') : t('cogitaLearnRun.card.wrong')}>{ok ? '✓' : '✗'}</span>
              <span className="cg-match-left"><RichText text={a.left[l] ?? ''} /></span>
              <span className="cg-match-right">
                {chosen === undefined ? <em className="cg-muted">{t('cogitaLearnRun.card.noPair')}</em> : <span className={ok ? undefined : 'cg-struck'}><RichText text={a.right[chosen] ?? ''} /></span>}
                {!ok && want !== undefined && <span className="cg-match-fix">{t('cogitaLearnRun.card.rightIs')}<strong><RichText text={a.right[want] ?? ''} /></strong></span>}
              </span>
            </li>
          );
        })}
      </ul>
      {next}
    </div>
  );
}

/* -- Was richtig war ------------------------------------------------------------------------- */

/**
 * 2026-11-05 (Prompt 17) — der Anteil der Antwort („75 %"), in der Farbe des Anteils (rot → orange → gelb → grün).
 * 2026-12-25 (MOTION-ORDER §5: no run-up counters; M9: after an answer only the colour changes) — it stands at once, it no longer
 * counts up. `delay` is kept for the callers.
 */
function CountPercent({ value }: { value: number; delay: number }) {
  const target = Math.max(0, Math.min(1, value));
  return <span ref={scoreRef(target)} className="cg-count cg-score" data-count={Math.round(target * 100)}>{percent(target)}</span>;
}

/** Formen, deren Antwort nach der Prüfung mit ihren Marken stehen bleibt — dort steht das Ergebnis, nicht in einem langen Satz. */
const MARKED_FORMS: ReadonlySet<string> = new Set(['one', 'many', 'truefalse', 'order', 'match', 'build', 'code', 'lines', 'label', 'span']);

export function Verdict({ card, outcome, given, lib, extra, showGiven = true, marked = false }: {
  card: Card;
  outcome: Outcome;
  given: unknown;
  /** Die eigene Antwort noch einmal nennen — nicht, wo sie ohnehin sichtbar stehen bleibt. */
  showGiven?: boolean;
  /** 2026-10-31 — die eigene Antwort steht mit ✓/✗ darüber: Wahl, Reihenfolge und Paare brauchen dann keinen Satz „Poprawnie: …”. */
  marked?: boolean;
  lib?: CogitaLibrary;
  extra?: ReactNode;
}) {
  const t = useT();
  /* 2026-11-01 — „nah" auch, wo die Prüfung es sagt (ein Datum, jeder Teil höchstens um eins daneben). */
  /* 2026-12-26 — „nichts davon", obwohl etwas richtig war, ist nie „fast": die ganze Aussage stimmt nicht (der Anteil der Sätze zählt trotzdem). */
  const close = outcome.near === true || (outcome.correctness > 0.5 && !(card.answer.form === 'many' && choseNone(given)));
  const level = outcome.correct ? 'is-right' : close ? 'is-near' : 'is-wrong';
  const expected = outcome.expected ?? answerText(card);
  /* 2026-11-01 — verglichen mit einer Zeile ohne LaTeX, gezeigt, wie die Antwort geschrieben steht (mit Wzór). */
  const written = outcome.shown ?? expected;
  const a = card.answer;
  const others = a.form === 'text' || (a.form === 'gap' && a.gaps === undefined) ? a.accepted.filter((x) => x !== written && x.trim().toLowerCase() !== expected.trim().toLowerCase()) : [];
  /* 2026-11-01 — mehrere Lücken stehen mit ihren Marken im Text — dort das Ergebnis. */
  const onAnswer = marked && (MARKED_FORMS.has(a.form) || (a.form === 'gap' && a.gaps !== undefined));
  /* 2026-10-31 — zuerst das Thema der Frage („O czym”), dann, was sie zur Erklärung nennt; alles zugeklappt. */
  /* 2026-11-05 (Prompt 23, A1) — führen Folien einer Erzählung die Erklärung an, stehen sie zuerst (wie im Spieler gezeichnet); das Thema folgt wie bisher. */
  const lead = lib === undefined ? [] : leadingSlides(card.explain, (id) => isSlideEntity(lib, id));
  const explainIds = lib === undefined ? [] : [...lead, ...(card.about ?? []), ...card.explain.filter((x) => !lead.includes(x))];
  /* 2026-11-01 — richtig, aber mit Podpowiedź: das zählt weniger — und es steht da. */
  const hinted = outcome.correct && (outcome.hints ?? 0) > 0;
  /* 2026-11-05 (Prompt 17) — teilweise richtig: der Anteil zählt hoch, nachdem die Teile ihr Ergebnis gezeigt haben. */
  const parts = a.form === 'many' ? a.options.length : a.form === 'match' ? a.pairs.length : a.form === 'order' ? a.items.length : 0;
  const share = <CountPercent value={outcome.correctness} delay={Math.min(700, parts * 90)} />;
  const box = (
    <div className={`cg-verdict ${hinted ? 'is-near' : level}${!outcome.correct && outcome.answered ? ' is-score' : ''}`} ref={!outcome.correct && outcome.answered ? scoreRef(outcome.correctness) : undefined} role="status" data-verdict={outcome.correct ? 'right' : close ? 'near' : 'wrong'} data-hints={outcome.hints}>
      <strong><span aria-hidden>{outcome.correct ? '✓ ' : close ? '≈ ' : '✗ '}</span>{hinted ? rich(t('cogitaLearnRun.card.rightHinted'), { s: () => share }) : outcome.correct ? t('cogitaLearnRun.card.verdictRight') : close ? rich(t('cogitaLearnRun.card.almost'), { s: () => share }) : outcome.answered ? (outcome.correctness > 0 ? rich(t('cogitaLearnRun.card.wrongShare'), { s: () => share }) : t('cogitaLearnRun.card.verdictWrong')) : t('cogitaLearnRun.card.noAnswer')}</strong>
      {/* 2026-11-01 — ein Datum Teil für Teil: was stimmt, was nah ist, was nicht. */}
      {outcome.dateParts !== undefined && !outcome.correct && <DateParts parts={outcome.dateParts} />}
      {/* Die richtige Antwort steht da, grün — auch nach einem Treffer, samt der anderen, die auch gelten; bei markierten Antworten auf ihnen selbst. */}
      {!onAnswer && (
        <span>{t('cogitaLearnRun.card.correctIs')}<strong className="cg-expected"><TexText text={written} /></strong>
          {others.length > 0 && <>{t('cogitaLearnRun.card.also')}<span className="cg-expected"><TexText text={others.join(', ')} /></span></>}
          {showGiven && !outcome.correct && givenText(card, given) !== '' ? <>{t('cogitaLearnRun.card.yours')}{givenText(card, given)}</> : null}
        </span>
      )}
      {/* 2026-10-23 (Schritt 13) — z jakiego powodu, gdy nie chodzi o liczbę (jednostka innej wielkości). */}
      {outcome.note !== undefined && <span className="cg-verdict-note">{outcome.note}</span>}
      {outcome.mask !== undefined && !outcome.correct && (
        <span className="cg-diff" aria-label={t('cogitaLearnRun.card.diff')}>
          {spansOf(expected, outcome.mask).map((s, i) => <span key={i} className={`is-${s.level}`}>{s.text}</span>)}
        </span>
      )}
      {card.answer.form === 'code' && <CodeResult given={given} />}
      {card.answer.form === 'interactive' && <InteractiveReplay card={card} given={given} {...(lib === undefined ? {} : { lib })} />}
      {extra}
    </div>
  );
  /* 2026-11-01 — das Wyjaśnienie der Frage zuerst, aufgeklappt; dann die Einträge (zugeklappt). */
  const explanation = card.explanation === undefined || card.explanation.trim() === '' ? null : (
    <section className="cg-explanation" data-explanation="" aria-label={t('cogitaLearnRun.card.explanation')}>
      <Markup text={card.explanation} lib={lib} />
    </section>
  );
  return <>{box}{explanation}{lib !== undefined && <ExplainList lib={lib} ids={explainIds} />}</>;
}

/** Ein Eintrag in Kürze: sein Etikett und, was er sagt — eine Aussage ganz, andere Felder in Worten. */
export function EntityGlance({ lib, entity, onEntity }: { lib: CogitaLibrary; entity: Entity; onEntity: (id: string) => void }) {
  const look = lib.look;
  const fields = fieldsOf(entity, look).filter((f) => f.type !== 'ref' && f.type !== 'media' && f.type !== 'blocks').slice(0, 4);
  /* 2026-10-22 — eine Aussage erklärt mit ihren Bausteinen (dieselbe Zeichnung wie im Skryptorium); 2026-10-23: jeder Eintrag mit Feld blocks. */
  const statement = blocksField(entity, look) === undefined ? undefined : lib.entry(entity.id);
  if (statement !== undefined) return <div className="cg-card"><StatementCard entry={statement} look={lib.markupLook} prefix={`cg${entity.id.slice(0, 8)}-`} about /></div>;
  return (
    <div className="cg-card">
      {/* 2026-11-01 — der Name mit seinen Wzory gesetzt. */}
      <strong><button type="button" className="cg-ref" aria-label={labelOf(entity, look)} onClick={() => onEntity(entity.id)}><TexText text={labelOf(entity, look, 0, false, true)} /></button></strong>
      {fields.map((f) => {
        const text = fieldText(entity, f, look);
        return text === '' ? null : <span key={f.key} className="cg-muted">{f.label}: {f.type === 'markup' ? <Markup text={String(entity.data[f.key] ?? '')} lib={lib} /> : text}</span>;
      })}
    </div>
  );
}


/* -- Frage, Antwort, Urteil ------------------------------------------------------------------- */

export function CardFace({ card, rule, lib, onAnswered, onNext, nextLabel, head, foot, autoFocus = true, lang, stats, onSkip, skipExtra = false, arranged }: {
  card: Card;
  /** 2026-12-26 — the order of its parts, kept while the question waits unanswered (`Arranged`). */
  arranged?: Arranged;
  /**
   * 2026-11-10 (Eigentümer: „jede Kartenansicht bietet ‚Statistik dieser Karte‘, immer an derselben Stelle mit demselben Zeichen") —
   * die Antworten des Lernenden; ohne sie (kein Lernender) kein Knopf.
   */
  stats?: CardStats | null;
  /** 2026-11-04 (Prompt 15) — die Sprache der Baza; fehlt sie, aus `lib` (`baseLang`), sonst polnisch. */
  lang?: Lang;
  rule?: Partial<TextRule>;
  lib?: CogitaLibrary;
  /** Nach der Antwort: wie richtig, was gegeben wurde, wie lange es dauerte. */
  onAnswered: (outcome: Outcome, given: unknown, ms: number) => void;
  onNext?: () => void;
  nextLabel?: string;
  head?: ReactNode;
  foot?: ReactNode;
  /** 2026-10-21 — das Antwortfeld gleich fokussieren (nicht auf einer Szene, die gerade nicht dran ist). */
  autoFocus?: boolean;
  /**
   * 2026-12-19 (owner: "skip a question without any bad consequences") — a quiet „Pomiń” under the answer, only before answering.
   * The run decides what a skip means (`revision.skip`, `wmRuns.runSkip`, `challenge.skipAsk`); CardFace records nothing. Without it: no button.
   */
  onSkip?: () => void;
  /** 2026-12-26 — it is an extra question (after a mistake): the same quiet link says "Continue without this question"; it does not come back. */
  skipExtra?: boolean;
}) {
  const [done, setDone] = useState<{ outcome: Outcome; given: unknown } | null>(null);
  const [statsOpen, setStatsOpen] = useState(false);
  const fbCtx = useContext(CogitaContext);
  /* 2026-11-01 — wie viele Podpowiedzi schon aufgedeckt sind (eine nach der anderen, nur vor der Antwort). */
  const [hinted, setHinted] = useState(0);
  const started = useMemo(() => Date.now(), [card.key, card.fingerprint]);
  /* 2026-12-23 (W10) — a lab question's bench says by which card its answer is graded (the world's constraints) */
  const graded = useRef<Card | null>(null);
  useEffect(() => { setDone(null); setHinted(0); graded.current = null; }, [card.key, card.fingerprint]);
  const onGraded = useCallback((c: Card) => { graded.current = c.key === card.key ? c : null; }, [card.key]);
  /*
    2026-12-20 (owner: "performance issues during answering the question") — THE VERDICT FIRST. The right answer is in the card; what took
    long was everything that follows from an answer (progress, evidence for other cards, rewards, the map), done before the verdict was
    painted. Now the verdict is painted, then the host does its accounting (`onAnswered`); „Dalej" and leaving do it at once if it still
    waits — `flushSync`, so the host's next state is there when its newest `onNext` runs.
  */
  const accounting = useRef<AfterPaint | null>(null);
  useEffect(() => () => accounting.current?.flush(), []);
  const onNextNow = useRef(onNext);
  onNextNow.current = onNext;
  const goNext = useCallback(() => {
    if (accounting.current?.waiting === true) flushSync(() => accounting.current?.flush());
    onNextNow.current?.();
  }, []);
  /* 2026-12-20 — was unter dem Urteil stehen wird (die Erklärung mit ihren Dateien), holt sie, solange noch nachgedacht wird. */
  useExplainAhead(card);
  const hints = card.hints ?? [];
  /*
    2026-11-05 (Prompt 17) — WOHER DIE ANTWORT KAM (der gedrückte Knopf, das Feld): von dort steigt „+N" zum Zähler auf
    (`rewardBus.ts`). Und: wird diese Karte eben utrwalona, zeigt sie es einmal („Utrwalone", ein kleiner Stern).
  */
  const pressed = useRef<Element | null>(null);
  const [burst, setBurst] = useState<number | null>(null);
  useEffect(() => onKnown((key) => { if (key === card.key) setBurst(Date.now()); }), [card.key]);
  useEffect(() => {
    if (burst === null) return undefined;
    const t = window.setTimeout(() => setBurst(null), 1700);
    return () => window.clearTimeout(t);
  }, [burst]);
  const tScope = useT();
  const L = lang ?? (lib === undefined ? tScope.lang : baseLang(lib));
  const t = tFor(L);
  const MW = motionWords(L);

  /* 2026-12-22 — the question's own `"calculator"` (a card made from a question carries its id), inside what the base says. */
  const ownCalc = ownCalcOf(card) ?? lib?.entity(card.question)?.data.calculator;

  return (
    <BaseCalcScope lib={lib ?? fbCtx?.lib}>
    <section className="cg-face" aria-live="polite" data-card={card.key} data-form={card.answer.form}
      onPointerDownCapture={(e) => { pressed.current = (e.target as Element | null)?.closest?.('button, input, textarea, [role="radio"]') ?? null; }}
      onKeyDownCapture={(e) => { if (e.key === 'Enter' || e.key === ' ') pressed.current = e.target as Element; }}>
      {burst !== null && <span key={burst} className="cg-known-burst" data-known-burst="" aria-hidden><RewardIcon name="star" />{MW.known}</span>}
      {burst !== null && <span className="cg-sr" role="status">{MW.known}</span>}
      {stats != null && (
        <button type="button" className={`cg-face-stats${statsOpen ? ' is-on' : ''}`} aria-expanded={statsOpen} onClick={() => setStatsOpen((v) => !v)}
          title={t('cogitaLearnRun.card.stats')} aria-label={t('cogitaLearnRun.card.stats')} data-card-stats={card.key}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 13.5h11M4.5 11V8M8 11V4.5M11.5 11V6.5" /></svg>
        </button>
      )}
      {/* 2026-11-20 (Eigentümer) — eine Rückmeldung zu dieser Karte für die KI, die die Baza baut (nur wer schreibt). */}
      <FeedbackButton lib={lib ?? fbCtx?.lib} target={cardTarget(card)} />
      {stats != null && statsOpen && <div className="cg-card-history cg-face-statsbox" data-card-stats-open=""><CardHistory marks={stats.marks()} {...(stats.spacing === undefined ? {} : { spacing: stats.spacing })} /></div>}
      {/* 2026-11-12 — two parts, `display: contents`: the question, and what the answer adds under it (wmRunFit.ts, QuestionScreen.tsx). */}
      <div className="cg-face-main">
      {head}
      {/* 2026-12-10 — the picture of the question (`questionDrawing.ts`): above the prompt, full screen on request, never graded. */}
      {card.drawing !== undefined && <CardDrawing text={card.drawing} identity={card.key} />}
      <CardPrompt parts={card.prompt} />
      {/* 2026-12-06 — eine Karte zur Frage („Co to za miejsce?"): unter der Frage; eine Frage „Pokaż na mapie" zeigt sie als Antwortfeld. */}
      {card.map !== undefined && card.answer.form !== 'point' && <MapView spec={card.map} />}
      {/*
        2026-11-01 — PODPOWIEDZI: eine nach der anderen, vor der Antwort; jede nimmt ein Viertel vom Höchsten dieser Antwort
        (die Kenntnis nimmt sie als teilweise richtig), und die Antwort sagt der Lehrerin, wie viele es waren.
      */}
      {hints.length > 0 && (hinted > 0 || done === null) && (
        <div className="cg-hints" data-hints={hints.length} data-hints-shown={hinted}>
          {hints.slice(0, hinted).map((h, i) => (
            <div key={i} className="cg-hint" data-hint={i + 1}>
              <span className="cg-hint-n">{t('cogitaLearnRun.card.hintN', { n: i + 1 })}</span>
              <Markup text={h} lib={lib} />
            </div>
          ))}
          {done === null && hinted < hints.length && (
            <button type="button" className="wk-link-btn cg-hint-btn" data-hint-next="" title={t('cogitaLearnRun.card.hintCost', { pct: Math.round(HINT_COST * 100) })}
              onClick={() => setHinted((n) => Math.min(hints.length, n + 1))}>
              {t('cogitaLearnRun.card.hintOf', { n: hinted + 1, all: hints.length })}
            </button>
          )}
        </div>
      )}
      {/* Die Antwort bleibt, wo sie war — gesperrt, mit ihren Marken; „Sprawdź” wird an seiner Stelle „Dalej” (2026-10-31). */}
      <AnswerInput card={card} autoFocus={autoFocus} {...(arranged === undefined ? {} : { arranged })} lang={L} calc={ownCalc} {...(done === null ? {} : { reveal: done })} onNext={onNext === undefined ? undefined : goNext} nextLabel={nextLabel}
        onGraded={onGraded} hints={{ all: hints, shown: hinted, more: () => setHinted((n) => Math.min(hints.length, n + 1)) }} onSubmit={(given) => {
        noteAnswerSource(pressed.current?.isConnected === true ? pressed.current : document.activeElement, card.key);
        const outcome = withHints(checkCard(graded.current ?? card, given, rule), hinted, HINT_COST);
        const ms = Date.now() - started;
        setDone({ outcome, given });
        accounting.current = afterPaint(() => onAnswered(outcome, given, ms));
      }} />
      {onSkip !== undefined && done === null && (
        <div className="cg-skip-row">
          <button type="button" className="wk-link-btn cg-skip" title={skipExtra ? t('cogitaLearnRun.card.skipExtraSays') : t('cogitaLearnRun.card.skipSays')} data-card-skip={skipExtra ? 'extra' : ''} onClick={onSkip}>{skipExtra ? t('cogitaLearnRun.card.skipExtra') : <>{t('cogitaLearnRun.card.skip')} ↷</>}</button>
        </div>
      )}
      </div>
      <div className="cg-face-after">
      {done !== null && <Verdict card={graded.current ?? card} outcome={done.outcome} given={done.given} lib={lib} showGiven={false} marked extra={<CalcWay qkey={card.key} />} />}
      {/* 2026-12-10 — nach der Antwort ein Kommentar zu dieser Karte (nur wer in der Baza schreibt; dasselbe Fenster wie das Zeichen oben). */}
      {done !== null && <FeedbackButton lib={lib ?? fbCtx?.lib} target={cardTarget(card)} after />}
      {foot}
      </div>
    </section>
    </BaseCalcScope>
  );
}
