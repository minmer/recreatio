/**
 * THE NAME OF WHOEVER LEADS (0170): the others see it only if that person wrote it down themselves. Put in as this browser knows it, changed
 * or left out as they like; until it is there, no page says that the names of those who lead are shown.
 */

import { useState, type FormEvent } from 'react';

import { areaKeys, setMemberName } from '../../chat/chat';
import { useT } from '../../core/i18n';
import { nameText } from '../../core/names';
import { Unreachable } from '../../core/session';
import type { AccountCaller } from '../caller';

export function LeaderName({ caller, roleId, onDone }: { readonly caller: AccountCaller; readonly roleId: string; readonly onDone: () => void }) {
  const t = useT();
  const me = caller.me.roles.find((r) => r.id.toLowerCase() === roleId.toLowerCase())?.id ?? roleId;
  const [name, setName] = useState(() => caller.me.names.get(me) ?? '');
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<'done' | 'offline' | 'failed' | null>(null);
  if (state === 'done') return null;

  const write = (e: FormEvent) => {
    e.preventDefault();
    const words = nameText(name);
    if (words === '') return;
    setBusy(true); setState(null);
    void areaKeys(caller.me.ring, caller.areaId, true)
      .then((keys) => setMemberName(caller.areaId, keys, me, words, me))
      .then(() => { setState('done'); onDone(); }, (x: unknown) => setState(x instanceof Unreachable ? 'offline' : 'failed'))
      .finally(() => setBusy(false));
  };
  return (
    <form className="gs-note" onSubmit={write} data-leader-name="">
      <label className="wk-field"><span>{t('groupEntry.mine.name')}</span><input value={name} maxLength={120} autoComplete="name" onChange={(e) => setName(e.target.value)} /></label>
      <p className="gs-hint">{t('groupEntry.leader.say')}</p>
      <div className="wk-actions"><button type="submit" className="wk-btn wk-btn-line" disabled={busy || name.trim() === ''}>{t('groupEntry.mine.write')}</button></div>
      {state !== null && <p className="wk-error" role="alert">{t(state === 'offline' ? 'groupEntry.offline' : 'groupEntry.failed')}</p>}
    </form>
  );
}
