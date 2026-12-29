/** 2026-12-29 — a field that looks like the text it holds and grows with it: one writes on the page, not in a form. */

import { useLayoutEffect, useRef, type KeyboardEvent, type Ref } from 'react';

export function Grow({ value, onChange, label, placeholder, className, oneLine = false, autoFocus = false, max, inner, onBlur, onKeyDown }: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly label: string;
  readonly placeholder?: string;
  readonly className?: string;
  /** Enter goes on instead of breaking the line. */
  readonly oneLine?: boolean;
  readonly autoFocus?: boolean;
  readonly max?: number;
  readonly inner?: Ref<HTMLTextAreaElement>;
  readonly onBlur?: () => void;
  readonly onKeyDown?: (e: KeyboardEvent<HTMLTextAreaElement>) => void;
}) {
  const own = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => {
    const box = own.current;
    if (box === null) return undefined;
    const fit = () => { box.style.height = 'auto'; box.style.height = `${box.scrollHeight}px`; };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [value]);
  return (
    <textarea ref={(box) => { own.current = box; if (typeof inner === 'function') inner(box); else if (inner != null) (inner as { current: HTMLTextAreaElement | null }).current = box; }}
      rows={1} value={value} aria-label={label} placeholder={placeholder} className={`pd-grow${className === undefined ? '' : ` ${className}`}`} autoFocus={autoFocus} maxLength={max}
      onChange={(e) => onChange(oneLine ? e.target.value.replace(/\n+/g, ' ') : e.target.value)} onBlur={onBlur}
      onKeyDown={(e) => { if (oneLine && e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } onKeyDown?.(e); }} />
  );
}
