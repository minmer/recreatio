/**
 * ORBIS — A WORLD THE SERVICE DOES NOT HAVE ANY MORE while this device still has a copy (`store/lost.ts`, `onlyHere`; DECISIONS D84): deleted,
 * or made after the backup from which the service was restored. The copy can be taken out; it goes from here only when somebody says so.
 */

import { useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import type { Ring } from '../../core/keys';
import { ask } from '../../ui/dialogs';
import type { LayerId } from '../core/types';
import { dropLayer } from '../store/copy';
import { newerCopy, onlyHere } from '../store/lost';
import { fileNameOf, TakeDocument } from './author/exporting';
import './author/author.css';
import { wordsOf } from './wordsOf';

export default function OnlyHere({ ring, layer: id, onGone }: { readonly ring: Ring | null; readonly layer: LayerId; readonly onGone: () => void }) {
  const t = useT();
  const [here, setHere] = useState<Awaited<ReturnType<typeof onlyHere>>>(null);
  const [missing, setMissing] = useState<readonly string[]>([]);
  useEffect(() => {
    let alive = true;
    void onlyHere(ring, id).then((got) => { if (alive) setHere(got); }, () => undefined);
    return () => { alive = false; };
  }, [ring, id]);
  if (here === null) return null;

  const { title, language, handle } = here.layer.world.data, world = wordsOf(title, t.lang, language);
  const make = async () => {
    const got = await newerCopy(here.stack, here.layer);
    setMissing((got?.missing ?? []).map((r) => wordsOf(r.title, t.lang, language)));
    return got?.documents ?? null;
  };
  const remove = async () => {
    if (!await ask({ title: t('orbisStore.gone.ask', { world }), body: t('orbisStore.gone.askBody'), confirm: t('orbisStore.gone.remove'), danger: true })) return;
    await dropLayer(id);
    onGone();
  };
  return (
    <section className="wk-box aut-box" data-orb-only-here="">
      <h2 className="wk-h2">{t('orbisStore.gone.title', { world })}</h2>
      <p>{t('orbisStore.gone.says')}</p>
      <TakeDocument label={t('orbisStore.gone.copy')} fileName={fileNameOf(handle, 'copy')} make={make} />
      {missing.length > 0 && <p className="wk-warn" role="status">{t('orbisStore.older.missing', { list: missing.join(', ') })}</p>}
      <button type="button" className="wk-btn wk-btn-quiet aut-tap" onClick={() => void remove()} data-orb-only-here-remove="">{t('orbisStore.gone.remove')}</button>
    </section>
  );
}
