/**
 * THE CURVES AND FORMULAS OF A KIT, as functions of the drawing language (`expr.ts`: `CompileOptions.functions`).
 *
 * <code>
 *   "curves":    [{ "name": "led_red", "points": [[1.47, 0.0003], [1.6, 0.003], …], "between": "log", "source": "…" }]
 *   "functions": [{ "name": "diode", "args": ["u", "is", "n"], "value": "is*(limexp(u/(n*0.02585)) - 1)" }]
 *   "constants": [{ "name": "Kw", "value": 1e-14 }]
 * </code>
 *
 * A curve is a table from a datasheet: between two points a straight line (`linear`) or a straight line of the
 * logarithm (`log`, for values that grow by powers of ten); before the first and after the last point it goes on with
 * the last slope (`"beyond": "flat"`: it stays where it was) — so a solver never falls off the table.
 */

import { compile, isExprError, newEnv, toNum, type Env, type KitFunction } from '../expr';
import type { ConstantSpec, CurveSpec, FunctionSpec } from './unitModel';

/** The value of a table at x. */
export function curveAt(c: CurveSpec, x: number): number {
  const p = c.points;
  const n = p.length;
  if (n === 0 || Number.isNaN(x)) return NaN;
  if (n === 1) return p[0]![1];
  let k = 0;
  if (x >= p[n - 1]![0]) k = n - 2;
  else { let lo = 0; let hi = n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (p[m]![0] <= x) lo = m; else hi = m; } k = lo; }
  const [x0, y0] = p[k]!;
  const [x1, y1] = p[k + 1]!;
  if (c.flat && x <= p[0]![0]) return p[0]![1];
  if (c.flat && x >= p[n - 1]![0]) return p[n - 1]![1];
  const s = (x - x0) / (x1 - x0);
  if (c.log && y0 > 0 && y1 > 0) {
    /* After the table a straight line with the slope it ended with; before it, the logarithm goes on (it only falls to 0). */
    if (s > 1) return y1 + (y1 * Math.log(y1 / y0)) / (x1 - x0) * (x - x1);
    return y0 * Math.exp(s * Math.log(y1 / y0));
  }
  return y0 + s * (y1 - y0);
}

export interface KitProblem { readonly where: string; readonly error: string; readonly source: string; readonly at: number }

/** The functions and constants a scene's kits bring — and what could not be read in them. */
export function kitFunctions(curves: readonly CurveSpec[], functions: readonly FunctionSpec[], constants: readonly ConstantSpec[], report: (p: KitProblem) => void): ReadonlyMap<string, KitFunction> {
  const out = new Map<string, KitFunction>();
  const base: Env = newEnv();
  for (const c of constants) base[c.name] = c.value;
  for (const c of curves) if (!out.has(c.name)) out.set(c.name, { min: 1, max: 1, run: ([x]) => curveAt(c, toNum(x!)) });
  for (const f of functions) {
    if (out.has(f.name)) continue;
    const own = new Set([...f.args, ...constants.map((c) => c.name)]);
    const made = compile(f.value, { known: (name) => own.has(name), functions: new Map(out) });
    if (isExprError(made)) { report({ where: `functions „${f.name}"`, error: made.error, source: made.source, at: made.at }); continue; }
    const env = Object.create(base) as Env;
    out.set(f.name, {
      min: f.args.length, max: f.args.length,
      run: (args) => { for (let i = 0; i < f.args.length; i += 1) env[f.args[i]!] = args[i]!; return made.run(env); }
    });
  }
  return out;
}
