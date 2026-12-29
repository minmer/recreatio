/**
 * ORBIS — THE SERVICE HAS AN OLDER STATE than this device (`store/older.ts`, DECISIONS D84): what happened, what would be missing, the newer
 * copy to take out first, and the step to go on with what the service has. For every layer of the world it concerns, also one beneath.
 */

import { useEffect, useState } from 'react';

import { useT, type T } from '../../core/i18n';
import { ask } from '../../ui/dialogs';
import { newerCopy, whatIsLost, type Lost } from '../store/lost';
import { takeService } from '../store/older';
import type { Layer } from '../store/layer';
import type { Stack } from '../store/openStack';
import { fileNameOf, TakeDocument } from './author/exporting';
import './author/author.css';
import { wordsOf } from './wordsOf';

/** One sentence: what only this device still has. */
function goneWords(lost: Lost | null, t: T): string {
  if (lost === null) return t('orbisStore.older.unknown');
  const list = (['towers', 'questions', 'regions'] as const).filter((what) => lost[what] > 0).map((what) => t(`orbisStore.older.${what}`, { count: lost[what] })).join(', ');
  const more = lost.atLeast ? ` ${t('orbisStore.older.least')}` : '';
  return `${list === '' ? t('orbisStore.older.same') : t('orbisStore.older.only', { list })}${more}`;
}

export default function OlderState({ stack, reopen, open = false }: { readonly stack: Stack; readonly reopen: () => void; readonly open?: boolean }) {
  return <>{stack.layers.filter((l) => l.older).map((l) => <OlderLayer key={l.library} stack={stack} layer={l} reopen={reopen} start={open} />)}</>;
}

function OlderLayer({ stack, layer, reopen, start }: { readonly stack: Stack; readonly layer: Layer; readonly reopen: () => void; readonly start: boolean }) {
  const t = useT();
  const { writes } = layer.access;
  const { title, language, handle } = layer.world.data;
  const [open, setOpen] = useState(start);
  const [lost, setLost] = useState<Lost | null | undefined>(undefined);
  const [missing, setMissing] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !writes) return undefined;
    let alive = true;
    void whatIsLost(layer).then((got) => { if (alive) setLost(got); }, () => { if (alive) setLost(null); });
    return () => { alive = false; };
  }, [open, writes, layer]);

  const make = async () => {
    const got = await newerCopy(stack, layer);
    setMissing((got?.missing ?? []).map((r) => wordsOf(r.title, t.lang, language)));
    return got?.documents ?? null;
  };
  const go = async () => {
    if (layer.behind === undefined) return;
    if (writes && !await ask({ title: t('orbisStore.older.ask'), body: `${goneWords(lost ?? null, t)} ${t('orbisStore.older.askBody')}`, confirm: t('orbisStore.older.take'), danger: true })) return;
    setBusy(true);
    setFailed(null);
    try { await takeService(layer.access, layer.behind); reopen(); } catch (e) { setFailed(t('orbisStore.older.failed', { why: e instanceof Error ? e.message : String(e) })); } finally { setBusy(false); }
  };

  const whole = layer.newer?.world.data.state === layer.world.data.state;
  return (
    <details className="wk-box orb-older" open={open} onToggle={(e) => setOpen(e.currentTarget.open)} data-orb-older={writes ? 'writes' : 'reads'}>
      <summary>{layer === stack.top ? t('orbisStore.older.title') : t('orbisStore.older.titleOf', { world: wordsOf(title, t.lang, language) })}</summary>
      <p>{t(whole ? 'orbisStore.older.says' : 'orbisStore.older.saysPart')} {t(writes ? 'orbisStore.older.author' : 'orbisStore.older.reader')}</p>
      {writes && <p role="status" data-orb-older-lost="">{lost === undefined ? t('orbisStore.older.comparing') : goneWords(lost, t)}</p>}
      {writes && layer.newer !== undefined && (
        <>
          <p>{t('orbisStore.older.first')}</p>
          <TakeDocument label={t('orbisStore.older.copy')} fileName={fileNameOf(handle, 'newer')} make={make} />
          {missing.length > 0 && <p className="wk-warn" role="status" data-orb-older-missing="">{t('orbisStore.older.missing', { list: missing.join(', ') })}</p>}
        </>
      )}
      <button type="button" className={`wk-btn aut-tap${writes ? ' wk-btn-quiet' : ''}`} disabled={busy || (writes && lost === undefined)} onClick={() => void go()} data-orb-older-take="">{t(writes ? 'orbisStore.older.take' : 'orbisStore.older.goOn')}</button>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </details>
  );
}
