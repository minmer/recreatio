/**
 * 2026-12-04 (Eigentümer: „in den Diagrammen eine bestimmte Person wählen, um ihre Entwicklung zu sehen; Diagramme, wie viele
 * Punkte es für jede Frage gab, wer am schnellsten antwortete, wie lange die Fragen waren … einfach, klar, aber befriedigend")
 * — DIE DIAGRAMME DER ZAWODY, auf Pult, Leinwand und jedem Gerät dieselben.
 *
 * <code>
 *   Verlauf     Punkte (oder Platz) nach jeder Frage — alle als feine graue Linien, die gewählten Personen in Farbe
 *   Punkte      je Frage: grau, was die Beste bekam; farbig, was jede gewählte Person bekam
 *   Zeit        je Frage: grau, wie lange sie offen war (die Rundenuhr); Strich = Median; ◆ = schnellste richtige Antwort;
 *               ● gewählte Person richtig, ○ falsch
 *   Richtig     je Frage: grau, welcher Anteil richtig war; darunter je gewählte Person ein Streifen ● richtig / ○ falsch
 * </code>
 *
 * Eine Sprache für alle vier: GRAU = alle, FARBE = die gewählten Personen (bis zu vier, die Farbe bleibt bei der Person,
 * solange sie gewählt ist — `Picked.slot`). Die Personen-Chips sind zugleich die Legende; jede Linie trägt am Ende den Namen.
 * Zeiger und Pfeiltasten gehen Frage für Frage (Hinweis mit allen Zahlen); darunter jede Ansicht als Tabelle.
 *
 * 2026-12-07 (Eigentümer: „die Statistik im Aussehen des Spiels; Zeile und Linie hängen zusammen") — Farben aus dem THEMA des
 * Spiels (`contest.css`, `.ct-stats`, je Thema geprüft mit dataviz validate_palette gegen die Fläche des Themas). DIE PERSON IM
 * BLICK (`focus`): zeigt man auf eine Zeile der Tabellen (oder tippt sie an), tritt ihre Linie / ihre Balken / ihre Punkte hervor
 * (nicht gewählt: in der Schriftfarbe, Platz 0), die anderen treten zurück; zeigt man im Diagramm auf eine Linie oder Marke,
 * leuchtet ihre Zeile. Tasten: ← → Frage, ↑ ↓ Person, Esc los.
 */

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import { Segment } from '../../ui/Segment';
import { useWidth } from '../../ui/useWidth';
import { SortHead, useSort, type SortCol } from './ContestSort';
import type { QuestionStats, RawRow, SessionStats } from './contestStats';

export type ChartKind = 'race' | 'points' | 'time' | 'right';
/** Eine gewählte Person und ihr Farbplatz (1…4; 0: nur im Blick, nicht gewählt) — er bleibt, auch wenn andere dazukommen oder gehen. */
export interface Picked { readonly person: string; readonly slot: number }
export const MAX_PICKED = 4;

/** Die gewählten Personen: am Anfang `initial` (sobald es Daten gibt), dann, was gewählt wird. */
export function usePicked(initial: readonly string[]): { picked: readonly Picked[]; add: (person: string) => void; remove: (person: string) => void; only: (person: string) => void } {
  const [picked, setPicked] = useState<readonly Picked[]>([]);
  const started = useRef(false);
  const first = initial.join('|');
  useEffect(() => {
    if (started.current || initial.length === 0) return;
    started.current = true;
    setPicked(initial.slice(0, MAX_PICKED).map((person, i) => ({ person, slot: i + 1 })));
  }, [first]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = (person: string) => setPicked((was) => {
    if (was.some((p) => p.person === person)) return was;
    const free = [1, 2, 3, 4].find((slot) => !was.some((p) => p.slot === slot));
    /* Voll: die älteste Wahl macht Platz (ihre Farbe geht an die neue). */
    return free === undefined ? [...was.slice(1), { person, slot: was[0]!.slot }] : [...was, { person, slot: free }];
  });
  const remove = (person: string) => setPicked((was) => was.filter((p) => p.person !== person));
  const only = (person: string) => { started.current = true; setPicked([{ person, slot: 1 }]); };
  return { picked, add, remove, only };
}

const sec = (ms: number | null | undefined): string => (ms === null || ms === undefined ? '–' : (ms / 1000).toFixed(1));
const pct = (x: number | null | undefined): string => (x === null || x === undefined ? '–' : `${Math.round(x * 100)}%`);
const niceMax = (max: number): number => {
  if (max <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(max)));
  const m = max / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
};
/** Ein Balken mit runder Oberkante (4 px), unten am Grund. */
const bar = (x: number, base: number, w: number, top: number): string => {
  const h = Math.max(0, base - top);
  if (h <= 0 || w <= 0) return '';
  const r = Math.min(4, w / 2, h);
  return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${base}Z`;
};
/** Wie nah (px) der Zeiger einer Linie oder Marke sein muss, damit ihre Person in den Blick kommt. */
const NEAR = 16;

export function ContestCharts({ stats, rows, picked, onAdd, onRemove, promptOf, size = 'panel', focus = null, onFocus }: {
  stats: SessionStats;
  rows: readonly RawRow[];
  picked: readonly Picked[];
  onAdd: (person: string) => void;
  onRemove: (person: string) => void;
  /** Der Anfang der Frage (für den Hinweis); `undefined`: nur ihre Nummer. */
  promptOf?: (index: number) => string;
  size?: 'panel' | 'screen' | 'device';
  /** Die Person im Blick (aus einer Zeile der Tabellen oder aus dem Diagramm). */
  focus?: string | null;
  onFocus?: (person: string | null) => void;
}) {
  const t = useT();
  const has = {
    race: stats.timeline.size > 0,
    points: rows.some((r) => r.points !== null),
    time: rows.some((r) => r.reaction !== null),
    right: rows.some((r) => r.device !== null)
  };
  const kinds = (['race', 'points', 'time', 'right'] as const).filter((k) => has[k]);
  const [kind, setKind] = useState<ChartKind>('race');
  const now: ChartKind = kinds.includes(kind) ? kind : kinds[0] ?? 'race';
  const [placeMode, setPlaceMode] = useState(false);
  const [box, width] = useWidth();
  const [at, setAt] = useState<number | null>(null);
  const [adding, setAdding] = useState('');
  /* Ob die Person im Blick aus dem Diagramm kam (dann geht sie, wenn der Zeiger geht) oder aus einer Zeile. */
  const fromChart = useRef(false);
  const keysId = useId();

  const questions = useMemo(() => stats.questions.map((q) => q.index), [stats.questions]);
  const byKey = useMemo(() => new Map(rows.map((r) => [`${r.person}|${r.question}`, r] as const)), [rows]);
  const nameOf = (id: string) => stats.people.find((p) => p.person === id)?.name || t('contest.someone');
  const count = stats.people.length;

  if (kinds.length === 0 || questions.length === 0) return null;
  /* Was gezeichnet wird: die gewählten Personen, dazu die Person im Blick (Platz 0), wenn sie nicht gewählt ist. */
  const inFocus = focus !== null && stats.people.some((p) => p.person === focus) ? focus : null;
  const series: readonly Picked[] = inFocus === null || picked.some((p) => p.person === inFocus) ? picked : [...picked, { person: inFocus, slot: 0 }];
  const dim = (person: string) => (inFocus !== null && person !== inFocus ? ' is-dim' : inFocus === person ? ' is-focus' : '');
  const n = questions.length;
  const tall = size === 'screen' ? 330 : size === 'device' ? 230 : 260;
  const w = Math.max(260, width);
  const labels = now === 'race' && w >= 460;
  const strip = now === 'right' ? series.length * 12 + (series.length > 0 ? 8 : 0) : 0;
  const PAD = { left: 40, right: labels ? 96 : 12, top: 12, bottom: 26 + strip };
  const plotW = w - PAD.left - PAD.right;
  const base = tall - PAD.bottom;
  const band = plotW / n;
  const cx = (k: number) => PAD.left + band * (k + 0.5);
  const row = (person: string, q: number) => byKey.get(`${person}|${q}`);

  /* Die Skala jeder Ansicht. */
  const stat = (k: number) => stats.questions[k]!;
  let top = 1;
  if (now === 'race') top = placeMode ? Math.max(1, count) : niceMax(Math.max(1, ...[...stats.timeline.values()].flatMap((l) => l.map((p) => p.total))));
  if (now === 'points') top = niceMax(Math.max(1, ...stats.questions.map((q) => q.best?.points ?? 0)));
  if (now === 'time') {
    const times = [...stats.questions.flatMap((q) => [q.slowest ?? 0, q.limit ?? 0]), ...series.flatMap((p) => questions.map((q) => row(p.person, q)?.reaction ?? 0))];
    top = niceMax(Math.max(1000, ...times) / 1000) * 1000;
  }
  /* 2026-12-07 (Eigentümer: „Platz 1 am Anfang ist nicht Platz 1 am Ende") — DER TRICHTER: nach Plätzen liegen die Plätze
     anfangs eng beieinander und gehen bis zur letzten Frage linear auseinander (Spalte `k`). */
  const funnel = now === 'race' && placeMode;
  const spread = (k: number) => 0.06 + 0.94 * ((k + 1) / n);
  const mid = (PAD.top + base) / 2;
  const y = (v: number, k = n - 1) => (funnel
    ? mid + ((v - 1) / Math.max(1, count - 1) - 0.5) * (base - PAD.top) * spread(k)
    : PAD.top + (1 - Math.min(1, v / top)) * (base - PAD.top));
  const ticks = funnel ? [] : now === 'right' ? [0, 0.5, 1] : [0, top / 2, top];
  const edge = (v: number) => questions.map((_, k) => `${k === 0 ? 'M' : 'L'}${cx(k).toFixed(1)},${y(v, k).toFixed(1)}`).join(' ');
  const tickText = (v: number) => (now === 'right' ? pct(v) : now === 'time' ? sec(v) : String(Math.round(v * 10) / 10));
  const yr = (v: number) => (now === 'right' ? PAD.top + (1 - v) * (base - PAD.top) : y(v));
  const valueOf = (p: { total: number; place: number }) => (placeMode ? p.place : p.total);

  /* Die Balken einer Frage (Punkte): je Person ihr Platz in der Gruppe. */
  const inner = band * 0.78;
  const gap = series.length > 1 && inner > series.length * 6 ? 2 : 0;
  const bw = series.length === 0 ? 0 : Math.max(1, (inner * 0.8 - gap * (series.length - 1)) / series.length);
  const barX = (k: number, i: number) => cx(k) - (bw * series.length + gap * (series.length - 1)) / 2 + i * (bw + gap);
  const stripY = (i: number) => base + 24 + i * 12;

  /** Wo in der Spalte `k` jede Person eine Marke hat (für „worauf zeigt der Zeiger"). */
  const marksAt = (k: number): { person: string; y: number }[] => {
    const q = questions[k]!;
    if (now === 'race') {
      return stats.people.flatMap((p) => {
        const pt = stats.timeline.get(p.person)?.find((x) => x.question === q);
        return pt === undefined ? [] : [{ person: p.person, y: y(valueOf(pt), k) }];
      });
    }
    return series.flatMap((p, i) => {
      const r = row(p.person, q);
      if (now === 'points') return (r?.points ?? 0) > 0 ? [{ person: p.person, y: (y(r!.points!) + base) / 2 }] : [];
      if (now === 'time') return r?.reaction == null ? [] : [{ person: p.person, y: y(r.reaction) }];
      return r === undefined || r.device === null ? [] : [{ person: p.person, y: stripY(i) }];
    });
  };
  const nearest = (k: number, py: number): string | null => {
    let best: { person: string; d: number } | null = null;
    for (const m of marksAt(k)) { const d = Math.abs(m.y - py); if (d <= NEAR && (best === null || d < best.d)) best = { person: m.person, d }; }
    return best?.person ?? null;
  };
  const setFocusFromChart = (person: string | null) => {
    if (onFocus === undefined) return;
    if (person === null && !fromChart.current) return;
    fromChart.current = person !== null;
    if (person !== focus) onFocus(person);
  };

  const pointer = (e: PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const k = Math.floor((e.clientX - r.left - PAD.left) / Math.max(1, band));
    const inside = k >= 0 && k < n;
    setAt(inside ? k : null);
    setFocusFromChart(inside ? nearest(k, e.clientY - r.top) : null);
  };
  /* Mit dem Finger bleibt der Hinweis stehen, bis woanders getippt wird (das Diagramm verliert den Fokus). */
  const leave = (e: PointerEvent<SVGSVGElement>) => { if (e.pointerType !== 'mouse') return; setAt(null); setFocusFromChart(null); };
  const key = (e: KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); setAt((a) => Math.min(n - 1, (a ?? -1) + 1)); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); setAt((a) => Math.max(0, (a ?? n) - 1)); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const order = stats.people.map((p) => p.person);
      if (order.length === 0) return;
      const i = inFocus === null ? -1 : order.indexOf(inFocus);
      const next = e.key === 'ArrowDown' ? (i < 0 ? 0 : Math.min(order.length - 1, i + 1)) : (i < 0 ? order.length - 1 : Math.max(0, i - 1));
      fromChart.current = true;
      onFocus?.(order[next]!);
      if (at === null) setAt(n - 1);
    }
    if (e.key === 'Escape') { setAt(null); setFocusFromChart(null); }
  };

  /* -- Die Zeichnung ------------------------------------------------------------------------------------------------------ */
  const marks: ReactNode[] = [];
  if (now === 'race') {
    const path = (id: string) => (stats.timeline.get(id) ?? []).map((p, i) => { const k = questions.indexOf(p.question); return `${i === 0 ? 'M' : 'L'}${cx(k).toFixed(1)},${y(valueOf(p), k).toFixed(1)}`; }).join(' ');
    const chosen = new Set(series.map((p) => p.person));
    for (const p of stats.people) if (!chosen.has(p.person)) marks.push(<path key={`o${p.person}`} className={`cg-ct-line is-other${inFocus !== null ? ' is-dim' : ''}`} d={path(p.person)} data-person={p.person} />);
    const ends: { slot: number; person: string; name: string; y: number; x: number }[] = [];
    /* Die Person im Blick zuletzt — sie liegt oben. */
    for (const p of [...series].sort((a, b) => (a.person === inFocus ? 1 : 0) - (b.person === inFocus ? 1 : 0))) {
      const line = stats.timeline.get(p.person) ?? [];
      marks.push(<path key={`l${p.person}`} className={`cg-ct-line is-s${p.slot}${dim(p.person)}`} d={path(p.person)} data-person={p.person} />);
      if (n <= 40) for (const pt of line) marks.push(<circle key={`d${p.person}${pt.question}`} className={`cg-ct-dot is-s${p.slot}${dim(p.person)}`} cx={cx(questions.indexOf(pt.question))} cy={y(valueOf(pt), questions.indexOf(pt.question))} r={inFocus === p.person ? 5 : 4} data-person={p.person} />);
      const last = line[line.length - 1];
      if (last !== undefined) ends.push({ slot: p.slot, person: p.person, name: nameOf(p.person), y: y(valueOf(last), questions.indexOf(last.question)), x: cx(questions.indexOf(last.question)) });
    }
    if (labels) {
      /* Die Namen am Ende der Linien, ohne sich zu überdecken. */
      ends.sort((a, b) => a.y - b.y);
      let last = -Infinity;
      for (const e of ends) {
        const ly = Math.max(e.y, last + 14);
        last = ly;
        marks.push(<text key={`n${e.person}`} className={`cg-ct-endname${dim(e.person)}`} x={w - PAD.right + 8} y={Math.min(base, ly) + 4}>{e.name.length > 12 ? `${e.name.slice(0, 11)}…` : e.name}</text>);
        marks.push(<line key={`t${e.person}`} className={`cg-ct-lead is-s${e.slot}${dim(e.person)}`} x1={e.x + 5} x2={w - PAD.right + 4} y1={e.y} y2={Math.min(base, ly)} />);
      }
    }
  }
  if (now === 'points') {
    questions.forEach((q, k) => {
      const best = stat(k).best?.points ?? 0;
      marks.push(<path key={`b${q}`} className="cg-ct-bar is-all" d={bar(cx(k) - inner / 2, base, inner, y(best))} />);
      series.forEach((p, i) => {
        const got = row(p.person, q)?.points ?? 0;
        if (got > 0) marks.push(<path key={`p${q}${p.person}`} className={`cg-ct-bar is-s${p.slot}${dim(p.person)}`} d={bar(barX(k, i), base, bw, y(got))} data-person={p.person} />);
      });
    });
  }
  if (now === 'time') {
    const span = band * 0.7;
    questions.forEach((q, k) => {
      const s = stat(k);
      const length = s.limit ?? s.open;
      if (length !== null) marks.push(<path key={`len${q}`} className="cg-ct-bar is-span" d={bar(cx(k) - span / 2, base, span, y(length))} />);
      if (s.median !== null) marks.push(<line key={`m${q}`} className="cg-ct-median" x1={cx(k) - span / 2} x2={cx(k) + span / 2} y1={y(s.median)} y2={y(s.median)} />);
      if (s.fastest !== null) { const fy = y(s.fastest.ms); marks.push(<path key={`f${q}`} className="cg-ct-fast" d={`M${cx(k)},${fy - 5}L${cx(k) + 5},${fy}L${cx(k)},${fy + 5}L${cx(k) - 5},${fy}Z`} />); }
      for (const p of series) {
        const r = row(p.person, q);
        if (r?.reaction == null) continue;
        marks.push(<circle key={`t${q}${p.person}`} className={`cg-ct-dot is-s${p.slot}${r.correct ? '' : ' is-ring'}${dim(p.person)}`} cx={cx(k)} cy={y(r.reaction)} r={inFocus === p.person ? 5.5 : 4} data-person={p.person} />);
      }
    });
  }
  if (now === 'right') {
    questions.forEach((q, k) => {
      marks.push(<path key={`r${q}`} className="cg-ct-bar is-all" d={bar(cx(k) - inner / 2, base, inner, yr(stat(k).share ?? 0))} />);
      series.forEach((p, i) => {
        const r = row(p.person, q);
        if (r === undefined || r.device === null) return;
        marks.push(<circle key={`s${q}${p.person}`} className={`cg-ct-dot is-s${p.slot} is-small${r.correct ? '' : ' is-ring'}${dim(p.person)}`} cx={cx(k)} cy={stripY(i)} r={Math.max(1.5, Math.min(3.5, band / 2 - 1))} data-person={p.person} />);
      });
    });
  }

  /* -- Der Hinweis zur Frage unter dem Zeiger ----------------------------------------------------------------------------- */
  const tip = at === null ? null : (() => {
    const q = questions[at]!;
    const s = stat(at);
    const lines: ReactNode[] = [];
    const who = (p: Picked, value: ReactNode) => <li key={p.person} className={dim(p.person).trim()}><span className={`cg-ct-swatch is-s${p.slot}`} aria-hidden="true" />{nameOf(p.person)}: {value}</li>;
    const result = (r: RawRow | undefined): string => (r === undefined || !r.present ? t('contest.portal.notThere') : r.device === null ? t('contest.portal.noAnswer') : r.late ? t('contest.now.late') : r.correct ? t('contest.now.right') : t('contest.now.wrong'));
    if (now === 'race') {
      for (const p of series) {
        const pt = stats.timeline.get(p.person)?.find((x) => x.question === q);
        lines.push(who(p, pt === undefined ? '–' : t('contest.charts.tipRace', { points: pt.total, place: pt.place, gained: pt.gained })));
      }
    }
    if (now === 'points') {
      lines.push(<li key="best">{s.best === null ? t('contest.charts.nobody') : t('contest.charts.tipBest', { name: s.best.name || t('contest.someone'), points: s.best.points })}</li>);
      if (s.avgPoints !== null) lines.push(<li key="avg">{t('contest.charts.tipAvg', { points: s.avgPoints })}</li>);
      for (const p of series) { const r = row(p.person, q); lines.push(who(p, r?.device == null ? result(r) : t('contest.charts.pointsOf', { points: r.points ?? 0 }))); }
    }
    if (now === 'time') {
      if (s.limit !== null) lines.push(<li key="lim">{t('contest.charts.tipLimit', { s: sec(s.limit) })}</li>);
      if (s.open !== null) lines.push(<li key="open">{t('contest.charts.tipOpen', { s: sec(s.open) })}</li>);
      lines.push(<li key="fast">{s.fastest === null ? t('contest.charts.noFastest') : t('contest.charts.tipFastest', { name: s.fastest.name || t('contest.someone'), s: sec(s.fastest.ms) })}</li>);
      if (s.median !== null) lines.push(<li key="med">{t('contest.charts.tipMedian', { s: sec(s.median) })}</li>);
      for (const p of series) { const r = row(p.person, q); lines.push(who(p, r?.reaction == null ? result(r) : `${t('contest.award.seconds', { s: sec(r.reaction) })} · ${result(r)}`)); }
    }
    if (now === 'right') {
      lines.push(<li key="share">{t('contest.charts.tipShare', { right: s.correct, of: s.present, share: pct(s.share) })}</li>);
      for (const p of series) lines.push(who(p, result(row(p.person, q))));
    }
    const prompt = promptOf?.(q) ?? '';
    return (
      <div className={`cg-ct-tipbox${w < 520 ? ' is-below' : cx(at) > w / 2 ? ' is-left' : ''}`} role="status" ref={(el) => { el?.style.setProperty('--tip-x', `${cx(at).toFixed(0)}px`); }} data-contest-chart-tip={q}>
        <strong>{t('contest.portal.questionNo', { n: q + 1 })}</strong>{prompt !== '' && <span className="cg-ct-tipq">{prompt}</span>}
        <ul>{lines}</ul>
      </div>
    );
  })();

  const kindLabel = (k: ChartKind) => t(`contest.charts.kind.${k}`);
  const others = stats.people.filter((p) => !picked.some((x) => x.person === p.person));
  return (
    <section className={`cg-card cg-ct-charts is-${size}`} data-contest-charts={now} data-contest-focus={inFocus ?? ''} aria-label={t('contest.charts.title')}>
      <div className="cg-ct-charthead">
        <h3>{t('contest.charts.title')}</h3>
        <Segment now={now} busy={false} onPick={(k) => { setKind(k); setAt(null); }} options={kinds.map((k) => ({ value: k, label: kindLabel(k) }))} />
      </div>
      <p className="cg-muted cg-ct-chartsays">{t(`contest.charts.says.${now}`)} {t('contest.charts.linkSays')}</p>
      <div className="cg-ct-picks" data-contest-picked={picked.map((p) => p.person).join(',')}>
        {picked.map((p) => (
          <span key={p.person} className={`cg-ct-pick${dim(p.person)}`} onPointerEnter={() => onFocus?.(p.person)} onPointerLeave={() => onFocus?.(null)}>
            <span className={`cg-ct-swatch is-s${p.slot}`} aria-hidden="true" />{nameOf(p.person)}
            <button type="button" className="wk-icon-btn is-small" onClick={() => onRemove(p.person)} aria-label={t('contest.charts.removePerson', { name: nameOf(p.person) })}><Icon name="x" /></button>
          </span>
        ))}
        {others.length > 0 && (
          <label className="cg-ct-addpick">
            <span className="cg-muted">{picked.length === 0 ? t('contest.charts.pickPerson') : picked.length >= MAX_PICKED ? t('contest.charts.swapPerson') : t('contest.charts.addPerson')}</span>
            <select value={adding} onChange={(e) => { if (e.target.value !== '') onAdd(e.target.value); setAdding(''); }} data-contest-addpick="">
              <option value="">—</option>
              {others.map((p) => <option key={p.person} value={p.person}>{p.name || t('contest.someone')}{p.place === null ? '' : ` (${p.place}.)`}</option>)}
            </select>
          </label>
        )}
        {now === 'race' && (
          <span className="cg-ct-placemode">
            <Segment now={placeMode ? 'place' : 'points'} busy={false} onPick={(v) => setPlaceMode(v === 'place')} options={[{ value: 'points', label: t('contest.portal.byPoints') }, { value: 'place', label: t('contest.portal.byPlace') }]} />
          </span>
        )}
      </div>
      <div ref={box} className="cg-ct-chart">
        {width > 0 && (
          <svg width={w} height={tall} viewBox={`0 0 ${w} ${tall}`} role="img" tabIndex={0} aria-label={t('contest.charts.svgSays', { kind: kindLabel(now) })} aria-describedby={keysId}
            className={inFocus === null ? undefined : 'has-focus'}
            onPointerMove={pointer} onPointerDown={pointer} onPointerLeave={leave} onKeyDown={key} onBlur={() => { setAt(null); setFocusFromChart(null); }}>
            {ticks.map((v) => (
              <g key={v} className="cg-ct-grid">
                <line x1={PAD.left} x2={w - PAD.right} y1={yr(v)} y2={yr(v)} />
                <text x={PAD.left - 6} y={yr(v) + 4} textAnchor="end">{tickText(v)}</text>
              </g>
            ))}
            {funnel && count > 1 && (
              <g className="cg-ct-grid">
                <path d={edge(1)} fill="none" />
                <path d={edge(count)} fill="none" />
                <text x={PAD.left - 6} y={y(1) + 4} textAnchor="end">1</text>
                <text x={PAD.left - 6} y={y(count) + 4} textAnchor="end">{count}</text>
              </g>
            )}
            {at !== null && <rect className="cg-ct-hoverband" x={cx(at) - band / 2} y={PAD.top} width={band} height={base - PAD.top + strip} />}
            {questions.map((q, k) => (n <= 14 || k % Math.ceil(n / 14) === 0) && <text key={q} className="cg-ct-axis" x={cx(k)} y={base + 16} textAnchor="middle">{q + 1}</text>)}
            {marks}
          </svg>
        )}
        <span id={keysId} className="ui-sr">{t('contest.charts.keysSay')}</span>
        {tip}
      </div>
      {now === 'time' && (
        <ul className="cg-ct-key" aria-label={t('contest.charts.keyTitle')}>
          <li><span className="cg-ct-keymark is-span" aria-hidden="true" />{t('contest.charts.keySpan')}</li>
          <li><span className="cg-ct-keymark is-median" aria-hidden="true" />{t('contest.charts.keyMedian')}</li>
          <li><span className="cg-ct-keymark is-fast" aria-hidden="true" />{t('contest.charts.keyFastest')}</li>
          <li><span className="cg-ct-keymark is-dot" aria-hidden="true" />{t('contest.charts.keyRight')}</li>
          <li><span className="cg-ct-keymark is-ring" aria-hidden="true" />{t('contest.charts.keyWrong')}</li>
        </ul>
      )}
      {(now === 'points' || now === 'right') && (
        <ul className="cg-ct-key">
          <li><span className="cg-ct-keymark is-all" aria-hidden="true" />{now === 'points' ? t('contest.charts.keyBest') : t('contest.charts.keyShare')}</li>
          {now === 'right' && series.length > 0 && <><li><span className="cg-ct-keymark is-dot" aria-hidden="true" />{t('contest.charts.keyRight')}</li><li><span className="cg-ct-keymark is-ring" aria-hidden="true" />{t('contest.charts.keyWrong')}</li></>}
        </ul>
      )}
      <ChartTable kind={now} placeMode={placeMode} stats={stats} picked={picked} row={row} nameOf={nameOf} focus={inFocus} onFocus={onFocus} />
    </section>
  );
}

/** Jede Ansicht auch als Tabelle (Frage für Frage) — jede Spalte sortierbar; der Kopf einer Person bringt sie in den Blick. */
function ChartTable({ kind, placeMode, stats, picked, row, nameOf, focus, onFocus }: {
  kind: ChartKind; placeMode: boolean; stats: SessionStats; picked: readonly Picked[];
  row: (person: string, q: number) => RawRow | undefined; nameOf: (id: string) => string;
  focus: string | null; onFocus: ((person: string | null) => void) | undefined;
}) {
  const t = useT();
  const mark = (r: RawRow | undefined) => (r === undefined || !r.present ? '·' : r.device === null ? '–' : r.correct ? '✓' : '✗');
  const pointOf = (person: string, q: number) => stats.timeline.get(person)?.find((x) => x.question === q);
  const col = (id: string, label: string, value: (s: QuestionStats) => number | string | null, first: 'asc' | 'desc' = 'desc', lead?: ReactNode): SortCol<QuestionStats> => ({ id, label, value, first, num: true, lead });
  const cols: SortCol<QuestionStats>[] = [
    { id: 'no', label: '#', value: (s) => s.index, first: 'asc' },
    ...(kind === 'points' ? [col('best', t('contest.charts.colBest'), (s) => s.best?.points ?? null), col('avg', t('contest.charts.colAvg'), (s) => s.avgPoints)] : []),
    ...(kind === 'time' ? [col('limit', t('contest.charts.colLimit'), (s) => s.limit), col('open', t('contest.charts.colOpen'), (s) => s.open), col('fastest', t('contest.portal.colFastest'), (s) => s.fastest?.ms ?? null, 'asc'),
      col('median', t('contest.portal.colMedian'), (s) => s.median, 'asc'), col('slowest', t('contest.charts.colSlowest'), (s) => s.slowest)] : []),
    ...(kind === 'right' ? [col('share', t('contest.portal.colShare'), (s) => s.share)] : []),
    ...picked.map((p) => col(`p:${p.person}`, nameOf(p.person), (s) => {
      const r = row(p.person, s.index);
      if (kind === 'race') { const pt = pointOf(p.person, s.index); return pt === undefined ? null : placeMode ? pt.place : pt.total; }
      if (kind === 'points') return r?.device == null ? null : r.points ?? 0;
      if (kind === 'time') return r?.reaction ?? null;
      return r === undefined || r.device === null ? null : r.correct ? 1 : 0;
    }, kind === 'time' || (kind === 'race' && placeMode) ? 'asc' : 'desc', <span className={`cg-ct-swatch is-s${p.slot}`} aria-hidden="true" />))
  ];
  const { sorted, by, toggle } = useSort(stats.questions, cols);
  return (
    <details className="cg-ct-table-view">
      <summary>{t('contest.portal.asTable')}</summary>
      <div className="cg-ct-scroll">
        <table className="cg-ct-table">
          <SortHead cols={cols} by={by} onSort={toggle} />
          <tbody>
            {sorted.map((s) => (
              <tr key={s.index}>
                <td>{s.index + 1}</td>
                {kind === 'points' && <><td className="is-num">{s.best === null ? '–' : `${s.best.points} · ${s.best.name || t('contest.someone')}`}</td><td className="is-num">{s.avgPoints ?? '–'}</td></>}
                {kind === 'time' && <><td className="is-num">{sec(s.limit)}</td><td className="is-num">{sec(s.open)}</td><td className="is-num">{s.fastest === null ? '–' : `${sec(s.fastest.ms)} · ${s.fastest.name || t('contest.someone')}`}</td><td className="is-num">{sec(s.median)}</td><td className="is-num">{sec(s.slowest)}</td></>}
                {kind === 'right' && <td className="is-num">{pct(s.share)}</td>}
                {picked.map((p) => {
                  const r = row(p.person, s.index);
                  const pt = pointOf(p.person, s.index);
                  const cell = kind === 'race' ? (pt === undefined ? '–' : placeMode ? `${pt.place}.` : `${pt.total} (+${pt.gained})`)
                    : kind === 'points' ? (r?.points ?? (r?.device == null ? '–' : 0))
                      : kind === 'time' ? (r?.reaction == null ? mark(r) : `${sec(r.reaction)} ${mark(r)}`)
                        : mark(r);
                  return <td key={p.person} className={`is-num${focus === p.person ? ' is-hot' : ''}`} onPointerEnter={() => onFocus?.(p.person)} onPointerLeave={() => onFocus?.(null)}>
                    {cell}
                  </td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
