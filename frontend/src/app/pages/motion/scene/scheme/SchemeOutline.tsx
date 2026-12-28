/** A scheme as a nested list: what a screen reader reads, what stands on paper without a drawing, and a quiet way to look something up. */

import { useT } from '../../../../core/i18n';
import { plainWords } from './ink';
import type { SchemeState } from './engine';
import type { Scheme, SchemeItem, SchemeLink } from './scheme';
import { relationWord } from './spelled';
import { ASIDE, splitPlace } from './templates';
import './scheme.css';

export interface OutlineProps {
  readonly scheme: Scheme;
  readonly onOpen?: (item: SchemeItem) => void;
  readonly onPick?: (id: string) => void;
  readonly tip?: (id: string) => readonly string[] | null;
  readonly state?: SchemeState;
}

/** The words of an end of a connection ("item" or "item/inner"). */
export function endWords(s: Scheme, end: string): string {
  const { name, of } = splitPlace(end);
  const x = s.items.find((i) => i.id === name);
  return plainWords((of === '' ? x?.text : x?.child?.items.find((i) => i.id === of)?.text) ?? x?.text ?? end);
}

export function SchemeOutline({ scheme, onOpen, onPick, tip, state }: OutlineProps) {
  useT();
  const said = (l: SchemeLink): string => l.label ?? relationWord(l.kind);
  const line = (x: SchemeItem, id: string, s: Scheme, deep: boolean) => {
    const { name, of } = splitPlace(x.place);
    const cell = [s.rows.find((r) => r.id === name)?.name, s.columns.find((c) => c.id === of)?.name].filter((v) => v !== undefined && v !== '').join(', ');
    const links = s.links.filter((l) => l.from === x.id || l.from.startsWith(`${x.id}/`));
    const press = x.opens !== undefined && onOpen !== undefined && !deep ? () => onOpen(x) : onPick === undefined ? undefined : () => onPick(id);
    const small = tip?.(id) ?? null;
    return (
      <li key={id} data-state={state?.now?.has(id) === true ? 'now' : state?.never?.has(id) === true ? 'never' : undefined}>
        {cell !== '' && <span className="sch-ol-cell">{plainWords(cell)}: </span>}
        {x.role !== undefined && <span className="sch-ol-cell">{plainWords(x.role)}: </span>}
        {x.joint !== undefined && <em>{plainWords(x.joint)} </em>}
        {press === undefined ? <span>{plainWords(x.text)}</span> : <button type="button" className="sch-ol-btn" onClick={press}>{plainWords(x.text)}</button>}
        {x.source !== undefined && <span className="sch-ol-cell"> ({plainWords(x.source)})</span>}
        {x.spoken !== undefined && <span className="sch-ol-cell"> {x.spoken}</span>}
        {small !== null && small.length > 0 && <span className="sch-ol-cell"> {small.join(' · ')}</span>}
        {links.length > 0 && <ul className="sch-ol-links">{links.map((l) => <li key={l.id}>{l.from === x.id ? '' : `${endWords(s, l.from)} `}<em>{said(l)}</em> {endWords(s, l.to)}</li>)}</ul>}
        {!deep && x.child?.short !== undefined && x.child.short !== '' && <p className="sch-ol-short">{plainWords(x.child.short)}</p>}
        {!deep && x.child !== undefined && x.child.items.length > 0 && <ul>{x.child.items.map((k) => line(k, `${x.id}/${k.id}`, x.child!, true))}</ul>}
      </li>
    );
  };
  return (
    <div className="sch-outline">
      {scheme.name !== '' && <p className="sch-ol-name">{plainWords(scheme.name)}</p>}
      {scheme.short !== undefined && scheme.short !== '' && <p className="sch-ol-short">{plainWords(scheme.short)}</p>}
      <ul>{[...scheme.items.filter((x) => x.place !== ASIDE), ...scheme.items.filter((x) => x.place === ASIDE)].map((x) => line(x, x.id, scheme, false))}</ul>
    </div>
  );
}
