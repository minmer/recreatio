/**
 * A WAY OUT OF THE GALLERY (2026-12-28): a real link with the address of the public room (so it can be copied, opened in a new tab and read aloud as a
 * link) that opens in place on an ordinary tap.
 */

import { createContext, useContext, type MouseEvent, type ReactNode } from 'react';

import { NO_FILTER } from '../room';
import { addressOf, HOME, type Where } from '../roomAddress';

export type Patch = Partial<Where>;

export const toSermon = (id: string): Patch => ({ open: id });
export const toSeries = (id: string): Patch => ({ view: 'new', filter: { ...NO_FILTER, series: id } });
export const toTopic = (topic: string): Patch => ({ view: 'new', filter: { ...NO_FILTER, topic } });
export const toIssue = (id: string): Patch => ({ issue: id });
export const TO_ALL: Patch = { view: 'new' };

export const GoContext = createContext<(patch: Patch) => void>(() => undefined);

const plain = (e: MouseEvent): boolean => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

export function Way({ to, at, className, children, hidden = false, mark }: {
  to: Patch;
  /** Asked at the tap: what is known only then (the second the recording stands at). */
  at?: () => Patch;
  className?: string;
  children: ReactNode;
  /** A second way to the same place (the picture beside its title): not for the keyboard and not read aloud. */
  hidden?: boolean;
  /** For the checks. */
  mark?: string;
}) {
  const go = useContext(GoContext);
  return (
    <a className={className} href={addressOf({ ...HOME, ...to })} data-show-way={mark} {...(hidden ? { tabIndex: -1, 'aria-hidden': true } : {})}
      onClick={(e) => { if (!plain(e)) return; e.preventDefault(); go({ ...to, ...at?.() }); }}>
      {children}
    </a>
  );
}
