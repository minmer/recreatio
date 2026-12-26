/**
 * 2026-12-26 — WHAT A CUT OR A JOIN WOULD DO, IN WORDS (documentation/COGITA-WORLDS.md, 4d): the preview (`preview.ts`) as lines with a number each;
 * a tap opens the names. Nothing is counted here, and nothing is shown that is zero.
 */

import type { ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { TexText } from '../../../ui/tex/Tex';
import { DOC_LABEL, isDocKind } from '../../kinds';
import type { CogitaLibrary } from '../../store';
import { entityNameTex } from '../../ui';
import type { Crossing, Home, Refusal } from './plan';
import type { CutPreview, FreshFindings, JoinPreview, Naming, PreviewWorld } from './preview';
import type { Difference } from './tryCut';

type T = ReturnType<typeof useT>;
/** So many names of a line are listed; of the rest the number. */
const NAMES = 30;

/** What a thing is called: an entry by its name, a path, story or laboratory by its title. */
export function nameOf(libs: readonly CogitaLibrary[], id: string): string {
  for (const lib of libs) {
    if (lib.entity(id) !== undefined) return entityNameTex(lib, id);
    const data = lib.entry(id)?.data;
    for (const v of [data?.title, data?.name]) if (typeof v === 'string' && v.trim() !== '') return v;
    const kind = lib.entry(id)?.kind;
    if (kind !== undefined && isDocKind(kind)) return DOC_LABEL[kind];
  }
  return '…';
}

function Line({ mark, says, names, warn = false }: { mark: string; says: string; names?: readonly ReactNode[]; warn?: boolean }) {
  const t = useT();
  const cls = `cw-line${warn ? ' is-warn' : ''}`;
  if (names === undefined || names.length === 0) return <li className={cls} data-cut-line={mark}><span>{says}</span></li>;
  return (
    <li className={cls} data-cut-line={mark}>
      <details>
        <summary>{says}</summary>
        <ul>
          {names.slice(0, NAMES).map((n, i) => <li key={i}>{n}</li>)}
          {names.length > NAMES && <li className="cg-muted">{t('worldCut.says.more', { count: names.length - NAMES })}</li>}
        </ul>
      </details>
    </li>
  );
}

/** One of the worlds there will be. */
function World({ w, says, libs }: { w: PreviewWorld; says: string; libs: readonly CogitaLibrary[] }) {
  const t = useT();
  const facts = ([['towers', w.towers.length], ['questions', w.questions], ['paths', w.paths], ['stories', w.stories.length], ['labs', w.labs.length], ['sessions', w.sessions]] as const).filter(([, n]) => n > 0);
  return (
    <div className="cw-world" data-cut-world={w.id}>
      <p className="cg-muted">{says}</p>
      <h4>{w.name}</h4>
      <ul>{facts.map(([k, n]) => <li key={k}>{t(`worldCut.facts.${k}`, { count: n })}</li>)}</ul>
      <details>
        <summary>{t('worldCut.says.which')}</summary>
        <ul className="cw-names">{w.towers.map((id) => <li key={id}><TexText text={nameOf(libs, id)} /></li>)}</ul>
      </details>
    </div>
  );
}

const naming = (t: T, list: readonly Naming[], libs: readonly CogitaLibrary[]): ReactNode[] =>
  list.map((n) => <>{t('worldCut.says.names', { world: n.name })} <TexText text={n.things.map((id) => nameOf(libs, id)).join(' · ')} /></>);

export function CutSays({ lib, p }: { lib: CogitaLibrary; p: CutPreview }) {
  const t = useT();
  const libs = [lib];
  const { lists } = p;
  const name = (id: string): ReactNode => <TexText text={nameOf(libs, id)} />;
  const where: Readonly<Record<Home, string>> = { here: p.here.name, there: p.there.name, common: p.common?.name ?? '' };
  const cross = (list: readonly Crossing[], key: string): ReactNode[] => list.map((c) => <>{name(c.from)} <span className="cg-muted">{t(`worldCut.says.${key}`)}</span> {name(c.to)}</>);
  const kindOf = (kind: string): string => (isDocKind(kind) ? DOC_LABEL[kind] : lib.kind(kind)?.name ?? t('worldCut.says.entries'));
  const kinds = (list: readonly { readonly kind: string; readonly count: number }[], shared = false): ReactNode[] =>
    list.map((k) => `${shared && !isDocKind(k.kind) && lib.kind(k.kind) === undefined ? t('worldCut.says.shared') : kindOf(k.kind)}: ${k.count}`);
  const sum = (list: readonly { readonly count: number }[]): number => list.reduce((n, k) => n + k.count, 0);
  const line = (mark: string, count: number, names?: readonly ReactNode[], more: Readonly<Record<string, string>> = {}, warn = false): ReactNode =>
    (count === 0 ? null : <Line key={mark} mark={mark} says={t(`worldCut.line.${mark}`, { count, ...more })} names={names} warn={warn} />);
  return (
    <>
      <div className="cw-worlds">
        <World w={p.here} says={t('worldCut.says.stays')} libs={libs} />
        <World w={p.there} says={t('worldCut.says.fresh')} libs={libs} />
      </div>
      <ul className="cw-lines">
        {line('needs', lists.needs.length, cross(lists.needs, 'needs'))}
        {line('torn', lists.torn.length, lists.torn.map((x) => <>{name(x.id)} <span className="cg-muted">{t('worldCut.says.torn', { here: x.here, there: x.there, world: where[x.side] })}</span></>))}
        {line('away', lists.away.length, cross(lists.away, 'shows'), {}, true)}
        {line('between', lists.between.length, lists.between.map((x) => name(x.id)))}
        {line('copies', lists.copies.length, lists.copies.map((x) => <>{name(x.of)} <span className="cg-muted">{t('worldCut.says.copyIn', { world: where[x.side] })}</span></>))}
        {line('links', lists.links.length + lists.turned.length, cross([...lists.links, ...lists.turned], 'links'))}
        {p.common !== null && line('common', sum(lists.common), kinds(lists.common, true), { name: p.common.name })}
        {line('loose', lists.loose.length, cross(lists.loose, 'proves'), {}, true)}
        {line('unclear', lists.unclear.length, cross(lists.unclear, 'links'), {}, true)}
        {line('staying', sum(lists.staying), kinds(lists.staying), { world: p.here.name })}
        {line('files', lists.files, undefined, { world: p.here.name })}
        {line('additions', p.additions.length, naming(t, p.additions, libs), { world: p.here.name })}
        {line('neighbours', p.neighbours.length, naming(t, p.neighbours, libs))}
      </ul>
      <Limits />
      <Unknown list={p.unknown} />
    </>
  );
}

/** What does not follow by itself: said before anybody presses the button. */
const LIMITS = ['lessons', 'seats', 'pages', 'agents'] as const;
function Limits() {
  const t = useT();
  return (
    <div data-cut-limits="">
      <p><strong>{t('worldCut.limits.title')}</strong></p>
      <ul className="cw-lines">{LIMITS.map((k) => <Line key={k} mark={`limit-${k}`} says={t(`worldCut.limits.${k}`)} />)}</ul>
    </div>
  );
}

export function JoinSays({ lib, other, p }: { lib: CogitaLibrary; other: CogitaLibrary; p: JoinPreview }) {
  const t = useT();
  const libs = [lib, other];
  const count = p.lists.staying.reduce((n, k) => n + k.count, 0);
  return (
    <>
      <p data-join-sum="">{t('worldCut.join.sum', { into: p.into.name, gone: p.gone.name, a: p.towers.a, b: p.towers.b })}</p>
      <ul className="cw-lines">
        {p.clashes.length > 0 && <Line mark="clashes" warn says={t('worldCut.line.clashes', { count: p.clashes.length })} names={p.clashes.map((c) => <><TexText text={nameOf([lib], c.a)} /> <span className="cg-muted">{t(`worldCut.says.clash.${c.why}`)}</span> <TexText text={nameOf([other], c.b)} /> <code>@{c.name.replace(/^@/, '')}</code></>)} />}
        {p.lists.together.length > 0 && <Line mark="together" says={t('worldCut.line.together', { count: p.lists.together.length })} names={p.lists.together.map(([id]) => <TexText text={nameOf(libs, id)} />)} />}
        {p.lists.healed > 0 && <Line mark="healed" says={t('worldCut.line.healed', { count: p.lists.healed })} />}
        {count > 0 && <Line mark="left" says={t('worldCut.line.left', { count, world: p.gone.name })} names={p.lists.staying.map((k) => `${isDocKind(k.kind) ? DOC_LABEL[k.kind] : other.kind(k.kind)?.name ?? t('worldCut.says.entries')}: ${k.count}`)} />}
        {p.additions.length > 0 && <Line mark="additions" says={t('worldCut.line.additions', { count: p.additions.length, world: p.gone.name })} names={naming(t, p.additions, [other])} />}
        {p.neighbours.length > 0 && <Line mark="neighbours" says={t('worldCut.line.neighbours', { count: p.neighbours.length })} names={naming(t, p.neighbours, [other])} />}
      </ul>
      <Limits />
      <Unknown list={p.unknown} />
    </>
  );
}

function Unknown({ list }: { list: readonly string[] }) {
  const t = useT();
  return (
    <details className="cw-unknown" data-cut-unknown="">
      <summary>{t('worldCut.unknown.title')}</summary>
      <ul>{list.map((k) => <li key={k}>{t(`worldCut.unknown.${k}`)}</li>)}</ul>
    </details>
  );
}

/** Why it cannot be done. */
export function Refused({ list, nameOfBase }: { list: readonly Refusal[]; nameOfBase: (id: string) => string }) {
  const t = useT();
  return (
    <ul className="cw-lines" data-cut-refused="">
      {list.map((r) => <li key={`${r.code}|${r.what ?? ''}`} className="cw-line is-warn" data-cut-refusal={r.code}><span>{t(`worldCut.refused.${r.code}`, { what: r.what === undefined ? '' : nameOfBase(r.what), count: r.count ?? 0, max: r.max ?? 0 })}</span></li>)}
    </ul>
  );
}

const KIND_OF: Readonly<Record<Difference['what'], 'towers' | 'places' | 'answers' | 'values'>> = {
  tower: 'towers', won: 'towers', level: 'towers', known: 'towers', falls: 'towers', open: 'towers', place: 'places', answers: 'answers', value: 'values', suspended: 'values'
};
/** The result of the trial: nothing changes — or what would. */
export function TrialSays({ libs, differences, fresh }: { libs: readonly CogitaLibrary[]; differences: readonly Difference[]; fresh: readonly FreshFindings[] }) {
  const t = useT();
  const by = new Map<string, Set<string>>();
  for (const d of differences) { const k = KIND_OF[d.what]; const had = by.get(k) ?? new Set<string>(); had.add(d.of); by.set(k, had); }
  const found = fresh.flatMap((f) => f.fresh), must = found.filter((f) => f.weight === 'must'), hints = found.filter((f) => f.weight !== 'must');
  return (
    <div data-cut-trial={differences.length === 0 ? 'same' : 'differs'}>
      {differences.length === 0 ? <p className="cw-good">{t('worldCut.trial.same')}</p> : (
        <>
          <p className="wk-warn">{t('worldCut.trial.differs')}</p>
          <ul className="cw-lines">
            {[...by].map(([k, ids]) => <Line key={k} mark={`trial-${k}`} warn says={t(`worldCut.trial.${k}`, { count: ids.size })} names={k !== 'towers' ? undefined : [...ids].map((id) => <TexText text={nameOf(libs, id)} />)} />)}
          </ul>
        </>
      )}
      {found.length > 0 && (
        <ul className="cw-lines">
          {must.length > 0 && <Line mark="errors" warn says={t('worldCut.trial.errors', { count: must.length })} names={must.map((f) => f.message)} />}
          {hints.length > 0 && <Line mark="findings" says={t('worldCut.trial.findings', { count: hints.length })} names={hints.map((f) => f.message)} />}
        </ul>
      )}
    </div>
  );
}
