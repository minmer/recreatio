/**
 * 2026-12-22 — small pieces of the bench's frame: the icon a kit names (with the frame's own words for the common ones), a colour of a
 * group set as a custom property (never an inline style), and the size of an element (the bench asks its container, never the window).
 */

import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import { Icon, ICON_PATHS, type IconName } from '../../../../ui/icons';

/* i18n-ignore-file — names of drawings, no text. */

/** Words a kit may use for an icon that the app's collection names differently. */
const ALIAS: Readonly<Record<string, IconName>> = {
  group: 'users', groups: 'users', swap: 'shuffle', value: 'edit', connect: 'link', find: 'search', beside: 'grid', note: 'compose',
  parts: 'blocks', box: 'blocks', measure: 'chart', split: 'branch', remove: 'trash', only: 'eye', turn: 'refresh', renew: 'refresh',
  calculator: 'table', calculate: 'table', shelf: 'book', open: 'book', take: 'download', write: 'compose', mark: 'bookmark', insert: 'plus',
  run: 'play', help: 'info', new: 'plus', layer: 'layers', text: 'file', line: 'list', program: 'braces', block: 'blocks',
  gauge: 'chart', rotate: 'refresh', cut: 'branch', calc: 'table', look: 'eye', sew: 'link', animal: 'star'
};

export const iconOf = (name: string): IconName => (name in ICON_PATHS ? (name as IconName) : ALIAS[name] ?? 'dots');

export function KitIcon({ name }: { readonly name: string }) {
  return <Icon name={iconOf(name)} />;
}

/** The colour words a kit may use (as the text kit does): the app's tokens, and the series colours v1–v8 (`visuals.css`). */
const TOKEN_WORDS: ReadonlySet<string> = new Set(['accent', 'info', 'ok', 'warn', 'danger', 'muted', 'ink', 'ink-2']);

/** A colour of a kit (a word like `v1` or `accent`, a custom property `--x`, or a CSS colour) as a value for a custom property. */
export function cssColor(c: string): string {
  if (c.startsWith('--')) return `var(${c})`;
  if (TOKEN_WORDS.has(c)) return `var(--wk-${c})`;
  const v = /^v([1-8])$/.exec(c);
  return v !== null ? `var(--vz-${v[1]})` : c;
}

/** A ref that puts a group's colour into `--bn-c` of the element. */
export function useColorRef<T extends HTMLElement>(color: string | null): (el: T | null) => void {
  return useCallback((el: T | null) => {
    if (el === null) return;
    if (color === null) el.style.removeProperty('--bn-c');
    else el.style.setProperty('--bn-c', cssColor(color));
  }, [color]);
}

/** The letter and colour of a group, as one small mark (never by colour alone). */
export function Swatch({ color, letter }: { readonly color: string | null; readonly letter: string }) {
  const ref = useColorRef<HTMLSpanElement>(color);
  return <span ref={ref} className="bn-swatch" aria-hidden="true">{letter}</span>;
}

/** The size of an element (its content box), measured when it changes. */
export function useSize<T extends HTMLElement>(): [(el: T | null) => void, { readonly width: number; readonly height: number }, T | null] {
  const [el, setEl] = useState<T | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const last = useRef(size);
  useLayoutEffect(() => {
    if (el === null) return undefined;
    const measure = () => {
      const width = Math.round(el.clientWidth);
      const height = Math.round(el.clientHeight);
      if (width === last.current.width && height === last.current.height) return;
      last.current = { width, height };
      setSize(last.current);
    };
    measure();
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    watch?.observe(el);
    return () => watch?.disconnect();
  }, [el]);
  return [setEl, size, el];
}
