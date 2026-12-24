/**
 * 2026-12-24 (SCREEN §3) — A PROGRAM AROUND THE BENCH'S CIRCLES: the view of a program (or of Python) begins below the top-left corner
 * the task circle covers, and its end can be scrolled clear of the lower corners (undo, the tool circle). Only padding of its own scroll
 * box (`.pg-object`): while scrolling, the lines may pass under a circle. Without `corners` (outside the bench) nothing changes.
 */

import { createElement, type ComponentType, type CSSProperties } from 'react';

import type { ObjectViewProps } from '../benchTypes';
import './cornered.css';

export function cornered(View: ComponentType<ObjectViewProps>): ComponentType<ObjectViewProps> {
  const Cornered: ComponentType<ObjectViewProps> = (props: ObjectViewProps) => {
    const c = props.corners;
    if (c === undefined) return createElement(View, props);
    const top = c.tl.w > 0 ? c.tl.h : 0;
    const bottom = Math.max(c.bl.w > 0 ? c.bl.h : 0, c.br.w > 0 ? c.br.h : 0);
    const style = { '--po-top': `${Math.round(top)}px`, '--po-bottom': `${Math.round(bottom)}px` } as CSSProperties;
    return createElement('div', { className: 'po-cornered', style }, createElement(View, props));
  };
  Cornered.displayName = `Cornered(${View.displayName ?? View.name ?? 'View'})`;
  return Cornered;
}
