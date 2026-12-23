/**
 * 0137 — ÄNDERUNGEN AM ENTWURF einer Wspólnota, rein: was die Oberfläche (Karte, Liste, die fünf
 * Schritte, Osoby) am Dokument tut. Gespeichert wird erst mit „Zapisz zmiany" — über denselben Import
 * mit Vorschau wie ein JSON (`communityImport.ts`).
 */

import { freeKey } from '../areas/areaJson';
import { flatten, setSetting, slug, type Blueprint, type CommunityDoc, type Person, type PersonPlace, type Position, type Unit } from './community';

/** Eine Einheit im Baum ändern. */
export function updateUnit(doc: CommunityDoc, key: string, change: (u: Unit) => Unit): CommunityDoc {
  const walk = (u: Unit): Unit => {
    const here = u.key === key ? change(u) : u;
    return here.units === undefined ? here : { ...here, units: here.units.map(walk) };
  };
  return { ...doc, unit: walk(doc.unit) };
}

export const setUnitSetting = (doc: CommunityDoc, key: string, path: string, value: unknown): CommunityDoc =>
  updateUnit(doc, key, (u) => {
    const settings = setSetting(u.settings, path, value);
    const { settings: _old, ...rest } = u;
    return Object.keys(settings).length === 0 ? rest : { ...rest, settings };
  });

/** Ein freier Schlüssel: „krag-4", „krag-4-2" … */
function freeUnitKey(doc: CommunityDoc, name: string): string {
  return freeKey(slug(name), new Set(flatten(doc.unit).map((u) => u.unit.key)), 40);
}

export function addUnit(doc: CommunityDoc, parentKey: string, unit: Omit<Unit, 'key'> & { key?: string }): CommunityDoc {
  const key = unit.key ?? freeUnitKey(doc, unit.name);
  return updateUnit(doc, parentKey, (p) => ({ ...p, units: [...(p.units ?? []), { ...unit, key }] }));
}

/** Darf `key` unter `target`? Nicht unter sich selbst und nicht unter etwas in sich. */
export function mayMove(doc: CommunityDoc, key: string, target: string): boolean {
  if (key === target || key === doc.unit.key) return false;
  const t = flatten(doc.unit).find((u) => u.unit.key === target);
  return t !== undefined && !t.path.includes(key);
}

/** Umhängen im Entwurf — beim Speichern hängt der Import den Bereich um (`setParent`). */
export function moveUnit(doc: CommunityDoc, key: string, target: string): CommunityDoc {
  if (!mayMove(doc, key, target)) return doc;
  const moving = flatten(doc.unit).find((u) => u.unit.key === key)!.unit;
  const cut = (u: Unit): Unit => (u.units === undefined ? u : { ...u, units: u.units.filter((c) => c.key !== key).map(cut) });
  const without = { ...doc, unit: cut(doc.unit) };
  return updateUnit(without, target, (t) => ({ ...t, units: [...(t.units ?? []), moving] }));
}

/** Auflösen (oder zurücknehmen): der Bereich bleibt, die Wspólnota verwaltet ihn nicht mehr. */
export const removeUnit = (doc: CommunityDoc, key: string, remove = true): CommunityDoc =>
  key === doc.unit.key ? doc : updateUnit(doc, key, (u) => {
    const { remove: _r, ...rest } = u;
    return remove ? { ...rest, remove: true } : rest;
  });

/** „Zapisz jako plan budowy": Art, Positionen, Einstellungen und Teile der Einheit — die Einheit nimmt ihn gleich. */
export function saveAsBlueprint(doc: CommunityDoc, unitKey: string, name: string): CommunityDoc {
  const u = flatten(doc.unit).find((x) => x.unit.key === unitKey)?.unit;
  if (u === undefined) return doc;
  const key = freeKey(slug(name), new Set(doc.blueprints.map((b) => b.key)), 40);
  const from = doc.blueprints.find((b) => b.key === u.from);
  const bp: Blueprint = {
    key, name,
    kind: u.kind ?? from?.kind,
    positions: [...new Set([...(from?.positions ?? []), ...(u.positions ?? [])])],
    settings: { ...(from?.settings ?? {}), ...(u.settings ?? {}) },
    ...(u.council ?? from?.council ? { council: u.council ?? from?.council } : {}),
    ...(u.extra ?? from?.extra ? { extra: { ...(from?.extra ?? {}), ...(u.extra ?? {}) } } : {})
  };
  const withBp = { ...doc, blueprints: [...doc.blueprints, bp] };
  return updateUnit(withBp, unitKey, (x) => {
    const { settings: _s, positions: _p, kind: _k, council: _c, extra: _e, ...rest } = x;
    return { ...rest, from: key };
  });
}

export function upsertPosition(doc: CommunityDoc, position: Position): CommunityDoc {
  const i = doc.positions.findIndex((p) => p.key === position.key);
  const positions = [...doc.positions];
  if (i >= 0) positions[i] = position; else positions.push(position);
  return { ...doc, positions };
}

export function freePositionKey(doc: CommunityDoc, name: string): string {
  return freeKey(slug(name, 32), new Set(doc.positions.map((p) => p.key)), 32);
}

/** Positionen einer Einheit: welche gelten (ohne die aus dem Plan doppelt zu schreiben). */
export const setUnitPositions = (doc: CommunityDoc, unitKey: string, keys: readonly string[]): CommunityDoc =>
  updateUnit(doc, unitKey, (u) => {
    const fromPlan = new Set(doc.blueprints.find((b) => b.key === u.from)?.positions ?? []);
    return { ...u, positions: keys.filter((k) => !fromPlan.has(k)) };
  });

export function upsertPerson(doc: CommunityDoc, person: Omit<Person, 'key'> & { key?: string }): CommunityDoc {
  const key = person.key ?? freeKey(slug(person.name), new Set(doc.persons.map((p) => p.key)), 40);
  const i = doc.persons.findIndex((p) => p.key === key);
  const persons = [...doc.persons];
  const next = { ...person, key };
  if (i >= 0) persons[i] = next; else persons.push(next);
  return { ...doc, persons };
}

export const setPlaces = (doc: CommunityDoc, personKey: string, places: readonly PersonPlace[]): CommunityDoc =>
  ({ ...doc, persons: doc.persons.map((p) => (p.key === personKey ? { ...p, places } : p)) });

export const removePerson = (doc: CommunityDoc, personKey: string, remove = true): CommunityDoc =>
  ({ ...doc, persons: doc.persons.map((p) => {
    if (p.key !== personKey) return p;
    const { remove: _r, merged: _m, ...rest } = p;
    return remove ? { ...rest, remove: true } : rest;
  }) });

/** Was `addPeople` dazu sagt: neue Einträge mit gleichem (oder fast gleichem) Namen wie vorhandene, und unbekannte „@schlüssel". */
export interface AddedPeople {
  readonly doc: CommunityDoc;
  /** Ein neuer Eintrag, dessen Name schon vorkommt — es bleibt ein eigener Mensch, bis jemand ausdrücklich zusammenlegt. */
  readonly alike: readonly { readonly added: string; readonly name: string; readonly existing: readonly string[] }[];
  /** „@schlüssel", den es nicht gibt — übergangen. */
  readonly unknown: readonly string[];
}

/**
 * Viele Namen auf einmal (eine Zeile je Person) auf eine Position — „najpierw grupą”.
 *
 * 2026-12-23 — B7: eine Zeile ist ein NEUER Mensch, auch wenn sein Name schon vorkommt (das gibt nur einen Hinweis,
 * `alike`). Einen vorhandenen meint nur „@schlüssel" — die ausdrückliche Wahl.
 */
export function addPeople(doc: CommunityDoc, unitKey: string, positionKey: string, names: string): AddedPeople {
  let out = doc;
  const alike: { added: string; name: string; existing: string[] }[] = [];
  const unknown: string[] = [];
  const place = { unit: unitKey, position: positionKey };
  for (const line of names.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== '')) {
    if (line.startsWith('@')) {
      const had = out.persons.find((p) => p.key === line.slice(1) && p.remove !== true);
      if (had === undefined) { unknown.push(line); continue; }
      if (!had.places.some((pl) => pl.unit === unitKey && pl.position === positionKey)) out = setPlaces(out, had.key, [...had.places, place]);
      continue;
    }
    const name = line.slice(0, 120);
    const existing = out.persons.filter((p) => p.remove !== true && slug(p.name) === slug(name)).map((p) => p.key);
    const key = freeKey(slug(name), new Set(out.persons.map((p) => p.key)), 40);
    out = upsertPerson(out, { key, name, places: [place] });
    if (existing.length > 0) alike.push({ added: key, name, existing });
  }
  return { doc: out, alike, unknown };
}

/**
 * Gleiche oder fast gleiche Namen (derselbe Schlüssel aus dem Namen: „Wójcik" / „Wojcik") unter verschiedenen
 * Einträgen — nur ein Hinweis; ob es derselbe Mensch ist, sagt der Mensch (`mergePersons`).
 */
export function sameNames(doc: CommunityDoc): { readonly name: string; readonly keys: readonly string[] }[] {
  const groups = new Map<string, Person[]>();
  for (const p of doc.persons) {
    if (p.remove === true || p.name.trim() === '') continue;
    const k = slug(p.name);
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  return [...groups.values()].filter((g) => g.length > 1).map((g) => ({ name: g[0].name, keys: g.map((p) => p.key) }));
}

/**
 * B7 — ZWEI EINTRÄGE DESSELBEN MENSCHEN ZUSAMMENLEGEN, ausdrücklich: `from` geht in `into` auf (Plätze dazu, Felder
 * von `into` gehen vor). `link`: was mit dem persönlichen Link von `from` geschieht — `keep` (bleibt als weiterer Link
 * derselben Person) oder `revoke` (endet beim Speichern). `null`: `from` war noch nie gespeichert (kein Link, keine
 * Spur) — dann verschwindet der Eintrag ganz.
 */
export function mergePersons(doc: CommunityDoc, into: string, from: string, link: 'keep' | 'revoke' | null): CommunityDoc {
  const a = doc.persons.find((p) => p.key === into && p.remove !== true);
  const b = doc.persons.find((p) => p.key === from);
  if (a === undefined || b === undefined || into === from) return doc;
  const places = [...a.places];
  for (const pl of b.places) if (!places.some((x) => x.unit === pl.unit && x.position === pl.position)) places.push(pl);
  const fields = { ...(b.fields ?? {}), ...(a.fields ?? {}) };
  const merged: Person = { ...a, places, ...(Object.keys(fields).length === 0 ? {} : { fields }), ...(a.pair === undefined && b.pair !== undefined && b.pair !== into ? { pair: b.pair } : {}) };
  const persons: Person[] = [];
  for (const p of doc.persons) {
    if (p.key === into) persons.push(merged);
    else if (p.key === from) { if (link !== null) persons.push({ key: b.key, name: b.name, places: [], remove: true, merged: { into, link } }); }
    else persons.push(p.pair === from ? { ...p, pair: into } : p);
  }
  return { ...doc, persons };
}

/** Ob ein Entwurf gegenüber dem Gespeicherten Änderungen hat (für den Knopf). */
export const changed = (a: CommunityDoc | null, b: CommunityDoc): boolean => a === null || JSON.stringify(a) !== JSON.stringify(b);
