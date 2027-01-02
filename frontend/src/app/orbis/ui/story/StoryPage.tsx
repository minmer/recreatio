/**
 * ORBIS — A STORY: what it is about and what one should know before, then step by step, then what comes next. Where one stops it goes on the next
 * time, on every device; it can be told again from the beginning as often as somebody likes.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';

import { useT } from '../../../core/i18n';
import { ReferenceCard } from '../../../refs/ReferenceCard';
import type { OpenedReference } from '../../../refs/openReference';
import { useSlideLookups } from '../../../refs/slideLookup';
import { Icon } from '../../../ui/icons';
import type { Slide, StoryMedia, StoryStep } from '../../content/content';
import { again, begin, go as walkOn, optionsOf, soon, stepOf, toEnd, type Walk } from '../../content/story';
import { towerOf } from '../../core/ids';
import type { Given, LayerSlide, Outcome, Session, Turn } from '../../run/session';
import type { OpenStory } from '../../run/stories';
import { Gains } from '../learn/Gains';
import { QuestionStage } from '../learn/QuestionStage';
import { Screen, Trouble, useArrive, useLoad, useNames, useRevision, Wait, Waiting, type Go } from '../learn/common';
import { MAP, towerPath } from '../learn/paths';
import { SlideFace } from '../SlideFace';
import { exitOf, stepBack } from './sound';
import { useStorySound } from './useStorySound';
import './story.css';

export interface StoryPageProps { readonly session: Session; readonly id: string; readonly go: Go }
export default function StoryPage(p: StoryPageProps) { return <Opened key={p.id} {...p} />; }
export { StoryPage };

function Opened({ session, id, go }: StoryPageProps) {
  const t = useT(), names = useNames(session);
  const story = session.stories?.find(id);
  const open = useLoad(() => session.stories === undefined ? Promise.reject(new Error('no stories')) : session.stories.open(id), id);
  /* `fresh`: from the beginning. */
  const [mode, setMode] = useState<{ readonly is: 'front' } | { readonly is: 'told'; readonly fresh: boolean; readonly n: number } | { readonly is: 'over' }>({ is: 'front' });
  const home = story === undefined ? MAP : story.towers[0] !== undefined ? `at/${story.towers[0]}` : story.groups[0] !== undefined ? `at/${towerOf(story.groups[0])}` : story.regions[0] !== undefined ? `region/${story.regions[0]}` : MAP;
  const title = names.words(story?.title);

  if (story === undefined) return <Screen name="story" back={t('orbisLearn.back.map')} onBack={() => go(MAP)}><p className="wk-note">{t('orbisStory.gone')}</p></Screen>;
  return (
    <Screen name="story" back={mode.is === 'told' ? t('orbisStory.leave') : t('orbisLearn.back.map')} onBack={() => (mode.is === 'told' ? setMode({ is: 'front' }) : go(home))} aside={mode.is === 'told' ? <span>{title}</span> : undefined}>
      {open.failed ? <Trouble session={session} retry={open.retry} /> : open.value === undefined ? <><h1 className="wk-h1">{title}</h1><Wait shape="lines" /></>
        : mode.is === 'front' ? <Front session={session} open={open.value} title={title} go={go} begin={(fresh) => setMode({ is: 'told', fresh, n: Date.now() })} />
          : mode.is === 'told' ? <Told key={mode.n} session={session} id={id} fresh={mode.fresh} title={title} onOver={() => setMode({ is: 'over' })} />
            : <Over session={session} open={open.value} title={title} go={go} home={home} again={() => setMode({ is: 'told', fresh: true, n: Date.now() })} />}
      <Waiting session={session} />
    </Screen>
  );
}

/** Towers and groups of other towers with the way to them. */
function Things({ session, ids, go, heading, note }: { readonly session: Session; readonly ids: readonly string[]; readonly go: Go; readonly heading: string; readonly note?: string }) {
  const names = useNames(session), there = ids.filter((id) => session.world.towers.has(id));
  if (there.length === 0) return null;
  return (
    <section className="orl-missing">
      <h2 className="wk-h3">{heading}</h2>
      <ul>{there.map((id) => <li key={id}><button type="button" className="wk-link-btn" onClick={() => go(towerPath(id))} data-ors-tower={id}>{names.tower(id)} <Icon name="next" /></button></li>)}</ul>
      {note !== undefined && <p className="orl-quiet">{note}</p>}
    </section>
  );
}
const towersIn = (things: { readonly towers: readonly string[]; readonly groups: readonly string[] }): string[] => [...new Set([...things.towers, ...things.groups.map(towerOf)])];

function Front({ session, open, title, go, begin: start }: { readonly session: Session; readonly open: OpenStory; readonly title: string; readonly go: Go; readonly begin: (fresh: boolean) => void }) {
  const t = useT(), names = useNames(session);
  useRevision(session);
  const { story } = open, { is } = session.stories!.card(story), missing = session.stories!.missing(story), says = names.words(story.says);
  return (
    <div className="orl-tower mo-fade" data-ors-front={is}>
      <header className="orl-head">
        <h1 className="wk-h1">{title}</h1>
        <p className="orl-quiet">{[story.minutes > 0 ? t('orbisStory.minutes', { count: story.minutes }) : '', story.questions.length > 0 ? t('orbisStory.questions', { count: story.questions.length }) : '', story.sound === true ? t('orbisStory.sound') : '', is === 'done' ? t('orbisStory.is.done') : ''].filter(Boolean).join(' · ')}</p>
        {says !== '' && <p className="orl-lede">{says}</p>}
      </header>
      <Things session={session} ids={missing} go={go} heading={t('orbisStory.needs')} note={t('orbisStory.needsSays')} />
      <div className="orl-actions">
        <button type="button" className="wk-btn orl-main" onClick={() => start(is !== 'open')} data-ors-begin={is}>{t(is === 'open' ? 'orbisStory.goOn' : is === 'done' ? 'orbisStory.again' : 'orbisStory.begin')}</button>
        {is === 'open' && <button type="button" className="wk-btn wk-btn-line" onClick={() => start(true)} data-ors-fresh="">{t('orbisStory.fresh')}</button>}
      </div>
      {towersIn(story.introduces).length > 0 && <p className="orl-quiet">{t('orbisStory.introduces', { list: towersIn(story.introduces).filter((id) => session.world.towers.has(id)).map(names.tower).join(', ') })}</p>}
    </div>
  );
}

function Over({ session, open, title, go, home, again: retell }: { readonly session: Session; readonly open: OpenStory; readonly title: string; readonly go: Go; readonly home: string; readonly again: () => void }) {
  const t = useT(), heading = useArrive<HTMLHeadingElement>('over');
  const next = towersIn(open.story.introduces).filter((id) => session.world.towers.has(id) && session.look(id).level < 1);
  return (
    <section className="orl-end mo-fade" data-ors-over="">
      <h1 ref={heading} tabIndex={-1} className="wk-h1">{title}</h1>
      <p className="orl-lede">{t('orbisStory.over')}</p>
      <Things session={session} ids={next} go={go} heading={t('orbisStory.nextTowers')} />
      <div className="orl-actions">
        <button type="button" className="wk-btn orl-main" onClick={() => go(home)}>{t('orbisLearn.back.map')}</button>
        <button type="button" className="wk-btn wk-btn-line" onClick={retell} data-ors-again="">{t('orbisStory.again')}</button>
      </div>
    </section>
  );
}

/** The story is opened once more here, so that it goes on where it was left a moment ago. */
function Told({ session, id, fresh, title, onOver }: { readonly session: Session; readonly id: string; readonly fresh: boolean; readonly title: string; readonly onOver: () => void }) {
  const open = useLoad(() => session.stories!.open(id), `${id}:${fresh}`);
  return open.failed ? <Trouble session={session} retry={open.retry} /> : open.value === undefined ? <Wait shape="lines" /> : <Player session={session} open={open.value} fresh={fresh} title={title} onOver={onOver} />;
}

/* Addresses this opened story has already: the same picture on the next step stands at once. */
const had = new WeakMap<OpenStory, Map<string, string>>();
const urlOf = async (open: OpenStory, medium: StoryMedia): Promise<string> => {
  const url = await open.url(medium);
  let its = had.get(open);
  if (its === undefined) had.set(open, its = new Map());
  its.set(medium.file!, url);
  return url;
};
/** An address of a medium; `null`: it cannot be had. */
function useUrl(open: OpenStory, medium: StoryMedia | undefined): string | null | undefined {
  const [got, setGot] = useState<{ readonly file: string; readonly url: string | null } | null>(() => { const url = had.get(open)?.get(medium?.file ?? ''); return url === undefined ? null : { file: medium!.file!, url }; });
  useEffect(() => {
    let live = true;
    if (medium?.file !== undefined) { const { file } = medium; urlOf(open, medium).then((url) => { if (live) setGot({ file, url }); }, () => { if (live) setGot({ file, url: null }); }); }
    return () => { live = false; };
  }, [open, medium]);
  return medium?.file === undefined ? null : got?.file === medium.file ? got.url : undefined;
}

export function Player({ session, open, fresh, title, onOver }: { readonly session: Session; readonly open: OpenStory; readonly fresh: boolean; readonly title: string; readonly onOver: () => void }) {
  const t = useT(), names = useNames(session), { file, facts } = open;
  const [walk, setWalk] = useState<Walk>(() => (fresh ? begin(file, facts) : open.from.walk));
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const moves = useRef(0), visit = `${moves.current}:${walk.at ?? ''}`, step = stepOf(file, walk.at);
  const root = useArrive<HTMLElement>(visit);
  const now = useRef({ walk, second: 0 });
  now.current.walk = walk;

  const over = useRef(onOver);
  over.current = onOver;
  const to = useCallback((next: Walk) => {
    if (next === now.current.walk) return;
    moves.current += 1;
    now.current = { walk: next, second: 0 };
    open.keep(next);
    setOutcome(null);
    setWalk(next);
    if (next.at === null) over.current();
  }, [open]);
  const leave = useCallback((exit: string) => to(walkOn(file, now.current.walk, exit, facts)), [file, facts, to]);
  useEffect(() => {
    open.keep(now.current.walk, fresh ? 0 : open.from.second);
    if (now.current.walk.at === null) over.current();
    return () => { if (now.current.walk.at !== null) open.keep(now.current.walk, now.current.second); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const told = useRef(0);
  const hearing = useStorySound({
    open, walk, visit, title, resume: moves.current === 0 && !fresh ? open.from.second : 0, onNext: () => leave('next'),
    onSecond: (second) => { now.current.second = second; if (Math.abs(second - told.current) >= 5) { told.current = second; open.keep(now.current.walk, second); } }
  });

  /* The pictures that may come next. */
  useEffect(() => { for (const name of soon(file, walk.at ?? '').slice(0, 4)) { const m = open.medium(stepOf(file, name)?.image); if (m !== undefined) void urlOf(open, m).catch(() => undefined); } }, [open, file, walk]);

  const back = stepBack(file, walk), far = useMemo(() => toEnd(file), [file]);
  const seen = useMemo(() => walk.way.filter(([name]) => { const type = stepOf(file, name)?.type; return type !== 'condition' && type !== 'set'; }).length, [walk, file]);
  if (step === undefined) return null;
  const key = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || (e.target as Element).closest('audio, input, textarea, select, [role="slider"]') !== null) return;
    if (e.key === 'ArrowRight' && step.type !== 'question' && step.type !== 'choice') { e.preventDefault(); leave('next'); }
    if (e.key === 'ArrowLeft' && back !== null) { e.preventDefault(); to(again(file, walk.way.slice(0, back), facts)); }
  };
  const left = far.get(step.name) ?? 1, rest = names.words(step.rest);
  return (
    <section ref={root} className="ors-player orl-slides" tabIndex={-1} aria-label={title} onKeyDown={key} data-ors-step={step.name} data-ors-type={step.type}>
      <div className="orl-progress"><progress value={seen} max={seen + left} aria-label={t('orbisStory.progress')} /></div>
      {(hearing.bar !== null || hearing.music !== null) && <div className="ors-tools">{hearing.bar}{hearing.music}</div>}
      {hearing.note}
      <Step key={visit} session={session} open={open} step={step} first={moves.current === 0} hearing={hearing} />
      {step.type === 'question' ? (
        <Asked key={`q${visit}`} session={session} open={open} step={step} outcome={outcome} setOutcome={setOutcome} onSound={hearing.hush} number={moves.current} leave={leave} />
      ) : step.type === 'choice' ? (
        <div className="ors-choice" role="group" aria-label={t('orbisStory.choose')}>
          {optionsOf(step, walk, facts).map(({ option, done }) => (
            <button key={option.name} type="button" className={`wk-btn wk-btn-line${done ? ' is-done' : ''}`} disabled={done} onClick={() => leave(option.name)} data-ors-option={option.name}>
              {names.words(option.text)}{done && <span className="ui-sr"> {t('orbisStory.tried')}</span>}
            </button>
          ))}
        </div>
      ) : rest !== '' && <p className="orl-quiet" data-ors-rest="">{t('orbisStory.rest', { name: rest })}</p>}
      <div className="orl-step">
        <button type="button" className="wk-btn wk-btn-line" disabled={back === null} onClick={() => { if (back !== null) to(again(file, walk.way.slice(0, back), facts)); }} data-ors-back="">{t('common.back')}</button>
        {hearing.countdown}
        {step.type !== 'question' && step.type !== 'choice' && <button type="button" className="wk-btn orl-main" onClick={() => leave('next')} data-ors-next="">{t('common.next')}</button>}
      </div>
    </section>
  );
}

/** Picture, film, who speaks, the words. */
function Step({ session, open, step, first, hearing }: { readonly session: Session; readonly open: OpenStory; readonly step: StoryStep; readonly first: boolean; readonly hearing: ReturnType<typeof useStorySound> }) {
  const t = useT(), names = useNames(session), { story, medium } = open;
  const image = medium(step.image), film = medium(step.video), picture = useUrl(open, image), movie = useUrl(open, film), alt = names.words(step.alt);
  const text = names.words(step.text), title = names.words(step.title), speaker = names.words(step.speaker);
  const [entry, setEntry] = useState<OpenedReference | null>(null);
  const slide = useMemo((): LayerSlide => ({ n: 0, name: step.name, text: step.text ?? '', ...(step.drawing === undefined ? {} : { drawing: step.drawing }), layer: story.layer }) as Slide as LayerSlide, [step, story]);
  const lookup = useSlideLookups([slide], session.world.layers, t.lang, setEntry);
  const spoken = step.drawing === undefined ? hearing.follow(text) : null, shows = text !== '' || step.drawing !== undefined;
  if (title === '' && !shows && image === undefined && alt === '' && film === undefined) return null;
  return (
    <div className={`orl-slide ors-scene${first ? '' : ' mo-fade'}`}>
      {image !== undefined && typeof picture === 'string' ? (
        <figure className="cg-stage-figure"><img src={picture} alt={alt} onLoad={(e) => { const i = e.currentTarget, r = i.naturalWidth / Math.max(1, i.naturalHeight); i.dataset.shape = r > 1.15 ? 'landscape' : r < 0.87 ? 'portrait' : 'square'; }} /></figure>
      ) : step.image !== undefined && alt !== '' && picture !== undefined && <p className="orl-quiet" role="img" aria-label={alt}>{alt}</p>}
      {film !== undefined && (typeof movie === 'string' ? <video className="ors-film" src={movie} controls playsInline autoPlay={hearing.plays} onEnded={hearing.filmOver} /> : movie === null && <p className="wk-note">{t('cogitaStory.problem.missing')}</p>)}
      {title !== '' && <h2 className="wk-h2">{title}</h2>}
      {speaker !== '' && <p className="ors-speaker">{speaker}</p>}
      {spoken !== null ? <div className="cg-markup">{spoken}</div> : shows && (
        <SlideFace slide={slide} language={t.lang} fallback={session.world.language} identity={`${story.id}:${step.name}`} lookup={lookup(story.layer)} pictureUrl={(f, mime) => session.picture(f, mime)} />
      )}
      {entry !== null && <ReferenceCard reference={entry} onClose={() => setEntry(null)} />}
    </div>
  );
}

/** A question of a tower. A guess is checked and shown, and nothing of it is kept. */
function Asked({ session, open, step, outcome, setOutcome, onSound, number, leave }: {
  readonly session: Session; readonly open: OpenStory; readonly step: StoryStep; readonly outcome: Outcome | null; readonly setOutcome: (o: Outcome) => void; readonly onSound: (plays: boolean) => void; readonly number: number; readonly leave: (exit: string) => void;
}) {
  const t = useT(), turn = useLoad<Turn | null>(() => open.turn(step), step.name), /* A question that cannot be shown stops nobody: it goes on as if it was right. */ right = useRef(1);
  const answer = async (given: Given) => {
    right.current = given.right;
    if (step.predict !== true) setOutcome(await open.give(turn.value!, given));
  };
  if (turn.failed) return <Trouble session={session} retry={turn.retry} />;
  if (turn.value === undefined) return <Wait shape="question" />;
  if (turn.value === null) return <div className="orl-after"><p className="wk-note">{t('orbisStory.noQuestion')}</p><button type="button" className="wk-btn orl-main" onClick={() => leave('right')} data-ors-skip="">{t('common.next')}</button></div>;
  return (
    <>
      {step.predict === true ? <p className="orl-quiet">{t('orbisStory.predict')}</p> : <Gains session={session} outcome={outcome} />}
      <QuestionStage session={session} turn={turn.value} number={number} onAnswer={answer} onNext={() => leave(exitOf(right.current))} onSound={onSound} explainRight
        onSkip={(sound) => { session.skip(turn.value!, sound); leave('right'); }} />
    </>
  );
}
