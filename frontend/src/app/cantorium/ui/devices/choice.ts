/**
 * 2026-12-25 — THE DEVICES CHOSEN ON THIS COMPUTER, AND WHAT THE PERSON CHECKED (documentation/CANTORIUM.md "Recording engine"):
 * the input, its channel and the output for recording (the devices wizard sets them, the record mode reads them), and the person's
 * part of the "everything ready" check — closed headphones confirmed (for these devices), the last level check and the last room
 * tone of the wizard (they count for 12 hours). Kept in localStorage, never sent; the device profile with the measured latency is
 * `engine/devices.ts`'s. Browser glue around the pure `freshMarks`.
 */

import { profileFor, type StoredProfile } from '../../engine/devices';

const CHOICE_KEY = 'cantorium.choice.v1';
const MARKS_KEY = 'cantorium.marks.v1';
/** How long a level check and a room tone of the wizard count. */
const MARKS_HOURS = 12;

export interface DeviceChoice {
  /** null: the system's default device. */
  readonly inputId: string | null;
  readonly outputId: string | null;
  /** The input channel recorded (0-based). */
  readonly channel: number;
  readonly inputLabel?: string;
  readonly outputLabel?: string;
}

interface WizardMarks {
  readonly headphones?: { readonly at: string; readonly inputId: string | null; readonly outputId: string | null };
  readonly level?: { readonly at: string; readonly peakDb: number; readonly clipped: boolean };
  readonly roomTone?: { readonly at: string; readonly noiseDb: number; readonly humHz: number | null };
}

const read = <T,>(key: string): Partial<T> => {
  try {
    const raw = localStorage.getItem(key);
    const v = raw === null ? null : (JSON.parse(raw) as unknown);
    return typeof v === 'object' && v !== null ? v as Partial<T> : {};
  } catch {
    return {};
  }
};
const write = (key: string, value: unknown): void => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full: only this device forgets */ } };

const idOf = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);

export function loadChoice(): DeviceChoice {
  const c = read<DeviceChoice>(CHOICE_KEY);
  return {
    inputId: idOf(c.inputId), outputId: idOf(c.outputId), channel: typeof c.channel === 'number' && c.channel >= 0 ? Math.floor(c.channel) : 0,
    ...(typeof c.inputLabel === 'string' ? { inputLabel: c.inputLabel } : {}), ...(typeof c.outputLabel === 'string' ? { outputLabel: c.outputLabel } : {})
  };
}

export const saveChoice = (choice: DeviceChoice): void => write(CHOICE_KEY, choice);

export const loadMarks = (): WizardMarks => read<WizardMarks>(MARKS_KEY) as WizardMarks;

export const saveMarks = (marks: WizardMarks): void => write(MARKS_KEY, marks);

/** What of the marks still counts now for these devices. Pure. */
export function freshMarks(marks: WizardMarks, choice: Pick<DeviceChoice, 'inputId' | 'outputId'>, now: number): {
  readonly headphones: boolean;
  readonly level: { readonly peakDb: number; readonly clipped: boolean } | null;
  readonly roomTone: { readonly noiseDb: number; readonly humHz: number | null } | null;
} {
  const young = (at: string | undefined): boolean => at !== undefined && now - Date.parse(at) >= 0 && now - Date.parse(at) <= MARKS_HOURS * 3_600_000;
  const h = marks.headphones;
  return {
    headphones: h !== undefined && (h.inputId ?? null) === choice.inputId && (h.outputId ?? null) === choice.outputId,
    level: marks.level !== undefined && young(marks.level.at) ? { peakDb: marks.level.peakDb, clipped: marks.level.clipped } : null,
    roomTone: marks.roomTone !== undefined && young(marks.roomTone.at) ? { noiseDb: marks.roomTone.noiseDb, humHz: marks.roomTone.humHz } : null
  };
}

/** The device profile (measured latency) of the chosen devices, if this computer has one. */
export const profileOfChoice = (choice: DeviceChoice): StoredProfile | null =>
  profileFor(choice.inputId, choice.outputId, choice.inputLabel, choice.outputLabel);
