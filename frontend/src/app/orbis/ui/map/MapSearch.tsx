/**
 * ORBIS MAP — FIND BY NAME: a tool button that opens a field with the hits under it; choosing one leads there. It stands among the map's
 * tools. No movement: rule M8 belongs to the head of the travel book alone.
 */

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { flushSync } from 'react-dom';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import type { Words } from '../../content/content';
import type { PartView } from '../../run/chosen';
import { findThings, type FoundThing } from './find';
import type { Thing } from './MapCanvas';
import type { MapIndex } from './model';

export function MapSearch({ index, words, part, onGo }: {
  readonly index: MapIndex;
  readonly words: (w: Words | undefined) => string;
  readonly part: PartView | null;
  readonly onGo: (thing: Thing) => void;
}) {
  const t = useT();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const { found, total } = useMemo(
    () => (open ? findThings(index, query, words, part === null ? undefined : (tower) => part.there(tower)) : { found: [], total: 0 }),
    [open, index, query, words, part]
  );
  const at = Math.min(active, found.length - 1);
  const option = (n: number) => `${id}-o${n}`;

  useEffect(() => { if (at >= 0) document.getElementById(`${id}-o${at}`)?.scrollIntoView({ block: 'nearest' }); }, [at, id]);

  const shut = () => { setOpen(false); setQuery(''); setActive(0); };
  /* The field has the cursor in the same tap, otherwise a phone does not open its keyboard. */
  const toggle = () => {
    if (open) { shut(); return; }
    flushSync(() => setOpen(true));
    input.current?.focus();
  };
  const choose = (thing: FoundThing) => {
    shut();
    button.current?.focus();
    onGo({ kind: thing.kind, id: thing.id });
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!open) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); button.current?.focus(); return; }
    if (e.target !== input.current || e.nativeEvent.isComposing || found.length === 0) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActive((at + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(found[at]!); }
  };

  return (
    <div className="orb-find" onKeyDown={key} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) shut(); }}>
      <button ref={button} type="button" className="orb-tool" aria-label={t('orbisMap.find.open')} title={t('orbisMap.find.open')} aria-expanded={open}
        onMouseDown={(e) => e.preventDefault()} onClick={toggle}><Icon name="search" /></button>
      {/* Always there, so that the button is never the last child of its box. */}
      <div className="orb-find-box" hidden={!open} onMouseDown={(e) => { if (e.target !== input.current) e.preventDefault(); }}>
        <input ref={input} className="orb-find-input" type="search" role="combobox" autoComplete="off" spellCheck={false} enterKeyHint="search"
          aria-label={t('orbisMap.find.label')} placeholder={t('orbisMap.find.label')} aria-autocomplete="list" aria-controls={`${id}-list`}
          aria-expanded={found.length > 0} aria-activedescendant={at >= 0 ? option(at) : undefined}
          value={query} onChange={(e) => { setQuery(e.target.value); setActive(0); }} />
        <ul className="orb-find-list" id={`${id}-list`} role="listbox" aria-label={t('orbisMap.find.results')}>
          {found.map((thing, n) => (
            <li key={thing.id} id={option(n)} role="option" aria-selected={n === at} className="orb-find-row" onClick={() => choose(thing)}>
              <span className="orb-find-title">{thing.title}</span>
              {thing.path !== '' && <span className="orb-find-path">{thing.path}</span>}
            </li>
          ))}
        </ul>
        <p className="orb-find-say" role="status">
          {open && query.trim() !== '' && (total === 0 ? t('orbisMap.find.none') : total > found.length ? t('orbisMap.find.more', { count: total - found.length }) : '')}
        </p>
      </div>
    </div>
  );
}
