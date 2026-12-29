/**
 * ORBIS — the tree of goals: goals on top, every tower once, lines to what builds on it. A wide screen draws the lines; a phone
 * shows the same rows as a list that says in words what each tower leads to. States are told by sign, word and border.
 */

import { useLayoutEffect, useRef, useState } from 'react';

import { useT } from '../../../core/i18n';
import type { Tree, TreeNode } from '../../core/tree';
import type { TowerId } from '../../core/types';
import type { Session } from '../../run/session';
import { useNames } from '../learn/common';
import { shapeOf } from './treeShape';

const SIGN: Record<TreeNode['state'], string> = { done: '✓', now: '▶', later: '⋯', unchecked: '?' };

export function TowerCard({ session, node, next, onOpen }: { readonly session: Session; readonly node: TreeNode; readonly next: boolean; readonly onOpen: () => void }) {
  const t = useT();
  const names = useNames(session);
  return (
    <button type="button" className={`ort-card is-${node.state}${next ? ' is-next' : ''}`} onClick={onOpen} data-ort-tower={node.tower} data-ort-state={node.state}>
      <span className="ort-name">{names.tower(node.tower)}</span>
      <span className="ort-state"><span aria-hidden="true">{SIGN[node.state]} </span>{t(`orbisTree.state.${node.state}`)}</span>
      {(node.goal || next) && (
        <span className="ort-marks">
          {node.goal && <span className="ort-mark">{t('orbisTree.goal')}</span>}
          {next && <span className="ort-mark">{t('orbisTree.suggested')}</span>}
        </span>
      )}
    </button>
  );
}

export function TreeDrawing({ session, tree, next, onOpen }: { readonly session: Session; readonly tree: Tree; readonly next: TowerId | null; readonly onOpen: (id: TowerId) => void }) {
  const t = useT();
  const names = useNames(session);
  const [opened, setOpened] = useState<ReadonlySet<TowerId>>(new Set());
  const shape = shapeOf(tree, opened);
  const box = useRef<HTMLDivElement | null>(null);
  const [paths, setPaths] = useState<{ readonly w: number; readonly h: number; readonly d: readonly string[] }>({ w: 0, h: 0, d: [] });
  const key = shape.lines.map((l) => l.join('>')).join(' ') + shape.rows.map((r) => r.join(',')).join(';') + t.lang;

  useLayoutEffect(() => {
    const el = box.current;
    if (el === null) return undefined;
    const draw = () => {
      const base = el.getBoundingClientRect();
      const at = new Map([...el.querySelectorAll<HTMLElement>('[data-ort-tower]')].map((c) => [c.dataset.ortTower!, c.getBoundingClientRect()]));
      const d = shape.lines.flatMap(([above, below]) => {
        const a = at.get(above), b = at.get(below);
        if (a === undefined || b === undefined) return [];
        const x1 = a.left + a.width / 2 - base.left, y1 = a.bottom - base.top, x2 = b.left + b.width / 2 - base.left, y2 = b.top - base.top;
        const mid = (y1 + y2) / 2;
        return [`M${x1.toFixed(1)} ${y1.toFixed(1)}C${x1.toFixed(1)} ${mid.toFixed(1)} ${x2.toFixed(1)} ${mid.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`];
      });
      setPaths({ w: base.width, h: base.height, d });
    };
    draw();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(draw) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- the key stands for the shape

  const toggle = (id: TowerId) => setOpened((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });

  return (
    <div className="ort-drawing" ref={box}>
      <svg className="ort-lines" width={paths.w} height={paths.h} aria-hidden="true">{paths.d.map((d, i) => <path key={i} d={d} />)}</svg>
      <ol className="ort-rows">
        {shape.rows.map((row, depth) => (
          <li key={depth}>
            <ul className="ort-row">
              {row.map((id) => {
                const node = tree.nodes.get(id)!;
                const hidden = shape.folded.get(id);
                return (
                  <li key={id}>
                    <TowerCard session={session} node={node} next={id === next} onOpen={() => onOpen(id)} />
                    {node.above.length > 0 && <span className="ort-for">{t('orbisTree.for', { towers: node.above.map((a) => names.tower(a)).join(', ') })}</span>}
                    {(hidden !== undefined || opened.has(id) && node.needs.length > 0) && (
                      <button type="button" className="wk-link-btn ort-fold" aria-expanded={opened.has(id)} data-ort-fold={id} onClick={() => toggle(id)}>
                        {hidden !== undefined ? t('orbisTree.unfold', { count: hidden }) : t('orbisTree.fold')}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** A large goal: the regions first, each opening its towers. */
export function TreeRegions({ session, tree, next, onOpen }: { readonly session: Session; readonly tree: Tree; readonly next: TowerId | null; readonly onOpen: (id: TowerId) => void }) {
  const t = useT();
  const names = useNames(session);
  const by = new Map<string, TreeNode[]>();
  for (const node of tree.nodes.values()) {
    const region = session.world.towers.get(node.tower)?.region ?? '';
    const list = by.get(region);
    if (list === undefined) by.set(region, [node]); else list.push(node);
  }
  const rank = new Map(tree.order.map((id, i) => [id, i]));
  const regions = [...by].sort((a, b) => Math.min(...a[1].map((n) => rank.get(n.tower) ?? 1e9)) - Math.min(...b[1].map((n) => rank.get(n.tower) ?? 1e9)));
  return (
    <ul className="ort-regions">
      {regions.map(([id, nodes]) => <Region key={id} session={session} title={names.region(id)} nodes={nodes} rank={rank} next={next} onOpen={onOpen} t={t} />)}
    </ul>
  );
}

function Region({ session, title, nodes, rank, next, onOpen, t }: {
  readonly session: Session; readonly title: string; readonly nodes: readonly TreeNode[]; readonly rank: ReadonlyMap<TowerId, number>;
  readonly next: TowerId | null; readonly onOpen: (id: TowerId) => void; readonly t: ReturnType<typeof useT>;
}) {
  const [open, setOpen] = useState(() => nodes.some((n) => n.tower === next));
  const done = nodes.filter((n) => n.state === 'done').length;
  return (
    <li className="ort-region">
      <button type="button" className="ort-region-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="ort-name">{title}</span>
        <span className="ort-state">{t('orbisTree.ofTowers', { done, count: nodes.length })}</span>
        <span aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <ul className="ort-row">
          {[...nodes].sort((a, b) => (rank.get(a.tower) ?? 1e9) - (rank.get(b.tower) ?? 1e9)).map((n) => (
            <li key={n.tower}><TowerCard session={session} node={n} next={n.tower === next} onOpen={() => onOpen(n.tower)} /></li>
          ))}
        </ul>
      )}
    </li>
  );
}
