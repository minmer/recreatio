/**
 * ORBIS — THE STORIES OF A WORLD AND ONE STORY READ AS A WHOLE by its author: what it belongs to, every step with its words, sounds and pictures,
 * and where each of its ways leads. Changes are made by importing JSON.
 */

import { useEffect, useMemo, useState } from 'react';

import { useT } from '../../../core/i18n';
import { Loading } from '../../../ui/Loading';
import type { StoryFile, StoryMedia, StoryStep } from '../../content/content';
import { exitsOf, SEEN, stepOf, troubles } from '../../content/story';
import { towerOf } from '../../core/ids';
import { exportStories } from '../../import/export';
import { faultText } from '../../store/faults';
import { Contents, type Stack } from '../../store/openStack';
import { planState } from '../../store/planState';
import { readStoryFile } from '../../store/readStory';
import type { World, WorldStory } from '../../world/world';
import { SlideFace } from '../SlideFace';
import { wordsOf } from '../wordsOf';
import { regionName, towerName } from './authorModel';
import { fileNameOf, TakeDocument } from './exporting';

export function Stories({ world, go }: { readonly world: World; readonly go: (path: string) => void }) {
  const t = useT();
  if (world.stories.length === 0) return <p className="wk-note">{t('orbisAuthor.story.none')}</p>;
  return (
    <ul className="wk-box aut-rows">
      {world.stories.map((s) => (
        <li key={s.id}>
          <button type="button" className="aut-row" onClick={() => go(`author/story/${s.id}`)} data-aut-story={s.name}>
            <span className="aut-row-title">{wordsOf(s.title, t.lang, world.language) || s.name}</span>
            <small>{[t('orbisAuthor.story.steps', { count: s.steps }), t('orbisStory.questions', { count: s.questions.length }), ...(s.layer === world.id ? [] : [t('orbisAuthor.fromBase')])].join(' · ')}</small>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Opened only when it is asked for: a story may have a hundred sounds. */
function Medium({ medium, url }: { readonly medium: StoryMedia; readonly url: (file: string, mime: string) => Promise<string> }) {
  const t = useT();
  const [src, setSrc] = useState<string | null | undefined>(undefined);
  if (medium.file === undefined) return <p className="aut-warning" data-aut-waits="">{t('orbisAuthor.story.waits', { path: medium.package })}</p>;
  if (src === undefined) return <p><button type="button" className="wk-link-btn aut-tap" onClick={() => { void url(medium.file!, medium.mime).then(setSrc, () => setSrc(null)); }}>{t('orbisAuthor.story.openFile', { name: medium.name })}</button></p>;
  if (src === null) return <p className="wk-error">{t('cogitaStory.problem.missing')}</p>;
  return medium.mime.startsWith('audio/') ? <audio controls src={src} /> : medium.mime.startsWith('video/') ? <video className="aut-story-film" controls playsInline src={src} /> : <img className="aut-story-film" src={src} alt="" />;
}

export function StoryRead({ stack, world, id, url, play, go }: {
  readonly stack: Stack; readonly world: World; readonly id: string; readonly url: (file: string, mime: string) => Promise<string>; readonly play: () => void; readonly go: (path: string) => void;
}) {
  const t = useT();
  const story = world.stories.find((s) => s.id === id);
  const [file, setFile] = useState<StoryFile | string | null>(null);
  useEffect(() => {
    let alive = true;
    setFile(null);
    if (story !== undefined) void new Contents(stack, undefined, world).file(story.layer, story.content, readStoryFile).then((got) => { if (alive) setFile('fault' in got ? faultText(got.fault) : got.value); }, (e: unknown) => { if (alive) setFile(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, [stack, world, story]);
  if (story === undefined) return <p className="wk-note" role="status">{t('orbisStory.gone')}</p>;
  if (file === null) return <Loading />;
  if (typeof file === 'string') return <p className="wk-error" role="alert">{file}</p>;
  return <Whole stack={stack} world={world} story={story} file={file} url={url} play={play} go={go} />;
}

function Whole({ stack, world, story, file, url, play, go }: { readonly stack: Stack; readonly world: World; readonly story: WorldStory; readonly file: StoryFile; readonly url: (file: string, mime: string) => Promise<string>; readonly play: () => void; readonly go: (path: string) => void }) {
  const t = useT(), words = (w: Parameters<typeof wordsOf>[0]) => wordsOf(w, t.lang, world.language);
  const media = useMemo(() => new Map(story.media.map((m) => [m.name, m])), [story]), { unreachable, endless } = useMemo(() => troubles(file), [file]);
  const gone = [...new Set([...story.towers, ...story.needs.towers, ...story.introduces.towers, ...[...story.groups, ...story.needs.groups, ...story.introduces.groups, ...story.questions].map(towerOf)])].filter((x) => !world.towers.has(x));
  const towers = (ids: readonly string[], groups: readonly string[]): string => [...new Set([...ids, ...groups.map(towerOf)])].filter((x) => world.towers.has(x)).map((x) => towerName(world, x, t.lang)).join(', ');
  const belongs = [...story.regions.filter((r) => world.regions.has(r)).map((r) => regionName(world, r, t.lang)), towers(story.towers, story.groups)].filter(Boolean).join(', ');
  const waits = story.media.filter((m) => m.file === undefined).length;
  const exitName = (s: StoryStep, exit: string): string => (s.type === 'choice' ? words(s.options?.find((o) => o.name === exit)?.text) || exit : exit === 'next' ? '' : t(`orbisAuthor.story.exit.${exit}`));
  return (
    <div className="aut-tower" data-aut-story-read={story.name}>
      {words(story.says) !== '' && <p>{words(story.says)}</p>}
      <p>{t('orbisAuthor.story.belongs', { list: belongs || t('orbisAuthor.story.nothing') })}</p>
      {towers(story.needs.towers, story.needs.groups) !== '' && <p>{t('orbisAuthor.story.needs', { list: towers(story.needs.towers, story.needs.groups) })}</p>}
      {towers(story.introduces.towers, story.introduces.groups) !== '' && <p>{t('orbisAuthor.story.introduces', { list: towers(story.introduces.towers, story.introduces.groups) })}</p>}
      {gone.length > 0 && <p className="aut-warning">{t('orbisAuthor.story.gone', { count: gone.length })}</p>}
      {waits > 0 && <p className="aut-warning">{t('orbisAuthor.story.waitsCount', { count: waits })}</p>}
      {unreachable.length > 0 && <p className="aut-warning">{t('orbisAuthor.story.unreachable', { list: unreachable.join(', ') })}</p>}
      {endless.length > 0 && <p className="aut-warning">{t('orbisAuthor.story.endless', { list: endless.join(', ') })}</p>}
      <div className="wk-actions"><button type="button" className="wk-btn aut-tap" onClick={play} data-aut-play="">{t('orbisAuthor.story.play')}</button></div>
      <ol className="aut-story">
        {file.steps.map((s) => {
          const tower = s.question === undefined ? '' : towerOf(s.question), files = [s.image, s.video, s.audio, s.music].flatMap((name) => { const m = name == null ? undefined : media.get(name); return m === undefined ? [] : [m]; });
          return (
            <li key={s.name} id={`story-${s.name}`} data-aut-step={s.name}>
              <p><strong>{s.name}</strong> <small>{[t(`orbisAuthor.story.type.${s.predict === true ? 'predict' : s.type}`), ...(s.name === file.start ? [t('orbisAuthor.story.start')] : []), ...(s.rest === undefined ? [] : [t('orbisAuthor.story.rest', { name: words(s.rest) })]), ...(s.sync === undefined ? [] : [t('orbisAuthor.story.sync')])].join(' · ')}</small></p>
              {words(s.speaker) !== '' && <p><em>{words(s.speaker)}</em></p>}
              {(s.text !== undefined || s.drawing !== undefined) && <SlideFace slide={{ n: 0, name: s.name, text: s.text ?? '', ...(s.drawing === undefined ? {} : { drawing: s.drawing }) }} language={t.lang} fallback={world.language} identity={`${story.id}:${s.name}`} pictureUrl={url} />}
              {s.question !== undefined && (world.towers.has(tower) ? <p>{t('orbisAuthor.story.asks')} <button type="button" className="wk-link-btn aut-tap" onClick={() => go(`author/tower/${tower}`)}>{towerName(world, tower, t.lang)}</button></p> : <p className="aut-warning">{t('orbisStory.noQuestion')}</p>)}
              {files.map((m) => <Medium key={m.name} medium={m} url={url} />)}
              {exitsOf(s).map(([exit, to]) => <p key={exit} className="aut-way">{exitName(s, exit)} → {to === null || stepOf(file, to) === undefined ? t('orbisAuthor.story.end') : <button type="button" className="wk-link-btn aut-tap" onClick={() => document.getElementById(`story-${to}`)?.scrollIntoView({ block: 'center' })}>{to}</button>}</p>)}
              {!SEEN.has(s.type) && s.type !== 'end' && <pre className="aut-pre">{JSON.stringify(s.when ?? { set: s.set, add: s.add }, null, 1)}</pre>}
            </li>
          );
        })}
      </ol>
      {stack.top.stories.has(story.id) && <TakeDocument label={words(story.title) || story.name} fileName={fileNameOf('orbis-story', story.name)} make={() => exportStories(planState(stack, new Contents(stack)), [story.id])} />}
    </div>
  );
}
