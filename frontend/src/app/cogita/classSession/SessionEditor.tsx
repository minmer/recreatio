/**
 * 2026-12-11 — ZAJĘCIA BEARBEITEN (documentation/cogita-layers/DESIGN.md §2.5): Name, Klasse, Punkte der Reihe nach — Folien,
 * ein Ablaufstück (von/bis), ein Odcinek-Stück (von/bis Segment), eine Arkusz-Phase, eine Frage —, je mit eigenen Türmen, Gruppen
 * und einer Notiz für die Leiterin. Was ein Punkt mitbringt, steht darunter (abgeleitet, nie gespeichert). Gespeichert wird die
 * Gestalt aus `layers.ts` (`classSessionJson`); `_ref` und `_authored` bleiben (`saveDoc` behält, was mit `_` beginnt).
 * Fragen nur für diese Zajęcia: im Editor der Fragen `scope` = class und `owner` = die Kennung dieser Zajęcia (unten gezeigt).
 */

import { useMemo, useState } from 'react';
import { useT } from '../../core/i18n';
import { ask } from '../../ui/dialogs';
import { Loading } from '../../ui/Loading';
import { classSessionJson, readEpisode, readWorksheet, type ClassSession, type Links, type SessionItem } from '../layers/layers';
import { useLeadAreas } from '../lesson/MapClassTools';
import { isSlideEntity } from '../slideLib';
import type { CogitaLibrary } from '../store';
import { useCtx } from '../ui';
import { useSessionWorld } from './Presenter';
import { blankItem, ITEM_KINDS, itemComplete, itemLinks, moveItem, newItemId, type ItemKind, type SessionWorld } from './sessionModel';
import './classSession.css';

export interface SessionEditorProps {
  /** Die Zajęcia (fehlt: neue). */
  readonly session: ClassSession | null;
  readonly onSaved: (id: string) => void;
  readonly onClose: () => void;
  readonly onDeleted: () => void;
}

/** Höchstens so viele Vorschläge in einer Liste (grosse Bazy). */
const SUGGEST_MAX = 400;

export function SessionEditor({ session, onSaved, onClose, onDeleted }: SessionEditorProps) {
  const t = useT();
  const { lib, me, writes } = useCtx();
  const empty: ClassSession = { id: session?.id ?? '', name: '', items: [] };
  const [draft, setDraft] = useState<ClassSession>(session ?? empty);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [addKind, setAddKind] = useState<ItemKind>('slides');
  const world = useSessionWorld(lib, draft);
  const areas = useLeadAreas(lib, me);
  const incomplete = draft.items.filter((i) => !itemComplete(i)).length;
  const setItem = (index: number, next: SessionItem) => setDraft((d) => ({ ...d, items: d.items.map((x, i) => (i === index ? next : x)) }));

  const save = async () => {
    setBusy(true);
    setFailed(null);
    try {
      const clean: ClassSession = { ...draft, name: draft.name.trim() || t('cogitaClassSession.editor.untitled'), items: draft.items.filter(itemComplete) };
      const saved = await lib.saveDoc('classsession', classSessionJson(clean), session?.id);
      onSaved(saved.id);
    } catch (e) {
      setFailed(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  const remove = () => {
    if (session === null) return;
    void ask({ title: t('cogitaClassSession.editor.deleteAsk', { name: session.name }), body: t('cogitaClassSession.editor.deleteSays'), confirm: t('common.delete'), danger: true })
      .then(async (yes) => { if (!yes) return; await lib.remove(session.id); onDeleted(); })
      .catch((e: unknown) => setFailed(e instanceof Error ? e.message : String(e)));
  };

  if (!writes) return <p className="wk-empty">{t('cogitaClassSession.editor.readOnly')}</p>;
  if (world === undefined) return <Loading />;
  return (
    <div className="cg-cs-editor" data-cs-editor={session?.id ?? 'new'}>
      <header className="cg-cs-head">
        <button type="button" className="wk-link-btn" onClick={onClose}>{t('cogitaClassSession.back')}</button>
        <strong className="cg-cs-title">{session === null ? t('cogitaClassSession.editor.newTitle') : t('cogitaClassSession.editor.title')}</strong>
      </header>
      <label className="wk-field">
        <span>{t('cogitaClassSession.editor.name')}</span>
        <input value={draft.name} onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))} data-cs-name="" />
      </label>
      <label className="wk-field">
        <span>{t('cogitaClassSession.editor.forClass')}</span>
        <select value={draft.forClass ?? ''} onChange={(e) => setDraft((d) => { const { forClass: _drop, ...rest } = d; return e.target.value === '' ? rest : { ...rest, forClass: e.target.value }; })} data-cs-for-class="">
          <option value="">{t('cogitaClassSession.editor.classAtStart')}</option>
          {(areas ?? []).map((a) => <option key={a.areaId} value={a.areaId}>{a.name}</option>)}
          {draft.forClass !== undefined && !(areas ?? []).some((a) => a.areaId === draft.forClass) && <option value={draft.forClass}>{draft.forClass}</option>}
        </select>
      </label>
      {session !== null && <p className="cg-muted" data-cs-owner-id={session.id}>{t('cogitaClassSession.editor.ownerHint', { id: session.id })}</p>}

      <Suggestions lib={lib} owner={session?.id ?? ''} />
      <ol className="cg-cs-items">
        {draft.items.map((it, i) => (
          <li key={it.id} className="cg-card cg-cs-item" data-cs-edit-item={it.id} data-cs-edit-kind={it.kind}>
            <div className="cg-cs-item-head">
              <strong>{i + 1}. {t(`cogitaClassSession.kind.${it.kind}`)}</strong>
              <span className="cg-cs-tools">
                <button type="button" className="wk-link-btn" disabled={i === 0} onClick={() => setDraft((d) => ({ ...d, items: moveItem(d.items, i, -1) }))} aria-label={t('cogitaClassSession.editor.up')}>↑</button>
                <button type="button" className="wk-link-btn" disabled={i === draft.items.length - 1} onClick={() => setDraft((d) => ({ ...d, items: moveItem(d.items, i, 1) }))} aria-label={t('cogitaClassSession.editor.down')}>↓</button>
                <button type="button" className="wk-link-btn" onClick={() => setDraft((d) => ({ ...d, items: d.items.filter((_x, k) => k !== i) }))}>{t('cogitaClassSession.editor.removeItem')}</button>
              </span>
            </div>
            <ItemFields lib={lib} world={world} item={it} onChange={(next) => setItem(i, next)} />
            {world !== null && <Derived lib={lib} links={itemLinks(it, world)} />}
          </li>
        ))}
      </ol>
      {draft.items.length === 0 && <p className="wk-empty">{t('cogitaClassSession.editor.noItems')}</p>}
      <div className="wk-actions">
        <select value={addKind} onChange={(e) => setAddKind(e.target.value as ItemKind)} aria-label={t('cogitaClassSession.editor.addKind')} data-cs-add-kind="">
          {ITEM_KINDS.map((k) => <option key={k} value={k}>{t(`cogitaClassSession.kind.${k}`)}</option>)}
        </select>
        <button type="button" className="wk-btn wk-btn-line" onClick={() => setDraft((d) => ({ ...d, items: [...d.items, blankItem(addKind, newItemId(d.items))] }))} data-cs-add="">{t('cogitaClassSession.editor.add')}</button>
      </div>
      {incomplete > 0 && <p className="cg-muted">{t('cogitaClassSession.editor.incomplete', { count: incomplete })}</p>}
      {failed !== null && <p className="wk-error">{failed}</p>}
      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={busy} onClick={() => void save()} data-cs-save="">{t('common.save')}</button>
        <button type="button" className="wk-btn wk-btn-line" onClick={onClose}>{t('common.cancel')}</button>
        {session !== null && <button type="button" className="wk-btn wk-btn-line wk-btn-danger" disabled={busy} onClick={remove} data-cs-delete="">{t('common.delete')}</button>}
      </div>
    </div>
  );
}

/* -- Vorschläge (eine Liste je Art, einmal für den ganzen Editor) ------------------------------------------------------------ */

const LIST = { slides: 'cg-cs-slides', questions: 'cg-cs-questions', towers: 'cg-cs-towers', groups: 'cg-cs-groups' } as const;

function Suggestions({ lib, owner }: { lib: CogitaLibrary; owner: string }) {
  const lists = useMemo(() => {
    const all = lib.entities();
    const slides = all.filter((e) => isSlideEntity(lib, e.id)).slice(0, SUGGEST_MAX);
    const qs = all.filter((e) => e.kinds.includes('question'));
    const rank = (d: Readonly<Record<string, unknown>>) => (d.scope === 'class' && d.owner === owner ? 0 : d.use === 'lesson' ? 1 : d.scope === undefined || d.scope === 'base' ? 2 : 3);
    const questions = qs.filter((e) => rank(e.data) < 3).sort((a, b) => rank(a.data) - rank(b.data)).slice(0, SUGGEST_MAX);
    const units = new Set(lib.docs('flow').map((d) => (typeof d.data.unit === 'string' ? d.data.unit : '')).filter((u) => u !== ''));
    const towers = [...units].map((u) => (u.startsWith('@') ? lib.byImportRef(u.slice(1))?.id ?? u : u)).flatMap((id) => { const e = lib.entity(id); return e === undefined ? [] : [e]; });
    const groups = [...new Set(qs.map((e) => (typeof e.data.group === 'string' ? e.data.group.trim() : '')).filter((g) => g !== ''))].slice(0, SUGGEST_MAX);
    return { slides, questions, towers, groups };
  }, [lib, lib.revision, owner]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <datalist id={LIST.slides}>{lists.slides.map((e) => <option key={e.id} value={e.id} label={lib.label(e)} />)}</datalist>
      <datalist id={LIST.questions}>{lists.questions.map((e) => <option key={e.id} value={e.id} label={lib.label(e)} />)}</datalist>
      <datalist id={LIST.towers}>{lists.towers.map((e) => <option key={e.id} value={e.id} label={lib.label(e)} />)}</datalist>
      <datalist id={LIST.groups}>{lists.groups.map((g) => <option key={g} value={g} />)}</datalist>
    </>
  );
}

/* -- Die Felder eines Punktes --------------------------------------------------------------------------------------------- */

function ItemFields({ lib, world, item, onChange }: { lib: CogitaLibrary; world: SessionWorld | null; item: SessionItem; onChange: (next: SessionItem) => void }) {
  const t = useT();
  const nameOf = (id: string) => { const e = world?.entity(id) ?? null; const ent = e === null ? undefined : lib.entity(e); return ent === undefined ? id : lib.label(ent); };
  const own = (
    <>
      <RefList label={t('cogitaClassSession.editor.towers')} list={LIST.towers} values={item.links.towers} nameOf={nameOf}
        onChange={(towers) => onChange({ ...item, links: { ...item.links, towers } })} />
      <RefList label={t('cogitaClassSession.editor.groups')} list={LIST.groups} values={item.links.groups} nameOf={(g) => g}
        onChange={(groups) => onChange({ ...item, links: { ...item.links, groups } })} />
      <label className="wk-field">
        <span>{t('cogitaClassSession.editor.note')}</span>
        <textarea rows={2} value={item.note ?? ''} onChange={(e) => { const { note: _drop, ...rest } = item; onChange(e.target.value === '' ? rest as SessionItem : { ...item, note: e.target.value }); }} />
      </label>
    </>
  );
  const docSelect = (kind: 'flow' | 'episode' | 'worksheet', value: string, set: (v: string) => void) => (
    <label className="wk-field">
      <span>{t(`cogitaClassSession.kind.${kind}`)}</span>
      <select value={value} onChange={(e) => set(e.target.value)} data-cs-target="">
        <option value="">{t('cogitaClassSession.editor.choose')}</option>
        {lib.docs(kind).map((d) => <option key={d.id} value={d.id}>{typeof d.data.name === 'string' && d.data.name !== '' ? d.data.name : d.id}</option>)}
        {value !== '' && !lib.docs(kind).some((d) => d.id === value) && <option value={value}>{value}</option>}
      </select>
    </label>
  );
  const range = (opts: readonly { id: string; name: string }[], from: string | undefined, to: string | undefined, set: (from?: string, to?: string) => void) => (
    <div className="cg-cs-range">
      {(['from', 'to'] as const).map((end) => (
        <label key={end} className="wk-field">
          <span>{t(`cogitaClassSession.editor.${end}`)}</span>
          <select value={(end === 'from' ? from : to) ?? ''} onChange={(e) => { const v = e.target.value === '' ? undefined : e.target.value; if (end === 'from') set(v, to); else set(from, v); }}>
            <option value="">{end === 'from' ? t('cogitaClassSession.editor.fromStart') : t('cogitaClassSession.editor.toEnd')}</option>
            {opts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </select>
        </label>
      ))}
    </div>
  );
  const withRange = <T extends SessionItem & { from?: string; to?: string }>(x: T, from?: string, to?: string): SessionItem => {
    const { from: _f, to: _t, ...rest } = x;
    return { ...rest, ...(from === undefined ? {} : { from }), ...(to === undefined ? {} : { to }) } as unknown as SessionItem;
  };
  switch (item.kind) {
    case 'slides':
      return <><RefList label={t('cogitaClassSession.kind.slides')} list={LIST.slides} values={item.slides} nameOf={nameOf} onChange={(slides) => onChange({ ...item, slides })} />{own}</>;
    case 'flow': {
      const f = world?.flow(item.flow) ?? null;
      const steps = (f?.steps ?? []).map((s) => ({ id: s.id, name: `${s.id} · ${nameOf(s.of)}` }));
      return <>{docSelect('flow', item.flow, (flow) => onChange(withRange({ ...item, flow })))}{f !== null && range(steps, item.from, item.to, (a, b) => onChange(withRange(item, a, b)))}{own}</>;
    }
    case 'episode': {
      const d = lib.docs('episode').find((x) => x.id === item.episode);
      const segs = d === undefined ? [] : readEpisode(d.id, d.data).segments.map((s) => ({ id: s.id, name: s.name }));
      return <>{docSelect('episode', item.episode, (episode) => onChange(withRange({ ...item, episode })))}{d !== undefined && range(segs, item.from, item.to, (a, b) => onChange(withRange(item, a, b)))}{own}</>;
    }
    case 'worksheet': {
      const d = lib.docs('worksheet').find((x) => x.id === item.worksheet);
      const phases = d === undefined ? [] : readWorksheet(d.id, d.data).phases;
      return (
        <>
          {docSelect('worksheet', item.worksheet, (worksheet) => { const { phase: _p, ...rest } = item; onChange({ ...rest, worksheet }); })}
          {d !== undefined && (
            <label className="wk-field">
              <span>{t('cogitaClassSession.editor.phase')}</span>
              <select value={item.phase ?? ''} onChange={(e) => { const { phase: _p, ...rest } = item; onChange(e.target.value === '' ? rest : { ...rest, phase: e.target.value }); }}>
                <option value="">{t('cogitaClassSession.editor.allPhases')}</option>
                {phases.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          )}
          {own}
        </>
      );
    }
    case 'question':
      return (
        <>
          <label className="wk-field">
            <span>{t('cogitaClassSession.kind.question')}</span>
            <input list={LIST.questions} value={item.question} onChange={(e) => onChange({ ...item, question: e.target.value.trim() })} data-cs-target="" />
          </label>
          {item.question !== '' && <p className="cg-muted">{nameOf(item.question)}</p>}
          {own}
        </>
      );
  }
}

/** Eine Liste von Verweisen: Kacheln zum Entfernen, ein Feld mit Vorschlägen zum Hinzufügen. */
function RefList({ label, list, values, nameOf, onChange }: { label: string; list: string; values: readonly string[]; nameOf: (v: string) => string; onChange: (next: string[]) => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const add = () => { const v = text.trim(); if (v !== '' && !values.includes(v)) onChange([...values, v]); setText(''); };
  return (
    <div className="wk-field cg-cs-reflist">
      <span>{label}</span>
      <div className="cg-cs-chips">
        {values.map((v, i) => (
          <span key={v} className="cg-cs-chip">
            {nameOf(v)}
            <button type="button" className="wk-link-btn" onClick={() => onChange(values.filter((_x, k) => k !== i))} aria-label={t('cogitaClassSession.editor.removeRef', { name: nameOf(v) })}>×</button>
          </span>
        ))}
        <input list={list} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} aria-label={label} />
        <button type="button" className="wk-btn wk-btn-line" disabled={text.trim() === ''} onClick={add}>{t('cogitaClassSession.editor.addRef')}</button>
      </div>
    </div>
  );
}

/** Was der Punkt mitbringt (Türme, Gruppen) — abgeleitet, nie gespeichert. */
function Derived({ lib, links }: { lib: CogitaLibrary; links: Links }) {
  const t = useT();
  if (links.towers.length === 0 && links.groups.length === 0) return <p className="cg-muted" data-cs-derived="none">{t('cogitaClassSession.editor.noLinks')}</p>;
  const name = (id: string) => { const e = lib.entity(id); return e === undefined ? id : lib.label(e); };
  return (
    <p className="cg-muted" data-cs-derived="">
      {t('cogitaClassSession.editor.links', { towers: links.towers.map(name).join(', ') || '—', groups: links.groups.join(', ') || '—' })}
    </p>
  );
}
