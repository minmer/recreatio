/** 2026-12-28 — the questions of the bases my texts answer, for a list of topics; nothing is loaded while no text names one. */

import { useEffect, useMemo, useState } from 'react';

import type { EntryData } from '../../library/libraryKinds';
import { issuesOfText } from '../../scriptorium/sermons/passages/passages';
import type { NamedIssue } from './issuesFor';

const NONE: readonly NamedIssue[] = [];

export function useIssues(items: readonly { readonly entry: { readonly data: EntryData } }[]): readonly NamedIssue[] {
  const key = useMemo(() => [...new Set(items.flatMap((i) => issuesOfText(i.entry.data).filter((x) => !x.proposed).map((x) => x.issue)))].sort().join(), [items]);
  const [issues, setIssues] = useState(NONE);
  useEffect(() => {
    if (key === '') { setIssues(NONE); return undefined; }
    let alive = true;
    void import('./issuesFor').then((m) => m.issuesFor(key.split(','))).then((found) => { if (alive) setIssues(found); }, () => undefined);
    return () => { alive = false; };
  }, [key]);
  return issues;
}
