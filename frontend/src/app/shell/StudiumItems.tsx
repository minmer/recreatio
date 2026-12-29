import { useId, type ReactNode } from 'react';

import type { NavEntry } from './WorkspaceFrame';

/** The parts of Cogita under its name, the same in the sidebar and the phone menu. The earlier worlds stand under the Lexicon. */
export function StudiumItems({ entries, renderItems }: {
  entries: readonly NavEntry[];
  renderItems: (entries: readonly NavEntry[]) => ReactNode;
}) {
  const labelId = useId();
  if (entries.length === 0) return null;
  const earlier = entries.findIndex((one) => one.place === 'learn');
  const before = earlier < 0 ? entries : entries.slice(0, earlier);

  return (
    <li className="wk-nav-group">
      <p className="wk-nav-group-label" id={labelId}>Cogita</p>{/* i18n-ignore: Name */}
      <ul className="wk-nav wk-nav-children" aria-labelledby={labelId}>
        {renderItems(before)}
        {earlier >= 0 && (
          <li>
            <ul className="wk-nav wk-nav-children">{renderItems(entries.slice(earlier, earlier + 1))}</ul>
          </li>
        )}
        {earlier >= 0 && renderItems(entries.slice(earlier + 1))}
      </ul>
    </li>
  );
}
