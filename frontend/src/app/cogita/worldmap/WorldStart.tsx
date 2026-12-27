/**
 * 2026-12-25 (owner: "If there is a map as a part of a module, as a part of the page, there should be start the map. It shouldn't be
 * automatically opening.") — THE WORLD MAP OF A VIEW, STARTED THE WAY ITS PLACE SAYS (`pages/mapStart.ts`). Every world map a page
 * module shows passes here (`LandscapeView` → a view with `landscape.style: "world"`): Widok, Krajobraz wiedzy, Klasa, Wybór nauki.
 *
 * <code>
 *   ask    a calm start card (the map's sign, one line, ONE button „Start the map"); nothing of the map runs in the module. The tap
 *          opens it as the game on the whole page at once (`MapStartsFull` 'now': the stage with its loading); leaving it (×, Esc,
 *          Back) unmounts it, the card stands again and the focus is back on its button.
 *   open   the whole page (`PageWhole`, `ctx.fill`) or a choice that opened it (Wybór nauki): at once as the game (`MapStartsFull`).
 *   null   outside page modules, and a map led by the teacher (`useFollowView`): as before, where it is placed.
 * </code>
 *
 * No movement of its own (the stage's change W1 carries the map in and out; the button presses with M1).
 */

import { useCallback, useContext, useEffect, useRef, useState, type Ref } from 'react';

import { useT } from '../../core/i18n';
import { MapIsPage, MapStart } from '../../pages/mapStart';
import { Icon } from '../../ui/icons';
import { useFollowView } from '../follow/followView';
import { MapFullLeave, MapPartOf, MapStartsFull, MapStays } from './mapCore';
import { WorldLandscape, type WorldLandscapeProps } from './WorldLandscape';
import './worldStart.css';

/** The calm card of a world map: its sign, one line, one button (a page module; 2026-12-26 — the tab "World map" too, `WorldScreen.tsx`). */
export function StartCard({ name, says, go, on, button, onGo }: { readonly name: string; readonly says: string; readonly go: string; readonly on: boolean; readonly button: Ref<HTMLButtonElement>; readonly onGo: () => void }) {
  return (
    <section className="cg-wm-start" data-world-start={on ? 'on' : 'ready'} aria-label={name}>
      <span className="cg-wm-start-sign" aria-hidden="true"><Icon name="map" /></span>
      <p className="cg-wm-start-says">{says}</p>
      <button ref={button} type="button" className="wk-btn cg-wm-start-go" onClick={onGo} data-world-start-go="">
        <Icon name="play" />{go}
      </button>
    </section>
  );
}

export function WorldStart(props: WorldLandscapeProps) {
  const t = useT();
  const asked = useContext(MapStart);
  const followed = useFollowView() !== null;
  const rule = followed ? null : asked;
  /* The map is the page, and nobody waits for its end (a choice that opened it does): nowhere to go back to. */
  const isPage = useContext(MapIsPage), choice = useContext(MapFullLeave) !== null;
  const [on, setOn] = useState(false);
  const leave = useCallback(() => setOn(false), []);
  const go = useRef<HTMLButtonElement | null>(null);
  const was = useRef(false);
  /* Back from the game: the focus where the hand left it (the stage gave it back to a button that was not there). */
  useEffect(() => {
    if (on) { was.current = true; return; }
    if (was.current) { was.current = false; go.current?.focus({ preventScroll: true }); }
  }, [on]);

  if (rule === null) return <WorldLandscape {...props} />;
  if (rule === 'open') {
    return (
      <MapStartsFull.Provider value>
        <MapStays.Provider value={isPage && !choice}><MapPartOf.Provider value={t('stage.backPage')}><WorldLandscape {...props} /></MapPartOf.Provider></MapStays.Provider>
      </MapStartsFull.Provider>
    );
  }
  const name = props.view.name.trim();
  return (
    <>
      <StartCard name={name === '' ? t('cogitaWorld.map.startMap') : name} says={t('cogitaWorld.map.startNote')} go={t('cogitaWorld.map.startMap')} on={on} button={go} onGo={() => setOn(true)} />
      {on && (
        <MapStartsFull.Provider value="now">
          <MapFullLeave.Provider value={leave}>
            {/* On the stage the module's own way to its whole window (`more`) has no place: the map is already the whole page. */}
            <MapPartOf.Provider value={t('stage.backPage')}><WorldLandscape {...props} more={null} /></MapPartOf.Provider>
          </MapFullLeave.Provider>
        </MapStartsFull.Provider>
      )}
    </>
  );
}
