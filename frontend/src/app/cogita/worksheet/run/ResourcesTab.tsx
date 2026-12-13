/**
 * 2026-12-13 — DAS MATERIAL EINES ARBEITSRAUMS (documentation/cogita-workspaces/DESIGN.md §2 „Resources", §8 P1). Was gezeigt wird,
 * sagen die gesetzten Schlüssel, nie das Fach: Text (Markup mit Tabellen, ```chart, $…$), eine Stelle der Bibliothek, eine Tabelle,
 * Werte (wie die gemeinsamen Daten), ein Medium (Bild, Ton, Film), eine Grafik, Folien. Material mit "needs" bleibt sichtbar zu und
 * nennt, was noch fehlt; die alten gemeinsamen Daten eines Arkusz sind das Material `~data`.
 */

import { useMemo } from 'react';
import { useT } from '../../../core/i18n';
import { later } from '../../../ui/later';
import { TexText } from '../../../ui/tex/Tex';
import { drawingOfText } from '../../interactive';
import { MediaImage, showableImage } from '../../media/MediaImage';
import { MediaPlayer } from '../../media/MediaPlayer';
import { mediaTypeOf } from '../../media/mediaStore';
import { graphicLookup } from '../../SlideDrawing';
import { mediaDocOf } from '../../story/storyCore';
import { Markup, useCtx } from '../../ui';
import { DATA_RESOURCE, resourcesOf, type DataTable, type Resource } from '../../workspace/workspace';
import { unlockFrontier, type Availability } from '../../workspace/workspaceGraph';
import type { WorkspacePlan } from '../../workspace/workspacePlan';
import type { WorkspaceState } from '../../workspace/workspaceState';
import { SharedData } from './sheetBits';
import { sharedValueText } from '../worksheetModel';
import { DoFirst, LockReasons, PassageView, SlidesView } from './bits';

const Live = later(() => import('../../../pages/motion/LiveDrawing').then((m) => m.LiveDrawing));

/** Eine Tabelle (Messreihe, Datensatz). */
export function TableView({ table }: { table: DataTable }) {
  return (
    <div className="wsp-table-box">
      <table className="ws-data wsp-table" data-wsp-table={table.rows.length}>
        {table.columns.length > 0 && <thead><tr>{table.columns.map((c, i) => <th key={i} scope="col"><TexText text={c} /></th>)}</tr></thead>}
        <tbody>{table.rows.map((r, i) => <tr key={i}>{r.map((x, j) => <td key={j} className={typeof x === 'number' ? 'ws-data-value' : undefined}>{String(x)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** Ein Medium der Baza: ein Bild gleich, Ton und Film im Spieler; fehlt die Datei, nur ihr Name. */
function MediaView({ src: mediaRef, name }: { src: string; name: string }) {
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
function GraphicView({ src: graphicRef }: { src: string }) {
  const t = useT();
  const { lib } = useCtx();
  const found = useMemo(() => graphicLookup(lib)(graphicRef), [lib, lib.revision, graphicRef]); // eslint-disable-line react-hooks/exhaustive-deps
  const drawing = useMemo(() => (found === null ? null : drawingOfText(JSON.stringify(found.drawing))), [found]);
  if (found === null || drawing === null) return <p className="cg-muted" data-wsp-graphic-missing={graphicRef}>{t('cogitaWorkspace.missing', { ref: graphicRef })}</p>;
  return <figure className="wsp-graphic" data-wsp-graphic={found.id}><Live drawing={drawing} identity={`wsp:${found.id}`} /></figure>;
}

/** DER INHALT EINES MATERIALS (ohne Kopf) — überall gleich: im Reiter, in einer Aufgabe, im Inhalt ("resource"). */
export function ResourceBody({ resource }: { resource: Resource }) {
  const r = resource;
  return (
    <div className="wsp-resource-body" data-wsp-resource-body={r.id}>
      {r.text !== undefined && <Markup text={r.text} />}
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

/** EIN MATERIAL mit Kopf (Name, Art) — offen: aufklappbar; zu: sein Name, was fehlt und was zuerst zu tun ist. */
export function ResourceCard({ resource, avail, plan, done, open = false, onOpen }: {
  resource: Resource; avail: Availability | undefined; plan: WorkspacePlan; done: ReadonlySet<string>; open?: boolean; onOpen?: (task: string) => void;
}) {
  const t = useT();
  const r = resource;
  const name = r.legacy === true ? t('cogitaWorkspace.resources.data') : r.name;
  if (r.legacy === true) return <SharedData data={r.values} open={open} />;
  if (avail?.state === 'locked') {
    /* Material öffnet sich über seine "needs": die offenen Aufgaben dorthin sind die, deren Erledigen es näher bringt. */
    const first = plan.ws.phases.flatMap((p) => p.tasks).filter((k) => avail.reasons.some((x) => (x.kind === 'task' && x.id === k.id) || (x.kind === 'finding' && x.task === k.id)));
    const frontier = [...new Set(first.flatMap((k) => (unlockFrontier(plan.ws, done, k.id).length > 0 ? unlockFrontier(plan.ws, done, k.id) : [k.id])))];
    return (
      <section className="wsp-resource is-locked" data-wsp-resource={r.id} data-wsp-locked="">
        <h4 className="wsp-locked-head">{name} <span className="wsp-kind">{t(`cogitaWorkspace.kind.${r.kind}`)}</span></h4>
        <p className="cg-muted">{t('cogitaWorkspace.resources.lockedSays')}</p>
        <LockReasons reasons={avail.reasons} plan={plan} {...(onOpen === undefined ? {} : { onOpen })} />
        {onOpen !== undefined && <DoFirst tasks={frontier.filter((id) => !done.has(id))} plan={plan} onOpen={onOpen} />}
      </section>
    );
  }
  return (
    <details className="wsp-resource" open={open} data-wsp-resource={r.id}>
      <summary><span className="wsp-resource-name">{name}</span> <span className="wsp-kind">{t(`cogitaWorkspace.kind.${r.kind}`)}</span></summary>
      <ResourceBody resource={r} />
    </details>
  );
}

/** DER REITER „Materiały": alles Material, offenes und noch zu. */
export function ResourcesTab({ plan, state, avail, onOpenTask }: {
  plan: WorkspacePlan; state: WorkspaceState; avail: ReadonlyMap<string, Availability>; onOpenTask: (task: string) => void;
}) {
  const t = useT();
  const list = resourcesOf(plan.ws);
  const locked = list.filter((r) => avail.get(r.id)?.state === 'locked').length;
  return (
    <section className="wsp-pane" data-wsp-pane="materialy" data-wsp-resources={list.length} data-wsp-resources-locked={locked}>
      <h3 className="wsp-pane-title">{t('cogitaWorkspace.tabs.materialy')}</h3>
      {locked > 0 && <p className="cg-muted">{t('cogitaWorkspace.resources.lockedCount', { count: locked })}</p>}
      {list.map((r) => <ResourceCard key={r.id} resource={r} avail={avail.get(r.id)} plan={plan} done={state.done} open={r.id === DATA_RESOURCE || list.length === 1} onOpen={onOpenTask} />)}
    </section>
  );
}
