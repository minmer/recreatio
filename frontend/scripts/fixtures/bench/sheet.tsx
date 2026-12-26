/* i18n-ignore-file — a test fixture: the page of scripts/app-screen-check.mjs. */
/**
 * 2026-12-24 (SCREEN §12) — A WORKSHEET ON THE BENCH, ALONE ON A PAGE: the real shell (`WorkspaceShell`), which lays the real
 * `WorksheetBench` (all open tasks at once, the task circle and panel, the one box, the message line) over the synthetic world of
 * `fixtures/bench-tasks.mjs` (a text lab and a circuit lab), loaded into a memory base (`memoryBase`). Nothing is a real course.
 *
 *   ?lang=pl|de|en   the language
 *   ?sheet=text|circuit
 *   ?task=<id>       the direct link `arkusze/<id>/zadania/<task>`: the panel opens with that task unfolded
 *   ?learner=1       a learner of this device (`Learner`, kept in localStorage): what was done is there again after `__reopen()`
 *   ?workshop=1      the free workshop of a finished laboratory (MAP-USE-ORDER §8.2): no task judged, nothing recorded
 * `__reopen(true)`: as a workshop. `__reopen()` closes the worksheet and opens it again on the same base (the memory base gives new ids on every load, so a reload would
 * be another worksheet): the bench is read back from this device's store as on any later visit.
 * The course comes from the check as `window.__course`; the learner's things stay in this page's localStorage (no account).
 */
import { useState } from 'react';
import { createRoot } from 'react-dom/client';

import { setAppLang } from '../../../src/app/core/i18n';
import { UiHosts } from '../../../src/app/ui/dialogs';
import { InFullFrame } from '../../../src/app/ui/FullFrame';
import { memoryBase } from '../../../src/app/cogita/memoryBase';
import { CogitaContext } from '../../../src/app/cogita/ui';
import { readWorksheet } from '../../../src/app/cogita/layers/layers';
import { WorkspaceShell } from '../../../src/app/cogita/worksheet/run/WorkspaceShell';
import { Learner } from '../../../src/app/cogita/learn';
import type { CogitaLibrary } from '../../../src/app/cogita/store';

import '../../../src/app/app.css';
import '../../../src/app/ui/ui.css';
import './sheet.css';

const q = new URLSearchParams(location.search);
const lang = (q.get('lang') ?? 'pl') as 'pl' | 'en' | 'de';
const which = q.get('sheet') ?? 'text';
const asked = q.get('task');
const workshop = q.get('workshop') === '1';
const own = q.get('learner') === '1';
setAppLang(lang, false);
const w = window as unknown as Record<string, unknown>;

type At = { readonly tab: 'zadania' | 'zlecenie' | 'materialy' | 'metody' | 'notatnik' | 'wynik'; readonly task: string | null };

function Page({ lib }: { readonly lib: CogitaLibrary }) {
  const doc = lib.docs('worksheet').find((d) => (d.data as { _ref?: string })._ref === `bt/ws/${which}`)!;
  const [sheet] = useState(() => readWorksheet(doc.id, doc.data));
  const [at, setAt] = useState<At>({ tab: 'zadania', task: asked });
  const [gen, setGen] = useState(0);
  const [learner] = useState(() => (own ? new Learner(lib.libraryId, { kind: 'local', id: 'fixture' }, null) : null));
  w.__at = at;
  w.__learner = learner;
  const [shop, setShop] = useState(workshop);
  w.__reopen = (asWorkshop = shop) => { setShop(asWorkshop); setGen((n) => n + 1); };
  const ctx = { lib, name: 'Fixture', writes: false, keyOf: async () => undefined, keyIn: async () => undefined, me: null, who: null, href: () => '#' };
  return (
    <InFullFrame.Provider value>
      <CogitaContext.Provider value={ctx as never}>
        <div className="sheet-host" key={gen}>
          <WorkspaceShell worksheet={sheet} mode="learn" learner={learner} at={at as never} onAt={(next) => setAt(next as At)} {...(shop ? { workshop: true } : {})} />
        </div>
        <UiHosts />
      </CogitaContext.Provider>
    </InFullFrame.Provider>
  );
}

void (async () => {
  const made = await memoryBase(w.__course);
  if ('error' in made) { document.body.textContent = made.error; return; }
  w.__lib = made.lib;
  createRoot(document.getElementById('root')!).render(<Page lib={made.lib} />);
})();
