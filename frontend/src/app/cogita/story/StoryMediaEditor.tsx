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

/**
 * 2026-12-14 — DIESE FOLIE, GLEICH IM SPIELER (⋯ „Obraz i dźwięk slajdu", nur wer in der Baza schreibt): Bild, Beschreibung und Ton
 * des gezeigten Schrittes wählen oder hochladen und im gespeicherten Ablauf sichern — dieselben Schlüssel wie oben und im Import.
 * `onSaved` gibt die Änderungen zurück, damit der Spieler die Folie sofort neu zeigt.
 */
export function StepMediaSheet({ lib, flowId, step, slide, onSaved }: {
  lib: CogitaLibrary;
  flowId: string;
  step: { readonly id: string; readonly config: Readonly<Record<string, unknown>> };
  slide: Readonly<Record<string, unknown>> | null;
  onSaved: (changes: readonly { readonly key: HandMediaKey; readonly value: string }[]) => void;
}) {
  const t = useT();
  const all = useMemo(() => lib.docs('media').map((d) => readMediaDoc(d.id, d.data)), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = handMediaOf(step.config, slide);
  const [draft, setDraft] = useState<Record<HandMediaKey, string>>({ image: step.config.image === undefined ? '' : start.image.value, alt: step.config.alt === undefined ? '' : start.alt.value, audio: step.config.audio === undefined ? '' : start.audio.value });
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const own = (k: HandMediaKey) => (typeof step.config[k] === 'string' ? (step.config[k] as string) : '');
  const shown = (k: HandMediaKey) => (draft[k] !== '' ? { value: draft[k], fromSlide: false } : { value: slide !== null && typeof slide[k] === 'string' ? (slide[k] as string) : '', fromSlide: slide !== null && typeof slide[k] === 'string' && slide[k] !== '' });
  const changes = (['image', 'alt', 'audio'] as const).filter((k) => draft[k] !== own(k)).map((k) => ({ key: k, value: draft[k] }));
  const save = async () => {
    const doc = lib.docs('flow').find((d) => d.id === flowId);
    const raw = doc?.data.graph as { nodes?: unknown; edges?: unknown } | undefined;
    if (doc === undefined || raw === undefined || !Array.isArray(raw.nodes) || !(raw.nodes as { id?: unknown }[]).some((n) => n.id === step.id)) { setFailed(t('cogitaStory.handMedia.notStored')); return; }
    setBusy(true);
    setFailed(null);
    try {
      let g = { nodes: raw.nodes, edges: Array.isArray(raw.edges) ? raw.edges : [] } as unknown as Graph;
      for (const c of changes) g = setStepMedia(g, step.id, c.key, c.value);
      await lib.saveDoc('flow', { ...doc.data, graph: { ...raw, nodes: g.nodes } }, flowId);
      onSaved(changes);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const img = shown('image');
  const snd = shown('audio');
  return (
    <div className="cg-story-media-sheet" data-step-media={step.id}>
      <p className="cg-muted">{t('cogitaStory.handMedia.sheetHint')}</p>
      <div className="cg-story-media-slots">
        <MediaSlot kind="image" value={img.value} fromSlide={img.fromSlide} all={all} lib={lib} writes onPick={(v) => setDraft((d) => ({ ...d, image: v, ...(v === '' ? { alt: '' } : {}) }))} />
        <MediaSlot kind="audio" value={snd.value} fromSlide={snd.fromSlide} all={all} lib={lib} writes onPick={(v) => setDraft((d) => ({ ...d, audio: v }))} />
      </div>
      {img.value !== '' && (
        <label className="wk-field">
          <span>{t('cogitaStory.handMedia.alt')}</span>
          <input value={draft.alt !== '' ? draft.alt : shown('alt').value} placeholder={t('cogitaStory.handMedia.altHint')} onChange={(e) => setDraft((d) => ({ ...d, alt: e.target.value }))} data-step-media-alt="" />
        </label>
      )}
      {failed !== null && <p className="wk-error">{failed}</p>}
      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={busy || changes.length === 0} onClick={() => void save()} data-step-media-save="">{busy ? t('common.saving') : t('common.save')}</button>
      </div>
    </div>
  );
}
