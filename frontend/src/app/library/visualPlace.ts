/**
 * 2026-12-10 (Eigentümer: „ein Wykres in einer FRAGE darf die Antwort nicht verraten") — WO EINE GRAFIK STEHT. In einer Frage,
 * die man beantwortet (und in ihren Möglichkeiten), zeichnet ein ```plot ohne die Tabelle „Dane", ohne Zeiger mit Wert und ohne
 * die Formel in sichtbarem oder vorgelesenem Text — außer der Autor schaltet sie ein (`data: on`, `pointer: on`). Überall sonst
 * (Folien, Erklärung nach der Antwort, Texte) bleibt alles wie bisher, abschaltbar mit `data: off` / `pointer: off`.
 *
 * Ein eigenes, kleines Modul: die Karte setzt den Ort, ohne die Grafiken (lazy) zu laden.
 */

import { createContext } from 'react';

/** `true`: die Grafik steht in einer Frage, die man gerade beantwortet. */
export const VisualInQuestion = createContext(false);
