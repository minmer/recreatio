/**
 * EIN NEUES WERK, GEFÜHRT (2026-12-06) — eine Vorlage wählen (fertige und eigene), Name, Sprache, auf Wunsch für wen und
 * wozu → EINE Bestätigung → das Werk entsteht: das Projekt mit seinen Ebenen, ersten Teilen, Regeln, Vorlagen der
 * Einheiten und Arten der Abschnitte in einem Zapis, dann seine Baza wiedzy (Zweck „das Wissen eines Werks", die Arten
 * der Vorlage, dieses Skryptorium als Quelle), im Werk unter `knowledge` verlinkt. Danach öffnet sich die Übersicht des
 * Werks, deren Führung sagt: „Beschreibe das Ganze".
 *
 * <code>
 *   #/workspace/scriptorium/&lt;id&gt;/nowe-dzielo[/&lt;vorlage&gt;]     vorlage: ready:&lt;key&gt; oder own:&lt;eintrag&gt;
 * </code>
 */

import { useMemo, useState } from 'react';

import { applyImport, planImport } from '../../cogita/json';
import { CogitaLibrary } from '../../cogita/store';
import { newId } from '../../core/ids';
import { useT } from '../../core/i18n';
import type { Me } from '../../core/me';
import { WorkspaceError } from '../../core/session';
import { createLibrary, type OpenLibrary } from '../../library/library';
import { WORK_LANGS } from '../../library/libraryKinds';
import { storeOf, type LibraryStore } from '../../library/libraryStore';
import { viewPath } from '../../routes';
import { toast } from '../../ui/dialogs';
import { patchNode } from './workModel';
import { planNewWork, templateChoices, templateDoc, templateError, type TemplateChoice, type WorkLang } from './workCreate';

/**
 * DIE BAZA WIEDZY EINES WERKS anlegen: im Bereich des Skryptorium, mit dem Schema der Vorlage, dem Zweck „Wissen eines
 * Werks" und dem Skryptorium als Quelle. `schemaFailed`: die Baza steht, ihre Arten aber nicht (der Grund).
 */
export async function createWorkBase(me: Me, library: OpenLibrary, name: string, schema: Record<string, unknown> | null): Promise<{ baseId: string; schemaFailed: string | null }> {
  const baseId = await createLibrary(me.ring, library.areaId, name, 'knowledge');
  const kstore = storeOf(me.ring, { libraryId: baseId, areaId: library.areaId });
  await kstore.sync();
  const lib = new CogitaLibrary(kstore, true);
  let schemaFailed: string | null = null;
  if (schema !== null) {
    try {
      const plan = planImport(lib, schema);
      if ('error' in plan) schemaFailed = plan.error;
      else await applyImport(lib, plan, () => undefined);
    } catch (e) {
      schemaFailed = e instanceof Error ? e.message : String(e);
    }
  }
  const had = lib.settings().sources;
  await lib.saveSettings({ purpose: 'work', sources: [...had.filter((s) => s.id !== library.libraryId), { id: library.libraryId, kind: 'writing', name: library.name }] });
  return { baseId, schemaFailed };
}

const EMPTY = '';

export function NewWork({ me, store, library, preset }: { me: Me; store: LibraryStore; library: OpenLibrary; preset: string | null }) {
  const t = useT();
  const choices = useMemo(() => templateChoices(store.all()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, store.revision]);
  const [chosen, setChosen] = useState<string>(() => (preset !== null && choices.some((c) => c.id === preset) ? preset : choices[0]?.id ?? EMPTY));
  const [name, setName] = useState('');
  const [lang, setLang] = useState<WorkLang>(t.lang as WorkLang);
  const [audience, setAudience] = useState('');
  const [purpose, setPurpose] = useState('');
  const [knowledge, setKnowledge] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const choice: TemplateChoice | undefined = choices.find((c) => c.id === chosen);
  const doc = useMemo(() => (choice === undefined ? null : choice.doc(lang)), [choice, lang]);
  const docError = templateError(doc);
  const plan = useMemo(() => planNewWork({
    projectId: 'preview', name, lang, audience, purpose, template: templateDoc(doc), templateId: choice?.id ?? '',
    knowledge, knowledgeFallback: t('workOverview.new.knowledgeName', { name: name.trim() || t('workOverview.new.untitled') })
  }), [name, lang, audience, purpose, doc, choice, knowledge, t]);
  const count = (kind: string) => plan.saves.filter((s) => s.kind === kind).length;
  const levels = Array.isArray(plan.project.data.levels) ? (plan.project.data.levels as { name?: string }[]).map((l) => l.name ?? '').filter(Boolean) : [];

  if (!library.writes) return <p className="wk-note">{t('workOverview.new.readOnly')}</p>;

  const create = async () => {
    if (name.trim() === '' || docError !== null) return;
    setFailed(null);
    const projectId = newId();
    const real = planNewWork({
      projectId, name, lang, audience, purpose, template: templateDoc(doc), templateId: choice?.id ?? '',
      knowledge, knowledgeFallback: t('workOverview.new.knowledgeName', { name: name.trim() })
    });
    try {
      setBusy(t('workOverview.new.savingWork'));
      const saved = await store.saveAll([real.project, ...real.saves]);
      const project = saved.find((e) => e.id === projectId) ?? store.get(projectId);
      if (real.knowledge !== null && project !== undefined) {
        setBusy(t('workOverview.new.savingBase'));
        try {
          const made = await createWorkBase(me, library, real.knowledge.name, real.knowledge.schema);
          await store.save(patchNode(project, { knowledge: [{ base: made.baseId }] }));
          if (made.schemaFailed !== null) toast(t('workOverview.new.schemaFailed', { reason: made.schemaFailed }), { kind: 'error' });
        } catch (e) {
          /* Das Werk steht; die Übersicht sagt, dass ihm die Baza fehlt. */
          toast(t('workOverview.new.baseFailed', { reason: e instanceof WorkspaceError ? e.message : String(e) }), { kind: 'error' });
        }
      }
      window.location.hash = viewPath('scriptorium', library.libraryId, projectId);
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('workOverview.new.failed'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <form className="new-work wk-form" onSubmit={(e) => { e.preventDefault(); void create(); }}>
      <h1 className="wk-h1">{t('workOverview.new.title')}</h1>
      <p className="wk-lede">{t('workOverview.new.lede')}</p>

      <fieldset className="new-work-step">
        <legend>{t('workOverview.new.stepTemplate')}</legend>
        <ul className="shape-pick">
          {choices.map((c) => (
            <li key={c.id}>
              <button type="button" className={c.id === chosen ? 'shape-card is-on' : 'shape-card'} aria-pressed={c.id === chosen} onClick={() => setChosen(c.id)}>
                <span className="shape-name">{c.name || t('workOverview.new.untitled')}</span>
                <span className="shape-says">{c.says}</span>
                {c.own && <span className="new-work-own">{t('workOverview.new.own')}</span>}
              </button>
            </li>
          ))}
          <li>
            <button type="button" className={chosen === EMPTY ? 'shape-card is-on' : 'shape-card'} aria-pressed={chosen === EMPTY} onClick={() => setChosen(EMPTY)}>
              <span className="shape-name">{t('workOverview.new.empty')}</span>
              <span className="shape-says">{t('workOverview.new.emptySays')}</span>
            </button>
          </li>
        </ul>
        {docError !== null && <p className="wk-error">{t('workOverview.new.templateBroken', { reason: docError })}</p>}
      </fieldset>

      <fieldset className="new-work-step">
        <legend>{t('workOverview.new.stepName')}</legend>
        <label className="wk-field">
          <span>{t('workOverview.new.name')}</span>
          <input value={name} required placeholder={t('workOverview.new.namePlaceholder')} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="wk-field">
          <span>{t('workOverview.new.lang')}</span>
          <select value={lang} onChange={(e) => setLang(e.target.value as WorkLang)}>
            {WORK_LANGS.map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
          </select>
        </label>
        <details className="new-work-more">
          <summary>{t('workOverview.new.more')}</summary>
          <label className="wk-field">
            <span>{t('workOverview.new.audience')}</span>
            <textarea rows={2} value={audience} placeholder={t('workOverview.new.audiencePlaceholder')} onChange={(e) => setAudience(e.target.value)} />
          </label>
          <label className="wk-field">
            <span>{t('workOverview.new.purpose')}</span>
            <textarea rows={2} value={purpose} placeholder={t('workOverview.new.purposePlaceholder')} onChange={(e) => setPurpose(e.target.value)} />
          </label>
        </details>
        <label className="pe-check">
          <input type="checkbox" checked={knowledge} onChange={(e) => setKnowledge(e.target.checked)} />
          <span>{t('workOverview.new.withBase')}</span>
        </label>
      </fieldset>

      <section className="new-work-confirm">
        <h2 className="wk-h2">{t('workOverview.new.stepConfirm')}</h2>
        <ul className="work-plain">
          <li>{t('workOverview.new.willWork', { name: name.trim() || t('workOverview.new.untitled') })}</li>
          {levels.length > 0 && <li>{t('workOverview.new.willLevels', { levels: levels.join(' › ') })}</li>}
          {count('node') > 0 && <li>{t('workOverview.new.willParts', { count: count('node') })}</li>}
          {count('rule') > 0 && <li>{t('workOverview.new.willRules', { count: count('rule') })}</li>}
          {count('unittemplate') > 0 && <li>{t('workOverview.new.willUnitTemplates', { count: count('unittemplate') })}</li>}
          {plan.knowledge !== null && <li>{t('workOverview.new.willBase', { name: plan.knowledge.name })}</li>}
        </ul>
        {failed !== null && <p className="wk-error">{failed}</p>}
        <div className="wk-actions">
          <button type="submit" className="wk-btn" disabled={busy !== null || name.trim() === '' || docError !== null}>{busy ?? t('workOverview.new.create')}</button>
          <a className="wk-link-btn" href={viewPath('scriptorium', library.libraryId, 'projekty')}>{t('common.cancel')}</a>
        </div>
      </section>
    </form>
  );
}
