/** The questions and boards that belong to an entry or a tower: those one learns there, those that treat it, those on which it stands. */

import { useMemo } from 'react';

import { useT } from '../../../core/i18n';
import { useCtx } from '../../ui';
import { boardWorld } from '../boardWorld';
import { BOARDS_WORD, depthWord } from './words';
import './boards.css';

export default function BoardsHereList({ target, className }: { target: string; className?: string | undefined }) {
  const t = useT();
  const { lib, href } = useCtx();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const world = useMemo(() => boardWorld(lib), [lib, lib.revision]);
  const { issues, boards } = useMemo(() => {
    const is = (token: string): boolean => (lib.entity(token)?.id ?? lib.byImportRef(token.replace(/^@/, '').toLowerCase(), 'entity')?.id) === target;
    const learned = [...world.issues.values()].filter((i) => i.id !== target && i.learn.some(is));
    const ids = new Set([...world.boardsAbout(target), ...world.standsOn(target).flatMap((s) => { const b = world.board(s.board); return b === undefined ? [] : [b]; }), ...learned.flatMap((i) => world.boardsAbout(i.id))].map((b) => b.id));
    return { issues: learned, boards: [...ids].map((id) => world.board(id)!) };
  }, [world, lib, target]);
  if (issues.length + boards.length === 0) return null;
  return (
    <section className={`cg-ph${className === undefined ? '' : ` ${className}`}`} data-boards-here={boards.length}>
      <h3 className="cg-ph-title">{t('boards.here.title')}</h3>
      <ul className="bd-list">
        {issues.map((i) => <li key={i.id}><a className="wk-link" href={href(BOARDS_WORD, 'z', i.id)}>{i.name}</a></li>)}
        {boards.slice(0, 12).map((b) => <li key={b.id}><a className="wk-link" href={href(BOARDS_WORD, 't', b.id)}>{b.name}</a> <span className="bd-muted">{depthWord(b.depth)}</span></li>)}
      </ul>
    </section>
  );
}
