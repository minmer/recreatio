/**
 * 2026-11-16 (Eigentümer: „in Cogita etwas zeigen können — richtig, als Struktur; besonders wo etwas erklärt wird, auch
 * Diagramme und andere Grafiken; in alles integriert") — GRAFIKEN IM ZAPIS.
 *
 * <b>Eine Stelle, überall.</b> Jeder Text, den der eine Leser (`libraryMarkup.ts`) liest — ein Eintrag der Baza wiedzy, die
 * Erklärung und die Hinweise einer Frage, ein Slajd, „Czytaj tekst", ein Schritt eines Przebiegu, ein Text der Bibliothek
 * oder des Skryptorium —, trägt Grafiken als umzäunte Blöcke, wie in Markdown:
 *
 * <code>
 *   ```chart Ludność (mln)          ein Diagramm aus einer Tabelle: bar · hbar · line · stacked · share · scatter
 *   type: line
 *   | Rok  | Polska | Czechy |
 *   | 1950 | 25,0   | 8,9    |
 *   ```
 *   ```plot                         Funktionen: y = …, Punkte, Bereich
 *   y = sin(x)
 *   x: -6..6
 *   ```
 *   ```diagram                      ein Schema: A -> B: Beschriftung · A -- B · A ..> B (gestrichelt)
 *   ```tree                         ein Baum aus Einrückungen
 *   ```timeline                     1815: Narodziny
 *   ```board chain Titel            eine Tafel: Form, dann `place: words`, `#a leads-to #b` (`scheme/schemeText.ts`)
 *   | a | b |                       eine Tabelle (ohne Zaun)
 * </code>
 *
 * Ein anderer Zaun (```python, ``` ) ist Code. Hier wird nur GELESEN — rein, ohne Oberfläche (geprüft in
 * `app-visual-check`); gezeichnet in `visuals/Visuals.tsx`. Was nicht stimmt, sagt eine Warnung, und gezeichnet wird, was
 * stimmt — ein Fehler leert nie den ganzen Text. Beschriftungen bleiben Zapis (Wzory `$…$`, **fett**, `[[Wort|@…]]`).
 */

import { t } from '../core/i18n';
import { plainWords } from '../pages/motion/scene/scheme/ink';
import { checkScheme, type Scheme } from '../pages/motion/scene/scheme/scheme';
import { readSchemeText, schemePlain } from '../pages/motion/scene/scheme/schemeText';
import { builtInBook } from '../pages/motion/scene/scheme/templates';
import { readMapText, type MapSpec } from '../ui/geo/mapSpec';

export const VISUAL_KINDS = ['chart', 'plot', 'diagram', 'tree', 'timeline', 'map', 'board'] as const;
export type VisualKind = (typeof VISUAL_KINDS)[number];
const isVisualKind = (lang: string): lang is VisualKind => (VISUAL_KINDS as readonly string[]).includes(lang);

/** Polnische und deutsche Namen der Zäune — wer „wykres" schreibt, meint „chart". */
const KIND_ALIASES: Readonly<Record<string, VisualKind>> = {
  wykres: 'chart', diagramm: 'chart', graph: 'chart',
  funkcja: 'plot', funktion: 'plot', wykresfunkcji: 'plot',
  schemat: 'diagram', schema: 'diagram', flow: 'diagram', flowchart: 'diagram',
  drzewo: 'tree', baum: 'tree',
  /* 2026-12-06 — die Karte (`ui/geo/mapSpec.ts`). */
  mapa: 'map', karte: 'map', mappa: 'map',
  /* 2026-12-28 — die Tafel (`pages/motion/scene/scheme`). */
  tablica: 'board', tafel: 'board',
  'oś-czasu': 'timeline', osczasu: 'timeline', zeitleiste: 'timeline', chronologia: 'timeline' // i18n-ignore (Schreibweisen, keine Anzeige)
};
export const visualKindOf = (lang: string): VisualKind | null => {
  const l = lang.trim().toLowerCase();
  return isVisualKind(l) ? l : KIND_ALIASES[l] ?? KIND_ALIASES[l.replace(/[\s_]/g, '')] ?? null;
};

type ChartType = 'bar' | 'hbar' | 'line' | 'stacked' | 'share' | 'scatter';
const CHART_TYPES: Readonly<Record<string, ChartType>> = {
  bar: 'bar', bars: 'bar', column: 'bar', columns: 'bar', słupki: 'bar', kolumny: 'bar', säulen: 'bar', // i18n-ignore (Schreibweisen, keine Anzeige)
  hbar: 'hbar', horizontal: 'hbar', poziome: 'hbar', balken: 'hbar',
  line: 'line', lines: 'line', linia: 'line', linie: 'line',
  stacked: 'stacked', stack: 'stacked', stos: 'stacked', gestapelt: 'stacked',
  share: 'share', parts: 'share', udział: 'share', części: 'share', anteile: 'share', pie: 'share', kołowy: 'share', // i18n-ignore (Schreibweisen, keine Anzeige)
  scatter: 'scatter', points: 'scatter', punkty: 'scatter', punkte: 'scatter'
};

/** So viele Reihen hat ein Diagramm höchstens (die geprüfte Palette); Punkte nur drei (alle Paare müssen unterscheidbar sein). */
export const MAX_SERIES = 8;
export const MAX_SCATTER_SERIES = 3;
export const MAX_ROWS = 200;
/** 2026-12-14 — eine Linie über Zahlen (Spektren, Titrationskurven, Messreihen) darf bis 400 Zeilen haben. */
export const MAX_LINE_ROWS = 400;
/** Bis zu so vielen Zeilen trägt eine Linie ihre Punkte (ohne `markers:`); darüber ist sie eine glatte Kurve. */
export const LINE_MARKERS_UP_TO = 24;
const MAX_FUNCTIONS = 6;
/** So viele Striche gibt ein eigener `step` je Achse höchstens (`plotLayout.ts`). */
export const MAX_STEP_TICKS = 60;
const MAX_NODES = 80;
const MAX_ITEMS = 120;

export interface ChartVisual {
  readonly kind: 'chart';
  readonly type: ChartType;
  readonly title: string;
  readonly x: string;
  readonly y: string;
  readonly unit: string;
  readonly source: string;
  /** Die Namen der Reihen (die Spalten nach der ersten). */
  readonly series: readonly string[];
  /**
   * Je Zeile: ihre Bezeichnung (erste Spalte), ihre Zahl als x (wenn sie eine ist), ein Wert je Reihe (`null`: leer) und je Reihe
   * ihre Unsicherheit (2026-12-14: Spalte `±Reihe` oder Zelle `3,1 ± 0,2`; `null`: keine).
   */
  readonly rows: readonly { readonly label: string; readonly at: number | null; readonly values: readonly (number | null)[]; readonly errors: readonly (number | null)[] }[];
  /**
   * 2026-12-14 (Eigentümer: „Messgeräte ablesen, mit Unsicherheit umgehen") — `data: off` ohne Tabelle „Dane" (und der Text für
   * Vorleser nennt nur Titel, Achsen, Reihen); `pointer: off` ohne Hinweis; `pointer: crosshair` ein Fadenkreuz mit der Stelle
   * des Zeigers in Achseneinheiten (gerundet auf ein Fünftel des Strichabstands), nie dem Wert eines Punktes.
   */
  readonly data: boolean;
  readonly pointer: ChartPointer;
  /** `markers: on|off` — Punkte auf einer Linie; `null`: bis `LINE_MARKERS_UP_TO` Zeilen ja, darüber nein. */
  readonly markers: boolean | null;
  /** Feste Bereiche und Strichabstände wie bei ```plot (`x: 0..50 V [ml] step 5`); x nur bei Zahlen in der ersten Spalte. */
  readonly xRange: readonly [number, number] | null;
  readonly yRange: readonly [number, number] | null;
  readonly xStep: number | null;
  readonly yStep: number | null;
  /** `hline: 7 pH obojętne`, `vline: 25 punkt równoważnikowy` — dünne gestrichelte Bezugslinien mit Beschriftung. */
  readonly refs: readonly ChartRef[];
  /** `band: średnia min max` — die Fläche zwischen zwei Reihen, in der Farbe der ersten (Indizes in `series`). */
  readonly bands: readonly ChartBand[];
}

export type ChartPointer = 'on' | 'off' | 'crosshair';
export interface ChartRef { readonly axis: 'x' | 'y'; readonly at: number; readonly label: string }
export interface ChartBand { readonly series: number; readonly lower: number; readonly upper: number }

/** Zeichnet die Linie (oder Punkte) auf einer echten Zahlenachse — die erste Spalte ist in jeder Zeile eine Zahl. */
export const chartNumericX = (v: Pick<ChartVisual, 'type' | 'rows'>): boolean => (v.type === 'line' || v.type === 'scatter') && v.rows.length > 1 && v.rows.every((r) => r.at !== null);
/** Die Reihen, die nur Grenze eines Bandes sind — sie stehen in der Tabelle, aber nicht als Linie und nicht in der Legende. */
export function chartBoundOnly(v: Pick<ChartVisual, 'bands'>): ReadonlySet<number> {
  const centers = new Set(v.bands.map((b) => b.series));
  return new Set(v.bands.flatMap((b) => [b.lower, b.upper]).filter((j) => !centers.has(j)));
}

/** `label` die ganze Zeile („y = 40 + 10*x"), `name` nur ihr Name („y", „f(x)") — eine Frage zeigt nie die Formel (2026-12-10). */
interface PlotFunction { readonly label: string; readonly name: string; readonly expr: string }
interface PlotPoint { readonly x: number; readonly y: number; readonly label: string }
export interface PlotVisual {
  readonly kind: 'plot';
  readonly title: string;
  readonly x: string;
  readonly y: string;
  readonly source: string;
  readonly functions: readonly PlotFunction[];
  readonly points: readonly PlotPoint[];
  readonly xRange: readonly [number, number];
  readonly yRange: readonly [number, number] | null;
  /** 2026-12-10 — `x: 0..10 czas [s] step 2`: ein Strich je Vielfaches von 2 (`null`: glatte Schritte, `plotLayout.ts`). */
  readonly xStep: number | null;
  readonly yStep: number | null;
  /** `grid: off` — ohne Gitterlinien (dann Achsen am Rand, kurze Striche). */
  readonly grid: boolean;
  /**
   * 2026-12-10 (Eigentümer: „ein Wykres in einer Frage darf die Antwort nicht verraten") — `data: on|off` die Tabelle „Dane",
   * `pointer: on|off` der Zeiger mit dem Wert an jeder Stelle. `null`: wie es der Ort will — auf einer Folie an, in einer Frage
   * (und ihren Möglichkeiten) aus (`visualPlace.ts`).
   */
  readonly data: boolean | null;
  readonly pointer: boolean | null;
}

type EdgeStyle = 'arrow' | 'line' | 'dashed' | 'both';
interface DiagramNode { readonly id: string; readonly label: string }
interface DiagramEdge { readonly from: string; readonly to: string; readonly label: string; readonly style: EdgeStyle }
export interface DiagramVisual {
  readonly kind: 'diagram';
  readonly tree: boolean;
  readonly title: string;
  readonly source: string;
  readonly direction: 'down' | 'right';
  readonly nodes: readonly DiagramNode[];
  readonly edges: readonly DiagramEdge[];
}

export interface TimelineVisual {
  readonly kind: 'timeline';
  readonly title: string;
  readonly source: string;
  readonly items: readonly { readonly when: string; readonly what: string }[];
}

/** 2026-12-06 — eine Karte aus OpenFreeMap (`ui/geo/mapSpec.ts`, gezeichnet in `ui/geo/VectorMap.tsx`). */
export interface MapVisual {
  readonly kind: 'map';
  readonly spec: MapSpec;
}

/** 2026-12-28 — a board: things in places and what connects them, laid out from its structure (`pages/motion/scene/scheme`). */
export interface BoardVisual {
  readonly kind: 'board';
  readonly scheme: Scheme;
}

export type Visual = ChartVisual | PlotVisual | DiagramVisual | TimelineVisual | MapVisual | BoardVisual;
interface ReadVisual { readonly visual: Visual | null; readonly warnings: readonly string[] }

/* -- Kleine Leser ----------------------------------------------------------------------------------------- */

/** Die Schlüssel der Einstellungen (englisch, wie im Leitfaden; polnische und deutsche Namen gehen auch). */
const OPTION_KEYS: Readonly<Record<string, string>> = {
  type: 'type', typ: 'type', art: 'type', rodzaj: 'type',
  title: 'title', tytuł: 'title', tytul: 'title', titel: 'title', // i18n-ignore (Schreibweisen, keine Anzeige)
  x: 'x', y: 'y',
  unit: 'unit', jednostka: 'unit', einheit: 'unit',
  source: 'source', źródło: 'source', zrodlo: 'source', quelle: 'source', // i18n-ignore (Schreibweisen, keine Anzeige)
  direction: 'direction', kierunek: 'direction', richtung: 'direction',
  point: 'point', punkt: 'point',
  grid: 'grid', siatka: 'grid', gitter: 'grid',
  data: 'data', dane: 'data', daten: 'data',
  pointer: 'pointer', wskaźnik: 'pointer', wskaznik: 'pointer', zeiger: 'pointer', // i18n-ignore (Schreibweisen, keine Anzeige)
  /* 2026-12-14 — ```chart: Punkte auf der Linie, Bezugslinien, Band. */
  markers: 'markers', marker: 'markers', znaczniki: 'markers', markierungen: 'markers',
  hline: 'hline', vline: 'vline',
  band: 'band', pasmo: 'band'
};

/** 2026-12-14 — `pointer: crosshair` (auch polnisch und deutsch); sonst on/off wie `GRID_WORDS`. */
const CROSSHAIR_WORDS: ReadonlySet<string> = new Set(['crosshair', 'cross', 'krzyż', 'krzyz', 'krzyżyk', 'krzyzyk', 'fadenkreuz']); // i18n-ignore (Schreibweisen, keine Anzeige)
/** `±`, `+/-`, `+-` — vor dem Namen einer Spalte (`±pH`) oder zwischen Wert und Unsicherheit (`3,1 ± 0,2`). */
const PLUS_MINUS = /\s*(?:±|\+\/-|\+-)\s*/;

/** 2026-12-10 — `grid: on|off` (auch polnisch und deutsch); `null`: nicht verstanden. */
const GRID_WORDS: Readonly<Record<string, boolean>> = {
  on: true, yes: true, true: true, '1': true, tak: true, ja: true, an: true, // i18n-ignore (Schreibweisen, keine Anzeige)
  off: false, no: false, false: false, '0': false, none: false, nie: false, brak: false, nein: false, aus: false // i18n-ignore (Schreibweisen, keine Anzeige)
};
/** `… step 2` am Ende einer Achse (auch `krok`, `schritt`). */
const AXIS_STEP = /(?:^|\s)(?:step|krok|schritt)\s+(\S+)\s*$/i;

/** `klucz: wartość` — nur ein bekannter Schlüssel (sonst ist die Zeile Inhalt, z. B. `1815: Narodziny`). */
function optionOf(line: string, allowed: readonly string[]): { key: string; value: string } | null {
  const m = /^\s*([A-Za-zżźćńółęąśŻŹĆĄŚĘŁÓŃ]+)\s*:\s*(.*)$/.exec(line);
  if (m === null) return null;
  const key = OPTION_KEYS[m[1].toLowerCase()];
  return key !== undefined && allowed.includes(key) ? { key, value: m[2].trim() } : null;
}

/**
 * Eine Zahl, wie Menschen sie schreiben: `1 234,5`, `1234.5`, `12 %`, `−3`. `comma`: das Komma trennt Dezimalen
 * (in einer Tabelle mit `|`, `;` oder Tabulator); sonst ist es kein Teil einer Zahl.
 */
export function numberOf(text: string, comma = true): number | null {
  let s = text.trim().replace(/[  \s]/g, '').replace(/[−–]/g, '-').replace(/%$/, '');
  if (s === '' || s === '-') return null;
  if (comma) {
    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(',', '.');
  }
  if (!/^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** `-3..3`, `-3 – 3`, `0 do 10`, `[0, 10]` — ein Bereich zweier Zahlen (die kleinere zuerst). */
export function rangeOf(text: string): [number, number] | null {
  const s = text.trim().replace(/^\[|\]$/g, '');
  const m = /^(.+?)\s*(?:\.\.|…|\s[–—-]\s|;|\sdo\s|\sbis\s|\sto\s)\s*(.+)$/.exec(s) ?? /^(-?[\d.,]+)\s*[–—]\s*(-?[\d.,]+)$/.exec(s);
  if (m === null) return null;
  const a = numberOf(m[1].replace(/^\(|\)$/g, ''), false) ?? numberOf(m[1]);
  const b = numberOf(m[2].replace(/^\(|\)$/g, ''), false) ?? numberOf(m[2]);
  if (a === null || b === null || a === b) return null;
  return a < b ? [a, b] : [b, a];
}

/** Eine Zeile einer Tabelle in Zellen — nach dem Trenner, der in der Kopfzeile steht. */
function cellsOf(line: string, sep: string): string[] {
  if (sep === '|') return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  return line.split(sep).map((c) => c.trim());
}
/** `|---|:-:|--:|` — auch kurz (`:-:`); ein einzelnes `-` in jeder Zelle ist keine Trennzeile (das ist „leer"). */
const isRule = (line: string) => /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(line) && /--|:-|-:/.test(line);
function separatorOf(header: string): string {
  if (header.includes('|')) return '|';
  if (header.includes('\t')) return '\t';
  if (header.includes(';')) return ';';
  return ',';
}

/**
 * Eine Achse in einer Zeile (```plot seit 2026-12-10, ```chart seit 2026-12-14): `0..10 czas [s] step 2` — Bereich, Beschriftung,
 * Strichabstand, jedes Stück für sich (`label` `null`: keine genannt).
 */
function readAxis(value: string, warnings: string[]): { label: string | null; range: [number, number] | null; step: number | null } {
  let rest = value;
  let step: number | null = null;
  const st = AXIS_STEP.exec(rest);
  if (st !== null) {
    const n = numberOf(st[1]);
    if (n === null || !(n > 0)) warnings.push(t('visuals.warn.badStep', { text: st[1] }));
    else step = n;
    rest = rest.slice(0, st.index).trim();
    if (rest === '') return { label: null, range: null, step };
  }
  /* `x: -3..3` ist ein Bereich; `x: czas [s]` die Beschriftung der Achse; `x: -3..3 czas [s]` beides. */
  const m = /^(\S+\s*(?:\.\.|…)\s*\S+)(?:\s+(.*))?$/.exec(rest);
  const r = m === null ? null : rangeOf(m[1]);
  if (r !== null) return { label: m?.[2] ?? null, range: r, step };
  if (/^[-\d.,\s]+(\.\.|…)/.test(rest)) { warnings.push(t('visuals.warn.badRange', { text: rest })); return { label: null, range: null, step }; }
  return { label: rest, range: null, step };
}

/** Zu kleiner Schritt (mehr als 60 Striche) bei festem Bereich: glatte Schritte statt eines schwarzen Kamms. */
function capStep(axis: 'x' | 'y', step: number | null, range: readonly [number, number] | null, warnings: string[]): number | null {
  if (step === null || range === null || (range[1] - range[0]) / step <= MAX_STEP_TICKS) return step;
  warnings.push(t('visuals.warn.stepTooSmall', { axis, step, count: MAX_STEP_TICKS }));
  return null;
}

/** `on`/`off` (auch polnisch und deutsch); `undefined`: nicht verstanden. */
const switchOf = (text: string): boolean | undefined => GRID_WORDS[text.trim().toLowerCase()];

/** `band: średnia min max` (auch mit `;` oder `|` getrennt) — drei Namen von Reihen, auch mit Leerzeichen im Namen. */
function bandOf(text: string, series: readonly string[]): [number, number, number] | null {
  const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
  const idx = (s: string) => series.findIndex((x) => norm(x) === norm(s));
  const all = (ids: number[]) => (ids.every((i) => i >= 0) && ids[1] !== ids[2] ? ids as [number, number, number] : null);
  const parts = text.split(/\s*[;|]\s*/).filter((p) => p !== '');
  if (parts.length === 3) return all(parts.map(idx));
  const words = text.trim().split(/\s+/);
  for (let a = 1; a < words.length; a += 1) {
    for (let b = a + 1; b < words.length; b += 1) {
      const found = all([words.slice(0, a), words.slice(a, b), words.slice(b)].map((w) => idx(w.join(' '))));
      if (found !== null) return found;
    }
  }
  return null;
}

/* -- Diagramm --------------------------------------------------------------------------------------------- */

const CHART_KEYS = ['type', 'title', 'x', 'y', 'unit', 'source', 'data', 'pointer', 'markers', 'hline', 'vline', 'band'] as const;

function readChart(info: string, lines: readonly string[], warnings: string[]): ChartVisual | null {
  const opts: Record<string, string> = { title: info };
  const axes: { x: { range: [number, number] | null; step: number | null }; y: { range: [number, number] | null; step: number | null } } = { x: { range: null, step: null }, y: { range: null, step: null } };
  let data = true;
  let pointer: ChartPointer = 'on';
  let markers: boolean | null = null;
  const refs: ChartRef[] = [];
  const bandTexts: string[] = [];
  /* 2026-12-14 — eine Einstellung; `false`: die Zeile ist keine (dann ist sie Inhalt). */
  const option = (line: string): boolean => {
    const o = optionOf(line, CHART_KEYS);
    if (o === null) return false;
    if (o.key === 'x' || o.key === 'y') {
      /* `x: Rok` bleibt die Beschriftung wie bisher; `x: 0..50 V [ml] step 5` dazu Bereich und Strichabstand. */
      const a = readAxis(o.value, warnings);
      if (a.label !== null) opts[o.key] = a.label;
      if (a.range !== null) axes[o.key].range = a.range;
      if (a.step !== null) axes[o.key].step = a.step;
    } else if (o.key === 'data' || o.key === 'markers') {
      const said = switchOf(o.value);
      if (said === undefined) warnings.push(t('visuals.warn.badSwitch', { key: o.key, text: o.value }));
      else if (o.key === 'data') data = said;
      else markers = said;
    } else if (o.key === 'pointer') {
      const word = o.value.trim().toLowerCase();
      const said = switchOf(word);
      if (CROSSHAIR_WORDS.has(word)) pointer = 'crosshair';
      else if (said === undefined) warnings.push(t('visuals.warn.badPointer', { text: o.value }));
      else pointer = said ? 'on' : 'off';
    } else if (o.key === 'hline' || o.key === 'vline') {
      /* `hline: 7 pH obojętne` — zuerst die Zahl (Komma oder Punkt), dann die Beschriftung. */
      const m = /^(\S+)\s*(.*)$/.exec(o.value);
      const at = m === null ? null : numberOf(m[1]);
      if (m === null || at === null) warnings.push(t('visuals.warn.badRef', { key: o.key, text: o.value }));
      else refs.push({ axis: o.key === 'hline' ? 'y' : 'x', at, label: m[2].trim() });
    } else if (o.key === 'band') bandTexts.push(o.value);
    else opts[o.key] = o.value;
    return true;
  };
  let i = 0;
  for (; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === '') continue;
    if (!option(line)) break;
  }
  let type: ChartType = 'bar';
  if (opts.type !== undefined) {
    const said = CHART_TYPES[opts.type.trim().toLowerCase()];
    if (said === undefined) warnings.push(t('visuals.warn.chartType', { type: opts.type }));
    else type = said;
  }
  let body = lines.slice(i).filter((l) => l.trim() !== '' && !isRule(l));
  if (body.length < 2) { warnings.push(t('visuals.warn.noData')); return null; }
  const sep = separatorOf(body[0]);
  /* 2026-12-14 — nach einer Tabelle mit „|" darf eine Einstellung auch unter ihr stehen (`hline: …` nach den Daten). */
  if (sep === '|') body = body.filter((l, k) => k === 0 || l.trim().startsWith('|') || !option(l));
  const comma = sep !== ',';
  const head = cellsOf(body[0], sep);
  /* 2026-12-14 — `±pH` ist die Spalte der Unsicherheit der Reihe „pH", keine eigene Reihe. */
  const columns = head.slice(1).map((h) => {
    const m = /^(?:±|\+\/-|\+-)\s*(.+)$/.exec(h.trim());
    return m === null ? { name: h, errorOf: null } : { name: h, errorOf: m[1].trim() };
  });
  let series = columns.filter((c) => c.errorOf === null).map((c) => c.name);
  if (series.length === 0) { warnings.push(t('visuals.warn.noSeries')); return null; }
  const cap = type === 'scatter' ? MAX_SCATTER_SERIES : MAX_SERIES;
  if (series.length > cap) { warnings.push(t('visuals.warn.tooManySeries', { count: cap })); series = series.slice(0, cap); }
  /* Je Spalte der Tabelle: die Reihe, deren Wert (`value`) oder deren Unsicherheit (`error`) sie trägt. */
  let seen = 0;
  const roles = columns.map((c) => {
    if (c.errorOf === null) { seen += 1; return seen - 1 < series.length ? { value: seen - 1 } : null; }
    const j = series.findIndex((s) => s.trim().toLowerCase() === c.errorOf!.toLowerCase());
    if (j < 0) { warnings.push(t('visuals.warn.badErrorColumn', { name: c.errorOf })); return null; }
    return { error: j };
  });
  const rowCap = type === 'line' ? MAX_LINE_ROWS : MAX_ROWS;
  const rows: { label: string; at: number | null; values: (number | null)[]; errors: (number | null)[] }[] = [];
  const badError = (row: number, text: string) => warnings.push(t('visuals.warn.badError', { row, text }));
  for (const [n, line] of body.slice(1).entries()) {
    if (rows.length >= rowCap) { warnings.push(t('visuals.warn.tooManyRows', { count: rowCap })); break; }
    const cells = cellsOf(line, sep);
    const values: (number | null)[] = series.map(() => null);
    const errors: (number | null)[] = series.map(() => null);
    roles.forEach((role, k) => {
      if (role === null) return;
      const raw = (cells[k + 1] ?? '').trim();
      if (raw === '' || raw === '-') return;
      if (role.error !== undefined) {
        const e = numberOf(raw, comma);
        if (e === null || e < 0) badError(n + 2, raw); else errors[role.error] = e;
        return;
      }
      /* `3,1 ± 0,2` — der Wert und seine Unsicherheit in einer Zelle. */
      const pm = raw.split(PLUS_MINUS);
      const v = numberOf(pm[0] ?? '', comma);
      if (v === null) { warnings.push(t('visuals.warn.notNumber', { row: n + 2, text: raw })); return; }
      values[role.value!] = v;
      if (pm.length > 1) {
        const e = pm.length === 2 ? numberOf(pm[1] ?? '', comma) : null;
        if (e === null || e < 0) badError(n + 2, raw); else errors[role.value!] = e;
      }
    });
    rows.push({ label: cells[0] ?? '', at: numberOf(cells[0] ?? '', comma), values, errors });
  }
  if (rows.length === 0 || rows.every((r) => r.values.every((v) => v === null))) { warnings.push(t('visuals.warn.noData')); return null; }
  if (type === 'scatter' && rows.some((r) => r.at === null)) { warnings.push(t('visuals.warn.scatterX')); return null; }
  if ((type === 'stacked' || type === 'share') && rows.some((r) => r.values.some((v) => v !== null && v < 0))) warnings.push(t('visuals.warn.negativeParts'));
  const numericX = chartNumericX({ type, rows });
  /* Über 200 Zeilen nur eine Linie auf einer Zahlenachse. */
  if (rows.length > MAX_ROWS && !numericX) { warnings.push(t('visuals.warn.tooManyRows', { count: MAX_ROWS })); rows.length = MAX_ROWS; }
  /* Was dieser Art nicht passt: gewarnt und weggelassen. */
  const vertical = type === 'bar' || type === 'line' || type === 'stacked' || type === 'scatter';
  if (rows.some((r) => r.errors.some((e) => e !== null)) && !(type === 'bar' || type === 'line' || type === 'scatter')) warnings.push(t('visuals.warn.errorsIgnored', { type }));
  const keptRefs = refs.filter((r) => {
    const ok = r.axis === 'y' ? vertical : numericX;
    if (!ok) warnings.push(t(r.axis === 'y' ? 'visuals.warn.hlineIgnored' : 'visuals.warn.vlineIgnored', { type }));
    return ok;
  });
  const bands: ChartBand[] = [];
  for (const text of bandTexts) {
    if (type !== 'line') { warnings.push(t('visuals.warn.bandIgnored', { type })); continue; }
    const b = bandOf(text, series);
    if (b === null) warnings.push(t('visuals.warn.badBand', { text }));
    else bands.push({ series: b[0], lower: b[1], upper: b[2] });
  }
  if ((axes.x.range !== null || axes.x.step !== null) && !numericX) { warnings.push(t('visuals.warn.axisIgnored', { axis: 'x', type })); axes.x = { range: null, step: null }; }
  if ((axes.y.range !== null || axes.y.step !== null) && !vertical) { warnings.push(t('visuals.warn.axisIgnored', { axis: 'y', type })); axes.y = { range: null, step: null }; }
  return {
    kind: 'chart', type, title: opts.title ?? '', x: opts.x ?? (head[0] ?? ''), y: opts.y ?? '', unit: opts.unit ?? '', source: opts.source ?? '', series, rows,
    data, pointer, markers, xRange: axes.x.range, yRange: axes.y.range,
    xStep: capStep('x', axes.x.step, axes.x.range, warnings), yStep: capStep('y', axes.y.step, axes.y.range, warnings), refs: keptRefs, bands
  };
}

/* -- Funktionen ------------------------------------------------------------------------------------------- */

function readPlot(info: string, lines: readonly string[], warnings: string[]): PlotVisual | null {
  const opts: Record<string, string> = { title: info };
  const functions: PlotFunction[] = [];
  const points: PlotPoint[] = [];
  let xRange: [number, number] = [-5, 5];
  let yRange: [number, number] | null = null;
  const steps: { x: number | null; y: number | null } = { x: null, y: null };
  let grid = true;
  const shows: { data: boolean | null; pointer: boolean | null } = { data: null, pointer: null };
  for (const raw of lines) {
    const line = raw.trim();
    if (line === '') continue;
    const o = optionOf(line, ['title', 'x', 'y', 'source', 'point', 'grid', 'data', 'pointer']);
    if (o !== null) {
      if (o.key === 'x' || o.key === 'y') {
        /* 2026-12-10 — `… step 2` am Ende: ein Strich je Vielfaches von 2 (`readAxis`, dieselbe Zeile wie bei ```chart). */
        const a = readAxis(o.value, warnings);
        if (a.step !== null) steps[o.key] = a.step;
        if (a.range !== null) { if (o.key === 'x') xRange = a.range; else yRange = a.range; }
        if (a.label !== null) opts[o.key] = a.label;
        continue;
      }
      if (o.key === 'grid') {
        const said = GRID_WORDS[o.value.trim().toLowerCase()];
        if (said === undefined) warnings.push(t('visuals.warn.badGrid', { text: o.value }));
        else grid = said;
        continue;
      }
      if (o.key === 'data' || o.key === 'pointer') {
        const said = switchOf(o.value);
        if (said === undefined) warnings.push(t('visuals.warn.badSwitch', { key: o.key, text: o.value }));
        else shows[o.key] = said;
        continue;
      }
      if (o.key === 'point') {
        const p = /^\(?\s*([-−\d.,]+)\s*[,;]\s*([-−\d.,]+)\s*\)?\s*(.*)$/.exec(o.value.replace(/,(?=\s*[-−\d])/, ';'));
        const x = p === null ? null : numberOf(p[1], false);
        const y = p === null ? null : numberOf(p[2], false);
        if (p === null || x === null || y === null) warnings.push(t('visuals.warn.badPoint', { text: o.value }));
        else points.push({ x, y, label: p[3].trim() });
        continue;
      }
      opts[o.key] = o.value;
      continue;
    }
    /* `y = …`, `f(x) = …`, `g(x) = … ; etykieta` — eine Funktion von x. */
    const f = /^([A-Za-zα-ω][\w']*(?:\(x\))?)\s*=\s*(.+)$/.exec(line);
    if (f !== null) {
      if (functions.length >= MAX_FUNCTIONS) { warnings.push(t('visuals.warn.tooManyFunctions', { count: MAX_FUNCTIONS })); continue; }
      functions.push({ label: f[1] === 'y' ? `y = ${f[2].trim()}` : `${f[1]} = ${f[2].trim()}`, name: f[1], expr: f[2].trim() });
      continue;
    }
    warnings.push(t('visuals.warn.badLine', { text: line }));
  }
  if (functions.length === 0 && points.length === 0) { warnings.push(t('visuals.warn.noFunction')); return null; }
  /* Zu kleiner Schritt (mehr als 60 Striche): glatte Schritte statt eines schwarzen Kamms. */
  steps.x = capStep('x', steps.x, xRange, warnings);
  steps.y = capStep('y', steps.y, yRange, warnings);
  return { kind: 'plot', title: opts.title ?? '', x: opts.x ?? 'x', y: opts.y ?? 'y', source: opts.source ?? '', functions, points, xRange, yRange, xStep: steps.x, yStep: steps.y, grid, data: shows.data, pointer: shows.pointer };
}

/* -- Schema und Baum -------------------------------------------------------------------------------------- */

const EDGE = /^(.+?)\s*(<->|-->|->|<-|\.\.>|\.\.|--|—>|→|↔)\s*(.+?)(?:\s*:\s*(.+))?$/;
const unquote = (s: string) => s.trim().replace(/^["„“](.*)["”]$/, '$1').trim();

function readDiagram(info: string, lines: readonly string[], warnings: string[], tree: boolean): DiagramVisual | null {
  const opts: Record<string, string> = { title: info };
  const nodes = new Map<string, DiagramNode>();
  const edges: DiagramEdge[] = [];
  const node = (text: string): string | null => {
    /* `id[Etykieta]` nennt einen Knoten einmal mit langem Text; danach genügt `id`. */
    const m = /^([^[\]]+?)\s*\[(.+)\]$/.exec(text.trim());
    const id = unquote(m === null ? text : m[1]);
    if (id === '') return null;
    const label = m === null ? id : unquote(m[2]);
    const had = nodes.get(id);
    if (had === undefined) {
      if (nodes.size >= MAX_NODES) { warnings.push(t('visuals.warn.tooManyNodes', { count: MAX_NODES })); return null; }
      nodes.set(id, { id, label });
    } else if (m !== null) nodes.set(id, { id, label });
    return id;
  };
  if (tree) {
    /* Ein Baum: jede Zeile ein Knoten, eingerückt unter den letzten weniger eingerückten (auch „- " davor). */
    const stack: { depth: number; id: string }[] = [];
    let seen = 0;
    for (const raw of lines) {
      if (raw.trim() === '') continue;
      const o = optionOf(raw, ['title', 'direction', 'source']);
      if (o !== null && stack.length === 0) { opts[o.key] = o.value; continue; }
      const depth = raw.replace(/\t/g, '  ').search(/\S/);
      const text = raw.trim().replace(/^[-*•]\s+/, '');
      seen += 1;
      /* Gleicher Wortlaut zweimal im Baum: zwei Knoten (ein Baum hat keine Kreise). */
      const label = unquote(text);
      const id = nodes.has(label) ? `${label}#${seen}` : label;
      if (nodes.size >= MAX_NODES) { warnings.push(t('visuals.warn.tooManyNodes', { count: MAX_NODES })); break; }
      nodes.set(id, { id, label });
      while (stack.length > 0 && stack[stack.length - 1].depth >= depth) stack.pop();
      if (stack.length > 0) edges.push({ from: stack[stack.length - 1].id, to: id, label: '', style: 'line' });
      stack.push({ depth, id });
    }
  } else {
    for (const raw of lines) {
      const line = raw.trim();
      if (line === '') continue;
      const o = optionOf(line, ['title', 'direction', 'source']);
      if (o !== null) { opts[o.key] = o.value; continue; }
      /* Eine Kette `A -> B -> C` ist zwei Kanten. */
      const parts = line.split(/\s*(<->|-->|->|<-|\.\.>|\.\.|--|—>|→|↔)\s*/);
      if (parts.length >= 3) {
        const last = parts[parts.length - 1];
        const colon = /^(.+?)\s*:\s*(.+)$/.exec(last);
        const tail = parts.length === 3 && colon !== null && !/\[[^\]]*:/.test(last) ? colon[1] : last;
        const label = parts.length === 3 && colon !== null && tail === colon[1] ? colon[2].trim() : '';
        const chain = [...parts.slice(0, -1), tail];
        for (let k = 0; k + 2 < chain.length; k += 2) {
          const a = node(chain[k]);
          const b = node(chain[k + 2]);
          const op = chain[k + 1];
          if (a === null || b === null) continue;
          const style: EdgeStyle = op === '--' ? 'line' : op === '..' || op === '..>' ? 'dashed' : op === '<->' || op === '↔' ? 'both' : 'arrow';
          if (op === '<-') edges.push({ from: b, to: a, label, style });
          else edges.push({ from: a, to: b, label, style });
        }
        continue;
      }
      if (!EDGE.test(line)) { if (node(line) === null) warnings.push(t('visuals.warn.badLine', { text: line })); }
    }
  }
  if (nodes.size === 0) { warnings.push(t('visuals.warn.noNodes')); return null; }
  const dir = (opts.direction ?? '').trim().toLowerCase();
  const direction = ['right', 'prawo', 'w prawo', 'rechts', 'lr', 'horizontal', 'poziomo'].includes(dir) ? 'right' : 'down';
  if (dir !== '' && direction === 'down' && !['down', 'dół', 'w dół', 'unten', 'td', 'vertical', 'pionowo'].includes(dir)) warnings.push(t('visuals.warn.direction', { text: opts.direction ?? '' })); // i18n-ignore (Schreibweisen, keine Anzeige)
  return { kind: 'diagram', tree, title: opts.title ?? '', source: opts.source ?? '', direction, nodes: [...nodes.values()], edges };
}

/* -- Zeitleiste ------------------------------------------------------------------------------------------- */

function readTimeline(info: string, lines: readonly string[], warnings: string[]): TimelineVisual | null {
  const opts: Record<string, string> = { title: info };
  const items: { when: string; what: string }[] = [];
  for (const raw of lines) {
    const line = raw.trim().replace(/^[-*•]\s+/, '');
    if (line === '') continue;
    const o = items.length === 0 ? optionOf(line, ['title', 'source']) : null;
    if (o !== null) { opts[o.key] = o.value; continue; }
    /* `1815: Narodziny`, `1939–1945: Wojna`, `XIV w. — …`: das Datum vor dem ersten „:" oder „ — ". */
    const m = /^(.{1,60}?)\s*(?::|\s[—–]\s)\s*(.+)$/.exec(line);
    if (m === null) { warnings.push(t('visuals.warn.badLine', { text: line })); continue; }
    if (items.length >= MAX_ITEMS) { warnings.push(t('visuals.warn.tooManyItems', { count: MAX_ITEMS })); break; }
    items.push({ when: m[1].trim(), what: m[2].trim() });
  }
  if (items.length === 0) { warnings.push(t('visuals.warn.noItems')); return null; }
  return { kind: 'timeline', title: opts.title ?? '', source: opts.source ?? '', items };
}

/* -- Tafel ------------------------------------------------------------------------------------------------ */

function readBoard(info: string, body: string): ReadVisual {
  const { scheme, bad } = readSchemeText(info, body.replace(/\r\n?/g, '\n'));
  const where = t('scheme.what', { name: scheme.name === '' ? scheme.form : plainWords(scheme.name) });
  const words = new Map(scheme.items.map((x) => [x.id, plainWords(x.text)]));
  const inner = new Map(scheme.items.map((x) => [x.id, (x.child?.items ?? []).map((k) => k.id)]));
  const warnings = [
    ...bad.map((b) => t('scheme.check.line', { where, line: b.line, text: b.text })),
    ...checkScheme(scheme, builtInBook, (id) => words.get(id) ?? '', (id) => inner.get(id) ?? []).map((p) => t(`scheme.check.${p.key}`, { where, ...p.values }))
  ];
  return { visual: scheme.items.length === 0 ? null : { kind: 'board', scheme }, warnings };
}

/* -- Ganz ------------------------------------------------------------------------------------------------- */

/** Ein umzäunter Block als Grafik: `lang` die Art nach den drei Backticks, `info` der Rest der Zeile (der Titel). */
export function readVisual(lang: string, info: string, body: string): ReadVisual {
  const kind = visualKindOf(lang);
  const warnings: string[] = [];
  if (kind === null) return { visual: null, warnings: [t('visuals.warn.unknownKind', { kind: lang })] };
  const lines = body.replace(/\r\n?/g, '\n').split('\n');
  const title = info.trim();
  if (kind === 'map') {
    const read = readMapText(title, body);
    return { visual: read.spec === null ? null : { kind: 'map', spec: read.spec }, warnings: [...read.warnings] };
  }
  if (kind === 'board') return readBoard(title, body);
  const visual = kind === 'chart' ? readChart(title, lines, warnings)
    : kind === 'plot' ? readPlot(title, lines, warnings)
    : kind === 'timeline' ? readTimeline(title, lines, warnings)
    : readDiagram(title, lines, warnings, kind === 'tree');
  return { visual, warnings };
}

/**
 * Eine Grafik als schlichter Text — für die Suche, Auszüge, Vorlesen und alles, was keine Bilder zeigt: was sie ist, ihr
 * Titel, dann ihr Inhalt Zeile für Zeile (die Werte einer Tabelle, die Kanten eines Schemas, die Daten einer Zeitleiste).
 */
export function visualPlain(lang: string, info: string, body: string): string {
  const { visual } = readVisual(lang, info, body);
  if (visual === null) return '';
  const head = (word: string, title: string) => (title === '' ? word : `${word}: ${title}`);
  switch (visual.kind) {
    case 'chart': return chartPlain(visual, head(t('visuals.plain.chart'), visual.title)).join('\n');
    case 'plot': return [head(t('visuals.plain.plot'), visual.title), ...visual.functions.map((f) => f.label), ...visual.points.map((p) => `(${p.x}; ${p.y}) ${p.label}`.trim())].join('\n');
    case 'timeline': return [head(t('visuals.plain.timeline'), visual.title), ...visual.items.map((i) => `${i.when}: ${i.what}`)].join('\n');
    /* 2026-12-06 — nie Koordinaten: eine Karte als Text sind ihr Titel und ihre Beschriftungen. */
    case 'map': return [head(t('visuals.plain.map'), visual.spec.title), ...visual.spec.shapes.map((x) => x.label).filter((x) => x !== '')].join('\n');
    case 'board': return [head(t('visuals.plain.board'), plainWords(visual.scheme.name)), ...schemePlain({ ...visual.scheme, name: '' }, (kind) => t(`scheme.relation.${kind}`))].join('\n');
    case 'diagram': {
      const label = new Map(visual.nodes.map((n) => [n.id, n.label] as const));
      const linked = new Set(visual.edges.flatMap((e) => [e.from, e.to]));
      return [head(t(visual.tree ? 'visuals.plain.tree' : 'visuals.plain.diagram'), visual.title),
        ...visual.edges.map((e) => `${label.get(e.from)} → ${label.get(e.to)}${e.label === '' ? '' : ` (${e.label})`}`),
        ...visual.nodes.filter((n) => !linked.has(n.id)).map((n) => n.label)].join('\n');
    }
  }
}

/**
 * Ein Diagramm in Worten (Suche, MCP, Vorlesen). 2026-12-14 — mit `data: off` nur Titel, Achsen und Reihen (die Werte abzulesen
 * ist die Aufgabe); Bezugslinien immer, Unsicherheiten als „3.1 ± 0.2". `fmt`: wie eine Zahl dasteht (hier wie gespeichert).
 */
export function chartPlain(v: ChartVisual, head: string, fmt: (n: number) => string = String): string[] {
  const refs = v.refs.map((r) => t(r.axis === 'y' ? 'visuals.plain.hline' : 'visuals.plain.vline', { label: r.label, at: fmt(r.at) }).replace(/\s+:/, ':').trim());
  const hidden = chartBoundOnly(v);
  if (!v.data) {
    return [head, t('visuals.plain.axisX', { name: v.x }), ...(v.y === '' ? [] : [t('visuals.plain.axisY', { name: v.y })]),
      t('visuals.plain.series', { names: v.series.filter((_s, j) => !hidden.has(j)).join(', ') }), ...refs];
  }
  const cell = (x: number | null, e: number | null | undefined) => (x === null ? '–' : e === null || e === undefined ? fmt(x) : `${fmt(x)} ± ${fmt(e)}`);
  return [head, [v.x, ...v.series].join(' | '), ...v.rows.map((r) => [r.label, ...r.values.map((x, j) => cell(x, r.errors[j]))].join(' | ')), ...refs];
}

/* -- Zum Einfügen ------------------------------------------------------------------------------------------ */

/** Was der Knopf „Wstaw grafikę" einfügt — je Art ein kleines, richtiges Beispiel in der Sprache der App. */
export function visualTemplate(kind: VisualKind | 'table'): string {
  switch (kind) {
    case 'chart': return [`\`\`\`chart ${t('visuals.template.chartTitle')}`, 'type: bar', `| ${t('visuals.template.year')} | ${t('visuals.template.seriesA')} | ${t('visuals.template.seriesB')} |`, '| 2020 | 12 | 9 |', '| 2021 | 15 | 11 |', '| 2022 | 18 | 14 |', '```'].join('\n');
    case 'plot': return [`\`\`\`plot ${t('visuals.template.plotTitle')}`, 'y = x^2 / 4', 'y = sin(x)', 'x: -4..4', `point: 2, 1 ${t('visuals.template.point')}`, '```'].join('\n');
    case 'diagram': return [`\`\`\`diagram ${t('visuals.template.diagramTitle')}`, `${t('visuals.template.cause')} -> ${t('visuals.template.effect')}: ${t('visuals.template.leadsTo')}`, `${t('visuals.template.effect')} -> ${t('visuals.template.result')}`, `${t('visuals.template.cause')} ..> ${t('visuals.template.result')}`, '```'].join('\n');
    case 'tree': return [`\`\`\`tree ${t('visuals.template.treeTitle')}`, t('visuals.template.root'), `  ${t('visuals.template.branch')} 1`, `    ${t('visuals.template.leaf')} 1a`, `    ${t('visuals.template.leaf')} 1b`, `  ${t('visuals.template.branch')} 2`, '```'].join('\n');
    case 'timeline': return [`\`\`\`timeline ${t('visuals.template.timelineTitle')}`, `1815: ${t('visuals.template.eventA')}`, `1841: ${t('visuals.template.eventB')}`, `1859–1888: ${t('visuals.template.eventC')}`, '```'].join('\n');
    case 'map': return [`\`\`\`map ${t('visuals.template.mapTitle')}`, 'view: 52.1, 19.4 @ 5', 'area: 48.5, 13.5 .. 55.5, 25.5', 'zoom: 4..9', 'layers: water, land, borders', `pin: 52.23, 21.01 ${t('visuals.template.mapPin')}`, `line: 52.23, 21.01; 50.06, 19.94 ${t('visuals.template.mapLine')}`, '```'].join('\n');
    case 'board': return [`\`\`\`board converge ${t('visuals.template.boardTitle')}`, `cause: ${t('visuals.template.boardA')}`, `cause: ${t('visuals.template.boardB')}`, `result: ${t('visuals.template.result')}`, '```'].join('\n');
    case 'table': return [`| ${t('visuals.template.colA')} | ${t('visuals.template.colB')} |`, '|---|---|', `| ${t('visuals.template.cellA')} | ${t('visuals.template.cellB')} |`].join('\n');
  }
}
