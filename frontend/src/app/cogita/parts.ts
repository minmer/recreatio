/**
 * 2026-10-24 — COGITA IN ZWEI TEILEN: WIEDZA UND NAUKA.
 *
 * Dieselben Bazy wiedzy, derselbe Speicher — zwei Orte im Arbeitsbereich, nach dem, was man
 * dort tut:
 * <code>
 *   #/workspace/knowledge/&lt;baza&gt;/…   WIEDZA — sammeln, ordnen, verbinden, erkunden
 *       wpisy                         die Einträge: finden, öffnen, den Verweisen folgen, ändern; zeigen nach einem Sposób wyświetlania
 *       dodaj                         hinzufügen: ein einzelner Eintrag oder ein Sposób dodawania (mehrere verbundene auf einmal)
 *       schematy/rodzaje              Rodzaje wpisów — was es gibt, welche Felder und Verweise
 *       schematy/dodawanie            Sposoby dodawania — die Formularze dodawania
 *       schematy/wyswietlanie         Sposoby wyświetlania — was gezeigt wird und wie (die Widoki)
 *       tablice[/t/<board>… | /z/<issue> | /m/<card>]   (2026-12-28) boards, questions and cards of a base: where they were said (`boards/ui/BoardsPage.tsx`)
 *       ustawienia, json, do-zrobienia, propozycje, wejscia (Wejścia z Biblioteki), stare; wer nur liest: zaproponuj
 *   #/workspace/learn/&lt;baza&gt;/…       NAUKA — aus diesem Wissen lernen
 *       nauka                         was jetzt dran ist: Powtórki, Przebiegi
 *       swiat[/&lt;widok&gt;]              (2026-11-26) die Weltkarte als eigene Seite — mit den Klassen und „Na żywo" (`worldmap/WorldScreen.tsx`)
 *       sciezka                       (2026-10-27) die Reihenfolge des Lernens: Ebenen von den Grundlagen her (`LearningPath.tsx`)
 *       powtorki, przebiegi, sesje, zawody (2026-12-02: Pult und Leinwand der Zawody, `contest/`), postepy, klasy, przeglad
 *       lekcje[/&lt;opowieść&gt;]           (2026-12-26) die Stunden der Lehrerin: vorbereiten, beginnen (COGITA-ORDER.md, Paket 6)
 *       odcinki, arkusze[/<arkusz>[/druk[/klucz]]], zajecia (2026-12-11, Schichten: documentation/cogita-layers/DESIGN.md), karty (Szablony kart), grafiki (2026-11-26, Grafiken für mehrere Folien — `GraphicsTab.tsx`), mapa, nagrody (2026-11-02: punkty, seria, odznaki), ustawienia
 * </code>
 *
 * <b>2026-12-26 — hier stehen nur noch die ADRESSEN</b> (sie ändern sich nicht: Links in Texten, Seiten, Nachrichten leben jahrelang). Was
 * im Menü steht, für wen, in welcher Reihenfolge, und welche Adresse welchen Eintrag anmacht: `menu.ts`.
 *
 * Die drei Kategorien der Schematy sind unabhängig: ein Sposób dodawania darf Einträge
 * mehrerer Rodzaje anlegen, ein Sposób wyświetlania mehrere Rodzaje über ihre Verweise
 * zusammen zeigen, und kein Rodzaj braucht einen eigenen. Jeder Eintrag bleibt ohne beides
 * zu öffnen und zu ändern (Wpisy, Dodaj → pojedynczy wpis).
 *
 * <b>Alte Adressen</b> (`learn/<baza>/wpisy`, `…/schemat`, `…/schemat/formularz/<id>`,
 * `…/wpisy/dodaj/<id>`) führen auf die neuen (`cogitaTrail`): Links in Texten, Seiten,
 * Benachrichtigungen und der MCP-Schnittstelle bleiben gültig.
 */

import { viewPath } from '../routes';

export type CogitaPart = 'knowledge' | 'learn';

/** Die drei Schematy — das Wort in der Adresse; ihre Namen und Sätze stehen in „Einrichten" (`SET_UP`, `menu.ts`). */
export const SCHEMA_PARTS = ['rodzaje', 'dodawanie', 'wyswietlanie'] as const;
export type SchemaPart = (typeof SCHEMA_PARTS)[number];

export const KNOWLEDGE: ReadonlySet<string> = new Set(['wpisy', 'dodaj', 'schematy', 'schemat', 'json', 'do-zrobienia', 'propozycje', 'zaproponuj', 'stare', 'ustawienia', 'wejscia', 'tablice']);
/* 2026-11-22 — `klasy` (Klassen, ihre Planungen) gehört zur Nauka: `href('klasy', …)` führt dorthin. 2026-12-26 — `lekcje` (Stunden), `swiaty` (die Karte der Gruppe, `worlds/WorldsPage.tsx`). */
export const LEARN: ReadonlySet<string> = new Set(['nauka', 'swiat', 'sciezka', 'powtorki', 'przebiegi', 'sesje', 'zawody', 'postepy', 'mapa', 'karty', 'grafiki', 'nagrody', 'klasy', 'przeglad', 'odcinki', 'arkusze', 'zajecia', 'lekcje', 'swiaty']);

/** Zu welchem Teil ein Reiter gehört — `ustawienia` zu beiden (die Wiedza zuerst). */
export const partOfTab = (tab: string | undefined): CogitaPart | null =>
  tab === undefined ? null : KNOWLEDGE.has(tab) ? 'knowledge' : LEARN.has(tab) ? 'learn' : null;

/**
 * Ein Weg in einer Baza — alt oder neu — als Teil und Weg der neuen Ordnung.
 * <code>
 *   schemat                     → knowledge  schematy/rodzaje
 *   schemat/&lt;rodzaj&gt;            → knowledge  schematy/rodzaje/&lt;rodzaj&gt;
 *   schemat/formularz[/&lt;id&gt;]    → knowledge  schematy/dodawanie[/&lt;id&gt;]
 *   wpisy/dodaj/&lt;formularz&gt;     → knowledge  dodaj/&lt;formularz&gt;
 *   wpisy/nowy/&lt;rodzaj&gt;         → knowledge  dodaj/nowy/&lt;rodzaj&gt;
 *   karty, nauka, powtorki, …   → learn      (wie sie sind)
 * </code>
 */
export function cogitaTrail(tail: readonly string[], prefer: CogitaPart = 'knowledge'): { part: CogitaPart; tail: string[] } {
  const [first, second, ...rest] = tail;
  if (first === 'schemat') {
    if (second === 'formularz') return { part: 'knowledge', tail: ['schematy', 'dodawanie', ...rest] };
    return { part: 'knowledge', tail: ['schematy', 'rodzaje', ...(second === undefined ? [] : [second, ...rest])] };
  }
  if (first === 'wpisy' && second === 'dodaj') return { part: 'knowledge', tail: ['dodaj', ...rest] };
  if (first === 'wpisy' && second === 'nowy') return { part: 'knowledge', tail: ['dodaj', 'nowy', ...rest] };
  if (first === 'ustawienia') return { part: prefer, tail: [...tail] };
  return { part: partOfTab(first) ?? prefer, tail: [...tail] };
}

/** Die Adresse eines Ortes in einer Baza — im richtigen Teil, auch aus einem alten Weg. */
export function cogitaPath(libraryId: string, ...tail: readonly string[]): string {
  const { part, tail: next } = cogitaTrail(tail);
  return viewPath(part, libraryId, ...next);
}
