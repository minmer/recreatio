/**
 * ORBIS — A TOWER READ AS A WHOLE by its author: slides, entrances, groups, questions with their mistake tables and covers. What the
 * app computes itself (height, how far a question reaches) is shown as computed. Changes are made by importing JSON.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../../../core/i18n';
import { openReference, shelvesIn, type OpenedReference, type Reference } from '../../../refs/openReference';
import { ReferenceCard } from '../../../refs/ReferenceCard';
import { useSlideLookups } from '../../../refs/slideLookup';
import type { Slide } from '../../content/content';
import type { TowerId } from '../../core/types';
import { authoredAnswer, percentOf } from '../../import/question';
import { exportTower } from '../../import/export';
import { resolveAsk } from '../../questions/card';
import { connectingWarnings } from '../../questions/connecting';
import { faultText } from '../../store/faults';
import { Contents, type Stack } from '../../store/openStack';
import { planState } from '../../store/planState';
import { mergeRegion } from '../../world/stack';
import type { RegionContent, RegionFiles, World, WorldTowerContent } from '../../world/world';
import { Loading } from '../../../ui/Loading';
import { needsEar } from '../../content/content';
import { SoundBox } from '../SoundBox';
import { SlideFace } from '../SlideFace';
import { wordsOf } from '../wordsOf';
import { towerName } from './authorModel';
import { fileNameOf, TakeDocument } from './exporting';

interface Read { readonly tower: WorldTowerContent; readonly content: RegionContent; readonly trouble: readonly string[] }

async function readTower(stack: Stack, world: World, id: TowerId): Promise<Read | string | null> {
  const region = world.towers.get(id)?.region;
  if (region === undefined) return null;
  const contents = new Contents(stack, undefined, world);
  const [packs, reach] = await Promise.all([contents.packs(region), contents.reach(region)]);
  const files: RegionFiles[] = [
    ...packs.parts.map((p): RegionFiles => ({ layer: p.layer, packs: [p.value] })), ...reach.parts.map((p): RegionFiles => ({ layer: p.layer, packs: [], reach: p.value }))
  ];
  const content = mergeRegion(world, region, files);
  const trouble = [...packs.faults, ...reach.faults].map((f) => faultText(f));
  const tower = content.towers.get(id);
  return tower === undefined ? trouble[0] ?? null : { tower, content, trouble };
}

/** One entry the tower rests on, opened by the shelves of the layer that says so. */
function Rest({ rest, world }: { readonly rest: WorldTowerContent['rests'][number]; readonly world: World }) {
  const t = useT();
  const [got, setGot] = useState<Reference | null>(null);
  const { on, place = '', role = '', layer } = rest;
  useEffect(() => {
    let alive = true;
    setGot(null);
    void openReference(on, { shelves: shelvesIn(world.layers, layer), language: t.lang, place }).then((r) => { if (alive) setGot(r); });
    return () => { alive = false; };
  }, [on, place, layer, world, t.lang]);
  if (got === null) return <p data-aut-rest={on}>{on}</p>;
  return <div data-aut-rest={on}>{got.ok ? <ReferenceCard reference={got} note={[role, place].filter((x) => x !== '').join(' · ')} /> : <p className="wk-note">{t('refs.card.none', { ref: on })}</p>}</div>;
}

export function TowerRead({ stack, world, id, picture, onMap }: {
  readonly stack: Stack; readonly world: World; readonly id: TowerId; readonly picture?: (file: string, mime: string) => Promise<string>; readonly onMap: () => void;
}) {
  const t = useT();
  const [read, setRead] = useState<Read | string | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    setRead(undefined);
    void readTower(stack, world, id).then((got) => { if (alive) setRead(got); }, (e: unknown) => { if (alive) setRead(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, [stack, world, id]);

  /* Every reference of the tower, each looked up on the shelves of the layer that says it. */
  const inLayers = useMemo(() => {
    if (read === undefined || read === null || typeof read === 'string') return [];
    const { slides, entrances, bridges } = read.tower;
    return [...slides, ...[...entrances, ...bridges].flatMap((x) => x.slides.map((s) => ({ ...s, layer: x.layer })))];
  }, [read]);
  const [entry, setEntry] = useState<{ readonly under: string; readonly reference: OpenedReference } | null>(null);
  const tapped = useRef('');
  const open = useCallback((reference: OpenedReference) => { setEntry({ under: tapped.current, reference }); }, []);
  const lookup = useSlideLookups(inLayers, world.layers, t.lang, open);

  const title = towerName(world, id, t.lang);
  if (read === undefined) return <Loading />;
  if (read === null) return <p className="wk-note" role="status">{t('orbisAuthor.tower.gone')}</p>;
  if (typeof read === 'string') return <p className="wk-error" role="alert">{read}</p>;

  const { tower, content, trouble } = read;
  const info = world.towers.get(id)!;
  const own = info.layer === world.id;
  const lang = (w: Parameters<typeof wordsOf>[0]) => wordsOf(w, t.lang, world.language);
  const groupTitle = (g: string): string => {
    const found = [...content.towers.values()].flatMap((x) => x.groups.map((one) => ({ one, tower: x.id }))).find((x) => x.one.id === g);
    if (found === undefined) return towerName(world, g.split(/[#]/)[0]!, t.lang) || g;
    const name = lang(found.one.title) || found.one.name;
    return found.tower === id ? name : `${towerName(world, found.tower, t.lang)}: ${name}`;
  };
  const questions = [...content.questions].filter(([q]) => q.split('?')[0] === id).map(([q]) => q);
  const stored = tower.questions;
  const slide = (s: Slide & { layer: string }, i: number) => (
    <article key={`${s.layer}:${s.n}`} className="aut-slide" onClickCapture={() => { tapped.current = `${s.layer}:${s.n}`; }}>
      {s.audio !== undefined && <SoundBox sound={s.audio} url={picture} language={t.lang} fallback={world.language} words="shown" author />}
      <SlideFace slide={s} language={t.lang} fallback={world.language} identity={`${id}:${s.n}:${i}`} pictureUrl={picture} lookup={lookup(s.layer)} />
      {entry?.under === `${s.layer}:${s.n}` && <ReferenceCard reference={entry.reference} onClose={() => setEntry(null)} />}
    </article>
  );

  return (
    <div className="aut-tower" data-aut-tower={id}>
      <p>{t('orbisAuthor.tower.computed', { height: info.height, minutes: info.minutes })}</p>
      {!own && <p className="wk-note">{t('orbisAuthor.tower.base')}</p>}
      {trouble.map((x, i) => <p key={i} className="wk-error">{x}</p>)}
      {content.problems.filter((p) => p.at.startsWith(id)).map((p, i) => <p key={i} className="wk-error">{t(`orbisAuthor.problem.${p.code}`, { name: title })}</p>)}
      <div className="wk-actions">
        <button type="button" className="wk-btn aut-tap" onClick={onMap}>{t('orbisAuthor.toMap')}</button>
      </div>

      <h3 className="wk-h2">{t('orbisAuthor.tower.entrances')}</h3>
      {tower.entrances.length === 0 && <p>{t('orbisAuthor.tower.none')}</p>}
      <ul className="aut-list">
        {tower.entrances.map((e) => (
          <li key={e.id}>
            <details>
              <summary>{lang(e.title) || e.name} <small>{e.needs.length === 0 ? t('orbisAuthor.tower.needsNothing') : t('orbisAuthor.tower.needs', { list: e.needs.map((n) => towerName(world, n, t.lang) || n).join(', ') })}</small></summary>
              {e.slides.map((s, i) => slide({ ...s, layer: e.layer }, 100 + i))}
            </details>
          </li>
        ))}
      </ul>

      <h3 className="wk-h2">{t('orbisAuthor.tower.slides', { count: tower.slides.length })}</h3>
      {tower.slides.map(slide)}

      <h3 className="wk-h2">{t('orbisAuthor.tower.groups')}</h3>
      <ul className="aut-list">{tower.groups.map((g) => <li key={g.id}>{lang(g.title) || g.name} <small>{g.name}</small></li>)}</ul>

      <h3 className="wk-h2">{t('orbisAuthor.tower.questions', { count: questions.length })}</h3>
      <ol className="aut-questions">
        {questions.map((qid) => {
          const q = content.questions.get(qid)!;
          const said = stored.find((x) => x.id === qid);
          if (said === undefined) return null;
          const data = resolveAsk(said.ask, t.lang, world.language);
          const options = Array.isArray(data.options) ? (data.options as unknown[]).map(String) : [];
          const right = new Set<number>((Array.isArray(data.correct) ? data.correct : [data.correct]).filter((x): x is number => typeof x === 'number'));
          const warnings = connectingWarnings(said, world.language, q.reach);
          return (
            <li key={qid} data-aut-question={said.name}>
              <p><strong>{String(data.prompt ?? data.task ?? said.name)}</strong> <small>{said.name} · {String(data.form ?? 'text')}</small></p>
              {said.audio !== undefined && <><SoundBox sound={said.audio} url={picture} language={t.lang} fallback={world.language} words="shown" author /><p className="wk-note">{t(needsEar(said) ? 'orbisAuthor.tower.byEar' : 'orbisAuthor.tower.aloud')}</p></>}
              {options.length > 0 && <ul>{options.map((o, i) => <li key={i}>{right.has(i) ? <strong>{t('orbisAuthor.tower.right', { answer: o })}</strong> : o}</li>)}</ul>}
              {Array.isArray(data.answers) && <p>{t('orbisAuthor.tower.right', { answer: (data.answers as unknown[]).join(' · ') })}</p>}
              <p>{t('orbisAuthor.tower.tests', { list: said.direct.map(groupTitle).join(', ') })}</p>
              {said.mistakes.length > 0 && (
                <details>
                  <summary>{t('orbisAuthor.tower.mistakes', { count: said.mistakes.length })}</summary>
                  <ul>
                    {said.mistakes.map((m, i) => {
                      const answer = authoredAnswer(m.answer, said.ask.form);
                      return <li key={i}>{t('orbisAuthor.tower.mistake', { answer: typeof answer === 'string' ? answer : JSON.stringify(answer), list: Object.entries(m.loss).map(([g, l]) => `${groupTitle(g)} ${percentOf(l)} %`).join(', ') })}</li>;
                    })}
                  </ul>
                </details>
              )}
              {said.covers.length > 0 && <p>{t('orbisAuthor.tower.covers', { list: said.covers.map(([g, s]) => `${groupTitle(g)} ${percentOf(s)} %`).join(', ') })}</p>}
              {q.reach.length > 0 && <p>{t('orbisAuthor.tower.reach', { list: q.reach.map((c) => `${groupTitle(c.group)} ${percentOf(c.share)} %`).join(', ') })}</p>}
              {warnings.map((w, i) => <p key={i} className="aut-warning" data-aut-warning={w.code}>{t(`orbisImport.finding.${w.code}.says`, w.values)} {t(`orbisImport.finding.${w.code}.do`, w.values)}</p>)}
              <details>
                <summary>{t('orbisAuthor.tower.json')}</summary>
                <pre className="aut-pre">{JSON.stringify(said.ask, null, 2)}</pre>
              </details>
            </li>
          );
        })}
      </ol>

      {tower.bridges.length > 0 && (
        <>
          <h3 className="wk-h2">{t('orbisAuthor.tower.bridges')}</h3>
          <ul className="aut-list">
            {tower.bridges.map((b) => (
              <li key={`${b.layer}:${b.n}`}>
                <details><summary>{t('orbisAuthor.tower.bridgeTo', { name: towerName(world, b.to, t.lang) || b.to })}</summary>{b.slides.map((s, i) => slide({ ...s, layer: b.layer }, 200 + i))}</details>
              </li>
            ))}
          </ul>
        </>
      )}

      {tower.rests.length > 0 && (
        <>
          <h3 className="wk-h2">{t('refs.card.rests')}</h3>
          {tower.rests.map((r, i) => <Rest key={`${r.layer}:${r.on}:${i}`} rest={r} world={world} />)}
        </>
      )}

      <h3 className="wk-h2">{t('orbisAuthor.export.tower')}</h3>
      <TakeDocument label={title} fileName={fileNameOf('orbis-tower', info.name)} make={() => exportTower(planState(stack, new Contents(stack)), id)} />
    </div>
  );
}
