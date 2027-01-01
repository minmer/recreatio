/** FORMS — a few plain words as a step of a document that is shown or printed. */
import type { ShowStep } from '../liturgy/show/steps';

export const plainLines = (text: string): string[] => text.split(/\n{2,}/).map((p) => p.replace(/\s+/g, ' ').trim()).filter((p) => p !== '');
export const wordsStep = (text: string, aside = false): ShowStep => ({ lines: [{ segs: [{ text, ...(aside ? { style: 'italic' as const } : {}) }] }] });
