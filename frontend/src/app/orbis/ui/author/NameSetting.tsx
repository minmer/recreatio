/**
 * ORBIS — THE OWNER RENAMES A WORLD, by hand and only here: no import changes a name (`core/keepsName.ts`). The short name stays, so
 * imports, references and progress are untouched. First the world (`store/save.ts`), then the name the lists show (the collection's).
 */

import { useState } from 'react';

import { useT } from '../../../core/i18n';
import type { Me } from '../../../core/me';
import { renameNow } from '../../store/rename';
import type { Stack } from '../../store/openStack';
import { wordsOf } from '../wordsOf';

export function NameSetting({ stack, me, reload }: { readonly stack: Stack; readonly me: Me; readonly reload: () => void }) {
  const t = useT();
  const { title, language } = stack.top.world.data;
  const now = wordsOf(title, t.lang, language);
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ readonly text: string; readonly wrong: boolean } | null>(null);
  const name = typed ?? now;

  const save = async () => {
    setBusy(true);
    setSaid(null);
    const got = await renameNow(stack.top, me.ring, name, t.lang);
    setBusy(false);
    if (got.kind === 'failed') { setSaid({ text: got.message, wrong: true }); return; }
    setSaid({ text: t(got.listsToo ? 'orbisAuthor.name.done' : 'orbisAuthor.name.listsNot'), wrong: false });
    reload();
  };

  return (
    <section className="aut-more" aria-label={t('orbisAuthor.name.title')} data-aut-name="">
      <form className="wk-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label className="wk-field">
          <span>{t('orbisAuthor.name.field')}</span>
          <input value={name} maxLength={200} disabled={busy} onChange={(e) => { setTyped(e.target.value); setSaid(null); }} />
          <small>{t('orbisAuthor.name.hint')}</small>
        </label>
        {name.trim() === '' && <p className="wk-note">{t('orbisAuthor.name.empty')}</p>}
        <button type="submit" className="wk-btn wk-btn-line aut-tap" disabled={busy || name.trim() === ''}>{t('orbisAuthor.name.save')}</button>
      </form>
      {said !== null && <p className={said.wrong ? 'wk-error' : 'wk-note'} role={said.wrong ? 'alert' : 'status'}>{said.text}</p>}
    </section>
  );
}
