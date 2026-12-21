/** 2026-12-21 — a worker has no window; what the development server puts around a component asks for one (never in the built app). */
const g = globalThis as unknown as Record<string, unknown>;
if (import.meta.env.DEV && g.window === undefined) {
  g.window = globalThis;
  g.$RefreshReg$ = () => undefined;
  g.$RefreshSig$ = () => (type: unknown) => type;
  g.__vite_plugin_react_preamble_installed__ = true;
}
export {};
