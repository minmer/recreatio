/**
 * PROPOSALS — YES, NO, LATER: a note of one person on one device. It names proposals by a short sum of ids, so it says nothing about the library, and
 * nothing but this page ever reads it.
 */
export const ANSWERS = ['yes', 'no', 'later'] as const;
export type Answer = (typeof ANSWERS)[number];
export type Marks = Readonly<Record<string, Answer>>;

const slot = (account: string): string => `rc.proposals.${account}`;
const isAnswer = (v: unknown): v is Answer => ANSWERS.includes(v as Answer);
export const onlyAnswers = (raw: unknown): Marks => (typeof raw !== 'object' || raw === null ? {} : Object.fromEntries(Object.entries(raw).filter((x): x is [string, Answer] => /^[a-zA-Z]+-[a-z0-9]+$/.test(x[0]) && isAnswer(x[1]))));

export function readMarks(account: string): Marks { try { return onlyAnswers(JSON.parse(localStorage.getItem(slot(account)) ?? '{}')); } catch { return {}; } }
/** `false`: this device has no room for it. */
export function keepMarks(account: string, marks: Marks): boolean {
  try { if (Object.keys(marks).length === 0) localStorage.removeItem(slot(account)); else localStorage.setItem(slot(account), JSON.stringify(marks)); return true; } catch { return false; }
}
export const withMark = (marks: Marks, id: string, answer: Answer | null): Marks => { const next: Record<string, Answer> = { ...marks }; if (answer === null) delete next[id]; else next[id] = answer; return next; };
