/**
 * DIE ARTEN DER ABSCHNITTE EINES WERKS (2026-12-06) — in Ustawienia: jede Art mit allen Feldern des Projektfelds
 * `passageKinds` (Schlüssel, Name, was sie sagt, Farbe, Zeichen am Rand, im Entwurf sichtbar, Verweise auf Quelle /
 * Teil / Eintrag mit ihren Regeln, höchstens N Verweise, was sie nicht enthalten darf) und die Art für Unmarkiertes
 * (`defaultKind`). Nichts davon ist fest verdrahtet: die Vorlage eines Werks bringt typische Arten mit, der Autor
 * ändert sie hier. Gespeichert über das Formular des Projekts (`ctx.setProject`, von selbst).
 */

import { useT, type T } from '../../core/i18n';
import { itemsOf, PASSAGE_COLOR_OPTIONS, str } from '../../library/libraryKinds';
import { KindChip } from './PassagePanel';
import { readPassageKinds, type PassageKind } from './workPassages';
import type { WorkCtx } from './WorkView';

type Item = Record<string, unknown>;
const keyOf = (v: string): string => v.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40);
const NEEDS = ['required', 'optional', 'none'] as const;
const FORBIDS = ['quote', 'cite'] as const;

export function PassageKindsPanel({ ctx }: { ctx: WorkCtx }) {
  const t = useT();
  const d = ctx.project.data;
  const ro = ctx.readOnly;
  const items = itemsOf(d, 'passageKinds');
  const read = readPassageKinds(d);
  const set = (next: Item[]) => ctx.setProject({ passageKinds: next });
  const change = (i: number, patch: Item) => set(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, by: -1 | 1) => {
    const j = i + by;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j]!, next[i]!];
    set(next);
  };
  const defaultKind = str(d, 'defaultKind');

  return (
    <section className="wk-form ws-kinds">
      <h2 className="wk-h2">{t('libraryKinds.project.fields.passageKinds.label')}</h2>
      <p className="lib-meta">{t('workSources.kinds.lead')}</p>
      {items.length === 0 && <p className="wk-empty">{t('workSources.kinds.none')}</p>}
      {items.map((k, i) => {
        const shown: PassageKind | undefined = read.find((r) => r.key === str(k, 'key').trim());
        const yes = (key: string) => str(k, key) === 'yes';
        const forbid = str(k, 'forbid').split(/[,;\s]+/u).filter((f) => f !== '');
        const toggleForbid = (f: string) => change(i, { forbid: (forbid.includes(f) ? forbid.filter((x) => x !== f) : [...forbid, f]).join(', ') });
        return (
          <fieldset key={i} className="ws-kind">
            <legend><KindChip kind={shown} keyName={str(k, 'name') || str(k, 'key') || t('workSources.kinds.newKind')} t={t} /></legend>
            <KindExample kind={shown} t={t} />
            <div className="lib-fields">
              <Line label={t('libraryKinds.passageKindItem.key.label')} value={str(k, 'key')} ro={ro} onChange={(v) => change(i, { key: keyOf(v) })} />
              <Line label={t('libraryKinds.passageKindItem.name.label')} value={str(k, 'name')} ro={ro} onChange={(v) => change(i, { name: v })} />
              <Line label={t('libraryKinds.passageKindItem.mark.label')} value={str(k, 'mark')} ro={ro} max={3} onChange={(v) => change(i, { mark: v.slice(0, 3) })} />
              <label className="wk-field">
                <span>{t('libraryKinds.passageKindItem.color.label')}</span>
                <select value={str(k, 'color')} disabled={ro} onChange={(e) => change(i, { color: e.target.value })}>
                  <option value="">{t('workSources.kinds.autoColor')}</option>
                  {PASSAGE_COLOR_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </label>
            </div>
            <label className="wk-field">
              <span>{t('libraryKinds.passageKindItem.says.label')}</span>
              <textarea rows={2} value={str(k, 'says')} disabled={ro} onChange={(e) => change(i, { says: e.target.value })} />
            </label>
            <div className="lib-fields">
              <Need label={t('libraryKinds.passageKindItem.source.label')} value={str(k, 'source')} ro={ro} onChange={(v) => change(i, { source: v })} t={t} />
              <Check label={t('libraryKinds.passageKindItem.sourcePlace.label')} on={yes('sourcePlace')} ro={ro} onChange={(v) => change(i, { sourcePlace: v ? 'yes' : 'no' })} />
              <Check label={t('libraryKinds.passageKindItem.sourceFullText.label')} on={yes('sourceFullText')} ro={ro} onChange={(v) => change(i, { sourceFullText: v ? 'yes' : 'no' })} />
            </div>
            <div className="lib-fields">
              <Need label={t('libraryKinds.passageKindItem.part.label')} value={str(k, 'part')} ro={ro} onChange={(v) => change(i, { part: v })} t={t} />
              <Check label={t('libraryKinds.passageKindItem.partEarlier.label')} on={yes('partEarlier')} ro={ro} onChange={(v) => change(i, { partEarlier: v ? 'yes' : 'no' })} />
              <Need label={t('libraryKinds.passageKindItem.entry.label')} value={str(k, 'entry')} ro={ro} onChange={(v) => change(i, { entry: v })} t={t} />
              <Check label={t('libraryKinds.passageKindItem.entryEarlier.label')} on={yes('entryEarlier')} ro={ro} onChange={(v) => change(i, { entryEarlier: v ? 'yes' : 'no' })} />
            </div>
            <div className="lib-fields">
              <label className="wk-field">
                <span>{t('libraryKinds.passageKindItem.maxRefs.label')}</span>
                <input type="number" min={0} value={typeof k.maxRefs === 'number' ? String(k.maxRefs) : str(k, 'maxRefs')} disabled={ro}
                  onChange={(e) => change(i, { maxRefs: e.target.value === '' ? '' : Number(e.target.value) })} />
              </label>
              <Check label={t('libraryKinds.passageKindItem.draft.label')} on={yes('draft')} ro={ro} onChange={(v) => change(i, { draft: v ? 'yes' : 'no' })} />
              {FORBIDS.map((f) => <Check key={f} label={t(`workSources.kinds.forbid.${f}`)} on={forbid.includes(f)} ro={ro} onChange={() => toggleForbid(f)} />)}
            </div>
            {!ro && (
              <div className="wk-actions">
                <button type="button" className="wk-link-btn" disabled={i === 0} onClick={() => move(i, -1)}>{t('workSources.kinds.up')}</button>
                <button type="button" className="wk-link-btn" disabled={i === items.length - 1} onClick={() => move(i, 1)}>{t('workSources.kinds.down')}</button>
                <button type="button" className="wk-link-btn wk-danger" onClick={() => set(items.filter((_, j) => j !== i))}>{t('common.delete')}</button>
              </div>
            )}
          </fieldset>
        );
      })}
      {!ro && (
        <div className="wk-actions">
          <button type="button" className="wk-btn wk-btn-small wk-btn-line" onClick={() => set([...items, { key: `kind${items.length + 1}`, name: '', source: 'optional', part: 'optional', entry: 'optional' }])}>
            {t('workSources.kinds.add')}
          </button>
        </div>
      )}
      <label className="wk-field">
        <span>{t('libraryKinds.project.fields.defaultKind.label')}</span>
        <select value={defaultKind} disabled={ro} onChange={(e) => ctx.setProject({ defaultKind: e.target.value })}>
          <option value="">{t('workSources.kinds.noDefault')}</option>
          {read.map((k) => <option key={k.key} value={k.key}>{k.name}</option>)}
        </select>
        <small className="lib-meta">{t('libraryKinds.project.fields.defaultKind.says')}</small>
      </label>
    </section>
  );
}

/** Wie die Art im Text aussieht: ein Satz mit der Hinterlegung und dem Zeichen am Rand. */
function KindExample({ kind, t }: { kind: PassageKind | undefined; t: T }) {
  const color = kind?.color ?? 'gray';
  return (
    <p className={`ws-kind-example pk-bar pk-bar-${color}`}>
      <span className={`pk-mark pk-c-${color}`} aria-hidden="true">{kind?.mark || '·'}</span>{' '}
      {t('workSources.kinds.exampleBefore')} <span className={`pk-sample pk-sample-${color}`}>{t('workSources.kinds.exampleMarked')}</span> {t('workSources.kinds.exampleAfter')}
    </p>
  );
}

function Line({ label, value, ro, max, onChange }: { label: string; value: string; ro: boolean; max?: number; onChange: (v: string) => void }) {
  return (
    <label className="wk-field">
      <span>{label}</span>
      <input value={value} disabled={ro} maxLength={max} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

function Check({ label, on, ro, onChange }: { label: string; on: boolean; ro: boolean; onChange: (v: boolean) => void }) {
  return <label className="pe-check"><input type="checkbox" checked={on} disabled={ro} onChange={(e) => onChange(e.target.checked)} /><span>{label}</span></label>;
}

function Need({ label, value, ro, onChange, t }: { label: string; value: string; ro: boolean; onChange: (v: string) => void; t: T }) {
  return (
    <label className="wk-field">
      <span>{label}</span>
      <select value={NEEDS.includes(value as (typeof NEEDS)[number]) ? value : 'optional'} disabled={ro} onChange={(e) => onChange(e.target.value)}>
        {NEEDS.map((n) => <option key={n} value={n}>{t(`libraryKinds.refNeeds.${n}`)}</option>)}
      </select>
    </label>
  );
}
