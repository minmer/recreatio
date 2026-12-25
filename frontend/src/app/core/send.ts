/**
 * P5 — WIE EIN BAUSTEIN SEINE ANFRAGE SCHICKT. Gewöhnlich gleich an den Dienst (`call`); beim Anlegen einer Gruppe aus
 * einem Bauplan sammelt `groups/groupCreate.ts` sie stattdessen ein und schickt alles, was Rechte trägt, in EINER
 * Anfrage (`POST /workspace/groups`): ganz oder gar nicht. Die Bausteine bleiben dieselben — nur der Weg hinaus ist
 * ein Parameter.
 */

export type Send = <T>(path: string, init?: RequestInit) => Promise<T>;
