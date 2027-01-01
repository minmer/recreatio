/**
 * ORBIS — CHOOSING WHAT CONCERNS ME, before a world opens and whenever somebody changes it (ORBIS-FILTERS.md, section 6): one's class, one slider for
 * each subject, things to tick, and the map beside it, which follows every move at once. What comes along is lit there and named here with its
 * reason. One sentence says what it amounts to. Nothing is kept until the button is pressed, and nothing that was learned is ever lost by it.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { keptLight } from '../../../cogita/worldmap/wmDaylight';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import type { Words } from '../../content/content';
import type { Track } from '../../core/filters';
import type { RegionId, TowerId } from '../../core/types';
import { NOTHING_PICKED, schoolYear, withFilter, type Chosen, type Picked, type Tried } from '../../run/chosen';
import { inSteps } from '../../run/pieces';
import type { RegionLook, Session } from '../../run/session';
import type { WorldFilter } from '../../world/world';
import { shortCount } from '../map/frame';
import { MapCanvas, type MapHandle, type Thing } from '../map/MapCanvas';
import { mapIndex } from '../map/model';
import { useLoad, useRevision, Wait } from '../learn/common';
import { wordsOf } from '../wordsOf';
import { Invites } from './Invites';
import { sayings } from './said';
import './choice.css';

const FEW = 5;
/** 2026: "2026/27". */
const yearWord = (from: number): string => `${from}/${String((from + 1) % 100).padStart(2, '0')}`;
const EMPTY: RegionLook = { towers: 0, won: 0, due: 0, warn: 0, fallen: 0 };
const sameTracks = (a: Picked['tracks'], b: Picked['tracks']): boolean => a.length === b.length && a.every((x) => b.some((y) => x.curriculum === y.curriculum && x.subject === y.subject && x.class === y.class));

interface First { readonly picked: Picked; readonly tried: Tried }
interface ChoosingProps { readonly session: Session; readonly onDone: () => void; /** Left out: the world opens for the first time. */ readonly onBack?: () => void }

/** What a choice brings, worked out beside the page: in a very large world that takes a moment, and the slider must not wait for it. */
function useTried(chosen: Chosen, picked: Picked, known: number, first: First): { readonly tried: Tried; readonly was: Tried | null } {
  const [shown, setShown] = useState<{ readonly picked: Picked; readonly tried: Tried; readonly was: Tried | null }>({ ...first, was: null });
  const job = useRef<{ readonly picked: Picked; wanted: boolean; again: boolean } | null>(null);
  useEffect(() => {
    const now = job.current;
    if (now?.picked === picked) { now.again = true; return; }
    if (now !== null) now.wanted = false;
    const run = (): void => {
      const mine = job.current = { picked, wanted: true, again: false };
      const take = (tried: Tried | undefined): void => {
        if (tried === undefined || !mine.wanted) return;
        job.current = null;
        /* What was won may still be on its way when one begins to choose; that is no move of a slider. */
        setShown((had) => ({ picked, tried, was: had.picked === picked ? had.was : had.tried }));
        if (mine.again) run();
      };
      const tried = inSteps(chosen.trying(picked), () => mine.wanted);
      if (tried instanceof Promise) void tried.then(take); else take(tried);
    };
    run();
  }, [chosen, picked, known]);
  useEffect(() => () => { if (job.current !== null) job.current.wanted = false; job.current = null; }, []);
  return shown;
}

export default function Choosing(props: ChoosingProps) {
  const chosen = props.session.chosen!, [year] = useState(() => schoolYear(new Date()));
  const first = useLoad<First>(async () => {
    const { at: _, ...picked } = chosen.now ?? { at: 0, ...(await inSteps(chosen.starting(year)))! };
    return { picked, tried: (await inSteps(chosen.trying(picked)))! };
  }, '');
  return first.value === undefined ? <Wait shape="lines" /> : <Choose {...props} year={year} first={first.value} />;
}

function Choose({ session, onDone, onBack, year, first }: ChoosingProps & { readonly year: number; readonly first: First }) {
  const t = useT();
  const { world } = session, chosen = session.chosen!, start = first.picked;
  const say = useMemo(() => sayings(chosen, world, t), [chosen, world, t.lang]);
  const [picked, setPicked] = useState<Picked>(start);
  const classes = useMemo(() => chosen.classes(year), [chosen, year]);

  /* Each subject once, with the curricula that have it. Which one it follows: what is picked, else what the class would bring, else the newest. */
  const subjects = useMemo(() => {
    const out = new Map<string, Track[]>();
    for (const track of chosen.offer.tracks) out.set(track.subject, [...(out.get(track.subject) ?? []), track]);
    return [...out];
  }, [chosen]);
  const [follows, setFollows] = useState<ReadonlyMap<string, string>>(() => {
    const usual = [...start.tracks, ...classes.flatMap((k) => chosen.propose(k, year)).reverse()];
    return new Map(subjects.map(([subject, tracks]) => [subject, usual.find((s) => s.subject === subject)?.curriculum ?? tracks[tracks.length - 1]!.curriculum]));
  });
  const change = (next: Picked, moved: readonly { readonly subject: string; readonly curriculum: string }[] = next.tracks) => {
    setPicked(next);
    setFollows((had) => new Map([...had, ...moved.map((m) => [m.subject, m.curriculum] as const)]));
  };
  const standAt = (track: Track, at: number | null) => change(
    { ...picked, tracks: [...picked.tracks.filter((s) => s.subject !== track.subject), ...(at === null ? [] : [{ curriculum: track.curriculum, subject: track.subject, class: at }])] },
    [track]);

  /* The slider moves at once, the picture right after it. */
  const { tried, was } = useTried(chosen, picked, useRevision(session), first);
  const { extent, scope, along } = tried;
  /* Nothing is on: then the whole land is grey, although an empty choice shows the whole world once it is made. */
  const part = useMemo(() => chosen.viewTried(scope, was === null ? scope : was.scope) ?? { there: () => false, mark: () => null, empty: () => true }, [chosen, scope, was]);

  const count = useRef(0);
  const revision = useMemo(() => (count.current += 1), [part]);

  const index = useMemo(() => mapIndex(world), [world]);
  const [selected, setSelected] = useState<Thing | null>(null);
  const map = useRef<MapHandle | null>(null);
  const words = (w: Words | undefined): string => wordsOf(w, t.lang, world.language);
  const show = (id: TowerId): void => { setSelected({ kind: 'tower', id }); map.current?.go({ kind: 'tower', id }); };

  const done = (next: Picked): void => { chosen.set(next); onDone(); };
  const nothing = scope === null, title = words(world.title);
  const reason = (filter: WorldFilter | null): string => (filter === null ? t('orbisChoice.along.forSingle') : t('orbisChoice.along.for', { name: say.of(filter) }));
  const tell = (thing: Thing): string => {
    if (thing.kind === 'region') return words(world.regions.get(thing.id)?.title);
    const mark = part.mark(thing.id);
    return [say.tower(thing.id), mark?.waits === true ? t('orbisChoice.sign.waits') : mark?.along === true ? t('orbisChoice.sign.along') : mark?.part === true ? t('orbisChoice.sign.part') : ''].filter((s) => s !== '').join(', ');
  };

  return (
    <div className="orb-choose" data-orb-choosing={onBack === undefined ? 'first' : 'again'}>
      <div className="orb-choose-form">
        <div>
          {onBack !== undefined && <button type="button" className="wk-link-btn" onClick={onBack}><Icon name="prev" /><span>{t('orbisChoice.back')}</span></button>}
          <h1 className="wk-h1">{t('orbisChoice.title')}</h1>
          <p className="orb-choose-lede">{t('orbisChoice.lede', { world: title })}</p>
        </div>

        {classes.length > 0 && (
          <fieldset>
            <legend>{t('orbisChoice.class.ask')}</legend>
            <div className="orb-classes">
              {classes.map((k) => {
                const its = chosen.propose(k, year);
                return <button key={k} type="button" className="wk-btn wk-btn-line" data-orb-class={k} aria-label={t('orbisChoice.class.one', { class: k })} aria-pressed={sameTracks(picked.tracks, its)} onClick={() => change({ ...picked, tracks: its })}>{k}</button>;
              })}
              <button type="button" className="wk-btn wk-btn-line" data-orb-class="none" aria-pressed={picked.tracks.length === 0} onClick={() => change({ ...picked, tracks: [] })}>{t('orbisChoice.class.none')}</button>
            </div>
          </fieldset>
        )}

        {subjects.length > 0 && (
          <fieldset>
            <legend>{t('orbisChoice.subjects')}</legend>
            {subjects.map(([subject, tracks], n) => {
              const track = tracks.find((o) => o.curriculum === follows.get(subject)) ?? tracks[0]!;
              const at = picked.tracks.find((s) => s.subject === subject && s.curriculum === track.curriculum)?.class ?? null;
              const step = at === null ? 0 : track.steps.filter((s) => s.class <= at).length;
              const said = step === 0 ? t('orbisChoice.off') : t('orbisChoice.upTo', { class: track.steps[step - 1]!.class });
              const other = tracks[(tracks.indexOf(track) + 1) % tracks.length]!;
              return (
                <div key={subject} className={`orb-subject${step === 0 ? ' is-off' : ''}`} data-orb-subject={subject}>
                  <div className="orb-subject-head"><label htmlFor={`orb-subject-${n}`}>{say.subject(subject)}</label><output htmlFor={`orb-subject-${n}`}>{said}</output></div>
                  <input id={`orb-subject-${n}`} type="range" min={0} max={track.steps.length} step={1} value={step} aria-valuetext={said} onChange={(e) => { const to = Number(e.target.value); standAt(track, to === 0 ? null : track.steps[to - 1]!.class); }} />
                  <div className="orb-ticks" aria-hidden="true"><span>–</span>{track.steps.map((s) => <span key={s.class}>{s.class}</span>)}</div>
                  {tracks.length > 1 && (
                    <div className="orb-curriculum" data-orb-curriculum={track.curriculum}>
                      <p>{t('orbisChoice.curriculum.now', { name: say.curriculum(track.curriculum) })} {learnsBy(other.curriculum)}</p>
                      <button type="button" className="wk-link-btn orb-other" onClick={() => standAt(other, at === null ? null : [...other.steps].reverse().find((s) => s.class <= at)?.class ?? other.steps[0]!.class)}>{t('orbisChoice.curriculum.change', { name: say.curriculum(other.curriculum) })}</button>
                    </div>
                  )}
                </div>
              );
            })}
          </fieldset>
        )}

        {chosen.offer.extras.length + picked.own.length > 0 && (
          <fieldset>
            <legend>{t(subjects.length > 0 ? 'orbisChoice.extras' : 'orbisChoice.only')}</legend>
            <ul className="orb-extras">
              {[...chosen.offer.extras.map((f) => f.id), ...picked.own.map((f) => f.id)].map((id) => {
                const on = picked.extras.includes(id), size = chosen.sizes.get(id);
                return (
                  <li key={id}>
                    <label>
                      <input type="checkbox" checked={on} data-orb-extra={say.extra(id)} onChange={() => change({ ...picked, extras: on ? picked.extras.filter((x) => x !== id) : [...picked.extras, id] })} />
                      <span><strong>{say.extra(id)}</strong><small>{say.extraFor(id)}</small></span>
                      {size !== undefined && <em>{t('orbisChoice.towers', { count: size })}</em>}
                    </label>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        )}

        {along.length > 0 && (
          <section className="orb-comes" data-orb-along-for={extent.along}>
            <h2>{t('orbisChoice.along.title')}</h2>
            {along.map(({ filter, towers }) => (
              <p key={filter?.id ?? ''}>
                <span>{reason(filter)}</span>
                {towers.slice(0, FEW).map((id) => <button key={id} type="button" className="wk-link-btn" onClick={() => show(id)}>{say.tower(id)}</button>)}
                {towers.length > FEW && <span>{t('orbisMap.panel.andMore', { count: towers.length - FEW })}</span>}
              </p>
            ))}
          </section>
        )}

        <button type="button" className="wk-link-btn orb-other" data-orb-whole="" onClick={() => done({ ...NOTHING_PICKED, own: picked.own })}>{t('orbisChoice.whole')}</button>
        <div className="orb-choose-foot">
          <p role="status" data-orb-sum={nothing ? '' : `${extent.towers}/${extent.won}/${extent.along}/${extent.waits}`}>
            {nothing ? <><strong>{t('orbisChoice.sum.nothing')}</strong> {t('orbisChoice.sum.how')}</> : (
              <>
                <strong>{t('orbisChoice.towers', { count: extent.towers })}</strong>{extent.won > 0 ? `, ${t('orbisChoice.sum.won', { count: extent.won })}` : ''}
                {extent.waits > 0 && <small>{t('orbisChoice.sum.waits', { count: extent.waits })}</small>}
              </>
            )}
          </p>
          <button type="button" className="wk-btn" disabled={nothing} data-orb-go="" onClick={() => done(picked)}>{t(onBack === undefined ? 'orbisChoice.go' : 'orbisChoice.keep')}</button>
        </div>
      </div>

      <div className="orb-choose-map">
        <MapCanvas
          ref={map} index={index} revision={revision} look={(id) => ({ level: chosen.wonAlready(id) ? 1 : 0, care: 0 })} free={(id) => session.free(id)} region={(id) => (part.empty(id) ? EMPTY : tried.sum(id))} part={part}
          words={words} short={(n) => shortCount(n, t.locale, (s) => t('orbisMap.care.thousands', { n: s }))} beginWords="" light={keptLight()} label={t('orbisMap.canvas.label', { world: title })}
          selected={selected} needs={[]} others={[]} above={[]} inset={{ right: 0, bottom: 0 }} start={{}} onSelect={setSelected} onRest={() => undefined} spoken={tell} listName={t('orbisMap.canvas.sight')} early
        >
          {selected !== null && (
            <section className="orb-tell" aria-label={words(selected.kind === 'region' ? world.regions.get(selected.id)?.title : world.towers.get(selected.id)?.title)}>
              <button type="button" className="wk-icon-btn orb-close" aria-label={t('orbisMap.panel.close')} onClick={() => setSelected(null)}><Icon name="x" /></button>
              {told(selected)}
            </section>
          )}
        </MapCanvas>
      </div>
    </div>
  );

  /** Who needs a curriculum in this school year. */
  function learnsBy(curriculum: string): string {
    const its = chosen.learnsBy(curriculum, year), name = say.curriculum(curriculum);
    if (its === null) return '';
    if (its.from !== null) return t('orbisChoice.curriculum.later', { name, year: yearWord(its.from) });
    const list = its.classes.slice(0, -1).join(', '), last = its.classes[its.classes.length - 1]!;
    return t('orbisChoice.curriculum.who', { name, year: yearWord(year), count: its.classes.length, classes: list === '' ? last : t('orbisChoice.curriculum.and', { list, last }) });
  }

  /** What was pressed on the map: why it is there, or what would bring something. */
  function told({ kind, id }: Thing) {
    if (kind === 'region') {
      const region: RegionId = id;
      return <><h2>{words(world.regions.get(region)?.title)}</h2>{part.empty(region) ? <Invites chosen={chosen} world={world} region={region} now={picked} take={(f) => change(withFilter(picked, f))} /> : <p>{t('orbisChoice.towers', { count: tried.sum(region).towers })}</p>}</>;
    }
    const mark = part.mark(id), top = scope?.cameFor(id)?.top, missing = scope?.waitsFor(id).find((m) => !chosen.wonAlready(m.tower));
    const says = !part.there(id) ? t('orbisChoice.tower.notHere') : mark?.waits === true && missing !== undefined ? `${say.comesWith(missing.step)} ${t('orbisChoice.tower.first', { tower: say.tower(missing.tower) })}`
      : top !== undefined ? t('orbisChoice.tower.along', { tower: say.tower(top) })
        : say.rest(scope?.restOf(id) ?? { coming: [], silent: [] }, scope?.groupsOf(id).length ?? 0);
    return <><h2>{say.tower(id)}</h2>{says !== null && <p>{says}</p>}</>;
  }
}
