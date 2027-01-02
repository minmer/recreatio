/**
 * 2026-11-05 — DIE SPRACHEN DER ANWENDUNG: Englisch (Vorgabe), Deutsch, Polnisch.
 *
 * <b>Kein Text im Code.</b> Jeder Text der Oberfläche steht in `src/locales/<sprache>/<datei>.json`
 * und wird hier mit seinem Schlüssel geholt: `t('calendar.today')` liest `today` aus
 * `locales/<sprache>/calendar.json`. Übersetzen heisst: die Dateien dieses Ordners übersetzen.
 * Die Regeln stehen in documentation/LOCALIZATION.md.
 *
 * <b>Drei Ebenen der Wahl.</b> Die Sprache der Anwendung (je Gerät, `recreatio.lang`), darüber je
 * Teil der Anwendung eine eigene (`recreatio.lang.sections`, z. B. Nauka auf Deutsch), darüber je
 * Seite und je Baustein einer Seite die, die ihr Autor festgelegt hat — als `<LangScope>` um den
 * Teilbaum. `useT()` folgt dem nächsten Scope.
 *
 * 2026-12-26 — <b>Das blanke `t()` spricht, was gerade auf dem Bildschirm steht.</b> Bisher folgte es immer der
 * Anwendung, und ein Teil mit eigener Sprache stand halb in der anderen (Daten, Fehler, Listen aus Hilfsfunktionen).
 * Der Teil, der offen ist (`<LangScope section>`), und eine Seite mit eigener Sprache (`main`) melden sie hier an
 * (`here`); davon gibt es immer nur einen. Der Rahmen (Menü, Suche, Weg) nimmt `useT()` und bleibt bei der Anwendung.
 *
 * <b>Ein Speicher auf `globalThis`.</b> Die Prüfskripte bündeln einzelne Module mit esbuild, jedes
 * mit seiner eigenen Kopie dieses Moduls; über `globalThis` sehen alle dieselben Wörterbücher
 * (`scripts/i18n-node.mjs` füllt sie in Node).
 */

import { fetchPart } from './missingPart';
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';

export type Lang = 'en' | 'de' | 'pl';
export const LANGS: readonly Lang[] = ['en', 'de', 'pl'];
export const DEFAULT_LANG: Lang = 'en';
/* Jede Sprache in ihrem eigenen Namen — so findet man die eigene auch in einer fremden Oberfläche. */
export const LANG_NAME: Readonly<Record<Lang, string>> = { en: 'English', de: 'Deutsch', pl: 'Polski' }; // i18n-ignore

export const isLang = (x: unknown): x is Lang => x === 'en' || x === 'de' || x === 'pl';

/** Die Kennung für `Intl` und `toLocale…String`. */
export const localeOf = (lang: Lang): string => (lang === 'de' ? 'de-DE' : lang === 'pl' ? 'pl-PL' : 'en-GB');

/* -- Der Speicher ----------------------------------------------------------- */

export type Message = string | { readonly [key: string]: Message };
export type Dictionary = { readonly [key: string]: Message };
type Params = Readonly<Record<string, string | number>>;

interface Store {
  app: Lang;
  /** Die Sprache des offenen Teils oder der offenen Seite; fehlt sie, gilt `app`. */
  here?: Lang | null;
  /** Hat der MENSCH sie für diesen Teil gewählt? Dann geht sie der Sprache einer Baza vor (`cogita/lang.ts`). */
  picked?: Lang | null;
  dicts: Partial<Record<Lang, Record<string, Dictionary>>>;
  loading: Partial<Record<Lang, Promise<void>>>;
  loader: ((lang: Lang) => Promise<Record<string, Dictionary>>) | null;
  version: number;
  listeners: Set<() => void>;
}

const G = globalThis as { __recreatioI18n?: Store };
const S: Store = (G.__recreatioI18n ??= { app: DEFAULT_LANG, dicts: {}, loading: {}, loader: null, version: 0, listeners: new Set() });

const notify = () => {
  S.version += 1;
  for (const one of S.listeners) one();
};
const subscribe = (fn: () => void) => {
  S.listeners.add(fn);
  return () => { S.listeners.delete(fn); };
};

/** Die Dateien einer Sprache eintragen (der Lader in `src/locales/`, die Prüfskripte in Node). */
export function registerLang(lang: Lang, files: Record<string, Dictionary>): void {
  const had = S.dicts[lang] !== undefined;
  const dicts: Record<string, Dictionary> = { ...(S.dicts[lang] ?? {}) };
  /* A build brings a file in pieces (one first name after another), so a file is added to and not replaced. */
  for (const [name, words] of Object.entries(files)) dicts[name] = { ...dicts[name], ...words };
  S.dicts[lang] = dicts;
  /*
   * More words of a language that is there already belong to a chunk nobody has seen yet: what stands on the screen says the same as before.
   * A new `t` for all of it would start every effect that depends on `t` again (lists asked twice, a form being filled in set back).
   */
  if (!had || P.source === null || P.short === true || (W.__recreatioMisses?.size ?? 0) > 0) { P.short = false; notify(); }
}

/** Wer die Dateien einer Sprache holt (`src/locales/index.ts`). */
export function setLangLoader(loader: (lang: Lang) => Promise<Record<string, Dictionary>>): void {
  S.loader = loader;
}

export const langLoaded = (lang: Lang): boolean => S.dicts[lang] !== undefined;
/** Loaded, with the words of everything opened so far. */
export const langReady = (lang: Lang): boolean => langLoaded(lang) && (P.source === null || missing(lang).length === 0);
/** This language stands on the screen beside the one of the view: what is opened next gives its words a moment. */
export const noteSpoken = (lang: Lang): void => { (P.spoken ??= new Set()).add(lang); };

/* -- A build loads the words in parts (vite.words.ts) ------------------------ */

type WordsSource = (lang: Lang, part: string) => Promise<Record<string, Dictionary>>;
interface Parts {
  source: WordsSource | null;
  /** The languages somebody asked for: the words of every chunk opened are fetched in all of them, but only the language on the screen holds it up. */
  asked: Set<Lang>;
  /** Languages that stood somewhere on the screen beside the one of the view (the words of a base, a part of a page). */
  spoken?: Set<Lang>;
  /** A text was said in another language because its words were not here yet: when they come, it is drawn again. */
  short?: boolean;
  done: Partial<Record<Lang, Set<string>>>;
  pending: Map<string, Promise<Record<string, Dictionary>>>;
}
const W = globalThis as {
  __recreatioParts?: Parts;
  /** The parts needed by the chunks evaluated or opened so far. */
  __recreatioWords?: string[];
  /** What every `import()` of a build goes through: the words first, then the module. */
  __recreatioImport?: <M>(parts: readonly string[], load: () => Promise<M>) => Promise<M>;
  /** Keys asked for without words — the weight check expects none. */
  __recreatioMisses?: Set<string>;
};
const P: Parts = (W.__recreatioParts ??= { source: null, asked: new Set(), done: {}, pending: new Map() });

const missing = (lang: Lang): string[] => [...new Set(W.__recreatioWords ?? [])].filter((part) => !P.done[lang]?.has(part));

/** Another language comes beside everything else, a few files at a time: a whole one is some 150 files, and a burst is refused. */
const LANE = 4;
let running = 0;
const queue: (() => void)[] = [];
async function inLane<R>(run: () => Promise<R>): Promise<R> {
  if (running >= LANE) await new Promise<void>((r) => { queue.push(r); }); else running += 1;
  try { return await run(); } finally { const next = queue.shift(); if (next === undefined) running -= 1; else next(); }
}

/** What the screen speaks. Before the first words are asked for (the start) nothing is waited for. */
const onScreen = (): Lang[] => [...new Set([S.app, ...(S.here == null ? [] : [S.here])])].filter((lang) => P.asked.has(lang));

/** The words of a language: all that is missing, or only those of `only` (the chunk that waits for them). */
async function fillWords(lang: Lang, only?: readonly string[]): Promise<void> {
  const source = P.source!;
  const some = langLoaded(lang) ? only : undefined;
  const needs = (): string[] => (some === undefined ? missing(lang) : [...new Set(some)].filter((part) => !P.done[lang]?.has(part)));
  for (let parts = needs(); parts.length > 0 || !langLoaded(lang); parts = needs()) {
    const got = await Promise.all(parts.map((part) => {
      const key = `${lang}/${part}`;
      let one = P.pending.get(key);
      if (one === undefined) {
        one = onScreen().includes(lang) ? source(lang, part) : inLane(() => source(lang, part));
        P.pending.set(key, one);
        one.catch(() => P.pending.delete(key));
      }
      return one;
    }));
    const done = (P.done[lang] ??= new Set());
    for (const part of parts) done.add(part);
    const files: Record<string, Dictionary> = {};
    for (const part of got) for (const [name, words] of Object.entries(part)) files[name] = { ...files[name], ...words };
    registerLang(lang, files);
  }
}

/** How long a part waits for a language that stands beside the view's own, ms. */
const NEAR_MS = 2500;

export function setWordsSource(source: WordsSource): void {
  P.source = source;
  W.__recreatioImport = <M,>(parts: readonly string[], load: () => Promise<M>): Promise<M> => {
    (W.__recreatioWords ??= []).push(...parts);
    return fetchPart(async () => {
      const screen = onScreen();
      const behind = [...P.asked].filter((lang) => !screen.includes(lang) && missing(lang).length > 0);
      const beside = behind.map((lang) => ({ lang, filled: fillWords(lang).catch(() => undefined) }));
      await Promise.all(screen.filter((lang) => !langLoaded(lang) || parts.some((part) => !P.done[lang]?.has(part))).map((lang) => fillWords(lang, parts)));
      /* A language that stands beside it on the screen gets a moment; without it the text comes in the language of the app. */
      const near = beside.filter((one) => P.spoken?.has(one.lang));
      if (near.length > 0) await Promise.race([Promise.all(near.map((one) => one.filled)), new Promise((r) => { setTimeout(r, NEAR_MS); })]);
      return load();
    });
  };
}

/** Eine Sprache laden — einmal; danach sofort. */
export function loadLang(lang: Lang): Promise<void> {
  if (P.source !== null) {
    P.asked.add(lang);
    if (langReady(lang)) return Promise.resolve();
    return fillWords(lang).catch(() => undefined);
  }
  if (langLoaded(lang)) return Promise.resolve();
  const had = S.loading[lang];
  if (had !== undefined) return had;
  if (S.loader === null) return Promise.resolve();
  const loader = S.loader;
  const p = loader(lang).then((files) => registerLang(lang, files)).catch(() => { delete S.loading[lang]; });
  S.loading[lang] = p;
  return p;
}

/* -- Die Wahl --------------------------------------------------------------- */

const KEY_APP = 'recreatio.lang';
const KEY_SECTIONS = 'recreatio.lang.sections';
/* 2026-12-26 — wann auf diesem Gerät gewählt wurde; daran hängt der Abgleich mit dem Konto (`core/langSync.ts`). */
const KEY_AT = 'recreatio.lang.at';

const readStore = (key: string): string | null => {
  try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; }
};
const writeStore = (key: string, value: string | null): void => {
  try {
    if (value === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, value);
  } catch { /* ohne Speicher gilt die Wahl bis zum Neuladen */ }
};

/** Die gewählte Sprache, sonst die des Browsers (wenn es eine der drei ist), sonst Englisch. */
export function initialLang(): Lang {
  const chosen = readStore(KEY_APP);
  if (isLang(chosen)) return chosen;
  const nav = (globalThis as { navigator?: { languages?: readonly string[]; language?: string } }).navigator;
  for (const tag of nav?.languages ?? (nav?.language !== undefined ? [nav.language] : [])) {
    const base = tag.slice(0, 2).toLowerCase();
    if (isLang(base)) return base;
  }
  return DEFAULT_LANG;
}

/** Hat jemand die Sprache selbst gewählt (oder folgt sie dem Browser)? */
export const langChosen = (): boolean => isLang(readStore(KEY_APP));

/** Die Sprache, die gerade gesprochen wird: die des offenen Teils (oder der offenen Seite), sonst die der Anwendung. */
export const appLang = (): Lang => S.here ?? S.app;

/** Was der Mensch für den offenen Teil gewählt hat — `null`: nichts, er folgt der Anwendung. */
export const pickedLang = (): Lang | null => S.picked ?? null;

/**
 * 2026-11-15 — ETWAS IN EINER ANDEREN SPRACHE RECHNEN (der Druck eines Werks in seiner Sprache): für die Dauer von
 * `fn` gibt das blanke `t()` diese Sprache, danach wieder die der Anwendung. Nur für synchronen Code; die Sprache
 * muss geladen sein (`loadLang`). Nichts wird gemeldet — kein Bild zeichnet sich dabei neu.
 */
export function withLang<R>(lang: Lang, fn: () => R): R {
  const was = S.app;
  const here = S.here;
  S.app = lang;
  S.here = null;
  try { return fn(); } finally { S.app = was; S.here = here; }
}

/**
 * Die Sprache der Anwendung setzen. Mit `persist` wird sie gemerkt und die Karte neu geladen: Texte,
 * die schon gezeichnet sind (Menüs, gemerkte Listen), sollen nicht halb in der alten Sprache stehen.
 * `null` heisst: wieder dem Browser folgen.
 */
export function setAppLang(lang: Lang | null, persist = true): void {
  if (persist) {
    writeStore(KEY_APP, lang);
    stamp('app', Date.now());
    for (const one of chosen) one();
    globalThis.location?.reload();
    return;
  }
  S.app = lang ?? DEFAULT_LANG;
  if (globalThis.document !== undefined) globalThis.document.documentElement.lang = S.app;
  notify();
}

/** Die Teile der Anwendung, die eine eigene Sprache haben können (Bezeichnungen: `i18n.section.<id>`). */
export const SECTIONS = [
  'workspace', 'areas', 'calendar', 'chat', 'forms', 'pages', 'library', 'scriptorium', 'cantorium', 'knowledge', 'learn', 'orbis',
  'masses', 'bookings', 'people', 'communities', 'roles', 'addresses', 'sms', 'lamps', 'registry', 'reports', 'account', 'lab'
] as const;
export type Section = (typeof SECTIONS)[number];

export function sectionLangs(): Partial<Record<Section, Lang>> {
  try {
    const raw = JSON.parse(readStore(KEY_SECTIONS) ?? '{}') as Record<string, unknown>;
    const out: Partial<Record<Section, Lang>> = {};
    for (const s of SECTIONS) { const v = raw[s]; if (isLang(v)) out[s] = v; }
    return out;
  } catch { return {}; }
}

export const sectionLang = (section: Section): Lang | null => sectionLangs()[section] ?? null;

/** Einem Teil eine eigene Sprache geben (`null`: er folgt der Anwendung). Gilt sofort. */
export function setSectionLang(section: Section, lang: Lang | null): void {
  const all: Record<string, Lang> = { ...sectionLangs() };
  if (lang === null) delete all[section];
  else all[section] = lang;
  writeStore(KEY_SECTIONS, JSON.stringify(all));
  stamp(section, Date.now());
  if (lang !== null) void loadLang(lang);
  notify();
  for (const one of chosen) one();
}

/* -- Die Wahl und das Konto (2026-12-26) -------------------------------------- */

/** Wofür eine Sprache gewählt wird: die ganze Anwendung oder ein Teil. */
export type LangPart = Section | 'app';
/** Eine Wahl und wann sie fiel. `lang` null: ausdrücklich keine eigene; `at` 0: aus der Zeit davor. */
export interface LangMark { readonly lang: Lang | null; readonly at: number }
export type LangMarks = Partial<Record<LangPart, LangMark>>;

const chosen = new Set<() => void>();
/** Meldet jede Wahl, die jemand auf diesem Gerät trifft. */
export function onLangChosen(fn: () => void): () => void {
  chosen.add(fn);
  return () => { chosen.delete(fn); };
}

function stamps(): Partial<Record<LangPart, number>> {
  try {
    const raw = JSON.parse(readStore(KEY_AT) ?? '{}') as Record<string, unknown>;
    const out: Partial<Record<LangPart, number>> = {};
    for (const one of ['app', ...SECTIONS] as const) { const n = raw[one]; if (typeof n === 'number' && Number.isFinite(n) && n > 0) out[one] = n; }
    return out;
  } catch { return {}; }
}
const stamp = (part: LangPart, at: number): void => writeStore(KEY_AT, JSON.stringify({ ...stamps(), [part]: at }));

/** Was auf diesem Gerät gewählt ist — nur, wofür jemand gewählt hat. */
export function langMarks(): LangMarks {
  const at = stamps();
  const own = sectionLangs();
  const app = readStore(KEY_APP);
  const out: LangMarks = {};
  if (isLang(app) || at.app !== undefined) out.app = { lang: isLang(app) ? app : null, at: at.app ?? 0 };
  for (const one of SECTIONS) if (own[one] !== undefined || at[one] !== undefined) out[one] = { lang: own[one] ?? null, at: at[one] ?? 0 };
  return out;
}

/** Was das Konto weiss, auf dieses Gerät legen — ohne Neuladen; die Sprache der Anwendung wechselt, sobald ihre Wörter da sind. */
export async function takeLangMarks(marks: LangMarks): Promise<void> {
  const all: Record<string, Lang> = { ...sectionLangs() };
  let parts = false;
  for (const one of SECTIONS) {
    const mark = marks[one];
    if (mark === undefined) continue;
    parts = true;
    if (mark.lang === null) delete all[one]; else { all[one] = mark.lang; void loadLang(mark.lang); }
    stamp(one, mark.at);
  }
  if (parts) { writeStore(KEY_SECTIONS, JSON.stringify(all)); notify(); }
  if (marks.app === undefined) return;
  writeStore(KEY_APP, marks.app.lang);
  stamp('app', marks.app.at);
  const lang = initialLang();
  await loadLang(lang);
  if (langReady(lang) && lang !== S.app) setAppLang(lang, false);
}

/**
 * Beim Start, vor dem ersten Bild: die Sprache festlegen und ihre Dateien laden.
 */
export async function startI18n(lang: Lang = initialLang()): Promise<void> {
  S.app = lang;
  if (globalThis.document !== undefined) globalThis.document.documentElement.lang = lang;
  await loadLang(lang);
  /* Englisch wird NICHT dazu geladen: app-i18n-check verlangt in jeder Sprache jeden Schlüssel — der Rückfall träfe nie. */
  const own = new Set(Object.values(sectionLangs()));
  for (const one of own) void loadLang(one);
}

/* -- Das Nachschlagen ------------------------------------------------------- */

const PLURALS = new Map<Lang, Intl.PluralRules>();
const pluralOf = (lang: Lang, n: number): string => {
  let rules = PLURALS.get(lang);
  if (rules === undefined) { rules = new Intl.PluralRules(localeOf(lang)); PLURALS.set(lang, rules); }
  return rules.select(n);
};

function find(lang: Lang, key: string): Message | undefined {
  const dot = key.indexOf('.');
  if (dot < 0) return undefined;
  let at: Message | undefined = S.dicts[lang]?.[key.slice(0, dot)];
  for (const part of key.slice(dot + 1).split('.')) {
    if (at === undefined || typeof at === 'string') return undefined;
    at = at[part];
  }
  return at;
}

const fill = (text: string, params: Params | undefined): string =>
  params === undefined ? text : text.replace(/\{(\w+)\}/g, (all, name: string) => (name in params ? String(params[name]) : all));

/**
 * Ein Text in einer bestimmten Sprache. `{name}` wird aus `params` gefüllt; ist der Eintrag eine
 * Mehrzahl (`{ "one": …, "few": …, "many": …, "other": … }`), wählt `params.count` die Form.
 * Fehlt er in der Sprache, kommt der englische, fehlt auch der, der Schlüssel selbst.
 */
export function tIn(lang: Lang, key: string, params?: Params): string {
  let msg = find(lang, key);
  let from = lang;
  /* Its words are still on their way: the language of the app has them. */
  if (msg === undefined && P.source !== null && lang !== S.app) { msg = find(S.app, key); if (msg !== undefined) { from = S.app; P.short = true; } }
  if (msg === undefined && lang !== DEFAULT_LANG) { msg = find(DEFAULT_LANG, key); from = DEFAULT_LANG; }
  if (msg === undefined) { if (P.source !== null && langLoaded(lang)) (W.__recreatioMisses ??= new Set()).add(key); return key; }
  if (typeof msg !== 'string') {
    const n = typeof params?.count === 'number' ? params.count : Number(params?.count ?? NaN);
    const form = Number.isFinite(n) ? msg[pluralOf(from, n)] ?? msg.other : msg.other;
    msg = typeof form === 'string' ? form : key;
  }
  return fill(msg, params);
}

/** Ein Text in der Sprache, die gerade gesprochen wird (`appLang`) — für Code ausserhalb von Komponenten. In Komponenten: `useT()`. */
export const t = (key: string, params?: Params): string => tIn(appLang(), key, params);

/** Gibt es diesen Schlüssel (in der Sprache, sonst auf Englisch)? Für Schlüssel aus Daten (`kind.${x}`). */
export const hasKey = (key: string, lang: Lang = appLang()): boolean => find(lang, key) !== undefined || find(DEFAULT_LANG, key) !== undefined;

/** Ein Text, dessen Schlüssel aus Daten kommt — mit eigenem Rückfall, wenn es ihn nicht gibt. */
export const tOr = (key: string, fallback: string, params?: Params, lang: Lang = appLang()): string =>
  hasKey(key, lang) ? tIn(lang, key, params) : fallback;

/**
 * Eine Tabelle von Bezeichnungen, die wie früher als Objekt gelesen wird (`VIEWS.calendar`), deren Text aber erst
 * beim Lesen geholt wird — in der Sprache, die in dem Augenblick gesprochen wird (der Rahmen nimmt `useT()`). Für Tabellen, die andere Module
 * importieren: `export const VIEWS = texts({ calendar: 'workspace.view.calendar', … })`.
 */
export function texts<K extends string>(keys: Readonly<Record<K, string>>): Readonly<Record<K, string>> {
  const out = {} as Record<K, string>;
  for (const k of Object.keys(keys) as K[]) Object.defineProperty(out, k, { get: () => t(keys[k]), enumerable: true });
  return out;
}

/* -- In Komponenten ---------------------------------------------------------- */

export type T = ((key: string, params?: Params) => string) & { readonly lang: Lang; readonly locale: string };

export const tFor = (lang: Lang): T => Object.assign((key: string, params?: Params) => tIn(lang, key, params), { lang, locale: localeOf(lang) });

const LangContext = createContext<Lang | null>(null);

/** Die Sprache an dieser Stelle: der nächste `<LangScope>`, sonst die der Anwendung. */
export function useLang(): Lang {
  const scoped = useContext(LangContext);
  useSyncExternalStore(subscribe, () => S.version, () => S.version);
  return scoped ?? S.app;
}

/** `const t = useT(); t('calendar.today')` — dazu `t.lang` und `t.locale` (für Datum und Zahl). */
export function useT(): T {
  const lang = useLang();
  const version = useSyncExternalStore(subscribe, () => S.version, () => S.version);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => tFor(lang), [lang, version]);
}

/**
 * Ein Teilbaum in einer eigenen Sprache: `lang` fest (eine Seite, ein Baustein, eine Baza) oder
 * `section` (die Wahl des Menschen für diesen Teil der Anwendung). `lang` geht vor `section`;
 * ohne beide gilt die Sprache darüber. Bis die Sprache geladen ist, steht die darüber.
 */
/* `bare`: nur die Sprache, kein Rahmen im DOM — wo Regeln mit `>` (`.wk-card > …`) an den Kindern hängen (Bausteine einer Seite). */
/* `section` und `main` (2026-12-26): was hier steht, ist die ganze Ansicht — das blanke `t()` spricht dann ihre Sprache. */
export function LangScope({ lang, section, main = false, bare = false, children }: { lang?: Lang | null; section?: Section; main?: boolean; bare?: boolean; children: ReactNode }) {
  const parent = useLang();
  useSyncExternalStore(subscribe, () => S.version, () => S.version);
  const own = section !== undefined ? sectionLang(section) : null;
  const wanted = (isLang(lang) ? lang : null) ?? own ?? parent;
  const [, bump] = useState(0);
  useEffect(() => {
    if (!langReady(wanted)) void loadLang(wanted).then(() => bump((n) => n + 1));
  }, [wanted]);
  /* Once it stands here it stays, also while a chunk brings more words. */
  const stood = useRef<Lang | null>(null);
  if (langReady(wanted)) stood.current = wanted;
  const now = stood.current === wanted ? wanted : parent;
  noteSpoken(now);
  const whole = main || section !== undefined;
  /* Schon beim Zeichnen: die Kinder rechnen ihre Texte gleich danach. Der Effekt räumt auf und sagt es denen daneben (`LangHere`). */
  if (whole) { S.here = now; S.picked = own; }
  useLayoutEffect(() => {
    if (!whole) return undefined;
    S.here = now;
    S.picked = own;
    for (const one of spoken) one();
    return () => { S.here = null; S.picked = null; for (const one of spoken) one(); };
  }, [whole, now, own]);
  if (bare) return <LangContext.Provider value={now}>{children}</LangContext.Provider>;
  return (
    <LangContext.Provider value={now}>
      <div lang={now} className="wk-lang-scope">{children}</div>
    </LangContext.Provider>
  );
}

/* Wer neben dem offenen Teil steht und trotzdem seine Sprache spricht (Rückfragen, Meldungen). */
const spoken = new Set<() => void>();
const onSpoken = (fn: () => void) => { spoken.add(fn); return () => { spoken.delete(fn); }; };

/** 2026-12-26 — die Rückfragen und Meldungen (`ui/dialogs.tsx`) in der Sprache dessen, was sie auslöst: ihr Text kommt von dort. */
export function LangHere({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(onSpoken, appLang, appLang);
  return <LangContext.Provider value={langLoaded(lang) ? lang : null}>{children}</LangContext.Provider>;
}

/** Zeichnet erst, wenn die Sprache der Anwendung geladen ist (die Einstiege: `mount.tsx`, Vorschau, Labor). */
export function LangReady({ children }: { children: ReactNode }) {
  useSyncExternalStore(subscribe, () => S.version, () => S.version);
  return langLoaded(S.app) ? <>{children}</> : null;
}

/* -- Text mit Auszeichnung -------------------------------------------------- */

/**
 * Ein übersetzter Satz mit Teilen, die anders gezeichnet werden: im Text `<b>…</b>` oder `<link>…</link>`,
 * hier je Name eine Funktion. `rich(t('account.deleteNote'), { b: (s) => <strong>{s}</strong> })`.
 * Unbekannte Namen bleiben als blosser Text stehen; verschachtelt wird nicht.
 */
export function rich(text: string, parts: Readonly<Record<string, (inner: string, key: number) => ReactNode>>): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /<(\w+)>([\s\S]*?)<\/\1>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const render = parts[m[1]!];
    out.push(render !== undefined ? <span key={`r${n}`}>{render(m[2]!, n)}</span> : m[2]);
    n += 1;
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/* -- Datum und Zahl --------------------------------------------------------- */

/* 2026-12-20 — einen Formatierer zu bauen kostet ein Vielfaches des Formatierens (Diagramme, Listen): je Sprache und Form einer. */
const DATES = new Map<string, Intl.DateTimeFormat>();
const NUMBERS = new Map<string, Intl.NumberFormat>();
function kept<F>(all: Map<string, F>, key: string, make: () => F): F {
  let one = all.get(key);
  if (one === undefined) {
    if (all.size >= 200) all.clear();
    one = make();
    all.set(key, one);
  }
  return one;
}

/** Ein Datum in der Sprache (`opts` wie bei `Intl.DateTimeFormat`). */
export const fmtDate = (d: Date | number, opts: Intl.DateTimeFormatOptions, lang: Lang = appLang()): string =>
  kept(DATES, `${lang}${new Date().getTimezoneOffset()}${JSON.stringify(opts)}`, () => new Intl.DateTimeFormat(localeOf(lang), opts)).format(d);

/** Eine Zahl in der Sprache. */
export const fmtNumber = (n: number, opts?: Intl.NumberFormatOptions, lang: Lang = appLang()): string =>
  kept(NUMBERS, `${lang}${opts === undefined ? '' : JSON.stringify(opts)}`, () => new Intl.NumberFormat(localeOf(lang), opts)).format(n);

/**
 * 2026-12-14 — EIN MESSWERT / DATENWERT in der Sprache: alle Stellen (bis 10), Dezimalkomma auf Deutsch und Polnisch; Tausender dort
 * erst ab 10 000 und mit schmalem geschütztem Leerzeichen (U+202F, wie in Naturwissenschaft und SI), englisch wie `Intl` („12,345.6").
 * Nur die Anzeige — gespeichert und verglichen wird die Zahl.
 */
export function fmtDecimal(n: number, lang: Lang = appLang()): string {
  if (!Number.isFinite(n)) return String(n);
  const f = new Intl.NumberFormat(localeOf(lang), { maximumFractionDigits: 10 });
  if (lang === 'en' || typeof f.formatToParts !== 'function') return f.format(n);
  const big = Math.abs(n) >= 10000;
  return f.formatToParts(n).map((p) => (p.type === 'group' ? (big ? ' ' : '') : p.value)).join('');
}

/** Ein Wert, wie ihn eine Tabelle als Text trägt („0.20", „4.5"): nur eine reine Dezimalzahl bekommt das Komma der Sprache — die Ziffern bleiben (auch Nullen am Ende). */
export function fmtDecimalText(s: string, lang: Lang = appLang()): string {
  if (lang === 'en' || !/^\s*[-+−]?\d+\.\d+\s*$/.test(s)) return s;
  return s.replace('.', ',');
}
