/** Eine Zahl mit `digits` Stellen, mit Komma und echtem Minus — so, wie man sie in Polen schreibt. */
export function fmt(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return Number.isNaN(n) ? '–' : n > 0 ? '∞' : '−∞';
  const d = Math.max(0, Math.min(8, Math.round(digits)));
  const fixed = n.toFixed(d);
  const clean = /^-0(\.0+)?$/.test(fixed) ? fixed.slice(1) : fixed;
  return clean.replace('.', ',').replace('-', '−');
}
