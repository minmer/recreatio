/**
 * 2026-11-22 (Homer-Einheit) — DER ABSCHNITT EINER LEKTÜRE-FRAGE, aus der Bibliothek geholt: das Werk über die Quellen der
 * Baza (`lib.markupLook`), sonst über jede offene Bibliothek dieses Tabs (`workLook`); die Stelle wie „Czytaj tekst"
 * (`placeFor` → ein Teil → die Blöcke der Stelle). Dann Zeilen, lokal von 1 an gezählt (`passageLinesOf`). Der Słowniczek
 * der Baza (Rodzaje mit Feldern `glossary`) unterstreicht seine Wörter; ein Tippen zeigt die Bedeutung.
 */

import { useContext, useEffect, useMemo, useState } from 'react';

import { CogitaContext } from '../ui';
import type { CogitaLibrary } from '../store';
import { loadPassage } from './passage';
import { glossaryEntry, glossaryPieces, passageLinesOf, type GlossaryEntry, type PassageRef } from './readingSpec';
import { isObject } from '../../core/jsonKit';

type PassageState =
  | { readonly status: 'loading' }
  | { readonly status: 'missing' }
  | { readonly status: 'ready'; readonly lines: readonly string[]; readonly workId: string };

/** Die Zeilen eines Abschnitts — geladen, wenn die Frage erscheint. */
export function usePassage(passage: PassageRef): PassageState {
  const ctx = useContext(CogitaContext);
  const look = ctx?.lib.markupLook;
  const [state, setState] = useState<PassageState>({ status: 'loading' });
  const revision = look?.revision ?? 0;
  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    void (async () => {
      const found = await loadPassage(look, passage);
      const lines = found === null ? [] : passageLinesOf(found.blocks, found.hit);
      if (alive) setState(found === null || lines.length === 0 ? { status: 'missing' } : { status: 'ready', lines, workId: found.workId });
    })().catch(() => { if (alive) setState({ status: 'missing' }); });
    return () => { alive = false; };
  }, [passage.work, passage.locator, revision]); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

/** Der Słowniczek der Baza: jeder Eintrag eines Rodzaj mit Feldern `glossary` (Wort, Formen, Bedeutung, Werk). */
function glossaryOfLibrary(lib: CogitaLibrary): GlossaryEntry[] {
  const out: GlossaryEntry[] = [];
  const unwrap = (v: unknown): unknown => (Array.isArray(v) ? v.map(unwrap) : isObject(v) && 'value' in v ? v.value : v);
  for (const kind of lib.kinds) {
    const roles = kind.fields.filter((f) => f.glossary !== undefined);
    if (!roles.some((f) => f.glossary === 'word') || !roles.some((f) => f.glossary === 'meaning')) continue;
    for (const e of lib.material(kind.id)) {
      const values: Record<string, unknown> = {};
      for (const f of roles) values[f.glossary!] = unwrap(e.data[f.key]);
      const entry = glossaryEntry(e.id, values);
      if (entry !== null) out.push(entry);
    }
  }
  return out;
}

/** Der Słowniczek, einmal je Stand der Baza. */
export function useGlossary(): readonly GlossaryEntry[] {
  const ctx = useContext(CogitaContext);
  const lib = ctx?.lib;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (lib === undefined ? [] : glossaryOfLibrary(lib)), [lib, lib?.revision]);
}

/** Eine Zeile mit ihren unterstrichenen Wörtern; ein Tippen auf ein Wort sagt `onWord`. */
export function GlossLine({ text, glossary, workId, onWord }: { text: string; glossary: readonly GlossaryEntry[]; workId: string; onWord: (e: GlossaryEntry) => void }) {
  const pieces = useMemo(() => glossaryPieces(text, glossary, workId), [text, glossary, workId]);
  return (
    <>
      {pieces.map((p, i) => (p.entry === undefined ? <span key={i}>{p.text}</span> : (
        <button key={i} type="button" className="cg-gloss-word" data-gloss={p.entry.id}
          onClick={(ev) => { ev.stopPropagation(); onWord(p.entry!); }}>{p.text}</button>
      )))}
    </>
  );
}
