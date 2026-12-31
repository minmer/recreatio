/** At the foot of a group's first page: who answers for it, who runs the service, reporting is where the content stands, and the legal pages. */
import { useEffect, useState } from 'react';
import { LegalLinks } from '../agreement/LegalLinks';
import { ControllerClause } from '../areas/ControllerClause';
import { publicAreaController, type ControllerInfo } from '../areas/controllers';

export function GroupFooter({ areaId }: { readonly areaId: string }) {
  const [who, setWho] = useState<ControllerInfo | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    /* No answer: nothing is said about who answers for it, rather than something wrong. */
    publicAreaController(areaId).then((a) => { if (alive) setWho(a.controller); }, () => undefined);
    return () => { alive = false; };
  }, [areaId]);
  return (
    <footer className="gs-about" data-group-about="">
      {who !== undefined && <ControllerClause controller={who} context="page" className="is-footer" />}
      <LegalLinks />
    </footer>
  );
}
