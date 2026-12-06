/**
 * DIE FERTIGEN VORLAGEN EINES WERKS (2026-12-06) — Kazanie, Lekcja, Artikel, Buch, wissenschaftliche Arbeit, Roman,
 * Zyklus. Hier steht nur ihre GESTALT (Schlüssel, Zahlen, Regeln der Prüfung); jedes Wort kommt aus
 * `locales/<lang>/workTemplates.json` und wird in der Sprache des Werks eingesetzt (`tIn`). Dieselben Vorlagen liegen
 * polnisch als Dateien in `templates/scriptorium/<key>.json` (für die KI über MCP; `scripts/work-templates.mjs`).
 *
 * Das Wissen eines Werks: die Arten aus `templates/cogita/dzielo.json` (dieselben bleibenden Namen `@dzielo/…` und
 * Feldschlüssel — eine Baza, die schon „Wiedza dzieła" hat, erkennt sie wieder). Neu bei Termin und Idea: das Feld
 * „Źródła" (`zrodla`) — Verweise mit Stelle auf Werke der Bibliothek (`type: ref`, `to: ["work"]`, `locator: true`,
 * dieselbe Maschine wie „Miejsce w dziele" im Wywód): woher eine Definition oder These kommt.
 */

import { isLang, tIn, type Lang } from '../../core/i18n';
import { WORK_TEMPLATE_FORMAT, WORK_TEMPLATE_VERSION, type ReadyTemplate, type WorkTemplateDoc } from './workTemplate';

const K = 'workTemplates';

/* -- Arten der Abschnitte ------------------------------------------------------------------------------ */

interface KindDef {
  readonly color: string;
  readonly mark: string;
  readonly draft?: boolean;
  readonly source?: 'required' | 'optional' | 'none';
  readonly sourcePlace?: boolean;
  readonly sourceFullText?: boolean;
  readonly part?: 'required' | 'optional' | 'none';
  readonly partEarlier?: boolean;
  readonly entry?: 'required' | 'optional' | 'none';
  readonly entryEarlier?: boolean;
  readonly maxRefs?: number;
  readonly forbid?: string;
}

/* Das Zeichen am Rand ist ein Zeichen, kein Wort. */
const PASSAGE_KINDS: Readonly<Record<string, KindDef>> = {
  source: { color: 'blue', mark: 'Q', draft: true, source: 'required', sourcePlace: true, sourceFullText: true, part: 'none', entry: 'optional' },
  quote: { color: 'violet', mark: '„', draft: true, source: 'required', sourcePlace: true, sourceFullText: true, part: 'none', entry: 'none' },
  recall: { color: 'green', mark: '↩', draft: true, source: 'none', part: 'required', partEarlier: true, entry: 'optional', entryEarlier: true },
  own: { color: 'amber', mark: '*', source: 'optional', part: 'optional', entry: 'optional', forbid: 'quote,cite' },
  example: { color: 'teal', mark: 'e', source: 'optional', part: 'none', entry: 'optional', entryEarlier: true },
  scripture: { color: 'blue', mark: '✝', draft: true, source: 'required', sourcePlace: true, sourceFullText: true, part: 'none', entry: 'optional', maxRefs: 3 },
  teaching: { color: 'violet', mark: '§', draft: true, source: 'required', sourcePlace: true, part: 'none', entry: 'optional' },
  application: { color: 'amber', mark: '→', source: 'none', part: 'optional', entry: 'optional', forbid: 'cite' },
  narration: { color: 'gray', mark: 'N', source: 'none', part: 'none', entry: 'optional' },
  dialogue: { color: 'rose', mark: '—', source: 'none', part: 'none', entry: 'optional' },
  description: { color: 'teal', mark: 'D', source: 'none', part: 'none', entry: 'optional' }
};

/* -- Das Wissen (nach templates/cogita/dzielo.json) ------------------------------------------------------ */

interface FieldDef {
  readonly key: string;
  readonly type: string;
  readonly role?: string;
  readonly multi?: boolean;
  readonly to?: readonly string[];
  readonly locator?: boolean;
  readonly structure?: 'up';
  readonly prerequisite?: 'up';
  readonly inverse?: boolean;
  readonly symmetric?: boolean;
}

interface KnowledgeKind {
  readonly ref: string;
  readonly label: string;
  readonly tells?: string;
  readonly fields: readonly FieldDef[];
}

const SOURCES: FieldDef = { key: 'zrodla', type: 'ref', multi: true, to: ['work'], locator: true };

const KINDS: Readonly<Record<string, KnowledgeKind>> = {
  person: {
    ref: '@dzielo/osoba', label: '{imie}', tells: 'kim',
    fields: [
      { key: 'imie', type: 'line', role: 'name' }, { key: 'kim', type: 'line' }, { key: 'opis', type: 'markup', role: 'description' },
      { key: 'formy', type: 'list', role: 'forms' }, { key: 'mowi', type: 'text' },
      { key: 'relacje', type: 'ref', multi: true, to: ['@dzielo/osoba', '@dzielo/miejsce', '@dzielo/wydarzenie'] }
    ]
  },
  place: {
    ref: '@dzielo/miejsce', label: '{nazwa}',
    fields: [
      { key: 'nazwa', type: 'line', role: 'name' }, { key: 'opis', type: 'markup', role: 'description' }, { key: 'formy', type: 'list', role: 'forms' },
      { key: 'lezyW', type: 'ref', to: ['@dzielo/miejsce'], structure: 'up' }
    ]
  },
  term: {
    ref: '@dzielo/termin', label: '{termin}',
    fields: [
      { key: 'termin', type: 'line', role: 'name' }, { key: 'definicja', type: 'markup', role: 'definition' }, { key: 'uzycie', type: 'text', role: 'usage' },
      { key: 'zalecana', type: 'line', role: 'preferred' }, { key: 'zakazane', type: 'list', role: 'forbidden' }, { key: 'formy', type: 'list', role: 'forms' },
      SOURCES,
      { key: 'wymaga', type: 'ref', multi: true, to: ['@dzielo/termin', '@dzielo/idea'], prerequisite: 'up', inverse: true },
      { key: 'czesc', type: 'ref', to: ['@dzielo/termin'], structure: 'up' },
      { key: 'przeciwienstwo', type: 'ref', to: ['@dzielo/termin'], symmetric: true }
    ]
  },
  idea: {
    ref: '@dzielo/idea', label: '{teza}',
    fields: [
      { key: 'teza', type: 'line', role: 'name' }, { key: 'rozwiniecie', type: 'markup', role: 'description' }, { key: 'formy', type: 'list', role: 'forms' },
      SOURCES,
      { key: 'wymaga', type: 'ref', multi: true, to: ['@dzielo/termin', '@dzielo/idea'], prerequisite: 'up', inverse: true }
    ]
  },
  motif: {
    ref: '@dzielo/motyw', label: '{nazwa}',
    fields: [
      { key: 'nazwa', type: 'line', role: 'name' }, { key: 'opis', type: 'markup', role: 'description' },
      { key: 'zwiazany', type: 'ref', multi: true, to: ['@dzielo/motyw', '@dzielo/idea', '@dzielo/termin'] }
    ]
  },
  object: {
    ref: '@dzielo/przedmiot', label: '{nazwa}',
    fields: [
      { key: 'nazwa', type: 'line', role: 'name' }, { key: 'opis', type: 'markup', role: 'description' }, { key: 'formy', type: 'list', role: 'forms' },
      { key: 'wlasciciel', type: 'ref', to: ['@dzielo/osoba', '@dzielo/miejsce'] }
    ]
  },
  event: {
    ref: '@dzielo/wydarzenie', label: '{nazwa}', tells: 'kiedy',
    fields: [
      { key: 'nazwa', type: 'line', role: 'name' }, { key: 'kiedy', type: 'line' }, { key: 'gdzie', type: 'ref', to: ['@dzielo/miejsce'] },
      { key: 'kto', type: 'ref', multi: true, to: ['@dzielo/osoba'] }, { key: 'opis', type: 'markup', role: 'description' }
    ]
  },
  phase: {
    ref: '@dzielo/faza', label: '{nazwa}', tells: 'czego',
    fields: [
      { key: 'nazwa', type: 'line', role: 'name' }, { key: 'czego', type: 'ref', role: 'phaseOf' },
      { key: 'od', type: 'ref', to: ['node', 'text'], role: 'validFrom' }, { key: 'do', type: 'ref', to: ['node', 'text'], role: 'validUntil' },
      { key: 'czasOd', type: 'line', role: 'storyFrom' }, { key: 'czasDo', type: 'line', role: 'storyUntil' },
      { key: 'opis', type: 'markup', role: 'description' }
    ]
  },
  note: {
    ref: '@dzielo/notatka', label: '{tytul}', tells: 'temat',
    fields: [
      { key: 'tytul', type: 'line', role: 'name' },
      { key: 'temat', type: 'ref', multi: true, to: ['@dzielo/osoba', '@dzielo/miejsce', '@dzielo/termin', '@dzielo/idea', '@dzielo/motyw', '@dzielo/przedmiot', '@dzielo/wydarzenie'] },
      { key: 'notatka', type: 'markup', role: 'description' }, { key: 'decyzja', type: 'text' }, { key: 'pytanie', type: 'text' },
      { key: 'gdzie', type: 'ref', multi: true, to: ['node', 'text'] }
    ]
  }
};

/* -- Die Vorlagen ------------------------------------------------------------------------------------------ */

interface RuleDef { readonly key: string; readonly weight: 'must' | 'should'; readonly check?: string; readonly param?: string }
interface UnitDef {
  readonly key: string;
  readonly role: string;
  readonly targetWords?: number;
  readonly targetMinutes?: number;
  readonly parts: readonly { readonly id: string; readonly kind: string; readonly words?: number; readonly minutes?: number }[];
}

interface ReadyDef {
  readonly projectType: string;
  readonly latexClass: string;
  readonly citationStyle?: string;
  readonly levels: readonly { readonly name: string; readonly latex: string }[];
  readonly roles?: readonly { readonly value: string; readonly brings: 'new' | 'nothing' | 'any' }[];
  readonly start?: readonly { readonly title: string; readonly role: string; readonly minutes?: number; readonly words?: number }[];
  readonly passageKinds: readonly string[];
  readonly defaultKind: string;
  readonly rules: readonly RuleDef[];
  readonly units?: readonly UnitDef[];
  readonly knowledge: readonly string[];
}

const SERMON5: UnitDef = {
  key: 'sermon5', role: 'new', targetWords: 650, targetMinutes: 5,
  parts: [
    { id: 'opening', kind: 'thought', words: 80 }, { id: 'scripture', kind: 'quote', words: 120 }, { id: 'thought', kind: 'thought', words: 250 },
    { id: 'example', kind: 'example', words: 120 }, { id: 'application', kind: 'application', words: 80 }
  ]
};

export const READY_KEYS = ['sermon', 'lesson', 'article', 'book', 'scholarly', 'novel', 'cycle'] as const;
export type ReadyKey = (typeof READY_KEYS)[number];

const READY: Readonly<Record<ReadyKey, ReadyDef>> = {
  sermon: {
    projectType: 'other', latexClass: 'booklet',
    levels: [{ name: 'part', latex: 'section' }],
    start: [{ title: 'opening', role: 'introduction', minutes: 1 }, { title: 'body', role: 'new', minutes: 3 }, { title: 'application', role: 'conclusion', minutes: 1 }],
    passageKinds: ['scripture', 'teaching', 'recall', 'application', 'own'], defaultKind: 'own',
    rules: [{ key: 'sermonLength', weight: 'should', check: 'maxWords', param: '750' }, { key: 'oneThought', weight: 'should', check: 'oneNew' }, { key: 'scripturePlace', weight: 'must' }],
    knowledge: ['term', 'idea', 'person', 'motif']
  },
  lesson: {
    projectType: 'program', latexClass: 'handout',
    levels: [{ name: 'section', latex: 'section' }, { name: 'paragraph', latex: 'paragraph' }],
    passageKinds: ['source', 'recall', 'example', 'own'], defaultKind: 'own',
    rules: [{ key: 'defineTerms', weight: 'must', check: 'needsDefinition' }, { key: 'exampleTerms', weight: 'should', check: 'needsExample' }, { key: 'shortSentences', weight: 'should', check: 'sentenceWords', param: '20' }],
    knowledge: ['term', 'idea', 'person']
  },
  article: {
    projectType: 'article', latexClass: 'article', citationStyle: 'authorYear',
    levels: [{ name: 'section', latex: 'section' }, { name: 'paragraph', latex: 'paragraph' }],
    passageKinds: ['source', 'quote', 'recall', 'own'], defaultKind: 'own',
    rules: [{ key: 'defineTerms', weight: 'must', check: 'needsDefinition' }, { key: 'sentences30', weight: 'should', check: 'sentenceWords', param: '30' }, { key: 'claimsSourced', weight: 'must' }],
    knowledge: ['term', 'idea', 'person', 'note']
  },
  book: {
    projectType: 'book', latexClass: 'book', citationStyle: 'notes',
    levels: [{ name: 'part', latex: 'part' }, { name: 'chapter', latex: 'chapter' }, { name: 'section', latex: 'section' }, { name: 'paragraph', latex: 'paragraph' }],
    passageKinds: ['source', 'quote', 'recall', 'example', 'own'], defaultKind: 'own',
    rules: [{ key: 'defineTerms', weight: 'should', check: 'needsDefinition' }, { key: 'chapterBrings', weight: 'should' }, { key: 'claimsSourced', weight: 'must' }],
    knowledge: ['person', 'place', 'term', 'idea', 'event', 'phase', 'note']
  },
  scholarly: {
    projectType: 'book', latexClass: 'book', citationStyle: 'notes',
    levels: [{ name: 'chapter', latex: 'chapter' }, { name: 'section', latex: 'section' }, { name: 'subsection', latex: 'subsection' }, { name: 'paragraph', latex: 'paragraph' }],
    roles: [{ value: 'thesis', brings: 'new' }, { value: 'research', brings: 'nothing' }],
    passageKinds: ['source', 'quote', 'recall', 'own'], defaultKind: 'own',
    rules: [{ key: 'defineTerms', weight: 'must', check: 'needsDefinition' }, { key: 'claimsSourced', weight: 'must' }, { key: 'ownMarked', weight: 'must' }, { key: 'sentences35', weight: 'should', check: 'sentenceWords', param: '35' }],
    knowledge: ['term', 'idea', 'person', 'note']
  },
  novel: {
    projectType: 'book', latexClass: 'book',
    levels: [{ name: 'part', latex: 'part' }, { name: 'chapter', latex: 'chapter' }, { name: 'scene', latex: 'section' }],
    roles: [{ value: 'scene', brings: 'any' }, { value: 'flashback', brings: 'any' }],
    passageKinds: ['narration', 'dialogue', 'description'], defaultKind: 'narration',
    rules: [{ key: 'sceneChanges', weight: 'should' }, { key: 'phaseConsistent', weight: 'must' }, { key: 'voice', weight: 'should' }],
    knowledge: ['person', 'place', 'object', 'event', 'motif', 'phase', 'note']
  },
  cycle: {
    projectType: 'series', latexClass: 'booklet',
    levels: [{ name: 'unit', latex: 'chapter' }],
    passageKinds: ['scripture', 'recall', 'application', 'own'], defaultKind: 'own',
    rules: [{ key: 'oneThought', weight: 'should', check: 'oneNew' }, { key: 'sermonLength', weight: 'should', check: 'maxWords', param: '750' }, { key: 'recallOnly', weight: 'must' }],
    units: [SERMON5],
    knowledge: ['term', 'idea', 'person', 'motif']
  }
};

/* -- Bauen in einer Sprache ------------------------------------------------------------------------------ */

const yes = (b: boolean | undefined) => (b === true ? 'yes' : undefined);

/** Nur gesetzte Werte — eine Vorlage in JSON ohne leere Felder. */
const clean = <T extends Record<string, unknown>>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

function knowledgeKind(key: string, say: (k: string) => string): Record<string, unknown> {
  const k = KINDS[key];
  return clean({
    ref: k.ref,
    name: say(`kinds.${key}.name`),
    label: k.label,
    tells: k.tells,
    fields: k.fields.map((f) => clean({
      key: f.key,
      label: say(`kinds.${key}.fields.${f.key}.label`),
      type: f.type,
      role: f.role,
      multi: f.multi,
      to: f.to === undefined ? undefined : [...f.to],
      locator: f.locator,
      structure: f.structure,
      prerequisite: f.prerequisite,
      inverse: f.inverse === true ? say(`kinds.${key}.fields.${f.key}.inverse`) : undefined,
      symmetric: f.symmetric,
      says: say(`kinds.${key}.fields.${f.key}.says`)
    }))
  });
}

/** Die Vorlage `key` als Dokument in der Sprache `lang` (pl / de / en; sonst englisch). */
export function readyDoc(key: ReadyKey, lang: string): WorkTemplateDoc {
  const l: Lang = isLang(lang) ? lang : 'en';
  const say = (k: string) => tIn(l, `${K}.${k}`);
  const def = READY[key];
  /* Nur die Arten, die es in dieser Vorlage gibt — Verweise auf fehlende fallen weg (sonst warnt der Import). */
  const kinds = def.knowledge.map((k) => knowledgeKind(k, say));
  const present = new Set(def.knowledge.map((k) => KINDS[k].ref));
  for (const kind of kinds) {
    kind.fields = (kind.fields as Record<string, unknown>[]).map((f) => (Array.isArray(f.to)
      ? clean({ ...f, to: (f.to as string[]).filter((x) => !x.startsWith('@') || present.has(x)) })
      : f)).filter((f) => !Array.isArray(f.to) || (f.to as string[]).length > 0);
  }
  return {
    format: WORK_TEMPLATE_FORMAT,
    version: WORK_TEMPLATE_VERSION,
    key,
    name: say(`templates.${key}.name`),
    says: say(`templates.${key}.says`),
    lang: l,
    projectType: def.projectType,
    latexClass: def.latexClass,
    ...(def.citationStyle === undefined ? {} : { citationStyle: def.citationStyle }),
    levels: def.levels.map((v) => ({ name: say(`levels.${v.name}`), latex: v.latex })),
    ...(def.roles === undefined ? {} : { roles: def.roles.map((r) => ({ value: r.value, label: say(`roles.${r.value}`), brings: r.brings })) }),
    ...(def.start === undefined ? {} : { start: def.start.map((s) => clean({ title: say(`start.${s.title}`), role: s.role, minutes: s.minutes, words: s.words })) }),
    passageKinds: def.passageKinds.map((k) => {
      const p = PASSAGE_KINDS[k];
      return clean({
        key: k, name: say(`passages.${k}.name`), says: say(`passages.${k}.says`), color: p.color, mark: p.mark, draft: yes(p.draft),
        source: p.source, sourcePlace: yes(p.sourcePlace), sourceFullText: yes(p.sourceFullText), part: p.part, partEarlier: yes(p.partEarlier),
        entry: p.entry, entryEarlier: yes(p.entryEarlier), maxRefs: p.maxRefs, forbid: p.forbid
      });
    }),
    defaultKind: def.defaultKind,
    rules: def.rules.map((r) => clean({ rule: say(`rules.${r.key}.rule`), why: say(`rules.${r.key}.why`), weight: r.weight, check: r.check, param: r.param })),
    ...(def.units === undefined ? {} : {
      unitTemplates: def.units.map((u) => clean({
        name: say(`units.${u.key}.name`), description: say(`units.${u.key}.description`), role: u.role, targetWords: u.targetWords, targetMinutes: u.targetMinutes,
        parts: u.parts.map((p) => clean({ id: p.id, title: say(`units.${u.key}.parts.${p.id}`), kind: p.kind, words: p.words, minutes: p.minutes }))
      }))
    }),
    knowledge: { name: say(`templates.${key}.knowledge`), kinds, purpose: 'work' }
  };
}

/** Die fertigen Vorlagen — Name und Beschreibung in der Sprache der App, das Dokument in der Sprache des Werks. */
export function buildReadyTemplates(appLang: () => Lang): readonly ReadyTemplate[] {
  return READY_KEYS.map((key) => ({
    key,
    get name() { return tIn(appLang(), `${K}.templates.${key}.name`); },
    get says() { return tIn(appLang(), `${K}.templates.${key}.says`); },
    doc: (lang: string) => readyDoc(key, lang)
  }));
}
