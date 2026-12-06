/**
 * VORLAGEN EINES WERKS (2026-12-06) — eine Anfangsgestalt als JSON (`recreatio/work-template`): Ebenen, Rollen, erste
 * Teile, Arten der Abschnitte, Regeln, Vorlagen der Einheiten, Druck und die Arten des Wissens (Cogita-Schema). Die
 * fertigen (Kazanie, Lekcja, Artikel, Buch, wissenschaftliche Arbeit, Roman, Zyklus — `readyTemplates.ts`) kommen mit
 * der App in der Sprache des Werks und liegen als Dateien in `templates/scriptorium/` (MCP); eigene stehen als
 * Einträge `worktemplate` (`doc` = der JSON-Text).
 *
 * CONTRACT (owned by the templates agent): signatures used by the UI (new work, save as template) and the MCP files.
 *
 * Das Format, Version 1:
 *   { format, version, name, says, lang?, key?, projectType?, latexClass?, citationStyle?,
 *     levels?: [{ name, latex? }], roles?: [{ value, label, brings: new|nothing|any }],
 *     start?: [{ title, role?, minutes?, words? }], passageKinds?: [ … wie das Feld des Projekts … ], defaultKind?,
 *     rules?: [{ rule, why?, weight?: must|should, check?, param?, good?, bad? }],
 *     unitTemplates?: [{ name, description?, role?, targetWords?, targetMinutes?, parts: [{ id, title, kind?, words?, minutes?, note? }] }],
 *     knowledge?: { name?, kinds: [ … Arten im Format recreatio.cogita.schema … ], purpose: "work" } }
 *
 * Anwenden legt nur an, was dem Werk fehlt: Felder des Projekts, die leer sind; Ebenen unter den schon erklärten;
 * Rollen und Arten mit neuem Schlüssel; erste Teile nur in einem Werk ohne Teile; Regeln und Vorlagen der Einheiten,
 * die es (mit demselben Wortlaut / Namen) noch nicht gibt. Die Baza wiedzy legt die Oberfläche an — aus
 * `knowledgeSchema` (ein Dokument `recreatio.cogita.schema`, wie es `cogita/json.ts` `planImport` nimmt, mit
 * `settings.purpose = "work"`), und nur, wenn das Werk noch keine hat.
 */

import { appLang, t, tIn, isLang } from '../../core/i18n';
import { newId } from '../../core/ids';
import { ids, itemsOf, LATEX_CLASSES, LATEX_LEVELS, CITATION_STYLES, RULE_CHECKS, str, type EntryData } from '../../library/libraryKinds';
import type { SaveInput } from '../../library/libraryStore';
import { buildReadyTemplates } from './readyTemplates';
import type { WorkLook, WorkModel } from './workModel';

export const WORK_TEMPLATE_FORMAT = 'recreatio/work-template';
export const WORK_TEMPLATE_VERSION = 1;

export interface WorkTemplateDoc {
  readonly format: string;
  readonly version: number;
  readonly name: string;
  readonly says: string;
  readonly lang?: string;
  /** Alles Weitere (levels, roles, start, passageKinds, defaultKind, rules, unitTemplates, latexClass, citationStyle, projectType, knowledge). */
  readonly [key: string]: unknown;
}

export interface ReadyTemplate {
  readonly key: string;
  readonly name: string;
  readonly says: string;
  /** Die Vorlage in einer Sprache (pl/de/en) — Namen von Ebenen, Arten, Regeln in dieser Sprache. */
  readonly doc: (lang: string) => WorkTemplateDoc;
}

/** Was eine Vorlage an einem (neuen oder leeren) Werk anlegt. */
export interface TemplateApplied {
  /** Die Felder des Projekts (zum bestehenden `data` gemischt). */
  readonly project: EntryData;
  /** Erste Knoten, Regeln, Vorlagen der Einheiten — Knoten und Regeln mit dem Projekt als `project`. */
  readonly saves: readonly SaveInput[];
  /** Das Schema des Wissens (`recreatio.cogita.schema`) für die neue Baza wiedzy — oder null. */
  readonly knowledgeSchema: Record<string, unknown> | null;
  /** Der Name der Baza wiedzy. */
  readonly knowledgeName: string;
}

/** Die fertigen Vorlagen (sermon, lesson, article, book, scholarly, novel, cycle). */
export function readyTemplates(): readonly ReadyTemplate[] {
  return buildReadyTemplates(appLang);
}

/* -- Lesen und prüfen ---------------------------------------------------------------------------------------- */

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const KEY_WORD = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/;
const NEEDS = ['required', 'optional', 'none'];
const BRINGS = ['new', 'nothing', 'any'];
const LISTS = ['levels', 'roles', 'start', 'passageKinds', 'rules', 'unitTemplates'] as const;
const E = 'workTemplates.error';

/** Liest und prüft ein Dokument (auch als JSON-Text, wie es ein Eintrag `worktemplate` hält); Fehler in der Sprache der App. */
export function readTemplate(doc: unknown): WorkTemplateDoc | { error: string } {
  let raw = doc;
  if (typeof raw === 'string') {
    try { raw = JSON.parse(raw); } catch { return { error: t(`${E}.json`) }; }
  }
  if (!isObject(raw)) return { error: t(`${E}.notObject`) };
  if (raw.format !== WORK_TEMPLATE_FORMAT) return { error: t(`${E}.format`, { format: String(raw.format ?? '—'), expected: WORK_TEMPLATE_FORMAT }) };
  const version = typeof raw.version === 'number' ? raw.version : 1;
  if (version > WORK_TEMPLATE_VERSION) return { error: t(`${E}.version`, { version, known: WORK_TEMPLATE_VERSION }) };
  if (typeof raw.name !== 'string' || raw.name.trim() === '') return { error: t(`${E}.name`) };
  if (raw.lang !== undefined && !isLang(raw.lang)) return { error: t(`${E}.lang`, { lang: String(raw.lang) }) };
  for (const list of LISTS) {
    const v = raw[list];
    if (v !== undefined && (!Array.isArray(v) || v.some((x) => !isObject(x)))) return { error: t(`${E}.list`, { list }) };
  }
  const items = (list: string): Record<string, unknown>[] => (Array.isArray(raw[list]) ? raw[list] as Record<string, unknown>[] : []);
  const at = (list: string, i: number) => `${list}[${i + 1}]`;
  const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const known = (v: unknown, values: readonly { value: string }[]) => v === undefined || values.some((x) => x.value === v);
  if (!known(raw.latexClass, LATEX_CLASSES)) return { error: t(`${E}.value`, { field: 'latexClass', value: String(raw.latexClass) }) };
  if (!known(raw.citationStyle, CITATION_STYLES)) return { error: t(`${E}.value`, { field: 'citationStyle', value: String(raw.citationStyle) }) };

  for (const [i, l] of items('levels').entries()) {
    if (s(l.name) === '') return { error: t(`${E}.missing`, { where: at('levels', i), field: 'name' }) };
    if (!known(l.latex, LATEX_LEVELS)) return { error: t(`${E}.value`, { field: `${at('levels', i)}.latex`, value: String(l.latex) }) };
  }
  const roleKeys = new Set<string>();
  for (const [i, r] of items('roles').entries()) {
    if (!KEY_WORD.test(s(r.value))) return { error: t(`${E}.key`, { where: at('roles', i), field: 'value' }) };
    if (roleKeys.has(s(r.value))) return { error: t(`${E}.twice`, { where: at('roles', i), key: s(r.value) }) };
    roleKeys.add(s(r.value));
    if (r.brings !== undefined && !BRINGS.includes(String(r.brings))) return { error: t(`${E}.value`, { field: `${at('roles', i)}.brings`, value: String(r.brings) }) };
  }
  for (const [i, x] of items('start').entries()) {
    if (s(x.title) === '') return { error: t(`${E}.missing`, { where: at('start', i), field: 'title' }) };
  }
  const kindKeys = new Set<string>();
  for (const [i, k] of items('passageKinds').entries()) {
    if (!KEY_WORD.test(s(k.key))) return { error: t(`${E}.key`, { where: at('passageKinds', i), field: 'key' }) };
    if (kindKeys.has(s(k.key))) return { error: t(`${E}.twice`, { where: at('passageKinds', i), key: s(k.key) }) };
    kindKeys.add(s(k.key));
    for (const f of ['source', 'part', 'entry']) {
      if (k[f] !== undefined && !NEEDS.includes(String(k[f]))) return { error: t(`${E}.value`, { field: `${at('passageKinds', i)}.${f}`, value: String(k[f]) }) };
    }
  }
  if (raw.defaultKind !== undefined && s(raw.defaultKind) !== '' && kindKeys.size > 0 && !kindKeys.has(s(raw.defaultKind))) {
    return { error: t(`${E}.defaultKind`, { kind: s(raw.defaultKind) }) };
  }
  for (const [i, r] of items('rules').entries()) {
    if (s(r.rule) === '') return { error: t(`${E}.missing`, { where: at('rules', i), field: 'rule' }) };
    if (r.weight !== undefined && r.weight !== 'must' && r.weight !== 'should') return { error: t(`${E}.value`, { field: `${at('rules', i)}.weight`, value: String(r.weight) }) };
    if (!known(r.check, RULE_CHECKS)) return { error: t(`${E}.value`, { field: `${at('rules', i)}.check`, value: String(r.check) }) };
  }
  for (const [i, u] of items('unitTemplates').entries()) {
    if (s(u.name) === '') return { error: t(`${E}.missing`, { where: at('unitTemplates', i), field: 'name' }) };
    if (!Array.isArray(u.parts) || u.parts.length === 0 || u.parts.some((p) => !isObject(p) || s(p.title) === '' && s(p.id) === '')) {
      return { error: t(`${E}.parts`, { where: at('unitTemplates', i) }) };
    }
  }
  if (raw.knowledge !== undefined) {
    const k = raw.knowledge;
    if (!isObject(k) || !Array.isArray(k.kinds) || k.kinds.some((x) => !isObject(x) || s(x.name) === '' || !Array.isArray(x.fields))) {
      return { error: t(`${E}.knowledge`) };
    }
  }
  return { ...raw, format: WORK_TEMPLATE_FORMAT, version, name: raw.name.trim(), says: s(raw.says) } as WorkTemplateDoc;
}

/**
 * Der Fehler aus `readTemplate` — oder null. (Ein Dokument hat eine offene Signatur, darum grenzt `'error' in x` den
 * Typ nicht auf `string` ein; diese Hilfe tut es.)
 */
export function templateError(read: WorkTemplateDoc | { error: string }): string | null {
  const r = read as { readonly format?: unknown; readonly error?: unknown };
  return r.format === WORK_TEMPLATE_FORMAT || typeof r.error !== 'string' ? null : r.error;
}

/* -- Anwenden ------------------------------------------------------------------------------------------------- */

const listOf = (doc: WorkTemplateDoc, key: string): Record<string, unknown>[] => (Array.isArray(doc[key]) ? (doc[key] as unknown[]).filter(isObject) : []);
const textOf = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const numOf = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const empty = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
const only = (o: Record<string, unknown>): EntryData => Object.fromEntries(Object.entries(o).filter(([, v]) => !empty(v)));

/**
 * Was die Vorlage an diesem Projekt anlegt (nur, was dem Werk noch fehlt; keine Ebene doppelt). `look`: wenn gegeben,
 * werden Regeln mit demselben Wortlaut und Vorlagen der Einheiten mit demselben Namen nicht noch einmal angelegt.
 */
export function applyTemplate(doc: WorkTemplateDoc, projectId: string, data: EntryData, model: WorkModel | null, look?: WorkLook): TemplateApplied {
  const lang = isLang(data.lang) ? data.lang : isLang(doc.lang) ? doc.lang : appLang();
  const project: Record<string, unknown> = { ...data };
  for (const f of ['projectType', 'latexClass', 'citationStyle'] as const) {
    if (empty(project[f]) && textOf(doc[f]) !== '') project[f] = textOf(doc[f]);
  }
  if (empty(project.lang) && isLang(doc.lang)) project.lang = doc.lang;
  /* Ebenen: die schon erklärten bleiben; die Vorlage ergänzt nur die tieferen. */
  const had = itemsOf(data, 'levels');
  const levels = listOf(doc, 'levels').map((l) => only({ name: textOf(l.name), latex: textOf(l.latex) }));
  if (levels.length > had.length) project.levels = [...had, ...levels.slice(had.length)];
  /* Rollen und Arten: nach Schlüssel, die vorhandenen bleiben unverändert. */
  const roles = itemsOf(data, 'roles');
  const roleKeys = new Set(roles.map((r) => str(r, 'value')));
  const newRoles = listOf(doc, 'roles').filter((r) => !roleKeys.has(textOf(r.value))).map((r) => only({ value: textOf(r.value), label: textOf(r.label), brings: textOf(r.brings) }));
  if (newRoles.length > 0) project.roles = [...roles, ...newRoles];
  const kinds = itemsOf(data, 'passageKinds');
  const kindKeys = new Set(kinds.map((k) => str(k, 'key')));
  const newKinds = listOf(doc, 'passageKinds').filter((k) => !kindKeys.has(textOf(k.key))).map((k) => only({ ...k }));
  if (newKinds.length > 0) project.passageKinds = [...kinds, ...newKinds];
  if (empty(project.defaultKind) && textOf(doc.defaultKind) !== '') project.defaultKind = textOf(doc.defaultKind);
  if (empty(project.workTemplate)) project.workTemplate = textOf(doc.key) || doc.name;

  const saves: SaveInput[] = [];
  /* Erste Teile — nur in einem Werk ohne Teile. */
  if (model === null || model.nodes.size === 0) {
    listOf(doc, 'start').forEach((s, i) => {
      saves.push({
        id: newId(), kind: 'node',
        data: only({ project: projectId, order: i + 1, title: textOf(s.title), role: textOf(s.role), status: 'idea', targetMinutes: numOf(s.minutes), targetWords: numOf(s.words) })
      });
    });
  }
  const existing = look?.all() ?? [];
  const ruleTexts = new Set(existing.filter((e) => e.kind === 'rule' && ids(e.data, 'project').includes(projectId)).map((e) => str(e.data, 'rule').trim()));
  for (const r of listOf(doc, 'rules')) {
    const rule = textOf(r.rule);
    if (rule === '' || ruleTexts.has(rule)) continue;
    ruleTexts.add(rule);
    saves.push({
      id: newId(), kind: 'rule',
      data: only({ project: projectId, rule, why: textOf(r.why), weight: r.weight === 'must' ? 'must' : 'should', check: textOf(r.check), param: typeof r.param === 'number' ? String(r.param) : textOf(r.param), good: textOf(r.good), bad: textOf(r.bad) })
    });
  }
  /* Vorlagen der Einheiten gehören dem Skryptorium (ohne Projekt) — nur, die es unter diesem Namen noch nicht gibt. */
  const unitNames = new Set(existing.filter((e) => e.kind === 'unittemplate').map((e) => str(e.data, 'name').trim()));
  for (const u of listOf(doc, 'unitTemplates')) {
    const name = textOf(u.name);
    if (name === '' || unitNames.has(name)) continue;
    unitNames.add(name);
    const parts = (Array.isArray(u.parts) ? u.parts : []).filter(isObject).map((p, i) => only({
      id: textOf(p.id) || `t${i + 1}`, title: textOf(p.title), kind: textOf(p.kind) || 'thought', words: numOf(p.words), minutes: numOf(p.minutes), note: textOf(p.note)
    }));
    saves.push({ id: newId(), kind: 'unittemplate', data: only({ name, description: textOf(u.description), role: textOf(u.role), targetWords: numOf(u.targetWords), targetMinutes: numOf(u.targetMinutes), parts }) });
  }

  /* Das Wissen: nur, wenn das Werk noch keine Baza hat. */
  const k = isObject(doc.knowledge) ? doc.knowledge : null;
  const hasBase = itemsOf(data, 'knowledge').some((b) => str(b, 'base').trim() !== '');
  const title = textOf(data.title) || doc.name;
  const knowledgeName = k === null || hasBase ? '' : tIn(lang, 'workTemplates.knowledgeName', { title });
  const knowledgeSchema = k === null || hasBase || !Array.isArray(k.kinds) || k.kinds.length === 0 ? null : {
    format: 'recreatio.cogita.schema',
    version: 1,
    name: knowledgeName,
    kinds: k.kinds,
    settings: { purpose: 'work' }
  };
  return { project: project as EntryData, saves, knowledgeSchema, knowledgeName };
}

/* -- Als Vorlage speichern ------------------------------------------------------------------------------------- */

/**
 * „ALS VORLAGE SPEICHERN": die Gestalt eines Werks ohne seinen Inhalt — Ebenen, eigene Rollen, Arten der Abschnitte,
 * Regeln des Werks, die Vorlagen der Einheiten, die seine Teile benutzen, Druck. Erste Teile nur bei einem Werk mit
 * einer Ebene (ein Kazanie: Wejście, Główna myśl, Zastosowanie) — sonst wären die Titel schon Inhalt. Das Wissen bleibt
 * draussen (seine Arten liegen in Cogita; dort exportiert man sie als Schema).
 */
export function templateOfWork(model: WorkModel, look: WorkLook, name: string): WorkTemplateDoc {
  const d = model.project.data;
  const oneLevel = model.roots.length > 0 && model.roots.length <= 12 && model.roots.every((r) => r.children.length === 0);
  const used = new Set<string>();
  for (const n of model.nodes.values()) if (n.template !== null) used.add(n.template);
  const units = [...used].map((id) => look.get(id)).filter((e) => e !== undefined && e.kind === 'unittemplate').map((e) => only({
    name: str(e!.data, 'name'), description: str(e!.data, 'description'), role: str(e!.data, 'role'),
    targetWords: e!.data.targetWords, targetMinutes: e!.data.targetMinutes, parts: itemsOf(e!.data, 'parts')
  }));
  const rules = look.all().filter((e) => e.kind === 'rule' && ids(e.data, 'project').includes(model.project.id)).map((e) => only({
    rule: str(e.data, 'rule'), why: str(e.data, 'why'), weight: str(e.data, 'weight'), check: str(e.data, 'check'), param: str(e.data, 'param'), good: str(e.data, 'good'), bad: str(e.data, 'bad')
  }));
  const shape = only({
    lang: model.lang,
    projectType: str(d, 'projectType'),
    latexClass: str(d, 'latexClass'),
    citationStyle: str(d, 'citationStyle'),
    levels: model.levels.map((l) => only({ name: l.name, latex: l.latex })),
    roles: model.roles.filter((r) => r.own).map((r) => ({ value: r.value, label: r.label, brings: r.brings })),
    start: oneLevel ? model.roots.map((r) => only({ title: r.title, role: r.role, minutes: r.targetMinutes ?? undefined, words: r.targetWords ?? undefined })) : [],
    passageKinds: itemsOf(d, 'passageKinds'),
    defaultKind: model.defaultKind,
    rules,
    unitTemplates: units
  });
  return { format: WORK_TEMPLATE_FORMAT, version: WORK_TEMPLATE_VERSION, name: name.trim() || str(d, 'title').trim() || t('work.untitled'), says: '', ...shape };
}
