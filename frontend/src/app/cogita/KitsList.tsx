/**
 * 2026-12-20 — NAUKA → WIĘCEJ → GRAFIKI: THE KITS OF THE SCENES, under the graphics. First the kits of this base (documents `kit`,
 * in the JSON "kits"), then those that come with the app — all of them plain JSON, to be read, copied and changed: a kind of part,
 * its ports, its equations, its states, its curves with their sources (`pages/motion/scene/kits.ts`). A kit of the app is
 * copied into the base to be changed; a scene then names the copy.
 */

import { useMemo, useState } from 'react';

import { useT } from '../core/i18n';
import { isObject, record } from '../core/jsonKit';
import { kitProblems } from '../pages/motion/scene/kitCheck';
import { kitName } from '../pages/motion/scene/kitRefs';
import { inWords, SHIPPED_KITS } from '../pages/motion/scene/kits';
import { ask } from '../ui/dialogs';
import { Icon } from '../ui/icons';
import { useBusy, useCtx } from './ui';

type Raw = Record<string, unknown>;
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** A name for a copy that no kit has yet. */
function freeRef(base: string, taken: ReadonlySet<string>): string {
  for (let i = 2; ; i += 1) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}

export function KitsList({ chosen, go }: { chosen: string | null; go: (...tail: string[]) => void }) {
  const t = useT();
  const { lib, writes } = useCtx();
  const own = lib.docs('kit');
  const { busy, failed, run } = useBusy();
  const copy = (name: string) => run(async () => {
    const taken = new Set(own.map((e) => text(e.data.ref) || text(e.data._ref)));
    const ref = freeRef(name, taken);
    const made = await lib.saveDoc('kit', { ...SHIPPED_KITS[name], ref });
    go('grafiki', made.id);
  });
  return (
    <section className="cg" data-kits={own.length}>
      <h3>{t('cogitaGraphics.kits.title')}</h3>
      <p className="cg-muted">{t('cogitaGraphics.kits.hint')}</p>
      {failed !== null && <p className="wk-error">{failed}</p>}
      <ul className="cg-graphics">
        {own.map((e) => {
          const id = e.id;
          return (
            <KitRow key={id} id={id} data={e.data as Raw} name={text(e.data.ref) || text(e.data._ref) || id} open={chosen === id} own={writes && lib.isOwn(id)}
              onOpen={() => go('grafiki', ...(chosen === id ? [] : [id]))} others={own.filter((k) => k.id !== id).map((k) => k.data as Raw)} />
          );
        })}
        {Object.entries(SHIPPED_KITS).map(([name, data]) => (
          <KitRow key={name} id={name} data={data} name={name} open={chosen === name} own={false} others={[]}
            onOpen={() => go('grafiki', ...(chosen === name ? [] : [name]))} onCopy={writes ? () => void copy(name) : undefined} busy={busy} />
        ))}
      </ul>
    </section>
  );
}

function KitRow({ id, data, name, open, own, others, busy = false, onOpen, onCopy }: {
  id: string; data: Raw; name: string; open: boolean; own: boolean; others: readonly Raw[]; busy?: boolean; onOpen: () => void; onCopy?: () => void;
}) {
  const t = useT();
  const { lib } = useCtx();
  const shipped = onCopy !== undefined || Object.prototype.hasOwnProperty.call(SHIPPED_KITS, id);
  const { _ref, ...plain } = data;
  const written = useMemo(() => JSON.stringify(plain, null, 2), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const [draft, setDraft] = useState(written);
  const [copied, setCopied] = useState(false);
  const act = useBusy();
  const kit = inWords(data) as Raw;
  const kinds = (Array.isArray(kit.kinds) ? kit.kinds : []).filter(isObject);
  const sources = (Array.isArray(kit.sources) ? kit.sources : []).filter(isObject);
  const problems = useMemo(() => {
    if (!open || shipped) return [];
    try { return kitProblems(JSON.parse(draft) as unknown, others); } catch { return [t('cogitaGraphics.badJson')]; }
  }, [open, shipped, draft, others, t]);
  const save = () => act.run(async () => {
    let parsed: unknown;
    try { parsed = JSON.parse(draft); } catch { throw new Error(t('cogitaGraphics.badJson')); }
    if (!isObject(parsed)) throw new Error(t('cogitaGraphics.badJson'));
    await lib.saveDoc('kit', parsed, id);
  });
  const remove = () => {
    void ask({ title: t('cogitaGraphics.kits.removeAsk', { name: kitName(data) || name }), body: t('cogitaGraphics.kits.removeSays'), confirm: t('common.delete'), danger: true })
      .then((yes) => { if (yes) void act.run(() => lib.remove(id)); });
  };
  const copyText = () => void navigator.clipboard?.writeText(own ? draft : written).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2000); }, () => undefined);
  return (
    <li className="cg-graphic" data-kit={name} data-kit-shipped={shipped ? '1' : '0'}>
      <button type="button" className="lib-row" onClick={onOpen} aria-expanded={open}>
        <span className="lib-row-title">{kitName(data) || name}<code className="cg-muted"> {shipped ? name : `@${name}`}</code></span>
        <span className="lib-row-meta">{shipped ? t('cogitaGraphics.kits.shipped') : t('cogitaGraphics.kits.own')}{' · '}{t('cogitaGraphics.kits.kinds', { count: kinds.length })}</span>
      </button>
      {open && (
        <div className="cg">
          {text(kit.about) !== '' && <p>{text(kit.about)}</p>}
          {kinds.length > 0 && <p className="cg-muted">{t('cogitaGraphics.kits.parts')}{' '}{kinds.map((k) => text(k.label) || text(k.name)).join(', ')}</p>}
          {sources.length > 0 && (
            <details>
              <summary>{t('cogitaGraphics.kits.sources', { count: sources.length })}</summary>
              <ul>
                {sources.map((s, i) => (
                  <li key={`${text(record(s).what)}-${i}`}>
                    {text(s.what)}: {text(s.value)} — {text(s.source)}
                    {s.verified !== true && <strong>{' '}{t('cogitaGraphics.kits.unverified')}</strong>}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <p className="cg-muted">{t('cogitaGraphics.kits.howToUse', { ref: shipped ? name : `@${name}` })}</p>
          <label className="wk-field"><span>{t('cogitaGraphics.kits.json')}</span>
            <textarea className="cg-graphic-json" rows={16} spellCheck={false} readOnly={!own} value={own ? draft : written} onChange={(e) => setDraft(e.target.value)} data-kit-json="" />
          </label>
          {problems.length > 0 && <ul className="wk-note" data-kit-problems={problems.length}>{problems.slice(0, 12).map((p) => <li key={p}>{p}</li>)}</ul>}
          <div className="wk-actions">
            {own && <button type="button" className="wk-btn" disabled={act.busy} onClick={() => void save()} data-kit-save="">{t('common.save')}</button>}
            {onCopy !== undefined && <button type="button" className="wk-btn" disabled={busy} onClick={onCopy} data-kit-copy=""><Icon name="plus" />{t('cogitaGraphics.kits.copyHere')}</button>}
            <button type="button" className="wk-btn wk-btn-line" onClick={copyText}>{copied ? t('common.copied') : t('cogitaGraphics.kits.copyJson')}</button>
            {own && <button type="button" className="wk-link-btn wk-danger-link" disabled={act.busy} onClick={remove}>{t('common.delete')}</button>}
          </div>
          {act.failed !== null && <p className="wk-error">{act.failed}</p>}
        </div>
      )}
    </li>
  );
}
