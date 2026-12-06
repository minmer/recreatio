/**
 * EIN WERK AUF DEN EINEN WEG BRINGEN (2026-12-06) — Werke, die vor dem Gespräch von oben nach unten entstanden sind
 * (oft mit einer KI geplant und importiert), tragen Behelfe: Texte, die nur auf das Projekt zeigen, nicht auf ihren
 * Knoten; derselbe Text zweimal (ein Kapitel ganz und noch einmal in Absätzen); Begriffe als Listen von Wörtern in den
 * Feldern eines eigenen Rodzaj tekstu („wprowadza / definiuje / wymaga"); eine Sammelrolle auf fast jedem untersten
 * Knoten; Zweck und Kernsatz als Kopien voneinander; Daten ohne eigenes Feld in den Notizen; Regeln, die man prüfen
 * könnte, ohne Prüfung.
 *
 * `planMigration` rechnet daraus einen BERICHT (Probelauf) — nichts ändert sich, bevor der Autor ihn bestätigt; dann
 * speichert `migration.saves` in einem Zapis. Nichts geht verloren: Texte bleiben (auch die doppelten — sie hängen nur
 * an keinem Knoten mehr), die Felder des Rodzaj tekstu bleiben im Text stehen, was in den Notizen nicht erkannt wird,
 * bleibt in den Notizen.
 */

import { ids, itemsOf, str, wordCount, type EntryData, type LibEntry } from '../../library/libraryKinds';
import type { SaveInput } from '../../library/libraryStore';
import { formsOf, type WorkKnowledge } from './workKnowledge';
import { inflectedPattern, type InflectLang } from './workInflect';
import { suggestCheck, rulesOf } from './workRules';
import { allNodes, roleOf, subtree, type MarkRole, type WorkLook, type WorkModel, type WorkNode } from './workModel';

export interface MigrationPlan {
  /** Texte, die ihrem Knoten zugeordnet werden (über den Titel oder den Schlüssel). */
  readonly attach: readonly { readonly text: string; readonly textTitle: string; readonly node: string; readonly nodeTitle: string; readonly by: 'title' | 'key' }[];
  /** Texte, die doppelt stehen (ein Ganzes, dessen Teile eigene Texte haben) — sie bleiben, hängen aber an keinem Knoten. */
  readonly duplicates: readonly { readonly text: string; readonly textTitle: string; readonly node: string; readonly parts: number }[];
  /** Marken aus Listen von Wörtern (Felder eines Rodzaj tekstu, Zeilen der Notizen), aufgelöst auf Einträge des Wissens. */
  readonly marks: readonly { readonly node: string; readonly entity: string; readonly label: string; readonly role: MarkRole; readonly from: string }[];
  /** Wörter, die sich keinem Eintrag zuordnen lassen — sie bleiben, wo sie stehen. */
  readonly unresolved: readonly { readonly node: string; readonly word: string; readonly role: MarkRole }[];
  /** Knoten mit einer Sammelrolle, und die Funktion, die sie bekommen. */
  readonly roles: readonly { readonly node: string; readonly from: string; readonly to: string }[];
  /** Kopien: Kernsatz oder „bringt" gleich dem Zweck. */
  readonly filler: readonly { readonly node: string; readonly fields: readonly string[] }[];
  /** Zeilen der Notizen, die ein eigenes Feld bekommen. */
  readonly notes: readonly { readonly node: string; readonly field: string; readonly value: string }[];
  /** Regeln, die von selbst geprüft werden können. */
  readonly rules: readonly { readonly rule: string; readonly text: string; readonly check: string; readonly param: string }[];
  /** Was beim Bestätigen gespeichert wird. */
  readonly saves: readonly SaveInput[];
}

const norm = (s: string): string => s.toLowerCase().normalize('NFKC').replace(/[\s·.:;,–—_-]+/gu, ' ').trim();
/** Ein Schlüssel ohne die Wörter, die nur „Text" sagen: „wl-tekst-akapit-o01-08" → „wl-akapit-o01-08". */
const keyCore = (key: string): string => key.toLowerCase().split('-').filter((p) => !['text', 'tekst', 'txt', 'texte'].includes(p)).join('-');

/** Felder und Zeilen, die eine Rolle sagen — in den drei Sprachen, wie Menschen und KIs sie nennen. */
const ROLE_WORDS: readonly { readonly role: MarkRole; readonly re: RegExp }[] = [
  { role: 'intro', re: /^(wprowadza|wprowadzone|introduces?|introduced|f[üu]hrt\s+ein|eingef[üu]hrt|intro)\b/iu },
  { role: 'def', re: /^(definiuje|definiowane|defines?|defined|definiert|def)\b/iu },
  { role: 'ex', re: /^(przyk[łl]ad\w*|examples?|beispiele?|ex)\b/iu },
  { role: 'use', re: /^(u[żz]ywa|wymaga|zak[łl]ada|uses?|requires?|ben[öo]tigt|setzt\s+voraus|verwendet|use)\b/iu },
  { role: 'recall', re: /^(przypomina|recalls?|erinnert|recall)\b/iu }
];
const roleOfLabel = (label: string): MarkRole | null => ROLE_WORDS.find((r) => r.re.test(label.trim()))?.role ?? null;

/** Was eine Funktion in Worten sagt — als eingebaute Rolle der untersten Ebene. */
const FUNCTION_WORDS: readonly { readonly role: string; readonly re: RegExp }[] = [
  { role: 'example', re: /(przyk[łl]ad|example|beispiel)/iu },
  { role: 'define', re: /(definiuj|definicj|defini|definition)/iu },
  { role: 'correct', re: /(koryg|prostuj|correct|berichtig|richtigstell)/iu },
  { role: 'narrate', re: /(opowiad|opowie|narrat|story|erz[äa]hl|scen)/iu },
  { role: 'argue', re: /(argument|uzasadn|dow[óo]d|begr[üu]nd|reason)/iu },
  { role: 'summary', re: /(podsumow|summar|zusammenfass)/iu },
  { role: 'transition', re: /(przej[śs]ci|transition|[üu]bergang|prowadzi\s+dalej)/iu },
  { role: 'introduction', re: /(wst[ęe]p|introduc|einleit)/iu },
  { role: 'cite', re: /(cytat|cytuje|[źz]r[óo]d[łl]|quote|zitat|quelle)/iu }
];
const functionRole = (text: string): string => FUNCTION_WORDS.find((f) => f.re.test(text))?.role ?? 'develop';

/** Zeilen der Notizen mit einer Beschriftung — und welches Feld sie bekommen. */
const NOTE_FIELDS: readonly { readonly field: string; readonly re: RegExp }[] = [
  { field: 'purpose', re: /^(zadanie|cel|purpose|task|zweck|aufgabe)$/iu },
  { field: 'why', re: /^(dlaczego\s+tu|uzasadnienie|why\s+here|warum\s+hier)$/iu },
  { field: 'sources', re: /^([źz]r[óo]d[łl]a|sources|quellen|literatura|literature)$/iu },
  { field: 'decisions', re: /^(decyzj[ae]|decisions?|entscheidung(en)?)$/iu },
  { field: 'questions', re: /^(pytani[ae]|otwarte\s+pytani[ae]|questions?|open\s+questions?|offene\s+fragen?|fragen?)$/iu },
  { field: 'targetPages', re: /^(bud[żz]et|strony|pages|budget|seiten)$/iu }
];

const EMPTY = /^[\s—–-]*$/u;
const splitWords = (value: string): string[] => value.split(/[,;]/u).map((w) => w.trim()).filter((w) => w !== '' && !EMPTY.test(w));

/** Ein Wort als Eintrag des Wissens: das Etikett, eine Form, oder gebeugt — eindeutig, sonst keiner. */
function resolver(knowledge: WorkKnowledge, lang: InflectLang): (word: string) => { id: string; label: string } | null {
  const exact = new Map<string, { id: string; label: string }[]>();
  const all = knowledge.all().filter((e) => e.phaseOf === undefined);
  for (const e of all) for (const f of formsOf(e)) exact.set(norm(f), [...(exact.get(norm(f)) ?? []), { id: e.id, label: e.label }]);
  const patterns = all.map((e) => ({ e, re: inflectedPattern(formsOf(e), lang) })).filter((p) => p.re !== null);
  return (word) => {
    const hit = exact.get(norm(word));
    if (hit !== undefined && hit.length === 1) return hit[0];
    const found = patterns.filter((p) => p.re!.test(word) && word.trim().split(/\s+/u).length <= p.e.label.split(/\s+/u).length + 1);
    return found.length === 1 ? { id: found[0].e.id, label: found[0].e.label } : null;
  };
}

/** DER PROBELAUF: was die Migration eines Werks täte. */
export function planMigration(model: WorkModel, look: WorkLook, knowledge: WorkKnowledge, lang: InflectLang): MigrationPlan {
  const project = model.project;
  const nodes = allNodes(model).filter((n) => !n.virtual);
  const entryOf = (id: string) => look.get(id);
  const patch = new Map<string, EntryData>();
  const dataOf = (node: WorkNode): EntryData => patch.get(node.id) ?? { ...(entryOf(node.id)?.data ?? {}) };
  const set = (node: WorkNode, data: EntryData) => patch.set(node.id, data);

  /* 1. Texte ihren Knoten zuordnen — über den Titel, sonst über den Schlüssel ohne „tekst". */
  const linked = new Set(nodes.map((n) => n.text).filter((x): x is string => x !== null));
  const texts = look.all().filter((e) => e.kind === 'text' && ids(e.data, 'project').includes(project.id) && !linked.has(e.id));
  const byTitle = new Map<string, WorkNode[]>();
  const byKey = new Map<string, WorkNode>();
  for (const n of nodes) {
    if (n.text !== null) continue;
    byTitle.set(norm(n.title), [...(byTitle.get(norm(n.title)) ?? []), n]);
    if (n.key !== undefined) byKey.set(keyCore(n.key), n);
  }
  const attach: { text: string; textTitle: string; node: string; nodeTitle: string; by: 'title' | 'key' }[] = [];
  const textOfNode = new Map<string, LibEntry>();
  for (const n of nodes) { const t = n.text === null ? undefined : entryOf(n.text); if (t !== undefined) textOfNode.set(n.id, t); }
  for (const text of texts) {
    const title = norm(str(text.data, 'title'));
    const sameTitle = (byTitle.get(title) ?? []).filter((n) => !textOfNode.has(n.id));
    const node = sameTitle.length === 1 ? sameTitle[0] : text.key === undefined ? undefined : byKey.get(keyCore(text.key));
    if (node === undefined || textOfNode.has(node.id)) continue;
    textOfNode.set(node.id, text);
    attach.push({ text: text.id, textTitle: str(text.data, 'title'), node: node.id, nodeTitle: node.title, by: sameTitle.length === 1 ? 'title' : 'key' });
  }
  /* 2. Doppelt: ein Knoten, dessen Teile darunter eigene Texte haben — sein Text ist ihr Ganzes. Der Text gehört den Teilen. */
  const duplicates: { text: string; textTitle: string; node: string; parts: number }[] = [];
  for (const n of nodes) {
    const own = textOfNode.get(n.id);
    if (own === undefined) continue;
    const parts = subtree(n).slice(1).filter((c) => textOfNode.has(c.id)).length;
    if (parts === 0) continue;
    duplicates.push({ text: own.id, textTitle: str(own.data, 'title'), node: n.id, parts });
    textOfNode.delete(n.id);
    const i = attach.findIndex((a) => a.node === n.id);
    if (i >= 0) attach.splice(i, 1);
  }
  for (const a of attach) { const n = model.nodes.get(a.node)!; set(n, { ...dataOf(n), text: a.text }); }
  for (const d of duplicates) {
    const n = model.nodes.get(d.node)!;
    if (n.text === d.text) { const data = dataOf(n); delete data.text; set(n, data); }
  }

  /* 3. Begriffe aus Listen von Wörtern — Felder eines Rodzaj tekstu und beschriftete Zeilen der Notizen. */
  const resolve = resolver(knowledge, lang);
  const marks: { node: string; entity: string; label: string; role: MarkRole; from: string }[] = [];
  const unresolved: { node: string; word: string; role: MarkRole }[] = [];
  const addWords = (n: WorkNode, role: MarkRole, words: readonly string[], from: string) => {
    const data = dataOf(n);
    const have = itemsOf(data, 'marks');
    const next = [...have];
    for (const w of words) {
      const hit = resolve(w);
      if (hit === null) { unresolved.push({ node: n.id, word: w, role }); continue; }
      if (next.some((m) => m.entry === hit.id && m.role === role)) continue;
      next.push({ entry: hit.id, role });
      marks.push({ node: n.id, entity: hit.id, label: hit.label, role, from });
    }
    if (next.length !== have.length) set(n, { ...data, marks: next });
  };
  const typeCache = new Map<string, { key: string; label: string; type: string }[]>();
  const fieldsOfType = (id: string) => {
    if (!typeCache.has(id)) {
      const type = entryOf(id);
      typeCache.set(id, type?.kind === 'texttype' && Array.isArray(type.data.fields)
        ? (type.data.fields as Record<string, unknown>[]).map((f) => ({ key: String(f.key ?? ''), label: String(f.label ?? ''), type: String(f.type ?? '') })) : []);
    }
    return typeCache.get(id)!;
  };
  for (const n of nodes) {
    const text = textOfNode.get(n.id);
    if (text === undefined) continue;
    const typeId = ids(text.data, 'textType')[0];
    if (typeId === undefined) continue;
    for (const f of fieldsOfType(typeId)) {
      const role = roleOfLabel(f.label) ?? roleOfLabel(f.key);
      if (role === null) continue;
      const raw = text.data[f.key];
      const words = Array.isArray(raw) ? raw.map(String) : typeof raw === 'string' ? splitWords(raw) : [];
      if (words.length > 0) addWords(n, role, words.flatMap(splitWords), f.label || f.key);
    }
  }

  /* 4. Beschriftete Zeilen der Notizen: Rollen werden Marken, andere ein eigenes Feld; der Rest bleibt in den Notizen. */
  const notes: { node: string; field: string; value: string }[] = [];
  for (const n of nodes) {
    if (n.notes.trim() === '') continue;
    const keep: string[] = [];
    let changed = false;
    let data = dataOf(n);
    for (const line of n.notes.split('\n')) {
      const m = /^\s*([^:]{2,48}?)\s*(?:\([^)]*\))?\s*:\s*(.+)$/u.exec(line);
      if (m === null) { keep.push(line); continue; }
      const label = m[1].trim();
      const value = m[2].trim();
      const role = roleOfLabel(label.split(/[/]/u)[0]) ?? roleOfLabel(label.split(/[/]/u).pop() ?? '');
      if (role !== null) {
        set(n, data);
        if (!EMPTY.test(value)) addWords(n, role, splitWords(value), label);
        data = dataOf(n);
        changed = true;
        continue;
      }
      const target = NOTE_FIELDS.find((f) => f.re.test(label))?.field;
      if (target === undefined || EMPTY.test(value)) { keep.push(line); continue; }
      if (target === 'purpose') { if (str(data, 'purpose').trim() === '') data = { ...data, purpose: value }; else { keep.push(line); continue; } }
      else if (target === 'why') data = { ...data, why: [str(data, 'why'), value].filter(Boolean).join('\n') };
      else if (target === 'targetPages') { const num = Number(value.replace(',', '.').replace(/[^0-9.]/gu, '')); if (Number.isFinite(num) && num > 0) data = { ...data, targetPages: num }; else { keep.push(line); continue; } }
      else if (target === 'sources') data = { ...data, sources: [...itemsOf(data, 'sources'), { note: value }] };
      else if (target === 'decisions') data = { ...data, decisions: [...itemsOf(data, 'decisions'), { text: value }] };
      else if (target === 'questions') data = { ...data, questions: [...itemsOf(data, 'questions'), { text: value }] };
      notes.push({ node: n.id, field: target, value });
      changed = true;
    }
    if (changed) {
      const rest = keep.join('\n').trim();
      data = { ...data };
      if (rest === '') delete data.notes; else data.notes = rest;
      set(n, data);
    }
  }

  /* 5. Kopien: Kernsatz oder „bringt" gleich dem Zweck (auch mit einem vorangestellten „Cel:"). */
  const filler: { node: string; fields: string[] }[] = [];
  const bare = (s: string) => norm(s.replace(/^\s*(cel|purpose|zweck|zadanie|task)\s*:\s*/iu, ''));
  for (const n of nodes) {
    const data = dataOf(n);
    const purpose = bare(str(data, 'purpose'));
    if (purpose === '') continue;
    const fields = ['synopsis', 'brings'].filter((k) => str(data, k).trim() !== '' && bare(str(data, k)) === purpose);
    if (fields.length === 0) continue;
    const next = { ...data };
    for (const k of fields) delete next[k];
    set(n, next);
    filler.push({ node: n.id, fields });
  }

  /* 6. Eine Sammelrolle (eigene Rolle, „darf alles", auf mindestens der Hälfte einer Ebene): die Funktion aus Wort und Zweck. */
  const roles: { node: string; from: string; to: string }[] = [];
  const byDepth = new Map<number, WorkNode[]>();
  for (const n of nodes) byDepth.set(n.depth, [...(byDepth.get(n.depth) ?? []), n]);
  for (const [, level] of byDepth) {
    const counts = new Map<string, number>();
    for (const n of level) counts.set(n.role, (counts.get(n.role) ?? 0) + 1);
    for (const [value, count] of counts) {
      const role = roleOf(model, value);
      if (role === undefined || !role.own || role.brings !== 'any' || count < Math.max(2, level.length / 2)) continue;
      for (const n of level.filter((x) => x.role === value)) {
        const text = textOfNode.get(n.id);
        const fn = [text === undefined ? '' : str(text.data, 'funkcja'), text === undefined ? '' : str(text.data, 'function'), n.purpose, n.title].join(' ');
        const to = functionRole(fn);
        set(n, { ...dataOf(n), role: to });
        roles.push({ node: n.id, from: value, to });
      }
    }
  }

  /* 7. Regeln, die man prüfen kann. */
  const rules = rulesOf(model, look).map((r) => ({ r, s: suggestCheck(r) })).filter((x) => x.s !== null)
    .map(({ r, s }) => ({ rule: r.id, text: r.rule, check: s!.check, param: s!.param }));

  const saves: SaveInput[] = [];
  for (const [id, data] of patch) {
    const e = entryOf(id);
    if (e === undefined || JSON.stringify(e.data) === JSON.stringify(data)) continue;
    saves.push({ id, kind: 'node', ...(e.key === undefined ? {} : { key: e.key }), data });
  }
  for (const r of rules) {
    const e = entryOf(r.rule);
    if (e !== undefined) saves.push({ id: e.id, kind: 'rule', ...(e.key === undefined ? {} : { key: e.key }), data: { ...e.data, check: r.check, ...(r.param === '' ? {} : { param: r.param }) } });
  }
  return { attach, duplicates, marks, unresolved, roles, filler, notes, rules, saves };
}

/** Wie viele Wörter Prosa ein Werk mit der Migration hätte (für den Bericht: „vorher 0, danach 48 000"). */
export function proseWords(model: WorkModel, look: WorkLook, plan?: MigrationPlan): number {
  const attached = new Map((plan?.attach ?? []).map((a) => [a.node, a.text]));
  const dropped = new Set((plan?.duplicates ?? []).map((d) => d.node));
  let sum = 0;
  for (const n of allNodes(model)) {
    if (dropped.has(n.id)) continue;
    const id = attached.get(n.id) ?? n.text;
    const text = id === null || id === undefined ? undefined : look.get(id);
    if (text?.kind === 'text') sum += wordCount(str(text.data, 'body'));
  }
  return sum;
}
