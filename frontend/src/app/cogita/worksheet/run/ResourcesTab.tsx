/**
 * 2026-12-13 — DAS MATERIAL EINES ARBEITSRAUMS (documentation/cogita-workspaces/DESIGN.md §2 „Resources", §8 P1). Was gezeigt wird,
 * sagen die gesetzten Schlüssel, nie das Fach: Text (Markup mit Tabellen, ```chart, $…$), eine Stelle der Bibliothek, eine Tabelle,
 * Werte (wie die gemeinsamen Daten), ein Medium (Bild, Ton, Film), eine Grafik, Folien. Material mit "needs" bleibt sichtbar zu und
 * nennt, was noch fehlt; die alten gemeinsamen Daten eines Arkusz sind das Material `~data`.
 */

import { useMemo, type ReactNode } from 'react';
import { fmtDecimal, fmtDecimalText, useT, type Lang } from '../../../core/i18n';
import { later } from '../../../ui/later';
import { TexText } from '../../../ui/tex/Tex';
import { drawingOfText } from '../../interactive';
import { WithTexts } from '../../TextSources';
import type { Drawing } from '../../../pages/motion/drawing';
import { MediaImage, showableImage } from '../../media/MediaImage';
import { MediaPlayer } from '../../media/MediaPlayer';
import { mediaTypeOf } from '../../media/mediaStore';
import { graphicLookup } from '../../SlideDrawing';
import { mediaDocOf } from '../../story/storyCore';
import { useCtx } from '../../ui';
import { resourcesOf, type DataTable, type Resource, type Workspace } from '../../workspace/workspace';
import { WsMarkup } from './LabBits';
import { unlockFrontier, type Availability } from '../../workspace/workspaceGraph';
import type { WorkspacePlan } from '../../workspace/workspacePlan';
import type { WorkspaceState } from '../../workspace/workspaceState';
import { SharedData } from './sheetBits';
import { sharedValueText } from '../worksheetModel';
import { DoFirst, LockReasons, PassageView, SlidesView, StateGlyph } from './bits';
import { Fold, useFolds } from './Fold';
import { Icon, type IconName } from '../../../ui/icons';
import type { ResourceKind } from '../../workspace/workspace';

/** 2026-12-13 (L7) — die Art eines Materials als Zeichen (das Wort steht im Hinweis und für Vorleser). */
export const KIND_ICON: Readonly<Record<ResourceKind, IconName>> = {
  document: 'file', passage: 'book', dataset: 'table', measurement: 'table', image: 'image', diagram: 'image', reference: 'bookmark', media: 'play'
};

/** Die Art (Zeichen) und — bei gemeinsamem Material — woher es kommt. */
function KindMark({ resource: r }: { resource: Resource }) {
  const t = useT();
  const word = t(`cogitaWorkspace.kind.${r.kind}`);
  return (
    <>
      <span className="wsp-kind" title={word}><Icon name={KIND_ICON[r.kind]} label={word} /></span>
      {r.shared !== undefined && <span className="wsp-kind is-shared" title={t('cogitaWorkspace.lab.material.from', { sheet: r.shared.title })} data-wsp-shared={r.shared.sheet}><Icon name="link" label={t('cogitaWorkspace.lab.material.from', { sheet: r.shared.title })} /></span>}
    </>
  );
}

const Live = later(() => import('../../../pages/motion/LiveDrawing').then((m) => m.LiveDrawing));

/** 2026-12-14 (L17) — eine Zelle in der Sprache: eine Zahl mit Dezimalkomma (pl, de), eine reine Dezimalzahl als Text ebenso (Ziffern bleiben). */
export const cellText = (x: string | number, lang: Lang): string => (typeof x === 'number' ? fmtDecimal(x, lang) : fmtDecimalText(x, lang));

/** Eine Tabelle (Messreihe, Datensatz). */
export function TableView({ table }: { table: DataTable }) {
  const t = useT();
  return (
    <div className="wsp-table-box">
      <table className="ws-data wsp-table" data-wsp-table={table.rows.length}>
        {table.columns.length > 0 && <thead><tr>{table.columns.map((c, i) => <th key={i} scope="col"><TexText text={c} /></th>)}</tr></thead>}
        <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((x, j) => <td key={j} className={typeof x === 'number' ? 'ws-data-value' : undefined}>{cellText(x, t.lang)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** Ein Medium der Baza: ein Bild gleich, Ton und Film im Spieler; fehlt die Datei, nur ihr Name. */
export function MediaView({ src: mediaRef, name }: { src: string; name: string }) {
  const t = useT();
  const { lib } = useCtx();
  const doc = useMemo(() => mediaDocOf(lib, mediaRef), [lib, lib.revision, mediaRef]); // eslint-disable-line react-hooks/exhaustive-deps
  if (doc === null) return <p className="cg-muted" data-wsp-media-missing={mediaRef}>{t('cogitaWorkspace.missing', { ref: mediaRef })}</p>;
  if (showableImage(doc)) return <MediaImage media={doc} alt={name || doc.name} className="wsp-image" />;
  const kind = mediaTypeOf(doc.mime.trim().toLowerCase());
  if ((kind === 'audio' || kind === 'video') && doc.file !== undefined) return <MediaPlayer media={doc} kind={kind} title={doc.name} onTime={() => undefined} onEnded={() => undefined} />;
  return <p className="cg-muted" data-wsp-media-file={doc.id}>{doc.name}</p>;
}

/** Eine Grafik der Baza (Doc `graphic`). */
export function GraphicView({ src: graphicRef }: { src: string }) {
  const t = useT();
  const { lib } = useCtx();
  const found = useMemo(() => graphicLookup(lib)(graphicRef), [lib, lib.revision, graphicRef]); // eslint-disable-line react-hooks/exhaustive-deps
  const missing = <p className="cg-muted" data-wsp-graphic-missing={graphicRef}>{t('cogitaWorkspace.missing', { ref: graphicRef })}</p>;
  if (found === null) return missing;
  return (
    <WithTexts drawing={found.drawing}>
      {() => <Parsed source={found.drawing}>{(drawing) => (drawing === null ? missing : <figure className="wsp-graphic" data-wsp-graphic={found.id}><Live drawing={drawing} identity={`wsp:${found.id}`} /></figure>)}</Parsed>}
    </WithTexts>
  );
}

/** The drawing read once its texts are here. */
function Parsed({ source, children }: { source: unknown; children: (drawing: Drawing | null) => ReactNode }) {
  const drawing = useMemo(() => drawingOfText(JSON.stringify(source)), [source]);
  return <>{children(drawing)}</>;
}

/** DER INHALT EINES MATERIALS (ohne Kopf) — überall gleich: im Reiter, in einer Aufgabe, im Inhalt ("resource"). */
/** `ws`: der Raum, dessen Material ein {{material:…}} im Text öffnet (ohne: der Verweis fällt weg, nie Klammern). */
export function ResourceBody({ resource, ws }: { resource: Resource; ws?: Workspace }) {
  const r = resource;
  return (
    <div className="wsp-resource-body" data-wsp-resource-body={r.id}>
      {r.text !== undefined && <WsMarkup text={r.text} {...(ws === undefined ? {} : { ws })} />}
      {r.passage !== undefined && <PassageView passage={r.passage} />}
      {r.table !== undefined && <TableView table={r.table} />}
      {r.values.length > 0 && (
        <table className="ws-data"><tbody>{r.values.map((v, i) => (
          <tr key={`${v.symbol}:${i}`}><th scope="row"><TexText text={v.symbol} /></th><td>{v.name}</td><td className="ws-data-value">{sharedValueText(v)}</td>{v.note !== undefined && <td className="cg-muted">{v.note}</td>}</tr>
        ))}</tbody></table>
      )}
      {r.media !== undefined && <MediaView src={r.media} name={r.name} />}
      {r.graphic !== undefined && <GraphicView src={r.graphic} />}
      {r.slides.length > 0 && <SlidesView slides={r.slides} />}
    </div>
  );
}

/** Was einem zu Material fehlt und was zuerst zu tun ist. */
function LockedResource({ resource: r, avail, plan, done, onOpen }: { resource: Resource; avail: Availability; plan: WorkspacePlan; done: ReadonlySet<string>; onOpen?: (task: string) => void }) {
  const t = useT();
  /* Material öffnet sich über seine "needs": die offenen Aufgaben dorthin sind die, deren Erledigen es näher bringt. */
  const first = plan.ws.phases.flatMap((p) => p.tasks).filter((k) => avail.reasons.some((x) => (x.kind === 'task' && x.id === k.id) || (x.kind === 'finding' && x.task === k.id)));
  const frontier = [...new Set(first.flatMap((k) => (unlockFrontier(plan.ws, done, k.id).length > 0 ? unlockFrontier(plan.ws, done, k.id) : [k.id])))];
  return (
    <div className="wsp-lock-body" data-wsp-lock-of={r.id}>
      <p className="cg-muted">{t('cogitaWorkspace.resources.lockedSays')}</p>
      <LockReasons reasons={avail.reasons} plan={plan} {...(onOpen === undefined ? {} : { onOpen })} />
      {onOpen !== undefined && <DoFirst tasks={frontier.filter((id) => !done.has(id))} plan={plan} onOpen={onOpen} />}
    </div>
  );
}

/** EIN MATERIAL mit Kopf (Name, Art) — offen: aufklappbar; zu: sein Name, was fehlt und was zuerst zu tun ist. */
export function ResourceCard({ resource, avail, plan, done, open = false, onOpen }: {
  resource: Resource; avail: Availability | undefined; plan: WorkspacePlan; done: ReadonlySet<string>; open?: boolean; onOpen?: (task: string) => void;
}) {
  const t = useT();
  const r = resource;
  const name = r.legacy === true ? t('cogitaWorkspace.resources.data') : r.name;
  if (r.legacy === true) return <SharedData data={r.values} open={open} />;
  if (avail?.state === 'locked') {
    return (
      <section className="wsp-resource is-locked" data-wsp-resource={r.id} data-wsp-locked="">
        <h4 className="wsp-locked-head">{name} <KindMark resource={r} /></h4>
        <LockedResource resource={r} avail={avail} plan={plan} done={done} {...(onOpen === undefined ? {} : { onOpen })} />
      </section>
    );
  }
  return (
    <details className="wsp-resource" open={open} data-wsp-resource={r.id}>
      <summary><span className="wsp-resource-name">{name}</span> <KindMark resource={r} /></summary>
      <ResourceBody resource={r} ws={plan.ws} />
    </details>
  );
}

/** DER REITER „Materiały": alles Material, offenes und noch zu — 2026-12-13 (U) je eine Klappe (das erste Mal das erste offene). */
export function ResourcesTab({ plan, state, avail, onOpenTask }: {
  plan: WorkspacePlan; state: WorkspaceState; avail: ReadonlyMap<string, Availability>; onOpenTask: (task: string) => void;
}) {
  const t = useT();
  const list = resourcesOf(plan.ws);
  const isLocked = (r: Resource) => avail.get(r.id)?.state === 'locked';
  const locked = list.filter(isLocked).length;
  const folds = useFolds('materialy', list.map((r) => `res:${r.id}`), (() => { const r = list.find((x) => !isLocked(x)); return r === undefined ? null : `res:${r.id}`; })());
  const done = state.done;
  return (
    <section className="wsp-pane" data-wsp-pane="materialy" data-wsp-resources={list.length} data-wsp-resources-locked={locked}>
      <h3 className="wsp-pane-title">{t('cogitaWorkspace.tabs.materialy')}</h3>
      {list.map((r) => {
        const a = avail.get(r.id);
        const shut = isLocked(r) && a !== undefined;
        const name = r.legacy === true ? t('cogitaWorkspace.resources.data') : r.name;
        return (
          <Fold key={r.id} folds={folds} id={`res:${r.id}`} className={`wsp-resource${shut ? ' is-locked' : ''}`}
            data={shut ? { 'data-wsp-resource': r.id, 'data-wsp-locked': '' } : { 'data-wsp-resource': r.id }}
            summary={<>
              {shut && <StateGlyph state="locked" label={t('cogitaWorkspace.resources.lockedSays')} />}
              <span className="wsp-fold-name wsp-resource-name">{name}</span>
              <KindMark resource={r} />
            </>}>
            {shut ? <LockedResource resource={r} avail={a} plan={plan} done={done} onOpen={onOpenTask} /> : <ResourceBody resource={r} ws={plan.ws} />}
          </Fold>
        );
      })}
    </section>
  );
}
