/**
 * 2026-12-20 — STORAGE ON THIS DEVICE (`#/workspace/account/urzadzenie`): what Recreatio keeps here so that it opens at once — the
 * sealed copies (`core/copies.ts`), the files (`core/keptFiles.ts`), whole worlds (`cogita/worldOffline.ts`) —, how much room it
 * takes, clearing it, and whether the app opens without the internet (`core/away.ts`, with its price said).
 */

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import { KeptWorlds, useKeptWorlds } from '../cogita/KeptWorlds';
import { refreshWorlds } from '../cogita/worldOffline';
import { sizeLabel } from '../cogita/media/mediaStore';
import { AWAY_HERE, setWantsAway, wantsAway } from '../core/away';
import { clearCopies, copiesSize } from '../core/copies';
import { rich, useT } from '../core/i18n';
import { tidyFiles } from '../core/keptFiles';
import { useMe } from '../core/me';
import { PRELOAD_MODES, setPreloadMode, usePreloadMode } from '../core/preload';
import { useOffline } from '../core/reach';
import { keepsKey, type Who } from '../core/session';
import { current as notifyNow, subscribe as notifySubscribe } from '../notify/notify';
import { setOrbisOn, useOrbisOn } from '../orbis/flag';
import { viewPath } from '../routes';
import { useCrumbs } from '../shell/crumbTrail';
import { toast } from '../ui/dialogs';
import { Loading } from '../ui/Loading';
import { PageHeader } from '../ui/PageHeader';
import { Switch } from '../ui/Switch';
import { Choice } from './Choice';

const marks = { a: (s: string, key: number) => <a key={key} className="wk-link" href={viewPath('account', 'bezpieczenstwo')}>{s}</a> };

interface Room { readonly answers: number; readonly files: number; readonly all: number | null }

/** 2026-12-26 (owner) — how much is loaded before it is opened (`core/preload.ts`), here on this device; without a choice: nothing. */
function PreloadChoice() {
  const t = useT();
  const mode = usePreloadMode();
  return (
    <section className="wk-box" aria-labelledby="storage-preload">
      <div className="wk-box-head"><h2 className="wk-box-title" id="storage-preload">{t('device.preload.title')}</h2></div>
      <div className="wk-box-body">
        <p>{t('device.preload.lede')}</p>
        <div className="ui-choices" role="radiogroup" aria-labelledby="storage-preload">
          {PRELOAD_MODES.map((one) => (
            <Choice key={one} name="preload" chosen={mode === one} title={t(`device.preload.${one}.title`)} onPick={() => setPreloadMode(one)}>{t(`device.preload.${one}.text`)}</Choice>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The switch for Orbis while it is being built (`orbis/flag.ts`) — shown to the operator only. */
function OrbisSwitch() {
  const t = useT();
  const { digest } = useSyncExternalStore(notifySubscribe, notifyNow);
  const on = useOrbisOn();
  if (digest?.duties?.reports.isOperator !== true) return null;
  return (
    <section className="wk-box" aria-labelledby="storage-orbis">
      <div className="wk-box-head"><h2 className="wk-box-title" id="storage-orbis">{t('app.view.orbis')}</h2></div>
      <div className="wk-box-body">
        <Switch on={on} onChange={setOrbisOn} label={t('device.orbis.label')} note={t('device.orbis.note')} attrs={{ 'data-orbis-switch': '' }} />
      </div>
    </section>
  );
}

export function StoragePage({ who }: { who: Who }) {
  const t = useT();
  useCrumbs([{ label: t('device.storage.title'), href: null }]);
  const may = keepsKey(who);
  const offline = useOffline();
  const [room, setRoom] = useState<Room | null>(null);
  const me = useMe(who) ?? null;
  const [away, setAway] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const worlds = useKeptWorlds(who.accountId);

  const look = useCallback(async () => {
    const [size, all] = await Promise.all([
      copiesSize(who.accountId),
      (navigator.storage?.estimate?.() ?? Promise.resolve({} as StorageEstimate)).then((r) => r.usage ?? null, () => null)
    ]);
    setRoom({ ...size, all });
  }, [who.accountId]);
  useEffect(() => { void look().catch(() => undefined); }, [look, worlds]);
  useEffect(() => {
    let alive = true;
    void wantsAway(who.accountId).then((on) => { if (alive) setAway(on); }, () => undefined);
    return () => { alive = false; };
  }, [who]);

  const clear = async () => {
    setBusy(true);
    await clearCopies(who.accountId).catch(() => undefined);
    await tidyFiles(Date.now(), 0).catch(() => undefined);
    await look().catch(() => undefined);
    setBusy(false);
    toast(t('device.storage.cleared'), { kind: 'ok' });
    /* What a kept world needs of the structure comes back by itself. */
    if (me !== null) void refreshWorlds(who, me, Number.MAX_SAFE_INTEGER).catch(() => undefined);
  };
  const choose = async (on: boolean) => {
    setAway(on);
    await setWantsAway(who, on).catch(() => { setAway(!on); toast(t('device.storage.awayFailed'), { kind: 'error' }); });
  };

  if (!may) {
    return (
      <div className="wk-narrow ui-page" data-storage="strict">
        <PageHeader title={t('device.storage.title')} />
        <p className="wk-note">{rich(t('device.storage.strict'), marks)}</p>
        <OrbisSwitch />
      </div>
    );
  }
  return (
    <div className="wk-narrow ui-page" data-storage="kept">
      <PageHeader title={t('device.storage.title')} meta={t('device.storage.lede')} />

      <PreloadChoice />

      <OrbisSwitch />

      {me !== null && <KeptWorlds who={who} me={me} droppable />}
      {worlds !== null && worlds.length === 0 && (
        <section className="wk-box" aria-labelledby="storage-worlds">
          <div className="wk-box-head"><h2 className="wk-box-title" id="storage-worlds">{t('device.storage.worlds')}</h2></div>
          <p className="wk-box-empty">{rich(t('device.storage.noWorlds'), { a: (s: string, key: number) => <a key={key} className="wk-link" href={viewPath('learn')}>{s}</a> })}</p>
        </section>
      )}

      <section className="wk-box" aria-labelledby="storage-copies">
        <div className="wk-box-head"><h2 className="wk-box-title" id="storage-copies">{t('device.storage.copies')}</h2></div>
        {room === null ? <div className="wk-box-body"><Loading lines={2} /></div> : (
          <>
            <div className="wk-line"><span className="wk-line-text"><span className="wk-line-title">{t('device.storage.answers')}</span><span className="wk-line-sub">{t('device.storage.answersSub')}</span></span><span className="wk-line-end">{sizeLabel(room.answers, t.locale)}</span></div>
            <div className="wk-line"><span className="wk-line-text"><span className="wk-line-title">{t('device.storage.files')}</span><span className="wk-line-sub">{t('device.storage.filesSub')}</span></span><span className="wk-line-end">{sizeLabel(room.files, t.locale)}</span></div>
            {room.all !== null && <div className="wk-line"><span className="wk-line-text"><span className="wk-line-title">{t('device.storage.all')}</span></span><span className="wk-line-end">{sizeLabel(room.all, t.locale)}</span></div>}
          </>
        )}
        <div className="wk-box-body">
          <p>{offline ? t('device.storage.clearOffline') : t('device.storage.clearHint')}</p>
          <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line" disabled={busy || offline} onClick={() => void clear()} data-storage-clear="">{t('device.storage.clear')}</button></div>
        </div>
      </section>

      {AWAY_HERE && away !== null && (
        <section className="wk-box" aria-labelledby="storage-away">
          <div className="wk-box-head"><h2 className="wk-box-title" id="storage-away">{t('device.storage.awayTitle')}</h2></div>
          <div className="wk-box-body">
            <label className="wk-check">
              <input type="checkbox" checked={away || (worlds ?? []).length > 0} disabled={(worlds ?? []).length > 0 || (offline && !away)} onChange={(e) => void choose(e.target.checked)} data-storage-away="" />
              <span>{t('device.storage.away')}</span>
            </label>
            <p className="wk-hint">{(worlds ?? []).length > 0 ? t('device.storage.awayByWorld') : t('device.storage.awayHint')} {t('device.storage.awayPrice')}</p>
          </div>
        </section>
      )}
    </div>
  );
}

export default StoragePage;
