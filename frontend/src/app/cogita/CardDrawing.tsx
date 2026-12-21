/**
 * 2026-12-10 (`questionDrawing.ts`) — THE PICTURE OF A QUESTION on a card: above the prompt, sized for a phone (at most 45 % of
 * the screen's height, never wider than the options), with the full-screen button; static, or with its sliders to explore —
 * nothing in it is graded. And the small picture of an option (`one`/`many`): still, no controls, the tap goes to the option.
 * Used by every card (CardFace — path, check, review, conquest, "Sprawdź, ile umiesz") and by the screens of competitions and
 * lessons (contest/ContestBits).
 */

import { useMemo } from 'react';

import { FullDrawing } from './SlideDrawing';
import { drawingOfText } from './interactive';
import { WithTexts } from './TextSources';
import { hashOf } from './cardBasics';
import { useT } from '../core/i18n';
import { later } from '../ui/later';
import './slideDrawing.css';

const Live = later(() => import('../pages/motion/LiveDrawing').then((m) => m.LiveDrawing));

/** The picture above the prompt. `identity`: the card's key — the drawing restarts when its text (its drawn values) changes. */
export function CardDrawing(props: { text: string; identity: string }) {
  return <WithTexts drawing={props.text}>{() => <PromptDrawing {...props} />}</WithTexts>;
}

function PromptDrawing({ text, identity }: { text: string; identity: string }) {
  const t = useT();
  const drawing = useMemo(() => drawingOfText(text), [text]);
  if (drawing === null) return null;
  return (
    <figure className="cg-card-drawing" data-card-drawing="" aria-label={drawing.alt === '' ? t('cogitaLearn.slide.questionDrawing') : drawing.alt}>
      <FullDrawing drawing={drawing} identity={`${identity}:${hashOf(text)}`} />
    </figure>
  );
}

/** The picture of one option — still (no motion, no controls), inside the option's button. */
export function OptionDrawing({ text, identity }: { text: string; identity: string }) {
  const drawing = useMemo(() => (text === '' ? null : drawingOfText(text)), [text]);
  if (drawing === null) return null;
  return (
    <span className="cg-option-drawing" data-option-drawing="">
      <Live drawing={drawing} identity={`${identity}:${hashOf(text)}`} still />
    </span>
  );
}
