/**
 * 2026-12-25 — CANTORIUM CHECKS, area "perf": the perf drives in `scripts/cantorium/browser/perf-*.mjs` (frame times of the editor
 * with 8 tracks × 5 min, §10). The analysis time of a 3-minute take is a row of area "align" (`pipeline`).
 */
import { drives } from './browser.mjs';

export const run = (kit) => drives(kit, (f) => f.startsWith('perf-'));
