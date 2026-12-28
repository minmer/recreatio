/**
 * Was die Kästen des Skryptorium von ihm wissen müssen (2026-10-23): wohin
 * eine Art gehört (der Reiter) und wie es seine Einträge als JSON nimmt und
 * gibt — mit Nauka, soweit die Linse sie schon sieht.
 *
 * 2026-12-06 (C49) — ein Dokument mit dem Abschnitt `knowledge` plant beide Teile in einem Zug (`work/combinedImport.ts`):
 * die Bazy wiedzy sind die, die die Linse geöffnet hat (jede lesbare; schreiben darf nur, wer dort schreibt — sonst sagt es
 * der Zapis). Ohne den Abschnitt ist es der gewöhnliche Import des Skryptorium.
 */

import { CogitaLibrary } from '../cogita/store';
import type { EntryFormat } from '../library/LibraryEntryBoxes';
import { loadedStores, type LibraryStore } from '../library/libraryStore';
import { PUBLICATION_KIND } from '../library/libraryKinds';
import type { NamePlace } from '../library/findName';
import { holdBackPlan, privateCircleOf } from '../library/heldAside';
import { knowledgePlace, storePlaces } from '../library/namePlaces';
import { entryByNameIn, entryRefIn, kindRefIn, passageLookIn, type ScriptoriumLens } from './lens';
import { exportScriptorium, scriptoriumDescription } from './scriptoriumJson';
import { candidateOf, knowledgeSectionDescription, planCombinedImport, type KnowledgeCandidate } from './work/combinedImport';

/** Die Liste, zu der eine Art gehört (`#/workspace/scriptorium/<id>/<reiter>`). */
/* 2026-11-15 — Knoten, Regeln und Vorlagen stehen im Werk ihres Projekts (`work/`); ihre Liste ist die der Projekte. */
export const SCRIPTORIUM_TAB: Readonly<Record<string, string>> = { text: 'teksty', delivery: 'wyglaszenia', project: 'projekty', texttype: 'rodzaje', node: 'projekty', rule: 'reguly', unittemplate: 'szablony' };

/** Je Speicher einer Baza EINE Bibliothek zum Schreiben — die Vorschau plant bei jeder Änderung neu, ohne neu zu rechnen. */
const OPENED = new WeakMap<LibraryStore, CogitaLibrary>();

/** Die Bazy wiedzy der Linse als Ziele des Abschnitts `knowledge` — jede mit ihren erklärten Quellen, soweit die Linse sie hat. */
function basesIn(lens: ScriptoriumLens | null): () => readonly KnowledgeCandidate[] {
  return () => {
    if (lens === null) return [];
    const all = lens.sourceList();
    return all.filter((s) => s.kind === 'knowledge').map((s) => {
      let lib = OPENED.get(s.store);
      if (lib === undefined) {
        lib = new CogitaLibrary(s.store, true);
        const declared = new Set(lib.settings().sources.map((x) => x.id));
        lib.setSources(all.filter((x) => declared.has(x.store.libraryId)));
        OPENED.set(s.store, lib);
      }
      return candidateOf(lib, s.name);
    });
  };
}

/**
 * 2026-12-25 — WHERE A NAME OF THE IMPORT MAY POINT (`library/findName.ts`): the neighbours of this Scriptorium (the Library,
 * Liturgia, other Scriptoria open here) and every knowledge base of the lens, with its lasting name for `@@handle:@name`.
 * This Scriptorium itself is added by the planner.
 */
function placesIn(store: LibraryStore, lens: ScriptoriumLens | null): () => readonly NamePlace[] {
  return () => [
    ...storePlaces(store, true).slice(1),
    ...basesIn(lens)().map((c) => knowledgePlace(c.open(), c.name, c.handle))
  ];
}

/**
 * 2026-12-23 — HAS IT A PUBLICATION? Publications lie in the Scriptoria of public areas (`sermons/publish.ts`); every one this browser
 * has open counts (the sermon desk opens them). An import never removes such an entry.
 */
function publishedIn(store: LibraryStore): (id: string) => boolean {
  const sources = new Set<string>();
  for (const s of [store, ...loadedStores()]) for (const e of s.ofKind(PUBLICATION_KIND)) if (typeof e.data.source === 'string') sources.add(e.data.source.toLowerCase());
  return (id) => sources.has(id.toLowerCase());
}

/**
 * `isPublic` (2026-12-23): the Scriptorium lies in a public area — the import refuses texts of `origin: quoted`. 2026-12-26: and what
 * a visitor may not receive (`visitorSees.ts`) goes with the same import into my narrower circle (`aside`; not given: the one that is
 * open), never into the public entries.
 */
export const scriptoriumFormat = (store: LibraryStore, name: string, lens: ScriptoriumLens | null, isPublic = false, aside?: LibraryStore | null): EntryFormat => ({
  plan: (doc) => {
    const plan = planCombinedImport(doc, store, { kindRef: kindRefIn(lens), entryByName: entryByNameIn(lens), entryRef: entryRefIn(lens), boards: passageLookIn(lens), bases: basesIn(lens), isPublic, published: publishedIn(store), places: placesIn(store, lens) });
    return !isPublic || 'error' in plan ? plan : holdBackPlan(plan, store, aside === undefined ? privateCircleOf(store) : aside);
  },
  exportDoc: (entries) => exportScriptorium(name, entries, store),
  describe: () => `${scriptoriumDescription()}\n\n${knowledgeSectionDescription()}`
});
