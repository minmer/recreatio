/** FORMS — one hour, drawn from its passages. It looks like the present breviary (the same lines, `liturgy.css`), with nothing beside the prayer. */
import { memo, Suspense, useMemo } from 'react';

import { useT } from '../../core/i18n';
import { LinesView } from '../liturgy/LiturgyText';
import { slotTitle } from '../liturgy/slotTitle';
import { entryTextPath } from '../versions/address';
import type { Ground } from '../versions/load';
import { targetOf } from '../versions/types';
import type { Office } from './address';
import { isShown } from './compare';
import { drawPlace } from './draw';
import { fetcherHere, type MissingPiece } from './fetchSlot';
import type { FormHour, FormPlace } from './hour';
import { decideHere } from './rightsSlot';

interface Around { readonly ground: Ground; readonly language: string; readonly onChoice: (key: string, token: string) => void }

export const HourView = memo(function HourView({ form, ...around }: { form: FormHour } & Around) {
  const t = useT(), shown = form.places.filter(isShown), missing = shown.filter(isMissing), psalms = form.psalms?.join() ?? '';
  /* what the missing places of this hour share; another day, hour or psalm is another one */
  const hold = useMemo(() => ({}), [form.date, form.hour, form.day.selected.id, psalms]); // eslint-disable-line react-hooks/exhaustive-deps
  const elsewhere = { date: form.date, hour: form.hour as Office, places: shown.map((p) => p.name), language: around.language, psalms: form.psalms, hold };
  return (
    <article className="lit-office" data-form-hour={form.hour}>
      <h2>{t(`liturgy.hours.${form.hour}`)}{form.vespers === undefined ? '' : ` · ${t(`liturgy.${form.vespers}Vespers`)}`}</h2>
      {form.day.date !== form.date && <p>{form.day.date} · {form.day.selected.title}</p>}
      {!form.complete && <p className="brv-quiet">{t('liturgy.incomplete')}</p>}
      {shown.map((p) => <Place key={p.name} place={p} {...(isMissing(p) ? { piece: { ...elsewhere, place: p.name, first: p === missing[0] } } : {})} {...around} />)}
    </article>
  );
});

const isMissing = (p: FormPlace): boolean => p.parts.length === 0;

function Place({ place: p, piece, ground, onChoice }: { place: FormPlace; /** Its text is not in this collection. */ piece?: MissingPiece } & Around) {
  const t = useT(), title = slotTitle(p.label, t), Fetch = fetcherHere();
  const drawn = useMemo(() => drawPlace(p.parts, ground), [p, ground]);
  const shown = drawn.map((d, i) => { const from = p.parts[i]!.from; return { d, part: p.parts[i]!, may: decideHere({ from, entry: ground.get(targetOf(from)), there: d.state === 'same', use: 'read' }) }; });
  const main = p.parts.find((x) => x.kind === 'main');
  return (
    <section className={`lit-slot is-${p.status}`} data-form-place={p.name}>
      <h3 className="brv-title"><span>{title}</span>{main !== undefined && <a className="brv-where" href={entryTextPath(targetOf(main.from))} aria-label={t('arrangements.breviary.textOf', { place: title })}>{t('arrangements.breviary.text')}</a>}</h3>
      {p.choice !== undefined && (
        <div className="lit-choice" role="group" aria-label={t('liturgy.choice.label', { slot: title })}>
          {p.choice.offered.map((o) => <button key={o.token} type="button" className="lit-choice-one" aria-pressed={o.token === p.choice!.chosen} onClick={() => onChoice(p.choice!.key, o.token)}>{o.words}{o.label !== undefined && <small> · {o.label}</small>}</button>)}
        </div>
      )}
      {p.status !== 'ready' && <p className="lit-status">{t(`liturgy.status.${p.status}`)}</p>}
      {piece !== undefined && Fetch !== null && <Suspense fallback={null}><Fetch piece={piece} /></Suspense>}
      {shown.map(({ d, part, may }, i) => (
        <div key={i} className={`lit-part is-${part.kind}`} data-form-part={part.kind}>
          {(part.kind === 'antiphon' || part.kind === 'antiphon_repeat') && <span className="lit-ant-label">{t('liturgy.view.ant')} </span>}
          {may.step === 1 && d.state === 'same' ? <LinesView lines={d.lines} />
            : <p className="brv-quiet">{t(d.state === 'changed' ? 'arrangements.part.changed' : 'arrangements.part.closed')}{may.link !== undefined && <> <a href={may.link} target="_blank" rel="noreferrer">{t('arrangements.part.find')}</a></>}</p>}
        </div>
      ))}
    </section>
  );
}
