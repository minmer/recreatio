/** ORBIS — the explanation: one slide at a time, large and quiet; buttons, arrow keys and a swipe. */

import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

import { useT } from '../../../core/i18n';
import { ReferenceCard } from '../../../refs/ReferenceCard';
import type { OpenedReference } from '../../../refs/openReference';
import { useSlideLookups } from '../../../refs/slideLookup';
import type { LayerSlide, Session } from '../../run/session';
import { SoundBox } from '../SoundBox';
import { SlideFace } from '../SlideFace';
import { useArrive } from './common';

/** What keeps its own arrows and drags. */
const OWN = 'audio, input, textarea, select, button, a, [role="slider"], canvas, svg, table, pre';

export function Slides({ session, slides, identity, heading, doneLabel, onDone, onSeenAll }: {
  readonly session: Session; readonly slides: readonly LayerSlide[]; readonly identity: string; readonly heading: string;
  readonly doneLabel: string; readonly onDone: () => void; readonly onSeenAll?: () => void;
}) {
  const t = useT();
  const [at, setAt] = useState(0);
  const root = useArrive<HTMLElement>(identity);
  const from = useRef<{ x: number; y: number } | null>(null);
  const last = slides.length - 1;
  const slide = slides[Math.min(at, last)]!;
  /* A word that names an entry: what it is stands under the slide until one goes on. */
  const [entry, setEntry] = useState<OpenedReference | null>(null);
  const lookup = useSlideLookups(slides, session.world.layers, t.lang, setEntry);

  const to = (n: number) => {
    if (n < 0 || n > last) return;
    setAt(n);
    setEntry(null);
    if (n === last) onSeenAll?.();
    root.current?.scrollIntoView?.({ block: 'nearest' });
    root.current?.focus({ preventScroll: true });
  };
  const forward = () => { if (at < last) to(at + 1); else { onSeenAll?.(); onDone(); } };

  const key = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || (e.target as Element).closest('audio, input, textarea, select, [role="slider"]') !== null) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); to(at + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); to(at - 1); }
  };
  const down = (e: PointerEvent) => {
    from.current = e.pointerType !== 'mouse' && (e.target as Element).closest(OWN) === null ? { x: e.clientX, y: e.clientY } : null;
  };
  const up = (e: PointerEvent) => {
    const start = from.current;
    from.current = null;
    if (start === null) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (Math.abs(dx) > 60 && Math.abs(dy) < 50) to(at + (dx < 0 ? 1 : -1));
  };

  return (
    <section ref={root} className="orl-slides" tabIndex={-1} aria-label={heading} aria-roledescription={t('orbisLearn.slides.role')}
      onKeyDown={key} onPointerDown={down} onPointerUp={up} data-orl-slides="">
      <div className="orl-progress">
        <span aria-live="polite" data-orl-count="">{t('orbisLearn.slides.count', { at: at + 1, all: slides.length })}</span>
        <progress value={at + 1} max={slides.length} aria-hidden="true" />
      </div>
      <div key={`${slide.layer}:${slide.n}`} className={`orl-slide${at === 0 ? '' : ' mo-fade'}`}>
        {slide.audio !== undefined && <SoundBox sound={slide.audio} url={(file, mime) => session.picture(file, mime)} language={t.lang} fallback={session.world.language} words="offered" />}
        <SlideFace slide={slide} language={t.lang} fallback={session.world.language} identity={`${identity}:${slide.layer}:${slide.n}`} lookup={lookup(slide.layer)}
          pictureUrl={(file, mime) => session.picture(file, mime)} />
      </div>
      {entry !== null && <ReferenceCard reference={entry} onClose={() => setEntry(null)} />}
      <div className="orl-step">
        <button type="button" className="wk-btn wk-btn-line" disabled={at === 0} onClick={() => to(at - 1)} data-orl-prev="">{t('common.back')}</button>
        <button type="button" className="wk-btn orl-main" onClick={forward} data-orl-next="">{at < last ? t('common.next') : doneLabel}</button>
      </div>
    </section>
  );
}
