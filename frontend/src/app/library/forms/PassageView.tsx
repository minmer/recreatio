/** FORMS — one place of an arrangement as it is read. Other words than those that were meant are never shown as if they were: then the difference stands here. */
import { useMemo } from 'react';

import { useT } from '../../core/i18n';
import { Loading } from '../../ui/Loading';
import { LinesView } from '../liturgy/LiturgyText';
import { carrierPath } from '../versions/address';
import { ChangedBox } from '../versions/ChangedBox';
import type { Ground } from '../versions/load';
import type { Answer, Now } from '../versions/repair';
import { targetOf, type Carrier } from '../versions/types';
import { breviaryPath, type Office } from './address';
import type { Row } from './arrangement';
import { drawWords, readAtOnce } from './draw';
import { decideHere } from './rightsSlot';
import { sourceOf, sourceWords, titleOfPassage, useSaid } from './said';

export type OnAnswer = (row: Row, how: Answer, old: string | null, now: Now) => Promise<void>;

/** `single`: this place alone on its page, its title stands above. */
export function PlaceView({ row, ground, href, onAnswer, single = false }: { row: Row; ground: Ground; href?: string; onAnswer?: OnAnswer; single?: boolean }) {
  const t = useT(), number = row.number === '' ? null : <span className="arr-number">{row.number} </span>;
  switch (row.block) {
    case 'heading': return single ? null : <h2 className="arr-heading" data-place={row.id}>{number}{row.title}</h2>;
    case 'rubric': return <p className="arr-rubric" data-place={row.id}>{row.line}</p>;
    case 'words': return <div className="arr-words" data-place={row.id}>{row.line.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>;
    case 'hour': return (
      <section className="arr-place" data-place={row.id}>
        {!single && <h3>{number}{row.title || `${t(`liturgy.hours.${row.at.hour}`)} · ${row.at.date}`}</h3>}
        <p><a href={breviaryPath(row.at.libraryId, row.at.date, row.at.hour === 'mass' ? undefined : row.at.hour as Office)}>{t('arrangements.place.hour', { hour: t(`liturgy.hours.${row.at.hour}`), date: row.at.date })}</a></p>
      </section>
    );
    case 'gone': return <section className="arr-place" data-place={row.id}>{!single && row.title !== '' && <h3>{number}{row.title}</h3>}<p className="brv-quiet">{t('arrangements.place.gone')}</p></section>;
    default: return <Passage row={row} ground={ground} number={number} href={href} onAnswer={onAnswer} single={single} />;
  }
}

function Passage({ row, ground, number, href, onAnswer, single }: { row: Extract<Row, { block: 'passage' }>; ground: Ground; number: React.ReactNode; href?: string; onAnswer?: OnAnswer; single: boolean }) {
  const t = useT(), said = useSaid(row.from, ground, row.loose === true), title = titleOfPassage(row, ground), from = said?.from ?? row.from;
  const drawn = useMemo(() => (said === null ? null : drawWords({ from: said.from, ...(row.division === undefined ? {} : { division: row.division }) }, said.words, said.r, (c: Carrier) => readAtOnce(c, ground) ?? { words: { state: 'closed' }, r: null })), [said, row.division, ground]);
  const entry = from.in === 'source' ? undefined : ground.get(targetOf(from)), source = sourceOf(from, ground);
  const may = decideHere({ from, ...(entry === undefined ? {} : { entry }), ...(source === undefined ? {} : { source }), there: drawn?.state === 'same' || drawn?.state === 'changed', use: 'read' });
  const known = sourceWords(from, ground);
  return (
    <section className="arr-place" data-place={row.id} data-said={drawn?.state ?? 'reading'}>
      {!single && (title !== '' || number !== null) && <h3>{number}{href === undefined || title === '' ? title : <a href={href}>{title}</a>}</h3>}
      {drawn === null ? <Loading lines={2} label={t('common.loading')} />
        : may.step === 1 && drawn.state === 'same' ? <LinesView lines={drawn.lines} />
        : may.step === 1 && drawn.state === 'changed' ? <ChangedBox from={from} ground={ground} {...(onAnswer === undefined ? {} : { onAnswer: (how: Answer, old: string | null, now: Now) => onAnswer(row, how, old, now) })} />
        : <p className="brv-quiet">{t(drawn.state === 'missing' ? `versions.missing.${drawn.why}` : 'arrangements.part.closed')}{may.link !== undefined && <> <a href={may.link} target="_blank" rel="noreferrer">{t('arrangements.part.find')}</a></>}</p>}
      {(entry !== undefined || source !== undefined) && <p className="arr-source"><a href={carrierPath(from)}>{known === '' ? t('versions.reader.open') : known}</a></p>}
    </section>
  );
}
