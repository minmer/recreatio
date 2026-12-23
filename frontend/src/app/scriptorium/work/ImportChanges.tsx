/**
 * WAS DER LETZTE IMPORT GEÄNDERT HAT (2026-12-06) — zugeklappt EINE Zeile („Teil: 4 · 24 Regeln"), aufgeklappt die
 * Knoten mit Titel und Verweis, je Ebene benannt, die Regeln in einer eigenen Falte. Nie technische Schlüssel: der
 * Titel kommt aus dem Speicher (`store.title`), sonst aus dem Protokoll; sieht er noch wie ein Schlüssel aus (ohne
 * Leerzeichen, mit „-"), steht die Art mit einer Nummer da.
 */

import { useState } from 'react';

import { fmtDate, tOr, useT, type T } from '../../core/i18n';
import { itemsOf, str } from '../../library/libraryKinds';
import { levelOf, type WorkModel } from './workModel';
import type { WorkCtx } from './WorkView';
import { ImportUndo } from '../UndoImportPanel';
import { importRuns } from '../importUndo';

export interface ChangeLine {
  readonly id: string;
  readonly kind: string;
  readonly change: 'new' | 'changed' | 'removed';
  readonly title: string;
  readonly fields: readonly string[];
  /** Für Knoten: die Ebene (Tiefe), -1 unbekannt (gelöscht). */
  readonly depth: number;
}

export interface ChangeGroup {
  /** `node:<tiefe>` für Knoten, sonst die Art. */
  readonly key: string;
  readonly kind: string;
  readonly depth: number;
  readonly lines: readonly ChangeLine[];
}

/** Sieht wie ein Schlüssel aus: keine Leerzeichen und ein Bindestrich (`wlk-r-12`). */
export const looksLikeKey = (title: string): boolean => title !== '' && !/\s/u.test(title) && title.includes('-');

/** Die Änderungen eines Protokolls, gruppiert: Knoten je Ebene (in Ebenenfolge), dann die anderen Arten. */
export function changeGroups(log: { data: Record<string, unknown> } | undefined, model: WorkModel, titleOf: (id: string) => string | undefined): ChangeGroup[] {
  if (log === undefined) return [];
  const groups = new Map<string, { kind: string; depth: number; lines: ChangeLine[] }>();
  for (const c of itemsOf(log.data, 'changes')) {
    const id = str(c, 'id');
    const kind = str(c, 'kind') || 'entry';
    const change = str(c, 'change') === 'new' ? 'new' : str(c, 'change') === 'removed' ? 'removed' : 'changed';
    const depth = kind === 'node' ? model.nodes.get(id)?.depth ?? -1 : -1;
    const key = kind === 'node' ? `node:${depth}` : kind;
    const g = groups.get(key) ?? { kind, depth, lines: [] };
    const stored = titleOf(id);
    const raw = (stored !== undefined && stored.trim() !== '' ? stored : str(c, 'title')).trim();
    g.lines.push({ id, kind, change, title: looksLikeKey(raw) ? '' : raw, fields: str(c, 'fields').split(',').map((f) => f.trim()).filter((f) => f !== ''), depth });
    groups.set(key, g);
  }
  const rank = (g: { kind: string; depth: number }) => (g.kind === 'project' ? -2 : g.kind === 'node' ? (g.depth < 0 ? 999 : g.depth) : 1000);
  return [...groups].map(([key, g]) => ({ key, ...g })).sort((a, b) => rank(a) - rank(b) || a.kind.localeCompare(b.kind));
}

/** Der Name einer Gruppe mit ihrer Zahl, in der Sprache der Oberfläche. */
export function groupLabel(g: ChangeGroup, model: WorkModel, t: T): string {
  const count = g.lines.length;
  if (g.kind === 'node') {
    if (g.depth < 0) return t('workReview.changes.kinds.node', { count });
    return t('workReview.changes.levelCount', { level: levelOf(model, g.depth).name || t('workReview.levelN', { n: g.depth + 1 }), count });
  }
  return tOr(`workReview.changes.kinds.${g.kind}`, t('workReview.changes.kinds.entry', { count }), { count }, t.lang);
}

/** Die eine Zeile: „Teil: 5 · 24 Regeln". */
export function changeSummary(groups: readonly ChangeGroup[], model: WorkModel, t: T): string {
  return groups.map((g) => groupLabel(g, model, t)).join(' · ');
}

export function ImportChanges({ ctx }: { ctx: WorkCtx }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const { model, lastImport } = ctx.work;
  const titleOf = (id: string) => { const e = ctx.store.get(id); return e === undefined ? undefined : ctx.store.title(e); };
  const groups = changeGroups(lastImport, model, titleOf);
  if (lastImport === undefined || groups.length === 0) return null;
  const at = str(lastImport.data, 'at');
  const importId = str(lastImport.data, 'importId');
  const run = importId === '' || !open ? undefined : importRuns(ctx.store.all()).find((r) => r.importId === importId);
  const when = at === '' || Number.isNaN(new Date(at).getTime()) ? '' : fmtDate(new Date(at), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, t.lang);
  const name = (l: ChangeLine, i: number) => l.title || t('workReview.changes.unnamed', { kind: tOr(`workReview.changes.kindName.${l.kind}`, l.kind, undefined, t.lang), n: i + 1 });
  const fieldNames = (l: ChangeLine) => l.fields.map((f) => tOr(`libraryKinds.${l.kind === 'unittemplate' ? 'unitTemplate' : l.kind}.fields.${f}.label`, f, undefined, t.lang)).join(', ');
  const line = (l: ChangeLine, i: number) => {
    const node = l.kind === 'node' ? model.nodes.get(l.id) : undefined;
    const where = node === undefined ? null : node.children.length > 0 ? ctx.href('przeglad', node.id) : node.parent === null ? ctx.href('przeglad') : ctx.href('przeglad', node.parent);
    return (
      <li key={`${l.id}-${i}`} className={`ic-line is-${l.change}`}>
        {where === null ? <span>{name(l, i)}</span> : <a href={where}>{name(l, i)}</a>}
        <span className="ic-what"> {t(`workReview.changes.change.${l.change}`)}{l.change === 'changed' && l.fields.length > 0 ? ` — ${fieldNames(l)}` : ''}</span>
      </li>
    );
  };
  return (
    <section className="ic" aria-label={t('workReview.changes.title')}>
      <button type="button" className="ic-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="ic-title">{t('workReview.changes.title')}</span>
        {when !== '' && <span className="ic-when">{when}</span>}
        <span className="ic-summary">{changeSummary(groups, model, t)}</span>
      </button>
      {open && (
        <div className="ic-body">
          {groups.map((g) => g.kind === 'node' || g.kind === 'project' ? (
            <div key={g.key} className="ic-group">
              <h3 className="ic-group-title">{groupLabel(g, model, t)}</h3>
              <ul className="ic-list">{g.lines.slice(0, 300).map(line)}</ul>
            </div>
          ) : (
            <details key={g.key} className="ic-group ic-fold">
              <summary className="ic-group-title">{groupLabel(g, model, t)}</summary>
              <ul className="ic-list">{g.lines.slice(0, 300).map(line)}</ul>
            </details>
          ))}
          {/* 2026-12-23 — the whole import back (`importUndo.ts`): the same panel as in the trash */}
          {run !== undefined && <ImportUndo store={ctx.store} run={run} writes={ctx.library.writes} />}
        </div>
      )}
    </section>
  );
}
