/**
 * 2026-12-25 — THE MIXER'S SMALL CONTROLS: a labelled slider with its value in words beside it (a double click puts the default back),
 * a section of a strip with its on/off switch (a section that is off shows its values dimmed and keeps them), and the meter that
 * follows the playhead (its fill is a CSS custom property set from outside, `--ct-mx-l` / `--ct-mx-r` 0…1 — it shows time, it is no
 * movement in the sense of M1–M9). No movement of their own.
 */

import { useId, type ReactNode } from 'react';
import { Switch } from '../../../ui/Switch';

export function Slider({ label, value, min, max, step, shown, onChange, fallback, disabled = false, vertical = false, attrs }: {
  label: ReactNode;
  value: number;
  min: number;
  max: number;
  step: number;
  /** The value in words (unit included). */
  shown: string;
  onChange: (value: number) => void;
  /** The default, put back by a double click. */
  fallback?: number;
  disabled?: boolean;
  vertical?: boolean;
  attrs?: Readonly<Record<string, string>>;
}) {
  const id = useId();
  return (
    <span className={`ct-mx-slider${vertical ? ' is-vertical' : ''}${disabled ? ' is-off' : ''}`}>
      <label htmlFor={id} className="ct-mx-slider-label">{label}</label>
      <output htmlFor={id} className="ct-mx-slider-value">{shown}</output>
      <input
        id={id} type="range" min={min} max={max} step={step} value={Math.max(min, Math.min(max, value))} disabled={disabled}
        aria-valuetext={shown}
        onChange={(e) => onChange(Number(e.target.value))}
        onDoubleClick={() => { if (fallback !== undefined) onChange(fallback); }}
        {...(attrs ?? {})}
      />
    </span>
  );
}

/** A part of the chain: its name and switch, a line of what it did, its controls. */
export function Section({ title, on, onToggle, did, children, attrs }: {
  title: string;
  on?: boolean;
  onToggle?: (on: boolean) => void;
  /** What the stage did to this track in the last mix (a short line). */
  did?: string | null;
  children?: ReactNode;
  attrs?: Readonly<Record<string, string>>;
}) {
  return (
    <section className={`ct-mx-section${on === false ? ' is-off' : ''}`} {...(attrs ?? {})}>
      <div className="ct-mx-section-head">
        {on === undefined || onToggle === undefined
          ? <h4 className="ct-mx-section-title">{title}</h4>
          : <Switch on={on} onChange={onToggle} label={<span className="ct-mx-section-title">{title}</span>} />}
      </div>
      {did !== undefined && did !== null && did !== '' && <p className="ct-mx-did">{did}</p>}
      {children !== undefined && <div className="ct-mx-section-body">{children}</div>}
    </section>
  );
}

/**
 * A level meter: the fill of the left (or only) bar is `--ct-mx-l`, of the right bar `--ct-mx-r` (0…1 over −60…0 dBFS); `data-clip="on"`
 * lights the clip mark. `refTo` gets the element to set them on (useMixer's frame loop). A picture, not a live value for screen
 * readers: the bar above the console says the loudness in words.
 */
export function Meter({ label, refTo, stereo = false }: { label: string; refTo: (el: HTMLElement | null) => void; stereo?: boolean }) {
  return (
    <span className={`ct-mx-meter${stereo ? ' is-stereo' : ''}`} role="img" aria-label={label} ref={refTo}>
      <span className="ct-mx-meter-bar is-l" />
      {stereo && <span className="ct-mx-meter-bar is-r" />}
      <span className="ct-mx-meter-clip" />
    </span>
  );
}
