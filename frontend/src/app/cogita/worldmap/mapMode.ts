/**
 * 2026-11-24 (Eigentümer: „dieselbe Karte in verschiedenen Lagen wiederverwenden") — DER VERTRAG EINES MODUS DER WELTKARTE.
 *
 * Die Karte selbst (`mapCore.ts` + `regions/RegionsView.tsx`) zeichnet die Insel, führt die Kamera, nimmt Klicks und Überfahren an, trägt das Menü
 * (☰), Vollbild und Seite. WAS sie in einer Lage zeigt und was ein Klick dort tut, sagt ein MODUS — je Lage eine Datei in `modes/`:
 *
 * <code>
 *   contestPickMode   (2026-12-02) Türme für Zawody wählen (gewählte leuchten, die anderen grau)
 *   classSelectMode   die Lehrerin wählt, was eine Klasse sieht (alles anklickbar, Ausgeblendetes grau)
 *   followViewMode    Schüler / Leinwand folgen (Kamera von aussen, nichts bedienbar)
 *   followHostMode    die Lehrerin führt die Klasse live (die Kamera und das Gewählte gehen hinaus)
 *   teacherMode       „Prowadzę": Prowadź tutaj / Zadaj über Türmen, die Zadania, der Teil der Klasse im Menü
 *   authorMode        wer die Baza schreibt: Hinweise zur Karte, Fehler der Wege zu einer Frage
 *   learnerMode       der Lernende: Ansicht, Ziel, geführter Weg (die Grundlage, zuletzt); seine Knöpfe über Türmen: `learnerButtons`
 * </code>
 *
 * <b>Zusammensetzen</b> (`composeModes`): die Modi stehen nach Vorrang in einer Liste (der erste zuerst); ein inaktiver zählt nicht.
 * <list>
 *   <item>Zeichnen (`draw`): je Schlüssel gilt der ERSTE aktive Modus, der ihn setzt (auch `null` ist gesetzt: „nichts").</item>
 *   <item>Knöpfe über einem Ding (`buttons`, `buttonsFor`): die Knöpfe des Lernenden reichen alle Modi umgebaut weiter — der unterste
 *     zuerst, der oberste zuletzt.</item>
 *   <item>Klicks (`pick`, `intercept`): der Griff des ersten AUSSCHLIESSENDEN Modus (`exclusive`: Wahl für eine Klasse, für Zawody) nimmt
 *     Klicks auf Türme und Wege; solange er läuft, ist sonst nichts anklickbar.</item>
 *   <item>Leisten (`banner` über den Bedienelementen, `bar` vor dem Menü, `overlay` nach dem Menü, `tools` bei den Reglern, `below` unter
 *     der Karte, `onMap` auf ihr): alle, in der Reihenfolge der Liste.</item>
 *   <item>Unterdrücken (`suppress`): ODER über alle aktiven Modi (Rundgang, Einladung, Abspielen, Vollbild).</item>
 *   <item>Kamera: `follow` vom ersten Modus, der sie vorgibt (dann ist sie gesteuert); `onCamera` aller Modi, die sie senden.</item>
 *   <item>Menü: die Einträge, die einen Modus BEGINNEN (`classes`, `live`, `contest`), kommen von allen Modi — sperrt ein Modus das
 *     Menü (`menuLocked`), nur von ihm (`live` und `contest` vom ersten, der es setzt). Der Teil der Klasse (`classBody`, `teaching`) bleibt immer.</item>
 * </list>
 *
 * Eine neue Lage der Karte (etwa die Planung einer Stunde) ist ein neuer Modus — eine Datei, keine Änderung an der Karte.
 */

import { createElement, Fragment, type ReactNode } from 'react';

import type { SharedCam } from '../follow/followModel';
import type { TowerButton } from './WorldPillars';

/** Ein Ding auf der Karte, dem Knöpfe gehören (die Art wie gewählt: auch Haus und Gabelung). */
export interface MapThing { readonly kind: string; readonly id: string }

/** Was ein Modus der Zeichnung vorgibt — dieselben Namen wie die Eigenschaften der Karte (`RegionsView`). */
interface MapDraw {
  /** Die Ansicht (Co umiem, Do odkrycia, …) oder die Wahl: nur diese Orte farbig, die anderen grau. `null`: alle. */
  readonly lit: ReadonlySet<string> | null;
  readonly goal: string | null;
  readonly tasks: ReadonlySet<string> | null;
  /** Unter dem Bild der Karte (der Weg Schritt für Schritt). */
  readonly under: ReactNode;
  readonly hiddenLanes: ReadonlySet<string> | null;
}

/** Was ein Modus unterdrückt (für die anderen und für die Karte). */
interface MapSuppress {
  /** Kein Rundgang (und ein laufender endet). */
  readonly tour?: boolean;
  /** Keine Frage „Vollbild, Seite oder hier?". */
  readonly invite?: boolean;
  /** Kein Abspielen dessen, was sich änderte (und kein Halten). */
  readonly playback?: boolean;
  /** Kein „Pełny ekran" im Menü (der Modus braucht die Karte, wie sie ist). */
  readonly full?: boolean;
}

/** Ein Eintrag des Menüs, den ein Modus beiträgt (z. B. die Klassen, für die man wählt). */
interface MapMenuPick { readonly key: string; readonly label: string; readonly onPick: () => void }

interface MapMenuPart {
  /** „Widoczne dla klasy…": die Klassen zum Wählen. */
  readonly classes?: readonly MapMenuPick[];
  /** „Prowadź klasę na żywo": an/aus und die Klassen. */
  readonly live?: { readonly on: boolean; readonly onStop: () => void; readonly classes: readonly MapMenuPick[] } | null;
  /** 2026-12-02 — „Zawody…": Zawody über Türme dieser Karte anlegen (`contest/ContestSetup.tsx`). */
  readonly contest?: MapMenuPick | null;
  /** Der Teil der Klasse (Prowadzę / Uczę się). */
  readonly classBody?: ReactNode;
  readonly teaching?: boolean;
}

/** Die Kamera: vorgegeben (gefolgt) oder gemeldet (geführt). */
interface MapCamera {
  /** Die Kamera kommt von aussen — nichts lässt sich bedienen (`WorldPillars.following`). */
  readonly follow?: SharedCam | null;
  /** 2026-12-07 — `follow` stellt die Kamera nur hin (selbst erkunden): danach bedient man sie selbst. */
  readonly free?: boolean;
  /** Jede Änderung der Kamera geht an diesen Modus. */
  readonly onCamera?: (cam: SharedCam) => void;
}

export interface MapPick {
  /** Ein Turm. */
  readonly place?: (id: string) => void;
  readonly section?: (id: string) => void;
  /** Eine Frage-Weg-Tafel (ein Wegweiser) der Insel: die Wege, die sie trägt. */
  readonly sign?: (pathId: string) => void;
}

export interface MapMode {
  readonly id: string;
  readonly active: boolean;
  /** Ausschliessend: Klicks, für die der Modus keinen Griff hat, gehen an niemanden darunter. */
  readonly exclusive?: boolean;
  readonly draw?: Partial<MapDraw>;
  readonly pick?: MapPick;
  /** Die Knöpfe eines Dings umbauen (etwa „Prowadź tutaj" vor denen des Lernenden). */
  readonly buttons?: (thing: MapThing, own: readonly TowerButton[]) => readonly TowerButton[];
  /** Über den Bedienelementen (etwa „Na żywo"). */
  readonly banner?: ReactNode;
  /** In den Bedienelementen vor dem Menü (etwa die Leiste der Wahl für eine Klasse). */
  readonly bar?: ReactNode;
  /** In den Bedienelementen nach dem Menü (etwa die Zadania der Klasse). */
  readonly overlay?: ReactNode;
  /** Bei den Reglern unter der Karte (etwa „Lage neu"). */
  readonly tools?: ReactNode;
  /** Unter der Karte (etwa die Hinweise für Schreibende). */
  readonly below?: ReactNode;
  /** Auf der Karte, über ihrem Bild (etwa die Karte des Rundgangs). */
  readonly onMap?: ReactNode;
  readonly menu?: MapMenuPart;
  /** Aus dem Menü beginnt nur dieser Modus etwas (die Klassen und „Na żywo" der anderen fallen weg). */
  readonly menuLocked?: boolean;
  readonly camera?: MapCamera;
  readonly suppress?: MapSuppress;
  /** Klassen am Wirt der Karte (`cg-wm-host …`) und Daten-Attribute (für Stil und Fahrten). */
  readonly hostClass?: string;
  readonly hostData?: Readonly<Record<string, string>>;
}

interface ComposedModes {
  /** Je Schlüssel der Wert des ersten aktiven Modus, der ihn setzt; `undefined`: keiner. */
  readonly draw: Partial<MapDraw>;
  /** Die Leisten aller Modi an ihrem Platz (je Modus ein Teil mit seinem Schlüssel; nichts: `null`). */
  readonly banner: ReactNode;
  readonly bar: ReactNode;
  readonly overlay: ReactNode;
  readonly tools: ReactNode;
  readonly below: ReactNode;
  readonly onMap: ReactNode;
  readonly menu: Required<Omit<MapMenuPart, 'classBody'>> & Pick<MapMenuPart, 'classBody'>;
  readonly camera: { readonly follow: SharedCam | null; readonly following: boolean; readonly onCamera: ((cam: SharedCam) => void) | undefined };
  readonly suppress: Required<MapSuppress>;
  readonly hostClass: string;
  readonly hostData: Readonly<Record<string, string>>;
  /** Die aktiven Modi (in der Reihenfolge des Vorrangs). */
  readonly active: readonly string[];
  /** Die Knöpfe eines Dings: alle aktiven Modi bauen die eigenen um (der unterste zuerst, der oberste zuletzt) — wie früher bei den Knöpfen über dem Turm. */
  readonly buttonsFor: (thing: MapThing, own: readonly TowerButton[]) => readonly TowerButton[];
  /** Der Griff des ersten ausschliessenden Modus (Wahl für eine Klasse, für Zawody): Türme und Wege gehen dorthin; sonst `null`. */
  readonly intercept: { readonly place?: (id: string) => void; readonly section?: (id: string) => void; readonly sign?: (pathId: string) => void } | null;
}

const DRAW_KEYS: readonly (keyof MapDraw)[] = ['lit', 'goal', 'tasks', 'under', 'hiddenLanes'];
const has = (o: object | undefined, key: string): boolean => o !== undefined && Object.prototype.hasOwnProperty.call(o, key);
const shown = (b: ReactNode): boolean => b !== undefined && b !== null && b !== false;

/** Die Modi zusammensetzen — nach den Regeln oben. Rein (ohne React), geprüft in `scripts/app-mapmode-check.mjs`. */
export function composeModes(list: readonly (MapMode | null | undefined)[]): ComposedModes {
  const modes = list.filter((m): m is MapMode => m != null && m.active);
  const draw: Record<string, unknown> = {};
  for (const key of DRAW_KEYS) {
    const at = modes.findIndex((m) => has(m.draw, key));
    if (at < 0) continue;
    draw[key] = (modes[at].draw as Record<string, unknown>)[key];
  }
  const lockers = modes.filter((m) => m.menuLocked === true);
  const starters = lockers.length > 0 ? lockers : modes;
  const liveFrom = starters.find((m) => has(m.menu, 'live'));
  const contestFrom = starters.find((m) => has(m.menu, 'contest'));
  const bodyFrom = modes.find((m) => m.menu?.classBody !== undefined);
  const followFrom = modes.find((m) => has(m.camera, 'follow'));
  const senders = modes.map((m) => m.camera?.onCamera).filter((f): f is (cam: SharedCam) => void => f !== undefined);
  /* Je Modus ein Teil mit dem Namen des Modus als Schlüssel: kommt ein Modus dazu, bleiben die anderen, wie sie sind. */
  const slot = (key: 'banner' | 'bar' | 'overlay' | 'tools' | 'below' | 'onMap'): ReactNode => {
    const parts = modes.filter((m) => shown(m[key])).map((m) => createElement(Fragment, { key: m.id }, m[key]));
    return parts.length === 0 ? null : parts;
  };
  const any = (key: keyof MapSuppress) => modes.some((m) => m.suppress?.[key] === true);
  return {
    draw: draw as Partial<MapDraw>,
    banner: slot('banner'),
    bar: slot('bar'),
    overlay: slot('overlay'),
    tools: slot('tools'),
    below: slot('below'),
    onMap: slot('onMap'),
    menu: {
      classes: starters.flatMap((m) => m.menu?.classes ?? []),
      live: liveFrom?.menu?.live ?? null,
      contest: contestFrom?.menu?.contest ?? null,
      ...(bodyFrom === undefined ? {} : { classBody: bodyFrom.menu?.classBody }),
      teaching: modes.some((m) => m.menu?.teaching === true)
    },
    camera: {
      follow: followFrom?.camera?.follow ?? null,
      following: followFrom !== undefined && followFrom.camera?.free !== true,
      onCamera: senders.length === 0 ? undefined : senders.length === 1 ? senders[0] : (cam) => { for (const s of senders) s(cam); }
    },
    suppress: { tour: any('tour'), invite: any('invite'), playback: any('playback'), full: any('full') },
    hostClass: modes.map((m) => m.hostClass).filter((c): c is string => c !== undefined && c !== '').join(' '),
    hostData: Object.assign({}, ...modes.map((m) => m.hostData ?? {})) as Record<string, string>,
    active: modes.map((m) => m.id),
    buttonsFor: (thing, own) => [...modes].reverse().reduce<readonly TowerButton[]>((acc, m) => (m.buttons === undefined ? acc : m.buttons(thing, acc)), own),
    intercept: ((): ComposedModes['intercept'] => {
      const m = modes.find((x) => x.exclusive === true);
      if (m === undefined) return null;
      const place = m.pick?.place, section = m.pick?.section, sign = m.pick?.sign;
      return { ...(place === undefined ? {} : { place: (id: string) => place(id) }), ...(section === undefined ? {} : { section }), ...(sign === undefined ? {} : { sign }) };
    })()
  };
}
