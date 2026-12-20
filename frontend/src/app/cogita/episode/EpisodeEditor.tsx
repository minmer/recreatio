/**
 * 2026-12-11 — DER EDITOR EINES ODCINEK (Nauka → Więcej → Odcinki → „Edytuj", documentation/cogita-layers/DESIGN.md §2.3): wie die
 * anderen Editoren der Baza — Felder in Karten, Verweise mit `EntityPicker`, Speichern unten, das JSON zum Kopieren und Einfügen.
 * <code>
 *   Grunddaten     Name, Art (Ton / Film / Erzählung), Beschreibung, Türme
 *   Medien         eine Datei mit Marken — oder eine Datei je Segment (hochladen: `uploadMedia`, versiegelt in Stücken)
 *   Segmente       Name, Medium oder Kapitel (od/do), Text und Folien, Verweise (Türme, Gruppen, Folien der Basis)
 *   Marken         Zeitpunkt + Verweise (nur bei einer Datei)
 *   Haltepunkte    nach einem Segment oder an einem Zeitpunkt; Gruppen genannt oder (leer) alles seit dem vorigen (D10)
 *   Fragen         an einem Zeitpunkt oder nach einem Segment — Fragen mit "scope": "narrative" und "owner" = dieses Odcinek
 * </code>
 */

import { useMemo, useState, type ReactNode } from 'react';
import { useT } from '../../core/i18n';
import { ask } from '../../ui/dialogs';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import {
  episodeJson, NO_LINKS, readEpisode, readTime, timeText, type Checkpoint, type Episode, type EpisodeKind, type EpisodeQuestion, type Links,
  type Marker, type Segment
} from '../layers/layers';
import { authoredStamp } from '../layers/layerChecks';
import { MediaUpload } from '../media/MediaUpload';
import { PictureField } from '../worksheet/editor/pickers';
import { EntityPicker, useAsync, useBusy, useCtx } from '../ui';
import { durationIn, episodeFlowOf, mediaOf, resolveEpisode, walkModelOf } from './episodeLib';
import { bareGroup, checkpointGroups, graphOrder, groupLookup, timelineOf } from './episodeModel';
import { shownSlideOf, walkGroups } from '../story/storyCore';
import './episode.css';

const KINDS: readonly EpisodeKind[] = ['audio', 'video', 'story'];

/** Eine neue Kennung, die es in der Liste noch nicht gibt (`s3`, `k2`, `c4`). */
const nextId = (taken: readonly { readonly id: string }[], prefix: string): string => {
  let n = taken.length + 1;
  while (taken.some((x) => x.id === `${prefix}${n}`)) n += 1;
  return `${prefix}${n}`;
};

const move = <T,>(xs: readonly T[], i: number, by: -1 | 1): T[] => {
  const j = i + by;
  if (j < 0 || j >= xs.length) return [...xs];
  const out = [...xs];
  [out[i], out[j]] = [out[j]!, out[i]!];
  return out;
};

export function EpisodeEditor({ id, onClose, onRemoved }: { id: string; onClose: () => void; onRemoved: () => void }) {
  const t = useT();
  const { lib } = useCtx();
  const entry = lib.docs('episode').find((d) => d.id === id);
  const [draft, setDraft] = useState<Episode | null>(() => (entry === undefined ? null : readEpisode(id, entry.data)));
  const [json, setJson] = useState<string | null>(null);
  const { busy, failed, run, setFailed } = useBusy();
  const set = useAsync(() => lib.cards(), [lib, lib.revision]);
  const media = useMemo(() => mediaOf(lib), [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const groups = useMemo(() => [...new Set([...(set?.cards ?? []), ...(set?.context ?? [])].flatMap((c) => (c.group === undefined ? [] : [bareGroup(c.group)])))].sort(), [set]);
  const own = useMemo(() => (set?.context ?? []).filter((c) => c.owner === id), [set, id]);
  if (entry === undefined || draft === null) return <p className="wk-empty">{t('cogitaEpisode.edit.gone')}</p>;
  if (set === undefined) return <Loading />;
  const e = draft;
  const patch = (p: Partial<Episode>) => setDraft({ ...e, ...p });
  const single = e.kind !== 'story' && e.media !== undefined;
  const segmented = e.kind !== 'story' && e.media === undefined;
  /* Die Vorgabe der Haltepunkte (D10), wie der Spieler sie rechnet. */
  const tl = timelineOf(resolveEpisode(lib, e), durationIn(media));
  const groupOf = groupLookup([...(set?.context ?? []), ...(set?.cards ?? [])]);
  /* 2026-12-13 (Geschichten) — ein Odcinek auf einem Ablauf: Haltepunkte nach Schritten, ihre Vorgabe auf dem Weg ohne Lernenden. */
  const flow = e.flow === undefined ? null : episodeFlowOf(lib, { id, flow: e.flow });
  const onFlow = e.flow !== undefined;
  const walkModel = flow === null ? null : walkModelOf(lib, resolveEpisode(lib, e), flow);
  const mainWay = flow === null ? [] : graphOrder(flow.start, flow.graph.nodes, flow.graph.edges);
  const stepOptions = (flow?.graph.nodes ?? []).map((n) => {
    const slide = shownSlideOf(n);
    const s = slide === null ? undefined : lib.entity(slide) ?? (() => { const hit = lib.byImportRef(slide.replace(/^@/, ''), 'entity'); return hit === undefined ? undefined : lib.entity(hit.id); })();
    return { id: n.id, name: s === undefined ? `${n.id} (${n.type})` : `${n.id} · ${lib.label(s)}` };
  });
  const defaultGroups = (cp: Checkpoint): string[] => {
    const { groups: _g, ...plain } = cp;
    if (walkModel !== null) return walkGroups(walkModel.episode, plain, mainWay, walkModel.linksOf);
    const ev = tl.byId.get(`cp:${cp.id}`);
    return ev === undefined ? [] : checkpointGroups(tl, { ...ev, checkpoint: plain }, groupOf);
  };
  const flows = lib.docs('flow').filter((d) => d.data.presentation === undefined).map((d) => ({ id: d.id, name: typeof d.data.name === 'string' && d.data.name !== '' ? d.data.name : d.id }));

  const save = () => run(async () => {
    const data = episodeJson({ ...e, name: e.name.trim() || t('cogitaEpisode.newName') });
    /* Der Stempel beim Verfassen (D31): Speichern nach dem Durchsehen erneuert ihn (`layer.baseChanged`). */
    await lib.saveDoc('episode', { ...data, _authored: authoredStamp(lib, 'episode', data, id) }, id);
    onClose();
  });
  const remove = () => {
    void ask({
      title: t('cogitaEpisode.edit.removeAsk', { name: e.name }), body: own.length > 0 ? t('cogitaEpisode.edit.removeOwned', { count: own.length }) : t('cogitaEpisode.edit.removeSays'),
      confirm: t('common.delete'), danger: true
    }).then((yes) => { if (yes) void run(async () => { await lib.remove(id); onRemoved(); }); });
  };
  const applyJson = () => {
    if (json === null) return;
    try { setDraft(readEpisode(id, JSON.parse(json))); setJson(null); setFailed(null); } catch { setFailed(t('cogitaEpisode.edit.badJson')); }
  };
  const segOptions = e.segments.map((s) => ({ id: s.id, name: s.name }));

  return (
    <div className="cg cg-ep-editor" data-ep-editor={id}>
      <div className="cg-row-between">
        <button type="button" className="wk-link-btn" onClick={onClose}>‹ {e.name}</button>
        {e.ref !== undefined && <code className="cg-muted">@{e.ref.replace(/^@/, '')}</code>}
      </div>

      <section className="cg-card" data-ep-edit="basics">
        <h3>{t('cogitaEpisode.edit.basics')}</h3>
        <label className="wk-field"><span>{t('common.name')}</span><input value={e.name} onChange={(ev) => patch({ name: ev.target.value })} data-ep-name="" /></label>
        <label className="wk-field"><span>{t('cogitaEpisode.edit.kind')}</span>
          <select value={e.kind} onChange={(ev) => patch({ kind: ev.target.value as EpisodeKind })} data-ep-kind="">
            {KINDS.map((k) => <option key={k} value={k}>{t(`cogitaEpisode.kind.${k}`)}</option>)}
          </select>
        </label>
        <label className="wk-field"><span>{t('cogitaEpisode.flow.field')}</span>
          <select value={flow?.id ?? e.flow ?? ''} onChange={(ev) => { const { flow: _f, ...rest } = e; setDraft(ev.target.value === '' ? rest : { ...rest, flow: ev.target.value }); }} data-ep-flow-pick="">
            <option value="">{t('cogitaEpisode.flow.none')}</option>
            {e.flow !== undefined && flow === null && <option value={e.flow}>{e.flow}</option>}
            {flows.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </label>
        {onFlow && <p className="cg-muted" data-ep-flow-hint="">{flow === null ? t('cogitaEpisode.flow.missing') : t('cogitaEpisode.flow.editHint')}</p>}
        <label className="wk-field"><span>{t('common.description')}</span><textarea rows={3} value={e.description} onChange={(ev) => patch({ description: ev.target.value })} /></label>
        {/* 2026-12-14 — das Bild der Geschichte selbst: auf ihrer Karte (Wybór nauki, Liste) und am Anfang. */}
        <PictureField label={t('cogitaStory.handMedia.cover')} caption={false} value={e.image === undefined ? undefined : { ref: e.image, ...(e.alt === undefined ? {} : { alt: e.alt }) }}
          onChange={(p) => { const { image: _i, alt: _a, ...rest } = e; setDraft(p === undefined ? rest : { ...rest, image: p.ref, ...(p.alt === undefined ? {} : { alt: p.alt }) }); }} />
        <RefList label={t('cogitaEpisode.edit.towers')} values={e.towers} onChange={(towers) => patch({ towers })} />
        {/* 2026-12-20 — was man vorher wissen muss (leer = für jeden offen) und was die Geschichte einführt. */}
        <div data-ep-edit="needs">
          <label className="cg-ep-check"><input type="checkbox" checked={e.needs !== undefined && e.needs.length === 0}
            onChange={(ev) => { const { needs: _n, ...rest } = e; setDraft(ev.target.checked ? { ...rest, needs: [] } : rest); }} data-ep-for-all="" /> {t('cogitaEpisode.facts.forAll')}</label>
          <RefList label={t('cogitaEpisode.edit.needs')} values={e.needs ?? []} onChange={(needs) => patch({ needs })} />
        </div>
        <RefList label={t('cogitaEpisode.edit.introduces')} values={e.introduces ?? []} onChange={(introduces) => patch({ introduces })} />
        <p className="cg-muted">{t('cogitaEpisode.edit.needsHint')}</p>
        <p className="cg-muted">{t('cogitaEpisode.edit.ownerHint', { id })}</p>
      </section>

      {onFlow && e.kind !== 'story' && (
        <section className="cg-card" data-ep-edit="media">
          <h3>{t('cogitaEpisode.edit.media')}</h3>
          <p className="cg-muted">{t('cogitaEpisode.flow.longFileHint')}</p>
          <MediaSelect value={e.media ?? ''} onChange={(m) => { const { media: _m, ...rest } = e; setDraft(m === '' ? rest : { ...rest, media: m }); }} />
        </section>
      )}

      {!onFlow && e.kind !== 'story' && (
        <section className="cg-card" data-ep-edit="media">
          <h3>{t('cogitaEpisode.edit.media')}</h3>
          <div className="cg-ep-choice" role="radiogroup">
            <label><input type="radio" checked={segmented} onChange={() => { const { media: _m, ...rest } = e; setDraft(rest); }} /> {t('cogitaEpisode.edit.perSegment')}</label>
            <label><input type="radio" checked={single} onChange={() => patch({ media: e.media ?? '' })} /> {t('cogitaEpisode.edit.oneFile')}</label>
          </div>
          {single && <MediaSelect value={e.media ?? ''} onChange={(m) => patch({ media: m })} />}
          {segmented && (
            <details className="cg-ep-upload">
              <summary>{t('cogitaEpisode.edit.uploadParts')}</summary>
              <MediaUpload multiple onUploaded={(m) => setDraft((d) => (d === null ? d : { ...d, segments: [...d.segments, { id: nextId(d.segments, 's'), name: m.name, media: m.id, slides: [], links: NO_LINKS }] }))} />
            </details>
          )}
        </section>
      )}

      {!onFlow && <section className="cg-card" data-ep-edit="segments">
        <h3>{t('cogitaEpisode.edit.segments')}</h3>
        {e.segments.map((s, i) => (
          <Item key={s.id} title={`${i + 1}. ${s.name}`} sub={s.id}
            onUp={i > 0 ? () => patch({ segments: move(e.segments, i, -1) }) : undefined}
            onDown={i < e.segments.length - 1 ? () => patch({ segments: move(e.segments, i, 1) }) : undefined}
            onRemove={() => patch({ segments: e.segments.filter((x) => x.id !== s.id) })}>
            <SegmentFields segment={s} mode={single ? 'single' : segmented ? 'segments' : 'story'} groups={groups}
              onChange={(next) => patch({ segments: e.segments.map((x) => (x.id === s.id ? next : x)) })} />
          </Item>
        ))}
        <button type="button" className="wk-btn wk-btn-line is-small" onClick={() => patch({ segments: [...e.segments, { id: nextId(e.segments, 's'), name: t('cogitaEpisode.edit.newSegment', { n: e.segments.length + 1 }), slides: [], links: NO_LINKS }] })} data-ep-add-segment="">
          <Icon name="plus" />{t('cogitaEpisode.edit.addSegment')}
        </button>
      </section>}

      {!onFlow && single && (
        <section className="cg-card" data-ep-edit="markers">
          <h3>{t('cogitaEpisode.edit.markers')}</h3>
          <p className="cg-muted">{t('cogitaEpisode.edit.markersHint')}</p>
          {[...e.markers].sort((a, b) => a.at - b.at).map((m) => (
            <Item key={m.id} title={timeText(m.at)} sub={m.id} onRemove={() => patch({ markers: e.markers.filter((x) => x.id !== m.id) })}>
              <label className="wk-field"><span>{t('cogitaEpisode.edit.at')}</span><TimeInput value={m.at} onChange={(at) => patch({ markers: e.markers.map((x): Marker => (x.id === m.id ? { ...x, at: at ?? x.at } : x)) })} /></label>
              <LinksFields links={m.links} groups={groups} onChange={(links) => patch({ markers: e.markers.map((x) => (x.id === m.id ? { ...x, links } : x)) })} />
            </Item>
          ))}
          <button type="button" className="wk-btn wk-btn-line is-small" onClick={() => patch({ markers: [...e.markers, { id: nextId(e.markers, 'k'), at: e.markers.reduce((a, m) => Math.max(a, m.at), 0) + 60, links: NO_LINKS }] })} data-ep-add-marker="">
            <Icon name="plus" />{t('cogitaEpisode.edit.addMarker')}
          </button>
        </section>
      )}

      <section className="cg-card" data-ep-edit="checkpoints">
        <h3>{t('cogitaEpisode.edit.checkpoints')}</h3>
        <p className="cg-muted">{onFlow ? t('cogitaEpisode.flow.checkpointsHint') : t('cogitaEpisode.edit.checkpointsHint')}</p>
        {e.checkpoints.map((c) => {
          const update = (next: Checkpoint) => patch({ checkpoints: e.checkpoints.map((x) => (x.id === c.id ? next : x)) });
          const fallback = defaultGroups(c);
          return (
            <Item key={c.id} title={c.name ?? c.id} sub={c.id} onRemove={() => patch({ checkpoints: e.checkpoints.filter((x) => x.id !== c.id) })}>
              <label className="wk-field"><span>{t('common.name')}</span><input value={c.name ?? ''} onChange={(ev) => { const { name: _n, ...rest } = c; update(ev.target.value === '' ? rest : { ...rest, name: ev.target.value }); }} /></label>
              <Place after={c.after} at={c.at} segments={onFlow ? stepOptions : segOptions} timed={!onFlow && e.kind !== 'story'} steps={onFlow} onChange={(p) => { const { after: _a, at: _t, ...rest } = c; update({ ...rest, ...p }); }} />
              <label className="cg-ep-check"><input type="checkbox" checked={c.groups !== undefined} onChange={(ev) => { const { groups: _g, ...rest } = c; update(ev.target.checked ? { ...rest, groups: fallback } : rest); }} /> {t('cogitaEpisode.edit.ownGroups')}</label>
              {c.groups !== undefined
                ? <GroupsInput values={c.groups} groups={groups} onChange={(gs) => update({ ...c, groups: gs })} />
                : <p className="cg-muted" data-ep-default-groups={fallback.length}>{fallback.length === 0 ? t('cogitaEpisode.edit.defaultNone') : t('cogitaEpisode.edit.defaultGroups', { list: fallback.join(', ') })}</p>}
            </Item>
          );
        })}
        <button type="button" className="wk-btn wk-btn-line is-small" onClick={() => {
          const last = onFlow ? mainWay[mainWay.length - 1] : e.segments[e.segments.length - 1]?.id;
          patch({ checkpoints: [...e.checkpoints, { id: nextId(e.checkpoints, 'c'), ...(last === undefined ? {} : { after: last }) }] });
        }} data-ep-add-checkpoint="">
          <Icon name="plus" />{t('cogitaEpisode.edit.addCheckpoint')}
        </button>
      </section>

      {!onFlow && <section className="cg-card" data-ep-edit="questions">
        <h3>{t('cogitaEpisode.edit.questions')}</h3>
        <p className="cg-muted">{t('cogitaEpisode.edit.questionsHint')}</p>
        {e.questions.map((q, i) => {
          const update = (next: EpisodeQuestion) => patch({ questions: e.questions.map((x, j) => (j === i ? next : x)) });
          const qid = resolveEpisode(lib, { ...e, questions: [q] }).questions[0]!.question;
          const card = [...(set?.context ?? []), ...(set?.cards ?? [])].find((c) => c.entity === qid);
          const scope = card === undefined ? 'missing' : card.scope === undefined ? 'base' : card.owner === id ? 'own' : 'other';
          return (
            <Item key={`${i}:${q.question}`} title={card?.label ?? (lib.entity(qid) === undefined ? q.question : lib.label(lib.entity(qid)!))} sub={t(`cogitaEpisode.edit.scope.${scope}`)}
              onRemove={() => patch({ questions: e.questions.filter((_, j) => j !== i) })}>
              <Place after={q.after} at={q.at} segments={segOptions} timed={e.kind !== 'story'} onChange={(p) => update({ question: q.question, ...p })} />
            </Item>
          );
        })}
        <div className="wk-field"><span>{t('cogitaEpisode.edit.addQuestion')}</span>
          <EntityPicker lib={lib} kinds={['question']} value={null} onPick={(q) => { if (q !== null) patch({ questions: [...e.questions, { question: q, ...(e.segments.length > 0 ? { after: e.segments[e.segments.length - 1]!.id } : {}) }] }); }} />
        </div>
      </section>}

      <details className="cg-card" data-ep-edit="json" open={json !== null} onToggle={(ev) => { if ((ev.target as HTMLDetailsElement).open && json === null) setJson(JSON.stringify(episodeJson(e), null, 2)); }}>
        <summary>{t('cogitaEpisode.edit.json')}</summary>
        {json !== null && (
          <>
            <textarea className="cg-ep-json" rows={14} spellCheck={false} value={json} onChange={(ev) => setJson(ev.target.value)} data-ep-json="" />
            <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line is-small" onClick={applyJson}>{t('cogitaEpisode.edit.applyJson')}</button></div>
          </>
        )}
      </details>

      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={busy} onClick={() => void save()} data-ep-save="">{t('common.save')}</button>
        <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={onClose}>{t('common.cancel')}</button>
        <button type="button" className="wk-link-btn wk-danger-link" disabled={busy} onClick={remove}>{t('common.delete')}</button>
      </div>
      {failed !== null && <p className="wk-error">{failed}</p>}
    </div>
  );
}

/* -- Bausteine ------------------------------------------------------------------------------------------------------------- */

function Item({ title, sub, children, onUp, onDown, onRemove }: { title: string; sub?: string; children: ReactNode; onUp?: (() => void) | undefined; onDown?: (() => void) | undefined; onRemove: () => void }) {
  const t = useT();
  return (
    <details className="cg-ep-item-edit">
      <summary><strong>{title}</strong>{sub !== undefined && <span className="cg-muted"> · {sub}</span>}</summary>
      <div className="cg">
        {children}
        <div className="wk-actions">
          {onUp !== undefined && <button type="button" className="wk-btn wk-btn-line is-small" onClick={onUp} aria-label={t('cogitaEpisode.edit.up')}><Icon name="up" /></button>}
          {onDown !== undefined && <button type="button" className="wk-btn wk-btn-line is-small" onClick={onDown} aria-label={t('cogitaEpisode.edit.down')}><Icon name="down" /></button>}
          <button type="button" className="wk-link-btn wk-danger-link" onClick={onRemove}>{t('common.remove')}</button>
        </div>
      </div>
    </details>
  );
}

function SegmentFields({ segment: s, mode, groups, onChange }: { segment: Segment; mode: 'single' | 'segments' | 'story'; groups: readonly string[]; onChange: (s: Segment) => void }) {
  const t = useT();
  const time = (key: 'from' | 'to', v: number | null) => { const { [key]: _x, ...rest } = s; onChange(v === null ? rest : { ...rest, [key]: v }); };
  return (
    <>
      <label className="wk-field"><span>{t('common.name')}</span><input value={s.name} onChange={(ev) => onChange({ ...s, name: ev.target.value })} /></label>
      {mode === 'segments' && <div className="wk-field"><span>{t('cogitaEpisode.edit.segmentMedia')}</span><MediaSelect value={s.media ?? ''} onChange={(m) => { const { media: _m, ...rest } = s; onChange(m === '' ? rest : { ...rest, media: m }); }} /></div>}
      {mode === 'single' && (
        <div className="cg-ep-times">
          <label className="wk-field"><span>{t('common.from')}</span><TimeInput value={s.from ?? null} onChange={(v) => time('from', v)} /></label>
          <label className="wk-field"><span>{t('common.to')}</span><TimeInput value={s.to ?? null} onChange={(v) => time('to', v)} /></label>
        </div>
      )}
      <label className="wk-field"><span>{t('cogitaEpisode.edit.text')}</span><textarea rows={4} value={s.text ?? ''} onChange={(ev) => { const { text: _x, ...rest } = s; onChange(ev.target.value === '' ? rest : { ...rest, text: ev.target.value }); }} /></label>
      <RefList label={t('cogitaEpisode.edit.slidesShown')} values={s.slides} onChange={(slides) => onChange({ ...s, slides })} />
      <LinksFields links={s.links} groups={groups} onChange={(links) => onChange({ ...s, links })} />
    </>
  );
}

/** Worauf ein Segment oder eine Marke verweist: Türme, Gruppen, Folien der Basis. */
function LinksFields({ links, groups, onChange }: { links: Links; groups: readonly string[]; onChange: (l: Links) => void }) {
  const t = useT();
  return (
    <fieldset className="cg-ep-links">
      <legend>{t('cogitaEpisode.edit.links')}</legend>
      <RefList label={t('cogitaEpisode.edit.towers')} values={links.towers} onChange={(towers) => onChange({ ...links, towers })} />
      <div className="wk-field"><span>{t('cogitaEpisode.edit.groups')}</span><GroupsInput values={links.groups} groups={groups} onChange={(gs) => onChange({ ...links, groups: gs })} /></div>
      <RefList label={t('cogitaEpisode.edit.baseSlides')} values={links.slides} onChange={(slides) => onChange({ ...links, slides })} />
    </fieldset>
  );
}

/** Eine Liste von Einträgen (Kennung oder `@name`) — gewählt mit `EntityPicker`. */
function RefList({ label, values, onChange, kinds }: { label: string; values: readonly string[]; onChange: (v: string[]) => void; kinds?: readonly string[] }) {
  const t = useT();
  const { lib } = useCtx();
  return (
    <div className="wk-field cg-ep-reflist">
      <span>{label}</span>
      <ul className="cg-ep-chips">
        {values.map((v) => {
          const e = lib.entity(v) ?? lib.byImportRef(v.replace(/^@/, ''), 'entity');
          const name = e === undefined ? v : lib.entity(e.id) === undefined ? v : lib.label(lib.entity(e.id)!);
          return (
            <li key={v} className={e === undefined ? 'is-missing' : undefined}>
              {name}
              <button type="button" className="wk-link-btn" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={t('common.remove')}><Icon name="x" /></button>
            </li>
          );
        })}
      </ul>
      <EntityPicker lib={lib} {...(kinds === undefined ? {} : { kinds })} value={null} onPick={(id) => { if (id !== null && !values.includes(id)) onChange([...values, id]); }} placeholder={t('common.add')} />
    </div>
  );
}

/** Gruppen als Text, durch Kommas getrennt, mit den Gruppen der Baza zur Auswahl. */
function GroupsInput({ values, groups, onChange }: { values: readonly string[]; groups: readonly string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(values.join(', '));
  const listId = useMemo(() => `cg-ep-groups-${Math.random().toString(36).slice(2, 8)}`, []);
  const commit = (s: string) => onChange([...new Set(s.split(',').map((x) => bareGroup(x.trim())).filter((x) => x !== ''))]);
  return (
    <>
      <input value={text} list={listId} onChange={(ev) => setText(ev.target.value)} onBlur={() => commit(text)} data-ep-groups="" />
      <datalist id={listId}>{groups.map((g) => <option key={g} value={values.length === 0 ? g : `${values.join(', ')}, ${g}`} />)}</datalist>
    </>
  );
}

/** Eine Zeit als „m:ss" / „h:mm:ss" (oder Sekunden); leer = keine. */
function TimeInput({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const t = useT();
  const [text, setText] = useState(value === null ? '' : timeText(value));
  const parsed = text.trim() === '' ? null : readTime(text);
  const bad = text.trim() !== '' && parsed === null;
  return (
    <input value={text} inputMode="numeric" placeholder="0:00" aria-invalid={bad} title={bad ? t('cogitaEpisode.edit.badTime') : undefined}
      onChange={(ev) => setText(ev.target.value)} onBlur={() => { if (!bad) onChange(parsed); }} className="cg-ep-time" />
  );
}

/** Wo ein Haltepunkt oder eine Frage steht: nach einem Segment — oder an einem Zeitpunkt. */
function Place({ after, at, segments, timed, steps = false, onChange }: { after?: string | undefined; at?: number | undefined; segments: readonly { id: string; name: string }[]; timed: boolean; steps?: boolean; onChange: (p: { after?: string; at?: number }) => void }) {
  const t = useT();
  const byTime = timed && at !== undefined && after === undefined;
  return (
    <div className="cg-ep-place">
      <label className="wk-field"><span>{t('cogitaEpisode.edit.place')}</span>
        <select value={byTime ? '@time' : after ?? ''} onChange={(ev) => onChange(ev.target.value === '@time' ? { at: at ?? 0 } : ev.target.value === '' ? {} : { after: ev.target.value })}>
          <option value="">{t('cogitaEpisode.edit.atEnd')}</option>
          {segments.map((s) => <option key={s.id} value={s.id}>{steps ? t('cogitaEpisode.flow.afterStep', { name: s.name }) : t('cogitaEpisode.edit.afterSegment', { name: s.name })}</option>)}
          {timed && <option value="@time">{t('cogitaEpisode.edit.atTime')}</option>}
        </select>
      </label>
      {byTime && <label className="wk-field"><span>{t('cogitaEpisode.edit.at')}</span><TimeInput value={at ?? 0} onChange={(v) => onChange({ at: v ?? 0 })} /></label>}
    </div>
  );
}

/** Ein Medium der Baza wählen — oder eine Datei hochladen (`MediaUpload`: versiegelt in Stücken, die Dauer im Browser gemessen). */
function MediaSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const t = useT();
  const { lib } = useCtx();
  const all = useMemo(() => [...mediaOf(lib).values()], [lib, lib.revision]); // eslint-disable-line react-hooks/exhaustive-deps
  const chosen = all.find((m) => m.id === value || m.ref === value.replace(/^@/, ''));
  return (
    <div className="cg-ep-media">
      <select value={chosen?.id ?? value} onChange={(ev) => onChange(ev.target.value)} data-ep-media="">
        <option value="">{t('cogitaEpisode.edit.noMedia')}</option>
        {value !== '' && chosen === undefined && <option value={value}>{value}</option>}
        {all.map((m) => <option key={m.id} value={m.id}>{m.name}{m.duration === null ? '' : ` · ${timeText(m.duration)}`}{m.file === undefined ? ` · ${t('cogitaEpisode.edit.notUploaded')}` : ''}</option>)}
      </select>
      <details className="cg-ep-upload">
        <summary>{t('cogitaEpisode.edit.upload')}</summary>
        <MediaUpload onUploaded={(m) => onChange(m.id)} />
      </details>
    </div>
  );
}
