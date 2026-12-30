/**
 * A PICTURE CALLED BY ITS NAME, WITH OTHER VALUES (a proposal, only in this sample).
 *
 *   { "bild": "mond", "werte": { "tag": 22, "licht": "#e3b341", "titel": "…" }, "ohne": ["regler"], "dazu": [ … ], "anders": { … } }
 *
 * A value is a number (one of `vars`), a word or a colour (one of `worte` / `farben`, written "$name" in the picture), or a calculation
 * ("=7.38 * step"): then the value follows the step that is said from outside. The upright variant of a picture is nothing but other values
 * of the same picture (`hochkant`). Leaving out, adding and changing elements is done by the app's own `composeGraphic`; the values are put in
 * here, because that function replaces the whole list `vars` by the object it is given, and the picture then has no values at all.
 */
import { composeGraphic } from '@app/cogita/slideGraphics';
import { drawingOf, type Drawing } from '@app/pages/motion/drawing';

type Raw = Record<string, unknown>;
type Named = { name: string; value: unknown } & Raw;

export interface Call {
  readonly bild: string;
  readonly werte?: Readonly<Record<string, number | string>>;
  readonly ohne?: readonly string[];
  readonly dazu?: readonly Raw[];
  readonly anders?: Readonly<Record<string, Raw>>;
}

/** The list of values with some of them replaced, all others kept; a calculation leaves the list and goes in front of `let`. */
export function withValues(base: Raw, values: Readonly<Record<string, unknown>>): Raw {
  const vars = (base.vars ?? []) as Named[];
  const lets = (base.let ?? []) as Named[];
  const counted = vars.filter((v) => typeof values[v.name] === 'string');
  return {
    ...base,
    vars: vars.filter((v) => !counted.includes(v)).map((v) => (values[v.name] === undefined ? v : { ...v, value: values[v.name] })),
    let: [...counted.map((v) => ({ name: v.name, value: values[v.name] })), ...lets]
  };
}

function fill(value: unknown, words: Readonly<Record<string, unknown>>): unknown {
  if (typeof value === 'string') return value.startsWith('$') && words[value.slice(1)] !== undefined ? words[value.slice(1)] : value;
  if (Array.isArray(value)) return value.map((v) => fill(v, words));
  if (typeof value === 'object' && value !== null) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, words)]));
  return value;
}

export function pictureOf(pictures: Readonly<Record<string, Raw>>, call: Call, upright: boolean, touch: boolean): { drawing: Drawing; identity: string } {
  const { farben, worte, hochkant, ...own } = pictures[call.bild]!;
  const tall = upright ? (hochkant as { size: unknown; vars: Raw } | undefined) : undefined;
  const placed = tall === undefined ? own : { ...withValues(own, tall.vars), size: tall.size };
  const words = { ...(farben as Raw), ...(worte as Raw), ...call.werte };
  const raw = composeGraphic(fill(withValues(placed, call.werte ?? {}), words) as Raw, { hide: call.ohne ?? [], add: call.dazu ?? [], change: call.anders ?? {} });
  raw.controls = ((raw.controls ?? []) as Raw[]).filter((c) => !(call.ohne ?? []).includes(String(c.id)));
  /* a picture that is only looked at has nothing to take hold of: a locked drawing would still stop the keyboard at its handles */
  if (!touch) raw.elements = (raw.elements as Raw[]).map(({ drag: _drag, tap: _tap, ...e }) => e);
  return { drawing: drawingOf(raw), identity: JSON.stringify([call, upright, touch]) };
}
