/**
 * IN THE EARLIER WORLD — one quiet line. At the address of a tower, a question or a slide that came along: "This tower also stands in Orbis: open
 * it there", straight to its new place. Everywhere else: "Also in Orbis: …" with the worlds that came out of this one. Nothing came out of it:
 * silence. Nobody is ever sent there by itself — what is known stays with the earlier world. The panel of a tower on the map gets the same line
 * (`cogita/pointsHere/InOrbis.tsx`).
 */

import { useCallback, useEffect, useState } from 'react';

import { provideInOrbis } from '../../../cogita/pointsHere/InOrbis';
import { useT } from '../../../core/i18n';
import type { Ring } from '../../../core/keys';
import { useMe, useWho } from '../../../core/me';
import { orbisRows } from '../../../library/library';
import { partPath } from '../../../routes';
import { useOrbisOn } from '../../flag';
import { newPlacesOf, type Place } from '../../transfer/keep';
import { descendantsOf, whenCalm, type Descendant } from '../../transfer/memory';
import { wordsOf } from '../wordsOf';

const nameOf = (one: Descendant, lang: string): string => wordsOf(one.title, lang, one.language) || one.name;

export default function AlsoInOrbis({ libraryId, trail = [] }: { readonly libraryId: string; /** Where in the earlier world: `wpisy/<id>`, `swiat/…/wieza/<id>`. */ readonly trail?: readonly string[] }) {
  const on = useOrbisOn();
  const me = useMe(useWho());
  const [found, setFound] = useState<readonly Descendant[]>([]);
  const ring = me?.ring;
  useEffect(() => {
    setFound([]);
    if (!on || ring === undefined) return undefined;
    let alive = true;
    /* The rows of the list the page was opened with: nothing is asked for them again. */
    void descendantsOf(ring, orbisRows(), libraryId, whenCalm).then((list) => { if (alive) setFound(list); }, () => undefined);
    return () => { alive = false; };
  }, [on, ring, libraryId]);
  return found.length === 0 || ring === undefined ? null : <Lines ring={ring} libraryId={libraryId} found={found} trail={trail} />;
}

function Lines({ ring, libraryId, found, trail }: { readonly ring: Ring; readonly libraryId: string; readonly found: readonly Descendant[]; readonly trail: readonly string[] }) {
  const t = useT();
  const Line = useCallback(({ id }: { readonly id: string }) => { const places = usePlaces(ring, found, id); return places === null || places.length === 0 ? null : <Moved places={places} />; }, [ring, found]);
  useEffect(() => provideInOrbis(libraryId, Line), [libraryId, Line]);
  const places = usePlaces(ring, found, trail.slice(1).join('\n'));
  if (places === null) return null;
  if (places.length > 0) return <Moved places={places} />;
  return (
    <p data-also-in-orbis=""><small>
      {t('orbisTransfer.also')}{' '}
      {found.map((one, i) => <span key={one.library}>{i > 0 && ', '}<a className="wk-link" href={partPath('orbis', one.library)}>{nameOf(one, t.lang)}</a></span>)}
    </small></p>
  );
}

/** Where these old things (an address, its parts by lines) stand now; `null`: being looked up. */
function usePlaces(ring: Ring, found: readonly Descendant[], parts: string): readonly Place[] | null {
  const [places, setPlaces] = useState<{ readonly of: string; readonly list: readonly Place[] } | null>(null);
  useEffect(() => {
    if (parts === '') return undefined;
    let alive = true;
    void newPlacesOf(ring, found, parts.split('\n')).then((list) => { if (alive) setPlaces({ of: parts, list }); }, () => { if (alive) setPlaces({ of: parts, list: [] }); });
    return () => { alive = false; };
  }, [ring, found, parts]);
  return parts === '' ? [] : places?.of === parts ? places.list : null;
}

function Moved({ places }: { readonly places: readonly Place[] }) {
  const t = useT();
  const [first] = places as readonly [Place, ...Place[]];
  return (
    <p data-in-orbis={first.kind}><small>
      {t(`orbisTransfer.alsoHere.${first.kind}`)}{' '}
      {places.map((one, i) => <span key={one.library}>{i > 0 && ', '}<a className="wk-link" href={one.address} data-in-orbis-go={one.tower}>{places.length === 1 ? t('orbisTransfer.alsoHere.open') : nameOf(one.world, t.lang)}</a></span>)}
    </small></p>
  );
}
