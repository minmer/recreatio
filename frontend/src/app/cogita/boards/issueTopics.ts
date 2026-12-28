/**
 * TOPIC WORDS AND QUESTIONS IN ONE LIST (2026-12-28) — a topic word that is the name or another name of a question means the question; what
 * a text answers (`issues`, accepted ones) stands there too, also when the text has no such word. Pure: the shelf and the public room use it.
 */

import type { EntryData } from '../../library/libraryKinds';
import { issuesOfText } from '../../scriptorium/sermons/passages/passages';
import { fold } from '../../scriptorium/sermons/transcript';

export interface TopicIssue { readonly id: string; readonly library: string; readonly name: string; readonly aliases: readonly string[] }
/** `key`: the folded word, or `@<id>` for a question. */
export interface TopicWord { readonly key: string; readonly title: string; readonly issue?: TopicIssue }

export function topicWords(issues: readonly TopicIssue[]): (topics: readonly string[], text: EntryData) => TopicWord[] {
  const known = new Map(issues.map((i) => [i.id, i]));
  const called = new Map(issues.flatMap((i) => [i.name, ...i.aliases].map((w) => [fold(w).trim(), i] as const)));
  return (topics, text) => {
    const out = new Map<string, TopicWord>();
    const ask = (issue: TopicIssue): void => { out.set(`@${issue.id}`, { key: `@${issue.id}`, title: issue.name, issue }); };
    for (const w of topics) {
      const key = fold(w).trim();
      const issue = called.get(key);
      if (issue !== undefined) ask(issue); else if (key !== '') out.set(key, { key, title: w.trim() });
    }
    if (known.size > 0) for (const x of issuesOfText(text)) { const issue = x.proposed ? undefined : known.get(x.issue); if (issue !== undefined) ask(issue); }
    return [...out.values()];
  };
}
