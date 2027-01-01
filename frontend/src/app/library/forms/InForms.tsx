/** FORMS — the box "In which arrangements": every arrangement and songbook that has this text, and whether it has these words or other ones. */
import { useMemo } from 'react';

import { useT } from '../../core/i18n';
import type { Ground } from '../versions/load';
import type { Version } from '../versions/version';
import { standings } from './standing';

/** `same`: versions with these very words; `others`: other versions of the same text. `not`: the place one is looking at. */
export function InForms({ same, others, ground, stamp, not }: { same: readonly Version[]; others: readonly Version[]; ground: Ground; stamp: string; not?: string }) {
  const t = useT();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => { const own = standings(same, ground); return [...own.map((s) => ({ ...s, same: true })), ...standings(others, ground).filter((s) => own.every((o) => o.place.id !== s.place.id)).map((s) => ({ ...s, same: false }))].filter((s) => s.place.id !== not); }, [same, others, ground, stamp, not]);
  if (rows.length === 0 && not !== undefined) return null;
  return (
    <section className="lib-box" data-ver="arrangements">
      <h2 className="lib-box-h">{t(not === undefined ? 'arrangements.in.title' : 'arrangements.in.also')}</h2>
      {rows.length === 0 ? <p className="ver-fact">{t('arrangements.in.none')}</p> : (
        <ul className="ver-list">{rows.map((s) => <li key={s.place.id} data-same={s.same}><a className="wk-link" href={s.href}>{s.title || t('common.untitled')}{s.number === '' ? '' : `, ${s.number}`}</a> <small className="ver-fact">· {t(s.same ? 'arrangements.in.same' : 'arrangements.in.other')}</small></li>)}</ul>
      )}
    </section>
  );
}
