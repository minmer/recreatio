/** 2026-12-27 (0164) — the map's reports, counted (pure; `TelemetryPage.tsx`, `scripts/app-wm-telemetry-check.mjs`). */

export interface MapReport {
  readonly id: number; readonly at: string; readonly visit: string;
  readonly kind: 'load' | 'move' | 'error' | 'left' | 'crash'; readonly problem: string;
  readonly body: Readonly<Record<string, number | string | boolean>>;
}

const middle = (ms: readonly number[]): number | null => (ms.length === 0 ? null : [...ms].sort((a, b) => a - b)[Math.floor(ms.length / 2)]!);
const values = (reports: readonly MapReport[], key: string): number[] => reports.map((r) => r.body[key]).filter((v): v is number => typeof v === 'number');

/** The middle of one number over the loads. */
export const middleOf = (reports: readonly MapReport[], key: string): number | null => middle(values(reports.filter((r) => r.kind === 'load'), key));

/** What goes wrong, the most often first; what went well stands last. */
export function problemsOf(reports: readonly MapReport[]): readonly { readonly problem: string; readonly reports: number; readonly visits: number }[] {
  const by = new Map<string, MapReport[]>();
  for (const r of reports) { const had = by.get(r.problem); if (had === undefined) by.set(r.problem, [r]); else had.push(r); }
  return [...by].map(([problem, list]) => ({ problem, reports: list.length, visits: new Set(list.map((r) => r.visit)).size }))
    .sort((a, b) => Number(a.problem === 'none') - Number(b.problem === 'none') || b.visits - a.visits || b.reports - a.reports);
}

/** Each sort of device: how often it loaded, how long, how it moves, how many troubles — the most troubles first. */
export function devicesOf(reports: readonly MapReport[]): readonly { readonly device: string; readonly loads: number; readonly totalMs: number | null; readonly frameP95: number | null; readonly troubles: number }[] {
  const by = new Map<string, MapReport[]>();
  for (const r of reports) {
    const key = [r.body.os, r.body.browser, r.body.gpu].filter((x) => typeof x === 'string' && x !== '').join(' · ');
    const had = by.get(key);
    if (had === undefined) by.set(key, [r]); else had.push(r);
  }
  return [...by].map(([device, list]) => ({
    device, loads: list.filter((r) => r.kind === 'load').length, totalMs: middleOf(list, 'totalMs'), frameP95: middle(values(list, 'frameP95')),
    troubles: list.filter((r) => r.problem !== 'none').length
  })).sort((a, b) => b.troubles - a.troubles || (b.totalMs ?? 0) - (a.totalMs ?? 0)).slice(0, 50);
}
