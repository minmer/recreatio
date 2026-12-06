/**
 * DER NÄCHSTE SCHRITT (2026-12-06) — wo das Werk steht und was jetzt zu tun ist, als EINE Handlung, nach dem Weg aus
 * WORK.md: das Ganze → jede Ebene → Text → Lesen und Kommentieren → Quellen prüfen. Die Leiste über jedem Werk und
 * die Übersicht zeigen ihn; die KI liest ihn über MCP.
 *
 * CONTRACT (owned by the progress agent): signatures used by the UI and the brief.
 *
 * Die Handlungen in ihrer Reihenfolge — die erste, die zutrifft, ist `next`, bis zu drei weitere sind `also`:
 *   describeWhole  das Ganze ist nicht beschrieben (Zweck, Kernsatz, Beschreibung, Leser, Bauweise leer)
 *   reviewWhole    das Ganze ist beschrieben, aber nicht angenommen — annehmen oder kommentieren
 *   nameCore       das Werk hat eine Baza wiedzy, aber das Ganze nennt noch keinen Kernwortschatz (`wholeMarks`)
 *   reviewLevel    auf der Ebene, an der gearbeitet wird, warten beschriebene Teile (vorgeschlagen / geändert)
 *   planBelow      unter einem angenommenen Teil (oder dem angenommenen Ganzen) fehlt die nächste Ebene — oder sie
 *                  steht nur als Titel da; der erste solche Teil in Lesereihenfolge auf dem Weg
 *   writeText      die erste Einheit in Lesereihenfolge, deren Plan bis zu ihr angenommen ist und die keine Prosa hat
 *   readText       geschrieben, aber (in dieser Fassung) nicht gelesen
 *   answerNotes    offene Notizen der KI warten auf den Autor
 *   reviseAgain    was der Autor „nicht zufrieden" genannt hat
 *   checkSources   Abschnitte mit offener Prüfung, veraltetem Urteil oder Vorschlag der KI
 *   fixFindings    Befunde der Stufe „muss"
 *   done           nichts davon
 * „Die unterste Ebene" ist die letzte erklärte Ebene des Werks (`levels`); ohne erklärte Ebenen ist jedes Blatt eine Einheit.
 *
 * Linear in der Zahl der Knoten: ein Gang über den Weg, ein Satz von Merkmalen je Knoten.
 */

import type { Finding } from './workChecks';
import { levelOf, linear, pathOf, readThread, type Stage, type WorkLook, type WorkModel, type WorkNode } from './workModel';
import type { PassageOverview } from './workPassages';
import type { WorkProgress } from './workProgress';

export const GUIDE_ACTIONS = [
  'describeWhole', 'reviewWhole', 'nameCore', 'reviewLevel', 'planBelow', 'writeText', 'readText', 'answerNotes', 'reviseAgain', 'checkSources', 'fixFindings', 'done'
] as const;
export type GuideAction = (typeof GUIDE_ACTIONS)[number];

/** Der Reiter des Werks, in dem die Handlung geschieht. */
export type GuideTab = 'przeglad' | 'poziomy' | 'czytanie' | 'zrodla' | 'kontrola' | 'struktura';

export interface GuideStep {
  readonly action: GuideAction;
  /** Der Knoten, an dem es geschieht (null: das Ganze). */
  readonly node: string | null;
  /** Seine Nummer auf dem Weg („2.1.3") und sein Titel — für den Satz. */
  readonly number: string;
  readonly title: string;
  /** Die Ebene (Tiefe) und ihr Name, wenn es um eine Ebene geht. */
  readonly depth: number | null;
  readonly levelName: string;
  /** Wie viele (Teile, Probleme, Notizen …). */
  readonly count: number;
  readonly tab: GuideTab;
}

export interface Guide {
  readonly stand: {
    readonly wholeStage: Stage;
    /** Die Ebene, an der gearbeitet wird (null: Plan ganz angenommen). */
    readonly depth: number | null;
    readonly levelName: string;
    readonly accepted: number;
    readonly total: number;
    readonly written: number;
    readonly units: number;
  };
  readonly next: GuideStep;
  /** Weitere sinnvolle Schritte (höchstens drei). */
  readonly also: readonly GuideStep[];
}

const WHOLE_FIELDS = ['purpose', 'synopsis', 'description', 'audience', 'approach'] as const;

/** Die Tiefe der untersten erklärten Ebene (ohne erklärte: unendlich — jedes Blatt ist eine Einheit). */
const lowestOf = (model: WorkModel): number => (model.levels.length === 0 ? 0 : model.levels.length - 1);

export function workGuide(model: WorkModel, look: WorkLook, progress: WorkProgress, extra: { readonly findings: readonly Finding[]; readonly passages: PassageOverview | null; readonly pathKey: string }): Guide {
  void look;
  const placed = linear(model, pathOf(model, extra.pathKey));
  const number = new Map(placed.map((p) => [p.node.id, p.number]));
  const pos = new Map(placed.map((p) => [p.node.id, p.pos]));
  const onPath = (n: WorkNode) => pos.has(n.id);
  const childrenOn = (n: WorkNode) => n.children.filter(onPath);
  const stateOf = (id: string) => progress.nodes.get(id);
  const lowest = lowestOf(model);
  const levelName = (depth: number) => levelOf(model, depth).name;
  const step = (action: GuideAction, node: WorkNode | null, count: number, tab: GuideTab, depth: number | null = null): GuideStep => ({
    action, node: node?.id ?? null, number: node === null ? '' : number.get(node.id) ?? '', title: node?.title ?? '',
    depth, levelName: depth === null ? '' : levelName(depth), count, tab
  });
  /* Wo ein Teil weiterbearbeitet wird: mit Text beim Lesen, sonst in den Ebenen. */
  const tabFor = (n: WorkNode): GuideTab => (stateOf(n.id)?.hasText === true ? 'czytanie' : 'poziomy');

  /* -- Der Stand -------------------------------------------------------------------------------------- */
  const d = model.project.data;
  const wholeStage = progress.whole.stage;
  const levelOpen: boolean[] = [];
  let accepted = 0;
  let written = 0;
  let units = 0;
  for (const p of placed) {
    const np = stateOf(p.node.id);
    if (np === undefined) continue;
    if (np.stage === 'accepted') accepted += 1;
    if (np.hasText) written += 1;
    if (childrenOn(p.node).length === 0) units += 1;
    if (np.stage !== 'accepted' && np.stage !== 'remove') levelOpen[p.node.depth] = true;
  }
  const workingDepth = levelOpen.findIndex((x) => x === true);
  const depth = workingDepth < 0 ? null : workingDepth;

  /* -- Die Kandidaten, je Handlung höchstens einer, in Lesereihenfolge ---------------------------------- */
  const steps: GuideStep[] = [];
  const wholeDescribed = WHOLE_FIELDS.some((k) => typeof d[k] === 'string' && (d[k] as string).trim() !== '');
  if (!wholeDescribed) steps.push(step('describeWhole', null, 0, 'poziomy'));
  else if (wholeStage !== 'accepted') steps.push(step('reviewWhole', null, 0, 'poziomy'));
  if (model.bases.length > 0 && model.wholeMarks.length === 0) steps.push(step('nameCore', null, 0, 'poziomy'));

  /* Die Ebene, an der gearbeitet wird: beschriebene Teile ohne Urteil oder seit der Annahme geändert. */
  if (depth !== null) {
    let first: WorkNode | null = null;
    let waiting = 0;
    for (const p of placed) {
      if (p.node.depth !== depth) continue;
      const st = stateOf(p.node.id)?.state;
      if (st === 'proposed' || st === 'changed') { waiting += 1; first ??= p.node; }
    }
    if (first !== null) steps.push(step('reviewLevel', first.parent === null ? null : model.nodes.get(first.parent) ?? null, waiting, 'poziomy', depth));
  }

  /*
    Planen: ein angenommener Teil über der untersten Ebene ohne Kinder (ohne Text), oder einer, dessen Kinder nur als
    Titel dastehen; das Ganze zuerst (angenommen, ohne Teile oder mit unbeschriebenen).
  */
  const notStartedKids = (list: readonly WorkNode[]) => list.filter((c) => stateOf(c.id)?.state === 'notStarted').length;
  let plan: GuideStep | null = null;
  if (wholeStage === 'accepted') {
    const roots = model.roots.filter(onPath);
    if (roots.length === 0) plan = step('planBelow', null, 0, 'poziomy', 0);
    else if (notStartedKids(roots) > 0) plan = step('planBelow', null, notStartedKids(roots), 'poziomy', 0);
  }
  /* Schreiben: angenommen bis hinunter — die Kette wird beim Gang mitgeführt (`ok` je Tiefe). */
  let write: GuideStep | null = null;
  let read: GuideStep | null = null;
  let unread = 0;
  let toWrite = 0;
  const chainOk: boolean[] = [];
  let aiFirst: WorkNode | null = null;
  let aiNotes = 0;
  let againFirst: WorkNode | null = null;
  let againCount = 0;
  for (const p of placed) {
    const n = p.node;
    const np = stateOf(n.id);
    if (np === undefined) continue;
    const ok = np.stage === 'accepted' && (n.depth === 0 ? wholeStage === 'accepted' : chainOk[n.depth - 1] === true);
    chainOk[n.depth] = ok;
    const kids = childrenOn(n);
    if (plan === null && np.stage === 'accepted' && !np.hasText) {
      if (kids.length === 0 && n.depth < lowest) plan = step('planBelow', n, 0, 'poziomy', n.depth + 1);
      else if (kids.length > 0 && notStartedKids(kids) > 0) plan = step('planBelow', n, notStartedKids(kids), 'poziomy', n.depth + 1);
    }
    if (kids.length === 0 && ok && !np.hasText && n.depth >= lowest) {
      toWrite += 1;
      write ??= step('writeText', n, 0, 'struktura', n.depth);
    }
    if (np.hasText && !np.read && np.state !== 'remove') { unread += 1; read ??= step('readText', n, 0, 'czytanie', n.depth); }
    const fromAi = n.thread.filter((x) => !x.done && x.by === 'ai').length;
    if (fromAi > 0) { aiNotes += fromAi; aiFirst ??= n; }
    if (np.state === 'again') { againCount += 1; againFirst ??= n; }
  }
  if (plan !== null) steps.push(plan);
  if (write !== null) steps.push({ ...write, count: toWrite });
  if (read !== null) steps.push({ ...read, count: unread });
  /* Notizen der KI am Ganzen zählen mit (sie warten auf den Autor wie die an einem Teil). */
  const wholeAi = readThread(d).filter((x) => !x.done && x.by === 'ai').length;
  if (aiFirst !== null || wholeAi > 0) {
    steps.push(aiFirst === null ? step('answerNotes', null, wholeAi, 'poziomy') : step('answerNotes', aiFirst, aiNotes + wholeAi, tabFor(aiFirst)));
  }
  if (againFirst !== null) steps.push(step('reviseAgain', againFirst, againCount, tabFor(againFirst), againFirst.depth));

  /* Quellen: der erste Teil in Lesereihenfolge mit offener Prüfung, veraltetem Urteil oder Vorschlag. */
  if (extra.passages !== null) {
    const pending = (c: { open: number; stale: number; proposals: number } | undefined) => (c === undefined ? 0 : c.open + c.stale + c.proposals);
    const total = pending(extra.passages.total);
    if (total > 0) {
      const first = placed.find((p) => pending(extra.passages!.nodes.get(p.node.id)) > 0)?.node ?? null;
      steps.push(step('checkSources', first, total, 'zrodla', first?.depth ?? null));
    }
  }
  /* Befunde „muss": der erste in Lesereihenfolge. */
  const must = extra.findings.filter((f) => f.weight === 'must');
  if (must.length > 0) {
    let first: WorkNode | null = null;
    let best = Number.POSITIVE_INFINITY;
    for (const f of must) {
      const at = f.node === undefined ? undefined : pos.get(f.node);
      if (at !== undefined && at < best) { best = at; first = model.nodes.get(f.node!) ?? null; }
    }
    steps.push(step('fixFindings', first, must.length, 'kontrola'));
  }

  const ordered = steps.sort((a, b) => GUIDE_ACTIONS.indexOf(a.action) - GUIDE_ACTIONS.indexOf(b.action));
  const next = ordered[0] ?? step('done', null, 0, 'przeglad');
  return {
    stand: { wholeStage, depth, levelName: depth === null ? '' : levelName(depth), accepted, total: placed.length, written, units },
    next,
    also: ordered.slice(1, 4)
  };
}

