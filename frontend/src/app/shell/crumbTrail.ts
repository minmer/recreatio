/**
 * Der Weg, der oben steht — von „Warsztat" bis zu dem, was gerade offen ist.
 *
 * <b>Warum er nicht aus der Adresse allein entsteht.</b> In der Adresse steht
 * eine Kennung: `#/workspace/areas/01a0ce70-…`. Ein Mensch liest darin nichts.
 * Was dort STEHEN soll, ist „Parafia > Schola" — und das weiss nur die Ansicht,
 * die die Bereiche ohnehin geladen hat. Der Kopf der Seite kann es nicht
 * ausrechnen, ohne jede Ansicht zu kennen, die es je geben wird.
 *
 * <b>Deshalb meldet die Ansicht ihren Weg an, statt dass der Kopf ihn holt.</b>
 * Der Kopf zeigt, was angemeldet ist. Ist nichts angemeldet, zeigt er den Teil,
 * den er selbst weiss — und das ist kein Fehlerfall, sondern der Normalfall für
 * jede Ansicht ohne Tiefe.
 *
 * <b>Ein Speicher ausserhalb von React, und kein Kontext.</b> Ein Kontext
 * zwänge einen Anbieter um die ganze Anwendung und liesse jede Ansicht beim
 * Zeichnen den Kopf mit-zeichnen. Hier meldet die Ansicht in einem Effekt an —
 * nach dem Zeichnen, wie es sich gehört — und nur der Kopf zeichnet neu.
 *
 * <b>Beim Verlassen wird abgemeldet.</b> Ohne das bliebe der Bereich im Kopf
 * stehen, während darunter längst die Rollen stünden: ein Weg, der auf etwas
 * zeigt, das man verlassen hat, ist schlimmer als gar keiner.
 */

import { useEffect, useSyncExternalStore } from 'react';
import { t as tNow } from '../core/i18n';

import { tilesPath, type Spot, isPart, partPath } from '../routes';

/** Eine Stufe des Weges. */
export interface Crumb {
  readonly label: string;

  /**
   * Wohin sie führt. `null` heisst: das ist die Stelle, an der wir stehen —
   * sie ist kein Verweis auf sich selbst.
   */
  readonly href: string | null;

  /**
   * Was auf DERSELBEN Stufe noch liegt — die Geschwister.
   *
   * <b>Das macht aus dem Weg ein Menü.</b> Wer in einem Unterbereich steht,
   * will meistens in den daneben, und nicht erst hinauf und wieder hinunter.
   * Fehlt es, ist die Stufe einfach ein Verweis.
   */
  readonly beside?: readonly { readonly label: string; readonly href: string }[];
}

type Listener = () => void;

let deep: readonly Crumb[] = [];
const listeners = new Set<Listener>();

const tell = () => { for (const one of listeners) one(); };

const subscribe = (listener: Listener): (() => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

/**
 * Was eine Ansicht INNERHALB ihrer selbst offen hat.
 *
 * Der Kopf setzt „Warsztat" und den Namen der Ansicht davor; hier steht nur,
 * was tiefer liegt.
 */
export const useDeepCrumbs = (): readonly Crumb[] =>
  useSyncExternalStore(subscribe, () => deep, () => deep);

/**
 * Den eigenen Weg anmelden — und beim Verlassen wieder abmelden.
 *
 * <b>`useEffect` und nicht beim Zeichnen.</b> Beim Zeichnen zu melden hiesse,
 * während des Zeichnens einer Ansicht eine andere neu zu zeichnen; React sagt
 * dazu zu Recht etwas.
 *
 * <b>Verglichen wird der INHALT, nicht die Kennung des Feldes.</b> Eine Ansicht
 * baut ihren Weg bei jedem Zeichnen neu; ginge es nach der Kennung, meldete
 * jedes Zeichnen eine Änderung an und der Kopf zeichnete endlos mit.
 */
export function useCrumbs(mine: readonly Crumb[]): void {
  const same = JSON.stringify(mine);

  useEffect(() => {
    deep = JSON.parse(same) as readonly Crumb[];
    tell();

    return () => {
      deep = [];
      tell();
    };
  }, [same]);
}

/* -- Der ganze Weg, und wohin der Pfeil zeigt ------------------------------

   Beides rechnet und zeichnet nichts, und beides ist der Weg, auf dem man
   sich durch den Arbeitsplatz bewegt. In einer Zeichnung liesse es sich nur
   von dort aus pruefen — und ein Pfeil, der eine Stufe zu weit springt, faellt
   niemandem auf, ausser dem, der ihn gerade gedrueckt hat.
   ------------------------------------------------------------------------ */

/**
 * Die STUFEN, die in der Adresse stehen, und darunter, was die Ansicht
 * angemeldet hat.
 *
 * <b>Die letzte Stufe ist nie ein Verweis.</b> Ein Link auf die Stelle, auf
 * der man steht, sieht aus wie ein Weg weiter und ist keiner — deshalb wird
 * er hier abgeraeumt und nicht bei jedem Aufrufer einzeln.
 */
export function trailOf(spot: Spot, deep: readonly Crumb[], t: (key: string) => string = tNow): readonly Crumb[] {
  /*
   * 2026-10-16 — DER WEG BEGINNT BEI DER ANSICHT. „Warsztat" davor war der
   * Weg nach Hause; den trägt jetzt die Seitenleiste, die immer da ist. Der Weg
   * erscheint erst ab der zweiten Stufe (`Crumbs`): „Formularze › Bierzmowanie".
   */
  const out: Crumb[] = [];

  if (spot.kind === 'tiles') out.push({ label: t('shell.nav.home'), href: null });

  if (spot.kind === 'view') {
    /* The parts of Cogita stand under its name (which is no place of its own) once there is a way to show. */
    if (isPart(spot.view) && deep.length > 0) out.push({ label: 'Cogita', href: null }); // i18n-ignore: name
    out.push({ label: t(spot.view === 'learn' ? 'app.view.learnEarlier' : spot.view === 'import' ? 'importPage.title' : `app.view.${spot.view}`), href: partPath(spot.view) });
    out.push(...deep);
  }

  if (spot.kind === 'stray') {
    out.push({ label: t('shell.nav.home'), href: tilesPath() }, { label: spot.word, href: null });
  }

  return out.map((crumb, at) =>
    at === out.length - 1 ? { ...crumb, href: null } : crumb);
}

/**
 * Wohin der Pfeil zeigt: EINE Stufe hinauf, nicht nach Hause.
 *
 * <b>Er stand vorher im Inhalt und fuehrte immer auf die Kacheln.</b> Aus
 * einem Unterbereich war das ein Sprung ueber alles hinweg, was dazwischen
 * liegt — und wer einen Schritt zurueck wollte, musste sich den ganzen Weg
 * wieder hinunterklicken.
 *
 * <b>`null` heisst: es gibt keine Stufe darueber</b>, und dann steht kein
 * Pfeil da. Einer, der nirgendwohin fuehrt, ist schlimmer als keiner.
 */
export const stepUp = (trail: readonly Crumb[]): string | null => {
  for (let at = trail.length - 2; at >= 0; at -= 1) {
    const href = trail[at].href;
    if (href !== null) return href;
  }
  return null;
};
