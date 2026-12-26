/**
 * 2026-10-25 — WAS EIN IMPORT ÄNDERT, EINZELN: jede Änderung an etwas, das es schon gibt (ein Feld eines
 * Eintrags, ein Teil eines Dokuments, ein Rodzaj), und jedes Neue — und was der Besitzer davon annimmt.
 * Ein Dokument kommt von der eigenen KI oder ist von Hand geschrieben: was an Bestehendem geändert würde,
 * gilt erst, wenn es angenommen ist; der vorgeschlagene Wert lässt sich vorher ändern („die Änderung
 * ändern"). Neues ist vorgeschlagen angenommen und lässt sich abwählen.
 *
 * <code>
 *   changesOf(lib, plan)             die Liste der Änderungen eines Plans
 *   defaultDecisions(changes)        2026-12-26 — new on, plain changes on, what has to be looked at undecided (`open`)
 *   settled(changes, decisions)      2026-12-25 — whatever was not chosen by hand follows its default (texts counted again)
 *   decidedPlan(lib, plan, …)        der Plan mit nur dem Angenommenen (und den geänderten Werten) — und was ihn blockiert
 *   importSession(lib, doc, media?, pointing?) EIN Plan je Dokument und Stand: Vorschau, Durchsicht und Speichern sehen dieselben Kennungen
 *   changeSummary(changes)           in Worten: wie viel neu ist und wie viel sich ändert
 * </code>
 *
 * 2026-11-03 — LÖSCHUNGEN (`"remove": true`): jede einzeln (`x:<id>`), mit ihrem Namen und dem, was einen Verweis darauf
 * verliert; vorgeschlagen angenommen (das Dokument verlangt sie ausdrücklich), abwählbar. Nichts geht still.
 * 2026-12-25 (package 2) — with `pointing` (the UI's count of texts, joint 2) every removal says „17 texts point here", and one that
 * only the whole world asks for starts unticked (`kept`). Without it (the service's check) everything is as before.
 *
 * 2026-12-26 (documentation/COGITA-ORDER.md, C3) — TWO KINDS OF CHANGE instead of "everything off, then accept all": a plain change (a
 * corrected text, something added) is on; what takes something away or turns it (`importPage/changeFacts.ts`, `importSteps.ts` `weightOf`)
 * is neither on nor off until the owner chose. Every change carries what the weight is read from (`lost`, `turns`, `remove`).
 *
 * Nichts davon speichert; `applyImport` schreibt den entschiedenen Plan, in einem Zug.
 */

import { blockPlain, blocksIn, type CommentBlock } from '../library/blocks';
import { DOC_KINDS, DOC_LABEL, isBaseKind, kindDefs, kindDoc, type DocKind } from './kinds';
import { choicesOf } from './questionTypes';
import { feedbackTitle } from './feedbackImport';
import { importIds, importProblems, planImport, removalEffects, withRemovals, type ImportPlan } from './json';
import { t } from '../core/i18n';
import { fieldsOf, fieldText, labelOf, type Entity, type FieldDef, type KindDef, type Lookup } from './schema';
import type { CogitaLibrary } from './store';
import { textsHeld } from '../pages/motion/text/textSources';
import type { LayerMedia } from './layers/layerChecks';
import { emptySays } from '../library/libraryStore';
import { answerDiffers, answerTurns, differing, docNeeds, hasParts, lostFrom, lostSteps, needsTurn, tiedField, wholeTurns, type ListWords, type PartWords } from './importPage/changeFacts';
import { weightOf } from './importPage/importSteps';

/** Was geändert wird: ein Eintrag (ein Feld, seine Rodzaje), ein Dokument (ein Schlüssel), ein Rodzaj (als Ganzes). */
export interface ImportChange {
  /** Fest je Änderung: `e:<id>`, `e:<id>:<feld>`, `e:<id>:#kinds`, `d:<id>`, `d:<id>:<schlüssel>`, `k:<id>`. */
  readonly id: string;
  readonly target: 'entity' | 'doc' | 'kind';
  readonly targetId: string;
  /** Etwas Neues (als Ganzes anzunehmen oder nicht). */
  readonly isNew: boolean;
  /** Wie der Eintrag (das Dokument, der Rodzaj) heisst. */
  readonly title: string;
  /** Das Feld (der Schlüssel) — bei Neuem und bei einem Rodzaj leer. */
  readonly field?: string;
  readonly fieldLabel?: string;
  /** Vorher und nachher in Worten (für die Liste). */
  readonly beforeText: string;
  readonly afterText: string;
  /** Der vorgeschlagene Wert (`undefined`: das Feld wird entfernt). */
  readonly after?: unknown;
  /** Wie sich der vorgeschlagene Wert ändern lässt: als Text, als Absätze, als JSON — oder gar nicht. */
  readonly edit: 'text' | 'number' | 'blocks' | 'json' | null;
  /** 2026-11-03 — eine Löschung (`x:<id>`): `afterText` sagt, wer seinen Verweis darauf verliert. */
  readonly remove?: true;
  /**
   * 2026-11-04 (Prompt 9) — die Änderung füllt nur, was leer war (überschreibt nichts): vorgeschlagen angenommen. Vorher
   * fiel so ein neues Feld eines bestehenden Ablaufs ("review") still weg, wenn niemand „Przyjmij wszystkie" drückte.
   */
  readonly fills?: true;
  /**
   * 2026-11-22 (I6) — eine Uwaga, die das Dokument ausdrücklich erledigt (`"feedback": [{id, state, note}]`, `feedbackImport.ts`):
   * vorgeschlagen angenommen, wie eine Löschung — das Dokument verlangt es, und es ändert keinen Inhalt.
   */
  readonly resolves?: true;
  /** 2026-12-25 (package 2) — a removal: how many texts of the Scriptorium point at it (`ImportRemoval.texts`). */
  readonly texts?: number;
  /**
   * 2026-12-25 (package 2) — a removal only the whole world asks for, and texts point at it: it starts UNTICKED (it stays), and the
   * owner may still tick it. An explicit `"remove": true` starts ticked as before, with its count.
   */
  readonly kept?: true;
  /** 2026-12-26 — a removal the file never names: the whole world it brings no longer contains this. */
  readonly world?: true;
  /** 2026-12-26 — a list that gets shorter: the members that are no longer in it, by name (a flow: its steps). */
  readonly lost?: readonly string[];
  /** 2026-12-26 — what this change turns: the right answer of a question, what comes before, a view or the settings as a whole. */
  readonly turns?: 'answer' | 'needs' | 'whole';
  /** 2026-12-26 — fields of one question that only make sense together (`tiedField`): taken over or left out as one. */
  readonly tied?: true;
}

export interface Decisions {
  readonly accepted: ReadonlySet<string>;
  /** Geänderte Vorschläge: der Text (für `blocks`: Absätze, getrennt durch eine Leerzeile; für `json`: JSON). */
  readonly edited: ReadonlyMap<string, string>;
  /**
   * 2026-12-25 (package 2) — what the owner ticked or unticked by hand. Everything else follows its default while the
   * texts are counted again (a library opened later: `settled`). Without it (`undefined`) `accepted` is taken as it is.
   */
  readonly chosen?: ReadonlySet<string>;
  /** 2026-12-26 — what has to be looked at and nobody decided yet: neither on nor off (absent: nothing). Nothing is taken over before it is empty. */
  readonly open?: ReadonlySet<string>;
}

/**
 * 2026-12-25 (package 2) — WHAT TEXTS POINT AT, as the UI gives it to a review (`cogita/importTexts.ts`; this file stays pure).
 * `stamp` changes whenever what was looked at changes (a library opened, a text changed): the plan is then made again.
 */
export interface ImportTexts {
  readonly stamp: string;
  readonly count: (ids: readonly string[]) => ReadonlyMap<string, number>;
}

/* -- Gleich oder nicht ------------------------------------------------------------------------- */

/** JSON mit geordneten Schlüsseln — `{value, locator}` und `{locator, value}` sind dasselbe. */
const canon = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`;
  if (typeof v === 'object' && v !== null) return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v) ?? 'null';
};
const same = (a: unknown, b: unknown): boolean => canon(a) === canon(b);
/**
 * 2026-11-03 — WIE EIN WERT GESPEICHERT DASTEHT (`cleanData`): leerer Text, leere Liste und `null` fallen weg, Text
 * ohne Leerraum am Ende. Ohne das zeigte jeder zweite Import eines Widok zwei Änderungen, die keine sind („query": "",
 * „columns": [] — der Speicher legt sie nie ab) — beim Besitzer „Zmiany (12)" statt 10.
 */
const stored = (v: unknown, emptyToo = false): unknown => {
  if (v === null || v === undefined) return undefined;
  if (typeof v === 'string') { const t = v.replace(/\s+$/, ''); return t === '' ? undefined : t; }
  if (Array.isArray(v) && v.length === 0 && !emptyToo) return undefined;
  return v;
};
const sameStored = (a: unknown, b: unknown, emptyToo = false): boolean => same(stored(a, emptyToo), stored(b, emptyToo));
const plainKeys = (data: Readonly<Record<string, unknown>>): string[] => Object.keys(data).filter((k) => !k.startsWith('_'));

/* -- In Worten ------------------------------------------------------------------------------------ */

const clip = (text: string, n = 600) => (text.length > n ? `${text.slice(0, n - 1).trimEnd()}…` : text);

/** Ein Wert eines Feldes in Worten: Absätze ganz, Verweise mit ihren Namen und Stellen, sonst wie im Eintrag. */
function valueWords(field: FieldDef | undefined, value: unknown, look: Lookup): string {
  if (value === undefined) return '—';
  if (field?.type === 'blocks') {
    const label = (ref: string, locator: string) => { const t = look.entity(ref); return [t === undefined ? ref : labelOf(t, look), locator].filter(Boolean).join(', '); };
    return clip(blocksIn(value).map((b: CommentBlock) => blockPlain(b, label)).filter(Boolean).join('\n')) || '—';
  }
  if (field !== undefined) {
    const text = fieldText({ id: '', kinds: [], data: { [field.key]: value } }, field, look);
    if (text !== '') return clip(text);
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return clip(String(value));
  return clip(JSON.stringify(value));
}

/** Wie ein vorgeschlagener Wert zu ändern ist. */
function editOf(field: FieldDef | undefined, value: unknown): ImportChange['edit'] {
  if (value === undefined) return null;
  if (field?.type === 'blocks') return blocksIn(value).every((b) => b.type === 'paragraph') ? 'blocks' : 'json';
  if (typeof value === 'number') return 'number';
  if (typeof value === 'string' && field?.type !== 'ref' && field?.type !== 'choice') return 'text';
  return 'json';
}

/** Der Text, mit dem das Ändern eines Vorschlags beginnt. */
export function editText(change: ImportChange): string {
  const v = change.after;
  if (change.edit === 'blocks') return blocksIn(v).map((b) => (b.type === 'paragraph' ? b.text : '')).join('\n\n');
  if (change.edit === 'text') return typeof v === 'string' ? v : '';
  if (change.edit === 'number') return typeof v === 'number' ? String(v) : '';
  return JSON.stringify(v, null, 2) ?? '';
}

/** Aus dem geänderten Text der Wert — oder ein Fehler, wenn er sich nicht lesen lässt. */
export function editedValue(change: ImportChange, text: string): { value: unknown } | { error: string } {
  if (change.edit === 'blocks') {
    const paragraphs = text.split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);
    return { value: paragraphs.map((t) => ({ type: 'paragraph', text: t })) };
  }
  if (change.edit === 'text') return { value: text };
  if (change.edit === 'number') {
    const n = Number(text.replace(',', '.'));
    return Number.isFinite(n) ? { value: n } : { error: t('cogitaData.review.notNumber') };
  }
  try { return { value: JSON.parse(text) as unknown }; } catch { return { error: t('cogitaData.review.notJson') }; }
}

/** Die Dokumente der Baza nach Kennung — einmal gesucht statt je Dokument des Plans (bei einer ganzen Welt sind es Tausende); die erste Art gewinnt. */
function docsOf(lib: CogitaLibrary): Map<string, { readonly id: string; readonly data: Readonly<Record<string, unknown>> }> {
  const out = new Map<string, { readonly id: string; readonly data: Readonly<Record<string, unknown>> }>();
  for (const k of DOC_KINDS) for (const x of lib.docs(k)) if (!out.has(x.id)) out.set(x.id, x);
  return out;
}

/* -- Die Liste ----------------------------------------------------------------------------------- */

/** Wie die geplanten Einträge und Rodzaje gelesen werden — die neue Fassung vor der alten. */
function plannedLook(lib: CogitaLibrary, plan: ImportPlan): Lookup {
  const entities = new Map(plan.entities.map((e) => [e.id, { id: e.id, kinds: e.kinds, data: e.data } as Entity]));
  const kinds = new Map(plan.kinds.map((k) => [k.id, k.def]));
  return { kind: (id) => kinds.get(id) ?? lib.kind(id), entity: (id) => entities.get(id) ?? lib.entity(id) };
}

/** Die Schlüssel eines Dokuments mit eigener Bezeichnung (`cogitaData.review.docKey.<schlüssel>`); die übrigen stehen als Schlüssel da. */
const DOC_KEYS: ReadonlySet<string> = new Set(['name', 'steps', 'mode', 'outline', 'columns', 'group', 'matrix', 'sort', 'graph', 'kinds', 'direction', 'says', 'keys',
  'paste', 'order', 'work', 'locator', 'entry', 'view', 'note', 'query', 'list', 'rule',
  /* 2026-12-26 — the settings of a base */
  'handle', 'worlds', 'groups', 'mapHints', 'ranks', 'helpers', 'figures', 'description', 'audience', 'implied',
  'purpose', 'levelsSetup', 'language', 'sources', 'dependencies', 'tags', 'motivation', 'dailyGoal', 'rewards', 'offline', 'joinPage']);
const docKeyLabel = (key: string): string => (DOC_KEYS.has(key) ? t(`cogitaData.review.docKey.${key}`) : key);

/** 2026-12-26 — the fields a kind loses, by name, and whether one of its fields turns what comes before. */
function kindFacts(before: KindDef, after: KindDef): Pick<ImportChange, 'lost' | 'turns'> {
  const now = new Map(after.fields.map((f) => [f.key, f]));
  const lost = before.fields.filter((f) => !now.has(f.key)).map((f) => f.label);
  const turned = before.fields.some((f) => needsTurn(f) && now.has(f.key) && now.get(f.key)!.prerequisite !== f.prerequisite);
  return { ...(lost.length === 0 ? {} : { lost }), ...(turned ? { turns: 'needs' as const } : {}) };
}

/** Was an einem Rodzaj anders wird — in einer Zeile. */
function kindChange(before: KindDef, after: KindDef): string {
  const out: string[] = [];
  if (before.name !== after.name) out.push(t('cogitaData.review.kindName', { from: before.name, to: after.name }));
  if (before.label !== after.label) out.push(t('cogitaData.review.kindLabel', { from: before.label, to: after.label }));
  const old = new Map(before.fields.map((f) => [f.key, f]));
  const added = after.fields.filter((f) => !old.has(f.key)).map((f) => f.label);
  const changed = after.fields.filter((f) => old.has(f.key) && !same(kindDoc({ ...before, fields: [old.get(f.key)!] }).fields, kindDoc({ ...after, fields: [f] }).fields)).map((f) => f.label);
  if (added.length > 0) out.push(t('cogitaData.review.newFields', { fields: added.join(', ') }));
  if (changed.length > 0) out.push(t('cogitaData.review.changedFields', { fields: changed.join(', ') }));
  if (before.fields.map((f) => f.key).join() !== after.fields.map((f) => f.key).join() && added.length === 0) out.push(t('cogitaData.review.fieldOrder'));
  if (before.tells !== after.tells) out.push(t('cogitaData.review.kindTells', { from: before.tells ?? '—', to: after.tells ?? '—' }));
  if (before.system !== after.system) out.push(t('cogitaData.review.kindSystem'));
  if ((before.reading ?? '') !== (after.reading ?? '')) out.push(after.reading === undefined ? t('cogitaData.review.readingRemoved') : t('cogitaData.review.readingChanged'));
  return out.join('; ');
}

/** DIE ÄNDERUNGEN EINES PLANS, in der Reihenfolge: Rodzaje, Einträge, Dokumente; Neues zuerst je Gruppe. */
export function changesOf(lib: CogitaLibrary, plan: ImportPlan): ImportChange[] {
  const look = plannedLook(lib, plan);
  const out: ImportChange[] = [];
  let docsHere: ReturnType<typeof docsOf> | null = null;
  const docsById = () => (docsHere ??= docsOf(lib));

  for (const k of plan.kinds) {
    if (k.isNew) { out.push({ id: `k:${k.id}`, target: 'kind', targetId: k.id, isNew: true, title: t('cogitaData.import.kindTitle', { name: k.def.name }), beforeText: '', afterText: k.def.fields.map((f) => f.label).join(', '), edit: null }); continue; }
    const before = lib.kind(k.id);
    /* 2026-12-26 — a ready-made kind keeps its own shape, and its choices speak the language of the app: compared as it will be read (a file in another language would change it for ever). */
    const after = isBaseKind(k.id) ? kindDefs([{ id: k.id, kind: 'kind', data: kindDoc(k.def) }]).find((d) => d.id === k.id) ?? k.def : k.def;
    if (before === undefined || same(kindDoc(before), kindDoc(after))) continue;
    out.push({ id: `k:${k.id}`, target: 'kind', targetId: k.id, isNew: false, title: t('cogitaData.import.kindTitle', { name: before.name }), beforeText: '', afterText: kindChange(before, after), edit: null, ...kindFacts(before, after) });
  }

  /* 2026-12-26 — the names of what a list no longer names: entries, else documents of this base. */
  let docNames: ReadonlyMap<string, string> | null = null;
  const words: PartWords = {
    steps: (count) => t('cogitaImport.row.steps', { count }), newSteps: (names) => t('cogitaImport.row.newSteps', { names }), otherSteps: (names) => t('cogitaImport.row.otherSteps', { names }),
    otherOrder: () => t('cogitaImport.row.otherOrder'), parts: (count) => t('cogitaImport.row.parts', { count }), more: (count) => t('cogitaImport.row.lostMore', { count }),
    nameOf: (id) => {
      const e = look.entity(id);
      if (e !== undefined) return labelOf(e, look);
      docNames ??= new Map([...docsById()].flatMap(([key, d]) => (typeof d.data.name === 'string' && d.data.name !== '' ? [[key, d.data.name] as const] : [])));
      return docNames.get(id) ?? lib.kind(id)?.name;
    }
  };

  for (const e of plan.entities) {
    const planned: Entity = { id: e.id, kinds: e.kinds, data: e.data };
    /* 2026-12-26 — the title and the fields are worked out only where something changed (a whole world over itself: 10 000 entries, 3 s). */
    let named: string | null = null;
    const titleOf = () => (named ??= labelOf(planned, look) || e.id);
    if (e.isNew) { const title = titleOf(); out.push({ id: `e:${e.id}`, target: 'entity', targetId: e.id, isNew: true, title, beforeText: '', afterText: e.kinds.map((k) => look.kind(k)?.name ?? k).join(', '), edit: null }); continue; }
    const before = lib.entity(e.id);
    if (before === undefined) continue;
    let known: Map<string, FieldDef> | null = null;
    const fieldOf = (key: string) => (known ??= new Map([...fieldsOf(before, look), ...fieldsOf(planned, look)].map((f) => [f.key, f]))).get(key);
    const question = before.kinds.includes('question') && e.kinds.includes('question');
    let differs: boolean | null = null;
    const mine: ImportChange[] = [];
    const keys = [...new Set([...plainKeys(before.data), ...plainKeys(e.data)])];
    for (const key of keys) {
      const was = before.data[key];
      const now = e.data[key];
      /* 2026-12-26 — „keine ist richtig" (`"correct": []`) ist etwas anderes als „nicht gesagt". */
      const saysBefore = emptySays(undefined, key, before.data);
      const saysNow = emptySays(undefined, key, e.data);
      if (same(stored(was, saysBefore), stored(now, saysNow))) continue;
      /* 2026-12-26 — "correct" names the options by their place: said in the words of those options ("0" tells nobody anything). */
      const right = (data: Readonly<Record<string, unknown>>): string => { const { options, correct } = choicesOf(data); return correct.map((n) => options[n]).join(', '); };
      const marks = question && key === 'correct';
      const say = (v: unknown, says: boolean) => (says && Array.isArray(v) && v.length === 0 ? t('cogitaLearn.choice.none') : (marks ? right(v === was ? before.data : e.data) : '') || valueWords(field, v, look));
      const field = fieldOf(key);
      /* 2026-12-26 — what is written as code (a drawing, the values of a generator): the parts in which the two differ, in words. */
      const code = (v: unknown, text: string) => hasParts(v) && /^[[{]/.test(text);
      const lost = lostFrom(was, now, field, words);
      const turns = question && answerTurns(key, before.data, e.data, differs ??= answerDiffers(before.data, e.data)) ? 'answer' as const : needsTurn(field) ? 'needs' as const : undefined;
      mine.push({
        id: `e:${e.id}:${key}`, target: 'entity', targetId: e.id, isNew: false, title: titleOf(), field: key, fieldLabel: field?.label ?? key, ...(stored(was, saysBefore) === undefined && now !== undefined ? { fills: true as const } : {}),
        ...(() => {
          const beforeText = say(was, saysBefore), afterText = now === undefined ? t('cogitaData.review.fieldRemoved') : say(now, saysNow);
          if (was === undefined || now === undefined || (!code(was, beforeText) && !code(now, afterText))) return { beforeText, afterText };
          const [a, b] = differing(was, now, words);
          return { beforeText: a, afterText: b };
        })(),
        ...(now === undefined ? {} : { after: now }), edit: editOf(field, now), ...(lost.length === 0 ? {} : { lost }), ...(turns === undefined ? {} : { turns })
      });
    }
    /* 2026-12-26 — the marks count the options, a sentence stands at the place of its option: these fields go together, also in their weight. */
    const together = question ? mine.filter((c) => tiedField(e.data.form, c.field ?? '') || tiedField(before.data.form, c.field ?? '')) : [];
    const turned = together.some((c) => c.turns === 'answer');
    out.push(...(together.length < 2 ? mine : mine.map((c) => (together.includes(c) ? { ...c, tied: true as const, ...(turned ? { turns: 'answer' as const } : {}) } : c))));
    if (!same(before.kinds, e.kinds)) {
      const name = (ids: readonly string[]) => ids.map((k) => look.kind(k)?.name ?? k).join(', ');
      const lost = before.kinds.filter((k) => !e.kinds.includes(k)).map((k) => look.kind(k)?.name ?? k);
      out.push({ id: `e:${e.id}:#kinds`, target: 'entity', targetId: e.id, isNew: false, title: titleOf(), field: '#kinds', fieldLabel: t('cogitaData.review.kinds'), beforeText: name(before.kinds), afterText: name(e.kinds), after: e.kinds, edit: null, ...(lost.length === 0 ? {} : { lost }) });
    }
  }

  /* 2026-11-03 — die Löschungen, jede mit dem, was seinen Verweis darauf verliert (auf dem Stand nach dem Import). */
  const removals = plan.removals ?? [];
  if (removals.length > 0) {
    const fx = removalEffects(lib, plan, new Set(removals.map((r) => r.id)));
    for (const r of removals) {
      const who = fx.unlinked.get(r.id) ?? [];
      /* 2026-12-26 — a path leads over it: the deletion cannot be saved like this, said here already and not only once Delete is chosen. */
      const stops = fx.blockers.get(r.id) ?? [];
      const listed = (names: readonly string[]) => (names.length > 8 ? t('cogitaData.import.listedMore', { list: names.slice(0, 8).join(', '), count: names.length - 8 }) : names.join(', '));
      /* 2026-12-25 (package 2) — texts are a reason of their own: „17 texts point here" (and „nothing points to it" only when nothing does). */
      const texts = r.texts ?? 0;
      const inBase = [stops.length > 0 ? t('cogitaData.review.blockedBy', { list: listed(stops) }) : '', who.length > 0 ? t('cogitaData.review.unlinkedFrom', { list: listed(who) }) : ''].filter(Boolean).join(' · ') || (texts > 0 ? '' : t('cogitaData.review.nothingPoints'));
      out.push({
        id: `x:${r.id}`, target: r.target, targetId: r.id, isNew: false, remove: true, title: r.title, beforeText: '',
        afterText: [inBase, texts > 0 ? t('cogitaData.review.textsHere', { count: texts }) : ''].filter(Boolean).join(' · '), edit: null,
        ...(texts > 0 ? { texts } : {}), ...(texts > 0 && r.world === true ? { kept: true as const } : {}), ...(r.world === true ? { world: true as const } : {})
      });
    }
  }

  for (const d of plan.docs) {
    const title = d.kind === 'feedback' ? feedbackTitle(d.data) : typeof d.data.name === 'string' && d.data.name !== '' ? t('cogitaData.import.docTitle', { doc: DOC_LABEL[d.kind], name: d.data.name }) : DOC_LABEL[d.kind];
    if (d.isNew) { out.push({ id: `d:${d.id}`, target: 'doc', targetId: d.id, isNew: true, title, beforeText: '', afterText: '', edit: null }); continue; }
    const before = docsById().get(d.id);
    if (before === undefined) continue;
    for (const key of [...new Set([...plainKeys(before.data), ...plainKeys(d.data)])]) {
      const was = before.data[key];
      const now = d.data[key];
      if (sameStored(was, now, emptySays(d.kind, key))) continue;
      const say = (v: unknown) => (v === undefined ? '—' : typeof v === 'string' || typeof v === 'number' ? clip(String(v)) : Array.isArray(v) && !hasParts(v) ? clip(v.map((x) => (typeof x === 'string' ? words.nameOf(x) ?? x : JSON.stringify(x))).join(', ')) : clip(JSON.stringify(v), 300));
      /* 2026-12-26 — only the parts in which they differ, in words (code cut off after 300 signs showed nothing of a path). */
      const [beforeText, afterText] = was !== undefined && now !== undefined && (hasParts(was) || hasParts(now)) ? differing(was, now, words) : [say(was), now === undefined ? t('cogitaData.review.removed') : say(now)];
      out.push({
        id: `d:${d.id}:${key}`, target: 'doc', targetId: d.id, isNew: false, title, field: key, fieldLabel: docKeyLabel(key), ...(stored(was) === undefined && now !== undefined ? { fills: true as const } : {}),
        ...(d.kind === 'feedback' ? { resolves: true as const } : {}),
        beforeText, afterText, ...(now === undefined ? {} : { after: now }),
        edit: now === undefined ? null : typeof now === 'string' ? 'text' : 'json', ...docFacts(d.kind, key, was, now, words)
      });
    }
  }
  return out;
}

/** 2026-12-26 — what a change of a document takes away or turns: a flow that loses steps, a view or the settings said differently, a list. */
function docFacts(kind: DocKind, key: string, was: unknown, now: unknown, words: ListWords): Pick<ImportChange, 'lost' | 'turns'> {
  const steps = kind === 'flow' && key === 'graph' ? lostSteps(was, now, words) : [];
  if (steps.length > 0) return { lost: steps, turns: 'whole' };
  const lost = lostFrom(was, now, undefined, words);
  return { ...(lost.length === 0 ? {} : { lost }), ...(docNeeds(kind, key) ? { turns: 'needs' as const } : wholeTurns(kind, key, was, now) ? { turns: 'whole' as const } : {}) };
}

/**
 * 2026-12-26 — PROPOSED (`weightOf`): everything new is on, every plain change is on; what has to be looked at is neither on nor off and
 * stands in `open` until the owner chose. A removal of the whole world that texts point at (`kept`) starts off and waits for nobody.
 */
export function defaultDecisions(changes: readonly ImportChange[]): Decisions {
  const accepted = new Set<string>();
  const open = new Set<string>();
  for (const c of changes) {
    const { weight, why } = weightOf(c);
    if (weight === 'plain') accepted.add(c.id);
    else if (why !== 'kept') open.add(c.id);
  }
  return { accepted, edited: new Map(), chosen: new Set(), open };
}

/**
 * 2026-12-25 (package 2) — THE DECISIONS, SETTLED AGAINST THE CHANGES AS THEY ARE NOW: whatever the owner did not choose by hand
 * (`chosen`) follows its default — so when a library is opened and texts are counted again, what they point at goes off by itself, and
 * what the owner chose stays chosen. 2026-12-26: for every change, and what is still `open` with it. `null`: the defaults. Decisions
 * without `chosen` (the service, which takes everything) stay as they are.
 */
export function settled(changes: readonly ImportChange[], decisions: Decisions | null): Decisions {
  if (decisions !== null && decisions.chosen === undefined) return decisions;
  const base = defaultDecisions(changes);
  const chosen = decisions?.chosen;
  if (decisions === null || chosen === undefined) return base;
  const accepted = new Set<string>();
  const open = new Set<string>();
  for (const c of changes) {
    if ((chosen.has(c.id) ? decisions : base).accepted.has(c.id)) accepted.add(c.id);
    if (!chosen.has(c.id) && base.open?.has(c.id) === true) open.add(c.id);
  }
  return { ...decisions, accepted, open };
}

/* -- Der entschiedene Plan ------------------------------------------------------------------------- */

/**
 * DER PLAN MIT NUR DEM ANGENOMMENEN: Neues, das angenommen ist; an Bestehendem nur die angenommenen Felder, mit dem
 * geänderten Wert, wo der Besitzer ihn geändert hat; ein Bestehendes ohne angenommene Änderung wird nicht gespeichert.
 * `invalid`: Änderungen, deren geänderter Wert sich nicht lesen lässt (sie bleiben aus).
 *
 * 2026-11-03 — `blocked`: was diesen Plan am Speichern hindert (`importProblems`), je Element und Feld. Abgelehntes
 * Neues fällt nicht mehr STILL aus dem heraus, was darauf zeigt (vorher verlor so ein Etap sein Obszar, und ein
 * Rodzaj zeigte auf einen, den es nie gab): zeigt Angenommenes darauf, sagt der Plan es und speichert nichts.
 * `kept`: Verweise ins Leere, die schon vorher gespeichert waren und bleiben — ein Hinweis, kein Halt.
 */
export function decidedPlan(lib: CogitaLibrary, plan: ImportPlan, changes: readonly ImportChange[], decisions: Decisions, media?: LayerMedia): { plan: ImportPlan; invalid: string[]; blocked: string[]; kept: string[] } {
  const ok = (id: string) => decisions.accepted.has(id);
  const invalid: string[] = [];
  const valueOf = (c: ImportChange): { value: unknown } | null => {
    const text = decisions.edited.get(c.id);
    if (text === undefined) return { value: c.after };
    const read = editedValue(c, text);
    if ('error' in read) { invalid.push(`${c.title} — ${c.fieldLabel ?? ''}: ${read.error}`); return null; }
    return read;
  };
  const byTarget = new Map<string, ImportChange[]>();
  for (const c of changes) if (!c.isNew && c.remove !== true) byTarget.set(c.targetId, [...(byTarget.get(c.targetId) ?? []), c]);

  /* Was als Neues abgelehnt ist, mit seinem Namen — darauf darf nichts Angenommenes zeigen (`importProblems`). */
  const kindName = (id: string, fallback: string) => plan.kinds.find((k) => k.id === id)?.def.name ?? fallback;
  const unsaved = new Map(changes.filter((c) => c.isNew && !ok(c.id)).map((c) => [c.targetId,
    c.target === 'entity' ? t('cogitaData.review.unsavedEntry', { title: c.title }) : c.target === 'kind' ? t('cogitaData.review.unsavedKind', { name: kindName(c.targetId, c.title) }) : c.title]));

  /* Ein Rodzaj, dessen Änderung nicht angenommen ist, der aber seinen bleibenden Namen bekommt (`_ref`), wird in seiner alten Gestalt gespeichert — das ist Buchhaltung, kein Inhalt. */
  const kinds: ImportPlan['kinds'] = plan.kinds.flatMap((k) => {
    if (ok(`k:${k.id}`)) return [k];
    const before = lib.kind(k.id);
    if (!k.isNew && k.marks !== undefined && before !== undefined) return [{ ...k, def: before }];
    return [];
  });

  const entities: ImportPlan['entities'] = [];
  for (const e of plan.entities) {
    if (e.isNew) {
      if (ok(`e:${e.id}`)) entities.push(e);
      continue;
    }
    const before = lib.entity(e.id);
    if (before === undefined) continue;
    const mine = (byTarget.get(e.id) ?? []).filter((c) => ok(c.id));
    if (mine.length === 0) {
      /* Nur der bleibende Name kommt dazu (ein Eintrag, der ihn noch nicht trug): Buchhaltung, ohne Frage. */
      /* 2026-11-22 (A2) — ebenso der Teil (`_part`): sonst gehörte ein unveränderter Eintrag nie zu dem Teil, mit dem er kam. */
      const stored = lib.entry(e.id)?.data;
      const marks = Object.fromEntries((['_ref', '_part'] as const).flatMap((key) => {
        const stamp = e.marks?.[key];
        return typeof stamp === 'string' && stored?.[key] !== stamp ? [[key, stamp]] : [];
      }));
      if (Object.keys(marks).length > 0) entities.push({ ...e, kinds: [...before.kinds], data: { ...before.data }, marks });
      continue;
    }
    const data: Record<string, unknown> = { ...before.data };
    let kindsNow: readonly string[] = before.kinds;
    for (const c of mine) {
      if (c.field === '#kinds') { kindsNow = e.kinds; continue; }
      if (c.field === undefined) continue;
      if (c.after === undefined && !decisions.edited.has(c.id)) { delete data[c.field]; continue; }
      const v = valueOf(c);
      if (v !== null) data[c.field] = v.value;
    }
    entities.push({ ...e, kinds: [...kindsNow], data });
  }

  const docs: ImportPlan['docs'] = [];
  const docsById = docsOf(lib);
  for (const d of plan.docs) {
    if (d.isNew) { if (ok(`d:${d.id}`)) docs.push(d); continue; }
    const before = docsById.get(d.id);
    if (before === undefined) continue;
    const mine = (byTarget.get(d.id) ?? []).filter((c) => ok(c.id));
    if (mine.length === 0) {
      const stamps = Object.fromEntries((['_ref', '_part'] as const).flatMap((key) => (typeof d.data[key] === 'string' && before.data[key] !== d.data[key] ? [[key, d.data[key]]] : [])));
      if (Object.keys(stamps).length > 0) docs.push({ ...d, data: { ...before.data, ...stamps } });
      continue;
    }
    const data: Record<string, unknown> = { ...before.data };
    for (const c of mine) {
      if (c.field === undefined) continue;
      if (c.after === undefined && !decisions.edited.has(c.id)) { delete data[c.field]; continue; }
      const v = valueOf(c);
      if (v !== null) data[c.field] = v.value;
    }
    /* Der bleibende Name und sein Dokument kommen mit dem Import, auch wenn sonst nur ein Teil angenommen ist. */
    for (const key of ['_ref', '_refDoc', '_part']) if (d.data[key] !== undefined) data[key] = d.data[key];
    docs.push({ ...d, data });
  }

  const lines = [
    kinds.length === 0 ? '' : t('cogitaData.import.summaryKinds', { fresh: kinds.filter((k) => k.isNew).length, changed: kinds.filter((k) => !k.isNew).length }),
    entities.length === 0 ? '' : t('cogitaData.import.summaryEntries', { fresh: entities.filter((e) => e.isNew).length, changed: entities.filter((e) => !e.isNew).length }),
    ...DOC_KINDS.map((k) => {
      const n = docs.filter((d) => d.kind === k);
      return n.length === 0 ? '' : t('cogitaData.import.summaryDocs', { doc: DOC_LABEL[k], fresh: n.filter((d) => d.isNew).length, changed: n.filter((d) => !d.isNew).length });
    })
  ].filter(Boolean);
  const titles = new Map(changes.filter((c) => c.target === 'entity').map((c) => [c.targetId, c.title]));
  /* 2026-11-03 — nur die angenommenen Löschungen; was darauf zeigt, schreibt derselbe Zapis mit (`withRemovals`). */
  const removals = (plan.removals ?? []).filter((r) => ok(`x:${r.id}`));
  if (removals.length > 0) lines.push(t('cogitaData.import.summaryRemove', { count: removals.length }));
  const raw: ImportPlan = { kinds, entities, docs, lines: lines.length === 0 ? [t('cogitaData.review.nothingToSave')] : lines, warnings: plan.warnings, unsaved, titles, ...(removals.length === 0 ? {} : { removals }) };
  const withGone = withRemovals(lib, raw);
  const decided = withGone.plan;
  const { blocked, kept } = importProblems(lib, decided, media);
  return { plan: decided, invalid, blocked: [...withGone.blocked, ...blocked], kept };
}

/* -- Ein Dokument, ein Plan ----------------------------------------------------------------------- */

/** Ein Dokument in der Durchsicht: sein Plan (je Stand der Baza einmal gerechnet), seine Änderungen, das Entschiedene. */
export interface ImportSession {
  plan(): ImportPlan | { error: string };
  changes(): readonly ImportChange[];
  /** `null`: as proposed (new and plain changes on; what has to be looked at stays as it is). */
  decide(decisions: Decisions | null): ReturnType<typeof decidedPlan> | { error: string };
}

/**
 * 2026-11-03 — EIN PLAN FÜR VORSCHAU, DURCHSICHT UND SPEICHERN. Vorher plante jede für sich, mit neuen Kennungen für
 * alles Neue — die Annahmen der Durchsicht trafen beim Speichern nichts mehr. Hier gibt es den Plan einmal je Stand
 * der Baza, mit den Kennungen dieses Dokuments (`importIds`): ändert sich der Stand (ein Abgleich), wird neu geplant —
 * mit denselben Kennungen, und die Annahmen gelten weiter.
 */
export function importSession(lib: CogitaLibrary, doc: unknown, media?: () => LayerMedia | undefined, pointing?: () => ImportTexts | null): ImportSession {
  const ids = importIds(lib, doc);
  let at: { revision: number; texts: number; pointing: string; plan: ImportPlan | { error: string }; changes: readonly ImportChange[] } | null = null;
  const now = () => {
    /* 2026-12-25 (package 2) — what texts point at (the UI's, joint 2): counted again when a library opens (`stamp`). */
    const told = pointing?.() ?? null;
    const stamp = told?.stamp ?? '';
    /* 2026-12-21 — the texts of a text lab that came in the meantime let its solution be tried */
    if (at === null || at.revision !== lib.revision || at.texts !== textsHeld() || at.pointing !== stamp) {
      const plan = planImport(lib, doc, { ids, ...(told === null ? {} : { pointedBy: told.count }) });
      at = { revision: lib.revision, texts: textsHeld(), pointing: stamp, plan, changes: 'error' in plan ? [] : changesOf(lib, plan) };
    }
    return at;
  };
  return {
    plan: () => now().plan,
    changes: () => now().changes,
    decide: (decisions) => {
      const { plan, changes } = now();
      if ('error' in plan) return plan;
      return decidedPlan(lib, plan, changes, settled(changes, decisions), media?.());
    }
  };
}

/** Wie ein Element in der Zusammenfassung heisst (eine Mehrzahl: `cogitaData.review.target.<art>`). */
const targetWords = (target: ImportChange['target'], count: number): string => t(`cogitaData.review.target.${target}`, { count });

/**
 * 2026-11-03 — WAS DER IMPORT TUT, GEZÄHLT AN DEM, WAS SICH WIRKLICH ÄNDERT (nicht an dem, was das Dokument nennt):
 * dasselbe Dokument ein zweites Mal sagt „nic nowego, nic do zmiany".
 */
export function changeSummary(changes: readonly ImportChange[]): string[] {
  const fresh = changes.filter((c) => c.isNew);
  const edits = changes.filter((c) => !c.isNew && c.remove !== true);
  const gone = changes.filter((c) => c.remove === true);
  if (fresh.length === 0 && edits.length === 0 && gone.length === 0) return [t('cogitaData.review.nothingAtAll')];
  const words = (list: readonly ImportChange[]) => (['kind', 'entity', 'doc'] as const)
    .map((target) => { const n = new Set(list.filter((c) => c.target === target).map((c) => c.targetId)).size; return n === 0 ? '' : targetWords(target, n); })
    .filter(Boolean).join(', ');
  const touched = new Set(edits.map((c) => `${c.target}:${c.targetId}`)).size;
  return [
    fresh.length === 0 ? t('cogitaData.review.freshNone') : t('cogitaData.review.fresh', { count: fresh.length, words: words(fresh) }),
    edits.length === 0 ? t('cogitaData.review.editsNone') : t('cogitaData.review.edits', { count: edits.length, touched: t('cogitaData.review.touched', { count: touched }), words: words(edits) }),
    ...(gone.length === 0 ? [] : [t('cogitaData.review.gone', { count: gone.length, words: words(gone) })]),
    /* 2026-12-25 (package 2) — what texts point at stays unless ticked. */
    ...(gone.some((c) => c.kept === true) ? [t('cogitaData.review.goneKept', { count: gone.filter((c) => c.kept === true).length })] : [])
  ];
}
