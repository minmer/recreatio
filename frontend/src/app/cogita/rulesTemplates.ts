/**
 * 2026-12-07 — VORLAGEN DER REGELN STATT VOREINSTELLUNGEN (Eigentümer: „keine fertigen Voreinstellungen mehr; was man einstellt, als
 * Vorlage speichern und im ganzen Bereich wiederverwenden").
 * <code>
 *   Vorlage     ein Dokument der Art `rules` einer Baza: {name, rules, contest?: {mode: live|race, theme, raceMinutes}} — ältere Dokumente
 *               (aus Voreinstellungen, mit `preset`, `mode: simultaneous`, `hostView` …) werden ebenso gelesen
 *   gespeichert in der Baza, in der man die Zawody anlegt (nur, wer dort schreibt)
 *   angeboten   die Vorlagen dieser Baza (und ihrer Quellen) und JEDER anderen Baza wiedzy desselben Bereichs, die dieses Konto lesen
 *               kann (`readableBases`, nur lesend geöffnet: ihre Dokumente `rules`)
 *   ändern      umbenennen, überschreiben, löschen — nur die eigenen der Baza (Ustawienia → Zasady sesji; im Fenster der Zawody
 *               überschreiben)
 * </code>
 */

import type { Me } from '../core/me';
import { isObject } from '../core/jsonKit';
import { storeOf } from '../library/libraryStore';
import { readRules, type LiveRules } from './rules';
import type { CogitaLibrary } from './store';
import { readableBases } from './worlds';

/** Was eine Vorlage über die Zawody selbst sagt (Art, Aussehen, Dauer eines Rennens) — roh, `ContestSetup` liest es. */
export interface ContestPart {
  readonly mode?: unknown;
  readonly theme?: unknown;
  readonly raceMinutes?: unknown;
}

export interface RulesTemplate {
  readonly id: string;
  /** Die Baza, in der sie liegt. */
  readonly libraryId: string;
  /** Der Name dieser Baza — leer: die eigene. */
  readonly baseName: string;
  /** Der Name der Vorlage — leer, wenn keiner gespeichert ist. */
  readonly name: string;
  readonly rules: LiveRules;
  readonly contest: ContestPart | null;
  /** Liegt in DIESER Baza (darf hier überschrieben, umbenannt, gelöscht werden — wenn man hier schreibt). */
  readonly own: boolean;
  /** Das ganze Dokument (beim Überschreiben bleibt, was die App nicht kennt). */
  readonly data: Readonly<Record<string, unknown>>;
}

const nameOf = (data: Readonly<Record<string, unknown>>): string => (typeof data.name === 'string' ? data.name.trim() : '');

export function readTemplate(entry: { readonly id: string; readonly data: Readonly<Record<string, unknown>> }, libraryId: string, baseName: string, own: boolean): RulesTemplate {
  const d = entry.data;
  return { id: entry.id, libraryId, baseName, name: nameOf(d), rules: readRules(d.rules), contest: isObject(d.contest) ? (d.contest as ContestPart) : null, own, data: d };
}

/** Die Vorlagen dieser Baza — die eigenen zuerst, dann die ihrer Quellen (mit deren Namen). */
export function baseTemplates(lib: CogitaLibrary): RulesTemplate[] {
  const all = lib.docs('rules').map((e) => {
    const own = lib.isOwn(e.id);
    const from = lib.origin(e.id);
    return readTemplate(e, own ? lib.libraryId : from?.libraryId ?? lib.libraryId, own ? '' : from?.name ?? '', own);
  });
  return [...all.filter((x) => x.own), ...all.filter((x) => !x.own)];
}

/**
 * DIE VORLAGEN DES GANZEN BEREICHS: die dieser Baza, dann die jeder anderen lesbaren Baza wiedzy desselben Bereichs (je Baza nach dem
 * Namen). Eine Baza, die sich nicht öffnen lässt, fehlt einfach. Ohne Konto: nur die dieser Baza.
 */
export async function areaTemplates(me: Me | null, lib: CogitaLibrary): Promise<RulesTemplate[]> {
  const out = baseTemplates(lib);
  if (me === null) return out;
  const seen = new Set(out.map((x) => x.id));
  const rows = (await readableBases(me).catch(() => [])).filter((r) => r.areaId === lib.areaId && r.libraryId !== lib.libraryId);
  const found = await Promise.all(rows.map(async (row) => {
    try {
      const store = storeOf(me.ring, row);
      await store.sync();
      return store.all().filter((e) => e.kind === 'rules').map((e) => readTemplate(e, row.libraryId, row.name, false));
    } catch {
      return [];
    }
  }));
  for (const list of found) {
    for (const x of list.sort((a, b) => a.name.localeCompare(b.name))) {
      if (seen.has(x.id)) continue;
      seen.add(x.id);
      out.push(x);
    }
  }
  return out;
}

/** Das Dokument einer Vorlage: was schon da war (unbekannte Schlüssel bleiben), Name, Regeln und — aus den Zawody — Art und Aussehen. */
export function templateData(was: Readonly<Record<string, unknown>> | undefined, name: string, rules: LiveRules, contest?: { readonly mode: string; readonly theme: string; readonly raceMinutes: number }): Record<string, unknown> {
  /* Ohne `_`-Schlüssel (der Name aus einem Import): beim Überschreiben stellt `saveDoc` die eigenen wieder her, eine Kopie trägt keine fremden. */
  const base: Record<string, unknown> = Object.fromEntries(Object.entries(was ?? {}).filter(([key]) => !key.startsWith('_')));
  /* Was eine alte Voreinstellung mitbrachte, gilt nicht mehr, sobald man die Regeln selbst speichert. */
  delete base.preset;
  return { ...base, name: name.trim(), rules: readRules(rules), ...(contest === undefined ? {} : { contest: { mode: contest.mode, theme: contest.theme, raceMinutes: contest.raceMinutes } }) };
}

/** Eine eigene Vorlage mit diesem Namen (ohne Gross/klein) — zum Überschreiben statt einer zweiten gleichnamigen. */
export const ownNamed = (list: readonly RulesTemplate[], name: string): RulesTemplate | undefined =>
  list.find((x) => x.own && x.name.toLocaleLowerCase() === name.trim().toLocaleLowerCase());
