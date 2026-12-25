/**
 * P5 — WOHER DIE BAUPLÄNE KOMMEN: aus den Dateien neben dieser (`blueprints/*.json`, in drei Sprachen — kein Code nennt
 * eine von ihnen), aus einer Datei, die jemand wählt, und aus Gruppen, die jemand auf diesem Gerät als Bauplan
 * gespeichert hat („Zapisz jako wzór"). Ein gespeicherter Bauplan trägt keine Menschen und keine Namen von Menschen —
 * nur Rollen, Rechte und Dinge; er liegt auf dem Gerät, nicht beim Dienst.
 */

import { readBlueprint, type GroupBlueprint } from './groupPlan';

const FILES = import.meta.glob<unknown>('./blueprints/*.json', { import: 'default' });

let builtIn: Promise<GroupBlueprint[]> | null = null;

/** Die mitgelieferten Baupläne, in der Reihenfolge ihrer Dateien. */
export function builtInBlueprints(): Promise<GroupBlueprint[]> {
  builtIn ??= (async () => {
    const out: GroupBlueprint[] = [];
    for (const [, load] of Object.entries(FILES).sort(([a], [b]) => a.localeCompare(b))) {
      const read = readBlueprint(await load(), 'built-in');
      if ('blueprint' in read) out.push(read.blueprint);
    }
    return out;
  })();
  return builtIn;
}

/* -- Auf diesem Gerät gespeichert ------------------------------------------------------------------------------- */

const STORE = 'rc.groups.blueprints.v1';
/** Genug für jede Gemeinde; ein Bauplan ist klein (Rollen und Dinge). */
export const KEEP_SAVED = 24;

interface Saved { readonly key: string; readonly savedAt: string; readonly doc: unknown }

function readSaved(): Saved[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is Saved => x !== null && typeof x === 'object' && typeof (x as Saved).key === 'string') : [];
  } catch {
    return [];
  }
}

const writeSaved = (all: readonly Saved[]): void => { try { localStorage.setItem(STORE, JSON.stringify(all.slice(0, KEEP_SAVED))); } catch { /* voll: bleibt, wie es war */ } };

export function savedBlueprints(): GroupBlueprint[] {
  const out: GroupBlueprint[] = [];
  for (const s of readSaved()) {
    const read = readBlueprint(s.doc, 'device');
    if ('blueprint' in read) out.push(read.blueprint);
  }
  return out;
}

/** Speichern — derselbe Schlüssel ersetzt den gespeicherten. */
export function saveBlueprint(doc: Record<string, unknown>): { blueprint: GroupBlueprint } | { error: string } {
  const read = readBlueprint(doc, 'device');
  if ('error' in read) return read;
  const key = read.blueprint.blueprint.key;
  writeSaved([{ key, savedAt: new Date().toISOString(), doc }, ...readSaved().filter((s) => s.key !== key)]);
  return read;
}

export function forgetBlueprint(key: string): void {
  writeSaved(readSaved().filter((s) => s.key !== key));
}

/** Als Datei — dieselbe Gestalt, die „Z pliku" wieder liest. */
export function downloadBlueprint(doc: Record<string, unknown>, fileName: string): void {
  const blob = new Blob([`${JSON.stringify(doc, null, 2)}\n`], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
