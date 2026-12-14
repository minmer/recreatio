/**
 * 2026-12-14 — BILDER UND TON DER FOLIEN VON HAND (im Editor eines Ablaufs): jede zeigende Folie der Geschichte in ihrer Reihenfolge,
 * je ein Bild (mit Beschreibung) und ein Ton — aus den Medien der Baza wählen oder gleich hochladen (`MediaUpload`, versiegelt wie
 * jedes Medium). Geschrieben wird in die Einstellung des Schrittes, dieselben Schlüssel wie im JSON-Import ("image", "alt", "audio");
 * gespeichert mit dem Ablauf. Was die Folie selbst trägt, wird gezeigt und kann für diesen Schritt ersetzt werden.
 */

import { useMemo, useState } from 'react';
import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import type { Graph } from '../graph';
import { readMediaDoc, timeText, type MediaDoc } from '../layers/layers';
import { MediaImage } from '../media/MediaImage';
import { MediaPlayer } from '../media/MediaPlayer';
import { MediaUpload } from '../media/MediaUpload';
import type { CogitaLibrary } from '../store';
import { mediaDocOf, mediaKindOf } from './storyCore';
import { handMediaOf, setStepMedia, slideSteps, type HandMediaKey } from './storyMediaEdit';

export interface StoryMediaEditorProps {
  readonly graph: Graph;
  readonly start: string | null | undefined;
  readonly lib: CogitaLibrary;
  readonly writes: boolean;
  readonly onChange: (g: Graph) => void;
  /** Aufgeklappt (Abläufe einer Geschichte). */
  readonly open?: boolean;
}

export function StoryMediaEditor({ graph, start, lib, writes, onChange, open }: StoryMediaEditorProps) {
  const t = useT();
  const steps = useMemo(() => slideSteps(graph, start), [graph, start]);
  const all = useMemo(() => lib.docs('media').map((d) => readMediaDoc(d.id, d.data)), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  if (steps.length === 0) return null;
  const slideOf = (of: unknown) => (typeof of === 'string' && of !== '' ? lib.entity(of)?.data ?? null : null);
  const counted = steps.reduce((s, n) => { const m = handMediaOf(n.config, slideOf(n.config.of)); return { img: s.img + (m.image.value === '' ? 0 : 1), snd: s.snd + (m.audio.value === '' ? 0 : 1) }; }, { img: 0, snd: 0 });
  return (
    <details className="cg-story-media" open={open} data-story-media={steps.length}>
      <summary>{t('cogitaStory.handMedia.title')} <span className="cg-muted">{t('cogitaStory.handMedia.count', { images: counted.img, sounds: counted.snd, steps: steps.length })}</span></summary>
      <p className="cg-muted">{t('cogitaStory.handMedia.hint')}</p>
      <ol className="cg-story-media-list">
        {steps.map((n) => {
          const of = typeof n.config.of === 'string' ? n.config.of : '';
          const ent = of === '' ? undefined : lib.entity(of);
          const title = typeof n.config.title === 'string' && n.config.title !== '' ? n.config.title : ent !== undefined ? lib.label(ent) : t(`cogitaStory.handMedia.type.${n.type}`);
          const m = handMediaOf(n.config, ent?.data ?? null);
          const set = (key: HandMediaKey, value: string) => onChange(setStepMedia(graph, n.id, key, value));
          return (
            <li key={n.id} className="cg-story-media-step" data-story-media-step={n.id}>
              <div className="cg-story-media-head"><strong>{title}</strong> <span className="cg-muted">· {t(`cogitaStory.handMedia.type.${n.type}`)}</span></div>
              <div className="cg-story-media-slots">
                <MediaSlot kind="image" value={m.image.value} fromSlide={m.image.fromSlide} all={all} lib={lib} writes={writes} onPick={(v) => set('image', v)} />
                <MediaSlot kind="audio" value={m.audio.value} fromSlide={m.audio.fromSlide} all={all} lib={lib} writes={writes} onPick={(v) => set('audio', v)} />
              </div>
              {m.image.value !== '' && (
                <label className="wk-field">
                  <span>{t('cogitaStory.handMedia.alt')}</span>
                  <input value={m.alt.value} disabled={!writes} placeholder={t('cogitaStory.handMedia.altHint')} onChange={(e) => set('alt', e.target.value)} data-story-media-alt={n.id} />
                </label>
              )}
            </li>
          );
        })}
      </ol>
    </details>
  );
}

function MediaSlot({ kind, value, fromSlide, all, lib, writes, onPick }: {
  kind: 'image' | 'audio'; value: string; fromSlide: boolean; all: readonly MediaDoc[]; lib: CogitaLibrary; writes: boolean; onPick: (v: string) => void;
}) {
  const t = useT();
  const [choosing, setChoosing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const doc = value === '' ? null : mediaDocOf(lib, value);
  const fits = all.filter((m) => (kind === 'image' ? mediaKindOf(m.mime) === 'image' : ['audio', 'video'].includes(mediaKindOf(m.mime))));
  const label = kind === 'image' ? t('cogitaStory.handMedia.image') : t('cogitaStory.handMedia.audio');
  return (
    <div className={`cg-story-media-slot is-${kind}`} data-story-media-slot={kind}>
      <span className="cg-story-media-kind"><Icon name={kind === 'image' ? 'image' : 'music'} /> {label}</span>
      {value === '' ? (
        <span className="cg-muted">{t('cogitaStory.handMedia.none')}</span>
      ) : doc === null ? (
        <span className="wk-error">{t('cogitaStory.handMedia.unknown', { ref: value })}</span>
      ) : (
        <span className="cg-story-media-now">
          {kind === 'image' && doc.file !== undefined && <MediaImage media={doc} alt={doc.name} className="cg-story-media-thumb" />}
          <span>{doc.name}{doc.duration === null ? '' : ` · ${timeText(doc.duration)}`}</span>
          {doc.file === undefined && <span className="cg-muted"> · {t('cogitaStory.handMedia.noFile')}</span>}
          {fromSlide && <span className="cg-muted"> · {t('cogitaStory.handMedia.fromSlide')}</span>}
          {kind === 'audio' && doc.file !== undefined && (playing
            ? <MediaPlayer media={doc} kind={mediaKindOf(doc.mime) === 'video' ? 'video' : 'audio'} autoPlay onTime={() => undefined} onEnded={() => setPlaying(false)} />
            : <button type="button" className="wk-link-btn" onClick={() => setPlaying(true)} data-story-media-play=""><Icon name="play" /> {t('cogitaStory.handMedia.listen')}</button>)}
        </span>
      )}
      {writes && (
        <span className="cg-story-media-actions">
          <button type="button" className="wk-link-btn" onClick={() => setChoosing((c) => !c)} data-story-media-choose={kind}>
            {value === '' ? t('cogitaStory.handMedia.add') : t('cogitaStory.handMedia.change')}
          </button>
          {value !== '' && !fromSlide && <button type="button" className="wk-link-btn wk-danger-link" onClick={() => onPick('')} data-story-media-remove={kind}>{t('common.remove')}</button>}
        </span>
      )}
      {writes && choosing && (
        <div className="cg-story-media-pick">
          {fits.length > 0 && (
            <select value="" onChange={(e) => { if (e.target.value !== '') { onPick(e.target.value); setChoosing(false); } }} data-story-media-select={kind}>
              <option value="">{t('cogitaStory.handMedia.fromBase', { n: fits.length })}</option>
              {fits.map((m) => <option key={m.id} value={m.id}>{m.name}{m.duration === null ? '' : ` · ${timeText(m.duration)}`}{m.file === undefined ? ` · ${t('cogitaStory.handMedia.noFile')}` : ''}</option>)}
            </select>
          )}
          <MediaUpload lib={lib} accept={kind === 'image' ? 'image' : 'audio'} onUploaded={(m) => { onPick(m.id); setChoosing(false); }} />
        </div>
      )}
    </div>
  );
}
