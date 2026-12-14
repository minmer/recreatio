/**
 * 2026-12-13 — DIE KLEINEN FELDER DES ARBEITSRAUM-EDITORS (documentation/cogita-workspaces/DESIGN.md §8 P2): Kennung (Umbenennen mit
 * Prüfung), Einträge der Baza (`EntityPicker` wie in den anderen Editoren), Dokumente (Abläufe, Medien, Grafiken), Gruppen, eine Frage
 * des Raums, "needs" als Chips, eine Stelle der Bibliothek, Listen als Zeilen, die Probleme der Prüfung in Worten.
 */

import { createContext, useContext, useMemo, useState } from 'react';
import { useT, type T } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import type { CogitaLibrary } from '../../store';
import { EntityPicker, useCtx } from '../../ui';
import type { DocKind } from '../../kinds';
import { DELIVERABLE, readWorkspace, tasksOf, type PassageRef, type Picture, type Workspace } from '../../workspace/workspace';
import { resolveNeed, type LockReason, type WorkspaceProblem } from '../../workspace/workspaceGraph';
import type { CardLookup } from '../worksheetModel';
import { promptOf } from '../worksheetModel';
import { cleanId, idVerdict, type IdKind } from './editModel';
import { MediaUpload } from '../../media/MediaUpload';

/* -- Was alle Felder brauchen ------------------------------------------------------------------------------------------- */

export interface EditCtxValue {
  /** Die Karten des Raums und der Baza (`null`: noch nicht geladen). */
  readonly look: CardLookup | null;
  /** Die `datalist` der eigenen Fragen des Raums. */
  readonly listId: string;
  /** Die Gruppen der Baza (zur Auswahl). */
  readonly groups: readonly string[];
  /** Der gespeicherte Raum (`null`: noch nicht gespeichert — dann gibt es keine eigenen Fragen). */
  readonly owner: string | null;
  readonly busy: boolean;
  /** Legt eine gebundene Frage an (`questionDataFor`) und gibt ihre Kennung; `null`: nicht gelungen (die Meldung steht oben). */
  readonly makeQuestion: (data: Record<string, unknown>) => Promise<string | null>;
}

export const EditCtx = createContext<EditCtxValue | null>(null);
export const useEdit = (): EditCtxValue => {
  const v = useContext(EditCtx);
  if (v === null) throw new Error('EditCtx'); // i18n-ignore
  return v;
};

/* -- Namen -------------------------------------------------------------------------------------------------------------- */

/** Wie eine Stelle des Raums heisst (Aufgabe, Befund, Material, Methode, das Ergebnis). */
export function placeName(t: T, w: Workspace, id: string): string {
  if (id === DELIVERABLE) return w.deliverable?.title || t('cogitaWorkspaceEditor.deliverable.heading');
  if (id === '') return t('cogitaWorkspaceEditor.problems.whole');
  const k = tasksOf(w).find((x) => x.id === id);
  if (k !== undefined) return k.title || id;
  return w.findings.find((x) => x.id === id)?.name ?? w.resources.find((x) => x.id === id)?.name ?? w.methods.find((x) => x.id === id)?.name ?? id;
}

/**
 * Ein Problem der Prüfung in Worten — 2026-12-13 (P7-1): dieselben Texte wie die Prüfungen (`worldChecks.workspace.<code>`, gefüllt
 * wie in `layers/layerChecks.ts`), die Kennungen aber mit ihren Namen.
 */
export function problemText(t: T, w: Workspace, p: WorkspaceProblem): string {
  const quoted = (name: string) => t('worldChecks.quoted', { name });
  const doc = quoted(w.name || t('cogitaWorkspaceEditor.problems.whole'));
  const at = (id: string): string => {
    if (id === '') return t('worldChecks.workspace.at.brief');
    if (id === DELIVERABLE) return t('worldChecks.workspace.at.deliverable');
    const k = tasksOf(w).find((x) => x.id === id);
    if (k !== undefined) return t('worldChecks.workspace.at.task', { name: quoted(k.title || k.id) });
    const f = w.findings.find((x) => x.id === id);
    if (f !== undefined) return t('worldChecks.workspace.at.finding', { name: quoted(f.name || f.id) });
    const r = w.resources.find((x) => x.id === id);
    if (r !== undefined) return t('worldChecks.workspace.at.resource', { name: quoted(r.name || r.id) });
    const m = w.methods.find((x) => x.id === id);
    if (m !== undefined) return t('worldChecks.workspace.at.method', { name: quoted(m.name || m.id) });
    return quoted(id);
  };
  /* Die Codes des Lernwegs nennen Namen (keine Kennungen des Raums). */
  const named = p.code.startsWith('workspace.teach');
  let list = p.code === 'workspace.cycle' || p.code === 'workspace.fromCycle' ? p.ids.map((id) => placeName(t, w, id)).join(' → ') : p.code === 'workspace.criteriaImpossible' ? p.ids.join('')
    : named ? p.ids.map((id) => quoted(id)).join(', ') : p.ids.map((id) => quoted(placeName(t, w, id))).join(', ');
  if (p.code === 'workspace.passageInvalid') {
    list = p.ids.length === 0 ? t('worldChecks.workspace.passage.noWork', { where: at(p.at) }) : t('worldChecks.workspace.passage.notWork', { where: at(p.at), name: quoted(p.ids[0] ?? '') });
  }
  const type = w.findings.find((f) => f.id === p.at)?.type ?? '';
  const key = (p.code === 'workspace.findingNoTask' || p.code === 'workspace.teachNothing') && p.ids.length === 0 ? 'messageNone' : 'message';
  return t(`worldChecks.${p.code}.${key}`, { doc, at: at(p.at), list, type });
}

/** Ein Grund, warum eine Aufgabe (noch) zu ist. */
export function reasonText(t: T, w: Workspace, r: LockReason): string {
  if (r.kind === 'task') return t('cogitaWorkspaceEditor.reason.task', { name: placeName(t, w, r.id) });
  if (r.kind === 'finding') return t('cogitaWorkspaceEditor.reason.finding', { name: placeName(t, w, r.id), task: placeName(t, w, r.task) });
  return t('cogitaWorkspaceEditor.reason.resource', { name: placeName(t, w, r.id) });
}

/** Die Probleme an einer Stelle — als Liste unter ihren Feldern. */
export function ProblemList({ ws, problems }: { ws: Workspace; problems: readonly WorkspaceProblem[] }) {
  const t = useT();
  if (problems.length === 0) return null;
  return (
    <ul className="wse-problems" data-wse-problems={problems.length}>
      {problems.map((p, i) => (
        <li key={i} className={`wse-problem is-${p.level}`} data-wse-problem={p.code}>
          <span className="wse-level">{t(`cogitaWorkspaceEditor.level.${p.level}`)}</span> {problemText(t, ws, p)}
        </li>
      ))}
    </ul>
  );
}

/* -- Kennung ------------------------------------------------------------------------------------------------------------ */

/** Die Kennung eines Stücks — geändert wird beim Verlassen des Feldes, und nur, wenn sie frei und erlaubt ist (sonst zurück). */
export function IdField({ ws, kind, id, onRename }: { ws: Workspace; kind: IdKind; id: string; onRename: (to: string) => void }) {
  const t = useT();
  const [text, setText] = useState(id);
  const [shown, setShown] = useState(id);
  if (shown !== id) { setShown(id); setText(id); }
  const verdict = idVerdict(ws, id, cleanId(text) === '' ? text : cleanId(text));
  const bad = verdict === 'empty' || verdict === 'reserved' || verdict === 'taken';
  return (
    <label className="wk-field wse-id">
      <span>{t('cogitaWorkspaceEditor.id')}</span>
      <input value={text} spellCheck={false} aria-invalid={bad || undefined} data-wse-id={kind}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => { if (verdict === 'ok') onRename(cleanId(text)); else setText(id); }} />
      {bad && <small className="wse-bad">{t(`cogitaWorkspaceEditor.idSays.${verdict}`)}</small>}
    </label>
  );
}

/* -- Einträge und Dokumente der Baza ------------------------------------------------------------------------------------ */

function entityName(lib: CogitaLibrary, v: string): string | null {
  const e = lib.entity(v) ?? lib.byImportRef(v.replace(/^@/, ''), 'entity');
  const entity = e === undefined ? undefined : lib.entity(e.id);
  return entity === undefined ? null : lib.label(entity);
}

/** Eine Liste von Einträgen (Kennung oder `@name`), gewählt mit `EntityPicker`. */
export function RefList({ label, values, onChange, kinds, refs = false }: { label: string; values: readonly string[]; onChange: (v: string[]) => void; kinds?: readonly string[]; refs?: boolean }) {
  const t = useT();
  const { lib } = useCtx();
  return (
    <div className="wk-field wse-reflist">
      <span>{label}</span>
      {values.length > 0 && (
        <ul className="wse-chips">
          {values.map((v) => {
            const name = entityName(lib, v);
            return (
              <li key={v} className={name === null ? 'is-missing' : undefined} title={v}>
                {name ?? v}
                <button type="button" className="wk-link-btn" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={t('common.remove')}><Icon name="x" /></button>
              </li>
            );
          })}
        </ul>
      )}
      <EntityPicker lib={lib} {...(kinds === undefined ? {} : { kinds })} refs={refs} value={null} placeholder={t('common.add')}
        onPick={(id) => { if (id !== null && !values.includes(id)) onChange([...values, id]); }} />
    </div>
  );
}

const docName = (d: { readonly id: string; readonly data: Readonly<Record<string, unknown>> }): string =>
  typeof d.data.name === 'string' && d.data.name !== '' ? d.data.name : typeof d.data.title === 'string' && d.data.title !== '' ? d.data.title : d.id;

/** Die Dokumente einer Art zur Wahl (Wert: Kennung; ein `@name` aus einem Import bleibt erkennbar). */
function useDocs(kind: DocKind): { value: string; label: string; ref?: string }[] {
  const { lib } = useCtx();
  return useMemo(() => lib.docs(kind).map((d) => ({ value: d.id, label: docName(d), ...(typeof d.data._ref === 'string' ? { ref: `@${d.data._ref}` } : {}) })), [lib, lib.revision, kind]); // eslint-disable-line react-hooks/exhaustive-deps
}
const docMatch = <D extends { readonly value: string; readonly ref?: string },>(docs: readonly D[], v: string): D | undefined => docs.find((d) => d.value === v || (d.ref !== undefined && d.ref.toLowerCase() === v.toLowerCase()));

/** EIN Dokument (ein Medium, eine Grafik, ein Ablauf). */
export function DocPick({ kind, label, value, onChange }: { kind: DocKind; label: string; value: string | undefined; onChange: (v: string | undefined) => void }) {
  const t = useT();
  const docs = useDocs(kind);
  const known = value === undefined ? undefined : docMatch(docs, value);
  return (
    <label className="wk-field">
      <span>{label}</span>
      <select value={known?.value ?? value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)} data-wse-doc={kind}>
        <option value="">{t('common.none')}</option>
        {value !== undefined && known === undefined && <option value={value}>{t('cogitaWorkspaceEditor.missingRef', { ref: value })}</option>}
        {docs.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
      </select>
    </label>
  );
}

/** Mehrere Dokumente einer Art (Abläufe einer Methode). */
export function DocList({ kind, label, values, onChange }: { kind: DocKind; label: string; values: readonly string[]; onChange: (v: string[]) => void }) {
  const t = useT();
  const docs = useDocs(kind);
  return (
    <div className="wk-field wse-reflist">
      <span>{label}</span>
      {values.length > 0 && (
        <ul className="wse-chips">
          {values.map((v) => {
            const d = docMatch(docs, v);
            return (
              <li key={v} className={d === undefined ? 'is-missing' : undefined} title={v}>
                {d?.label ?? v}
                <button type="button" className="wk-link-btn" onClick={() => onChange(values.filter((x) => x !== v))} aria-label={t('common.remove')}><Icon name="x" /></button>
              </li>
            );
          })}
        </ul>
      )}
      <select value="" onChange={(e) => { if (e.target.value !== '' && !values.includes(e.target.value)) onChange([...values, e.target.value]); }} aria-label={label}>
        <option value="">{t('common.add')}</option>
        {docs.filter((d) => !values.some((v) => docMatch([d], v) !== undefined)).map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
      </select>
    </div>
  );
}

/** Gruppen, durch Kommas getrennt, mit den Gruppen der Baza zur Auswahl. */
export function GroupsField({ label, values, onChange }: { label: string; values: readonly string[]; onChange: (v: string[]) => void }) {
  const { groups } = useEdit();
  const [text, setText] = useState(values.join(', '));
  const listId = useMemo(() => `wse-groups-${Math.random().toString(36).slice(2, 8)}`, []);
  const commit = (s: string) => onChange([...new Set(s.split(',').map((x) => x.trim()).filter((x) => x !== ''))]);
  return (
    <label className="wk-field">
      <span>{label}</span>
      <input value={text} list={listId} onChange={(e) => setText(e.target.value)} onBlur={() => commit(text)} data-wse-groups="" />
      <datalist id={listId}>{groups.map((g) => <option key={g} value={values.length === 0 ? g : `${values.join(', ')}, ${g}`} />)}</datalist>
    </label>
  );
}

/* -- Eine Frage --------------------------------------------------------------------------------------------------------- */

/** Eine Frage (Kennung oder `@name`) — die eigenen des Raums zur Wahl; darunter ihr Wortlaut oder „gibt es nicht". */
export function QuestionField({ label, value, onChange, onNew }: { label: string; value: string; onChange: (v: string) => void; onNew?: () => void }) {
  const t = useT();
  const { look, listId, busy } = useEdit();
  const card = value === '' || look === null ? undefined : look(value);
  return (
    <div className="wk-field wse-question">
      <span>{label}</span>
      <span className="wse-row">
        <input list={listId} value={value} placeholder={t('cogitaWorksheet.edit.questionRef')} onChange={(e) => onChange(e.target.value.trim())} data-wse-question="" />
        {onNew !== undefined && <button type="button" className="wk-link-btn" disabled={busy} onClick={onNew} data-wse-new-question="">{t('cogitaWorkspaceEditor.newQuestion')}</button>}
      </span>
      {value !== '' && look !== null && (card === undefined
        ? <small className="wse-bad">{t('cogitaWorkspaceEditor.questionGone')}</small>
        : <small className="cg-muted">{promptOf(card)}</small>)}
    </div>
  );
}

/* -- Chips: needs, uses, methods ---------------------------------------------------------------------------------------- */

export interface ChipOption { readonly id: string; readonly label: string; readonly group?: string }

/** Mehrere aus einer Liste (an/aus); was gesetzt, aber nicht mehr da ist, steht rot und lässt sich entfernen. */
export function PickMany({ label, options, values, onChange, empty, at }: { label: string; options: readonly ChipOption[]; values: readonly string[]; onChange: (v: string[]) => void; empty?: string; at?: string }) {
  const t = useT();
  const on = (id: string) => values.includes(id);
  const unknown = values.filter((v) => !options.some((o) => o.id === v));
  const groups = [...new Set(options.map((o) => o.group ?? ''))];
  return (
    <div className="wk-field wse-pick" data-wse-pick={at}>
      <span>{label}</span>
      {options.length === 0 && unknown.length === 0 && <small className="cg-muted">{empty ?? t('common.empty')}</small>}
      {groups.map((g) => (
        <span key={g} className="wse-toggles">
          {g !== '' && <small className="cg-muted">{g}</small>}
          {options.filter((o) => (o.group ?? '') === g).map((o) => (
            <button key={o.id} type="button" className={`wse-toggle${on(o.id) ? ' is-on' : ''}`} aria-pressed={on(o.id)} title={o.id}
              onClick={() => onChange(on(o.id) ? values.filter((v) => v !== o.id) : [...values, o.id])}>{o.label}</button>
          ))}
        </span>
      ))}
      {unknown.length > 0 && (
        <span className="wse-toggles">
          {unknown.map((v) => (
            <button key={v} type="button" className="wse-toggle is-missing" title={t('common.remove')} onClick={() => onChange(values.filter((x) => x !== v))}>{v} ×</button>
          ))}
        </span>
      )}
    </div>
  );
}

/**
 * "needs": Aufgaben und Befunde zur Wahl (nicht die Aufgabe selbst, nicht ihre eigenen Befunde). Ein Eintrag mit "task:"/"finding:"
 * davor gilt als gesetzt für das, was er meint, und bleibt so geschrieben.
 */
export function NeedsField({ ws, self, label, values, onChange }: { ws: Workspace; self: string | null; label: string; values: readonly string[]; onChange: (v: string[]) => void }) {
  const t = useT();
  const options: ChipOption[] = [
    ...tasksOf(ws).filter((k) => k.id !== self).map((k) => ({ id: k.id, label: k.title || k.id, group: t('cogitaWorkspaceEditor.tabs.tasks') })),
    ...ws.findings.filter((f) => self === null || f.task !== self).map((f) => ({ id: f.id, label: f.name, group: t('cogitaWorkspaceEditor.tabs.findings') }))
  ];
  /* Was ein Eintrag meint (ohne Vorsilbe) — so stehen "task:t1" und "t1" auf demselben Chip. */
  const meant = (raw: string) => { const r = resolveNeed(ws, raw); return r.kind === 'unknown' ? raw : r.id; };
  const shown = values.map(meant);
  return (
    <PickMany label={label} options={options} values={shown} empty={t('cogitaWorkspaceEditor.needsNone')} at="needs"
      onChange={(next) => onChange([...values.filter((raw) => next.includes(meant(raw))), ...next.filter((id) => !shown.includes(id))])} />
  );
}

/* -- Eine Stelle der Bibliothek ----------------------------------------------------------------------------------------- */

/** Werk (aus der Bibliothek) + Stelle; leer: keine. */
export function PassageField({ label, value, onChange }: { label: string; value: PassageRef | undefined; onChange: (v: PassageRef | undefined) => void }) {
  const t = useT();
  const { lib } = useCtx();
  const work = value?.work ?? '';
  const known = work === '' ? null : entityName(lib, work);
  return (
    <fieldset className="wse-passage">
      <legend>{label}</legend>
      <div className="ws-edit-row">
        <span className="wk-field">
          <span>{t('cogitaWorkspaceEditor.passage.work')}</span>
          {work !== '' && known === null && <small className="cg-muted" title={work}>{work}</small>}
          <EntityPicker lib={lib} refs kinds={['work']} value={work !== '' && known !== null ? (lib.entity(work)?.id ?? lib.byImportRef(work.replace(/^@/, ''), 'entity')?.id ?? null) : null}
            placeholder={t('cogitaWorkspaceEditor.passage.workSearch')} onPick={(w) => onChange(w === null ? undefined : { work: w, locator: value?.locator ?? '' })} />
        </span>
        <label className="wk-field"><span>{t('cogitaWorkspaceEditor.passage.locator')}</span>
          <input value={value?.locator ?? ''} disabled={work === ''} onChange={(e) => onChange(work === '' ? undefined : { work, locator: e.target.value })} />
        </label>
      </div>
    </fieldset>
  );
}

/* -- Zeilen ------------------------------------------------------------------------------------------------------------- */

/** Eine Liste von Sätzen als Zeilen (leere fallen beim Verlassen weg). */
export function LinesField({ label, values, onChange, rows = 2 }: { label: string; values: readonly string[]; onChange: (v: string[]) => void; rows?: number }) {
  const [text, setText] = useState(values.join('\n'));
  const [shown, setShown] = useState(values);
  if (shown !== values && shown.join('\n') !== values.join('\n')) { setShown(values); setText(values.join('\n')); }
  return (
    <label className="wk-field"><span>{label}</span>
      <textarea rows={rows} value={text} onChange={(e) => setText(e.target.value)}
        onBlur={() => { const next = text.split('\n').map((s) => s.trim()).filter((s) => s !== ''); setShown(next); onChange(next); }} />
    </label>
  );
}

/** ↑ ↓ × für ein Stück einer Liste. */
export function RowTools({ i, count, onMove, onRemove }: { i: number; count: number; onMove: (by: -1 | 1) => void; onRemove: () => void }) {
  const t = useT();
  return (
    <span className="wse-tools">
      <button type="button" className="wk-link-btn" disabled={i === 0} onClick={() => onMove(-1)} aria-label={t('cogitaWorkspaceEditor.up')}>↑</button>
      <button type="button" className="wk-link-btn" disabled={i === count - 1} onClick={() => onMove(1)} aria-label={t('cogitaWorkspaceEditor.down')}>↓</button>
      <button type="button" className="wk-link-btn wk-danger-link" onClick={onRemove} aria-label={t('common.remove')}>×</button>
    </span>
  );
}

/**
 * 2026-12-13 (L5) — EIN BILD: ein Medium oder eine Grafik der Baza, mit Alternativtext (Pflicht für Vorleser — sonst
 * `workspace.imageNoAlt`) und Unterschrift.
 */
export function PictureField({ label, value, onChange, caption = true }: { label: string; value: Picture | undefined; onChange: (p: Picture | undefined) => void; caption?: boolean }) {
  const t = useT();
  const media = useDocs('media');
  const graphics = useDocs('graphic');
  const known = value === undefined ? undefined : docMatch(media, value.ref) ?? docMatch(graphics, value.ref);
  const put = (patch: Partial<Picture>) => { if (value !== undefined) onChange({ ...value, ...patch }); };
  const text = (s: string) => (s.trim() === '' ? undefined : s);
  return (
    <fieldset className="wse-picture" data-wse-picture={value?.ref ?? ''}>
      <legend>{label}</legend>
      <div className="ws-edit-row">
        <label className="wk-field"><span>{t('cogitaWorkspaceEditor.lab.image.doc')}</span>
          <select value={known?.value ?? value?.ref ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : { ...(value ?? {}), ref: e.target.value })}>
            <option value="">{t('common.none')}</option>
            {value !== undefined && known === undefined && <option value={value.ref}>{t('cogitaWorkspaceEditor.missingRef', { ref: value.ref })}</option>}
            {media.length > 0 && <optgroup label={t('cogitaWorkspaceEditor.lab.image.media')}>{media.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}</optgroup>}
            {graphics.length > 0 && <optgroup label={t('cogitaWorkspaceEditor.lab.image.graphic')}>{graphics.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}</optgroup>}
          </select>
        </label>
        {value !== undefined && <label className="wk-field"><span>{t('cogitaWorkspaceEditor.lab.image.alt')}</span><input value={value.alt ?? ''} onChange={(e) => put({ alt: text(e.target.value) })} data-wse-alt="" /></label>}
      </div>
      {value !== undefined && caption && <label className="wk-field"><span>{t('cogitaWorkspaceEditor.lab.image.caption')}</span><input value={value.caption ?? ''} onChange={(e) => put({ caption: text(e.target.value) })} /></label>}
      {/* 2026-12-14 — ein Bild gleich hier hochladen (versiegelt wie jedes Medium) statt erst im Import. */}
      <details className="wse-picture-upload">
        <summary>{t('cogitaStory.handMedia.uploadPicture')}</summary>
        <MediaUpload accept="image" onUploaded={(m) => onChange({ ...(value ?? {}), ref: m.id })} />
      </details>
    </fieldset>
  );
}

/** 2026-12-13 (L4) — gemeinsames Material: jedes Material der ANDEREN Arkusze dieser Baza mit bleibendem Namen, als "@arkusz#material". */
export function useSharedMaterials(self: string | undefined): { id: string; label: string }[] {
  const t = useT();
  const { lib } = useCtx();
  return useMemo(() => lib.docs('worksheet').flatMap((d) => {
    const ref = typeof d.data._ref === 'string' ? d.data._ref : null;
    if (ref === null || d.id === self) return [];
    const ws = readWorkspace(d.id, d.data);
    return ws.resources.map((r) => ({ id: `@${ref}#${r.id}`, label: t('cogitaWorkspaceEditor.lab.material.option', { name: r.name, sheet: ws.name }) }));
  }), [lib, lib.revision, self, t]); // eslint-disable-line react-hooks/exhaustive-deps
}
