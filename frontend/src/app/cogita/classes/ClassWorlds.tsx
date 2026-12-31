/** 2026-12-30 — the worlds of Orbis of a class, each with the way into it: on the page of the class and in the pupil's own list of classes. */

import { useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import { partPath } from '../../routes';
import { Icon } from '../../ui/icons';
import { worldsOfAccount, type ClassWorld } from './worldsOfClass';

export function WorldLinks({ worlds }: { readonly worlds: readonly ClassWorld[] }) {
  const t = useT();
  return (
    <>
      {worlds.map((w) => (
        <a key={w.libraryId} className="cl-home-class" href={partPath('orbis', w.libraryId)} data-class-world={w.libraryId}>
          <span className="cl-card-ic" aria-hidden="true"><Icon name="map" /></span>
          <span className="cl-card-text"><strong>{w.name}</strong><span>{t('people.things.world')}</span></span>
          <span className="wk-btn cl-go">{t('cogitaClass.home.learn')}<Icon name="next" /></span>
        </a>
      ))}
    </>
  );
}

/** For an account, from the numbers the class remembers. */
export default function ClassWorlds({ ids }: { readonly ids: readonly string[] }) {
  const [worlds, setWorlds] = useState<readonly ClassWorld[]>([]);
  const which = ids.join(' ');
  useEffect(() => {
    let alive = true;
    void worldsOfAccount(which === '' ? [] : which.split(' ')).then((found) => { if (alive) setWorlds(found); }, () => undefined);
    return () => { alive = false; };
  }, [which]);
  return <WorldLinks worlds={worlds} />;
}
