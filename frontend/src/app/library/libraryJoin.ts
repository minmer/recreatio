/**
 * 2026-12-10 — BIBLIOTHEKEN ZUSAMMENLEGEN (Eigentümer: „verschiedene Bibliotheken in eine andere, schon bestehende integrieren").
 *
 * Alles aus `from` zieht nach `into`, Eintrag für Eintrag, mit seiner Kennung (`moveTo`, `moveHeavyTo`): jeder Verweis — ein
 * Zitat auf sein Werk, ein Text auf sein Werk, ein Skryptorium, eine Baza wiedzy — zeigt danach weiter auf dasselbe. Zuerst die
 * Teile der Texte, dann die übrigen Einträge (ein Verzeichnis findet seine Teile über die Nachbarn auch dazwischen).
 *
 * Danach: Werke, die SICHER dieselben sind (dieselbe ISBN, ISMN oder DOI — `duplicatePairs` mit `sure`), werden zusammengeführt
 * (`mergeInto`: Verweise auf den Aufgehenden zeigen auf den Bleibenden, sein Schlüssel wird ein alter Schlüssel), AUSSER beide
 * haben einen vollen Text — zwei Texte einer Ausgabe entscheidet der Mensch. Unsichere Paare (gleicher Titel) bleiben für den
 * Reiter „Duplikaty". Andere Ausgaben (Verlag, Jahr, Übersetzung) sind eigene Werke mit `editionOf` und bleiben getrennt.
 *
 * Geht ein Eintrag nicht, geht der Rest weiter; der Bericht nennt ihn. Nochmals aufgerufen, macht es mit dem weiter, was blieb.
 */

import { t } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { entryTitle } from './libraryKinds';
import { duplicatePairs } from './libraryDuplicates';
import type { LibraryStore } from './libraryStore';
import { readManifest, TEXT_KIND } from './sourceText';

export interface JoinReport {
  readonly moved: number;
  readonly parts: number;
  /** Schlüssel, die drüben schon vergeben waren: das Zitieren mit dem alten geht weiter (alter Schlüssel). */
  readonly keysChanged: readonly { readonly from: string; readonly to: string }[];
  readonly merged: number;
  /** Sichere Paare, die nicht zusammengeführt wurden (beide mit Text). */
  readonly keptApart: readonly string[];
  /** Vorschläge für den Reiter „Duplikaty" (gleicher Titel, gleicher Name). */
  readonly unsure: number;
  readonly failed: readonly { readonly title: string; readonly error: string }[];
}

export type JoinStage = (done: number, total: number) => void;

export async function joinLibrary(from: LibraryStore, into: LibraryStore, stage: JoinStage = () => undefined): Promise<JoinReport> {
  if (from === into) throw new WorkspaceError(t('library.join.same'));
  await Promise.all([from.sync(), into.sync()]);
  const heavy = from.heavyIds();
  const light = from.all().map((e) => e.id);
  const total = heavy.length + light.length;
  const before = new Set(into.all().map((e) => e.id));
  const failed: { title: string; error: string }[] = [];
  const keysChanged: { from: string; to: string }[] = [];
  let done = 0;
  let parts = 0;
  let moved = 0;
  const why = (e: unknown) => (e instanceof Error ? e.message : String(e));
  for (const id of heavy) {
    try { await from.moveHeavyTo(id, into); parts += 1; } catch (e) { failed.push({ title: id, error: why(e) }); }
    stage(++done, total);
  }
  for (const id of light) {
    const entry = from.get(id);
    if (entry === undefined || entry.libraryId !== from.libraryId) { stage(++done, total); continue; }
    try {
      const r = await from.moveTo(id, into);
      moved += 1;
      if (r.keyChanged && r.from !== undefined && r.entry.key !== undefined) keysChanged.push({ from: r.from, to: r.entry.key });
    } catch (e) {
      failed.push({ title: entryTitle(entry, from), error: why(e) });
    }
    stage(++done, total);
  }

  /* Sicher dieselben Werke (eines kam neu herein): zusammenführen — ausser beide haben einen Text. */
  const hasText = (workId: string) => into.all().some((e) => e.kind === TEXT_KIND && readManifest(e.data).work === workId);
  const pairs = duplicatePairs(into.all().filter((e) => e.kind === 'work' || e.kind === 'person'));
  let merged = 0;
  const keptApart: string[] = [];
  const gone = new Set<string>();
  for (const p of pairs) {
    if (!p.sure || gone.has(p.a) || gone.has(p.b) || before.has(p.a) === before.has(p.b)) continue;
    const keep = before.has(p.a) ? p.a : p.b;
    const drop = keep === p.a ? p.b : p.a;
    const a = into.get(keep);
    const b = into.get(drop);
    if (a === undefined || b === undefined) continue;
    if (hasText(keep) && hasText(drop)) { keptApart.push(`${entryTitle(a, into)} — ${entryTitle(b, into)}`); continue; }
    /* Hat nur der Hereingekommene einen Text: der Text zieht mit (mergeInto schreibt seine Werk-Kennung um). */
    try {
      await into.mergeInto(keep, drop);
      gone.add(drop);
      merged += 1;
    } catch (e) {
      failed.push({ title: entryTitle(b, into), error: why(e) });
    }
  }
  const unsure = duplicatePairs(into.all().filter((e) => e.kind === 'work' || e.kind === 'person')).filter((p) => !p.sure).length;
  return { moved, parts, keysChanged, merged, keptApart, unsure, failed };
}
