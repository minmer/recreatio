/** The sample page (German, for the owner). The words of the app come first, so that no module asks for one before it is there. */
import './words';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';

import type { Scheme } from '@app/pages/motion/scene/scheme/scheme';
import { setMotionChoice, useMotion, type MotionLevel } from '@app/ui/motion';

import { Frame, Picture, type Show, type Store } from './frame';
import type { Call } from './template';
import mondText from './data/mond.json';
import alleinText from './data/allein.json';
import folieText from './data/folie.json';
import vortragText from './data/vortrag.json';
import tafelnText from './data/tafeln.json';
import abendeText from './data/abende.json';
import '@app/styles/base.css';
import '@app/ui/tokens.css';
import '@app/ui/components.css';
import '@app/styles/motion.css';
import '@app/ui/moves.css';
import './sample.css';

/* -- the boards: the things stand once, each form only says where they stand */
interface Boards {
  readonly dinge: Readonly<Record<string, string>>;
  readonly tafeln: Readonly<Record<string, { readonly knopf: string; readonly form: string; readonly zeichen?: false; readonly titel: string; readonly stellen: Readonly<Record<string, string>>; readonly bei?: Readonly<Record<string, number>>; readonly dazu?: Readonly<Record<string, string>> }>>;
}
const boards = JSON.parse(tafelnText) as Boards;
const schemes = Object.fromEntries(Object.entries(boards.tafeln).map(([id, b]): [string, Scheme] => [id, {
  id, name: b.titel, form: b.form, ...(b.zeichen === false ? { signs: false as const } : {}), columns: [], rows: [], links: [],
  items: Object.entries(b.stellen).map(([thing, place]) => ({
    id: thing, key: thing, place, text: boards.dinge[thing]!, ...(b.bei?.[thing] === undefined ? {} : { at: b.bei[thing] }), ...(b.dazu?.[thing] === undefined ? {} : { role: b.dazu[thing] })
  }))
}]));
const store: Store = { bilder: { mond: JSON.parse(mondText) as Record<string, unknown> }, tafeln: schemes };
const abende = JSON.parse(abendeText) as Show;
const names = (abende.teile[0]!.tafel as readonly string[]).map((id) => boards.tafeln[id]!.knopf);

const Data = ({ title, text }: { title: string; text: string }) => (
  <details className="sa-data"><summary>{title}</summary><pre tabIndex={0}>{text.trim()}</pre></details>
);

function Alone() {
  const box = useRef<HTMLDivElement | null>(null);
  const [upright, setUpright] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const read = () => setUpright((box.current?.clientWidth ?? 0) < 600);
    read();
    const o = new ResizeObserver(read); o.observe(box.current!);
    return () => o.disconnect();
  }, []);
  return <div ref={box} className="sa-alone">{upright !== null && <Picture store={store} call={JSON.parse(alleinText) as Call} upright={upright} touch />}</div>;
}

type Mode = 'light' | 'dark';
function Choices() {
  const motion = useMotion();
  const [mode, setMode] = useState<Mode>(() => (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  useLayoutEffect(() => { document.documentElement.dataset.mode = mode; }, [mode]);
  useEffect(() => {
    const q = matchMedia('(prefers-color-scheme: dark)');
    const on = () => setMode(q.matches ? 'dark' : 'light');
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  const row = <T extends string>(label: string, now: T, all: readonly (readonly [T, string])[], pick: (v: T) => void): ReactNode => (
    <div className="sa-choice" role="group" aria-label={label}>
      <span>{label}</span>
      {all.map(([v, word]) => <button key={v} type="button" className="wk-btn wk-btn-quiet wk-btn-small" aria-pressed={now === v} onClick={() => pick(v)}>{word}</button>)}
    </div>
  );
  return (
    <div className="sa-choices">
      {row<MotionLevel>('Bewegung', motion, [['full', 'Voll'], ['reduced', 'Weniger'], ['off', 'Aus']], setMotionChoice)}
      {row<Mode>('Aussehen', mode, [['light', 'Hell'], ['dark', 'Dunkel']], setMode)}
    </div>
  );
}

function Page() {
  return (
    <main className="sa">
      <header>
        <h1>Einmal gezeichnet, überall gebraucht</h1>
        <p className="sa-lead">Eine Probe zum Ausprobieren. In der App ist dafür nichts geändert worden.</p>
        <Choices />
      </header>

      <section aria-labelledby="eins">
        <h2 id="eins">Ein Bild, drei Orte</h2>
        <p>Der Mond ist nur einmal gezeichnet. Er steht hier dreimal: allein, auf einer Folie und in einem kleinen Vortrag.</p>

        <h3>Allein</h3>
        <p>Schieben Sie den Regler, oder ziehen Sie den kleinen Mond um die Erde. Das Bild rechnet mit.</p>
        <Alone />

        <h3>Auf einer Folie</h3>
        <p>Dasselbe Bild mit einem anderen Tag, anderen Farben und anderen Worten. Regler und Sterne sind weggelassen.</p>
        <Frame show={JSON.parse(folieText) as Show} store={store} label="Folie" />

        <h3>In einem Vortrag</h3>
        <p>Mit jedem Schritt geht auch das Bild einen Schritt weiter. Beim letzten macht es Platz für eine Tafel. Es gehen auch die Pfeiltasten oder ein Wischen zur Seite.</p>
        <Frame show={JSON.parse(vortragText) as Show} store={store} label="Vortrag" />

        <div className="sa-folds">
          <Data title="Das Bild selbst, nur einmal vorhanden" text={mondText} />
          <Data title="Was es allein braucht" text={alleinText} />
          <Data title="Was die Folie dazu sagt" text={folieText} />
          <Data title="Was der Vortrag dazu sagt" text={vortragText} />
        </div>
      </section>

      <section aria-labelledby="zwei">
        <h2 id="zwei">Eine Tafel, drei Formen</h2>
        <p>Die vier Mondgestalten bleiben dieselben. Nur ihre Ordnung ändert sich, und sie wandern an ihren neuen Ort.</p>
        <Frame show={abende} store={store} label="Tafel" names={names} />
        <div className="sa-folds">
          <Data title="Die Dinge, einmal, und ihre drei Ordnungen" text={tafelnText} />
          <Data title="Was der Rahmen dazu sagt" text={abendeText} />
        </div>
      </section>

      <section aria-labelledby="ehrlich">
        <h2 id="ehrlich">Was hier echt ist</h2>
        <p>Das Bild und die Tafeln zeichnet dasselbe Programm, das heute in der App arbeitet, unverändert. Nachgebaut ist nur der Rahmen darum: die Bühne mit den Schritten, der Aufruf eines Bildes mit anderen Werten und die eigene Anordnung für das Telefon. So etwas gibt es in der App noch nicht als ein Stück; Folie und Vortrag sind hier also nicht die der App.</p>
        <p>Der Mond ist vereinfacht gerechnet: mit einer gleichmäßigen Kreisbahn, nicht maßstäblich, und so, wie man ihn auf der Nordhalbkugel sieht.</p>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Page />);
