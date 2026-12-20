/**
 * 2026-12-20 — WRITING INTO A PLACE OF THE DRAWING: an input lies exactly over the field one tapped (words, a number, a date,
 * or a choice). Enter and Tab go on to the next empty field; leaving it writes; Escape leaves it as it was.
 */

import { useLayoutEffect, useRef, useState, type CSSProperties, type MutableRefObject } from 'react';

import { useT } from '../../../core/i18n';
import type { Program } from '../liveRun';

export interface FieldAt { readonly id: string; readonly name: string }

/** The next field one can write into that is still empty, after this one (round the scene) — `null`: none. */
function nextEmpty(program: Program, at: FieldAt): FieldAt | null {
  const scene = program.world?.scene ?? null;
  if (scene === null) return null;
  const all = scene.elements().flatMap((t) => scene.fieldsOf(t).filter((f) => f.open).map((f) => ({ id: t.id, name: f.name, empty: f.said === '' })));
  const i = all.findIndex((f) => f.id === at.id && f.name === at.name);
  const next = [...all.slice(i + 1), ...all.slice(0, Math.max(0, i))].find((f) => f.empty);
  return next === undefined ? null : { id: next.id, name: next.name };
}

export function SceneField({ program, at, svg, onWrite, onNext }: {
  readonly program: Program;
  readonly at: FieldAt;
  readonly svg: MutableRefObject<SVGSVGElement | null>;
  readonly onWrite: (said: string) => void;
  /** Where one writes next — `null`: nowhere. */
  readonly onNext: (at: FieldAt | null) => void;
}) {
  const t = useT();
  const thing = program.world?.get(at.id);
  const field = thing?.kind.spec.scene?.fields.find((f) => f.name === at.name);
  const [said, setSaid] = useState(thing?.written[at.name] ?? '');
  const [box, setBox] = useState<CSSProperties | null>(null);
  const input = useRef<HTMLInputElement | HTMLSelectElement | null>(null);
  const left = useRef(false);

  useLayoutEffect(() => {
    const place = () => {
      const host = svg.current?.parentElement;
      const rect = svg.current?.querySelector(`[data-field="${CSS.escape(`${at.id}.${at.name}`)}"]`)?.getBoundingClientRect();
      if (host == null || rect === undefined) return;
      const own = host.getBoundingClientRect();
      const width = Math.max(rect.width, 110);
      const x = Math.max(0, Math.min(own.width - width, rect.left - own.left + (rect.width - width) / 2));
      setBox({ left: x, top: rect.top - own.top + (rect.height - Math.max(rect.height, 36)) / 2, width, minHeight: Math.max(rect.height, 36) });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [at.id, at.name, svg]);
  useLayoutEffect(() => { if (box !== null) input.current?.focus(); }, [box]);

  if (thing === undefined || field === undefined) return null;
  const leave = (value: string, next: FieldAt | null) => {
    if (left.current) return;
    left.current = true;
    if (value !== (thing.written[at.name] ?? '')) onWrite(value.trim());
    onNext(next);
  };
  const label = t('scene.field.write', { name: field.label || field.name });
  const common = { className: 'sc-input', style: box ?? { visibility: 'hidden' as const }, 'aria-label': label };
  if (field.type === 'choice') {
    return (
      <select {...common} ref={(el) => { input.current = el; }} value={said} onBlur={() => leave(said, null)}
        onChange={(e) => leave(e.currentTarget.value, nextEmpty(program, at))} onKeyDown={(e) => { if (e.key === 'Escape') leave(thing.written[at.name] ?? '', null); e.stopPropagation(); }}>
        <option value="">{t('scene.field.choose')}</option>
        {field.options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    );
  }
  return (
    <input {...common} ref={(el) => { input.current = el; }} type="text" inputMode={field.type === 'number' ? 'decimal' : undefined} autoComplete="off" placeholder={field.label}
      value={said} maxLength={120} onChange={(e) => setSaid(e.currentTarget.value)} onBlur={() => leave(said, null)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Escape') { leave(thing.written[at.name] ?? '', null); return; }
        if (e.key !== 'Enter' && e.key !== 'Tab') return;
        e.preventDefault();
        leave(said, nextEmpty(program, at));
      }} />
  );
}
