/**
 * ORBIS — THE SOUND OF A SLIDE OR A QUESTION: the browser's own player, so it can be heard again, stopped and wound back by hand, keyboard and lock screen.
 * It never begins by itself. Going on takes it away, and it is silent.
 */

import { useEffect, useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import type { Sound } from '../content/content';
import { wordsOf } from './wordsOf';
import './slideFace.css';

export function SoundBox({ sound, url, language, fallback, words, author, onPlaying }: {
  readonly sound: Sound;
  /** An address this tab can play. */
  readonly url?: (file: string, mime: string) => Promise<string>;
  readonly language: string; readonly fallback: string;
  /** What is heard, as text: `not` as long as it would give the answer away, `offered` to be opened, `shown`. */
  readonly words: 'not' | 'offered' | 'shown';
  /** For its author: says which file is still missing. A learner is not told of it. */
  readonly author?: boolean;
  readonly onPlaying?: (plays: boolean) => void;
}) {
  const t = useT();
  const [got, setGot] = useState<{ readonly file: string; readonly at: string | null } | null>(null), [round, setRound] = useState(0);
  const { file, mime } = sound, load = useRef(url), tell = useRef(onPlaying), plays = useRef(false);
  load.current = url; tell.current = onPlaying;
  useEffect(() => {
    let live = true;
    setGot(null);
    if (file !== undefined) (load.current?.(file, mime) ?? Promise.reject(new Error('no way to it'))).then((at) => { if (live) setGot({ file, at }); }, () => { if (live) setGot({ file, at: null }); });
    return () => { live = false; };
  }, [file, mime, round]);
  const say = (now: boolean) => { if (plays.current !== now) { plays.current = now; tell.current?.(now); } };
  useEffect(() => () => { if (plays.current) { plays.current = false; tell.current?.(false); } }, []);

  const said = wordsOf(sound.words, language, fallback), text = said === '' || words === 'not' ? null : words === 'shown' ? <p className="orbis-sound-words" lang={language}>{said}</p>
    : <details className="orbis-sound-words"><summary>{t('orbisQuestions.sound.words')}</summary><p>{said}</p></details>;
  if (file === undefined) return author === true ? <div className="orbis-sound"><p className="wk-note" data-orbis-sound="missing">{t('orbisQuestions.sound.missing', { name: sound.package })}</p>{text}</div> : text;
  return (
    <div className="orbis-sound" data-orbis-sound={got === null ? 'opening' : got.at === null ? 'failed' : 'there'}>
      {got === null ? <p className="orl-quiet" role="status">{t('orbisQuestions.sound.opening')}</p> : got.at === null ? (
        <p className="wk-note" role="alert">{t('orbisQuestions.sound.failed')} <button type="button" className="wk-link-btn" onClick={() => setRound((n) => n + 1)}>{t('common.retry')}</button></p>
      ) : (
        <audio controls preload="metadata" src={got.at} aria-label={t('orbisQuestions.sound.label')} onPlay={() => say(true)} onPause={() => say(false)} onEnded={() => say(false)} onError={() => { say(false); setGot({ file, at: null }); }} />
      )}
      {text}
    </div>
  );
}
