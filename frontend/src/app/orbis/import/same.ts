/** ORBIS IMPORT — IS IT THE SAME? Stored data compared without regard to the order of its keys. */

import { isObject } from '../../core/jsonKit';

export function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (!isObject(v)) return JSON.stringify(v) ?? 'null';
  return `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
}
export const same = (a: unknown, b: unknown): boolean => a === b || stable(a) === stable(b);
