/**
 * Der Wirt des Personen- und Gruppenfensters — einmal im Rahmen (`shell/WorkspaceFrame.tsx`). Das Fenster selbst und
 * die Abschnitte aller Module kommen erst mit dem ersten Klick (`later`).
 */

import { useSyncExternalStore } from 'react';

import { later } from '../ui/later';
import { sheetNow, subscribeSheet } from './personStore';

const Sheet = later(() => import('./PersonSheet').then((m) => m.PersonSheet), null);

export function PersonSheetHost() {
  const state = useSyncExternalStore(subscribeSheet, sheetNow, sheetNow);
  if (state.open === null) return null;
  return <Sheet />;
}
