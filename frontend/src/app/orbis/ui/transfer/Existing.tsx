/** TAKE INTO ORBIS — what came out of this earlier world before: open it, compare it with the earlier world of today, take it away again.
    A world that was made by hand and only connected is never taken away here, only separated. */

import { useState } from 'react';

import { useT } from '../../../core/i18n';
import type { Me } from '../../../core/me';
import { holderOfMe } from '../../../cogita/holders';
import { partPath } from '../../../routes';
import { ask } from '../../../ui/dialogs';
import type { Layer } from '../../store/layer';
import { compare, type Difference, type Draft } from '../../transfer/map';
import { lossesOf, onlyConnected, originEntryOf, originOf, undo } from '../../transfer/keep';
import { wordsOf } from '../wordsOf';

export interface ExistingProps {
  readonly me: Me;
  readonly layer: Layer;
  /** The earlier world as it is now, drafted the same way as then. */
  readonly draftFor: (complete: boolean) => Promise<Draft>;
  readonly go: (path: string) => void;
  readonly onGone: (how: 'taken' | 'separated') => void;
}

export const titleOf = (layer: Layer, lang: string): string => wordsOf(layer.world.data.title, lang, layer.world.data.language) || layer.name;

export function Existing({ me, layer, draftFor, go, onGone }: ExistingProps) {
  const t = useT();
  const [found, setFound] = useState<readonly Difference[] | 'unreadable' | null>(null);
  const [busy, setBusy] = useState<'compare' | 'undo' | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const name = titleOf(layer, t.lang);
  const at = originEntryOf(layer)?.data.at ?? '', connected = onlyConnected(layer);

  const look = async () => {
    setBusy('compare');
    try {
      const origin = await originOf(layer);
      setFound(origin === null ? 'unreadable' : compare(origin.prints, (await draftFor(origin.complete)).prints));
    } catch { setFound('unreadable'); } finally { setBusy(null); }
  };

  const away = async () => {
    setBusy('undo');
    setFailed(null);
    try {
      if (connected) {
        if (!await ask({ title: t('orbisTransfer.separate.title', { name }), body: t('orbisTransfer.separate.says'), confirm: t('orbisTransfer.separate.yes'), cancel: t('orbisTransfer.separate.no') })) return;
        const apart = await undo(me.ring, layer);
        if (apart.ok) onGone('separated'); else setFailed(apart.message);
        return;
      }
      const lost = await lossesOf(me.ring, layer, holderOfMe(me));
      if (lost.above.length > 0) { setFailed(t('orbisTransfer.fault.above', { names: lost.above.join(', ') })); return; }
      const yes = await ask({
        title: t('orbisTransfer.undo.title', { name }), body: t('orbisTransfer.undo.says'),
        list: [
          ...(lost.changed ? [t('orbisTransfer.undo.changed')] : []),
          lost.answers === null ? t('orbisTransfer.undo.answersUnknown') : lost.answers === 0 ? t('orbisTransfer.undo.noAnswers') : t('orbisTransfer.undo.answers', { count: lost.answers }),
          t('orbisTransfer.undo.others'),
          ...(lost.unseen === 0 ? [] : [t('orbisTransfer.undo.unseen', { count: lost.unseen })])
        ],
        confirm: t('orbisTransfer.undo.yes'), cancel: t('orbisTransfer.undo.no'), danger: true
      });
      if (!yes) return;
      const gone = await undo(me.ring, layer);
      if (gone.ok) onGone('taken'); else setFailed(gone.message);
    } catch (e) { setFailed(e instanceof Error ? e.message : String(e)); } finally { setBusy(null); }
  };

  return (
    <article className="aut-box wk-box" data-tr-existing={layer.library}>
      <h3 className="wk-h3">{name}</h3>
      {at !== '' && <p><small>{t(connected ? 'orbisTransfer.existing.connected' : 'orbisTransfer.existing.made', { date: new Date(at).toLocaleDateString(t.lang) })}</small></p>}
      <div className="wk-actions">
        <button type="button" className="wk-btn aut-tap" onClick={() => go(partPath('orbis', layer.library))} data-tr-open="">{t('orbisTransfer.open')}</button>
        <button type="button" className="wk-link-btn aut-tap" disabled={busy !== null} onClick={() => void look()} data-tr-compare="">{t(busy === 'compare' ? 'orbisTransfer.existing.comparing' : 'orbisTransfer.existing.compare')}</button>
        {layer.writes && <button type="button" className="wk-link-btn aut-tap" disabled={busy !== null} onClick={() => void away()} data-tr-undo="">{t(connected ? 'orbisTransfer.separate.button' : busy === 'undo' ? 'orbisTransfer.undo.asking' : 'orbisTransfer.undo.button')}</button>}
      </div>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      {found !== null && <div role="status" data-tr-compared="">{found === 'unreadable' ? <p>{t('orbisTransfer.existing.unreadable')}</p> : <Differences found={found} />}</div>}
    </article>
  );
}

function Differences({ found }: { readonly found: readonly Difference[] }) {
  const t = useT();
  if (found.length === 0) return <p>{t('orbisTransfer.existing.same')}</p>;
  return (
    <>
      {(['added', 'changed', 'gone'] as const).map((what) => {
        const list = found.filter((d) => d.what === what);
        return list.length === 0 ? null : <details key={what}><summary>{t(`orbisTransfer.existing.${what}`, { count: list.length })}</summary><ul className="aut-list">{list.slice(0, 200).map((d) => <li key={d.id}>{d.name}</li>)}{list.length > 200 && <li aria-hidden="true">…</li>}</ul></details>;
      })}
      <p className="wk-note">{t('orbisTransfer.existing.compareSays')}</p>
    </>
  );
}
