/**
 * GESTALTEN ZUM ANFANGEN (2026-12-06) — derselbe Weg, verschieden viele Ebenen: ein Kazanie hat das Thema und seine
 * Teile; eine Lekcja oder ein Artikel Abschnitte (vielleicht Absätze); ein Buch Teile, Kapitel, Abschnitte, Absätze;
 * ein Zyklus Einheiten. Eine Gestalt setzt nur, was das Werk an Ebenen, Druck und Umfang braucht — und legt bei einem
 * Kazanie gleich seine Teile an, damit es vom Thema zum Text wenige Schritte sind. Keine leeren Ebenen.
 */

import { t } from '../../core/i18n';
import type { EntryData } from '../../library/libraryKinds';
import type { SaveInput } from '../../library/libraryStore';
import { newId } from '../../core/ids';
import type { WorkModel } from './workModel';

export const WORK_SHAPES = ['sermon', 'lesson', 'article', 'book', 'cycle'] as const;
export type WorkShape = (typeof WORK_SHAPES)[number];

interface ShapeDef {
  readonly levels: readonly { readonly name: string; readonly latex: string }[];
  readonly latexClass: string;
  readonly projectType: string;
  /** Die ersten Knoten (Titel-Schlüssel und Rolle) — nur beim Kazanie. */
  readonly start?: readonly { readonly title: string; readonly role: string; readonly minutes?: number }[];
}

const DEFS: Readonly<Record<WorkShape, ShapeDef>> = {
  sermon: {
    levels: [{ name: 'part', latex: 'section' }], latexClass: 'booklet', projectType: 'series',
    start: [{ title: 'opening', role: 'introduction', minutes: 1 }, { title: 'body', role: 'new', minutes: 3 }, { title: 'application', role: 'conclusion', minutes: 1 }]
  },
  lesson: { levels: [{ name: 'section', latex: 'section' }, { name: 'paragraph', latex: 'paragraph' }], latexClass: 'handout', projectType: 'program' },
  article: { levels: [{ name: 'section', latex: 'section' }, { name: 'paragraph', latex: 'paragraph' }], latexClass: 'article', projectType: 'article' },
  book: {
    levels: [{ name: 'part', latex: 'part' }, { name: 'chapter', latex: 'chapter' }, { name: 'section', latex: 'section' }, { name: 'paragraph', latex: 'paragraph' }],
    latexClass: 'book', projectType: 'book'
  },
  cycle: { levels: [{ name: 'unit', latex: 'chapter' }], latexClass: 'booklet', projectType: 'series' }
};

/** Die Felder des Projekts für eine Gestalt — Namen der Ebenen in der Sprache des Werks. */
export function shapeProject(shape: WorkShape, data: EntryData, say: (key: string) => string = t): EntryData {
  const def = DEFS[shape];
  return {
    ...data,
    projectType: data.projectType ?? def.projectType,
    latexClass: def.latexClass,
    levels: def.levels.map((l) => ({ name: say(`workUi.shapes.level.${l.name}`), latex: l.latex }))
  };
}

/** Die ersten Knoten einer Gestalt (nur, wenn das Werk noch keine hat). */
export function shapeStart(shape: WorkShape, model: WorkModel, say: (key: string) => string = t): SaveInput[] {
  const def = DEFS[shape];
  if (def.start === undefined || model.nodes.size > 0) return [];
  return def.start.map((s, i) => ({
    id: newId(), kind: 'node',
    data: { project: model.project.id, order: i + 1, title: say(`workUi.shapes.start.${s.title}`), role: s.role, status: 'idea', ...(s.minutes === undefined ? {} : { targetMinutes: s.minutes }) }
  }));
}
