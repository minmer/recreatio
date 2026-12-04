/**
 * 2026-12-04 (Eigentümer: „eine wirklich grosse Statistik: Punkte über die ganze Sitzung, richtige Antworten, wer die längste Serie
 * hatte … wo man verschiedene Dinge anschauen kann"; dann: „die Statistik am Ende auch auf der Leinwand und auf jedem Gerät, damit
 * ich wirklich sehe, wo ich stehe") — DIE STATISTIK DER ZAWODY, in drei Ansichten (`view`):
 *
 * <code>
 *   host      im Pult: alles, mit den gegebenen Antworten und den Rohdaten als CSV
 *   screen    auf der Leinwand am Ende: Überblick, Höhepunkte, Diagramme, Personen, Fragen — ohne einzelne Antworten
 *   device    auf jedem Gerät am Ende: zuerst „Du" (Platz, Punkte, Serie, Zeiten), dann dasselbe wie die Leinwand und die
 *             eigenen Antworten Frage für Frage
 * </code>
 *
 * <code>
 *   Überblick     Fragen, Personen, Antworten, Anteil richtig, mittlere Zeit; die Höhepunkte
 *   Diagramme     Verlauf · Punkte je Frage · Zeit · Richtig — wählbare Personen (`ContestCharts`)
 *   Personen      je Person die Zahlen; aufgeklappt: jede Frage mit Ergebnis, Zeit, Punkten (Antworten nur im Pult / die eigenen)
 *   Fragen        je Frage: richtig, Zeiten, wer am schnellsten, die häufigste falsche Antwort; aufgeklappt: die Frage mit der
 *                 Verteilung der Antworten (aus der gezählten Verteilung des Aufdeckens — die sehen alle)
 *   Rohdaten      (Pult) jede Person × Frage, so wie es geschah (`rawRows`), als CSV
 * </code>
 *
 * Alles wird aus dem Strom gerechnet (`contestStats.ts`) — dieselben Zahlen bei jedem Öffnen, auch nach einer Zusammenführung.
 * Ein Gerät sieht nie die Antworten der anderen; was es zeigt, sagte das Aufdecken allen.
 */

import { useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { saveBlob } from '../../core/platform';
import { Icon } from '../../ui/icons';
import { TexText } from '../../ui/tex/Tex';
import type { Card } from '../cardBasics';
import { checkCard } from '../cards';
import { clipTex } from '../texClip';
import { ContestCharts, usePicked } from './ContestCharts';
import { QuestionView, shownGiven } from './ContestBits';
import type { ContestState, Tally } from './contestModel';
import { rawCsv, rawRows, sessionStats, type PersonStats, type QuestionStats, type RawRow } from './contestStats';

const check = (card: Card, given: unknown): number => checkCard(card, given).correctness;
const sec = (ms: number | null): string => (ms === null ? '–' : (ms / 1000).toFixed(1));
const pct = (x: number | null): string => (x === null ? '–' : `${Math.round(x * 100)}%`);
const promptOf = (card: Card | undefined, max = 90): string => (card === undefined ? '' : clipTex(card.prompt.map((p) => p.text).join(' ').replace(/\s+/g, ' '), max));

export type PortalView = 'host' | 'screen' | 'device';

export function StatsPortal({ state, cardOf, view = 'host', me = null, own }: {
  state: ContestState;
  cardOf: (key: string | null, index: number) => Card | undefined;
  view?: PortalView;
  /** Die Person dieses Geräts (Ansicht `device`). */
  me?: string | null;
  /** Was dieses Gerät selbst antwortete (je Frage) — die einzige Antwort, die ein Gerät kennt. */
  own?: (index: number) => unknown;
}) {
  const t = useT();
  const rows = useMemo(() => rawRows(state, check, cardOf, me !== null && own !== undefined ? { person: me, given: own } : undefined), [state, cardOf, me, own]);
  const stats = useMemo(() => sessionStats(state, rows), [state, rows]);
  const [open, setOpen] = useState<{ kind: 'person' | 'question'; id: string } | null>(null);
  /* Wer am Anfang in den Diagrammen steht: auf dem Gerät „ich" und die Erste; auf der Leinwand die ersten drei; im Pult die Erste. */
  const initial = useMemo(() => {
    const top = stats.people.filter((p) => p.place !== null).map((p) => p.person);
    if (view === 'device' && me !== null) return [me, ...top.filter((p) => p !== me).slice(0, 1)];
    return top.slice(0, view === 'screen' ? 3 : 1);
  }, [stats.people, view, me]);
  const pick = usePicked(initial);
  const cardAt = (key: string | null, index: number): Card | undefined => state.reveals.get(index)?.card ?? cardOf(key, index);
  const askOf = (index: number) => promptOf(cardAt(stats.questions.find((q) => q.index === index)?.cardKey ?? null, index), 70);

  const download = async () => {
    const head = ['question', 'card', 'form', 'name', 'person', 'device', 'present', 'startsAt', 'deadline', 'shownAt', 'answeredAt', 'deviceReactionMs', 'rttMs', 'pausedMs', 'reactionMs', 'answer', 'answerJson', 'correctness', 'correct', 'late', 'points']; // i18n-ignore
    const text = rawCsv(rows, head, (r) => { const card = cardOf(r.cardKey, r.question); return card === undefined || r.given === undefined ? '' : shownGiven(card, r.given); });
    await saveBlob(new Blob(['﻿', text], { type: 'text/csv;charset=utf-8' }), `${(state.config?.title ?? 'contest').replace(/[^\p{L}\p{N}]+/gu, '-')}-raw.csv`);
  };

  if (rows.length === 0) return <p className="wk-empty">{t('contest.portal.empty')}</p>;
  const h = stats.highlights;
  const mine = me === null ? undefined : stats.people.find((p) => p.person === me);
  const toggle = (kind: 'person' | 'question', id: string) => setOpen((was) => (was?.kind === kind && was.id === id ? null : { kind, id }));
  return (
    <div className={`cg-stats cg-ct-portal is-${view}`} data-contest-portal={rows.length} data-contest-portal-view={view}>
      {view === 'device' && mine !== undefined && (
        <section className="cg-card cg-ct-you" aria-label={t('contest.portal.youTitle')} data-contest-you={mine.place ?? ''}>
          <h3>{t('contest.portal.youTitle')}</h3>
          <div className="cg-ct-tiles">
            <Tile label={t('contest.portal.youPlace')} value={mine.place === null ? '–' : t('contest.portal.placeOf', { place: mine.place, of: stats.people.length })} />
            <Tile label={t('contest.panel.colPoints')} value={String(mine.points)} />
            <Tile label={t('contest.portal.colRight')} value={`${mine.correct}/${mine.present}`} />
            <Tile label={t('contest.portal.colStreak')} value={String(mine.bestStreak)} />
            <Tile label={t('contest.portal.youAvg')} value={t('contest.award.seconds', { s: sec(mine.avgCorrect) })} />
            <Tile label={t('contest.panel.colFirsts')} value={String(mine.firsts)} />
          </div>
        </section>
      )}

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

      <ContestCharts stats={stats} rows={rows} picked={pick.picked} onAdd={pick.add} onRemove={pick.remove} promptOf={askOf} size={view === 'host' ? 'panel' : view} />

      {view === 'device' && me !== null && (
        <section className="cg-card">
          <h3>{t('contest.portal.yourAnswers')}</h3>
          <div className="cg-ct-scroll"><AnswerTable rows={rows.filter((r) => r.person === me)} cardOf={cardAt} stats={stats.questions} withPrompt /></div>
        </section>
      )}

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
                <PersonRow key={p.person} p={p} me={p.person === me} rows={rows} cardOf={cardAt} open={open?.kind === 'person' && open.id === p.person}
                  onToggle={() => toggle('person', p.person)} onChart={() => pick.add(p.person)} />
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
              <th className="is-num">{t('contest.portal.colMedian')}</th><th>{t('contest.portal.colFastest')}</th><th className="is-num">{t('contest.charts.colOpen')}</th><th>{t('contest.portal.colCommonWrong')}</th>
            </tr></thead>
            <tbody>
              {stats.questions.map((q) => (
                <QuestionRow key={q.index} q={q} card={cardAt(q.cardKey, q.index)} tally={view === 'host' ? q.given.map((g) => ({ given: g.given, count: g.count })) : state.reveals.get(q.index)?.tally ?? []}
                  open={open?.kind === 'question' && open.id === String(q.index)} onToggle={() => toggle('question', String(q.index))} />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {view === 'host' && (
        <section className="cg-card cg-ct-raw">
          <h3>{t('contest.portal.rawTitle')}</h3>
          <p className="cg-muted">{t('contest.portal.rawSays', { count: rows.length })}</p>
          <button type="button" className="wk-btn wk-btn-line" onClick={() => void download()} data-contest-csv=""><Icon name="download" /> {t('contest.portal.download')}</button>
        </section>
      )}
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

/** Die Fragen einer Person: Antwort (nur, wo sie bekannt ist), Ergebnis, Zeit, Punkte — mit `withPrompt` auch die Frage und der Anteil aller. */
function AnswerTable({ rows, cardOf, stats, withPrompt = false }: { rows: readonly RawRow[]; cardOf: (key: string | null, index: number) => Card | undefined; stats?: readonly QuestionStats[]; withPrompt?: boolean }) {
  const t = useT();
  return (
    <table className="cg-ct-table is-inner" data-contest-answers={rows.length}>
      <thead><tr><th>#</th>{withPrompt && <th>{t('contest.portal.colQuestion')}</th>}<th>{t('contest.portal.colAnswer')}</th><th>{t('contest.portal.colResult')}</th><th className="is-num">{t('contest.portal.colTime')}</th><th className="is-num">{t('contest.panel.colPoints')}</th>{stats !== undefined && <th className="is-num">{t('contest.portal.colShareAll')}</th>}</tr></thead>
      <tbody>
        {rows.map((r) => {
          const card = cardOf(r.cardKey, r.question);
          const q = stats?.find((x) => x.index === r.question);
          return (
            <tr key={r.question}>
              <td>{r.question + 1}</td>
              {withPrompt && <td className="cg-ct-qcell"><TexText text={promptOf(card, 70) || t('contest.portal.questionNo', { n: r.question + 1 })} /></td>}
              <td>{!r.present ? <span className="cg-muted">{t('contest.portal.notThere')}</span> : r.device === null ? <span className="cg-muted">{t('contest.portal.noAnswer')}</span> : r.given === undefined ? <span className="cg-muted">—</span> : <TexText text={card === undefined ? JSON.stringify(r.given) : shownGiven(card, r.given) || '—'} />}</td>
              <td>{r.device === null ? '' : r.late ? t('contest.now.late') : r.correct ? <span className="cg-ct-ok"><Icon name="check" /> {t('contest.now.right')}</span> : <span className="cg-ct-bad"><Icon name="x" /> {t('contest.now.wrong')}</span>}</td>
              <td className="is-num">{sec(r.reaction)}{r.paused > 0 && <span className="cg-muted"> ({t('contest.portal.pausedFor', { s: sec(r.paused) })})</span>}</td>
              <td className="is-num">{r.points ?? '–'}</td>
              {stats !== undefined && <td className="is-num">{pct(q?.share ?? null)}</td>}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function PersonRow({ p, me, rows, cardOf, open, onToggle, onChart }: { p: PersonStats; me: boolean; rows: readonly RawRow[]; cardOf: (key: string | null, index: number) => Card | undefined; open: boolean; onToggle: () => void; onChart: () => void }) {
  const t = useT();
  return (
    <>
      <tr className={`cg-ct-click${open ? ' is-open' : ''}${p.removed ? ' is-gone' : ''}${me ? ' is-me' : ''}`} data-contest-stat-person={p.person}>
        <td>{p.place ?? '–'}</td>
        <td>
          <button type="button" className="wk-link-btn" aria-expanded={open} onClick={onToggle}>{p.name || t('contest.someone')}</button>
          {me && <span className="cg-tag">{t('contest.view.yours')}</span>}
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
      {open && <tr className="cg-ct-detail"><td colSpan={10}><AnswerTable rows={rows.filter((r) => r.person === p.person)} cardOf={cardOf} /></td></tr>}
    </>
  );
}

/** Die häufigste falsche Antwort einer Frage — aus der gezählten Verteilung (mit der ganzen Karte geprüft). */
function commonWrong(card: Card | undefined, tally: Tally): { given: unknown; count: number } | null {
  if (card === undefined) return null;
  return tally.filter((g) => g.given !== undefined && g.given !== null && check(card, g.given) < 0.999).reduce<{ given: unknown; count: number } | null>((m, g) => (m === null || g.count > m.count ? g : m), null);
}

function QuestionRow({ q, card, tally, open, onToggle }: { q: QuestionStats; card: Card | undefined; tally: Tally; open: boolean; onToggle: () => void }) {
  const t = useT();
  const wrong = commonWrong(card, tally);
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
        <td className="is-num">{sec(q.open)}</td>
        <td>{wrong === null || card === undefined ? '–' : <><TexText text={shownGiven(card, wrong.given) || '—'} /> <span className="cg-muted">×{wrong.count}</span></>}</td>
      </tr>
      {open && card !== undefined && (
        <tr className="cg-ct-detail"><td colSpan={9}>
          <div className="cg-ct-qdetail">
            <div className="cg-prompt"><TexText text={card.prompt.map((p) => p.text).join(' ')} lines /></div>
            <div className="ct-theme cg-ct-preview" data-ct-theme="studio"><QuestionView card={card} tally={tally} show="reveal" size="panel" /></div>
          </div>
        </td></tr>
      )}
    </>
  );
}
