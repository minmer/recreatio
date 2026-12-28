/**
 * VIELE NAGRANIA AUF EINMAL (2026-12-20) — aus Dateien werden Zeilen: ein Nagranie und das Transkript mit demselben Namen
 * gehören zusammen, Datum und Titel stehen oft schon im Namen. Ohne Browser prüfbar; speichern tut `CaptureMode.tsx`.
 *
 * <code>
 *   2026-08-02 XVIII niedziela.mp3  +  2026-08-02 XVIII niedziela.srt   →  eine Zeile, Datum und Titel aus dem Namen
 *   REC_0231.m4a                                                        →  Datum der Datei (zu prüfen), kein Titel
 * </code>
 */

import type { EntryData } from '../../library/libraryKinds';
import type { SaveInput } from '../../library/libraryStore';
import { newId } from '../../core/ids';
import { keyOf } from '../../core/dayMath';
import { itemsOf } from '../../library/libraryKinds';

/** Was an einer Datei zählt — `File` im Browser, ein einfaches Objekt in der Prüfung. */
export interface FileLike { readonly name: string; readonly type: string; readonly lastModified: number }

export interface CaptureGroup<F extends FileLike> { readonly name: string; readonly media: F[]; readonly text: F | null; readonly date: string; /** `false`: nur das Datum der Datei — ein Vorschlag. */ readonly sure: boolean; readonly title: string }

const TEXT_FILE = /\.(srt|vtt|txt|md|json)$/i;
const MEDIA_FILE = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|amr|3gp|mp4|m4v|mov|webm|mkv)$/i;
/* Worte, die nur sagen, was für eine Datei es ist. */
const NOISE = /(?:^|[\s_-])(transkrypt|transkrypcja|transcript|transkript|zapis|nagranie|recording|aufnahme|audio|video|dyktafon|voice|memo|rec|vid|mov|img|new|nowe|neue?)(?=$|[\s_\-\d.])/giu; // i18n-ignore — Worte in Dateinamen

const real = (y: number, m: number, d: number): string => {
  const at = new Date(y, m - 1, d);
  return y >= 1950 && y <= 2100 && at.getFullYear() === y && at.getMonth() === m - 1 && at.getDate() === d ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '';
};

/** Das Datum in einem Namen: 2026-08-02, 20260802, 2.08.2026 — leer: keines. */
export function dateIn(name: string): { date: string; rest: string } {
  for (const [re, order] of [[/(?<!\d)(\d{4})[-_. ]?(\d{2})[-_. ]?(\d{2})(?!\d)/, 'ymd'], [/(?<!\d)(\d{1,2})[-_.](\d{1,2})[-_.](\d{4})(?!\d)/, 'dmy']] as const) {
    const m = re.exec(name);
    if (m === null) continue;
    const date = order === 'ymd' ? real(Number(m[1]), Number(m[2]), Number(m[3])) : real(Number(m[3]), Number(m[2]), Number(m[1]));
    if (date !== '') return { date, rest: `${name.slice(0, m.index)} ${name.slice(m.index + m[0].length)}` };
  }
  return { date: '', rest: name };
}

/** Der Titel aus einem Namen: ohne Datum, ohne „nagranie_0231". */
export function titleIn(name: string): string {
  const words = dateIn(name.replace(/\.[^.]+$/, '')).rest.replace(/_/g, ' ').replace(NOISE, ' ').replace(/\s+/g, ' ').replace(/^[\s\-–.,()]+|[\s\-–.,(]+$/gu, '');
  /* Was danach nur noch Ziffern sind (eine Uhrzeit, eine laufende Nummer), ist kein Titel. */
  return /\p{L}{3}/u.test(words) ? words.slice(0, 200) : '';
}

const baseOf = (name: string): string => name.replace(/\.[^.]+$/, '').toLowerCase().replace(NOISE, ' ').replace(/[\s_-]+/g, ' ').trim();

export const isCaptureFile = (f: FileLike): boolean => TEXT_FILE.test(f.name) || MEDIA_FILE.test(f.name) || /^(audio|video)\//.test(f.type);

export function groupFiles<F extends FileLike>(files: readonly F[]): CaptureGroup<F>[] {
  const groups = new Map<string, { media: F[]; text: F | null }>();
  for (const f of files.filter(isCaptureFile)) {
    const at = baseOf(f.name) || f.name;
    const g = groups.get(at) ?? { media: [], text: null };
    /* Zwei Transkripte mit demselben Namen (.srt und .txt): das mit Zeiten gewinnt. */
    if (TEXT_FILE.test(f.name)) { if (g.text === null || /\.(srt|vtt|json)$/i.test(f.name)) g.text = f; } else g.media.push(f);
    groups.set(at, g);
  }
  return [...groups.values()].map((g) => {
    const lead = g.media[0] ?? g.text!;
    const named = dateIn(lead.name).date;
    return { name: lead.name, media: g.media, text: g.text, date: named || keyOf(new Date(lead.lastModified)), sure: named !== '', title: titleIn(lead.name) };
  }).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));
}

export interface CaptureSave {
  readonly title: string;
  readonly date: string;
  readonly kinds: readonly string[];
  readonly audience: readonly string[];
  readonly occasion: string;
  readonly place: string;
  /** Der gewählte Tag, wenn es nicht der des Datums ist (Samstagabend: der Sonntag). */
  readonly litDay: string;
  readonly litCycle: string;
  readonly transcript: string;
  /** The exact times of a subtitle file (`passages/cues.ts`). */
  readonly cues?: string;
  readonly url: string;
  readonly video: boolean;
  readonly recordings: readonly { readonly label: string; readonly file: unknown }[];
}

/**
 * EIN KAZANIE AUS EINEM NAGRANIE: der Text (noch ohne Plan und Treść — an ihm hängen Tags, Konspekt, Materialien) und sein
 * Wygłoszenie. Beide gehen in demselben Zapis; niemand muss vorher einen leeren Text anlegen.
 */
export function captureInputs(one: CaptureSave): { textId: string; inputs: SaveInput[] } {
  const textId = newId();
  const text: EntryData = {
    title: one.title.trim(), status: 'final', ...(one.date === '' ? {} : { date: one.date }), kinds: [...one.kinds], audience: [...one.audience],
    ...(one.litDay === '' ? {} : { litDay: one.litDay, litCycle: one.litCycle })
  };
  const delivery: EntryData = {
    texts: [textId], date: one.date, occasion: one.occasion.trim(), place: one.place.trim(), transcript: one.transcript, ...((one.cues ?? '') === '' ? {} : { cues: one.cues }),
    recordings: one.recordings.map((r, i) => ({ id: `n${i + 1}`, label: r.label, file: r.file })),
    ...(one.url.trim() === '' ? {} : { [one.video ? 'video' : 'audio']: one.url.trim() })
  };
  return { textId, inputs: [{ id: textId, kind: 'text', data: text }, { id: newId(), kind: 'delivery', data: delivery }] };
}

/** Ein weiteres Nagranie an ein Wygłoszenie. */
export const addRecording = (data: EntryData, file: unknown, label = ''): EntryData => {
  const list = itemsOf(data, 'recordings');
  let n = list.length + 1;
  while (list.some((r) => r.id === `n${n}`)) n += 1;
  return { recordings: [...list, { id: `n${n}`, label, file }] };
};
