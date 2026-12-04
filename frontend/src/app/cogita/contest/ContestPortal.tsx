/**
 * 2026-12-04 (Eigentümer: „eine wirklich grosse Statistik: Punkte über die ganze Sitzung, richtige Antworten, wer die längste Serie
 * hatte … wo man verschiedene Dinge anschauen kann") — DIE STATISTIK DER ZAWODY, im Pult (nur der Gastgeber sieht sie).
 *
 * <code>
 *   Überblick     Fragen, Personen, Antworten, Anteil richtig, mittlere Zeit; die Höhepunkte (Serie, schnell, genau, zuerst,
 *                 schwerste und leichteste Frage)
 *   Verlauf       Punkte oder Platz nach jeder aufgedeckten Frage — alle als feine graue Linien, eine gewählte Person hervor
 *   Personen      je Person die Zahlen; aufgeklappt: jede Frage mit Antwort, Zeit, Punkten
 *   Fragen        je Frage: wie viele richtig, Zeiten, wer am schnellsten, die häufigste falsche Antwort; aufgeklappt: die Frage
 *                 mit der Verteilung der Antworten
 *   Rohdaten      jede Person × Frage, so wie es geschah (`rawRows`), als CSV
 * </code>
 *
 * Alles wird aus dem Strom gerechnet (`contestStats.ts`) — dieselben Zahlen bei jedem Öffnen, auch nach einer Zusammenführung.
 */

import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react';

import { useT } from '../../core/i18n';
import { saveBlob } from '../../core/platform';
import { Icon } from '../../ui/icons';
import { Segment } from '../../ui/Segment';
import { TexText } from '../../ui/tex/Tex';
import { useWidth } from '../../ui/useWidth';
import type { Card } from '../cardBasics';
import { checkCard } from '../cards';
import { clipTex } from '../texClip';
import { QuestionView, shownGiven } from './ContestBits';
import type { ContestState, Tally } from './contestModel';
import { rawCsv, rawRows, sessionStats, type PersonStats, type QuestionStats, type RawRow, type SessionStats } from './contestStats';

const check = (card: Card, given: unknown): number => checkCard(card, given).correctness;
const sec = (ms: number | null): string => (ms === null ? '–' : (ms / 1000).toFixed(1));
const pct = (x: number | null): string => (x === null ? '–' : `${Math.round(x * 100)}%`);
const promptOf = (card: Card | undefined): string => (card === undefined ? '' : clipTex(card.prompt.map((p) => p.text).join(' ').replace(/\s+/g, ' '), 90));

export function StatsPortal({ state, cardOf }: { state: ContestState; cardOf: (key: string | null, index: number) => Card | undefined }) {
  const t = useT();
  const rows = useMemo(() => rawRows(state, check, cardOf), [state, cardOf]);
  const stats = useMemo(() => sessionStats(state, rows), [state, rows]);
  const [focus, setFocus] = useState<string | null>(null);
  const [open, setOpen] = useState<{ kind: 'person' | 'question'; id: string } | null>(null);
  const chosen = focus ?? stats.people[0]?.person ?? null;

  const download = async () => {
    const head = ['question', 'card', 'form', 'name', 'person', 'device', 'present', 'startsAt', 'deadline', 'shownAt', 'answeredAt', 'deviceReactionMs', 'rttMs', 'pausedMs', 'reactionMs', 'answer', 'answerJson', 'correctness', 'correct', 'late', 'points']; // i18n-ignore
    const text = rawCsv(rows, head, (r) => { const card = cardOf(r.cardKey, r.question); return card === undefined || r.given === undefined ? '' : shownGiven(card, r.given); });
    await saveBlob(new Blob(['﻿', text], { type: 'text/csv;charset=utf-8' }), `${(state.config?.title ?? 'contest').replace(/[^\p{L}\p{N}]+/gu, '-')}-raw.csv`);
  };

  if (rows.length === 0) return <p className="wk-empty">{t('contest.portal.empty')}</p>;
  const h = stats.highlights;
  return (
    <div className="cg-stats cg-ct-portal" data-contest-portal={rows.length}>
      <section className="cg-ct-tiles" aria-label={t('contest.portal.overview')}>
        <Tile label={t('contest.portal.questions')} value={String(stats.totals.questions)} />
        <Tile label={t('contest.portal.people')} value={String(stats.totals.people)} />
        <Tile label={t('contest.portal.answers')} value={String(stats.totals.answers)} />
        <Tile label={t('contest.portal.correctShare')} value={pct(stats.totals.share)} />
        <Tile label={t('contest.portal.avgTime')} value={t('contest.award.seconds', { s: sec(stats.totals.avg) })} />
      </section>

      <section className="cg-ct-highlights" aria-label={t('contest.portal.highlights')}>
        {h.streak !== null && <Highlight icon="bolt" label={t('contest.portal.hiStreak')} who={h.streak.name} value={t('contest.award.times', { n: h.streak.bestStreak })} />}
        {h.fastest !== null && <Highlight icon="clock" label={t('contest.portal.hiFastest')} who={h.fastest.name} value={t('contest.award.seconds', { s: sec(h.fastest.avgCorrect) })} />}
        {h.accurate !== null && <Highlight icon="check" label={t('contest.portal.hiAccurate')} who={h.accurate.name} value={pct(h.accurate.accuracy)} />}
        {h.firsts !== null && <Highlight icon="star" label={t('contest.portal.hiFirsts')} who={h.firsts.name} value={String(h.firsts.firsts)} />}
        {h.hardest !== null && <Highlight icon="alert" label={t('contest.portal.hiHardest')} who={t('contest.portal.questionNo', { n: h.hardest.index + 1 })} value={pct(h.hardest.share)} />}
        {h.easiest !== null && h.easiest.index !== h.hardest?.index && <Highlight icon="up" label={t('contest.portal.hiEasiest')} who={t('contest.portal.questionNo', { n: h.easiest.index + 1 })} value={pct(h.easiest.share)} />}
      </section>

      {stats.timeline.size > 0 && <Timeline stats={stats} chosen={chosen} onChoose={setFocus} />}

      <section className="cg-card">
        <h3>{t('contest.portal.peopleTitle')}</h3>
        <div className="cg-ct-scroll">
          <table className="cg-ct-table" data-contest-portal-people={stats.people.length}>
            <thead><tr>
              <th>#</th><th>{t('contest.panel.colName')}</th><th className="is-num">{t('contest.panel.colPoints')}</th><th className="is-num">{t('contest.portal.colRight')}</th><th className="is-num">{t('contest.portal.colAccuracy')}</th>
              <th className="is-num">{t('contest.portal.colStreak')}</th><th className="is-num">{t('contest.panel.colFirsts')}</th><th className="is-num">{t('contest.portal.colAvg')}</th><th className="is-num">{t('contest.portal.colBest')}</th><th className="is-num">{t('contest.portal.colMissed')}</th>
            </tr></thead>
            <tbody>
              {stats.people.map((p) => (
                <PersonRow key={p.person} p={p} rows={rows} cardOf={cardOf} open={open?.kind === 'person' && open.id === p.person}
                  onToggle={() => setOpen((was) => (was?.kind === 'person' && was.id === p.person ? null : { kind: 'person', id: p.person }))} onChart={() => setFocus(p.person)} />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="cg-card">
        <h3>{t('contest.portal.questionsTitle')}</h3>
        <div className="cg-ct-scroll">
          <table className="cg-ct-table" data-contest-portal-questions={stats.questions.length}>
            <thead><tr>
              <th>#</th><th>{t('contest.portal.colQuestion')}</th><th className="is-num">{t('contest.portal.colAnswered')}</th><th>{t('contest.portal.colShare')}</th><th className="is-num">{t('contest.portal.colAvg')}</th>
              <th className="is-num">{t('contest.portal.colMedian')}</th><th>{t('contest.portal.colFastest')}</th><th>{t('contest.portal.colCommonWrong')}</th>
            </tr></thead>
            <tbody>
              {stats.questions.map((q) => (
                <QuestionRow key={q.index} q={q} card={cardOf(q.cardKey, q.index) ?? state.reveals.get(q.index)?.card} open={open?.kind === 'question' && open.id === String(q.index)}
                  onToggle={() => setOpen((was) => (was?.kind === 'question' && was.id === String(q.index) ? null : { kind: 'question', id: String(q.index) }))} />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="cg-card cg-ct-raw">
        <h3>{t('contest.portal.rawTitle')}</h3>
        <p className="cg-muted">{t('contest.portal.rawSays', { count: rows.length })}</p>
        <button type="button" className="wk-btn wk-btn-line" onClick={() => void download()} data-contest-csv=""><Icon name="download" /> {t('contest.portal.download')}</button>
      </section>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return <div className="cg-ct-tile"><span className="cg-muted">{label}</span><strong>{value}</strong></div>;
}

function Highlight({ icon, label, who, value }: { icon: 'bolt' | 'clock' | 'check' | 'star' | 'alert' | 'up'; label: string; who: string; value: string }) {
  const t = useT();
  return (
    <div className="cg-ct-high">
      <Icon name={icon} />
      <span className="cg-muted">{label}</span>
      <strong>{who || t('contest.someone')}</strong>
      <span>{value}</span>
    </div>
  );
}

function PersonRow({ p, rows, cardOf, open, onToggle, onChart }: { p: PersonStats; rows: readonly RawRow[]; cardOf: (key: string | null, index: number) => Card | undefined; open: boolean; onToggle: () => void; onChart: () => void }) {
  const t = useT();
  const mine = open ? rows.filter((r) => r.person === p.person) : [];
  return (
    <>
      <tr className={`cg-ct-click${open ? ' is-open' : ''}${p.removed ? ' is-gone' : ''}`} data-contest-stat-person={p.person}>
        <td>{p.place ?? '–'}</td>
        <td>
          <button type="button" className="wk-link-btn" aria-expanded={open} onClick={onToggle}>{p.name || t('contest.someone')}</button>
          {p.devices > 1 && <span className="cg-tag" title={t('contest.portal.devicesSays')}>{t('contest.portal.devices', { count: p.devices })}</span>}
          {p.removed && <span className="cg-tag">{t('contest.portal.removed')}</span>}
          <button type="button" className="wk-icon-btn is-small" onClick={onChart} aria-label={t('contest.portal.showInChart', { name: p.name || t('contest.someone') })}><Icon name="flow" /></button>
        </td>
        <td className="is-num"><strong>{p.points}</strong></td>
        <td className="is-num">{p.correct}/{p.answered}</td>
        <td className="is-num">{pct(p.accuracy)}</td>
        <td className="is-num">{p.bestStreak}</td>
        <td className="is-num">{p.firsts}</td>
        <td className="is-num">{sec(p.avgCorrect)}</td>
        <td className="is-num">{sec(p.fastest)}</td>
        <td className="is-num">{p.missed}{p.late > 0 && <span className="cg-muted"> +{t('contest.portal.late', { count: p.late })}</span>}</td>
      </tr>
      {open && (
        <tr className="cg-ct-detail"><td colSpan={10}>
          <table className="cg-ct-table is-inner">
            <thead><tr><th>#</th><th>{t('contest.portal.colAnswer')}</th><th>{t('contest.portal.colResult')}</th><th className="is-num">{t('contest.portal.colTime')}</th><th className="is-num">{t('contest.panel.colPoints')}</th></tr></thead>
            <tbody>
              {mine.map((r) => {
                const card = cardOf(r.cardKey, r.question);
                return (
                  <tr key={r.question}>
                    <td>{r.question + 1}</td>
                    <td>{!r.present ? <span className="cg-muted">{t('contest.portal.notThere')}</span> : r.device === null ? <span className="cg-muted">{t('contest.portal.noAnswer')}</span> : <TexText text={card === undefined ? JSON.stringify(r.given) : shownGiven(card, r.given) || '—'} />}</td>
                    <td>{r.device === null ? '' : r.late ? t('contest.now.late') : r.correct ? <span className="cg-ct-ok"><Icon name="check" /> {t('contest.now.right')}</span> : <span className="cg-ct-bad"><Icon name="x" /> {t('contest.now.wrong')}</span>}</td>
                    <td className="is-num">{sec(r.reaction)}{r.paused > 0 && <span className="cg-muted"> ({t('contest.portal.pausedFor', { s: sec(r.paused) })})</span>}</td>
                    <td className="is-num">{r.points ?? '–'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </td></tr>
      )}
    </>
  );
}

function QuestionRow({ q, card, open, onToggle }: { q: QuestionStats; card: Card | undefined; open: boolean; onToggle: () => void }) {
  const t = useT();
  const wrong = card === undefined ? null : q.given.find((g) => !g.correct) ?? null;
  const tally: Tally = q.given.map((g) => ({ given: g.given, count: g.count }));
  return (
    <>
      <tr className={`cg-ct-click${open ? ' is-open' : ''}`} data-contest-stat-question={q.index}>
        <td>{q.index + 1}</td>
        <td className="cg-ct-qcell"><button type="button" className="wk-link-btn" aria-expanded={open} onClick={onToggle}><TexText text={promptOf(card) || t('contest.portal.questionNo', { n: q.index + 1 })} /></button></td>
        <td className="is-num">{q.answered}/{q.present}</td>
        <td><span className="cg-ct-share"><span className="cg-ct-share-bar" ref={(el) => { el?.style.setProperty('--ct-fill', `${Math.round((q.share ?? 0) * 100)}%`); }} /><span>{pct(q.share)}</span></span></td>
        <td className="is-num">{sec(q.avg)}</td>
        <td className="is-num">{sec(q.median)}</td>
        <td>{q.fastest === null ? '–' : `${q.fastest.name || t('contest.someone')} · ${sec(q.fastest.ms)}`}</td>
        <td>{wrong === null || card === undefined ? '–' : <><TexText text={shownGiven(card, wrong.given) || '—'} /> <span className="cg-muted">×{wrong.count}</span></>}</td>
      </tr>
      {open && card !== undefined && (
        <tr className="cg-ct-detail"><td colSpan={8}>
          <div className="cg-ct-qdetail">
            <div className="cg-prompt"><TexText text={card.prompt.map((p) => p.text).join(' ')} lines /></div>
            <div className="ct-theme cg-ct-preview" data-ct-theme="studio"><QuestionView card={card} tally={tally} show="reveal" size="panel" /></div>
          </div>
        </td></tr>
      )}
    </>
  );
}

/* -- Der Verlauf ------------------------------------------------------------------------------------------------------- */

const PAD = { left: 44, right: 16, top: 14, bottom: 30 };

/**
 * PUNKTE ODER PLATZ NACH JEDER FRAGE: jede Person eine feine graue Linie, die gewählte blau mit Punkten (eine Reihe — keine
 * Farbe je Person); Zeiger und Pfeiltasten gehen Frage für Frage und zeigen den Wert der gewählten Person. Darunter die Tabelle.
 */
function Timeline({ stats, chosen, onChoose }: { stats: SessionStats; chosen: string | null; onChoose: (id: string) => void }) {
  const t = useT();
  const [box, width] = useWidth();
  const [mode, setMode] = useState<'points' | 'place'>('points');
  const [at, setAt] = useState<number | null>(null);
  const questions = [...new Set([...stats.timeline.values()].flatMap((l) => l.map((p) => p.question)))].sort((a, b) => a - b);
  const count = stats.people.length;
  const max = Math.max(1, ...[...stats.timeline.values()].flatMap((l) => l.map((p) => p.total)));
  const niceMax = (() => { const p = Math.pow(10, Math.floor(Math.log10(max))); const m = max / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; })();
  const w = Math.max(280, width);
  const hgt = 240;
  const x = (k: number) => PAD.left + (questions.length <= 1 ? 0 : (k / (questions.length - 1)) * (w - PAD.left - PAD.right));
  const y = (v: number) => (mode === 'points'
    ? PAD.top + (1 - v / niceMax) * (hgt - PAD.top - PAD.bottom)
    : PAD.top + ((v - 1) / Math.max(1, count - 1)) * (hgt - PAD.top - PAD.bottom));
  const valueOf = (p: { total: number; place: number }) => (mode === 'points' ? p.total : p.place);
  const path = (id: string) => (stats.timeline.get(id) ?? []).map((p) => `${questions.indexOf(p.question) === 0 ? 'M' : 'L'}${x(questions.indexOf(p.question)).toFixed(1)},${y(valueOf(p)).toFixed(1)}`).join(' ');
  const ticks = mode === 'points' ? [0, niceMax / 2, niceMax] : [1, Math.ceil(count / 2), count].filter((v, i, l) => l.indexOf(v) === i);
  const mine = chosen === null ? [] : stats.timeline.get(chosen) ?? [];
  const chosenName = stats.people.find((p) => p.person === chosen)?.name ?? '';
  const point = at === null ? null : mine.find((p) => p.question === questions[at]) ?? null;
  const pointer = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const k = Math.round(((e.clientX - r.left - PAD.left) / Math.max(1, w - PAD.left - PAD.right)) * (questions.length - 1));
    setAt(Math.max(0, Math.min(questions.length - 1, k)));
  };
  const key = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); setAt((a) => Math.min(questions.length - 1, (a ?? -1) + 1)); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); setAt((a) => Math.max(0, (a ?? questions.length) - 1)); }
  };
  return (
    <section className="cg-card cg-ct-timeline" data-contest-timeline={questions.length}>
      <div className="cg-row-between">
        <h3>{t('contest.portal.timelineTitle')}</h3>
        <span className="cg-row">
          <Segment now={mode} busy={false} onPick={setMode} options={[{ value: 'points', label: t('contest.portal.byPoints') }, { value: 'place', label: t('contest.portal.byPlace') }]} />
          <label className="cg-row"><span className="cg-muted">{t('contest.portal.highlightWho')}</span>
            <select value={chosen ?? ''} onChange={(e) => onChoose(e.target.value)}>{stats.people.map((p) => <option key={p.person} value={p.person}>{p.name || t('contest.someone')}</option>)}</select>
          </label>
        </span>
      </div>
      <div ref={box} className="cg-ct-chart">
        {width > 0 && (
          <svg width={w} height={hgt} viewBox={`0 0 ${w} ${hgt}`} role="img" tabIndex={0} aria-label={t('contest.portal.timelineSays', { name: chosenName || t('contest.someone') })}
            onPointerMove={pointer} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
            {ticks.map((v) => (
              <g key={v} className="cg-ct-grid">
                <line x1={PAD.left} x2={w - PAD.right} y1={y(v)} y2={y(v)} />
                <text x={PAD.left - 6} y={y(v) + 4} textAnchor="end">{Math.round(v)}</text>
              </g>
            ))}
            {questions.map((q, k) => (questions.length <= 12 || k % Math.ceil(questions.length / 12) === 0) && <text key={q} className="cg-ct-axis" x={x(k)} y={hgt - 10} textAnchor="middle">{q + 1}</text>)}
            {stats.people.filter((p) => p.person !== chosen).map((p) => <path key={p.person} className="cg-ct-line is-other" d={path(p.person)} />)}
            {chosen !== null && <path className="cg-ct-line is-chosen" d={path(chosen)} />}
            {mine.map((p) => <circle key={p.question} className="cg-ct-dot-mark" cx={x(questions.indexOf(p.question))} cy={y(valueOf(p))} r={4} />)}
            {at !== null && <line className="cg-ct-cross" x1={x(at)} x2={x(at)} y1={PAD.top} y2={hgt - PAD.bottom} />}
          </svg>
        )}
        {point !== null && at !== null && (
          <p className="cg-ct-tip" role="status">
            {t('contest.portal.tip', { n: (questions[at] ?? 0) + 1, name: chosenName || t('contest.someone'), points: point.total, place: point.place })}
          </p>
        )}
      </div>
      <details className="cg-ct-table-view">
        <summary>{t('contest.portal.asTable')}</summary>
        <div className="cg-ct-scroll">
          <table className="cg-ct-table">
            <thead><tr><th>{t('contest.panel.colName')}</th>{questions.map((q) => <th key={q} className="is-num">{q + 1}</th>)}</tr></thead>
            <tbody>{stats.people.map((p) => (
              <tr key={p.person}><td>{p.name || t('contest.someone')}</td>{questions.map((q) => { const v = stats.timeline.get(p.person)?.find((x2) => x2.question === q); return <td key={q} className="is-num">{v === undefined ? '–' : mode === 'points' ? v.total : v.place}</td>; })}</tr>
            ))}</tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
