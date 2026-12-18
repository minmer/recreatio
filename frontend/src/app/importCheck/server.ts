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
import { worldChecks } from '../cogita/worldChecks';
import { entryWords, stepDrawing } from '../cogita/drawingLayoutImport';
import { DEVICE_NAMES, layoutDrawing, type Device, type LayoutProblem } from '../pages/motion/drawingLayout';
import { pictureLayout, questionPictureFor } from '../cogita/questionDrawingCheck';
import { t } from '../core/i18n';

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
  const base = typeof req.base === 'object' && req.base !== null ? req.base as KnowledgeSnapshot : undefined;
  const packageTexts = new Map<string, string>();
  for (const x of Array.isArray(req.packageFiles) ? req.packageFiles : []) {
    if (typeof x === 'object' && x !== null && typeof (x as { path?: unknown }).path === 'string' && typeof (x as { text?: unknown }).text === 'string') packageTexts.set((x as { path: string }).path, (x as { text: string }).text);
  }
  const result = await checkImport(typeof req.format === 'string' ? req.format : '', req.document, { ...(base === undefined ? {} : { base }), ...(req.texts === undefined ? {} : { texts: req.texts }), ...(Array.isArray(req.packageFiles) ? { packageFiles: req.packageFiles.filter((x): x is string => typeof x === 'string') } : {}), ...(packageTexts.size === 0 ? {} : { packageTexts }) });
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
  const made = await restoreBase(req.base as KnowledgeSnapshot);
  const { cards } = await made.lib.cards();
  const media = typeof req.media === 'object' && req.media !== null ? new Map(Object.entries(req.media).filter((e): e is [string, 'ok' | 'missing' | 'unreadable'] => e[1] === 'ok' || e[1] === 'missing' || e[1] === 'unreadable')) : undefined;
  return JSON.stringify({ ...worldChecks(made.lib, { cards, ...(media === undefined ? {} : { media }) }), restored: { entries: made.entries, kinds: made.kinds, docs: made.docs, missing: made.missing } });
}

(globalThis as { recreatioWorldChecks?: typeof recreatioWorldChecks }).recreatioWorldChecks = recreatioWorldChecks;

/**
 * 2026-12-06 — DIE LAGE EINES RYSUNEK IM DIENST (MCP `check_drawing`): wo Texte, Zahlen und Titel der Achsen, Teile und die
 * Bedienung stehen — je Gerät und je geprüftem Wertesatz — und was daran nicht stimmt (`pages/motion/drawingLayout.ts`).
 * `input`: JSON `{drawing}` (das Bild, Objekt oder Text) ODER `{step, graphics?, entity?}` (die Einstellung eines Schrittes einer
 * Abschrift, die Grafiken der Baza `[{ref, name, drawing}]`, die Daten des gezeigten Eintrags); dazu `devices?`, `vars?`, `lang?`.
 * 2026-12-10 — ODER `{question, option?}`: the data of a question (`questionDrawing.ts`) — its picture (or that of option `option`,
 * 1-based), drawn with a fixed seed, laid out in its place on the card; plus `question.answerShown` when it shows the answer as text.
 */
export async function recreatioDrawingCheck(input: string, dicts: string): Promise<string> {
  const req = JSON.parse(input) as Input & { drawing?: unknown; step?: unknown; graphics?: unknown; entity?: unknown; devices?: unknown; vars?: unknown; maxBoxes?: unknown; question?: unknown; option?: unknown };
  const lang: Lang = isLang(req.lang) ? req.lang : 'pl';
  useDicts(lang, JSON.parse(dicts) as Partial<Record<Lang, Record<string, Dictionary>>>);
  const devices = Array.isArray(req.devices) ? req.devices.filter((d): d is Device => typeof d === 'string' && (DEVICE_NAMES as readonly string[]).includes(d)) : undefined;
  const vars: Record<string, number> = {};
  if (typeof req.vars === 'object' && req.vars !== null) for (const [k, v] of Object.entries(req.vars)) if (typeof v === 'number' && Number.isFinite(v)) vars[k] = v;
  const entity = typeof req.entity === 'object' && req.entity !== null && !Array.isArray(req.entity) ? req.entity as Record<string, unknown> : null;
  let value: unknown = req.drawing;
  let words: number | null = null;
  if (typeof req.step === 'object' && req.step !== null && !Array.isArray(req.step)) {
    const graphics = (Array.isArray(req.graphics) ? req.graphics : []).filter((g): g is Record<string, unknown> => typeof g === 'object' && g !== null && !Array.isArray(g));
    const lookup = (ref: string) => {
      const bare = ref.trim().replace(/^@/, '').toLowerCase();
      const hit = graphics.find((g) => String(g.ref ?? '').replace(/^@/, '').toLowerCase() === bare || String(g.id ?? '') === ref.trim() || String(g.name ?? '').toLowerCase() === bare);
      if (hit === undefined) return null;
      let d = hit.drawing;
      if (typeof d === 'string') { try { d = JSON.parse(d) as unknown; } catch { d = null; } }
      return typeof d === 'object' && d !== null && !Array.isArray(d) ? { id: String(hit.ref ?? hit.name ?? ref), drawing: d as Record<string, unknown> } : null;
    };
    value = stepDrawing((req.step as Record<string, unknown>).drawing, lookup, entity);
    words = entity === null ? null : entryWords(entity);
  }
  const maxBoxes = typeof req.maxBoxes === 'number' && Number.isFinite(req.maxBoxes) ? Math.max(0, Math.min(2000, Math.round(req.maxBoxes))) : 300;
  if (typeof req.question === 'object' && req.question !== null && !Array.isArray(req.question)) {
    const option = typeof req.option === 'number' && Number.isInteger(req.option) && req.option > 0 ? req.option : null;
    const found = questionPictureFor(req.question as Record<string, unknown>, option);
    const qd = req.question as Record<string, unknown>;
    const taskSolved = (qd.sceneTask as { solved?: unknown } | undefined)?.solved;
    if (found === null && qd.form === 'interactive' && qd.drawing != null) return JSON.stringify(layoutDrawing(qd.drawing, { ...(devices === undefined || devices.length === 0 ? {} : { devices }), vars, maxBoxes, ...(taskSolved == null ? {} : { solved: taskSolved }) }));
    if (found === null) return JSON.stringify(layoutDrawing(null, {}));
    const report = pictureLayout(found.picture, { ...(devices === undefined || devices.length === 0 ? {} : { devices }), vars, maxBoxes: Math.max(maxBoxes, 400) });
    const shown: LayoutProblem[] = found.shown(report).map((message) => ({ code: 'question.answerShown', message, a: '', at: t('pageMotion.layout.atStart') }));
    const problems = [...shown, ...report.problems];
    /* The boxes were laid out at least 400 per value set to find the texts — handed back as asked. */
    const cases = report.cases.map((c) => ({ ...c, boxes: c.boxes.slice(0, maxBoxes) }));
    return JSON.stringify({ ...report, cases, problems, ok: problems.length === 0, place: found.picture.place });
  }
  return JSON.stringify(layoutDrawing(value, { ...(devices === undefined || devices.length === 0 ? {} : { devices }), vars, slideWords: words, maxBoxes }));
}

(globalThis as { recreatioDrawingCheck?: typeof recreatioDrawingCheck }).recreatioDrawingCheck = recreatioDrawingCheck;
