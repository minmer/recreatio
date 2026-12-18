/**
 * 2026-12-18 — THE WORLD MODEL'S SETTINGS (spec Part B10), all optional keys of the base's settings. Pure; no texts (problems are
 * codes with a path — the import check translates them).
 * <code>
 *   "ranks": {
 *     "thresholds": [25, 60, 90],                 shares by effort for rank 2, 3, 4 (ascending, 1–100)
 *     "names": { "pl": ["Rekrut", "Łącznik", "Żołnierz", "Dowódca"] },   four names per language (en/de/pl); a plain list of four
 *                                                 names counts for every language; absent: the app's default names
 *     "graceDays": 7,                             how long a wobbling rank holds before it drops (0–60)
 *     "core": ["@tower"]                          towers the author marks as core (added to the computed ones)
 *   },
 *   "helpers": [ { "name": "Sowa i przyjaciele", "stories": ["@odc-1", "@odc-2"], "freedBy": "@odc-1" } ],
 *                                                 a group of characters: its stories (episodes) and what frees it — one story
 *                                                 (default: the first listed) or "any" (any of its stories finished)
 *   "figures": { "knights": true, "defenders": true }   knights and defenders drawn as figures (default on; off as well with
 *                                                 reduced motion or the simple graphics, and in the map menu — stored nowhere)
 * </code>
 */

export const RANK_LANGS = ['en', 'de', 'pl'] as const;
export type RankNames = readonly [string, string, string, string];

export interface RankSettings {
  readonly thresholds: readonly [number, number, number];
  /** Per language (and `*` for every language). */
  readonly names: Readonly<Record<string, RankNames>>;
  readonly graceDays: number;
  readonly core: readonly string[];
}

export interface HelperGroup {
  readonly name: string;
  readonly stories: readonly string[];
  /** An episode id, or 'any'. */
  readonly freedBy: string;
}

export interface WorldModelSettings {
  readonly ranks: RankSettings;
  readonly helpers: readonly HelperGroup[];
  readonly figures: { readonly knights: boolean; readonly defenders: boolean };
}

export const DEFAULT_THRESHOLDS: readonly [number, number, number] = [25, 60, 90];
export const DEFAULT_GRACE_DAYS = 7;
export const DEFAULT_MODEL_SETTINGS: WorldModelSettings = {
  ranks: { thresholds: DEFAULT_THRESHOLDS, names: {}, graceDays: DEFAULT_GRACE_DAYS, core: [] },
  helpers: [],
  figures: { knights: true, defenders: true }
};

export type SettingsProblemCode =
  | 'unknownKey' | 'notObject' | 'thresholds' | 'names' | 'namesLang' | 'graceDays' | 'core' | 'helpers' | 'helperName' | 'helperStories'
  | 'freedBy' | 'figures';

export interface SettingsProblem {
  readonly code: SettingsProblemCode;
  /** Where, e.g. "ranks.names.pl" — the caller prefixes "settings.". */
  readonly path: string;
  readonly level: 'error' | 'warning';
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

const RANK_KEYS = ['thresholds', 'names', 'graceDays', 'core'];
const HELPER_KEYS = ['name', 'stories', 'freedBy'];
const FIGURE_KEYS = ['knights', 'defenders'];

function readNames(v: unknown): RankNames | null {
  if (!Array.isArray(v) || v.length !== 4) return null;
  const n = v.map((x) => str(x).slice(0, 40));
  return n.every((x) => x !== '') ? [n[0]!, n[1]!, n[2]!, n[3]!] : null;
}

/** Reads the three keys from the whole settings object (`lib.settingsEntry()?.data`); every problem is reported, defaults fill in. */
export function readModelSettings(settings: unknown): { readonly value: WorldModelSettings; readonly problems: readonly SettingsProblem[] } {
  const problems: SettingsProblem[] = [];
  const bad = (code: SettingsProblemCode, path: string, level: 'error' | 'warning' = 'error') => problems.push({ code, path, level });
  const s = isObject(settings) ? settings : {};
  const D = DEFAULT_MODEL_SETTINGS;

  let ranks: RankSettings = D.ranks;
  if (s.ranks !== undefined) {
    if (!isObject(s.ranks)) bad('notObject', 'ranks');
    else {
      const r = s.ranks;
      for (const k of Object.keys(r)) if (!RANK_KEYS.includes(k)) bad('unknownKey', `ranks.${k}`, 'warning');
      let thresholds = D.ranks.thresholds;
      if (r.thresholds !== undefined) {
        const t = Array.isArray(r.thresholds) ? r.thresholds : [];
        const ok = t.length === 3 && t.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 1 && x <= 100) && (t[0] as number) < (t[1] as number) && (t[1] as number) < (t[2] as number);
        if (ok) thresholds = [t[0] as number, t[1] as number, t[2] as number]; else bad('thresholds', 'ranks.thresholds');
      }
      const names: Record<string, RankNames> = {};
      if (r.names !== undefined) {
        if (Array.isArray(r.names)) { const n = readNames(r.names); if (n === null) bad('names', 'ranks.names'); else names['*'] = n; }
        else if (isObject(r.names)) {
          for (const [lang, v] of Object.entries(r.names)) {
            if (!(RANK_LANGS as readonly string[]).includes(lang)) { bad('namesLang', `ranks.names.${lang}`, 'warning'); continue; }
            const n = readNames(v);
            if (n === null) bad('names', `ranks.names.${lang}`); else names[lang] = n;
          }
        } else bad('names', 'ranks.names');
      }
      let graceDays = D.ranks.graceDays;
      if (r.graceDays !== undefined) {
        if (typeof r.graceDays === 'number' && Number.isFinite(r.graceDays) && r.graceDays >= 0 && r.graceDays <= 60) graceDays = r.graceDays; else bad('graceDays', 'ranks.graceDays');
      }
      let core: string[] = [];
      if (r.core !== undefined) {
        if (Array.isArray(r.core) && r.core.every((x) => str(x) !== '')) core = [...new Set(r.core.map(str))]; else bad('core', 'ranks.core');
      }
      ranks = { thresholds, names, graceDays, core };
    }
  }

  const helpers: HelperGroup[] = [];
  if (s.helpers !== undefined) {
    if (!Array.isArray(s.helpers)) bad('helpers', 'helpers');
    else s.helpers.forEach((h, i) => {
      const at = `helpers.${i}`;
      if (!isObject(h)) { bad('helpers', at); return; }
      for (const k of Object.keys(h)) if (!HELPER_KEYS.includes(k)) bad('unknownKey', `${at}.${k}`, 'warning');
      const name = str(h.name).slice(0, 60);
      if (name === '') bad('helperName', `${at}.name`);
      const stories = Array.isArray(h.stories) ? [...new Set(h.stories.map(str).filter((x) => x !== ''))] : [];
      if (stories.length === 0) { bad('helperStories', `${at}.stories`); return; }
      const fb = h.freedBy === undefined ? stories[0]! : str(h.freedBy);
      if (fb !== 'any' && !stories.includes(fb)) bad('freedBy', `${at}.freedBy`);
      helpers.push({ name: name === '' ? `#${i + 1}` : name, stories, freedBy: fb === 'any' || stories.includes(fb) ? fb : stories[0]! });
    });
  }

  let figures = D.figures;
  if (s.figures !== undefined) {
    if (!isObject(s.figures)) bad('figures', 'figures');
    else {
      for (const k of Object.keys(s.figures)) if (!FIGURE_KEYS.includes(k)) bad('unknownKey', `figures.${k}`, 'warning');
      const flag = (v: unknown, d: boolean, path: string) => { if (v === undefined) return d; if (typeof v === 'boolean') return v; bad('figures', path); return d; };
      figures = { knights: flag(s.figures.knights, true, 'figures.knights'), defenders: flag(s.figures.defenders, true, 'figures.defenders') };
    }
  }
  return { value: { ranks, helpers, figures }, problems };
}

/** "@name" references the import must resolve (like `rgHints.ts` `hintRefs`): ranks.core (towers), helpers[].stories / freedBy (episodes). */
export function modelSettingsRefs(settings: unknown): { readonly path: string; readonly ref: string; readonly want: 'tower' | 'episode' }[] {
  const s = isObject(settings) ? settings : {};
  const out: { path: string; ref: string; want: 'tower' | 'episode' }[] = [];
  if (isObject(s.ranks) && Array.isArray(s.ranks.core)) s.ranks.core.forEach((x, i) => { if (str(x) !== '') out.push({ path: `ranks.core.${i}`, ref: str(x), want: 'tower' }); });
  if (Array.isArray(s.helpers)) s.helpers.forEach((h, i) => {
    if (!isObject(h)) return;
    if (Array.isArray(h.stories)) h.stories.forEach((x, j) => { if (str(x) !== '') out.push({ path: `helpers.${i}.stories.${j}`, ref: str(x), want: 'episode' }); });
    if (str(h.freedBy) !== '' && str(h.freedBy) !== 'any') out.push({ path: `helpers.${i}.freedBy`, ref: str(h.freedBy), want: 'episode' });
  });
  return out;
}

/** Whether a helper group is freed (its freeing story finished). */
export const helperFreed = (h: HelperGroup, finished: (episode: string) => boolean): boolean => (h.freedBy === 'any' ? h.stories.some(finished) : finished(h.freedBy));

/** Figures shown: the world allows them, and neither reduced motion, nor the simple graphics, nor the map menu switch them off. */
export const figuresOn = (s: WorldModelSettings, kind: 'knights' | 'defenders', o: { readonly reducedMotion: boolean; readonly simple: boolean; readonly menuOff?: boolean }): boolean =>
  s.figures[kind] && !o.reducedMotion && !o.simple && o.menuOff !== true;
