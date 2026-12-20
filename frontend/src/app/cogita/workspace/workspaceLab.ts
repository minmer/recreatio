/**
 * 2026-12-13 (L1–L9) — DER ARBEITSRAUM ALS LABOR (documentation/cogita-workspaces/SUMMARY.md „Labore"): rein (ohne React, ohne Speicher),
 * auch im Jint-Bündel des Dienstes.
 * <code>
 *   Aussagen     ein Befund steht im Notizbuch als vollständiger, eingeordneter Satz ("statement", "statementIfRight", "statementIfWrong";
 *                {{value}} = der richtige Wert, {{finding:id}} = ein anderer Befund) — die eigene Antwort bleibt daneben (ws:s)
 *   Orientierung was wir wissen (verfasst + die Aussagen der Befunde, die die Aufgabe braucht), was wir herausfinden, warum
 *   Material     "@<arkusz>#<material>" holt ein Material eines anderen Arkusz derselben Baza (ein Schritt weit, nie weiter → kein Kreis)
 *   Prüfungen    workspace.findingNoStatement / statementPlaceholder / materialUnknown / imageNoAlt (`labProblems`)
 * </code>
 * Ohne die neuen Schlüssel ändert sich nichts: keine Aussage → die bisherige Anzeige (Name: Wert), kein Verweis → kein Material dazu.
 */

import { isObject } from '../../core/jsonKit';
import {
  DELIVERABLE, MATERIAL_REF, isMaterialRef, readWorkspace, resourcesOf, taskItems, tasksOf,
  type Finding, type FindingValue, type Picture, type Resource, type Workspace, type WsTask
} from './workspace';
import { LEVEL_OF, resolveNeed, type WorkspaceCode, type WorkspaceProblem } from './workspaceGraph';
import { findingText, shownText, verifiedValue, type Grade, type WorkspaceState } from './workspaceState';
import type { WorkspacePlan } from './workspacePlan';

/* -- Aussagen ----------------------------------------------------------------------------------------------------------- */

export const hasStatement = (f: Finding): boolean => f.statement !== undefined || f.statementIfRight !== undefined || f.statementIfWrong !== undefined;

/** Die Vorlage je nach eigener Antwort (`null`: noch keine / ohne Bewertung). Immer der richtige Schluss — nur anders eingeordnet. */
export function statementTemplate(f: Finding, grade: Grade | null): string | undefined {
  if (grade === 'right') return f.statementIfRight ?? f.statement;
  if (grade === 'wrong' || grade === 'partly') return f.statementIfWrong ?? f.statement ?? f.statementIfRight;
  return f.statement ?? f.statementIfRight;
}

/** Platzhalter einer Aussage (und jedes Markup): {{value}}, {{finding:id}}, {{material:id}}. */
export const PLACEHOLDER = /\{\{\s*([a-zA-Z]+)(?::([^}]*))?\s*\}\}/g;
const MATERIAL_LINK = /\{\{\s*material:([^}]+?)\s*\}\}/g;

/**
 * Setzt die Werte ein: {{value}} → `value`, {{finding:id}} → `other(id)` (noch keiner: `pending`). {{material:…}} bleibt stehen
 * (die Ansicht macht einen Verweis daraus, der Druck den Namen — `materialPlain`).
 */
export function fillStatement(tpl: string, value: string | null, other: (id: string) => string | null, pending = '…'): string {
  return tpl.replace(PLACEHOLDER, (all, name: string, arg: string | undefined) => {
    if (name === 'value' && arg === undefined) return value ?? pending;
    if (name === 'finding' && arg !== undefined) return other(arg.trim()) ?? pending;
    return all;
  });
}

/** {{material:id}} → der Name des Materials (für Druck und reinen Text). */
export const materialPlain = (text: string, nameOf: (id: string) => string | null): string =>
  text.replace(MATERIAL_LINK, (all, id: string) => nameOf(id.trim()) ?? all);

/** Der Anfang eines Verweises auf ein Material im Markup der Ansicht (`WsMarkup` öffnet es an Ort und Stelle). */
export const MATERIAL_HREF = '#wsp-material:';

/**
 * 2026-12-14 (L14) — JEDER TEXT DES RAUMS FÜR DIE ANSICHT, an einer Stelle: {{material:id}} (auch "@arkusz#material") wird ein Verweis
 * `[Name](#wsp-material:id)` (`link`) oder nur der Name (`plain`, für eine Zeile ohne Markup); ein Material, das es nicht gibt, wird nichts.
 * {{finding:id}} ohne Wert (dort, wo der Aufrufer `withFindings` nicht anwenden kann) → `pending`; jeder andere übrige Platzhalter
 * ({{value}} außerhalb einer Aussage, ein Tippfehler) fällt weg — nie geschweifte Klammern vor dem Lernenden (die Prüfung meldet sie).
 */
export function viewMarkup(text: string, nameOf: (id: string) => string | null, mode: 'link' | 'plain' = 'link', pending = '…'): string {
  if (!text.includes('{{')) return text;
  return text.replace(PLACEHOLDER, (_all, name: string, arg: string | undefined) => {
    if (name === 'material' && arg !== undefined) {
      const id = arg.trim();
      const title = nameOf(id);
      if (title === null) return '';
      const clean = title.replace(/[[\]]/g, '').trim() || id;
      return mode === 'plain' ? clean : `[${clean}](${MATERIAL_HREF}${encodeURIComponent(id)})`;
    }
    if (name === 'finding' && arg !== undefined) return pending;
    return '';
  });
}

/** Der Wert, den die Aussage nennt: der geprüfte, sonst der Schlüssel (der richtige Schluss), sonst die eigene Eingabe. */
function statementValue(plan: WorkspacePlan, state: WorkspaceState, id: string): FindingValue | null {
  const v = verifiedValue(plan, state, id);
  if (v !== null) return v.value;
  return plan.findings.get(id)?.key ?? null;
}

export interface StatementView {
  /** Die Aussage, Werte eingesetzt ({{material:…}} bleibt für die Ansicht). */
  readonly text: string;
  /** Wie die eigene Antwort ausging (`null`: keine). */
  readonly grade: Grade | null;
  /** Die eigene Antwort, wenn sie nicht stimmte (klein, daneben). */
  readonly given?: string;
}

/**
 * DIE AUSSAGE EINES BEFUNDS im Notizbuch und in der Karte „Ins Notizbuch" — `null`, wenn der Befund keine hat (dann bleibt die
 * bisherige Anzeige: Name und Wert).
 */
export function statementOf(plan: WorkspacePlan, state: WorkspaceState, findingId: string, pending = '…'): StatementView | null {
  const f = plan.findings.get(findingId)?.finding;
  if (f === undefined || !hasStatement(f)) return null;
  const sub = state.submissions.get(findingId);
  const grade = sub?.grade ?? null;
  const tpl = statementTemplate(f, grade);
  if (tpl === undefined) return null;
  const own = statementValue(plan, state, findingId);
  const ownText = own === null ? (sub?.text === undefined ? null : shownText(sub.text)) : findingText(own);
  const text = fillStatement(tpl, ownText, (id) => { const v = statementValue(plan, state, id); return v === null ? null : findingText(v); }, pending);
  const given = sub !== undefined && sub.grade !== 'right' && sub.text !== '' ? sub.text : undefined;
  return { text, grade, ...(given === undefined ? {} : { given }) };
}

/* -- Orientierung ------------------------------------------------------------------------------------------------------- */

export interface OrientView {
  /** Was wir wissen (verfasst, Markup). */
  readonly known?: string;
  /** Was wir wissen, abgeleitet: die Befunde, die die Aufgabe braucht, als Aussage (oder Name: Wert); noch nicht geprüft: ihr Name, `ready` falsch. */
  readonly facts: readonly { readonly finding: string; readonly text: string; readonly ready: boolean }[];
  /** Was wir herausfinden (verfasst), sonst die Namen der Befunde dieser Aufgabe. */
  readonly discover?: string;
  readonly discoverFindings: readonly string[];
  readonly why?: string;
}

/** Die Befunde, die eine Aufgabe braucht (direkt in "needs" und die der Aufgaben in "needs"). */
export function neededFindings(ws: Workspace, task: WsTask): string[] {
  const ids: string[] = [];
  for (const n of task.needs) {
    const r = resolveNeed(ws, n);
    if (r.kind === 'finding') ids.push(r.id);
    if (r.kind === 'task') ids.push(...ws.findings.filter((f) => f.task === r.id).map((f) => f.id));
  }
  return [...new Set(ids)];
}

/**
 * DIE ORIENTIERUNG VOR EINER AUFGABE (nur ein neuer Arbeitsraum): verfasst ("orient") und abgeleitet. `null`: es gibt nichts zu sagen
 * (keine leeren Kästen).
 */
export function orientationOf(plan: WorkspacePlan, state: WorkspaceState, taskId: string): OrientView | null {
  const ws = plan.ws;
  const task = tasksOf(ws).find((k) => k.id === taskId);
  if (!ws.extended || task === undefined) return null;
  const o = task.orient;
  const facts = neededFindings(ws, task).flatMap((id) => {
    const pf = plan.findings.get(id);
    if (pf === undefined) return [];
    const v = verifiedValue(plan, state, id);
    if (v === null) return [{ finding: id, text: pf.finding.name, ready: false }];
    const st = statementOf(plan, state, id);
    return [{ finding: id, text: st?.text ?? `${pf.finding.name}: ${findingText(v.value)}`, ready: true }];
  });
  const discoverFindings = o?.discover === undefined ? ws.findings.filter((f) => f.task === taskId).map((f) => f.name) : [];
  const view: OrientView = {
    ...(o?.known === undefined ? {} : { known: o.known }), facts, ...(o?.discover === undefined ? {} : { discover: o.discover }), discoverFindings,
    ...(o?.why === undefined ? {} : { why: o.why })
  };
  return view.known === undefined && facts.length === 0 && view.discover === undefined && discoverFindings.length === 0 && view.why === undefined ? null : view;
}

/* -- Gemeinsames Material ----------------------------------------------------------------------------------------------- */

/** Ein Arkusz, aus dem Material geholt wird. */
export interface MaterialSheet {
  readonly id: string;
  readonly title: string;
  readonly ws: Workspace;
}
/** "@name" oder eine Kennung → der Arkusz (`null`: gibt es nicht). */
export type MaterialLookup = (sheet: string) => MaterialSheet | null;

/** "@arkusz#material" → die zwei Teile. */
export function parseMaterialRef(ref: string): { readonly sheet: string; readonly id: string } | null {
  const m = MATERIAL_REF.exec(ref.trim());
  return m === null ? null : { sheet: m[1]!, id: m[2]! };
}

/** Ein Nachschlagen über die Arkusze einer Baza (`docs('worksheet')`): "@name" über `_ref`, sonst über die Kennung. */
export function materialLookupFrom(docs: () => readonly { readonly id: string; readonly data: unknown }[]): MaterialLookup {
  const cache = new Map<string, MaterialSheet | null>();
  return (sheet) => {
    if (cache.has(sheet)) return cache.get(sheet)!;
    const bare = sheet.startsWith('@') ? sheet.slice(1) : sheet;
    const d = docs().find((x) => x.id === sheet || (isObject(x.data) && x.data._ref === bare));
    const hit = d === undefined ? null : (() => { const ws = readWorkspace(d.id, d.data); return { id: d.id, title: ws.name, ws }; })();
    cache.set(sheet, hit);
    return hit;
  };
}

/** Jeder Text des Raums, der Markup trägt (wo er steht: eine Kennung oder `''`). */
export function markupOf(ws: Workspace): { readonly at: string; readonly text: string; readonly statement?: true }[] {
  const out: { at: string; text: string; statement?: true }[] = [];
  const put = (at: string, t: string | undefined) => { if (t !== undefined && t !== '') out.push({ at, text: t }); };
  const putStatement = (at: string, t: string | undefined) => { if (t !== undefined && t !== '') out.push({ at, text: t, statement: true }); };
  const b = ws.brief;
  if (b !== null) { put('', b.context); put('', b.objective); b.constraints.forEach((c) => put('', c)); b.success.forEach((c) => put('', c)); }
  put('', ws.story);
  for (const p of ws.phases) put('', p.intro);
  for (const k of tasksOf(ws)) {
    put(k.id, k.text); k.hints.forEach((h) => put(k.id, h)); put(k.id, k.solution);
    put(k.id, k.orient?.known); put(k.id, k.orient?.discover); put(k.id, k.orient?.why);
    for (const c of k.content) if (c.kind === 'text') put(k.id, c.text);
  }
  for (const r of ws.resources) if (r.shared === undefined) put(r.id, r.text);
  for (const m of ws.methods) put(m.id, m.text);
  for (const f of ws.findings) { putStatement(f.id, f.statement); putStatement(f.id, f.statementIfRight); putStatement(f.id, f.statementIfWrong); put(f.id, f.note); }
  const d = ws.deliverable;
  if (d !== null) { put(DELIVERABLE, d.text); put(DELIVERABLE, d.model); for (const c of d.content) if (c.kind === 'text') put(DELIVERABLE, c.text); }
  /* L14 — auch die Rückmeldungen der Kriterien und die Texte der Abschnitte des Ergebnisses. */
  for (const k of tasksOf(ws)) for (const c of k.criteria?.list ?? []) { put(k.id, c.met); put(k.id, c.unmet); }
  if (d !== null) {
    for (const c of d.criteria?.list ?? []) { put(DELIVERABLE, c.met); put(DELIVERABLE, c.unmet); }
    for (const s of d.sections ?? []) put(DELIVERABLE, s.text);
  }
  return out;
}

/** {{material:id}} in einem Text → die genannten Kennungen. */
export const materialLinksIn = (text: string): string[] => [...text.matchAll(MATERIAL_LINK)].map((m) => m[1]!.trim());

/** Jedes gemeinsame Material, das der Raum nennt ("uses", Stücke {"resource"}, {{material:…}}), mit der Stelle. */
export function materialRefsOf(ws: Workspace): { readonly at: string; readonly ref: string }[] {
  const out: { at: string; ref: string }[] = [];
  for (const k of tasksOf(ws)) {
    for (const u of k.uses) if (isMaterialRef(u)) out.push({ at: k.id, ref: u.trim() });
    for (const c of k.content) if (c.kind === 'resource' && isMaterialRef(c.resource)) out.push({ at: k.id, ref: c.resource.trim() });
    for (const c of k.content) if (c.kind === 'question') for (const u of c.uses ?? []) if (isMaterialRef(u)) out.push({ at: k.id, ref: u.trim() });
  }
  for (const c of ws.deliverable?.content ?? []) if (c.kind === 'resource' && isMaterialRef(c.resource)) out.push({ at: DELIVERABLE, ref: c.resource.trim() });
  for (const m of markupOf(ws)) for (const id of materialLinksIn(m.text)) if (isMaterialRef(id)) out.push({ at: m.at, ref: id });
  return out;
}

/** Das Material hinter "@arkusz#material" (`null`: gibt es nicht). Nur das verfasste des anderen Arkusz — nie dessen geholtes. */
export function resolveMaterial(ref: string, lookup: MaterialLookup): { readonly sheet: MaterialSheet; readonly resource: Resource } | null {
  const p = parseMaterialRef(ref);
  if (p === null) return null;
  const sheet = lookup(p.sheet);
  const resource = sheet?.ws.resources.find((r) => r.id === p.id && r.shared === undefined);
  return sheet === null || resource === undefined ? null : { sheet, resource };
}

/**
 * DER RAUM MIT SEINEM GEMEINSAMEN MATERIAL: jedes genannte "@arkusz#material", das es gibt, wird ein Material dieses Raums (Kennung =
 * der Verweis, "needs" leer — offen von Anfang an, "shared" = woher). Ein Schritt weit: was der andere Arkusz selbst holt, kommt nicht mit.
 * Ohne Verweise: derselbe Raum.
 */
export function withMaterials(ws: Workspace, lookup: MaterialLookup): Workspace {
  const have = new Set(ws.resources.map((r) => r.id));
  const extra: Resource[] = [];
  for (const { ref } of materialRefsOf(ws)) {
    if (have.has(ref)) continue;
    const hit = resolveMaterial(ref, lookup);
    if (hit === null) continue;
    have.add(ref);
    extra.push({ ...hit.resource, id: ref, needs: [], shared: { sheet: hit.sheet.id, title: hit.sheet.title } });
  }
  return extra.length === 0 ? ws : { ...ws, resources: [...ws.resources, ...extra] };
}

/* -- Bilder ------------------------------------------------------------------------------------------------------------- */

/** Jedes Bild des Raums mit der Stelle (`''`: der Auftrag). */
export function picturesOf(ws: Workspace): { readonly at: string; readonly picture: Picture }[] {
  const out: { at: string; picture: Picture }[] = [];
  if (ws.brief?.image !== undefined) out.push({ at: '', picture: ws.brief.image });
  for (const k of tasksOf(ws)) {
    if (k.image !== undefined) out.push({ at: k.id, picture: k.image });
    for (const c of k.content) if (c.kind === 'text' && c.image !== undefined) out.push({ at: k.id, picture: c.image });
  }
  for (const c of ws.deliverable?.content ?? []) if (c.kind === 'text' && c.image !== undefined) out.push({ at: DELIVERABLE, picture: c.image });
  for (const m of ws.methods) for (const p of m.images) out.push({ at: m.id, picture: p });
  return out;
}

/* -- Prüfen ------------------------------------------------------------------------------------------------------------- */

/** Formen von Fragen, deren Antwort eine Wahl ist (ja/nein, eine, mehrere) — ihr Befund braucht eine Aussage. */
const CHOICE_FORMS = new Set(['truefalse', 'one', 'many']);

/** Die Frage, die einen Befund einreicht (die eigene oder das Stück der Aufgabe, das ihn nennt). */
function questionOfFinding(ws: Workspace, f: Finding): string | undefined {
  if (f.question !== undefined) return f.question;
  const task = tasksOf(ws).find((k) => k.id === f.task);
  const item = task === undefined ? undefined : taskItems(ws, task).find((c) => c.kind === 'question' && c.finding === f.id);
  return item?.kind === 'question' ? item.question : undefined;
}

/**
 * DIE REGELN DER LABORE — eine Umsetzung für Editor, Import, `check_import` und die Weltprüfung.
 * <code>
 *   workspace.findingNoStatement   should  ein Wahl-Befund (Art "choice" oder eine Ja/Nein-/Auswahlfrage) ohne Aussage: im Notizbuch stünde „Tak"
 *   workspace.statementPlaceholder must    {{…}} in einer Aussage, das es nicht gibt ({{value}}, {{finding:<Befund>}}, {{material:<Material>}})
 *   workspace.materialUnknown      must    {{material:x}} / "@arkusz#material", das es nicht gibt (ohne `lookup`: nur die eigenen)
 *   workspace.imageNoAlt           should  ein Bild ohne "alt"
 * </code>
 * Ein alter Arkusz (ohne neue Schlüssel) ergibt hier nichts.
 */
export function labProblems(ws: Workspace, opts: { readonly formOf?: (ref: string) => string | null; readonly lookup?: MaterialLookup } = {}): WorkspaceProblem[] {
  const out: WorkspaceProblem[] = [];
  if (!ws.extended) return out;
  const add = (code: WorkspaceCode, at: string, ids: readonly string[]) => out.push({ code, level: LEVEL_OF[code], at, ids });
  const local = new Set(resourcesOf(ws).filter((r) => r.shared === undefined).map((r) => r.id));
  const findings = new Set(ws.findings.map((f) => f.id));
  const materialOk = (id: string): boolean => (isMaterialRef(id) ? opts.lookup === undefined || resolveMaterial(id, opts.lookup) !== null : local.has(id));

  for (const f of ws.findings) {
    if (!hasStatement(f)) {
      const q = questionOfFinding(ws, f);
      const form = q === undefined || opts.formOf === undefined ? null : opts.formOf(q);
      if (f.type === 'choice' || (form !== null && CHOICE_FORMS.has(form))) add('workspace.findingNoStatement', f.id, []);
      continue;
    }
    const bad = new Set<string>();
    for (const tpl of [f.statement, f.statementIfRight, f.statementIfWrong]) {
      if (tpl === undefined) continue;
      for (const m of tpl.matchAll(PLACEHOLDER)) {
        const name = m[1]!;
        const arg = m[2]?.trim();
        const ok = (name === 'value' && arg === undefined) || (name === 'finding' && arg !== undefined && findings.has(arg)) || (name === 'material' && arg !== undefined);
        if (!ok) bad.add(m[0]);
      }
    }
    if (bad.size > 0) add('workspace.statementPlaceholder', f.id, [...bad]);
  }
  /* L14 — jeder andere Text (Auftrag mit Grenzen und Erfolg, Orientierung, Methoden, Hinweise, Inhalt, Rückmeldungen, Ergebnis):
     dort gibt es nur {{finding:<Befund>}} und {{material:<Material>}}; ein anderer Platzhalter fiele in der Ansicht weg. */
  const badAt = new Map<string, Set<string>>();
  for (const m of markupOf(ws)) {
    if (m.statement === true) continue;
    for (const p of m.text.matchAll(PLACEHOLDER)) {
      const name = p[1]!;
      const arg = p[2]?.trim();
      const ok = (name === 'finding' && arg !== undefined && findings.has(arg)) || (name === 'material' && arg !== undefined && arg !== '');
      if (!ok) { if (!badAt.has(m.at)) badAt.set(m.at, new Set()); badAt.get(m.at)!.add(p[0]); }
    }
  }
  for (const [at, list] of badAt) add('workspace.statementPlaceholder', at, [...list]);

  const unknown = new Map<string, Set<string>>();
  const miss = (at: string, id: string) => { if (!unknown.has(at)) unknown.set(at, new Set()); unknown.get(at)!.add(id); };
  for (const m of markupOf(ws)) for (const id of materialLinksIn(m.text)) if (!materialOk(id)) miss(m.at, id);
  if (opts.lookup !== undefined) for (const r of materialRefsOf(ws)) if (!materialOk(r.ref)) miss(r.at, r.ref);
  /* L19 — "uses" an einer Frage: Material, das es gibt (eigenes, sonst wie oben ein gemeinsames). */
  for (const k of tasksOf(ws)) for (const c of k.content) if (c.kind === 'question') for (const u of c.uses ?? []) if (!isMaterialRef(u) && !local.has(u.trim())) miss(k.id, u.trim());
  for (const [at, ids] of unknown) add('workspace.materialUnknown', at, [...ids]);

  const noAlt = new Map<string, string[]>();
  for (const { at, picture } of picturesOf(ws)) if (picture.alt === undefined) noAlt.set(at, [...(noAlt.get(at) ?? []), picture.ref]);
  for (const [at, refs] of noAlt) add('workspace.imageNoAlt', at, [...new Set(refs)]);
  return out;
}
