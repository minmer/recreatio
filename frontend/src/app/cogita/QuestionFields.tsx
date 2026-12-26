/**
 * 2026-10-27 — EINE FRAGE SCHREIBEN: das eine Schema „Pytanie" (`questionTypes.ts`), so gezeigt, wie
 * man fragt. Oben der Rodzaj pytania (Knöpfe in vier Gruppen), darunter NUR die Felder dieser Art,
 * jedes in seiner Gestalt:
 * <code>
 *   Jedna / kilka z kilku   die Möglichkeiten, die richtigen angehakt (statt Nummern zu tippen); 2026-12-26 — bei „kilka z kilku"
 *                           auch „żadna nie jest dobra" (`"correct": []`)
 *   Prawda czy fałsz        das Zdanie und „prawdziwe / fałszywe"
 *   Połącz w pary           eine Tabelle mit zwei Spalten und ihren Nagłówki, eine Liste einfügen
 *                           („1410 – Grunwald" Zeile für Zeile), „Ile par naraz"
 *   Ułóż w kolejności       die Elemente in der richtigen Folge, mit ↑ ↓
 *   Odpowiedź słowami, Liczba, Data, Luka, Fiszka   die guten Antworten Zeile für Zeile
 *   Mapa, Kod, Rysunek      die gewöhnlichen Felder
 * </code>
 * Daneben (`QuestionPreview`, ausserhalb des Formulars: eine Karte hat selbst ein Formular) die
 * Karte, wie der Lernende sie sieht — bei einer langen Liste von Paaren Karte für Karte.
 */

import { useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { CardFace } from './CardFace';
import { questionCards, readAlternatives, readChoices } from './cards';
import { drawParams, paramsProblems, readParamsSpec, storedValues } from './generator';
import { paramsText } from './AnswerLog';
import { QuestionSamples } from './GeneratorSamples';
import { CogitaContext } from './ui';
import { ReadingFields } from './reading/ReadingFields';
import { choicesOf, GAP, noneRight, QUESTION_GROUPS, QUESTION_TYPES, SHOW_MAX, pairsOf, parsePairs, questionProblems, questionType, rawList, showOf } from './questionTypes';
import type { FieldDef } from './schema';
import type { CogitaLibrary } from './store';
import { TexText } from '../ui/tex/Tex';
import { useT } from '../core/i18n';
import { str } from './cardBasics';

type Put = (key: string, value: unknown) => void;
/** Ein gewöhnliches Feld des Rodzaj (mit dem Editor des Eintrags), auf Wunsch mit anderer Beschriftung. */
type Field = (key: string, over?: Partial<FieldDef>) => ReactNode;

/* Leer ist keine Null (`Number('')` wäre 0 — die erste Möglichkeit plötzlich richtig). */
const numbers = (v: unknown): number[] => (Array.isArray(v) ? v : [v]).map((x) => (typeof x === 'number' ? x : str(x).trim() === '' ? Number.NaN : Number(str(x)))).filter((n) => Number.isInteger(n) && n >= 0);

export function QuestionFields({ id, data, writes, onSet, field }: { id: string; data: Readonly<Record<string, unknown>>; writes: boolean; onSet: Put; field: Field }) {
  const t = useT();
  const type = questionType(data.form);
  const problems = questionProblems(data);
  const switchTo = (form: string) => {
    onSet('form', form);
    /* Jedna z kilku hat EINE richtige: von mehreren bleibt die erste. */
    const marked = numbers(data.correct);
    if (form === 'one' && marked.length > 1) onSet('correct', marked.slice(0, 1));
    /* 2026-12-26 — „keine ist gut" gibt es nur bei „kilka z kilku". */
    if (form !== 'many' && noneRight(data)) onSet('correct', undefined);
  };
  return (
    <div className="cg cg-question" data-question-editor={type.form}>
      <fieldset className="cg-qtype">
        <legend>{t('cogitaEditQuestion.type')}</legend>
        {QUESTION_GROUPS.map((g) => (
          <div key={g.id} className="cg-qtype-group">
            <span className="cg-qtype-name">{g.label}</span>
            <div className="cg-chips">
              {QUESTION_TYPES.filter((qt) => qt.group === g.id).map((qt) => (
                <button key={qt.form} type="button" className={`cg-chip${qt.form === type.form ? ' is-on' : ''}`} aria-pressed={qt.form === type.form} disabled={!writes} data-form={qt.form}
                  onClick={() => switchTo(qt.form)}>{qt.label}</button>
              ))}
            </div>
          </div>
        ))}
        <span className="cg-muted">{type.says}</span>
      </fieldset>

      {field('prompt', { label: type.prompt, says: type.form === 'gap' ? t('cogitaEditQuestion.gapSays') : undefined })}

      {(type.form === 'text' || type.form === 'number' || type.form === 'date' || type.form === 'gap') && (
        <Rows label={type.form === 'gap' ? t('cogitaEditQuestion.answersGap') : t('cogitaEditQuestion.answers')} add={t('cogitaEditQuestion.add.answer')} values={rawList(data.answers)} writes={writes}
          placeholder={(i) => (type.form === 'number' ? (i === 0 ? t('cogitaEditQuestion.ph.number') : t('cogitaEditQuestion.ph.otherNumber')) : type.form === 'date' ? t('cogitaEditQuestion.ph.date') : i === 0 ? t('cogitaEditQuestion.ph.answer') : t('cogitaEditQuestion.ph.otherAnswer'))}
          min={type.form === 'gap' ? 0 : 1} onChange={(v) => onSet('answers', v)} />
      )}
      {type.form === 'text' && <TextRuleChecks data={data} writes={writes} onSet={onSet} />}
      {type.form === 'number' && <div className="cg-qmore">{field('unit')}{field('quantity')}{field('tolerance')}{field('relative')}</div>}
      {type.form === 'date' && <div className="cg-qmore">{field('precision')}{field('tolerance')}</div>}
      {type.form === 'gap' && <GapChoices data={data} writes={writes} onSet={onSet} />}
      {(type.form === 'one' || type.form === 'many') && <Choices id={id} data={data} many={type.form === 'many'} writes={writes} onSet={onSet} />}
      {type.form === 'many' && <Sentences data={data} writes={writes} onSet={onSet} share={field('share')} />}
      {type.form === 'truefalse' && (
        <fieldset className="cg-row cg-qtruth">
          <legend>{t('cogitaEditQuestion.truth')}</legend>
          <label className="pe-check"><input type="radio" name={`q-truth-${id}`} checked={data.value === true} disabled={!writes} onChange={() => onSet('value', true)} /><span>{t('cogitaEditQuestion.true')}</span></label>
          <label className="pe-check"><input type="radio" name={`q-truth-${id}`} checked={data.value === false} disabled={!writes} onChange={() => onSet('value', false)} /><span>{t('cogitaEditQuestion.false')}</span></label>
        </fieldset>
      )}
      {type.form === 'match' && <Pairs data={data} writes={writes} onSet={onSet} />}
      {/* 2026-11-01 — Fassungen einer Liste mit denselben Paaren teilen ihre Antworten. */}
      {type.form === 'match' && <div className="cg-qmore">{field('share')}</div>}
      {type.form === 'order' && <Rows label={t('cogitaEditQuestion.orderItems')} add={t('cogitaEditQuestion.add.item')} values={rawList(data.items)} writes={writes} ordered min={2} placeholder={(i) => `${i + 1}.`} onChange={(v) => onSet('items', v)} />}
      {type.form === 'order' && <PreviewChoice data={data} writes={writes} onSet={onSet} optional />}
      {type.form === 'build' && <Build data={data} writes={writes} onSet={onSet} />}
      {/* 2026-11-22 (Homer-Einheit) — Lektüre: Werk und Stelle der Bibliothek, die richtigen Zeilen, Rollen, Bereiche (`reading/`). */}
      {(type.form === 'lines' || type.form === 'label' || type.form === 'span') && <ReadingFields form={type.form} data={data} writes={writes} onSet={onSet} />}
      {type.form === 'flash' && <Rows label={t('cogitaEditQuestion.back')} add={t('cogitaEditQuestion.add.line')} values={rawList(data.back)} writes={writes} min={1} placeholder={() => t('cogitaEditQuestion.ph.back')} onChange={(v) => onSet('back', v)} />}
      {(type.form === 'point' || type.form === 'interactive') && type.fields.map((key) => <div key={key}>{field(key)}</div>)}
      {type.form === 'code' && (
        <>
          {['task', 'starter'].map((key) => <div key={key}>{field(key)}</div>)}
          <JsonArea label={t('cogitaEditQuestion.code.tests')} value={data.tests} writes={writes} rows={5}
            hint={t('cogitaEditQuestion.code.testsHint')}
            onChange={(v) => onSet('tests', v)} />
          {['createInput', 'reference', 'cases'].map((key) => <div key={key}>{field(key)}</div>)}
        </>
      )}

      {/* 2026-11-01 — für jede Art: Podpowiedzi vor der Antwort, das Wyjaśnienie danach. */}
      <Rows label={t('cogitaEditQuestion.hints')} add={t('cogitaEditQuestion.add.hint')} values={rawList(data.hints)} writes={writes} min={0} placeholder={(i) => (i === 0 ? t('cogitaEditQuestion.ph.hint') : t('cogitaEditQuestion.ph.hintMore'))} onChange={(v) => onSet('hints', v)} />
      {field('explanation')}
      <Params data={data} writes={writes} onSet={onSet} />
      {/* 2026-12-07 — wie lange sie im Vergleich braucht (Vorgabe 1): in Zawody wachsen ihre Uhren und das Bonusfenster mit. */}
      {/* 2026-12-21 — und wie schwer sie ist: beides zusammen sagt, wie viele Punkte sie bringt. */}
      <div className="cg-qmore" data-question-time="">{field('difficulty')}{field('time')}</div>
      {/* 2026-11-01 — die Teile der Frage mit anderen Fragen teilen (Paare und Sätze haben „share" schon oben). */}
      {type.form !== 'many' && type.form !== 'match' && (
        <details className="cg-qshare" data-question-share="" open={str(data.share).trim() !== '' || str(data.fact).trim() !== ''}>
          <summary>{t('cogitaEditQuestion.share')}</summary>
          <span className="cg-muted">{type.form === 'gap' ? t('cogitaEditQuestion.shareGap') : ''}{t('cogitaEditQuestion.shareHint')}</span>
          {field('share')}
          {type.form !== 'gap' && field('fact')}
        </details>
      )}

      {problems.length > 0 && (
        <ul className="cg-qmissing" aria-label={t('cogitaEditQuestion.missing')}>
          {problems.map((p) => <li key={p} className="wk-warn">{p}</li>)}
        </ul>
      )}
    </div>
  );
}

/** Zeilen einer Liste (gute Antworten, Elemente, Rückseite) — leere bleiben stehen, bis gespeichert wird. */
function Rows({ label, add, values, writes, placeholder, onChange, ordered = false, min }: {
  label: string; add: string; values: readonly string[]; writes: boolean; placeholder: (i: number) => string;
  onChange: (v: string[]) => void; ordered?: boolean; min: number;
}) {
  const t = useT();
  const rows = values.length >= Math.max(1, min) ? [...values] : [...values, ...Array.from({ length: Math.max(1, min) - values.length }, () => '')];
  const set = (next: string[]) => onChange(next);
  const move = (i: number, by: -1 | 1) => {
    const next = [...rows];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    set(next);
  };
  return (
    <fieldset className="cg cg-qrows">
      <legend>{label}</legend>
      {rows.map((v, i) => (
        <div key={i} className="cg-qrow">
          {ordered && <span className="cg-qnum" aria-hidden="true">{i + 1}.</span>}
          <input value={v} disabled={!writes} placeholder={placeholder(i)} aria-label={t('cogitaEditQuestion.rowAria', { label, n: i + 1 })} onChange={(e) => set(rows.map((x, j) => (j === i ? e.target.value : x)))} />
          {ordered && writes && <button type="button" className="wk-link-btn" aria-label={t('cogitaEditQuestion.up')} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>}
          {ordered && writes && <button type="button" className="wk-link-btn" aria-label={t('cogitaEditQuestion.down')} disabled={i === rows.length - 1} onClick={() => move(i, 1)}>↓</button>}
          {writes && rows.length > Math.max(1, min) && <button type="button" className="wk-link-btn" aria-label={t('cogitaEditQuestion.removeN', { n: i + 1 })} onClick={() => set(rows.filter((_, j) => j !== i))}>×</button>}
        </div>
      ))}
      {writes && <button type="button" className="wk-link-btn" onClick={() => set([...rows, ''])}>{t('cogitaEditQuestion.addRow', { what: add })}</button>}
    </fieldset>
  );
}

/** Die Möglichkeiten mit ihrem Haken — die richtigen werden angeklickt, nicht als Nummern getippt. */
function Choices({ id, data, many, writes, onSet }: { id: string; data: Readonly<Record<string, unknown>>; many: boolean; writes: boolean; onSet: Put }) {
  const t = useT();
  const raw = rawList(data.options);
  const rows = raw.length >= 2 ? raw : [...raw, ...Array.from({ length: 2 - raw.length }, () => '')];
  const marked = numbers(data.correct).filter((i) => i < rows.length);
  /* 2026-12-26 — „keine davon ist gut" ist gesagt (`"correct": []`) — nichts angehakt und nichts gesagt heisst: noch nicht fertig. */
  const none = noneRight(data);
  /* 2026-11-01 — ein Satz je Möglichkeit, an derselben Stelle (leer: keiner); er wandert mit, wenn eine Möglichkeit wegfällt. */
  const said = rows.map((_r, i) => rawList(data.feedback)[i] ?? '');
  const [notes, setNotes] = useState(said.some((x) => x.trim() !== ''));
  const write = (options: string[], correct: number[], feedback: string[] = said, noneNow: boolean = none && correct.length === 0) => {
    onSet('options', options);
    onSet('correct', correct.length > 0 || noneNow ? [...new Set(correct)].sort((a, b) => a - b) : undefined);
    if (feedback.some((x) => x.trim() !== '') || Array.isArray(data.feedback)) onSet('feedback', feedback.slice(0, options.length));
  };
  return (
    <fieldset className="cg cg-qrows" data-question-choices="">
      <legend>{many ? t('cogitaEditQuestion.choicesMany') : t('cogitaEditQuestion.choicesOne')}</legend>
      {rows.map((v, i) => (
        <div key={i} className="cg-qrow-wrap">
          <div className="cg-qrow">
            <input type={many ? 'checkbox' : 'radio'} name={`q-correct-${id}`} checked={marked.includes(i)} disabled={!writes} aria-label={t('cogitaEditQuestion.optionGood', { n: i + 1 })}
              onChange={() => write(rows, many ? (marked.includes(i) ? marked.filter((x) => x !== i) : [...marked, i]) : [i])} />
            <input value={v} disabled={!writes} placeholder={t('cogitaEditQuestion.optionPh', { n: i + 1 })} aria-label={t('cogitaEditQuestion.option', { n: i + 1 })} onChange={(e) => write(rows.map((x, j) => (j === i ? e.target.value : x)), marked)} />
            {writes && rows.length > 2 && (
              <button type="button" className="wk-link-btn" aria-label={t('cogitaEditQuestion.removeOption', { n: i + 1 })}
                onClick={() => write(rows.filter((_, j) => j !== i), marked.filter((x) => x !== i).map((x) => (x > i ? x - 1 : x)), said.filter((_, j) => j !== i))}>×</button>
            )}
          </div>
          {notes && (
            <input className="cg-qnote" value={said[i] ?? ''} disabled={!writes} placeholder={marked.includes(i) ? t('cogitaEditQuestion.whyGood') : t('cogitaEditQuestion.whyNot')}
              aria-label={t('cogitaEditQuestion.optionNote', { n: i + 1 })} onChange={(e) => write(rows, marked, said.map((x, j) => (j === i ? e.target.value : x)))} />
          )}
        </div>
      ))}
      {many && (
        <label className="pe-check" data-question-none="">
          <input type="checkbox" checked={none} disabled={!writes} onChange={() => write(rows, [], said, !none)} />
          <span>{t('cogitaEditQuestion.choicesNone')}</span>
        </label>
      )}
      <div className="cg-row">
        {writes && <button type="button" className="wk-link-btn" onClick={() => write([...rows, ''], marked, [...said, ''])}>{t('cogitaEditQuestion.addOption')}</button>}
        {!notes && writes && <button type="button" className="wk-link-btn" data-question-feedback="" onClick={() => setNotes(true)}>{t('cogitaEditQuestion.addNotes')}</button>}
      </div>
    </fieldset>
  );
}

/**
 * 2026-11-01 — DIE LÜCKEN EINES TEXTES, jede mit ihrer Auswahl: was falsch zur Wahl steht (mit `|` getrennt); leer —
 * die Lücke wird getippt. Die Lücken kommen aus dem Text (`[[…]]`), in ihrer Folge.
 */
function GapChoices({ data, writes, onSet }: { data: Readonly<Record<string, unknown>>; writes: boolean; onSet: Put }) {
  const t = useT();
  const words = [...String(data.prompt ?? '').matchAll(GAP)].map((m) => m[1]!.trim());
  const lists = readChoices(data.choices);
  if (words.length === 0) return null;
  const write = (i: number, text: string) => {
    const next = words.map((_w, j) => (j === i ? text.split('|').map((x) => x.trim()).filter((x) => x !== '') : lists[j] ?? []));
    while (next.length > 0 && next[next.length - 1]!.length === 0) next.pop();
    onSet('choices', next.length === 0 ? undefined : next);
  };
  return (
    <fieldset className="cg cg-qrows" data-question-gaps={words.length}>
      <legend>{t('cogitaEditQuestion.gaps')}</legend>
      {words.map((w, i) => (
        <label key={i} className="cg-qrow cg-qgap">
          <span className="cg-qnum">{i + 1}.</span>
          <span className="cg-qgap-word"><TexText text={w} /></span>
          <input value={(lists[i] ?? []).join(' | ')} disabled={!writes} placeholder={t('cogitaEditQuestion.gapPh')}
            aria-label={t('cogitaEditQuestion.gapWrong', { n: i + 1 })} onChange={(e) => write(i, e.target.value)} />
        </label>
      ))}
      <span className="cg-muted">{t('cogitaEditQuestion.gapHint')}</span>
    </fieldset>
  );
}

/** 2026-11-01 — wie das Gelegte (Gebaute) darüber steht: als Wzór, als Text — bei „Ułóż w kolejności" auch gar nicht. */
function PreviewChoice({ data, writes, onSet, optional = false }: { data: Readonly<Record<string, unknown>>; writes: boolean; onSet: Put; optional?: boolean }) {
  const t = useT();
  const value = data.preview === 'math' || data.preview === 'text' ? data.preview : optional ? '' : 'math';
  return (
    <div className="cg-qmore" data-question-preview-mode={value}>
      <label className="wk-field">
        <span>{t('cogitaEditQuestion.preview')}</span>
        <select value={value} disabled={!writes} onChange={(e) => onSet('preview', e.target.value === '' ? undefined : e.target.value)}>
          {optional && <option value="">{t('cogitaEditQuestion.previewNone')}</option>}
          <option value="math">{t('cogitaEditQuestion.previewMath')}</option>
          <option value="text">{t('cogitaEditQuestion.previewText')}</option>
        </select>
      </label>
      {value !== '' && (
        <label className="wk-field">
          <span>{t('cogitaEditQuestion.join')}</span>
          <input value={typeof data.join === 'string' ? data.join : ' '} disabled={!writes} placeholder={t('cogitaEditQuestion.space')} onChange={(e) => onSet('join', e.target.value === ' ' ? undefined : e.target.value)} />
        </label>
      )}
    </div>
  );
}

/** 2026-11-01 — ZBUDUJ Z KAFELKÓW: die Kacheln der Antwort in ihrer Folge, die zu viel, andere richtige Folgen, die Vorschau. */
function Build({ data, writes, onSet }: { data: Readonly<Record<string, unknown>>; writes: boolean; onSet: Put }) {
  const t = useT();
  const alternatives = readAlternatives(data.alternatives);
  const [alt, setAlt] = useState(alternatives.map((a) => a.join(' | ')).join('\n'));
  useEffect(() => { setAlt(readAlternatives(data.alternatives).map((a) => a.join(' | ')).join('\n')); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [JSON.stringify(data.alternatives ?? null)]);
  return (
    <>
      <Rows label={t('cogitaEditQuestion.tiles')} add={t('cogitaEditQuestion.add.tile')} values={rawList(data.items)} writes={writes} ordered min={1} placeholder={(i) => (i === 0 ? t('cogitaEditQuestion.ph.tile') : `${i + 1}.`)} onChange={(v) => onSet('items', v)} />
      <Rows label={t('cogitaEditQuestion.extraTiles')} add={t('cogitaEditQuestion.add.tile')} values={rawList(data.extra)} writes={writes} min={0} placeholder={() => t('cogitaEditQuestion.ph.extraTile')} onChange={(v) => onSet('extra', v)} />
      <label className="wk-field">
        <span>{t('cogitaEditQuestion.alternatives')}</span>
        <textarea rows={2} value={alt} disabled={!writes} placeholder="$B$ | $=$ | $A$" onChange={(e) => {
          setAlt(e.target.value);
          const next = readAlternatives(e.target.value);
          onSet('alternatives', next.length === 0 ? undefined : next);
        }} />
      </label>
      <PreviewChoice data={data} writes={writes} onSet={onSet} />
    </>
  );
}

/**
 * 2026-11-01 — DATEN IN EIGENER GESTALT (JSON): als Text bearbeitet; gespeichert wird, was sich lesen lässt — sonst
 * steht der Fehler darunter, und nichts ändert sich.
 */
function JsonArea({ label, value, writes, rows = 3, hint, onChange }: { label: string; value: unknown; writes: boolean; rows?: number; hint?: string; onChange: (v: unknown) => void }) {
  const t = useT();
  const shown = (v: unknown): string => (v === undefined || v === null ? '' : typeof v === 'string' ? v : JSON.stringify(v, null, 1).replace(/\n\s*/g, ' '));
  const [text, setText] = useState(shown(value));
  const [error, setError] = useState<string | null>(null);
  /* eslint-disable-next-line react-hooks/exhaustive-deps */
  useEffect(() => { if (error === null) setText(shown(value)); }, [JSON.stringify(value ?? null)]);
  return (
    <label className="wk-field cg-qjson">
      <span>{label}</span>
      <textarea rows={rows} value={text} disabled={!writes} spellCheck={false} aria-invalid={error !== null || undefined} onChange={(e) => {
        const typed = e.target.value;
        setText(typed);
        if (typed.trim() === '') { setError(null); onChange(undefined); return; }
        try { const v = JSON.parse(typed) as unknown; setError(null); onChange(v); } catch (err) { setError(err instanceof Error ? err.message : t('cogitaEditQuestion.json.notJson')); }
      }} />
      {error !== null ? <span className="wk-warn" role="alert">{t('cogitaEditQuestion.json.invalid', { error })}</span> : hint !== undefined && <span className="cg-muted">{hint}</span>}
    </label>
  );
}

/**
 * 2026-11-01 — PARAMETRY: Werte, die bei jedem Zeigen neu gezogen werden ({a} im Text), daraus Gerechnetes ({r}) und
 * Bedingungen für das Ziehen — mit einem Beispiel des Zugs und dem, was nicht stimmt.
 */
function Params({ data, writes, onSet }: { data: Readonly<Record<string, unknown>>; writes: boolean; onSet: Put }) {
  const t = useT();
  const spec = readParamsSpec(data);
  const [round, setRound] = useState(0);
  /* 2026-11-03 — mit der Baza: auch Einträge (`entry`, `entries`) werden gezogen. */
  const cg = useContext(CogitaContext);
  const world = cg === null ? undefined : cg.lib.genWorld();
  const sample = useMemo(() => (spec === null ? null : drawParams(spec, Math.random, undefined, world)), [JSON.stringify([data.params, data.let, data.require]), round, cg?.lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const problems = useMemo(() => (spec === null ? [] : paramsProblems(spec, Math.random, world)), [JSON.stringify([data.params, data.let, data.require]), cg?.lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <details className="cg-qparams" open={spec !== null} data-question-params={spec?.params.length ?? 0}>
      <summary>{t('cogitaEditQuestion.params')}</summary>
      <JsonArea label={t('cogitaEditQuestion.paramsLabel')} value={data.params} writes={writes} rows={3}
        hint={t('cogitaEditQuestion.paramsHint')}
        onChange={(v) => onSet('params', v)} />
      <JsonArea label={t('cogitaEditQuestion.letLabel')} value={data.let} writes={writes} rows={2}
        hint={t('cogitaEditQuestion.letHint')}
        onChange={(v) => onSet('let', v)} />
      <Rows label={t('cogitaEditQuestion.require')} add={t('cogitaEditQuestion.add.condition')} values={rawList(data.require)} writes={writes} min={0} placeholder={() => t('cogitaEditQuestion.ph.require')} onChange={(v) => onSet('require', v)} />
      {sample !== null && sample.held && (
        <p className="cg-muted" data-params-sample="">
          {t('cogitaEditQuestion.example')} {paramsText(storedValues(spec!, sample.values), (id) => { const e = cg?.lib.entity(id); return e === undefined ? null : cg!.lib.label(e); })}{' '}
          <button type="button" className="wk-link-btn" onClick={() => setRound((r) => r + 1)}>{t('cogitaEditQuestion.drawAgain')}</button>
        </p>
      )}
      {problems.map((p) => <p key={p} className="wk-warn">{p}</p>)}
    </details>
  );
}

/** 2026-11-03 — wie streng ein getippter Text verglichen wird: ohne Leerzeichen, Indizes (₂, ²) wie normale Ziffern. */
function TextRuleChecks({ data, writes, onSet }: { data: Readonly<Record<string, unknown>>; writes: boolean; onSet: Put }) {
  const t = useT();
  const rule = data.rule !== null && typeof data.rule === 'object' && !Array.isArray(data.rule) ? (data.rule as Record<string, unknown>) : {};
  const set = (key: 'spaces' | 'scripts', on: boolean) => {
    const { [key]: _drop, ...rest } = rule;
    const next = on ? { ...rest, [key]: true } : rest;
    onSet('rule', Object.keys(next).length === 0 ? undefined : next);
  };
  return (
    <fieldset className="cg-row cg-qrule" data-question-rule="">
      <legend>{t('cogitaEditQuestion.rule')}</legend>
      <label className="pe-check"><input type="checkbox" checked={rule.spaces === true} disabled={!writes} onChange={(e) => set('spaces', e.target.checked)} /><span>{t('cogitaEditQuestion.spaces')}</span></label>
      <label className="pe-check"><input type="checkbox" checked={rule.scripts === true} disabled={!writes} onChange={(e) => set('scripts', e.target.checked)} /><span>{t('cogitaEditQuestion.scripts')}</span></label>
    </fieldset>
  );
}

/**
 * PARY: zwei Spalten mit ihren Nagłówki, eine Liste zum Einfügen und „Ile par naraz" — eine lange
 * Liste (40 Jahre und Ereignisse) zeigt je Karte nur ein paar Paare, und jedes Paar hat seine Karte.
 */
function Pairs({ data, writes, onSet }: { data: Readonly<Record<string, unknown>>; writes: boolean; onSet: Put }) {
  const t = useT();
  const left = rawList(data.left);
  const right = rawList(data.right);
  const rows: [string, string][] = Array.from({ length: Math.max(left.length, right.length, 2) }, (_, i) => [left[i] ?? '', right[i] ?? '']);
  const write = (next: readonly (readonly [string, string])[]) => { onSet('left', next.map((r) => r[0])); onSet('right', next.map((r) => r[1])); };
  const [paste, setPaste] = useState('');
  const parsed = useMemo(() => parsePairs(paste), [paste]);
  const count = pairsOf(data).length;
  const show = showOf(data, count);
  const leftName = str(data.leftLabel).trim() || t('cogitaEditQuestion.leftSide');
  const rightName = str(data.rightLabel).trim() || t('cogitaEditQuestion.rightSide');
  return (
    <fieldset className="cg cg-qpairs" data-question-pairs="">
      <legend>{t('cogitaEditQuestion.pairs')}</legend>
      <div className="cg-qpair cg-qpair-head">
        <input value={str(data.leftLabel)} disabled={!writes} placeholder={t('cogitaEditQuestion.leftHeadPh')} aria-label={t('cogitaEditQuestion.leftHead')} onChange={(e) => onSet('leftLabel', e.target.value)} />
        <input value={str(data.rightLabel)} disabled={!writes} placeholder={t('cogitaEditQuestion.rightHeadPh')} aria-label={t('cogitaEditQuestion.rightHead')} onChange={(e) => onSet('rightLabel', e.target.value)} />
        <span />
      </div>
      {rows.map(([l, r], i) => (
        <div key={i} className="cg-qpair">
          <input value={l} disabled={!writes} placeholder={leftName} aria-label={`${leftName} ${i + 1}`} onChange={(e) => write(rows.map((x, j) => (j === i ? [e.target.value, x[1]] : x)))} />
          <input value={r} disabled={!writes} placeholder={rightName} aria-label={`${rightName} ${i + 1}`} onChange={(e) => write(rows.map((x, j) => (j === i ? [x[0], e.target.value] : x)))} />
          {writes && rows.length > 2 ? <button type="button" className="wk-link-btn" aria-label={t('cogitaEditQuestion.removePair', { n: i + 1 })} onClick={() => write(rows.filter((_, j) => j !== i))}>×</button> : <span />}
        </div>
      ))}
      {writes && <button type="button" className="wk-link-btn" onClick={() => write([...rows, ['', '']])}>{t('cogitaEditQuestion.addPair')}</button>}
      {writes && (
        <details className="cg-qpaste">
          <summary>{t('cogitaEditQuestion.paste')}</summary>
          <textarea rows={5} value={paste} aria-label={t('cogitaEditQuestion.pasteList')} placeholder={t('cogitaEditQuestion.pastePh')} onChange={(e) => setPaste(e.target.value)} />
          <span className="cg-muted">{t('cogitaEditQuestion.pasteHint')}</span>
          <button type="button" className="wk-btn" disabled={parsed.length === 0}
            onClick={() => { write([...rows.filter((x) => x[0].trim() !== '' || x[1].trim() !== ''), ...parsed.map((p): [string, string] => [p.left, p.right])]); setPaste(''); }}>
            {t('cogitaEditQuestion.addPairs', { count: parsed.length })}
          </button>
        </details>
      )}
      <label className="wk-field cg-qshow">
        <span>{t('cogitaEditQuestion.showPairs')}</span>
        <input type="number" min={2} max={SHOW_MAX} step={1} value={typeof data.show === 'number' ? data.show : ''} disabled={!writes} placeholder={t('cogitaEditQuestion.all')}
          onChange={(e) => onSet('show', e.target.value === '' ? undefined : Math.max(2, Math.min(SHOW_MAX, Math.round(Number(e.target.value)))))} />
      </label>
      <span className="cg-muted" data-pairs-count={count}>
        {t('cogitaEditQuestion.pairCount', { count })}{show === null
          ? t('cogitaEditQuestion.pairsAll')
          : t('cogitaEditQuestion.pairsShow', { show, others: show - 1 })}
      </span>
    </fieldset>
  );
}

/**
 * 2026-11-01 — „KILKA Z KILKU": jedes Zdanie zählt für sich. „Ile zdań naraz" gibt jedem Satz seine Karte (wie die
 * Paare); „Wspólne zdania" lässt mehrere Fassungen der Frage dieselben Sätze teilen.
 */
function Sentences({ data, writes, onSet, share }: { data: Readonly<Record<string, unknown>>; writes: boolean; onSet: Put; share: ReactNode }) {
  const t = useT();
  const count = choicesOf(data).options.length;
  const show = showOf(data, count);
  return (
    <div className="cg-qmore" data-question-sentences="">
      <label className="wk-field cg-qshow">
        <span>{t('cogitaEditQuestion.showSentences')}</span>
        <input type="number" min={2} max={SHOW_MAX} step={1} value={typeof data.show === 'number' ? data.show : ''} disabled={!writes} placeholder={t('cogitaEditQuestion.all')}
          onChange={(e) => onSet('show', e.target.value === '' ? undefined : Math.max(2, Math.min(SHOW_MAX, Math.round(Number(e.target.value)))))} />
      </label>
      {share}
      <span className="cg-muted" data-sentences-count={count}>
        {t('cogitaEditQuestion.sentences')}
        {show === null || count < 3
          ? t('cogitaEditQuestion.sentencesAll')
          : t('cogitaEditQuestion.sentencesShow', { show, others: show - 1 })}
      </span>
    </div>
  );
}

/**
 * TAK ZOBACZY TO UCZĄCY SIĘ — die Karte (oder die Karten) dieser Frage, beantwortbar, nichts wird
 * gespeichert. Steht neben dem Formular, nicht darin: die Karte hat ihr eigenes.
 */
export function QuestionPreview({ id, data, lib }: { id: string; data: Readonly<Record<string, unknown>>; lib: CogitaLibrary }) {
  const t = useT();
  const [round, setRound] = useState(0);
  const text = JSON.stringify(data);
  /* 2026-11-03 — mit der Baza (`genWorld`): ein Generator zieht auch Einträge. */
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cards = useMemo(() => questionCards({ id, kinds: ['question'], data: { ...data } }, `podglad:${round}`, lib.genWorld()), [id, text, round, lib, lib.revision]);
  const card = cards.length === 0 ? undefined : cards[round % cards.length];
  return (
    <section className="cg-card cg-qpreview" data-question-preview={cards.length}>
      <div className="cg-row-between">
        <strong>{t('cogitaEditQuestion.previewTitle')}</strong>
        {card !== undefined && (
          <span className="cg-row">
            {cards.length > 1 && <span className="cg-muted">{t('cogitaEditQuestion.cardOf', { n: (round % cards.length) + 1, of: cards.length })}</span>}
            <button type="button" className="wk-link-btn" onClick={() => setRound((r) => r + 1)}>{cards.length > 1 ? t('cogitaEditQuestion.nextCard') : t('cogitaEditQuestion.again')}</button>
          </span>
        )}
      </div>
      {card === undefined
        ? <span className="cg-muted">{t('cogitaEditQuestion.incomplete')}</span>
        : <CardFace key={`${card.key}:${round}`} card={card} lib={lib} autoFocus={false} onAnswered={() => undefined} />}
      {/* 2026-11-03 — z generatorem: dziesięć zadań z odpowiedziami i ile losowań odrzucono. */}
      {readParamsSpec(data) !== null && <QuestionSamples id={id} data={data} lib={lib} />}
    </section>
  );
}
