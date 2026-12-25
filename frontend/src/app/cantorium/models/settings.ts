/**
 * 2026-12-25 — THE MODEL SETTINGS OF THIS DEVICE (order "Hard constraints": one setting turns every non-commercial model off, so
 * later commercial use means flipping a switch, not rebuilding): whether NC models may be used (default yes — the owner's use is
 * non-commercial), the preferred backend (auto / WebGPU / WASM) and models switched off by hand. Stored per device
 * (`localStorage`); the choice of model per task (`pickModel`) and its fallback (`fallbackFor`) are pure, so the checks prove that
 * with NC off nothing non-commercial is chosen and every task still has a permissive path.
 */

import { MODELS, modelBytes, PHONE_MODEL_MAX, type Fallback, type ModelEntry, type ModelId, type ModelTask, type OrtBuild, type RegistryFile } from './registry';

export type Backend = 'auto' | 'webgpu' | 'wasm';

export interface ModelSettings {
  readonly allowNonCommercial: boolean;
  readonly backend: Backend;
  /** Models switched off by hand. */
  readonly off: readonly ModelId[];
}

export const DEFAULT_MODEL_SETTINGS: ModelSettings = { allowNonCommercial: true, backend: 'auto', off: [] };

const KEY = 'recreatio.cantorium.models';

/** Settings from their stored text; anything unreadable falls back to the defaults field by field. */
export function parseSettings(raw: string | null): ModelSettings {
  if (raw === null) return DEFAULT_MODEL_SETTINGS;
  try {
    const v = JSON.parse(raw) as Partial<Record<keyof ModelSettings, unknown>>;
    const ids = new Set<string>(MODELS.map((m) => m.id));
    return {
      allowNonCommercial: typeof v.allowNonCommercial === 'boolean' ? v.allowNonCommercial : DEFAULT_MODEL_SETTINGS.allowNonCommercial,
      backend: v.backend === 'webgpu' || v.backend === 'wasm' || v.backend === 'auto' ? v.backend : DEFAULT_MODEL_SETTINGS.backend,
      off: Array.isArray(v.off) ? (v.off.filter((x): x is ModelId => typeof x === 'string' && ids.has(x))) : []
    };
  } catch {
    return DEFAULT_MODEL_SETTINGS;
  }
}

const listeners = new Set<() => void>();

export function readSettings(): ModelSettings {
  try { return parseSettings(globalThis.localStorage?.getItem(KEY) ?? null); } catch { return DEFAULT_MODEL_SETTINGS; }
}

export function writeSettings(next: ModelSettings): void {
  try { globalThis.localStorage?.setItem(KEY, JSON.stringify(next)); } catch { /* private mode: the choice lasts for this page */ }
  for (const fn of listeners) fn();
}

/** Called on every change (here or in another tab). Returns the unsubscribe. */
export function subscribeSettings(fn: () => void): () => void {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) fn(); };
  globalThis.addEventListener?.('storage', onStorage);
  return () => { listeners.delete(fn); globalThis.removeEventListener?.('storage', onStorage); };
}

/** May this model be used under these settings (shipped, NC allowed if it is NC, not switched off)? */
export const isAllowed = (m: ModelEntry, s: ModelSettings): boolean =>
  m.available && (!m.nonCommercial || s.allowNonCommercial) && !s.off.includes(m.id);

/**
 * 2026-12-25 — Is this model offered on this kind of device? On a phone only CPU models up to `PHONE_MODEL_MAX` (SwiftF0, CREPE tiny,
 * DeepFilterNet3); never a WebGPU model. Desktop: every one.
 */
export const offeredHere = (m: ModelEntry, phone: boolean): boolean =>
  !phone || (m.backend === 'wasm' && modelBytes(m) <= PHONE_MODEL_MAX);

/** The runtime builds offered on this kind of device (a phone: the WASM build only). */
export const buildsHere = (phone: boolean): readonly OrtBuild[] => (phone ? ['wasm'] : ['wasm', 'webgpu']);

/** May this registry file be offered and loaded here: its model allowed (NC switch, shipped, not off by hand) and offered on this device? */
export function fileAllowedHere(file: RegistryFile, s: ModelSettings, phone: boolean): boolean {
  if (file.owner === 'runtime') return file.build !== undefined && buildsHere(phone).includes(file.build);
  const m = MODELS.find((x) => x.id === file.owner);
  return m !== undefined && m.available && (!m.nonCommercial || s.allowNonCommercial) && offeredHere(m, phone);
}

/** Preference per f0 role: the first allowed and installed one wins. */
const F0_ORDER: Readonly<Record<'live' | 'offline' | 'robust', readonly ModelId[]>> = {
  live: ['swiftf0'],
  offline: ['fcpe', 'swiftf0', 'crepe-tiny'],
  robust: ['rmvpe', 'fcpe', 'swiftf0']
};

/** The model to use for a task (f0: per role), or null — then `fallbackFor` says what runs instead. */
export function pickModel(task: ModelTask, s: ModelSettings, installed: ReadonlySet<ModelId>, role: 'live' | 'offline' | 'robust' = 'offline'): ModelEntry | null {
  const order = task === 'f0' ? F0_ORDER[role] : MODELS.filter((m) => m.task === task).map((m) => m.id);
  for (const id of order) {
    const m = MODELS.find((x) => x.id === id);
    if (m !== undefined && m.task === task && isAllowed(m, s) && installed.has(id)) return m;
  }
  return null;
}

/** What runs for a task when no model is picked: the Cantorium's own code. */
export function fallbackFor(task: ModelTask): Fallback {
  return task === 'f0' ? 'pyin' : task === 'vocoder' ? 'tier-b' : task === 'denoise' ? 'spectral-gating' : 'classifier';
}
