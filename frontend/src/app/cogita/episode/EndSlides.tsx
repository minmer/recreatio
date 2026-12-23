/**
 * 2026-12-20 — „ZOBACZ SLAJD" IN DER PRÜFUNG AM ENDE eines Odcinek: die Folien, die eine Frage erklären (`endSlides`), vor und nach der
 * Antwort zu öffnen. Ist eine Folie ein Schritt der Geschichte (oder steht sie in einem Segment), kommt dessen Bild dazu und „Posłuchaj tego
 * fragmentu" — der Ton dieses Schrittes von vorn, bis zu seinem Ende. Ohne Folie: kein Knopf.
 */

import { useRef, useState } from 'react';
import { useT } from '../../core/i18n';
import { EntityView } from '../FlowPlayer';
import { MediaImage } from '../media/MediaImage';
import { MediaPlayer, type MediaControls } from '../media/MediaPlayer';
import { publicEntity } from '../publish';
import type { CogitaLibrary } from '../store';
import { mediaKindOf } from '../story/storyCore';
import { Markup } from '../ui';
import type { EndSlide } from './episodeLib';

function Fragment({ clip, title }: { readonly clip: NonNullable<EndSlide['clip']>; readonly title: string }) {
  const t = useT();
  const [plays, setPlays] = useState(0);
  const controls = useRef<MediaControls | null>(null);
  const stopped = useRef(false);
  return (
    <>
      <div className="wk-actions">
        <button type="button" className="wk-btn wk-btn-line" data-ep-slide-listen="" onClick={() => { stopped.current = false; setPlays((n) => n + 1); }}>{t('cogitaEpisode.sheet.listenFragment')}</button>
      </div>
      {plays > 0 && (
        <MediaPlayer key={plays} media={clip.media} kind={mediaKindOf(clip.media.mime) === 'video' ? 'video' : 'audio'} startAt={clip.from} autoPlay title={title}
          onReady={(c) => { controls.current = c; }} onEnded={() => undefined}
          onTime={(s) => { if (clip.to !== null && !stopped.current && s >= clip.to) { stopped.current = true; controls.current?.pause(); } }} />
      )}
    </>
  );
}

export function EndSlides({ lib, slides }: { readonly lib: CogitaLibrary; readonly slides: readonly EndSlide[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (slides.length === 0) return null;
  return (
    <section className="cg-ep-end-slides" data-ep-slides={slides.length}>
      <div className="wk-actions">
        <button type="button" className="wk-btn wk-btn-line" aria-expanded={open} onClick={() => setOpen(!open)} data-ep-show-slide="">
          {open ? t('cogitaEpisode.sheet.hideSlide') : t('cogitaEpisode.sheet.showSlide')}
        </button>
      </div>
      {open && slides.map((s) => {
        const e = lib.entity(s.id);
        if (e === undefined) return null;
        const name = lib.label(e);
        return (
          <article key={s.id} className="cg-card cg-ep-slide" data-ep-end-slide={s.id} {...(s.place === undefined ? {} : { 'data-ep-slide-place': s.place })}>
            <h3>{name}</h3>
            {s.image !== undefined && <MediaImage media={s.image.media} alt={s.image.alt} zoom />}
            {s.text !== undefined && <Markup text={s.text} lib={lib} />}
            <EntityView entity={publicEntity(lib, e)} />
            {s.clip !== undefined && <Fragment clip={s.clip} title={name} />}
          </article>
        );
      })}
    </section>
  );
}
