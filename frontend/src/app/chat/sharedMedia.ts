/**
 * 2026-12-06 — WAS IN EINEM GESPRÄCH GETEILT WURDE: Bilder und Filme, Dateien, Töne, Verweise —
 * für den Chat (alle Rozmowy, `ChatLog`) und die SMS (`SmsLog`) dasselbe.
 *
 * Wie Telegram („Shared media") und Messenger („Media, files and links"): eine Übersicht im
 * Menü ⋮ mit Reitern (`MediaShelf.tsx`) und eine Bildansicht, in der man von einem Bild (Film)
 * des Gesprächs zum nächsten wischt (`MediaViewer.tsx`) — beide mit „Pokaż w czacie".
 *
 * Der Verlauf sagt nur, was er hat: je Nachricht ihre Dateien (`ShelfFile`, mit dem Weg, sie zu
 * öffnen und zu speichern) und ihre Verweise. Daraus macht `shelfOf` die geordneten Listen.
 * Gezeigt wird, was vom Gespräch geladen ist; Früheres holt die Übersicht auf Wunsch nach.
 */

import { createContext } from 'react';

export type ShelfKind = 'image' | 'video' | 'audio' | 'voice' | 'file';

/** Eine Datei einer Nachricht — was der Verlauf über sie weiss, und wie man an sie kommt. */
export interface ShelfFile {
  /** Eindeutig im Gespräch (die Id des Anhangs, des MMS-Teils). */
  readonly key: string;
  readonly kind: ShelfKind;
  readonly name: string;
  readonly type: string;
  /** Bytes; `null`: unbekannt. */
  readonly size: number | null;
  /** Klein genug, um es von selbst zu holen (Vorschaubilder, die Nachbarn in der Ansicht). */
  readonly auto: boolean;
  /** Der Inhalt — `null`: nicht zu bekommen. Wer ihn mehrmals will, bekommt dasselbe (zwischengespeichert). */
  readonly open: () => Promise<Blob | null>;
  readonly save: () => Promise<void>;
}

/** Eine Datei mit ihrer Nachricht: von wem, wann, wo im Verlauf. */
export interface ShelfEntry extends ShelfFile {
  /** 2026-12-31 — a printed figure (`library/figures`): black lines without a ground of their own need a light one behind them. */
  readonly paper?: boolean;
  readonly messageKey: string;
  readonly at: number;
  readonly who: string;
}

export interface ShelfLink {
  readonly key: string;
  readonly messageKey: string;
  /** Wohin: eine Adresse, oder `#/…` für eine Seite der App selbst. */
  readonly href: string;
  /** Wie er in der Nachricht stand. */
  readonly text: string;
  readonly at: number;
  readonly who: string;
}

/** Was eine Nachricht beiträgt. */
export interface ShelfRow {
  readonly messageKey: string;
  readonly at: number;
  readonly who: string;
  readonly files: readonly ShelfFile[];
  readonly links: readonly { readonly href: string; readonly text: string }[];
}

/** Alles eines Gesprächs, jede Liste in der Zeitfolge (das Älteste zuerst, wie im Verlauf). */
export interface Shelf {
  /** Bilder und Filme — durch sie blättert die Ansicht. */
  readonly media: readonly ShelfEntry[];
  readonly files: readonly ShelfEntry[];
  /** Töne und Sprachnachrichten. */
  readonly sounds: readonly ShelfEntry[];
  readonly links: readonly ShelfLink[];
}

export function shelfOf(rows: readonly ShelfRow[]): Shelf {
  const media: ShelfEntry[] = [];
  const files: ShelfEntry[] = [];
  const sounds: ShelfEntry[] = [];
  const links: ShelfLink[] = [];
  const ordered = [...rows].sort((a, b) => a.at - b.at);
  for (const row of ordered) {
    for (const file of row.files) {
      const entry: ShelfEntry = { ...file, messageKey: row.messageKey, at: row.at, who: row.who };
      (file.kind === 'image' || file.kind === 'video' ? media : file.kind === 'file' ? files : sounds).push(entry);
    }
    row.links.forEach((link, i) => {
      links.push({ key: `${row.messageKey}#${i}`, messageKey: row.messageKey, href: link.href, text: link.text, at: row.at, who: row.who });
    });
  }
  return { media, files, sounds, links };
}

/**
 * Der Weg von einem Bild im Verlauf in die Ansicht des ganzen Gesprächs: der Verlauf stellt ihn
 * bereit, das Bild ruft ihn mit seinem Schlüssel. `false`: das Bild gehört nicht dazu — dann
 * öffnet es sich wie bisher allein.
 */
export const GalleryContext = createContext<((key: string) => boolean) | null>(null);

/**
 * 2026-12-29 — the files of this conversation do not open for whoever stands here (a link without a name reads only the words): why, and
 * what to press. They are then not asked for at all.
 */
export const FilesClosedContext = createContext<{ readonly say: string; readonly go: (() => void) | null } | null>(null);

/** Der Monat einer Zeit als Schlüssel einer Gruppe („2026-11"). */
export const monthKey = (at: number): string => {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/** Ein Blob aus einer data:-Adresse (die Teile einer MMS kommen so). */
export async function blobOfData(data: string | null): Promise<Blob | null> {
  if (data === null) return null;
  try { return await (await fetch(data)).blob(); } catch { return null; }
}

/** Wie ein Verweis heisst, wenn man nur auf ihn schaut: sein Rechner („allegro.pl"). */
export function hostOf(href: string): string {
  if (href.startsWith('#')) return '';
  try { return new URL(href).hostname.replace(/^www\./, ''); } catch { return ''; }
}
