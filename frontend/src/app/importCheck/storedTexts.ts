/**
 * 2026-12-10 — GESPEICHERTE TEXTE FÜR DIE PRÜFUNG IM DIENST. MCP `check_import` (format `source-text`) gibt die Texte mit, die ein
 * Dokument ändert (`AiMcpTools.StoredTextsJsonAsync`): je Werk sein Verzeichnis (aus der Abschrift) und die gebrauchten Teile mit
 * ihren Blöcken wie gespeichert. Daraus werden die `TextHome`s, gegen die `planTextChanges` rechnet — dieselbe Rechnung wie die
 * Vorschau in der App, nur gegen die Abschrift statt gegen den Speicher.
 */

import { isObject } from '../core/jsonKit';
import type { LibEntry } from '../library/libraryKinds';
import { readManifest, type SourceBlock } from '../library/sourceText';
import type { StoredPart, TextHome } from '../library/textEdit';

export interface StoredTextJson {
  readonly ref: string;
  readonly workId: string;
  readonly workKey?: string;
  readonly workTitle?: string;
  readonly collection?: string;
  readonly scheme?: string;
  readonly edition?: Record<string, unknown>;
  readonly parts: readonly { readonly key: string; readonly label: string; readonly order: number; readonly first?: string; readonly last?: string; readonly pages?: readonly [number, number]; readonly blocks?: readonly SourceBlock[] }[];
}

export interface StoredTextsJson {
  readonly texts?: readonly StoredTextJson[];
  readonly note?: string;
}

export interface StoredHomes {
  /** Der Text eines Werks, wie das Dokument es nennt (`"@schlüssel"`, Schlüssel oder Kennung). */
  readonly find: (ref: string) => (TextHome & { readonly title: string; readonly collection?: string }) | undefined;
  readonly note?: string;
}

const norm = (ref: string): string => ref.trim().replace(/^@/, '').toLowerCase();

export function storedHomes(json: unknown): StoredHomes | undefined {
  if (!isObject(json) || !Array.isArray(json.texts)) return undefined;
  const homes = new Map<string, TextHome & { title: string; collection?: string }>();
  for (const raw of json.texts) {
    if (!isObject(raw) || typeof raw.workId !== 'string' || !Array.isArray(raw.parts)) continue;
    const text = raw as unknown as StoredTextJson;
    const title = text.workTitle ?? text.workKey ?? text.workId;
    const work = { id: text.workId, kind: 'work', kinds: ['work'], ...(text.workKey === undefined ? {} : { key: text.workKey }), data: { title } } as unknown as LibEntry;
    const stored = new Map<string, StoredPart>();
    const manifest = readManifest({
      work: text.workId,
      scheme: text.scheme ?? 'pages',
      ...(text.edition === undefined ? {} : { edition: text.edition }),
      parts: text.parts.map((p) => {
        const id = `stored:${p.key}`;
        if (p.blocks !== undefined) stored.set(p.key, { id, key: p.key, label: p.label, order: p.order, blocks: p.blocks });
        return { id, key: p.key, label: p.label, order: p.order, ...(p.first === undefined ? {} : { first: p.first }), ...(p.last === undefined ? {} : { last: p.last }), ...(p.pages === undefined ? {} : { pages: p.pages }) };
      })
    });
    /* Ob der Besitzer dort schreiben darf, weiss die Prüfung nicht — das prüft die App beim Import. */
    const home = { work, manifest, part: (k: string) => stored.get(k), writable: true, title, ...(text.collection === undefined ? {} : { collection: text.collection }) };
    for (const ref of [text.ref, text.workId, text.workKey]) if (typeof ref === 'string' && ref !== '') homes.set(norm(ref), home);
  }
  return { find: (ref) => homes.get(norm(ref)), ...(typeof json.note === 'string' ? { note: json.note } : {}) };
}
