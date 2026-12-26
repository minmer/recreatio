/** 2026-12-26 — where the harness's own small server keeps the worker of MapLibre (Vite answers `?url` in the app). */
export default new URL('/ml/maplibre-gl-worker.mjs', location.href).href;
