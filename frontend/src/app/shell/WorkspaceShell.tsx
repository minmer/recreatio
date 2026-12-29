/**
 * DER ARBEITSPLATZ ALS EIN STÜCK — Rahmen und Inhalt, zusammen nachgeladen
 * (2026-10-17). Eine öffentliche Seite, ein Link, eine Anmeldung laden davon
 * nichts: `App` holt es mit `lazy`, erst wenn jemand angemeldet im
 * Arbeitsplatz steht.
 */

import { useOrbisOn } from '../orbis/flag';
import type { Spot } from '../routes';
import type { Who } from '../core/session';
import { Workspace } from '../workspace/Workspace';
import { WorkspaceFrame } from './WorkspaceFrame';

export default function WorkspaceShell({ who, spot, onSignOut, cut = false }: { who: Who; spot: Spot; onSignOut?: () => void; cut?: boolean }) {
  /* While Orbis is switched off on this device, its address shows the start of the workspace. */
  const orbis = useOrbisOn();
  const shown: Spot = !orbis && spot.kind === 'view' && spot.view === 'orbis' ? { kind: 'tiles' } : spot;
  return (
    <WorkspaceFrame who={who} spot={shown} onSignOut={onSignOut} cut={cut}>
      <Workspace spot={shown} who={who} />
    </WorkspaceFrame>
  );
}
