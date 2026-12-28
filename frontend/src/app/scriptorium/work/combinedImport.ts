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
 * fragt `entryRef` nach jedem `@name`, das es selbst nicht kennt). Eine Vorschau, eine Liste.
 *
 * 2026-12-08 — BEIDE TEILE IMMER IM GLEICHEN STAND: gespeichert wird alles in EINER Transaktion (`workImport.ts` →
 * `saveTogether`); eine Marke ins Leere BLOCKIERT (`blocked`); was die eine Seite löscht, ändert die andere im selben Zapis
 * mit (`linkedImport.ts`: Marken, Verweise und Links des Werks; Verweise der Bazy auf gelöschte Knoten — `follows`). Auch ein
 * Dokument ohne `knowledge` geht hier durch: löscht es Knoten, ändern sich die verbundenen Bazy mit.
 */

import type { NamePlace } from '../../library/findName';
import { knowledgePlace } from '../../library/namePlaces';
import { COURSE_FORMAT, importProblems, planImport, withRemovals, type ImportPlan } from '../../cogita/json';
import { readSettings, type CogitaLibrary } from '../../cogita/store';
import { t } from '../../core/i18n';
import { isObject } from '../../core/jsonKit';
import { isUuid } from '../../library/library';
import type { ImportBase } from '../../library/libraryJson';
import { ids, itemsOf, str, type LibEntry } from '../../library/libraryKinds';
import { planScriptoriumImport, type ScriptoriumImportPlan } from '../scriptoriumJson';
import { passageLookOf } from '../sermons/passages/passageLook';
import type { PassageLook } from '../sermons/passages/passageCheck';
import { baseFollows, idSet, scriptoriumFollows } from './linkedImport';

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
  /** 2026-12-08 — was den Import verhindert (eine Marke ins Leere, eine Regel nur für einen gelöschten Eintrag): dann geht nichts. */
  readonly blocked?: readonly string[];
  /** 2026-12-08 — andere Bazy, die im selben Zapis mitgeändert werden (Einträge, die gelöschte Knoten nannten). */
  readonly follows?: readonly FollowBase[];
}

/** Was der Planer von aussen bekommt: die Linse (wie `scriptoriumFormat`) und die Bazy wiedzy, in die importiert werden kann. */
export interface CombinedContext {
  readonly kindRef?: (token: string) => string | null;
  readonly entryByName?: (name: string, kinds: readonly string[]) => string | null;
  readonly entryRef?: (token: string) => LibEntry | undefined;
  /** 2026-12-27 — the boards a passage may name (`sermons/passages/passageCheck.ts`). */
  readonly boards?: PassageLook;
  readonly bases?: () => readonly KnowledgeCandidate[];
  /** Die Prüfung ohne App (`importCheck`): die eine Baza ist das Ziel, was immer das Dokument nennt. */
  readonly onlyBase?: boolean;
  /** 2026-12-23 — the Scriptorium lies in a public area (quoted texts are refused). */
  readonly isPublic?: boolean;
  /** 2026-12-23 — entries with a publication: never removed by an import (`importFix.ts`). */
  readonly published?: (id: string) => boolean;
  /** 2026-12-23 — check_import against an empty state. */
  readonly emptyBase?: boolean;
  /** 2026-12-25 — the places a name may point to besides this Scriptorium (`library/findName.ts`); `complete`: see there. */
  readonly places?: () => readonly NamePlace[];
  readonly complete?: boolean;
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

/** 2026-12-08 — eine andere Baza, die das Werk mitändert (ein gelöschter Knoten, den ihre Einträge nennen). */
export interface FollowBase {
  readonly lib: CogitaLibrary;
  readonly name: string;
  readonly items: readonly { readonly id: string; readonly kinds: readonly string[]; readonly data: Record<string, unknown> }[];
}

/**
 * 2026-12-08 — WORAUF DIE MARKEN UND DIE VERWEISE DER ABSCHNITTE DES DOKUMENTS ZEIGEN: was es weder im Skryptorium, noch in
 * der Baza, noch im Abschnitt `knowledge` gibt, BLOCKIERT den Import (der Planer liesse die Marke sonst stillschweigend fallen —
 * und das Werk plante einen Begriff, den es nicht gibt).
 */
function dangling(rest: unknown, base: ImportBase, resolves: (token: string) => boolean): string[] {
  const list: unknown[] = Array.isArray(rest) ? rest : isObject(rest) && Array.isArray(rest.entries) ? rest.entries : [];
  const inDoc = new Set<string>();
  for (const raw of list) {
    if (!isObject(raw)) continue;
    for (const k of [raw.id, raw.key]) if (typeof k === 'string' && k.trim() !== '') inDoc.add(k.trim().replace(/^@/u, '').toLowerCase());
  }
  const known = (token: string): boolean => {
    const bare = token.trim().replace(/^@/u, '');
    if (bare === '' || bare.startsWith('@')) return true;
    if (inDoc.has(bare.toLowerCase())) return true;
    if (isUuid(bare)) return base.get(bare) !== undefined || resolves(bare);
    return base.byKey(bare.toLowerCase()) !== undefined || resolves(token);
  };
  const out: string[] = [];
  for (const raw of list) {
    if (!isObject(raw) || raw.kind !== 'node' || raw.remove === true || !isObject(raw.data)) continue;
    const title = str(raw.data, 'title') || (typeof raw.key === 'string' ? raw.key : '');
    for (const m of Array.isArray(raw.data.marks) ? raw.data.marks : []) {
      if (isObject(m) && typeof m.entry === 'string' && !known(m.entry)) out.push(t('workLinked.markDangling', { node: title, entry: m.entry }));
    }
    for (const p of Array.isArray(raw.data.passages) ? raw.data.passages : []) {
      if (!isObject(p) || p.remove === true || !Array.isArray(p.refs)) continue;
      for (const r of p.refs) if (isObject(r) && r.to === 'entry' && typeof r.target === 'string' && !known(r.target)) out.push(t('workLinked.passageDangling', { node: title, entry: r.target }));
    }
  }
  return out;
}

/** Die Einträge des Skryptorium, wie sie nach dem Plan stehen: Entwürfe an der Stelle der gespeicherten, Gelöschtes fort. */
function afterPlan(base: ImportBase, plan: ScriptoriumImportPlan): LibEntry[] {
  const all = (base as Partial<{ all: () => readonly LibEntry[] }>).all?.() ?? [];
  const own = (id: string) => (base.own ?? base.get).call(base, id) !== undefined;
  const gone = new Set(plan.remove);
  const drafted = new Map(plan.drafts.map((d) => [d.id, d]));
  const out: LibEntry[] = [];
  for (const e of all) {
    if (gone.has(e.id) || !own(e.id)) continue;
    const d = drafted.get(e.id);
    out.push(d === undefined ? e : { ...e, data: d.data });
  }
  for (const d of plan.drafts) if (!d.existing) out.push({ id: d.id, kind: d.kind, ...(d.key === undefined ? {} : { key: d.key }), data: d.data });
  return out;
}

/** Herein: das Dokument als EIN Plan — der Teil des Wissens, der des Skryptorium und was jeder im anderen mitändert. */
export function planCombinedImport(doc: unknown, base: ImportBase, ctx: CombinedContext = {}): CombinedPlan | { error: string } {
  const { section, rest } = splitKnowledge(doc);
  const scriptoriumCtx = { kindRef: ctx.kindRef, entryByName: ctx.entryByName, entryRef: ctx.entryRef, isPublic: ctx.isPublic, published: ctx.published, emptyBase: ctx.emptyBase, complete: ctx.complete };
  const candidates = ctx.bases?.() ?? [];

  /* Der Teil des Wissens (wenn das Dokument ihn trägt). */
  let knowledge: KnowledgePart | undefined;
  let kwarn: readonly string[] = [];
  let short: string[] = [];
  let refs: ReadonlyMap<string, string> = new Map();
  if (section !== null) {
    const chosen = ctx.onlyBase === true && candidates.length === 1 ? candidates[0]! : pickBase(str(section, 'base'), projectBasesOf(rest, base), candidates);
    if ('error' in chosen) return { error: t('workImport.knowledgeNoBase', { why: chosen.error }) };
    const lib = chosen.open();
    const made = knowledgeDoc(section);
    kwarn = made.warnings;
    /* Eine frische Liste der Kennungen je Planung: so weiss dieser Plan, welche Kennung er welchem Namen gab. */
    const minted = new Map<string, string>();
    const kplan = planImport(lib, made.doc, { ids: minted });
    if ('error' in kplan) return { error: t('workImport.knowledgeError', { base: chosen.name, error: kplan.error }) };
    refs = refsOf(lib, made.doc, kplan, minted);
    short = [...refs.keys()].filter((r) => !r.includes('/') && kplan.entities.some((e) => e.id === refs.get(r) && e.isNew));
    const removed = withRemovals(lib, kplan);
    const problems = importProblems(lib, removed.plan);
    knowledge = { lib, name: chosen.name, plan: kplan, refs, blocked: [...removed.blocked, ...problems.blocked] };
  }

  /* Das Skryptorium sieht die neuen Einträge wie bestehende: `@name` → ihre Kennung. */
  const kplan = knowledge?.plan;
  const entryRef = (token: string): LibEntry | undefined => {
    const name = token.trim().replace(/^@/u, '').toLowerCase();
    const id = refs.get(name);
    return id !== undefined && knowledge !== undefined && kplan !== undefined ? plannedEntry(id, kplan, knowledge.lib) : ctx.entryRef?.(token);
  };
  /* 2026-12-25 — the planned section is a place too: a new name there and the same name in another base is said, never guessed. */
  const sectionPlace: NamePlace | null = knowledge === undefined ? null : (() => {
    const lib = knowledge.lib;
    const stored = knowledgePlace(lib, knowledge.name, candidates.find((c) => c.id === lib.libraryId)?.handle ?? '');
    return { ...stored, find: (token: string) => refs.get(token.toLowerCase()) ?? stored.find(token) };
  })();
  const places = ctx.places === undefined && sectionPlace === null ? undefined
    : () => [...(sectionPlace === null ? [] : [sectionPlace]), ...(ctx.places?.() ?? []).filter((p) => p.id !== sectionPlace?.id)];
  /* 2026-12-27 — the boards of the same document first, then those of its base. */
  const boards = knowledge === undefined || kplan === undefined ? ctx.boards : passageLookOf([knowledge.lib], { refs, board: (id) => kplan.docs.find((d) => d.id === id && d.kind === 'board')?.data });
  const planned = planScriptoriumImport(section === null ? doc : passageRefsToIds(rest, refs), base, { ...scriptoriumCtx, entryRef, ...(boards === undefined ? {} : { boards }), allowEmpty: section !== null, ...(places === undefined ? {} : { places }) });
  if ('error' in planned) return planned;

  /*
   * 2026-12-08 — DIE BEIDEN TEILE BLEIBEN VERBUNDEN (`linkedImport.ts`). Was die Baza löscht, verliert das Werk (Marken,
   * Verweise, Links) im selben Zapis; was das Werk löscht, verlieren die Einträge der Bazy, die aus ihm schöpfen.
   */
  const inSomeBase = (token: string) => {
    const bare = token.trim().replace(/^@/u, '');
    return candidates.some((c) => { const lib = c.open(); return lib.entity(bare) !== undefined || lib.byImportRef(bare.toLowerCase(), 'entity') !== undefined; });
  };
  const blocked = dangling(section === null ? doc : rest, base, (token) => entryRef(token) !== undefined || inSomeBase(token));
  const goneKnowledge = idSet((knowledge === undefined ? [] : withRemovals(knowledge.lib, knowledge.plan).plan.removals ?? []).filter((r) => r.target === 'entity').map((r) => r.id));
  const follow = scriptoriumFollows(afterPlan(base, planned), goneKnowledge);
  blocked.push(...follow.blocked);
  let splan: ScriptoriumImportPlan = planned;
  if (follow.changes.length > 0) {
    const byId = new Map(follow.changes.map((c) => [c.id, c]));
    const drafts = planned.drafts.map((d) => { const c = byId.get(d.id); return c === undefined ? d : { ...d, data: c.data }; });
    const fresh = follow.changes.filter((c) => !planned.drafts.some((d) => d.id === c.id));
    const changes = [...planned.changes];
    for (const c of fresh) {
      const project = c.kind === 'project' ? c.id : ids(c.data, 'project')[0];
      changes.push({ id: c.id, kind: c.kind, title: c.title, change: 'changed', fields: [...c.fields], ...(project === undefined ? {} : { project }) });
    }
    splan = { ...planned, drafts: [...drafts, ...fresh.map((c) => ({ id: c.id, kind: c.kind, ...(c.key === undefined ? {} : { key: c.key }), data: c.data, existing: true }))], changes };
  }

  /* Was das Werk löscht, in den Bazy, die aus diesem Skryptorium schöpfen (und in der des Abschnitts). */
  const goneWork = idSet(planned.remove);
  const follows: FollowBase[] = [];
  let kpart = knowledge;
  let baseLines = 0;
  if (goneWork.size > 0) {
    const scriptoriumId = (base as Partial<{ libraryId: string }>).libraryId;
    for (const c of candidates) {
      const lib = c.open();
      const linked = c.id === knowledge?.lib.libraryId || (scriptoriumId !== undefined && lib.settings().sources.some((s) => s.id === scriptoriumId));
      if (!linked) continue;
      const own = lib.entities().filter((e) => lib.store.own(e.id) !== undefined);
      if (kpart !== undefined && c.id === kpart.lib.libraryId) {
        /* Dieselbe Baza wie der Abschnitt: auf den Plan, damit ein Eintrag nur einmal im Zapis steht. */
        const plannedIds = new Map(kpart.plan.entities.map((e) => [e.id, e]));
        const current = [...kpart.plan.entities.map((e) => ({ id: e.id, kinds: e.kinds, data: e.data })), ...own.filter((e) => !plannedIds.has(e.id))];
        const changed = baseFollows(current, goneWork);
        if (changed.length === 0) continue;
        baseLines += changed.length;
        const byId = new Map(changed.map((x) => [x.id, x]));
        const entities = [
          ...kpart.plan.entities.map((e) => { const x = byId.get(e.id); return x === undefined ? e : { ...e, data: x.data }; }),
          ...changed.filter((x) => !plannedIds.has(x.id)).map((x) => ({ id: x.id, kinds: [...x.kinds], data: x.data, isNew: false }))
        ];
        kpart = { ...kpart, plan: { ...kpart.plan, entities } };
        continue;
      }
      const changed = baseFollows(own, goneWork);
      if (changed.length === 0) continue;
      baseLines += changed.length;
      follows.push({ lib, name: c.name, items: changed.map((x) => ({ id: x.id, kinds: x.kinds, data: x.data })) });
    }
  }

  const followLines = [
    ...(follow.changes.length > 0 ? [t('workLinked.worksFollow', { count: follow.changes.length, removed: goneKnowledge.size })] : []),
    ...(baseLines > 0 ? [t('workLinked.basesFollow', { count: baseLines, removed: goneWork.size })] : [])
  ];
  const blockedLines = blocked.map((b) => t('workLinked.blocked', { text: b }));

  if (kpart === undefined || kplan === undefined) {
    return { ...splan, lines: [...splan.lines, ...followLines], warnings: [...blockedLines, ...splan.warnings], scriptoriumLines: splan.lines, blocked, follows };
  }
  /* 2026-12-08 — ein neuer Begriff, den keine Marke des Werks nennt, steht im Werk nirgends. */
  const marked = new Set(splan.drafts.flatMap((d) => (Array.isArray(d.data.marks) ? d.data.marks : []).filter(isObject).map((m) => String(m.entry ?? '').toLowerCase())));
  const unmarked = [...refs].filter(([, id]) => kplan.entities.some((e) => e.id === id && e.isNew) && !marked.has(id.toLowerCase())).map(([name]) => `@${name}`);
  const created = kplan.entities.filter((e) => e.isNew).length;
  const changed = kplan.entities.length - created;
  const lines = [
    t('workImport.knowledgeHead', { base: kpart.name, created, changed, kinds: kplan.kinds.filter((k) => k.isNew).length, docs: kplan.docs.length }),
    ...kplan.lines.map((l) => `  ${l}`),
    t('workImport.scriptoriumHead'),
    ...splan.lines,
    ...followLines
  ];
  const warnings = [
    ...blockedLines,
    ...kwarn,
    ...kplan.warnings.map((w) => t('workImport.inKnowledge', { text: w })),
    ...kpart.blocked.map((b) => t('workImport.knowledgeBlocked', { text: b })),
    ...(short.length > 0 ? [t('workImport.shortNames', { names: short.slice(0, 8).map((s) => `@${s}`).join(', '), count: short.length })] : []),
    ...(unmarked.length > 0 ? [t('workLinked.unmarked', { names: unmarked.slice(0, 8).join(', '), count: unmarked.length })] : []),
    ...splan.warnings
  ];
  return { ...splan, lines, warnings, scriptoriumLines: splan.lines, knowledge: kpart, blocked, follows };
}

/** Die Beschreibung des Abschnitts für die Beschreibung des Formats (App und MCP). */
export const knowledgeSectionDescription = (): string => `${t('workImport.description', { course: COURSE_FORMAT })}\n${t('workLinked.description')}`;
