/**
 * MODUS „WAS DIE KLASSE SIEHT" (`ClassSelect.tsx`): die Lehrerin klickt Türme, Wege (Abschnitte) und die Tafeln der Fragen-Wege an, Ausgeblendetes grau. Solange er
 * läuft, ist er ausschliessend: nur Türme und Wege sind anklickbar, kein Ziel, keine Knöpfe, kein Abspielen, kein Rundgang. Auch ohne zu wählen trägt er die Klassen ins Menü ein („Widoczne dla klasy…").
 */

import type { ClassSelect } from '../ClassSelect';
import type { MapMode } from '../mapMode';

export function classSelectMode(sel: ClassSelect, opts: {
  /** Vor dem Wählen: was der Lernende gewählt hatte, fällt weg. */
  readonly beforeStart: () => void;
}): MapMode {
  const menu = { classes: sel.classes.map((c) => ({ key: c.areaId, label: c.name, onPick: () => { opts.beforeStart(); sel.start(c); } })) };
  if (!sel.active) return { id: 'classSelect', active: true, menu };
  return {
    id: 'classSelect',
    active: true,
    exclusive: true,
    draw: {
      lit: sel.lit, goal: null, tasks: null, under: null, hiddenLanes: sel.hiddenLanes
    },
    pick: {
      place: sel.pickPlace,
      section: sel.pickLane,
      sign: (id) => sel.pickSign([id])
    },
    bar: sel.bar,
    /* Aus dem Menü beginnt nichts anderes: keine Klassen zum Wählen, kein „Prowadź na żywo". */
    menu: { classes: [], live: null },
    menuLocked: true,
    suppress: { tour: true, invite: true, playback: true }
  };
}
