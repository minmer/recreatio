/**
 * 2026-12-26 — A PLACE NAME THAT CAN BE TAPPED (`[[Kock|map:51.6417,22.4417]]`, `library/placeLink.ts`): a quiet link with a small place
 * sign; a tap opens the map there, with the place and its name (a story may say names — a map in a question is another thing). While it is
 * open, what sounds stands still (`placePause.ts`). ×, Escape, "back" and a tap beside it close it, and everything goes on where it was.
 * The map (MapLibre) loads only now; without the internet one line says so, with a way back. One component for slides, the text of a
 * podcast (also read along), pages, texts.
 */

import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type SyntheticEvent } from 'react';

import { useBackStep } from '../../chat/backStep';
import { useT } from '../../core/i18n';
import { PLACE_ZOOM } from '../../library/placeLink';
import { Icon } from '../icons';
import { Modal } from '../Modal';
import { MAP_LAYERS, type LatLon, type MapSpec } from './mapSpec';
import { MapView } from './MapView';
import { holdSounds } from './placePause';
import './placeLink.css';

/** After this long without a map the line says that it does not load. */
const SLOW_MS = 8000;

export function PlaceLink({ at, zoom = PLACE_ZOOM, name, children }: {
  readonly at: LatLon;
  readonly zoom?: number;
  /** The name on the map. */
  readonly name: string;
  /** The words of the text. */
  readonly children: ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      {/* In the text read along a tap on a sentence plays from there: the place is its own tap. */}
      <button type="button" className="pl-link" title={t('visuals.place.open')} aria-haspopup="dialog" data-place={`${at[0]},${at[1]}`}
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
        {children}<span className="pl-sign" aria-hidden="true"><Icon name="place" /></span>
      </button>
      {open && <PlaceWindow at={at} zoom={zoom} name={name} onClose={close} />}
    </>
  );
}

const halt = (e: SyntheticEvent) => e.stopPropagation();

function PlaceWindow({ at, zoom, name, onClose }: { readonly at: LatLon; readonly zoom: number; readonly name: string; readonly onClose: () => void }) {
  const t = useT();
  const body = useRef<HTMLDivElement | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed' | 'slow'>(() => (typeof navigator !== 'undefined' && navigator.onLine === false ? 'slow' : 'loading'));
  /* What the map itself has said already (its own line). */
  const [said, setSaid] = useState(false);
  const spec = useMemo((): MapSpec => ({
    title: '', source: '', view: { center: at, zoom }, area: null, zoom: null, layers: MAP_LAYERS, style: 'plain', shapes: [{ kind: 'pin', at, label: name }]
  }), [at[0], at[1], zoom, name]); // eslint-disable-line react-hooks/exhaustive-deps

  useBackStep(onClose);
  useEffect(() => holdSounds(), []);

  useEffect(() => {
    if (state !== 'loading') return undefined;
    const timer = window.setTimeout(() => setState('slow'), SLOW_MS);
    return () => window.clearTimeout(timer);
  }, [state]);

  /* The keys belong to the map now: Escape closes only it, nothing below turns a page. */
  useEffect(() => {
    body.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      const inside = e.target instanceof Element && e.target.closest('[role="dialog"]')?.contains(body.current) === true;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); onClose(); } else if (!inside && e.key !== 'Tab') e.stopImmediatePropagation();
    };
    const box = body.current?.closest('[role="dialog"]') ?? null;
    const keep = (e: Event) => e.stopPropagation();
    window.addEventListener('keydown', onKey, true);
    box?.addEventListener('keydown', keep);
    return () => { window.removeEventListener('keydown', onKey, true); box?.removeEventListener('keydown', keep); };
  }, [onClose]);

  const trouble = state === 'failed' || state === 'slow';
  return (
    /* The window hangs at the end of the page, but its events rise through the text: they stop here (a sentence, a swipe, a tap that turns the page). */
    <span onClick={halt} onMouseDown={halt} onPointerDown={halt} onPointerMove={halt} onPointerUp={halt} onTouchStart={halt} onTouchMove={halt} onTouchEnd={halt} onWheel={halt} onKeyDown={halt}>
      <Modal title={name} onClose={onClose} wide>
        <div ref={body} className={`pl-map is-${state}`} tabIndex={-1} data-place-map={state}>
          <MapGuard onFail={() => setState('failed')}>
            <MapView spec={spec} size="full" onState={(s) => { setState(s === 'ready' ? 'ready' : 'failed'); setSaid(s !== 'ready'); }} />
          </MapGuard>
          {trouble && (
            <div className="pl-trouble">
              {!said && <p className="vm-failed" role="status">{t('visuals.place.trouble')}</p>}
              <button type="button" className="wk-btn" onClick={onClose}>{t('common.back')}</button>
            </div>
          )}
        </div>
      </Modal>
    </span>
  );
}

/** The map's program did not arrive (no internet): the window stays, the line says it. */
class MapGuard extends Component<{ readonly children: ReactNode; readonly onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(): void { this.props.onFail(); }
  render(): ReactNode { return this.state.failed ? null : this.props.children; }
}
