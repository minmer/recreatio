/**
 * 2026-12-26 (documentation/COGITA-ORDER.md F3) — THE TWO LIVE PICTURES on the teacher's desk: the big screen and a pupil's device. They
 * are the real views (`LessonScreen`, `LessonPlay`), fed from the same stream as in the room — so what the teacher sees small is what the
 * class sees, and nothing the class does not get (the notes are not in the stream). Drawn at 1280×720 and 390×700, scaled to the place;
 * they take no tap, no key and no focus. A tap on a picture makes it large, another one small again.
 *
 * <code>
 *   the world map   small: a sign (a second map in WebGL would be too much for a phone); large: the map itself
 *   "Look to the front" (`follow-pupils`)   between questions the pupils' picture says so (`pupilView`: the rule of the device itself)
 *   on their own                           the big screen as it is; the pupils' picture is a sign, for everybody is somewhere else
 *   under 360 px    one picture, changed with a switch
 * </code>
 */

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { Segment } from '../../../ui/Segment';
import { useWidth } from '../../../ui/useWidth';
import { FollowScreen } from '../../follow/FollowScreen';
import { followNow, pupilView } from '../../follow/followModel';
import { PupilFront } from '../../follow/PupilFront';
import type { SessionRow } from '../../live';
import type { Opened } from '../../sessionEvents';
import { lessonNow, voteOpen } from '../lessonEvents';
import { LessonPlay, LessonScreen } from '../LessonHost';
import './desk.css';

type Which = 'screen' | 'pupils';
const WIDTH: Readonly<Record<Which, number>> = { screen: 1280, pupils: 390 };
const NOTHING_SENT: ReadonlyMap<number, unknown> = new Map();
/** React 18 has no `inert` prop, but it writes an attribute given as a text — so it holds before anything inside can take the focus. */
const INERT = { inert: '' } as Record<string, string>;

export function DeskPictures({ session, opened, slots, title, there, clock }: {
  session: SessionRow;
  opened: readonly Opened[];
  slots: readonly { readonly index: number; readonly form: string; readonly count: number }[];
  title: string;
  /** How many pupils are there. */
  there: number;
  /** The clock of the service (ms): is a big screen open? */
  clock?: number;
}) {
  const t = useT();
  const [box, width] = useWidth();
  const [large, setLarge] = useState<Which | null>(null);
  const [only, setOnly] = useState<Which>('screen');
  const follow = followNow(opened, false, clock);
  const now = lessonNow(opened);
  const pupil = follow.config === null ? 'lesson' : pupilView(follow, voteOpen(now), false);
  const onMap = follow.config !== null && (follow.content === 'map' || follow.content === 'none');
  const narrow = width > 0 && width < 344;
  const names: Record<Which, string> = { screen: t('cogitaDesk.desk.screen'), pupils: there > 0 ? t('cogitaDesk.desk.pupilsThere', { count: there }) : t('cogitaDesk.desk.pupils') };
  const sign = (text: string) => <p className="cg-desk-sign-card">{text}</p>;
  const inside = (which: Which): ReactNode => {
    if (follow.content === 'own') return which === 'screen' ? <FollowScreen session={session} opened={opened} slots={slots} sent={NOTHING_SENT} onVote={null} projector /> : sign(t('cogitaFollow.desk.title'));
    if (which === 'pupils' && pupil === 'front') return <PupilFront title={title} />;
    if (onMap) {
      if (follow.content === 'none') return sign(t('cogitaDesk.desk.wait'));
      return large === which && which === 'screen' ? <FollowScreen session={session} opened={opened} slots={slots} sent={NOTHING_SENT} onVote={null} projector /> : sign(t('cogitaDesk.desk.map'));
    }
    if (which === 'screen') return <LessonScreen opened={opened} title={title} />;
    return <LessonPlay sessionId={session.sessionId} opened={opened} slots={slots} learner={null} sent={NOTHING_SENT} onVote={() => undefined} />;
  };
  const shown: readonly Which[] = large !== null ? [large] : narrow ? [only] : ['screen', 'pupils'];
  return (
    <div ref={box} className={`cg-desk-pics${large === null ? '' : ' has-large'}${narrow && large === null ? ' is-one' : ''}`} data-desk-pics={shown.join(' ')} data-desk-large={large ?? ''}>
      {narrow && large === null && (
        <Segment now={only} busy={false} onPick={setOnly} options={[{ value: 'screen', label: names.screen }, { value: 'pupils', label: names.pupils }]} />
      )}
      {shown.map((which) => (
        <Picture key={which} which={which} name={names[which]} large={large === which} onTap={() => setLarge(large === which ? null : which)}
          says={t(large === which ? 'cogitaDesk.desk.smaller' : 'cogitaDesk.desk.larger', { name: names[which] })}>{inside(which)}</Picture>
      ))}
    </div>
  );
}

function Picture({ which, name, says, large, onTap, children }: { which: Which; name: string; says: string; large: boolean; onTap: () => void; children: ReactNode }) {
  const frame = useRef<HTMLDivElement | null>(null);
  /* The view keeps its own size; how small it is drawn is a number of the frame (`desk.css`). */
  useLayoutEffect(() => {
    const el = frame.current;
    if (el === null) return undefined;
    const fit = () => { el.style.setProperty('--desk-scale', String(el.clientWidth / WIDTH[which])); };
    fit();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, [which]);
  return (
    <div className={`cg-desk-pic is-${which}${large ? ' is-large' : ''}`} data-desk-pic={which}>
      <div ref={frame} className="cg-desk-frame"><div className="cg-desk-view" aria-hidden="true" {...INERT}>{children}</div></div>
      <span className="cg-desk-pic-name" aria-hidden="true">{name}</span>
      <button type="button" className="cg-desk-pic-tap" aria-expanded={large} aria-label={says} title={says} onClick={onTap} />
    </div>
  );
}
