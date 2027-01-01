/**
 * 2026-11-22 (A1) — DIE PRÜFUNG IM DIENST. `frontend/scripts/import-check-bundle.mjs` bündelt diese Datei (mit den Planern
 * aller Importe) zu `backend/Api/Library/ImportCheck.js`; der Dienst führt sie mit Jint aus (`AiMcp.ImportCheck.cs`, MCP
 * `check_import`) — derselbe Code wie die Vorschau der App, kein zweiter in C#.
 *
 * Eine Funktion auf `globalThis`: `recreatioImportCheck(input, dicts)` — `input` ist JSON
 * `{format, document, base?, lang?}` (`base`: die Abschrift einer Baza wiedzy, wie `AiAccess` sie hat), `dicts` die Texte
 * der Sprache und Englisch als Rückfall (`{"pl": {datei: {…}}, "en": {…}}`); zurück kommt JSON (`ImportCheck`, check.ts).
 * Nichts wird geschrieben: die Baza ist ein Speicher ohne Dienst (`MemoryStore`).
 */

import { isLang, type Dictionary, type Lang } from '../core/i18n';
import { checkImport } from './registry';
import { restoreBase, type KnowledgeSnapshot } from './knowledge';
import type { Around } from '../orbis/import/check';
import { outerChecksFor, useAdditions, type WorldRefs } from './outer';
import { worldChecks } from '../cogita/worldChecks';
import { entryWords, stepDrawing } from '../cogita/drawingLayoutImport';
import { planWithKits, questionWithKits } from '../cogita/questionGraphic';
import { DEVICE_NAMES, layoutDrawing, type Device, type LayoutProblem } from '../pages/motion/drawingLayout';
import { pictureLayout, questionPictureFor } from '../cogita/questionDrawingCheck';
import { t } from '../core/i18n';
import { drawingOfText, interactiveSpec } from '../cogita/interactive';
import { drawingReport } from '../cogita/interactiveCheck';
import { useLabTexts } from '../cogita/labTexts';
import { missingTexts, textNames } from '../pages/motion/text/textSources';
import type { Live } from '../pages/motion/liveModel';
import { readSolved } from '../pages/motion/scene/deeds';
import { readTrial, tryScene, type TrialReport } from '../pages/motion/scene/trial';
import { limitRuns } from '../pages/motion/scene/clock';

interface Input {
  readonly format?: unknown;
  readonly document?: unknown;
  readonly base?: unknown;
  readonly lang?: unknown;
  readonly texts?: unknown;
  /**
   * 2026-12-11 (Schichten) — check_import: die Dateien eines ZIP-Pakets; get_world_checks: je Medium (Kennung) "ok" | "missing" | "unreadable".
   * 2026-12-13 (Geschichten) — dazu je VTT-Datei `{path, text}` (der Dienst liest nur diese Texte; der Import legt sie als "sync" an).
   */
  readonly packageFiles?: unknown;
  readonly media?: unknown;
  /** 2026-12-20 — check_import, check_drawing: run the scenes for so many seconds of their own time (a number, or `{seconds, after, measure, goal}`). */
  readonly run?: unknown;
  /** 2026-12-21 — the texts the text labs of the document name, out of the Library (`cogita/labTexts.ts`): their solutions are tried on the real words. */
  readonly labTexts?: unknown;
  /** 2026-12-26 — check_import: what "@@world:@name" leads to among the shared bases, and the shared additions of this base (`outer.ts`). */
  readonly worldRefs?: unknown;
  readonly additions?: unknown;
  /** 2027-01-01 — an Orbis document: what its world says about itself (`orbis/import/check.ts` `Around`, written by `AiMcp.OrbisRead.cs`). */
  readonly orbis?: unknown;
}

interface I18nStore {
  app: Lang;
  dicts: Partial<Record<Lang, Record<string, Dictionary>>>;
  version: number;
}

/** Die Texte dieser Sprache (und Englisch) in den gemeinsamen Speicher von `core/i18n.tsx`. */
function useDicts(lang: Lang, dicts: Partial<Record<Lang, Record<string, Dictionary>>>): void {
  const store = (globalThis as { __recreatioI18n?: I18nStore }).__recreatioI18n;
  if (store === undefined) return;
  for (const [one, files] of Object.entries(dicts)) if (isLang(one) && files !== undefined) store.dicts[one] = files;
  store.app = lang;
  store.version += 1;
}

export async function recreatioImportCheck(input: string, dicts: string): Promise<string> {
  const req = JSON.parse(input) as Input;
  const lang: Lang = isLang(req.lang) ? req.lang : 'pl';
  useDicts(lang, JSON.parse(dicts) as Partial<Record<Lang, Record<string, Dictionary>>>);
  useLabTexts(req.labTexts);
  const base = typeof req.base === 'object' && req.base !== null ? req.base as KnowledgeSnapshot : undefined;
  const packageTexts = new Map<string, string>();
  for (const x of Array.isArray(req.packageFiles) ? req.packageFiles : []) {
    if (typeof x === 'object' && x !== null && typeof (x as { path?: unknown }).path === 'string' && typeof (x as { text?: unknown }).text === 'string') packageTexts.set((x as { path: string }).path, (x as { text: string }).text);
  }
  useAdditions(typeof base?.library === 'string' ? base.library : '', req.additions);
  /* 2026-12-20 — the scenes of the document may compute for so long together (`scene/clock.ts`): the engine stops after 90 s, and the rest of the check needs its time. */
  limitRuns(60_000);
  const result = await checkImport(typeof req.format === 'string' ? req.format : '', req.document, { ...(base === undefined ? {} : { base }), ...(req.texts === undefined ? {} : { texts: req.texts }), ...(Array.isArray(req.packageFiles) ? { packageFiles: req.packageFiles.filter((x): x is string => typeof x === 'string') } : {}), ...(packageTexts.size === 0 ? {} : { packageTexts }), ...(typeof req.run === 'number' && req.run > 0 ? { run: Math.min(120, req.run) } : {}), ...(typeof req.worldRefs === 'object' && req.worldRefs !== null ? { worldRefs: req.worldRefs as WorldRefs } : {}), ...(typeof req.orbis === 'object' && req.orbis !== null ? { orbis: req.orbis as Around } : {}) });
  return JSON.stringify(result);
}

(globalThis as { recreatioImportCheck?: typeof recreatioImportCheck }).recreatioImportCheck = recreatioImportCheck;

/**
 * 2026-11-22 (I2) — DIE KONTROLLE EINER WELT IM DIENST (MCP `get_world_checks`): die Baza aus ihrer Abschrift (`restoreBase`,
 * mit ihren Uwagi), ihre Karten, dann `worldChecks` — dieselbe Rechnung wie in der App (Wiedza → „Do zrobienia").
 * `input`: JSON `{base, lang?}`; zurück: JSON (`WorldCheckReport`, cogita/worldChecks.ts).
 */
export async function recreatioWorldChecks(input: string, dicts: string): Promise<string> {
  const req = JSON.parse(input) as Input;
  const lang: Lang = isLang(req.lang) ? req.lang : 'pl';
  useDicts(lang, JSON.parse(dicts) as Partial<Record<Lang, Record<string, Dictionary>>>);
  if (typeof req.base !== 'object' || req.base === null) throw new Error('no base');
  useLabTexts(req.labTexts);
  const made = await restoreBase(req.base as KnowledgeSnapshot);
  const { cards } = await made.lib.cards();
  const media = typeof req.media === 'object' && req.media !== null ? new Map(Object.entries(req.media).filter((e): e is [string, 'ok' | 'missing' | 'unreadable'] => e[1] === 'ok' || e[1] === 'missing' || e[1] === 'unreadable')) : undefined;
  return JSON.stringify({ ...worldChecks(made.lib, { cards, ...(media === undefined ? {} : { media }) }), restored: { entries: made.entries, kinds: made.kinds, docs: made.docs, missing: made.missing } });
}

(globalThis as { recreatioWorldChecks?: typeof recreatioWorldChecks }).recreatioWorldChecks = recreatioWorldChecks;

/** 2026-12-26 — the checks between worlds (`get_world_checks`), only for bases of one access (`outer.ts`). `input`: JSON; back: `{findings}`. */
export async function recreatioOuterChecks(input: string, dicts: string): Promise<string> {
  const req = JSON.parse(input) as Record<string, unknown>;
  useDicts(isLang(req.lang) ? req.lang : 'pl', JSON.parse(dicts) as Partial<Record<Lang, Record<string, Dictionary>>>);
  return JSON.stringify({ findings: outerChecksFor(req) });
}

(globalThis as { recreatioOuterChecks?: typeof recreatioOuterChecks }).recreatioOuterChecks = recreatioOuterChecks;

/**
 * 2026-12-06 — DIE LAGE EINES RYSUNEK IM DIENST (MCP `check_drawing`): wo Texte, Zahlen und Titel der Achsen, Teile und die
 * Bedienung stehen — je Gerät und je geprüftem Wertesatz — und was daran nicht stimmt (`pages/motion/drawingLayout.ts`).
 * `input`: JSON `{drawing}` (das Bild, Objekt oder Text) ODER `{step, graphics?, entity?}` (die Einstellung eines Schrittes einer
 * Abschrift, die Grafiken der Baza `[{ref, name, drawing}]`, die Daten des gezeigten Eintrags); dazu `devices?`, `vars?`, `lang?`.
 * 2026-12-20 — `kits?`: kits the drawing names ("@lab/kit"), as their documents.
 * 2026-12-10 — ODER `{question, option?}`: the data of a question (`questionDrawing.ts`) — its picture (or that of option `option`,
 * 1-based), drawn with a fixed seed, laid out in its place on the card; plus `question.answerShown` when it shows the answer as text.
 */
export async function recreatioDrawingCheck(input: string, dicts: string): Promise<string> {
  const req = JSON.parse(input) as Input & { drawing?: unknown; step?: unknown; graphics?: unknown; entity?: unknown; devices?: unknown; vars?: unknown; maxBoxes?: unknown; question?: unknown; option?: unknown; kits?: unknown };
  const lang: Lang = isLang(req.lang) ? req.lang : 'pl';
  useDicts(lang, JSON.parse(dicts) as Partial<Record<Lang, Record<string, Dictionary>>>);
  useLabTexts(req.labTexts);
  const devices = Array.isArray(req.devices) ? req.devices.filter((d): d is Device => typeof d === 'string' && (DEVICE_NAMES as readonly string[]).includes(d)) : undefined;
  const vars: Record<string, number> = {};
  if (typeof req.vars === 'object' && req.vars !== null) for (const [k, v] of Object.entries(req.vars)) if (typeof v === 'number' && Number.isFinite(v)) vars[k] = v;
  limitRuns(70_000);
  const entity = typeof req.entity === 'object' && req.entity !== null && !Array.isArray(req.entity) ? req.entity as Record<string, unknown> : null;
  /* 2026-12-20 — kits beside the drawing (the JSON of kits, or those of the base of a stored slide). */
  const put = planWithKits((Array.isArray(req.kits) ? req.kits : []).filter((k): k is Record<string, unknown> => typeof k === 'object' && k !== null && !Array.isArray(k)).map((data) => ({ id: String(data.id ?? ''), kind: 'kit', data })));
  let value: unknown = put(req.drawing);
  let words: number | null = null;
  if (typeof req.step === 'object' && req.step !== null && !Array.isArray(req.step)) {
    const graphics = (Array.isArray(req.graphics) ? req.graphics : []).filter((g): g is Record<string, unknown> => typeof g === 'object' && g !== null && !Array.isArray(g));
    const lookup = (ref: string) => {
      const bare = ref.trim().replace(/^@/, '').toLowerCase();
      const hit = graphics.find((g) => String(g.ref ?? '').replace(/^@/, '').toLowerCase() === bare || String(g.id ?? '') === ref.trim() || String(g.name ?? '').toLowerCase() === bare);
      if (hit === undefined) return null;
      let d = hit.drawing;
      if (typeof d === 'string') { try { d = JSON.parse(d) as unknown; } catch { d = null; } }
      return typeof d === 'object' && d !== null && !Array.isArray(d) ? { id: String(hit.ref ?? hit.name ?? ref), drawing: put(d as Record<string, unknown>) } : null;
    };
    value = stepDrawing((req.step as Record<string, unknown>).drawing, lookup, entity, put);
    words = entity === null ? null : entryWords(entity);
  }
  const maxBoxes = typeof req.maxBoxes === 'number' && Number.isFinite(req.maxBoxes) ? Math.max(0, Math.min(2000, Math.round(req.maxBoxes))) : 300;
  if (typeof req.question === 'object' && req.question !== null && !Array.isArray(req.question)) {
    const option = typeof req.option === 'number' && Number.isInteger(req.option) && req.option > 0 ? req.option : null;
    const qd = questionWithKits(req.question as Record<string, unknown>, put);
    const found = questionPictureFor(qd, option);
    const taskSolved = (qd.sceneTask as { solved?: unknown } | undefined)?.solved;
    if (found === null && qd.form === 'interactive' && qd.drawing != null) {
      const laid = layoutDrawing(qd.drawing, { ...(devices === undefined || devices.length === 0 ? {} : { devices }), vars, maxBoxes, ...(taskSolved == null ? {} : { solved: taskSolved }) });
      const spec = interactiveSpec(qd, () => 0.5);
      const report = { ...laid, ...withText(laid, drawingReport(qd)) };
      const task = spec?.sceneTask ?? null;
      return JSON.stringify({ ...report, ...trialOf(drawingOfText(spec?.drawing ?? '')?.live ?? null, { ...(spec?.fixed ?? {}), ...vars }, req.run, { goal: task?.goal ?? null, solved: task?.solved ?? null, run: task?.run ?? 0, after: task?.after ?? 0 }) });
    }
    if (found === null) return JSON.stringify(layoutDrawing(null, {}));
    const report = pictureLayout(found.picture, { ...(devices === undefined || devices.length === 0 ? {} : { devices }), vars, maxBoxes: Math.max(maxBoxes, 400) });
    const shown: LayoutProblem[] = found.shown(report).map((message) => ({ code: 'question.answerShown', message, a: '', at: t('pageMotion.layout.atStart') }));
    const problems = [...shown, ...report.problems];
    /* The boxes were laid out at least 400 per value set to find the texts — handed back as asked. */
    const cases = report.cases.map((c) => ({ ...c, boxes: c.boxes.slice(0, maxBoxes) }));
    return JSON.stringify({ ...report, cases, problems, ok: problems.length === 0, place: found.picture.place });
  }
  const laid = layoutDrawing(value, { ...(devices === undefined || devices.length === 0 ? {} : { devices }), vars, slideWords: words, maxBoxes });
  const away = missingTexts(value);
  const report = away.length === 0 ? laid : { ...laid, ok: false, problems: [...laid.problems, awayProblem(textNames(away))] };
  if (req.run === undefined) return JSON.stringify(report);
  const raw = typeof value === 'string' ? value : JSON.stringify(value ?? null);
  const solved = (() => { try { return readSolved((JSON.parse(raw) as { solved?: unknown } | null)?.solved); } catch { return null; } })();
  return JSON.stringify({ ...report, ...trialOf(drawingOfText(raw)?.live ?? null, vars, req.run, { goal: null, solved, run: 0, after: 0 }) });
}

const awayProblem = (texts: string): LayoutProblem => ({ code: 'text.away', message: t('cogitaScene.textsAway', { texts }), a: '', at: t('pageMotion.layout.atStart') });

/** 2026-12-21 — a question with a text lab: what its names, its addresses and its solution say, beside the layout. */
function withText(laid: { readonly ok: boolean; readonly problems: readonly LayoutProblem[] }, found: ReturnType<typeof drawingReport>): { readonly ok: boolean; readonly problems: readonly LayoutProblem[] } {
  if (found === null || drawingOfText(found.spec?.drawing ?? '')?.live?.world?.scene?.text == null) return laid;
  const more: LayoutProblem[] = [
    ...found.problems.filter((p) => !laid.problems.some((x) => x.message.includes(p))).map((message): LayoutProblem => ({ code: 'text.task', message, a: '', at: t('pageMotion.layout.atStart') })),
    ...(found.away === undefined ? [] : [awayProblem(found.away)])
  ];
  return { ok: laid.ok && more.length === 0, problems: [...laid.problems, ...more] };
}

/** 2026-12-20 — the scene run (`scene/trial.ts`): its own problems stand beside those of the layout. */
function trialOf(live: Live | null, fixed: Readonly<Record<string, number>>, run: unknown, own: Parameters<typeof readTrial>[1]): { readonly trial?: TrialReport | null } {
  if (run === undefined || run === null) return {};
  const ask = readTrial(run, own);
  return { trial: ask === null ? null : tryScene(live, fixed, ask, 34_000) };
}

(globalThis as { recreatioDrawingCheck?: typeof recreatioDrawingCheck }).recreatioDrawingCheck = recreatioDrawingCheck;
