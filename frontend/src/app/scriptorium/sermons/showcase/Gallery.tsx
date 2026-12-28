/**
 * THE OTHER SERMONS (2026-12-28; documentation/SCRIPTORIUM.md „The gallery of sermons"): tiles by date or by series, an index by question or by
 * season. A picture stands once for its series. Where no sermon has a picture, no empty places stand for them: then the words are the gallery.
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { useIssues } from '../../../cogita/boards/useIssues';
import { fmtDate, useT, type T } from '../../../core/i18n';
import { str } from '../../../library/libraryKinds';
import { dateWords } from '../../sermon';
import { litDayName } from '../litDay';
import { pictureOfPlace, pictureOfText, type PictureAt } from '../picture';
import type { Room } from '../room';
import type { Sermon } from '../sermonModel';
import type { OpenFile } from '../SermonPlayer';
import { accentOf, ShowPicture } from './ShowPicture';
import { firstOf, IN_SECTION, IN_TILE, moreOf, placeOf, runsOf, sectionsOf, type Section, type Tile } from './showcaseModel';
import type { ShowGroup } from './showcaseSettings';
import { TO_ALL, toIssue, toSeries, toSermon, toTopic, Way } from './ways';

interface Look { readonly room: Room; readonly openFile: OpenFile; /** Some of them have a picture. */ readonly pictures: boolean; readonly level: 'h3' | 'h4' }

const whenOf = (s: Sermon, t: T): string => (s.date === '' ? '' : dateWords(s.date, t.lang));
const dayOf = (s: Sermon): string => (s.litDay === '' ? s.occasion : litDayName(s.litDay, s.litTitle));
/** The first reading as its author wrote it, when it is short enough to stand large. */
const readingOf = (s: Sermon): string => { const first = s.readings.split(';')[0]!.trim(); return first.length <= 16 ? first : ''; };

function dayAndMonth(iso: string, t: T): readonly [string, string] | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (m === null) return null;
  const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return [String(date.getDate()), fmtDate(date, { month: 'short' }, t.lang).replace('.', '')];
}

export function Gallery({ sermons, room, openFile, group, count, level }: {
  sermons: readonly Sermon[];
  room: Room;
  openFile: OpenFile;
  group: ShowGroup;
  count: number;
  level: 'h3' | 'h4';
}) {
  const t = useT();
  const [shown, setShown] = useState(count);
  useEffect(() => setShown(count), [count, group]);
  const asked = useMemo(() => (group === 'topics' ? sermons.map((s) => ({ entry: s.text })) : []), [group, sermons]);
  const issues = useIssues(asked);
  const pictures = useMemo(() => sermons.some((s) => pictureOfText(s.text, s.places, room.look) !== null), [sermons, room]);
  const sections = useMemo(() => (group === 'new' ? [] : sectionsOf(sermons, group, room.structures, issues)), [sermons, group, room, issues]);
  const look: Look = { room, openFile, pictures, level };

  /* what is counted: sermons by date; series, questions, topics otherwise — the seasons are few and stand there all */
  const all = group === 'new' ? sermons.length : group === 'year' ? 0 : sections.length;
  const named = sections.filter((s) => s.key !== '');
  const lone = sections.find((s) => s.key === '');
  const some = group === 'year' ? named : named.slice(0, shown);
  const loneToo = lone !== undefined && (group === 'year' || shown > named.length || named.length === 0);

  return (
    <div className="ss-gallery" data-show-group={group} data-pictures={pictures || undefined}>
      {group === 'new' && <Tiles tiles={runsOf(sermons.slice(0, shown))} look={look} />}
      {group === 'series' && some.length > 0 && <Tiles tiles={some.map((s) => ({ key: s.key, model: s.model ?? null, sermons: s.sermons }))} look={look} whole />}
      {group === 'series' && loneToo && <Index sections={[lone!]} look={look} words={named.length === 0 ? '' : t('sermonShowcase.single')} />}
      {(group === 'topics' || group === 'year') && <Index sections={loneToo ? [...some, lone!] : some} look={look} words={named.length === 0 ? '' : t(group === 'topics' ? 'sermonShowcase.noTopic' : 'sermonShowcase.noDay')} byDay={group === 'year'} />}
      {all > shown && <p className="ss-more"><button type="button" className="wk-btn wk-btn-quiet" onClick={() => setShown((n) => moreOf(n, count))} data-show-more="">{t('sermonShowcase.more')}</button></p>}
    </div>
  );
}

export function ToAll({ count }: { count: number }) {
  const t = useT();
  return <p className="ss-all"><Way to={TO_ALL} className="ss-quiet" mark="all">{t('sermonShowcase.all', { count })}</Way></p>;
}

/* -- Tiles --------------------------------------------------------------------------------------------------------------------------------- */

const Tiles = ({ tiles, look, whole = false }: { tiles: readonly Tile[]; look: Look; whole?: boolean }) => (
  <ul className="ss-tiles">{tiles.map((tile) => (tile.model !== null && (whole || tile.sermons.length > 1) ? <SeriesTile key={tile.key} tile={tile} look={look} whole={whole} /> : <SermonTile key={tile.key} sermon={tile.sermons[0]!} look={look} />))}</ul>
);

/** Stands where others have their picture: the reading, else the day — in the letters of the titles, on a quiet ground. */
function Plate({ sermon }: { sermon: Sermon }) {
  const t = useT();
  const reading = readingOf(sermon);
  const day = dayAndMonth(sermon.date, t);
  return <span className="ss-plate" aria-hidden="true">{reading !== '' ? <span>{reading}</span> : day !== null && <span>{day[0]} <small>{day[1]}</small></span>}</span>;
}

const Seen = ({ at, plate, look, to }: { at: PictureAt | null; plate: ReactNode; look: Look; to: Parameters<typeof Way>[0]['to'] }) => (!look.pictures ? null : (
  <Way to={to} hidden className="ss-tile-seen"><ShowPicture at={at} openFile={look.openFile} className="ss-picture">{plate}</ShowPicture></Way>
));

function SermonTile({ sermon: s, look }: { sermon: Sermon; look: Look }) {
  const t = useT();
  const Title = look.level;
  const at = pictureOfText(s.text, s.places, look.room.look);
  const place = placeOf(s, look.room.look);
  const accent = accentOf(at);
  return (
    <li className={`ss-tile ${accent.className}`} style={accent.style} data-show-tile={s.id}>
      <Seen at={at} plate={<Plate sermon={s} />} look={look} to={toSermon(s.id)} />
      <div className="ss-tile-words">
        {place !== null && place.series !== '' && <p className="ss-over"><Way to={toSeries(s.places[0]!.model.project.id)} className="ss-over-way">{place.series}</Way></p>}
        <Title className="ss-tile-title"><Way to={toSermon(s.id)} className="ss-title-way">{s.title || t('common.untitled')}</Way></Title>
        <Meta words={[whenOf(s, t), dayOf(s)]} />
      </div>
    </li>
  );
}

function SeriesTile({ tile, look, whole }: { tile: Tile; look: Look; whole: boolean }) {
  const t = useT();
  const Title = look.level;
  const model = tile.model!;
  const p = model.project;
  /* the picture of the series itself; a series without one shows the first of its sermons that has a picture */
  const at = pictureOfPlace({ model, path: [] }, look.room.look) ?? tile.sermons.map((s) => pictureOfText(s.text, s.places, look.room.look)).find((x) => x !== null) ?? null;
  const rows = firstOf(tile.sermons, IN_TILE);
  const accent = accentOf(at);
  const subtitle = whole ? str(p.data, 'subtitle').trim() : '';
  return (
    <li className={`ss-tile is-series ${accent.className}`} style={accent.style} data-show-series={p.id}>
      <Seen at={at} plate={<span className="ss-plate" aria-hidden="true">{t('sermons.count', { count: tile.sermons.length })}</span>} look={look} to={toSeries(p.id)} />
      <div className="ss-tile-words">
        <Title className="ss-tile-title"><Way to={toSeries(p.id)} className="ss-title-way">{str(p.data, 'title').trim() || t('common.untitled')}</Way></Title>
        {subtitle !== '' && <Meta words={[subtitle]} />}
        <ul className="ss-rows">
          {rows.map((s) => <li key={s.id}><Way to={toSermon(s.id)} className="ss-row"><span className="ss-row-title">{s.title || t('common.untitled')}</span><Meta words={[whenOf(s, t)]} /></Way></li>)}
        </ul>
        {rows.length < tile.sermons.length && <p className="ss-rest"><Way to={toSeries(p.id)} className="ss-quiet">{t('sermonShowcase.wholeSeries', { count: tile.sermons.length })}</Way></p>}
      </div>
    </li>
  );
}

const Meta = ({ words }: { words: readonly string[] }) => {
  const said = words.filter((x) => x !== '');
  return said.length === 0 ? null : <span className="ss-meta">{said.map((x) => <span key={x}>{x}</span>)}</span>;
};

/* -- The index: a question, a topic, a season, and what was said there ----------------------------------------------------------------------- */

const Index = ({ sections, look, words, byDay = false }: { sections: readonly Section[]; look: Look; words: string; byDay?: boolean }) => (
  <div className="ss-index">{sections.map((s) => <IndexSection key={s.key} section={s} look={look} words={words} byDay={byDay} />)}</div>
);

function IndexSection({ section, look, words, byDay }: { section: Section; look: Look; words: string; byDay: boolean }) {
  const t = useT();
  const Title = look.level;
  const [open, setOpen] = useState(false);
  const rows = open ? section.sermons : firstOf(section.sermons, IN_SECTION);
  const name: ReactNode = section.key === '' ? words
    : section.season !== undefined ? t(`sermons.seasons.${section.season}`)
    : <Way to={section.issue === undefined ? toTopic(section.title) : toIssue(section.issue)} className="ss-title-way">{section.title}</Way>;
  return (
    <section className="ss-part" data-show-section={section.key}>
      <Title className={section.issue === undefined ? 'ss-part-title' : 'ss-part-title is-question'}>{name}</Title>
      <div>
        <ul className="ss-rows">
          {rows.map((s) => (
            <li key={s.id}>
              <Way to={toSermon(s.id)} className={look.pictures ? 'ss-row has-seen' : 'ss-row'}>
                {look.pictures && <RowSeen sermon={s} look={look} />}
                <span className="ss-row-title">{s.title || t('common.untitled')}</span>
                <Meta words={byDay ? [dayOf(s), s.date.slice(0, 4)] : [whenOf(s, t), dayOf(s)]} />
              </Way>
            </li>
          ))}
        </ul>
        {rows.length < section.sermons.length && <p className="ss-rest"><button type="button" className="ss-quiet" aria-label={t('sermonShowcase.restOf', { count: section.sermons.length - rows.length, name: section.title || (section.season === undefined ? words : t(`sermons.seasons.${section.season}`)) })} onClick={() => setOpen(true)}>{t('sermonShowcase.rest', { count: section.sermons.length - rows.length })}</button></p>}
      </div>
    </section>
  );
}

function RowSeen({ sermon, look }: { sermon: Sermon; look: Look }) {
  const t = useT();
  const day = dayAndMonth(sermon.date, t);
  return <ShowPicture at={pictureOfText(sermon.text, sermon.places, look.room.look)} openFile={look.openFile} className="ss-thumb">{day !== null && <span className="ss-plate" aria-hidden="true"><span>{day[0]}<small>{day[1]}</small></span></span>}</ShowPicture>;
}
