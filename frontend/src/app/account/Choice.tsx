import type { ReactNode } from 'react';

/**
 * Eine Wahl, die aussieht wie eine Wahl.
 *
 * Kein Schalter: benannte Möglichkeiten untereinander, jede mit dem, was sie
 * kostet — als Karten mit einem Kreis (`ui-choice`). Ein Schalter zeigt nur
 * eine Seite und nennt die andere nicht.
 */
export function Choice({ name, chosen, title, onPick, children }: {
  name: string;
  chosen: boolean;
  title: string;
  onPick: () => void;
  children: ReactNode;
}) {
  return (
    <label className="ui-choice" data-chosen={chosen}>
      <input type="radio" name={name} checked={chosen} onChange={() => { if (!chosen) onPick(); }} />
      <span className="ui-choice-title">{title}</span>
      <span className="ui-choice-text">{children}</span>
    </label>
  );
}
