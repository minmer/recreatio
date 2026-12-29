/**
 * LEXICON — BEGINNING (2026-12-29): the ready-made kinds put into a base, and a new Lexicon laid on another one. Both only add; a base that
 * has the kinds already, itself or from beneath, keeps them.
 */

import { appLang, t, type T } from '../../core/i18n';
import type { Ring } from '../../core/keys';
import { storeOf } from '../../library/libraryStore';
import type { CogitaLibrary, SourceRef } from '../store';
import { lexiconScheme, missingKinds, type LexiconKind } from './scheme';

/** The missing ready-made kinds, in the language of the person. Gives which were added. */
export async function addLexiconKinds(lib: CogitaLibrary, only?: readonly LexiconKind[], say: T | typeof t = t): Promise<readonly LexiconKind[]> {
  const wanted = missingKinds(lib).filter((k) => only === undefined || only.includes(k));
  if (wanted.length === 0) return wanted;
  const { applyImport, planImport } = await import('../json');
  const plan = planImport(lib, lexiconScheme((key) => say(key), wanted));
  if ('error' in plan) throw new Error(plan.error);
  await applyImport(lib, plan, () => undefined);
  return wanted;
}

/** A new, still empty Lexicon: its language (the one its author uses the app in; the settings can change it), what it lies on, then its kinds (those of the base count). */
export async function startLexicon(ring: Ring, base: { readonly libraryId: string; readonly areaId: string }, on: (SourceRef & { readonly areaId: string }) | null, kinds: boolean): Promise<void> {
  const [{ CogitaLibrary }, { loadSources }] = await Promise.all([import('../store'), import('../sources')]);
  const store = storeOf(ring, base);
  await store.sync();
  const lib = new CogitaLibrary(store, true);
  if (lib.settings().language === undefined) await lib.saveSettings({ language: appLang() });
  if (on !== null) {
    const beneath = storeOf(ring, { libraryId: on.id, areaId: on.areaId });
    await beneath.sync();
    await lib.saveSettings({ sources: [...lib.settings().sources.filter((s) => s.id !== on.id), { id: on.id, kind: on.kind, name: on.name }] });
    lib.setSources((await loadSources(lib, (s) => Promise.resolve(s.id === on.id ? beneath : null))).loaded);
  }
  if (kinds) await addLexiconKinds(lib);
}
