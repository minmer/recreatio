/**
 * EIN NEUES WERK, GEPLANT (2026-12-06) — was „Neues Werk" speichert, ohne Oberfläche und ohne Dienst: das Projekt mit
 * Name, Sprache, Publikum und Zweck, was die gewählte Vorlage dazu anlegt (Ebenen, erste Teile, Regeln, Vorlagen der
 * Einheiten, Arten der Abschnitte) und das Schema seiner Baza wiedzy. `NewWork.tsx` führt es aus: erst das Werk in
 * EINEM Zapis, dann die Baza (geht sie nicht, bleibt das Werk, und die Übersicht sagt es).
 */

import type { EntryData, LibEntry } from '../../library/libraryKinds';
import type { SaveInput } from '../../library/libraryStore';
import { applyTemplate, readTemplate, readyTemplates, type WorkTemplateDoc } from './workTemplate';

export type WorkLang = 'pl' | 'de' | 'en';

/** Eine Vorlage zur Wahl: fertig (mit der App) oder eigen (Eintrag `worktemplate`). */
export interface TemplateChoice {
  /** `ready:<key>` oder `own:<entry id>`. */
  readonly id: string;
  readonly name: string;
  readonly says: string;
  readonly own: boolean;
  /** Die Vorlage in einer Sprache — oder warum sie nicht lesbar ist. */
  readonly doc: (lang: WorkLang) => WorkTemplateDoc | { error: string };
}

/** Die Vorlagen, die ein Skryptorium anbietet: die fertigen, dann die eigenen. */
export function templateChoices(all: readonly LibEntry[]): TemplateChoice[] {
  const out: TemplateChoice[] = readyTemplates().map((r) => ({ id: `ready:${r.key}`, name: r.name, says: r.says, own: false, doc: (lang: WorkLang) => r.doc(lang) }));
  for (const e of all) {
    if (e.kind !== 'worktemplate') continue;
    const read = ownTemplate(e);
    const name = typeof e.data.name === 'string' && e.data.name.trim() !== '' ? e.data.name.trim() : 'error' in read ? '' : read.name;
    out.push({ id: `own:${e.id}`, name, says: typeof e.data.says === 'string' ? e.data.says : '', own: true, doc: () => read });
  }
  return out;
}

/** Eine eigene Vorlage lesen (das Feld `doc` ist JSON als Text). */
export function ownTemplate(entry: LibEntry): WorkTemplateDoc | { error: string } {
  const raw = entry.data.doc;
  let doc: unknown = raw;
  if (typeof raw === 'string') {
    try { doc = JSON.parse(raw); } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
  }
  return readTemplate(doc);
}

export interface NewWorkInput {
  readonly projectId: string;
  readonly name: string;
  readonly lang: WorkLang;
  readonly audience: string;
  readonly purpose: string;
  /** Die gewählte Vorlage (null: ein leeres Werk) und ihr Schlüssel (`ready:sermon`, `own:<id>`). */
  readonly template: WorkTemplateDoc | null;
  readonly templateId: string;
  /** Eine Baza wiedzy anlegen. */
  readonly knowledge: boolean;
  /** Ihr Name, wenn die Vorlage keinen nennt. */
  readonly knowledgeFallback: string;
}

export interface NewWorkPlan {
  readonly project: SaveInput;
  /** Erste Knoten, Regeln, Vorlagen der Einheiten — alle mit `project`. */
  readonly saves: readonly SaveInput[];
  /** Die Baza wiedzy: ihr Name und das Schema (oder null) — oder gar keine. */
  readonly knowledge: { readonly name: string; readonly schema: Record<string, unknown> | null } | null;
}

/** WAS GESPEICHERT WIRD — rein, für die Prüfung ohne Browser. */
export function planNewWork(input: NewWorkInput): NewWorkPlan {
  const base: EntryData = {
    projectType: 'book', status: 'writing', title: input.name.trim(), lang: input.lang,
    ...(input.audience.trim() === '' ? {} : { audience: input.audience.trim() }),
    ...(input.purpose.trim() === '' ? {} : { purpose: input.purpose.trim() }),
    ...(input.templateId === '' ? {} : { workTemplate: input.templateId })
  };
  if (input.template === null) {
    return {
      project: { id: input.projectId, kind: 'project', data: base },
      saves: [],
      knowledge: input.knowledge ? { name: input.knowledgeFallback, schema: null } : null
    };
  }
  const applied = applyTemplate(input.template, input.projectId, base, null);
  /* Der Name, die Sprache und was der Autor sagte, gehen vor (die Vorlage bringt Ebenen, Druck, Arten …). */
  const data: EntryData = { ...base, ...applied.project, title: base.title, lang: input.lang };
  if (base.audience !== undefined) data.audience = base.audience;
  if (base.purpose !== undefined) data.purpose = base.purpose;
  return {
    project: { id: input.projectId, kind: 'project', data },
    saves: applied.saves,
    knowledge: input.knowledge ? { name: applied.knowledgeName.trim() || input.knowledgeFallback, schema: applied.knowledgeSchema } : null
  };
}

/** Der Grund, warum eine Vorlage nicht lesbar ist — oder null (ein Dokument mit `format` ist eine Vorlage). */
export function templateError(x: WorkTemplateDoc | { error: string } | null): string | null {
  if (x === null || 'format' in x) return null;
  return typeof x.error === 'string' ? x.error : null;
}

/** Die lesbare Vorlage — oder null. */
export const templateDoc = (x: WorkTemplateDoc | { error: string } | null): WorkTemplateDoc | null => (x !== null && 'format' in x ? x as WorkTemplateDoc : null);
