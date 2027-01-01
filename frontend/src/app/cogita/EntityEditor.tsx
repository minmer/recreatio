/**
 * COGITA — EINEN EINTRAG BEARBEITEN (COGITA.md §2.2, §3): seine Arten, seine
 * Felder nach Typ — mit mehreren und unsicheren Werten, Quellen, Verweisen,
 * Dateien, Orten und Spannen —, was „poza schematem" steht, wer auf ihn zeigt,
 * seine Karten, seine Fassungen, und das Zusammenführen mit einem Doppelgänger.
 */

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { areaKeys, newestKey } from '../chat/chat';
import { answerText } from './CardFace';
import { uploadFile } from './files';
import { GeoMap } from './GeoMap';
import { WhoSees } from './BaseWho';
import {
  dateText, FIELD_TYPE_LABEL, fieldsOf, labelOf, outsideOf, parseRange, rangeText, readDate, readRange, VALUE_STATE_LABEL, VALUE_STATES,
  type Entity, type FieldDef, type GeoPoint, type MediaRef, type RangeValue, type ValueState, placeText,
  enteredText, fieldKind, fieldShown, fieldUnit, plainOf, quantityEnvelope } from './schema';
import { QUESTION } from './kinds';
import { TexText } from '../ui/tex/Tex';
import { useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { QuestionFields, QuestionPreview } from './QuestionFields';
import { tidyQuestion } from './questionTypes';
import { kindById, parseQuantity, unitById } from '../core/quantities';
import { linkedOf } from './store';
import { creatorFor, EntityPicker, Markup, MediaView, entityName, entityNameTex, useAsync, useBusy, useCtx } from './ui';
import { loadVersions, openVersion } from './versions';
import { restoreVersion } from './restoreVersion';
import { askText } from '../ui/dialogs';
import { emptySays, loadedStores } from '../library/libraryStore';
import { referenceIndex } from '../library/refIndex';
import { hitHref, hitTitle, isBooksStore, whereText } from '../library/refLabels';
import { openedLibraryKind } from '../library/library';
import { BoardsHere } from './pointsHere/BoardsHere';
import { TextsHere } from './pointsHere/TextsHere';
import { Loading } from '../ui/Loading';
import { WORK_READY, WorkButton, type WorkState } from '../ui/WorkButton';
import { BlocksEditor } from '../library/BlocksEditor';
import { blockData, blocksIn, isQuestion, THESIS_LIMIT, thesisOf, thesisProblem } from '../library/blocks';
import { StatementMarks } from '../library/markupView';
import { VisualInsert } from '../library/VisualInsert';
import { PassagePick, PickButton } from '../library/pick/PickButton';
import { useTrial } from '../core/trials';
import { TextJump } from '../library/SourceJump';
import { workLook } from '../library/sourceFind';
import { blocksField } from './statements';
import { isSlideEntity } from './slideLib';
import { SlideActions } from './SlideView';
import { CrossRefEditor, WorldsSection } from './WorldLinks';
import { askBeforeGone, ExplainedInOrbis } from '../refs/BuildsOnThis';
import { HiddenNote } from '../refs/HiddenNote';
import { isObject } from '../core/jsonKit';
import { isEnvelope } from './schema';
import { LayersBox, LexiconField, LexiconProblems } from './lexicon/LexiconParts';
import { lexiconKindIn } from './lexicon/scheme';
import './pointsHere/textsHereProvide';

export function EntityEditor({ entityId, newKinds, onDone, onOpen }: {
  /** `null`: ein neuer Eintrag (mit `newKinds`). */
  entityId: string | null;
  newKinds?: readonly string[];
  onDone: (id: string | null) => void;
  onOpen: (id: string) => void;
}) {
  const { lib, writes, me } = useCtx();
  const existing = entityId === null ? undefined : lib.entity(entityId);
  /* 2026-10-23 — ohne eingebaute Inhalte: ein neuer Eintrag beginnt beim ersten eigenen Rodzaj (sonst als Pytanie, das bleibt eingebaut). */
  const t = useT();
  const fallback = lib.kinds[0]?.id ?? 'question';
  const [kinds, setKinds] = useState<readonly string[]>(existing?.kinds ?? newKinds ?? [fallback]);
  const [data, setData] = useState<Record<string, unknown>>({ ...(existing?.data ?? {}) });
  const [dirty, setDirty] = useState(false);
  const { busy, failed, run } = useBusy();
  const [said, setSaid] = useState<string | null>(null);
  const [saving, setSaving] = useState<WorkState>(WORK_READY);
  const savings = useRef(0);

  useEffect(() => {
    if (dirty) return;
    setKinds(existing?.kinds ?? newKinds ?? [fallback]);
    setData({ ...(existing?.data ?? {}) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityId, existing === undefined ? '' : JSON.stringify(existing)]);

  if (entityId !== null && existing === undefined) return <p className="wk-empty">{t('cogitaEdit.entity.missing')}</p>;

  const draft: Entity = { id: entityId ?? 'new', kinds, data };
  const look = lib.look;
  const fields = fieldsOf(draft, look);
  /*
    2026-10-27 — EIN PYTANIE zeigt seine Felder nach dem Rodzaj pytania (`QuestionFields`); jedes
    andere Feld, das nur zu einigen Werten eines Wahlfeldes gehört („Pokaż, gdy"), nur dann.
  */
  const asks = kinds.includes('question');
  const questionKeys = asks ? new Set(QUESTION.fields.map((f) => f.key)) : null;
  const shown = fields.filter((f) => (questionKeys === null || !questionKeys.has(f.key)) && fieldShown(f, data));
  const outside = outsideOf(draft, look);
  const change = (key: string, value: unknown) => {
    setData((was) => {
      const next = { ...was };
      if (value === undefined || value === '' || (Array.isArray(value) && value.length === 0 && !emptySays(undefined, key, was))) delete next[key]; else next[key] = value;
      return next;
    });
    setDirty(true);
  };

  /* 2026-12-24 (MOTION-ORDER M6) — the save button fills while saving (`WorkButton`): a tick, then „Zapisz" again (until the next change). */
  const save = async () => {
    if (saving.kind === 'running') return;
    savings.current += 1;
    const n = savings.current;
    setSaving({ kind: 'running', run: n });
    let ok = false;
    await saveNow(() => { ok = true; });
    setSaving(ok ? { kind: 'done', run: n } : { kind: 'failed', run: n });
  };
  const saveNow = (onSaved: () => void) => run(async () => {
    const saved = await lib.saveEntity({ ...(entityId === null ? {} : { id: entityId }), kinds, data: asks ? tidyQuestion(data) : data });
    setDirty(false);
    setSaid(t('cogitaEdit.entity.saved'));
    onSaved();
    if (entityId === null) onDone(saved.id);
  });

  const entry = entityId === null ? undefined : lib.entry(entityId);
  /* 2026-10-23 — zu prüfen, wenn sich ändert, worauf er zeigt: eine Aussage (früher: Wiedza, Temat). */
  const knowledgeLike = blocksField(draft, look) !== undefined;
  const checked = isObject(entry?.data._checked) ? entry!.data._checked as Record<string, string> : {};
  const changedLinks = existing === undefined ? [] : linkedOf(existing, look).map((t) => lib.resolve(t)).filter((id): id is string => id !== undefined)
    .filter((id) => { const at = lib.entry(id)?.updatedAt; return at !== undefined && (checked[id] === undefined || checked[id] < at); });

  return (
    <div className="cg-split">
      <form className="wk-form cg" onSubmit={(e) => { e.preventDefault(); if (writes) void save(); }}>
        <div className="cg-row-between">
          {/* 2026-11-01 — das Etikett mit seinen Wzory gesetzt. */}
          <h2 className="wk-h2">{entityId === null ? t('cogitaEdit.entity.new') : <TexText text={labelOf(draft, look, 0, false, true)} />}</h2>
          <span className="cg-row">
            {dirty && <span className="cg-tag is-warn">{t('cogitaEdit.entity.unsaved')}</span>}
          </span>
        </div>
        <KindsRow kinds={kinds} writes={writes} onChange={(k) => { setKinds(k); setDirty(true); }} />
        {/* 2026-10-23 — eine Aussage (ein Rodzaj mit Feld blocks): Informacja oder Interpretacja, Frage — gerechnet aus dem, worauf sie gerade zeigt. */}
        {blocksField(draft, look) !== undefined && <StatementMarks entry={{ id: entityId ?? 'new', kind: 'entity', data: { ...data, _kinds: [...kinds] } }} look={lib.markupLook} author />}
        {asks && (
          <QuestionFields id={entityId ?? 'new'} data={data} writes={writes} onSet={change}
            field={(key, over) => {
              const f = fields.find((x) => x.key === key);
              return f === undefined ? null : <FieldEditor key={key} field={over === undefined ? f : { ...f, ...Object.fromEntries(Object.entries(over).filter(([, v]) => v !== undefined)) }} raw={data[key]} writes={writes} onChange={(v) => change(key, v)} onOpen={onOpen} />;
            }} />
        )}
        {shown.map((field) => (
          <Fragment key={field.key}>
            <FieldEditor field={field} raw={data[field.key]} writes={writes} onChange={(v) => change(field.key, v)} onOpen={onOpen} />
            {/* 2026-12-29 — a Lexicon: the other languages of a name, a definition, a statement. */}
            <LexiconField field={field} kinds={kinds} data={data} writes={writes} onPatch={(patch) => { for (const [k, v] of Object.entries(patch)) change(k, v); }} />
          </Fragment>
        ))}
        {outside.length > 0 && (
          <fieldset className="cg"><legend>{t('cogitaEdit.entity.outside')}</legend>
            <p className="wk-hint">{t('cogitaEdit.entity.outsideHint')}</p>
            {outside.map((o) => (
              <div key={o.key} className="cg-row">
                <code>{o.key}</code> <span className="cg-muted">{JSON.stringify(o.raw).slice(0, 120)}</span>
                <span className="cg-tag">{o.reason === 'removed' ? t('cogitaEdit.entity.fieldRemoved') : t('cogitaEdit.entity.otherType')}</span>
                {writes && <button type="button" className="wk-link-btn" onClick={() => change(o.key, undefined)}>{t('cogitaEdit.entity.removeValue')}</button>}
              </div>
            ))}
          </fieldset>
        )}
        {failed !== null && <p className="wk-error">{failed}</p>}
        {said !== null && !dirty && <p className="wk-hint">{said}</p>}
        {writes && (
          <div className="wk-actions">
            <WorkButton type="submit" label={t('common.save')} busyLabel={t('common.saving')} doneLabel={t('common.saved')} state={saving}
              disabled={(busy && saving.kind !== 'running') || !dirty} attrs={{ 'data-entity-save': '' }} />
            {/* the reason of a failed save stays below („wk-error"); the button says it failed and saves again on a tap */}
            {entityId !== null && <button type="button" className="wk-link-btn" disabled={busy} onClick={async () => {
              /* 2026-12-29 — whatever builds on it, in every part, is named first (`refs/`). */
              if (!(await askBeforeGone(t('cogitaEdit.entity.askDelete'), [entityId]))) return;
              void run(async () => { await lib.remove(entityId); onDone(null); });
            }}>{t('common.delete')}</button>}
          </div>
        )}
      </form>
      <aside className="cg">
        {/* 2026-10-27 — die Karte, wie der Lernende sie sieht (neben dem Formular: sie hat ihr eigenes). */}
        {asks && <QuestionPreview id={entityId ?? 'new'} data={data} lib={lib} />}
        {existing !== undefined && knowledgeLike && changedLinks.length > 0 && (
          <div className="cg-card">
            <strong>{t('cogitaEdit.entity.linksChanged')}</strong>
            <span className="cg-muted"><TexText text={changedLinks.map((id) => entityNameTex(lib, id)).join(', ')} /></span>
            {writes && <button type="button" className="wk-btn" disabled={busy} onClick={() => void run(() => lib.markChecked(existing.id))}>{t('cogitaEdit.entity.checked')}</button>}
          </div>
        )}
        {/* 2026-11-05 (Prompt 23, A2/A3) — eine Folie einer Erzählung: „Zobacz w opowieści“ und die Fragen zu ihr („Ćwicz“). */}
        {existing !== undefined && isSlideEntity(lib, existing.id) && <div className="cg-card" data-entry-slide=""><SlideActions lib={lib} entity={existing} /></div>}
        {/* 2026-12-29 — the layers of a Lexicon: what they added, the sources of a thought by role, what does not fit any more. */}
        {existing !== undefined && <LexiconProblems only={existing.id} onOpen={onOpen} />}
        {existing !== undefined && <LayersBox entity={existing} onOpen={onOpen} />}
        {existing !== undefined && <Backlinks entity={existing} onOpen={onOpen} />}
        {existing !== undefined && lexiconKindIn(lib, existing.kinds) !== null && <ExplainedInOrbis id={existing.id} />}
        {/* 2026-12-25 (Common goal, package 2) — „Where I spoke about this": the texts of the Scriptorium that point here, as in a tower's „More". */}
        {existing !== undefined && <BoardsHere target={existing.id} className="cg-card" />}
        {existing !== undefined && <TextsHere targets={[existing.id]} className="cg-card" />}
        {/* 2026-11-05 (Prompt 24) — „W innych światach": die Ziele dieses Eintrags dort, mit Stand (der Autor sieht auch zerwane). */}
        {existing !== undefined && <WorldsSection data={existing.data} />}
        {existing !== undefined && <EntityCards entity={existing} />}
        {existing !== undefined && writes && <Merge entity={existing} onMerged={() => onDone(existing.id)} />}
        {existing !== undefined && writes && me !== null && <History entityId={existing.id} onRestored={() => setDirty(false)} />}
        {/* 2026-10-22 (Schritt 8) — wer ihn liest, sagt die Baza; veröffentlichen heisst: in eine öffentliche Baza tragen. */}
        {existing !== undefined && lib.isOwn(existing.id) && <WhoSees id={existing.id} />}
      </aside>
    </div>
  );
}

/* -- Arten -------------------------------------------------------------------------------- */

function KindsRow({ kinds, writes, onChange }: { kinds: readonly string[]; writes: boolean; onChange: (k: readonly string[]) => void }) {
  const t = useT();
  const { lib } = useCtx();
  const [adding, setAdding] = useState('');
  return (
    <div className="cg-row">
      <span className="cg-muted">{t('cogitaEdit.entity.kinds')}</span>
      {kinds.map((k, i) => (
        <span key={k} className="cg-tag">
          {lib.kind(k)?.name ?? k}{i === 0 ? t('cogitaEdit.entity.labelKind') : ''}
          {writes && kinds.length > 1 && <button type="button" className="wk-link-btn" aria-label={t('cogitaEdit.entity.removeKind')} onClick={() => onChange(kinds.filter((x) => x !== k))}>×</button>}
        </span>
      ))}
      {writes && (
        <select value={adding} onChange={(e) => { if (e.target.value !== '') onChange([...kinds, e.target.value]); setAdding(''); }} aria-label={t('cogitaEdit.entity.addKind')}>
          <option value="">{t('cogitaEdit.entity.addKindOption')}</option>
          {lib.kinds.filter((k) => !kinds.includes(k.id)).map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}
        </select>
      )}
    </div>
  );
}

/* -- Ein Feld -------------------------------------------------------------------------------- */

/** 2026-10-23 — exportiert: das Skryptorium füllt die Felder eines Rodzaj tekstu mit demselben Feld. */
export function FieldEditor({ field, raw, writes, onChange, onOpen }: { field: FieldDef; raw: unknown; writes: boolean; onChange: (v: unknown) => void; onOpen: (id: string) => void }) {
  const t = useT();
  const whole = field.type === 'list' || field.type === 'outline';
  const many = field.multi && !whole ? (Array.isArray(raw) ? raw : raw === undefined || raw === null ? [] : [raw]) : null;
  const kind = fieldKind(field);
  const label = <span>{field.label}<span className="cg-muted"> — {FIELD_TYPE_LABEL[field.type]}{field.unit ? `, ${field.unit}` : ''}{kind !== undefined ? ` (${kindById(kind)?.label ?? kind})` : ''}</span></span>;

  if (field.type === 'outline') {
    return <div className="wk-field">{label}<span className="wk-hint">{t('cogitaEdit.entity.outline', { n: Array.isArray(raw) ? raw.length : 0 })}</span></div>;
  }
  /* 2026-10-23 — Treść w blokach: Absätze, Listen, Tabellen mit echten Verweisen — die Teza ist der erste Satz. */
  if (field.type === 'blocks') return <BlocksField field={field} raw={raw} writes={writes} onChange={onChange} label={label} />;

  if (many !== null) {
    return (
      <fieldset className="cg">
        <legend>{label}</legend>
        {many.map((one, i) => (
          <div key={i} className="cg-row">
            <OneValue field={field} raw={one} writes={writes} onOpen={onOpen} onChange={(v) => {
              const next = [...many];
              if (v === undefined) next.splice(i, 1); else next[i] = v;
              onChange(next);
            }} />
            {writes && <button type="button" className="wk-link-btn" aria-label={t('cogitaEdit.entity.removeValueAria')} onClick={() => onChange(many.filter((_, j) => j !== i))}>×</button>}
          </div>
        ))}
        {writes && <button type="button" className="wk-link-btn" onClick={() => onChange([...many, field.uncertain ? { value: '', state: 'known' } : ''])}>{t('cogitaEdit.entity.addValue')}</button>}
        <Leads field={field} raw={raw} />
        <Says field={field} />
      </fieldset>
    );
  }

  return (
    <div className="wk-field">
      {label}
      <OneValue field={field} raw={raw} writes={writes} onChange={onChange} onOpen={onOpen} />
      <Leads field={field} raw={raw} />
      <Says field={field} />
    </div>
  );
}

/** Was ein Feld sagt (sein `says`) — unter dem Feld. */
const Says = ({ field }: { field: FieldDef }) => (field.says === undefined ? null : <span className="wk-hint">{field.says}</span>);
/** 2026-12-29 — in a public base: this field leads into a collection not everybody can read (`refs/HiddenNote.tsx`). */
const Leads = ({ field, raw }: { field: FieldDef; raw: unknown }) => {
  const { lib } = useCtx();
  return <HiddenNote libraryId={lib.libraryId} field={field.key} value={raw} resolve={(token) => lib.store.byKey(token)?.id} />;
};

/** 2026-10-22 (Schritt 11) — die Stelle eines Verweises mit Stelle: „Ps 110", „s. 23"; gelesen, wenn das Ziel eine Bibel ist. */
function PlaceInput({ field, target, locator, writes, onChange }: { field: FieldDef; target: unknown; locator: string; writes: boolean; onChange: (locator: string | undefined) => void }) {
  const t = useT();
  const { lib } = useCtx();
  const entity = typeof target === 'string' ? lib.entity(target) : undefined;
  const bible = entity?.data.workType === 'bible';
  return (
    <span className="cg-row">
      <input value={locator} disabled={!writes} aria-label={t('cogitaEdit.entity.place', { field: field.label })} placeholder={bible ? t('cogitaEdit.entity.placeBible') : t('cogitaEdit.entity.placeBook')} onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)} />
      {locator !== '' && <span className="cg-muted"><TexText text={placeText(entity, locator, entity === undefined ? '' : lib.labelTex(entity))} /></span>}
      {/* 2026-10-24 — hat das Werk einen Text: die Stelle darin (`library/SourceJump.tsx`). */}
      {/* 2026-10-25 — mit dem Speicher des Werks: lädt die Bibliothek mit dem Text später, erscheint der Link dann (wie in der Struktura). */}
      {entity?.kinds.includes('work') === true && <TextJump look={workLook(entity.id)} workId={entity.id} locator={locator} />}
    </span>
  );
}

/**
 * 2026-10-23 (Schritt 13) — EINE GRÖSSE EINGEBEN: „1,5 kN" in ein Feld in N,
 * „20 °C" in eines in K. Gespeichert wird, was eingegeben wurde, mit der
 * Kennung der Einheit und SI (`{ value, unit, si }`); eine Einheit einer
 * anderen Grösse wird nicht angenommen.
 */
function QuantityInput({ field, env, writes, onEnvelope }: { field: FieldDef; env: Record<string, unknown>; writes: boolean; onEnvelope: (patch: { value: number; unit: string; si: number } | null) => void }) {
  const t = useT();
  const shown = (): string => {
    const value = typeof env.value === 'number' ? env.value : null;
    if (value === null) return '';
    const typed = typeof env.unit === 'string' ? unitById(env.unit) : undefined;
    return enteredText({ value, unit: typed?.id ?? fieldUnit(field)?.id ?? '' });
  };
  const [draft, setDraft] = useState(shown);
  const [said, setSaid] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setDraft(shown()); }, [env.value, env.unit]);
  const commit = () => {
    if (draft.trim() === '') { setSaid(null); onEnvelope(null); return; }
    const read = parseQuantity(draft);
    if (read === null) { setSaid(t('cogitaEdit.entity.notNumber')); return; }
    if (read.unitText !== '' && read.unit === undefined) { setSaid(t('cogitaEdit.entity.unknownUnit', { unit: read.unitText })); return; }
    const made = quantityEnvelope(field, read.value, read.unit);
    if ('error' in made) { setSaid(made.error); return; }
    setSaid(null);
    onEnvelope(made);
  };
  return (
    <span className="cg-row">
      <input value={draft} disabled={!writes} inputMode="decimal" aria-label={field.label} placeholder={t('cogitaEdit.entity.quantityPh', { unit: fieldUnit(field)?.symbol ?? '' }).trim()}
        onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }} />
      {said !== null && <span className="wk-error">{said}</span>}
    </span>
  );
}

/** 2026-12-31 — a field that keeps a source and its place takes them from the one picker for passages. */
const SOURCE_KINDS = ['work', 'quote'];
function PassageOf({ field, writes, onPick }: { field: FieldDef; writes: boolean; onPick: (id: string, locator: string) => void }) {
  const kinds = field.to === undefined ? SOURCE_KINDS : SOURCE_KINDS.filter((k) => field.to!.includes(k));
  return writes && kinds.length > 0 ? <PickButton kinds={kinds} onSource={onPick} /> : null;
}

/** Ein Wert — in seiner Hülle, wenn das Feld unsicher sein darf (Stand, Quelle, Notiz) oder eine Stelle trägt (Schritt 11). */
function OneValue({ field, raw, writes, onChange, onOpen }: { field: FieldDef; raw: unknown; writes: boolean; onChange: (v: unknown) => void; onOpen: (id: string) => void }) {
  const t = useT();
  /* 2026-10-23 (Schritt 13) — ein Grössenfeld: die Hülle { value, unit, si } (bei einem unsicheren Feld mit Stand, Quelle, Notiz darin). */
  if (fieldKind(field) !== undefined && fieldUnit(field) !== undefined && !field.uncertain) {
    const env: Record<string, unknown> = isEnvelope(raw) ? raw : raw === undefined ? {} : { value: raw };
    return <QuantityInput field={field} env={env} writes={writes} onEnvelope={(made) => onChange(made === null ? undefined : made)} />;
  }
  if (!field.uncertain && field.locator === true) {
    const env: Record<string, unknown> = isEnvelope(raw) ? raw : raw === undefined ? {} : { value: raw };
    /* Ohne Stelle bleibt der Wert, was er war — eine Kennung; mit Stelle eine Hülle { value, locator }. */
    const set = (patch: Record<string, unknown>) => {
      const next: Record<string, unknown> = { ...env, ...patch };
      for (const [k, v] of Object.entries(patch)) if (v === undefined || v === '') delete next[k];
      onChange(typeof next.locator === 'string' && next.locator !== '' ? next : next.value);
    };
    return (
      <><span className="cg-row">
        <PlainValue field={field} value={env.value} writes={writes} onChange={(v) => set({ value: v })} onOpen={onOpen} />
        <PlaceInput field={field} target={env.value} locator={typeof env.locator === 'string' ? env.locator : ''} writes={writes} onChange={(locator) => set({ locator })} />
      </span><PassageOf field={field} writes={writes} onPick={(value, locator) => set({ value, locator })} /></>
    );
  }
  if (!field.uncertain) return <PlainValue field={field} value={isEnvelope(raw) ? raw.value : raw} writes={writes} onChange={onChange} onOpen={onOpen} />;
  const env = isEnvelope(raw) ? raw : raw === undefined ? {} : { value: raw };
  const state = (VALUE_STATES as readonly string[]).includes(String(env.state)) ? env.state as ValueState : 'known';
  const source = isObject(env.source) ? env.source : {};
  const set = (patch: Record<string, unknown>) => {
    const next: Record<string, unknown> = { ...env, ...patch };
    for (const [k, v] of Object.entries(patch)) if (v === undefined || v === '') delete next[k];
    onChange(next);
  };
  const withValue = state !== 'unknown' && state !== 'na' && state !== 'pending';
  return (
    <div className="cg-card">
      <div className="cg-row">
        {withValue && (fieldKind(field) !== undefined && fieldUnit(field) !== undefined
          ? <QuantityInput field={field} env={env} writes={writes} onEnvelope={(made) => set(made === null ? { value: undefined, unit: undefined, si: undefined } : made)} />
          : <PlainValue field={field} value={env.value} writes={writes} onChange={(v) => set({ value: v })} onOpen={onOpen} />)}
        <select value={state} disabled={!writes} onChange={(e) => set({ state: e.target.value })} aria-label={t('cogitaEdit.entity.certainty')}>
          {VALUE_STATES.map((s) => <option key={s} value={s}>{VALUE_STATE_LABEL[s]}</option>)}
        </select>
      </div>
      {field.locator === true && <><PlaceInput field={field} target={env.value} locator={typeof env.locator === 'string' ? env.locator : ''} writes={writes} onChange={(locator) => set({ locator })} /><PassageOf field={field} writes={writes} onPick={(value, locator) => set({ value, locator })} /></>}
      <SourceRow source={source} writes={writes} onChange={(s) => set({ source: s })} />
      <input value={typeof env.note === 'string' ? env.note : ''} placeholder={t('cogitaEdit.entity.note')} disabled={!writes} onChange={(e) => set({ note: e.target.value })} />
    </div>
  );
}

function SourceRow({ source, writes, onChange }: { source: Record<string, unknown>; writes: boolean; onChange: (s: Record<string, unknown> | undefined) => void }) {
  const t = useT();
  const { lib } = useCtx();
  const work = typeof source.work === 'string' ? source.work : null;
  return (
    <div className="cg-row">
      <span className="cg-muted">{t('cogitaEdit.entity.source')}</span>
      {writes ? <EntityPicker lib={lib} kinds={['work']} refs value={work} placeholder={t('cogitaEdit.entity.sourceWork')} onPick={(id) => onChange(id === null ? undefined : { ...source, work: id })} />
        : <span>{work === null ? '—' : <TexText text={entityNameTex(lib, work)} />}</span>}
      {work !== null && <input value={typeof source.locator === 'string' ? source.locator : ''} placeholder={t('cogitaEdit.entity.sourcePlace')} disabled={!writes} onChange={(e) => onChange({ ...source, locator: e.target.value || undefined })} />}
      {writes && <PickButton kinds={['work']} onSource={(id, locator) => onChange({ ...source, work: id, locator: locator || undefined })} />}
    </div>
  );
}

function PlainValue({ field, value, writes, onChange, onOpen }: { field: FieldDef; value: unknown; writes: boolean; onChange: (v: unknown) => void; onOpen: (id: string) => void }) {
  const t = useT();
  const { lib, me } = useCtx();
  const text = typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '';
  const [busy, setBusy] = useState(false);
  const [uploadFailed, setUploadFailed] = useState<string | null>(null);
  const [rangeDraft, setRangeDraft] = useState<string | null>(null);
  switch (field.type) {
    case 'line':
    case 'url':
      return <input type={field.type === 'url' ? 'url' : 'text'} value={text} disabled={!writes} onChange={(e) => onChange(e.target.value)} />;
    case 'text':
      return <textarea rows={3} value={text} disabled={!writes} onChange={(e) => onChange(e.target.value)} />;
    case 'markup':
      return <MarkupInput value={text} writes={writes} onChange={onChange} onOpen={onOpen} />;
    case 'number':
      return <input type="number" step="any" value={typeof value === 'number' ? value : text} disabled={!writes} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} />;
    case 'date': {
      const date = readDate(text);
      return (
        <span className="cg-row">
          <input value={text} disabled={!writes} placeholder="1410, 1410-07, 1410-07-15, -1000" onChange={(e) => onChange(e.target.value)} />
          <span className="cg-muted">{text === '' ? '' : date === null ? t('cogitaEdit.entity.badDate') : dateText(date)}</span>
        </span>
      );
    }
    case 'bool':
      return (
        <select value={value === true ? 'yes' : value === false ? 'no' : value === 'unknown' ? 'unknown' : ''} disabled={!writes}
          onChange={(e) => onChange(e.target.value === 'yes' ? true : e.target.value === 'no' ? false : e.target.value === 'unknown' ? 'unknown' : undefined)}>
          <option value="">—</option><option value="yes">{t('common.yes')}</option><option value="no">{t('common.no')}</option><option value="unknown">{t('cogitaEdit.entity.unknown')}</option>
        </select>
      );
    case 'choice':
      return (
        <select value={text} disabled={!writes} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {(field.options ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      );
    case 'ref': {
      const id = typeof value === 'string' && value !== '' ? value : null;
      /* 2026-11-05 (Prompt 24) — ein Feld mit "external": true nimmt auch Verweise in andere Welten ("@@historia:@…"): „Link do innego świata…". */
      return (
        <CrossRefEditor value={value} writes={writes} external={field.external === true} onChange={onChange}>
          <span className="cg-row">
            {writes ? <EntityPicker lib={lib} kinds={field.to} refs {...creatorFor(lib, field.to, writes)} value={id} onPick={(next) => onChange(next ?? undefined)} />
              : <span>{id === null ? '—' : <TexText text={entityNameTex(lib, id)} />}</span>}
            {id !== null && lib.entity(id) !== undefined && <button type="button" className="wk-link-btn" onClick={() => onOpen(id)}>{t('cogitaEdit.entity.open')}</button>}
          </span>
        </CrossRefEditor>
      );
    }
    case 'media': {
      const media = isObject(value) && typeof value.file === 'string' ? value as unknown as MediaRef : null;
      return (
        <span className="cg">
          {media !== null && <MediaView media={media} />}
          {writes && me !== null && (
            <input type="file" disabled={busy} accept={(field.media ?? []).map((m) => (m === 'document' ? '.pdf,.doc,.docx,.odt' : `${m}/*`)).join(',')} onChange={(e) => {
              const file = e.target.files?.[0];
              if (file === undefined) return;
              setBusy(true);
              setUploadFailed(null);
              void (async () => {
                try {
                  const newest = newestKey(await areaKeys(me.ring, lib.areaId, true));
                  if (newest === null) setUploadFailed(t('common.failed'));
                  else onChange(await uploadFile(lib.libraryId, newest, file));
                } catch (e) {
                  setUploadFailed(e instanceof WorkspaceError ? e.message : t('common.failed'));
                } finally { setBusy(false); }
              })();
            }} />
          )}
          {busy && <span className="wk-hint">{t('cogitaEdit.entity.uploading')}</span>}
          {uploadFailed !== null && <span className="wk-error">{uploadFailed}</span>}
        </span>
      );
    }
    case 'list':
      return <textarea rows={3} value={Array.isArray(value) ? value.join('\n') : text} disabled={!writes} placeholder={t('cogitaEdit.entity.listPh')} onChange={(e) => onChange(e.target.value.split('\n').map((x) => x.trim()).filter(Boolean))} />;
    case 'geo': {
      const geo = isObject(value) && typeof value.lat === 'number' && typeof value.lon === 'number' ? value as unknown as GeoPoint : null;
      return (
        <span className="cg">
          <span className="cg-row">
            <input type="number" step="any" placeholder={t('cogitaEdit.entity.lat')} value={geo?.lat ?? ''} disabled={!writes} onChange={(e) => onChange({ lat: Number(e.target.value), lon: geo?.lon ?? 0 })} />
            <input type="number" step="any" placeholder={t('cogitaEdit.entity.lon')} value={geo?.lon ?? ''} disabled={!writes} onChange={(e) => onChange({ lat: geo?.lat ?? 0, lon: Number(e.target.value) })} />
          </span>
          <GeoMap zoom={geo === null ? 6 : 13} center={geo ?? { lat: 51.9, lon: 19.1 }} marks={geo === null ? [] : [{ ...geo, kind: 'pin' }]} onPick={writes ? (at) => onChange({ lat: Number(at.lat.toFixed(6)), lon: Number(at.lon.toFixed(6)) }) : undefined} height="14rem" />
        </span>
      );
    }
    case 'range': {
      const of = field.rangeOf ?? 'number';
      const range = readRange(value, of);
      const shown = rangeDraft ?? (range === null ? '' : rangeText(range, of).replace(/ok\. /g, 'ok. '));
      return (
        <span className="cg-row">
          <input value={shown} disabled={!writes} placeholder="992–1000, 1002–1025" onChange={(e) => {
            setRangeDraft(e.target.value);
            const parsed: RangeValue | null = parseRange(e.target.value, of);
            if (parsed !== null || e.target.value.trim() === '') onChange(parsed ?? undefined);
          }} onBlur={() => setRangeDraft(null)} />
          {range !== null && <span className="cg-muted">{rangeText(range, of)}</span>}
        </span>
      );
    }
    default:
      return <span className="wk-hint">—</span>;
  }
}

/** Auszeichnung mit Vorschau — und ein Verweis auf einen Eintrag, aus der Suche eingefügt [C3]. */
function MarkupInput({ value, writes, onChange, onOpen }: { value: string; writes: boolean; onChange: (v: string) => void; onOpen: (id: string) => void }) {
  const t = useT();
  const { lib } = useCtx();
  const [linking, setLinking] = useState(false), [passage, setPassage] = useState(false), onePicker = useTrial('sources'), been = useRef(false);
  const area = useRef<HTMLTextAreaElement>(null);
  /** The words with their place at the mark; behind marked words only the place. */
  const write = (text: string, block: boolean) => {
    const at = been.current ? area.current?.selectionEnd ?? value.length : value.length, before = value.slice(0, at), gap = before === '' ? '' : block ? (before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n') : /\s$/.test(before) ? '' : ' ';
    onChange(`${before}${gap}${text}${block && !value.slice(at).startsWith('\n') && at < value.length ? '\n\n' : ''}${value.slice(at)}`);
    setPassage(false);
  };
  return (
    <span className="cg">
      <textarea ref={area} rows={4} value={value} disabled={!writes} onFocus={() => { been.current = true; }} onChange={(e) => onChange(e.target.value)} />
      {/* 2026-11-16 — eine Grafik (Diagramm, Funktion, Schema, Baum, Zeitleiste, Tabelle) als Beispiel an der Schreibmarke. */}
      {writes && <VisualInsert value={value} onChange={onChange} area={area} />}
      {writes && (linking
        ? <EntityPicker lib={lib} refs value={null} placeholder={t('cogitaEdit.entity.linkTo')} onPick={(id) => {
            setLinking(false);
            if (id === null) return;
            const entity = lib.entity(id);
            /* 2026-11-01 — der Wortlaut des Verweises mit seinen Wzory (`$…$`), wenn er die Klammern des Verweises nicht stört. */
            const tex = entity === undefined ? '' : lib.labelTex(entity);
            const name = entity === undefined ? t('cogitaEdit.entity.entryWord') : tex.includes(']]') || tex.includes('|@') ? lib.label(entity) : tex;
            onChange(`${value}${value.endsWith(' ') || value === '' ? '' : ' '}[[${name}|@${id}]]`);
          }} />
        : <button type="button" className="wk-link-btn" onClick={() => setLinking(true)}>{t('cogitaEdit.entity.addLink')}</button>)}
      {writes && onePicker && (passage
        ? <PassagePick store={lib.store as never} marked={area.current === null ? '' : value.slice(area.current.selectionStart, area.current.selectionEnd).trim()} onClose={() => setPassage(false)} onMarkup={write} />
        : <button type="button" className="wk-link-btn" data-pick-open="" onClick={() => setPassage(true)}>{t('passagePick.button')}</button>)}
      {value.trim() !== '' && <div className="cg-card"><Markup text={value} onEntity={onOpen} lib={lib} /></div>}
    </span>
  );
}

/* -- Daneben -------------------------------------------------------------------------------- */

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="cg-card"><h3>{title}</h3>{children}</section>;
}

function Backlinks({ entity, onOpen }: { entity: Entity; onOpen: (id: string) => void }) {
  const t = useT();
  const { lib } = useCtx();
  const links = lib.backlinks(entity.id);
  /*
    2026-10-22 — dazu, was nicht über ein Verweisfeld zeigt (`library/refIndex.ts`):
    [[Wort|@…]] in einem Zapis, Powtórki, Przebiegi, Widoki, Zbiory, Texte des
    Skryptorium und Aussagen (Felder blocks) — aus allem, was dieser Tab offen hat.
  */
  const viaField = new Set(links.map((l) => l.from));
  const more = new Map<string, { hit: ReturnType<typeof moreHits>[number]; places: string[] }>();
  for (const hit of moreHits(entity.id)) {
    if (hit.from.id === entity.id || viaField.has(hit.from.id)) continue;
    /* 2026-12-25 — texts of the Scriptorium (and their deliveries) stand in „Where I spoke about this" (`TextsHere`), not here. */
    if (isSpoken(hit.from.kind, hit.store.libraryId)) continue;
    const row = more.get(hit.from.id) ?? { hit, places: [] };
    const place = whereText(hit);
    if (place !== '' && !row.places.includes(place)) row.places.push(place);
    more.set(hit.from.id, row);
  }
  if (links.length === 0 && more.size === 0) return null;
  const by = new Map<string, string[]>();
  for (const l of links) by.set(l.label, [...(by.get(l.label) ?? []), l.from]);
  return (
    <Section title={t('cogitaEdit.entity.backlinks')}>
      {[...by.entries()].map(([label, ids]) => (
        <div key={label}>
          <span className="cg-muted">{label}:</span>{' '}
          {ids.map((id, i) => <span key={id}>{i > 0 && ', '}<button type="button" className="cg-ref" onClick={() => onOpen(id)}><TexText text={entityNameTex(lib, id)} /></button></span>)}
        </div>
      ))}
      {more.size > 0 && (
        <div>
          <span className="cg-muted">{t('cogitaEdit.entity.mentions')}</span>{' '}
          {[...more.values()].map(({ hit, places }, i) => (
            <span key={hit.from.id}>
              {i > 0 && ', '}
              {lib.entity(hit.from.id) !== undefined
                ? <button type="button" className="cg-ref" onClick={() => onOpen(hit.from.id)}><TexText text={entityNameTex(lib, hit.from.id)} /></button>
                : <a className="cg-ref" href={hitHref(hit.from, hit.store)}>{hitTitle(hit.from, hit.store)}</a>}
              {places.length > 0 && <span className="cg-muted"> ({places.join('; ')})</span>}
            </span>
          ))}
        </div>
      )}
    </Section>
  );
}

/** Was im ganzen Tab auf einen Eintrag zeigt — Bibliotheken und Bazy wiedzy. */
const moreHits = (id: string) => referenceIndex(loadedStores(), isBooksStore).to(id);
/** A text of a Scriptorium or one of its deliveries: what `textsAbout` (`TextsHere`) lists. */
const isSpoken = (kind: string, libraryId: string): boolean => (kind === 'text' || kind === 'delivery') && openedLibraryKind(libraryId) === 'writing';

function EntityCards({ entity }: { entity: Entity }) {
  const t = useT();
  const { lib } = useCtx();
  const cards = useAsync(() => lib.cardsFor(entity.id, 'preview'), [entity.id, lib.revision]);
  if (cards === undefined) return <Section title={t('cogitaEdit.entity.cards')}><span className="wk-hint">{t('cogitaEdit.entity.counting')}</span></Section>;
  if (cards === null || cards.length === 0) return <Section title={t('cogitaEdit.entity.cards')}><span className="wk-hint">{t('cogitaEdit.entity.noCards')}</span></Section>;
  return (
    <Section title={t('cogitaEdit.entity.cardsN', { n: cards.length })}>
      <ul className="cg-muted">
        {/* 2026-11-01 — Frage und Antwort je eine Zeile, ihre Wzory gesetzt. */}
        {cards.slice(0, 12).map((c) => {
          const prompt = plainOf(c.prompt.map((p) => p.text).join(' '), 'inline');
          return <li key={c.key}>{prompt === '' ? t('cogitaEdit.entity.media') : <TexText text={prompt} />} → <strong><TexText text={answerText(c)} /></strong></li>;
        })}
      </ul>
    </Section>
  );
}

function Merge({ entity, onMerged }: { entity: Entity; onMerged: () => void }) {
  const t = useT();
  const { lib } = useCtx();
  const [other, setOther] = useState<string | null>(null);
  const { busy, failed, run } = useBusy();
  return (
    <Section title={t('cogitaEdit.entity.merge')}>
      <span className="wk-hint">{t('cogitaEdit.entity.mergeHint')}</span>
      <EntityPicker lib={lib} kinds={entity.kinds} value={other} onPick={setOther} placeholder={t('cogitaEdit.entity.mergeWhich')} />
      {other !== null && other !== entity.id && (
        <button type="button" className="wk-btn" disabled={busy} onClick={async () => {
          if (!(await askText(t('cogitaEdit.entity.askMerge', { other: entityName(lib, other), name: lib.label(entity) })))) return;
          void run(async () => { await lib.merge(entity.id, other); setOther(null); onMerged(); });
        }}>{busy ? t('cogitaEdit.entity.merging') : t('cogitaEdit.entity.mergeDo')}</button>
      )}
      {failed !== null && <p className="wk-error">{failed}</p>}
    </Section>
  );
}

function History({ entityId, onRestored }: { entityId: string; onRestored: () => void }) {
  const t = useT();
  const { lib, me } = useCtx();
  const [open, setOpen] = useState(false);
  const versions = useAsync(open ? () => loadVersions(lib.libraryId, entityId).then((r) => r.versions) : null, [open, entityId, lib.revision]);
  const { busy, failed, run } = useBusy();
  const keys = useMemo(() => (me === null ? null : areaKeys(me.ring, lib.areaId)), [me, lib.areaId]);
  return (
    <Section title={t('cogitaEdit.entity.history')}>
      {!open ? <button type="button" className="wk-link-btn" onClick={() => setOpen(true)}>{t('cogitaEdit.entity.showVersions')}</button>
        : versions === undefined ? <Loading lines={2} />
        : versions === null ? <span className="wk-hint">{t('cogitaEdit.entity.noHistory')}</span>
        : versions.length === 0 ? <span className="wk-hint">{t('cogitaEdit.entity.noVersions')}</span>
        : (
          <ul className="cg-muted">
            {versions.map((v) => (
              <li key={v.version} className="cg-row">
                <span>v{v.version} · {new Date(v.writtenAt).toLocaleString(t.locale, { dateStyle: 'medium', timeStyle: 'short' })}{v.byMe ? t('cogitaEdit.entity.byMe') : ''}</span>
                <button type="button" className="wk-link-btn" disabled={busy || keys === null} onClick={() => void run(async () => {
                  const doc = await openVersion(lib.libraryId, entityId, v.version, await keys!);
                  if (doc === null) throw new Error(t('cogitaEdit.entity.versionUnreadable'));
                  /* 2026-12-25 — the entry's names (`_ref`, `_refs`) stay, as on every save (`restoreVersion.ts`). */
                  await restoreVersion(lib, entityId, doc);
                  onRestored();
                })}>{t('cogitaEdit.entity.restore')}</button>
              </li>
            ))}
          </ul>
        )}
      {failed !== null && <p className="wk-error">{failed}</p>}
    </Section>
  );
}

/**
 * 2026-10-23 — EIN FELD `blocks`: was ein Eintrag sagt, in Bausteinen
 * (`library/BlocksEditor.tsx`); ein Verweis in einer Zelle wählt einen
 * Eintrag dieser Baza oder eine Quelle der Bibliothek. Darunter, was daraus
 * gerechnet wird: die Teza (der erste Satz) und ob sie eine Frage ist.
 */
function BlocksField({ field, raw, writes, onChange, label }: { field: FieldDef; raw: unknown; writes: boolean; onChange: (v: unknown) => void; label: ReactNode }) {
  const t = useT();
  const { lib } = useCtx();
  const blocks = blocksIn(raw, true);
  const thesis = thesisOf(blocks);
  const problem = thesisProblem(blocks);
  return (
    <fieldset className="cg" data-blocks-field={field.key}>
      <legend>{label}</legend>
      <BlocksEditor blocks={blocks} readOnly={!writes}
        onChange={(next) => onChange(next.length === 0 ? undefined : next.map(blockData))}
        shown={(ref) => { const e = lib.entity(ref); return { text: e === undefined ? t('cogitaEdit.entity.linkUnavailable') : entityName(lib, ref), readable: e !== undefined }; }}
        Picker={({ onPick }) => <><EntityPicker lib={lib} refs value={null} placeholder={t('cogitaEdit.entity.searchEntry')} onPick={(id) => { if (id !== null) onPick(id); }} /><PickButton kinds={SOURCE_KINDS} onSource={onPick} /></>} />
      <p className="lib-cm-lede">{t('cogitaEdit.entity.thesis')} {thesis === '' ? '—' : <>„<TexText text={thesis} />”</>}{isQuestion(blocks) ? t('cogitaEdit.entity.thesisQuestion') : ''}</p>
      {problem === 'missing' && blocks.length > 0 && <p className="wk-warn">{t('cogitaEdit.entity.thesisMissing')}</p>}
      {problem === 'long' && <p className="wk-warn">{t('cogitaEdit.entity.thesisLong', { n: THESIS_LIMIT })}</p>}
      <Says field={field} />
    </fieldset>
  );
}
