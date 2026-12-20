/**
 * WHAT CAN BE DONE WITH PARTS, as a kit says it ("actions"): pour one vessel into another, heat, replace a part … — one or
 * two parts, an amount that may be asked for, what goes from one to the other in the same share, what is set. Like a move of
 * the hand it can be taken back; it is written down (`World.acts`), so that an answer can be played again.
 *
 * <code>
 *   { "name": "pour", "label": "Pour into …", "on": ["beaker"], "with": ["beaker"], "when": "a.V > 0",
 *     "ask": { "name": "v", "label": "Volume", "unit": "ml", "min": 1, "max": "a.V", "value": 10, "step": 1 },
 *     "set": { "b.T": "(a.T*v + b.T*b.V)/(v + b.V)" },           worked out with the values before
 *     "move": { "share": "v/a.V", "props": ["V", "acid", "base"] },
 *     "do": "renew" | "remove", "say": "…" }
 * </code>
 * In the expressions `a` is the part it starts with, `b` the other one; a name alone belongs to `a`.
 */

import { toNum, truth, type Env, type Expr, type WorldLinks } from '../expr';
import type { Thing } from '../liveThings';
import type { World } from '../liveWorld';
import type { ActionSpec } from './unitModel';

interface ActionRun {
  readonly spec: ActionSpec;
  readonly when: Expr | null;
  readonly ask: { readonly min: Expr | null; readonly max: Expr | null; readonly value: Expr | null } | null;
  readonly share: Expr | null;
  readonly set: readonly { readonly on: 'a' | 'b'; readonly name: string; readonly expr: Expr }[];
  readonly say: Expr | null;
}

/** Something the learner can do now — with the amount to choose, if one is asked for. */
export interface Offer {
  readonly name: string;
  readonly label: string;
  readonly two: boolean;
  readonly ask: { readonly label: string; readonly unit: string; readonly min: number; readonly max: number; readonly value: number; readonly step: number } | null;
}

export class SceneActions {
  private readonly runs: readonly ActionRun[];

  constructor(private readonly world: World, specs: readonly ActionSpec[]) {
    this.runs = specs.map((spec): ActionRun => {
      const where = `world.unit.actions „${spec.name}"`;
      const extra = spec.ask === null ? [] : [spec.ask.name];
      const of = (source: string | null, what: string): Expr | null => (source === null ? null : world.compile(source, `${where}.${what}`, extra));
      return {
        spec, when: of(spec.when, 'when'),
        ask: spec.ask === null ? null : { min: of(spec.ask.min, 'ask.min'), max: of(spec.ask.max, 'ask.max'), value: of(spec.ask.value, 'ask.value') },
        share: of(spec.move?.share ?? null, 'move.share'),
        set: Object.entries(spec.set).flatMap(([key, source]) => {
          const expr = of(source, `set „${key}"`);
          const dot = key.indexOf('.');
          return expr === null ? [] : [{ on: dot > 0 && key[0] === 'b' ? 'b' as const : 'a' as const, name: key.slice(dot + 1), expr }];
        }),
        say: spec.say === '' ? null : world.compileText(spec.say, `${where}.say`)
      };
    });
  }

  get any(): boolean { return this.runs.length > 0; }

  /** The names `a`, `b` and the amount, over what the part itself knows. */
  private env(a: Thing, b: Thing | null, ask: ActionSpec['ask'], value: number | null): Env {
    const env = Object.create(a.env) as Env;
    const own = (a.env as unknown as WorldLinks).$world!;
    const byId = new Map(own.byId);
    byId.set('a', a.env);
    if (b !== null) byId.set('b', b.env);
    (env as unknown as { $world: unknown }).$world = { ...own, byId };
    if (ask !== null && value !== null) env[ask.name] = value;
    return env;
  }

  private fits(r: ActionRun, a: Thing, b: Thing | null): boolean {
    if (a.ends !== null || a.tray || !r.spec.on.includes(a.kind.spec.name)) return false;
    if (r.spec.with === null) return b === null;
    return b !== null && b !== a && b.ends === null && !b.tray && (r.spec.with.length === 0 || r.spec.with.includes(b.kind.spec.name));
  }

  private offerOf(r: ActionRun, a: Thing, b: Thing | null): Offer | null {
    if (!this.fits(r, a, b)) return null;
    const env = this.env(a, b, r.spec.ask, null);
    if (r.when !== null && !truth(r.when.run(env))) return null;
    let ask: Offer['ask'] = null;
    if (r.ask !== null && r.spec.ask !== null) {
      const num = (e: Expr | null, or: number): number => { const v = e === null ? NaN : toNum(e.run(env)); return Number.isFinite(v) ? v : or; };
      const min = num(r.ask.min, 0);
      const max = Math.max(min, num(r.ask.max, min));
      if (max <= 0 && min <= 0 && max === min) return null;
      const step = r.spec.ask.step ?? (max - min) / 50;
      ask = { label: r.spec.ask.label, unit: r.spec.ask.unit, min, max, value: Math.max(min, Math.min(max, num(r.ask.value, max))), step: step > 0 ? step : 1 };
    }
    return { name: r.spec.name, label: r.spec.label, two: r.spec.with !== null, ask };
  }

  /** What can be done with this part alone — or with it and another one. */
  offers(a: Thing, b: Thing | null): Offer[] {
    return this.runs.map((r) => this.offerOf(r, a, b)).filter((o): o is Offer => o !== null);
  }

  /** The other parts something can be done with, starting from this one. */
  partners(a: Thing): Thing[] {
    return this.world.ordered().filter((b) => b !== a && this.runs.some((r) => r.spec.with !== null && this.offerOf(r, a, b) !== null));
  }

  /** DO IT. Gives whether it was possible. */
  run(name: string, a: Thing, b: Thing | null, value: number | null): boolean {
    const r = this.runs.find((x) => x.spec.name === name && this.fits(x, a, b));
    const offer = r === undefined ? null : this.offerOf(r, a, b);
    if (r === undefined || offer === null) return false;
    const amount = offer.ask === null ? null : Math.max(offer.ask.min, Math.min(offer.ask.max, value ?? offer.ask.value));
    const env = this.env(a, b, r.spec.ask, amount);
    const set = r.set.map((s) => ({ t: s.on === 'b' ? b : a, name: s.name, v: s.expr.run(env) }));
    const share = r.share === null ? 0 : Math.max(0, Math.min(1, toNum(r.share.run(env))));
    const was: Record<string, number> = {};
    for (const [key, t] of [['a', a], ['b', b]] as const) if (t !== null) for (const p of new Set([...(r.spec.move?.props ?? []), ...r.set.filter((s) => s.on === key).map((s) => s.name)])) if (t.kind.props.has(p)) was[`${key}.${p}`] = toNum(t.env[p]);
    if (r.spec.move !== null && b !== null && share > 0) {
      for (const p of r.spec.move.props) {
        if (!this.has(a, p) || !this.has(b, p)) continue;
        const part = toNum(a.env[p]) * share;
        this.write(a, p, toNum(a.env[p]) - part);
        this.write(b, p, toNum(b.env[p]) + part);
      }
    }
    for (const s of set) if (s.t !== null && this.has(s.t, s.name) && (typeof s.v === 'string' || Number.isFinite(s.v))) this.write(s.t, s.name, toNum(s.v));
    if (r.spec.do === 'renew') this.world.scene?.renew(a);
    const text = r.say === null ? '' : String(r.say.run(env));
    if (r.spec.do === 'remove') this.world.drop(a);
    this.world.done({ name, a: a.id, ...(b === null ? {} : { b: b.id }), ...(amount === null ? {} : { value: amount }), t: this.world.now(), ...(Object.keys(was).length === 0 ? {} : { was }) });
    if (text !== '') this.world.said = { text, mood: 'info' };
    return true;
  }

  private has(t: Thing, name: string): boolean {
    return t.kind.props.has(name) || t.kind.state.some((s) => s.name === name);
  }

  private write(t: Thing, name: string, v: number): void {
    t.env[name] = v;
    this.world.touch(name);
  }
}
