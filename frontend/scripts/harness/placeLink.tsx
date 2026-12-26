/**
 * 2026-12-26 — THE HARNESS PAGE of `app-place-link-check.mjs`: place names that can be tapped (`ui/geo/PlaceLink.tsx`) in a story with
 * sound (read along), on a slide without, in a podcast in parts, in the text of a page and in a text of the base. A small made-up base in
 * memory (the real import), tones instead of recordings (`stubMediaStore.ts`).
 *
 * Query: at=story|podcast|page|text · lang=de|en|pl · dark=1. The map's style comes from `window.fetch` — the check answers it (`net`).
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/styles/library.css';
import '../../src/app/cogita/cogita.css';
import { setAppLang } from '../../src/app/core/i18n';
import { holdPage, startTheme } from '../../src/app/core/theme';
import { contentOfLibrary, FlowPlayer } from '../../src/app/cogita/FlowPlayer';
import { EpisodePlayer } from '../../src/app/cogita/episode/EpisodePlayer';
import { episodesOf } from '../../src/app/cogita/episode/episodeLib';
import { memoryBase } from '../../src/app/cogita/memoryBase';
import { CogitaContext, Markup } from '../../src/app/cogita/ui';
import { RichLine } from '../../src/app/ui/richText';

const win = window as unknown as Record<string, unknown>;

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
if (q.get('lang') !== null) setAppLang(q.get('lang') as never, false);
startTheme();
holdPage({ mode: q.get('dark') === '1' ? 'dark' : 'light' });

const root = createRoot(document.getElementById('root')!);
void (async () => {
  const made = await memoryBase(win.__world as never);
  if ('error' in made) { root.render(<pre id="err">{made.error}</pre>); return; }
  const lib = made.lib;
  const ctx = { lib, name: made.name, writes: false, keyOf: async () => undefined, keyIn: async () => undefined, me: null, who: null, href: () => '#' };
  const at = q.get('at') ?? 'story';
  const learner = { progress: { positions: new Map(), answers: [] }, spacing: undefined, marks: () => [], subscribe: () => () => undefined, record: () => undefined, keepPosition: async () => undefined, keepValues: async () => undefined };
  const { cards } = await lib.cards('harness');
  const content = contentOfLibrary(lib, cards);
  const flow = (name: string) => content.flow(lib.docs('flow').find((d) => d.data.name === name)!.id)!;
  const page = ['## Kampania', 'We wrześniu szli pod [[Kock|map:51.6417,22.4417]], stamtąd dalej.', 'Zwykły [link](https://example.org) i [[wpis|@nic]].'];
  root.render(
    <Catch>
      <CogitaContext.Provider value={ctx as never}>
        <main className="wk-page">
          {at === 'story' && <FlowPlayer flow={flow('Droga')} content={content} learner={null} gate={false} />}
          {at === 'podcast' && <EpisodePlayer episode={episodesOf(lib).find((e) => e.name === 'Podcast')!} mode="learn" learner={learner as never} onClose={() => undefined} />}
          {at === 'page' && page.map((line, i) => <RichLine key={i} line={line} />)}
          {at === 'text' && <Markup text={String(lib.entities().find((e) => e.data.tytul === 'Zapis')!.data.tekst)} />}
        </main>
      </CogitaContext.Provider>
    </Catch>
  );
  win.__ready = true;
})().catch((e: unknown) => { win.__error = String(e instanceof Error ? e.stack : e); });
