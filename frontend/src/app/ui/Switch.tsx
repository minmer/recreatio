/**
 * 2026-12-24 (MOTION-ORDER M5) — ONE SWITCH FOR THE WHOLE APP: something is on or off (sound, map layers, full screen, films on the
 * device). The knob slides 18 px in 180 ms and stretches to 1.18 while pressed (`.mo-knob`, ui/moves.css: the knob is the switch's
 * direct child, as the rules there expect); "Animacje: ograniczone" changes it at once, "wyłączone" too. The words stand beside it and
 * a tap on them switches as well; the switch itself is one button (`role="switch"`) named by those words.
 * <code>
 *   on        the state (the owner keeps it; the switch never holds its own)
 *   label     the visible words (read aloud as the switch's name)
 *   note      a quieter second line under the words (optional)
 *   attrs     data-* attributes for checks, put on the button
 * </code>
 */

import { useId, type ReactNode } from 'react';

export function Switch({ on, onChange, label, note, disabled = false, className, attrs }: {
  on: boolean;
  onChange: (on: boolean) => void;
  label: ReactNode;
  note?: ReactNode;
  disabled?: boolean;
  className?: string;
  attrs?: Readonly<Record<string, string>>;
}) {
  const id = useId();
  const flip = () => { if (!disabled) onChange(!on); };
  return (
    <span className={`ui-switch-row${disabled ? ' is-off' : ''}${className === undefined ? '' : ` ${className}`}`}>
      <span className="ui-switch-words" id={id} onClick={flip}>
        <span className="ui-switch-label">{label}</span>
        {note !== undefined && note !== null && note !== '' && <span className="ui-switch-note">{note}</span>}
      </span>
      <button type="button" className="ui-switch" role="switch" aria-checked={on} aria-labelledby={id} disabled={disabled} onClick={flip} {...(attrs ?? {})}>
        <span className="mo-knob" aria-hidden="true" />
      </button>
    </span>
  );
}

export default Switch;
