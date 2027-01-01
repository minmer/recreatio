/**
 * ORBIS TOWN — THE VIEW WITH ITS PLACES: reads where the houses stand, if the world keeps it, and lets whoever may change the world keep the places, lay the
 * town out anew (seen before it is kept) and go back to the arrangement before. Learners only see what is kept.
 */

import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../../../core/i18n';
import type { TownPlaces } from '../../store/town';
import type { MapHandle } from '../map/MapCanvas';
import { levelOf, townWorldOf } from './cities';
import { changeOf, complete, keptFrom, pack, unpack, type KeptTown } from './kept';
import { planAll } from './planner';
import { kindIn } from './settle';
import { TownView, type TownProps } from './TownView';

type Props = Omit<TownProps, 'kept' | 'level' | 'bar'> & { readonly places?: TownPlaces | undefined; readonly writes: boolean };
interface Draft { readonly kept: KeptTown; readonly houses: number; readonly moved: number }

export const Town = forwardRef<MapHandle, Props>(function Town({ places, writes, ...view }, ref) {
  const t = useT(), { index } = view, { world } = index;
  const [kept, setKept] = useState<KeptTown | null | undefined>(places?.head == null ? null : undefined);
  const [unread, setUnread] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<{ readonly done: number; readonly of: number } | 'saving' | null>(null);
  const [said, setSaid] = useState<{ readonly text: string; readonly wrong: boolean } | null>(null);
  const stop = useRef<AbortController | null>(null);
  useEffect(() => () => stop.current?.abort(), []);

  useEffect(() => {
    let alive = true; const head = places?.head ?? null;
    if (head === null || places === undefined) { setKept(null); return undefined; }
    void places.read(head).then((parts) => { if (!alive) return; const got = parts === null ? null : unpack(head, parts); setUnread(got === null); setKept(got); });
    return () => { alive = false; };
  }, [places]);

  const own = levelOf(world), shown = draft?.kept ?? kept ?? null, level = shown?.level ?? own;
  /* Houses that are new since the places were kept. */
  const fresh = useMemo(() => kept != null && !complete(world, kept, townWorldOf(index, kept.level, kept)), [kept, world, index]);

  /** `anew`: everything from the beginning; else what is kept stays and only new houses find a place. */
  const lay = async (variant: number, anew: boolean): Promise<Draft | null> => {
    const from = anew ? null : kept ?? null, town = townWorldOf(index, from?.level ?? own, from), of = town.cities.length; stop.current = new AbortController();
    setSaid(null); setBusy({ done: 0, of });
    const plans = await planAll(town, from, variant, (done) => setBusy({ done, of }), stop.current.signal); setBusy(null); if (plans === null) return null;
    const now = keptFrom(town, plans, variant, kindIn(index)); return { kept: now, ...changeOf(kept ?? null, now) };
  };
  const save = async (now: KeptTown, grown: boolean): Promise<void> => {
    if (places?.keep === undefined) return; setBusy('saving');
    const wrong = await places.keep({ ...pack(now), grown }); setBusy(null);
    if (wrong !== null) { setSaid({ text: wrong, wrong: true }); return; }
    setKept(now); setUnread(false); setDraft(null); setSaid({ text: t('orbisTown.places.done'), wrong: false });
  };
  const back = async (): Promise<void> => {
    if (places?.keep === undefined) return; setBusy('saving');
    const wrong = await places.keep('back'), parts = wrong === null && places.head !== null ? await places.read(places.head) : null; setBusy(null);
    if (wrong !== null) { setSaid({ text: wrong, wrong: true }); return; }
    setKept(parts === null ? null : unpack(places.head!, parts)); setUnread(parts === null); setDraft(null); setSaid({ text: t('orbisTown.places.wentBack'), wrong: false });
  };

  if (kept === undefined) return <p className="wk-note orb-wait" role="status">{t('orbisMap.three.wait')}</p>;
  const may = writes && places !== undefined, off = busy !== null, variant = draft?.kept.variant ?? kept?.variant ?? 0;
  const anew = async (v: number): Promise<void> => { const got = await lay(v, true); if (got !== null) setDraft(got); };
  const button = (label: string, main: boolean, act: () => void) => <button type="button" className={main ? 'wk-btn' : 'wk-btn wk-btn-line'} disabled={off} onClick={act}>{label}</button>;
  const panel = open && may && (
    <section className="orb-town-places" aria-label={t('orbisTown.places.title')} data-orb-places={draft !== null ? 'draft' : kept === null ? 'none' : 'kept'}>
      {draft !== null ? <p>{draft.moved === 0 ? t('orbisTown.places.same') : t('orbisTown.places.preview', { moved: draft.moved, houses: draft.houses })}</p>
        : <p>{t(unread ? 'orbisTown.places.unread' : kept === null ? 'orbisTown.places.none' : places.mine ? 'orbisTown.places.kept' : 'orbisTown.places.beneath')}</p>}
      {draft === null && kept !== null && kept.level !== own && <p>{t('orbisTown.places.level', { kept: kept.level, level: own })}</p>}
      {draft === null && fresh && <p>{t('orbisTown.places.fresh')}</p>}
      <p><small>{t('orbisTown.places.safe')}</small></p>
      <div className="orb-town-acts">
        {draft !== null && draft.moved > 0 && button(t('orbisTown.places.take'), true, () => void save(draft.kept, false))}
        {draft !== null && button(t('orbisTown.places.other'), false, () => void anew(variant + 1))}
        {draft !== null && button(t('orbisTown.places.leave'), false, () => setDraft(null))}
        {draft === null && (kept === null || fresh) && !unread && button(t('orbisTown.places.keep'), true, () => void lay(variant, kept === null).then((got) => (got === null ? undefined : save(got.kept, kept !== null))))}
        {draft === null && button(t('orbisTown.places.anew'), false, () => void anew(variant))}
        {draft === null && places.back && button(t('orbisTown.places.back'), false, () => void back())}
      </div>
      {busy !== null && <p role="status">{busy === 'saving' ? t('orbisTown.places.saving') : t('orbisTown.places.working', busy)}</p>}
      {said !== null && <p className={said.wrong ? 'wk-error' : 'wk-note'} role={said.wrong ? 'alert' : 'status'}>{said.text}</p>}
    </section>
  );
  return (
    <TownView
      ref={ref} {...view} level={level} kept={shown}
      bar={may && <button type="button" className="wk-btn wk-btn-line" aria-expanded={open} onClick={() => { setOpen((v) => !v); setDraft(null); setSaid(null); }} data-orb-places-open="">{t('orbisTown.places.button')}</button>}
    >{view.children}{panel}</TownView>
  );
});
