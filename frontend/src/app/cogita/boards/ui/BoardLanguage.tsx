/**
 * THE LANGUAGE OF THE BOARDS (2026-12-28; `tablice/jezyk`, for whoever writes) — every form with a made-up sample, when it fits, and its
 * movement on a tap; below them the lines and arrows with what they say. Nothing is listed by hand: the forms come from `templates.json` and
 * from what an import added to this base, the lines from `relations.json`. The samples stand in `boardLanguage.json`, in the notation of a
 * ```board block; a form without one shows its own places.
 */

import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import type { Scheme, SchemeItem } from '../../../pages/motion/scene/scheme/scheme';
import { SchemeStage } from '../../../pages/motion/scene/scheme/SchemeStage';
import { readSchemeText } from '../../../pages/motion/scene/scheme/schemeText';
import { BUILT_IN_TEMPLATES, FORM_FAMILIES, isBuiltIn, RELATION, type BoardTemplate, type TemplateBook } from '../../../pages/motion/scene/scheme/templates';
import { Icon } from '../../../ui/icons';
import { formWord } from './words';
import './boards.css';

/** A form that came with an import, shown with the names of its places. */
export function plainSample(t: BoardTemplate): Scheme {
  const items: SchemeItem[] = [];
  const axes = t.axes === true;
  for (const p of axes ? [] : t.places) {
    const owner = p.of === undefined ? undefined : items.find((x) => x.place === p.of)?.id;
    if (p.of !== undefined && owner === undefined) continue;
    for (let i = 0; i < Math.min(p.max ?? 2, 2); i += 1) items.push({ id: `${p.name}${i + 1}`, place: owner === undefined ? p.name : `${p.name}/${owner}`, text: p.name, ...(t.layout === 'axis' ? { at: t.options.way === 'field' ? [0.3 + i * 0.4, 0.3 + i * 0.4] as const : 0.3 + i * 0.4 } : {}) });
  }
  const names = (n: string) => [1, 2].map((i) => ({ id: `${n}${i}`, name: `${n} ${i}` }));
  if (axes) for (const r of [1, 2]) for (const c of [1, 2]) items.push({ id: `x${r}${c}`, place: `r${r}/c${c}`, text: `${r} / ${c}` });
  return { id: t.template, name: '', form: t.template, columns: axes ? names('c') : [], rows: axes ? names('r') : [], items, links: [] };
}
const relationSample = (kind: string): Scheme => ({ id: kind, name: '', form: 'row', columns: [], rows: [], items: [{ id: 'a', place: 'thing', text: 'A' }, { id: 'b', place: 'thing', text: 'B' }], links: [{ id: 'l', from: 'a', to: 'b', kind }] });

export function BoardLanguage({ templates, book }: { readonly templates: readonly BoardTemplate[]; readonly book: TemplateBook }) {
  const t = useT();
  const relations = useMemo(() => { const by = new Map<string, string[]>(); for (const r of RELATION.values()) by.set(r.family, [...(by.get(r.family) ?? []), r.kind]); return [...by]; }, []);
  const all = [...BUILT_IN_TEMPLATES, ...templates.filter((x) => !isBuiltIn(x.template))];
  return (
    <div className="bd-language">
      <h2 className="wk-h2">{t('boardLanguage.title')}</h2>
      <p className="wk-lede">{t('boardLanguage.lead')}</p>
      {FORM_FAMILIES.map((f) => {
        const list = all.filter((x) => x.family === f);
        return list.length === 0 ? null : <section key={f}><h3 className="wk-h3">{t(`boardLanguage.family.${f}`)}</h3><div className="bd-forms">{list.map((x) => <Form key={x.template} of={x} book={book} />)}</div></section>;
      })}
      <h2 className="wk-h2">{t('boardLanguage.lines')}</h2>
      <p className="wk-lede">{t('boardLanguage.linesLead')}</p>
      {relations.map(([f, kinds]) => <section key={f}><h3 className="wk-h3">{t(`boardLanguage.family.${f}`)}</h3><div className="bd-relations">{kinds.map((k) => <Line key={k} kind={k} book={book} />)}</div></section>)}
    </div>
  );
}

/** One form: its name, when it fits, a sample that moves when it is tapped. */
const Form = memo(function Form({ of, book }: { readonly of: BoardTemplate; readonly book: TemplateBook }) {
  const t = useT();
  const own = !isBuiltIn(of.template);
  const scheme = useMemo(() => (own ? plainSample(of) : { ...readSchemeText(of.template, t(`boardLanguage.sample.${of.template}`)).scheme, id: of.template }), [of, own, t]);
  const [showing, setShowing] = useState(0);
  const press = () => setShowing((n) => (n === 0 ? 1 : 0));
  const name = formWord(book, of.template);
  return (
    <article className="bd-form" data-form={of.template}>
      <header className="bd-form-head">
        <h4>{name}</h4>
        <button type="button" className="wk-icon-btn" onClick={press} aria-pressed={showing > 0} aria-label={`${t(showing > 0 ? 'boards.movement.stop' : 'boards.movement.show')}: ${name}`} title={t(showing > 0 ? 'boards.movement.stop' : 'boards.movement.show')} data-form-play=""><Icon name={showing > 0 ? 'pause' : 'play'} /></button>
      </header>
      <p>{own ? of.says : t(`boardLanguage.fits.${of.template}`)}</p>
      {own && <p className="bd-muted">{t('boardLanguage.own')}</p>}
      <OnceSeen className="bd-form-stage" onClick={press}><SchemeStage scheme={scheme} book={book} height="content" showing={showing} onShown={() => setShowing(0)} label={name} /></OnceSeen>
    </article>
  );
});

const Line = memo(function Line({ kind, book }: { readonly kind: string; readonly book: TemplateBook }) {
  const t = useT();
  const scheme = useMemo(() => relationSample(kind), [kind]);
  const word = t(`scheme.relation.${kind}`);
  return <div className="bd-relation" data-relation={kind}><OnceSeen className="bd-relation-sign"><SchemeStage scheme={scheme} book={book} height="content" label={`A ${word} B`} /></OnceSeen><span>{word}</span></div>;
});

/** Eighty drawings are not made at once: each one when it comes near the screen, and then it stays. */
function OnceSeen({ className, onClick, children }: { readonly className: string; readonly onClick?: () => void; readonly children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || box.current === null) return undefined;
    const o = new IntersectionObserver((list) => { if (list.some((x) => x.isIntersecting)) setSeen(true); }, { rootMargin: '400px' });
    o.observe(box.current);
    return () => o.disconnect();
  }, [seen]);
  return <div ref={box} className={className} onClick={onClick}>{seen ? children : null}</div>;
}
export default BoardLanguage;
