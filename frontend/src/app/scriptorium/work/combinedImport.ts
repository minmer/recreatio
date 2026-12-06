/**
 * EIN IMPORT FÜR BEIDE TEILE EINES WERKS (2026-12-06, C49) — ein Dokument `recreatio/scriptorium` darf neben `entries` einen
 * Abschnitt `"knowledge"` tragen: neue (oder geänderte) Einträge der Baza wiedzy des Werks, im Inhalt eines Kurses
 * (`recreatio.cogita.course`: `kinds?`, `entities[]`, …) und mit `"base"` (Kennung, bleibender Name `handle` oder Name der
 * Baza; ohne: die erste Baza wiedzy des Projekts). So schreibt eine KI eine Ebene EINMAL: die Knoten mit ihren Marken und
 * Abschnitten, und die Begriffe, die diese Ebene neu braucht — Marken (`"entry": "@anamneza"`) und Verweise der Abschnitte
 * (`{"to": "entry", "target": "@anamneza"}`) nennen die neuen Einträge beim `ref`, den sie im Abschnitt `knowledge` haben.
 *
 * Geplant wird in EINEM Zug und synchron: die Baza ist schon offen (die Linse des Skryptorium hat jede lesbare Baza
 * geladen, `lens.ts`), der Plan des Wissens ist der von Cogita (`cogita/json.ts` `planImport` — dieselben Regeln, Namen,
 * Warnungen wie dort), und seine NEUEN KENNUNGEN gehen über `entryRef` in den Plan des Skryptorium (`planScriptoriumImport`
 * fragt `entryRef` nach jedem `@name`, das es selbst nicht kennt). Eine Vorschau, eine Liste. Gespeichert wird das Wissen
 * ZUERST (ein Zapis der Baza), dann das Skryptorium (ein Zapis): scheitert das Wissen, wird nichts vom Skryptorium
 * gespeichert (seine Verweise zeigten ins Leere); scheitert danach das Skryptorium, sagt der Bericht genau das — das Wissen
 * ist gespeichert, das Skryptorium nicht.
 *
 * Die getrennten Formate bleiben: ein Dokument ohne `knowledge` ist ein gewöhnlicher Import des Skryptorium; ein Kurs geht
 * weiter in Wiedza.
 */

import { applyImport, COURSE_FORMAT, importProblems, planImport, withRemovals, type ImportPlan } from '../../cogita/json';
import { readSettings, type CogitaLibrary } from '../../cogita/store';
import { t } from '../../core/i18n';
import { isObject } from '../../core/jsonKit';
import type { ImportBase } from '../../library/libraryJson';
import { itemsOf, str, type LibEntry } from '../../library/libraryKinds';
import { planScriptoriumImport, type ScriptoriumImportPlan } from '../scriptoriumJson';

/** Eine Baza wiedzy, in die der Abschnitt gehen kann. */
export interface KnowledgeCandidate {
  readonly id: string;
  readonly name: string;
  readonly handle: string;
  readonly open: () => CogitaLibrary;
}

/** Der geplante Teil des Wissens. `refs`: der Name im Dokument (klein, ohne „@") → die Kennung des Eintrags. */
export interface KnowledgePart {
  readonly lib: CogitaLibrary;
  readonly name: string;
  readonly plan: ImportPlan;
  readonly refs: ReadonlyMap<string, string>;
  /** Was der Zapis der Baza verweigern würde (ein Verweis ins Leere, eine blockierte Löschung) — in der Vorschau als Warnung. */
  readonly blocked: readonly string[];
}

export interface CombinedPlan extends ScriptoriumImportPlan {
  readonly knowledge?: KnowledgePart;
  /** Die Zeilen des Skryptorium allein (die Vorschau zeigt beide Teile; nach dem Speichern steht jeder für sich). */
  readonly scriptoriumLines?: readonly string[];
}

/** Was der Planer von aussen bekommt: die Linse (wie `scriptoriumFormat`) und die Bazy wiedzy, in die importiert werden kann. */
export interface CombinedContext {
  readonly kindRef?: (token: string) => string | null;
  readonly entryByName?: (name: string, kinds: readonly string[]) => string | null;
  readonly entryRef?: (token: string) => LibEntry | undefined;
  readonly bases?: () => readonly KnowledgeCandidate[];
  /** Die Prüfung ohne App (`importCheck`): die eine Baza ist das Ziel, was immer das Dokument nennt. */
  readonly onlyBase?: boolean;
}

/** Ein Kurs oder eine Liste von Einträgen (`recreatio.cogita.entities`). */
const FORMATS: readonly string[] = [COURSE_FORMAT, 'recreatio.cogita.entities']; // i18n-ignore

/** Der Abschnitt `knowledge` eines Dokuments (oder null) und das Dokument ohne ihn. */
export function splitKnowledge(doc: unknown): { readonly section: Record<string, unknown> | null; readonly rest: unknown } {
  if (!isObject(doc) || !isObject(doc.knowledge)) return { section: null, rest: doc };
  const { knowledge, ...rest } = doc;
  return { section: knowledge as Record<string, unknown>, rest };
}

/** Der Abschnitt als Dokument für Cogita — ohne `base`, nie „die ganze Welt" (das löschte alles andere der Baza). */
export function knowledgeDoc(section: Readonly<Record<string, unknown>>): { readonly doc: Record<string, unknown>; readonly warnings: readonly string[] } {
  const { base: _base, wholeWorld, format, version, ...rest } = section;
  void _base;
  const warnings: string[] = [];
  if (wholeWorld !== undefined) warnings.push(t('workImport.wholeWorldDropped'));
  const fmt = typeof format === 'string' && FORMATS.includes(format) ? format : COURSE_FORMAT;
  return { doc: { format: fmt, version: typeof version === 'number' ? version : 1, ...rest }, warnings };
}

/** Die Bazy wiedzy, die ein Projekt nennt (`knowledge` am Projekt), aus dem Dokument oder dem Gespeicherten. */
export function projectBasesOf(doc: unknown, base: ImportBase): string[] {
  const list: unknown[] = Array.isArray(doc) ? doc : isObject(doc) && Array.isArray(doc.entries) ? doc.entries : [];
  const out: string[] = [];
  const add = (data: Readonly<Record<string, unknown>> | undefined) => {
    for (const b of itemsOf(data ?? {}, 'knowledge')) { const id = str(b, 'base').trim(); if (id !== '' && !out.includes(id)) out.push(id); }
  };
  const find = (token: string): LibEntry | undefined => { const bare = token.trim().replace(/^@/u, ''); return bare === '' ? undefined : base.get(bare) ?? base.byKey(bare); };
  for (const raw of list) {
    if (!isObject(raw)) continue;
    const data = isObject(raw.data) ? raw.data : {};
    if (raw.kind === 'project') {
      add(data);
      const stored = typeof raw.id === 'string' ? base.get(raw.id) : typeof raw.key === 'string' ? find(raw.key) : undefined;
      if (stored?.kind === 'project') add(stored.data);
      continue;
    }
    const project = typeof data.project === 'string' ? find(data.project) : undefined;
    const known = typeof raw.id === 'string' ? base.get(raw.id) : typeof raw.key === 'string' ? find(raw.key) : undefined;
    const viaKnown = known === undefined ? undefined : find(String(known.data.project ?? ''));
    for (const p of [project, viaKnown]) if (p?.kind === 'project') add(p.data);
  }
  return out;
}

/** Welche Baza: die genannte (Kennung, `handle`, Name), sonst die erste des Projekts, die offen ist. */
export function pickBase(wanted: string, projectBases: readonly string[], candidates: readonly KnowledgeCandidate[]): KnowledgeCandidate | { error: string } {
  const token = wanted.trim().replace(/^@@?/u, '').replace(/:$/u, '');
  const fold = (s: string) => s.trim().toLowerCase();
  if (token !== '') {
    const hit = candidates.find((c) => c.id === token) ?? candidates.find((c) => c.handle !== '' && fold(c.handle) === fold(token))
      ?? candidates.find((c) => fold(c.name) === fold(token));
    return hit ?? { error: t('workImport.baseUnknown', { base: wanted, known: candidates.map((c) => c.handle || c.name).join(', ') || '—' }) };
  }
  for (const id of projectBases) {
    const hit = candidates.find((c) => c.id === id);
    if (hit !== undefined) return hit;
  }
  return { error: projectBases.length === 0 ? t('workImport.noProjectBase') : t('workImport.baseNotOpen') };
}

/** Eine Baza als Kandidat: ihr Name, ihr bleibender Name aus den Einstellungen. */
export function candidateOf(lib: CogitaLibrary, name: string): KnowledgeCandidate {
  const settings = readSettings(lib.store.all().find((e) => e.kind === 'settings')?.data);
  return { id: lib.libraryId, name, handle: settings.handle ?? '', open: () => lib };
}

/**
 * Die Kennungen, die der Plan den Namen des Abschnitts gab. `planImport` vergibt je Zeile (`e:<Stelle>`, ohne die Zeilen mit
 * `"remove"`) eine neue Kennung; was es schon gab (bleibender Name, Kennung), steht unter seiner.
 */
function refsOf(lib: CogitaLibrary, doc: Readonly<Record<string, unknown>>, plan: ImportPlan, minted: ReadonlyMap<string, string>): Map<string, string> {
  const out = new Map<string, string>();
  const planned = new Set(plan.entities.map((e) => e.id));
  const rows = (Array.isArray(doc.entities) ? doc.entities : []).filter(isObject).filter((r) => r.remove !== true);
  rows.forEach((row, at) => {
    const raw = typeof row.ref === 'string' ? row.ref : typeof row.id === 'string' ? row.id : '';
    const name = raw.trim().replace(/^@/u, '').toLowerCase();
    if (name === '' || out.has(name)) return;
    const made = minted.get(`e:${at}`);
    const id = made !== undefined && planned.has(made) ? made
      : lib.entity(raw.trim().replace(/^@/u, '')) !== undefined ? raw.trim().replace(/^@/u, '')
        : name.includes('/') ? lib.byImportRef(name, 'entity')?.id : undefined;
    if (id !== undefined) out.set(name, id);
  });
  return out;
}

/**
 * Die Verweise der Abschnitte auf Einträge (`{"to": "entry", "target": "@name"}`) sind Text, kein Verweisfeld — der Planer des
 * Skryptorium löst sie nicht auf. Ein Name aus dem Abschnitt `knowledge` wird darum HIER zur Kennung (ein Name ohne „/" bliebe
 * sonst nach dem Speichern ohne Ziel); alles andere bleibt, wie es steht.
 */
export function passageRefsToIds(doc: unknown, refs: ReadonlyMap<string, string>): unknown {
  const list: unknown[] = Array.isArray(doc) ? doc : isObject(doc) && Array.isArray(doc.entries) ? doc.entries : [];
  const mapped = list.map((raw) => {
    if (!isObject(raw) || !isObject(raw.data) || !Array.isArray(raw.data.passages)) return raw;
    const passages = raw.data.passages.map((p) => {
      if (!isObject(p) || !Array.isArray(p.refs)) return p;
      return { ...p, refs: p.refs.map((r) => {
        if (!isObject(r) || r.to !== 'entry' || typeof r.target !== 'string') return r;
        const id = refs.get(r.target.trim().replace(/^@/u, '').toLowerCase());
        return id === undefined ? r : { ...r, target: id };
      }) };
    });
    return { ...raw, data: { ...raw.data, passages } };
  });
  return Array.isArray(doc) ? mapped : { ...(isObject(doc) ? doc : {}), entries: mapped };
}

/** Ein geplanter Eintrag als Eintrag, wie das Skryptorium ihn über `entryRef` bekommt (nur seine Kennung zählt dort). */
function plannedEntry(id: string, plan: ImportPlan, lib: CogitaLibrary): LibEntry | undefined {
  const e = plan.entities.find((x) => x.id === id);
  if (e !== undefined) return { id, kind: 'entity', data: { ...e.data, _kinds: e.kinds, ...(e.marks ?? {}) } };
  return lib.entry(id);
}

/** Herein: das Dokument als EIN Plan — der Teil des Wissens und der des Skryptorium. */
export function planCombinedImport(doc: unknown, base: ImportBase, ctx: CombinedContext = {}): CombinedPlan | { error: string } {
  const { section, rest } = splitKnowledge(doc);
  const scriptoriumCtx = { kindRef: ctx.kindRef, entryByName: ctx.entryByName, entryRef: ctx.entryRef };
  if (section === null) return planScriptoriumImport(doc, base, scriptoriumCtx);

  const candidates = ctx.bases?.() ?? [];
  const chosen = ctx.onlyBase === true && candidates.length === 1 ? candidates[0]! : pickBase(str(section, 'base'), projectBasesOf(rest, base), candidates);
  if ('error' in chosen) return { error: t('workImport.knowledgeNoBase', { why: chosen.error }) };
  const lib = chosen.open();
  const { doc: kdoc, warnings: kwarn } = knowledgeDoc(section);
  /* Eine frische Liste der Kennungen je Planung: so weiss dieser Plan, welche Kennung er welchem Namen gab. */
  const minted = new Map<string, string>();
  const kplan = planImport(lib, kdoc, { ids: minted });
  if ('error' in kplan) return { error: t('workImport.knowledgeError', { base: chosen.name, error: kplan.error }) };
  const refs = refsOf(lib, kdoc, kplan, minted);
  const short = [...refs.keys()].filter((r) => !r.includes('/') && kplan.entities.some((e) => e.id === refs.get(r) && e.isNew));
  const removed = withRemovals(lib, kplan);
  const problems = importProblems(lib, removed.plan);
  const blocked = [...removed.blocked, ...problems.blocked];

  /* Das Skryptorium sieht die neuen Einträge wie bestehende: `@name` → ihre Kennung. */
  const entryRef = (token: string): LibEntry | undefined => {
    const name = token.trim().replace(/^@/u, '').toLowerCase();
    const id = refs.get(name);
    return id !== undefined ? plannedEntry(id, kplan, lib) : ctx.entryRef?.(token);
  };
  const splan = planScriptoriumImport(passageRefsToIds(rest, refs), base, { ...scriptoriumCtx, entryRef });
  if ('error' in splan) return splan;

  const created = kplan.entities.filter((e) => e.isNew).length;
  const changed = kplan.entities.length - created;
  const lines = [
    t('workImport.knowledgeHead', { base: chosen.name, created, changed, kinds: kplan.kinds.filter((k) => k.isNew).length, docs: kplan.docs.length }),
    ...kplan.lines.map((l) => `  ${l}`),
    t('workImport.scriptoriumHead'),
    ...splan.lines
  ];
  const warnings = [
    ...kwarn,
    ...kplan.warnings.map((w) => t('workImport.inKnowledge', { text: w })),
    ...blocked.map((b) => t('workImport.knowledgeBlocked', { text: b })),
    ...(short.length > 0 ? [t('workImport.shortNames', { names: short.slice(0, 8).map((s) => `@${s}`).join(', '), count: short.length })] : []),
    ...splan.warnings
  ];
  return { ...splan, lines, warnings, scriptoriumLines: splan.lines, knowledge: { lib, name: chosen.name, plan: kplan, refs, blocked } };
}

/**
 * Zuerst das Wissen speichern. Scheitert es, wird geworfen — vom Skryptorium ist dann noch nichts gespeichert.
 * Zurück: die Zeilen und Warnungen des Zapis der Baza.
 */
export async function saveKnowledgePart(part: KnowledgePart, stage: (what: string) => void): Promise<{ lines: string[]; warnings: string[] }> {
  stage(t('workImport.savingKnowledge', { base: part.name }));
  try {
    return await applyImport(part.lib, part.plan, stage);
  } catch (e) {
    throw new Error(t('workImport.knowledgeFailed', { base: part.name, reason: e instanceof Error ? e.message : String(e) }));
  }
}

/** Die Beschreibung des Abschnitts für die Beschreibung des Formats (App und MCP). */
export const knowledgeSectionDescription = (): string => t('workImport.description', { course: COURSE_FORMAT });
