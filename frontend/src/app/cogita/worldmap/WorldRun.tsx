/**
 * 2026-11-09 — EIN DURCHGANG (spec §7.1, Entscheidung 7): jede Karte des Ortes einmal, gemischt; eine falsche kommt am Ende
 * wieder, bis sie sitzt; eine Karte, deren Infos alle schon sassen (auch aus anderen Kombinationen), fragt er nicht mehr. Alles beim ersten
 * Mal richtig: „Mistrzowsko" — alle Stufen auf einmal, die höchste Auszeichnung. Jede Antwort ist eine gewöhnliche Antwort (`via: "run:<id>"`); am Ende geht der Durchgang als Stapel `run`
 * hinaus (nur für den Halter versiegelt) und die Stufe rechnet sich neu. Ein Dienst vor 0140: der Durchgang ist verborgen.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { tFor } from '../../core/i18n';
import { newId } from '../../core/ids';
import type { Card } from '../cardBasics';
import { answerEvidence, answerFacts } from '../cards';
import { useCardsAhead } from '../ahead';
import { CardFace, storedGiven } from '../CardFace';
import { baseLang } from '../lang';
import { learnFeatures, renamer, type Learner } from '../learn';
import type { CogitaLibrary } from '../store';
import { attemptsText } from './WorldLevels';
import { effectiveWorldFor, reportDueFor } from './wmReview';
import { oneEach, ownLast, pickVariant, unitOf } from '../variants';
import { counted, finishRun, levelOf, rulesInForce, runAnswer, runCard, runDone, runSkip, runSkips, factsOfCard, startRun, type RunRecord, type RunSession } from './wmRuns';
import './worldmap.css';

interface RunOutcome {
  readonly run: RunRecord;
  readonly before: number;
  readonly after: number;
}

/** 2026-12-26 — what the run's frame (the arena, `RunArena.tsx`) shows: questions still open, already right, and the last answer. */
export interface RunTold { readonly left: number; readonly taken: number; readonly last: { readonly right: boolean; readonly score: number; readonly n: number } | null }

export function WorldRun({ lib, learner, place, name, cards, reached, onClose, placed = false, onTell, kept }: {
  lib: CogitaLibrary;
  learner: Learner;
  place: string;
  name: string;
  /** Die Karten des Ortes. */
  cards: readonly Card[];
  /** 2026-12-26 — die Stufe, die der Turm jetzt hat (das Weltmodell der Karte); fehlt sie: die seiner gespeicherten Durchgänge. */
  reached?: number;
  onClose: (outcome: RunOutcome | null) => void;
  /**
   * 2026-12-23 (STORY, W4 — "one header for all") — in a place of the world: the stage's header carries the name and the way back
   * (‹ / Esc); the run says only how far it is. Elsewhere (a teaching path) it keeps its own way back.
   */
  placed?: boolean;
  onTell?: (s: RunTold) => void;
  /** 2026-12-26 (COGITA-ORDER F5) — a run interrupted by the teacher goes on where it was: the one kept before, and every state of it (`null`: over). */
  kept?: { readonly session: RunSession | null; readonly keep: (s: RunSession | null) => void };
}) {
  const L = baseLang(lib);
  const t = tFor(L);
  const eff = effectiveWorldFor(lib, learner);
  const mine = useMemo(() => [...learner.progress.runs.values()].filter((r) => r.place === place), [learner.progress.runs, place]);
  const rules = rulesInForce(eff);
  const before = levelOf(mine, rules, eff.levels);
  const held = reached ?? before.level;
  const level = Math.min(eff.levels, held + 1);
  const rule = rules[level - 1];
  const byKey = useMemo(() => new Map(cards.map((c) => [c.key, c] as const)), [cards]);
  /*
    2026-12-06 (Fassungen, `variants.ts`) — EINE FRAGE JE GRUPPE: der Durchgang führt jede Einheit einmal (ihr Vertreter: die erste Fassung);
    gefragt wird, wenn sie dran ist, die am wenigsten gekonnte Fassung — nach einem Fehler also eine andere, solange es eine gibt. Die
    Prozente der Stufe zählen so über Gruppen.
  */
  const units = useMemo(() => oneEach(cards), [cards]);
  const membersOf = useMemo(() => { const m = new Map<string, string[]>(); for (const c of cards) { const head = units.find((u) => unitOf(u) === unitOf(c))?.key ?? c.key; const l = m.get(head); if (l === undefined) m.set(head, [c.key]); else l.push(c.key); } return m; }, [cards, units]);
  const facts = useMemo(() => Object.fromEntries(units.map((c) => [c.key, factsOfCard(c)] as const)), [units]);
  const shownRef = useRef<{ readonly tag: string; readonly key: string } | null>(null);
  /* Die in diesem Durchgang schon gezeigten Fassungen: eine Wiederholung nach einem Fehler zeigt eine andere, solange es eine gibt. */
  const shownIn = useRef<{ readonly id: string; readonly keys: Set<string> }>({ id: '', keys: new Set() });
  const [allowed, setAllowed] = useState<boolean | null>(learner.holder.kind === 'local' ? true : null);
  useEffect(() => {
    if (learner.holder.kind === 'local') return undefined;
    let alive = true;
    void learnFeatures().then((f) => { if (alive) setAllowed(f.run); });
    return () => { alive = false; };
  }, [learner]);
  const [session, setSession] = useState<RunSession | null>(null);
  const last = useRef<number | null>(null);
  /* 2026-11-20 — die Fakten, die die letzte Antwort richtig gab (für `runAnswer`). */
  const lastFacts = useRef<string[]>([]);
  const [saving, setSaving] = useState(false);
  const told = useRef<RunTold['last']>(null);
  const tellRef = useRef(onTell);
  tellRef.current = onTell;
  useEffect(() => { if (session !== null) tellRef.current?.({ left: session.queue.length, taken: session.order.length - session.queue.length, last: told.current }); }, [session]);
  const keptRef = useRef(kept);
  keptRef.current = kept;
  useEffect(() => { if (session !== null) keptRef.current?.keep(runDone(session) ? null : session); }, [session]);
  /* 2026-11-10 (Eigentümer) — nach einer falschen Antwort darf man den Durchgang von vorn beginnen (für „Mistrzowsko"). */
  const [lastWrong, setLastWrong] = useState(false);
  /* 2026-11-14 — die Tafel „dieser Durchgang bringt keine Stufe mehr" wurde für diesen Durchgang schon gezeigt (weiter trotzdem). */
  const [lostSeen, setLostSeen] = useState<string | null>(null);
  const fresh = () => { told.current = null; return startRun(newId(), place, units.map((c) => c.key), Date.now(), facts); };
  const restart = () => { last.current = null; setLastWrong(false); setSession(fresh()); };
  /*
    2026-11-10 (Eigentümer: „keine leeren Seiten, die nur sagen, dass es jetzt beginnt oder dass es zu Ende ist — wer erobern will,
    erobert gleich; danach gleich zurück zur Karte, dort sieht man, was sich geändert hat") — der Durchgang beginnt sofort.
  */
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    if (allowed !== true || session !== null) return;
    if (cards.length === 0) { onCloseRef.current(null); return; }
    const was = kept?.session ?? null;
    /* Only the same questions: a tower that got another one since begins again. */
    const same = was !== null && !runDone(was) && was.place === place && was.order.every((k) => byKey.has(k)) && units.every((c) => was.order.includes(c.key));
    setSession(same ? was : fresh());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- einmal, sobald der Durchgang erlaubt ist
  }, [allowed]);
  /* 2026-12-20 — was die nächsten Fragen des Durchgangs brauchen (Bilder, Wzory, Zeichnungen), schon jetzt. */
  useCardsAhead(() => (session?.queue ?? []).slice(1, 8).flatMap((k) => (membersOf.get(k) ?? [k]).slice(0, 3).map((m) => byKey.get(m))), session === null ? null : session.attempts);

  if (allowed === false) {
    return (
      <div className="cg-world-run" data-world-run="server-old">
        <p className="cg-muted">{t('cogitaWorld.run.serverOld')}</p>
        <div className="wk-actions"><button type="button" className="wk-btn" onClick={() => onClose(null)}>{t('cogitaWorld.run.close')}</button></div>
      </div>
    );
  }

  if (session === null) return <p className="cg-muted" data-world-run="starting" data-world-run-for={level}>{t('cogitaWorld.run.title', { name })}{rule === undefined ? '' : ` · ${t('cogitaWorld.run.rule', { pct: rule.pct, attempts: attemptsText(rule.attempts, t) })}`}</p>;

  const key = runCard(session);
  /* Die gezeigte Fassung — fest für diesen Versuch (ein neues Zeichnen wählt nicht neu). */
  const tag = `${session.id}:${key}:${session.attempts}:${runSkips(session)}`;
  if (key !== null && shownRef.current?.tag !== tag) {
    const members = membersOf.get(key) ?? [key];
    const rename = renamer(lib.merges());
    if (shownIn.current.id !== session.id) shownIn.current = { id: session.id, keys: new Set() };
    const chosen = members.length < 2 ? key : pickVariant(members, (k) => ownLast(learner.marks(k, byKey.get(k)?.fingerprint, rename)), () => Math.random(), shownIn.current.keys) ?? key;
    shownIn.current.keys.add(chosen);
    shownRef.current = { tag, key: chosen };
  }
  const card = key === null ? undefined : byKey.get(shownRef.current?.key ?? key);
  const finish = (s: RunSession) => {
    const run = finishRun(s, Date.now(), learner.holder.kind === 'role' ? [learner.holder.roleId] : []);
    const after = levelOf([...mine, run], rules, eff.levels).level;
    setSaving(true);
    void learner.keepRun(run).catch(() => undefined).finally(() => {
      setSaving(false);
      /* Gleich zurück zur Karte: dort spielt sie ab, was sich geändert hat, und der Weg sagt, was nun folgt. */
      onCloseRef.current({ run, before: held, after: Math.max(held, after) });
      /* Step 3 · 3 — ein eroberter Ort ändert, was fällig ist: die Erinnerung des Dienstes gleich neu (alle Karten der Baza). */
      void lib.cards().then((r) => reportDueFor(lib, r.cards, learner, renamer(lib.merges())), () => undefined);
    });
  };
  const next = () => {
    if (key === null || last.current === null) return;
    const s = runAnswer(session, key, last.current, lastFacts.current);
    told.current = { right: last.current >= 0.999, score: last.current, n: (told.current?.n ?? 0) + 1 };
    last.current = null;
    lastFacts.current = [];
    if (runDone(s)) { setSession(s); finish(s); return; }
    setSession(s);
  };
  if (saving || card === undefined) return <p className="cg-muted" data-world-run="saving">{t('cogitaWorld.run.saving')}</p>;
  const n = session.order.length - session.queue.length + 1;
  /*
    2026-11-14 (Eigentümer: „bringt der Durchgang wegen einer falschen Antwort keine bessere Stufe mehr, eine Tafel mit dem Vorschlag einer
    neuen Runde und der Erklärung, warum es nicht reicht") — ZU VIELE FEHLER FÜR DAS ZIEL: zählt eine Stufe „beim ersten Mal", jeder Fehler
    beim ersten Versuch; „mit einer Korrektur", was auch beim zweiten nicht sass; „beliebig" geht nie verloren. Ist schon die letzte Stufe
    erreicht, ist das Ziel der Stern: ein einziger Fehler beim ersten Versuch genügt.
  */
  /* 2026-12-19 (Pomiń) — a card that left the run unanswered (two skips) is not counted (`counted`). */
  const total = counted(session).length;
  const aimStar = held >= eff.levels;
  const firstWrong = Object.values(session.first).filter((c) => c < 0.999).length;
  const secondWrong = Object.keys(session.second).filter((k) => (session.second[k] ?? 1) < 0.999).length;
  const failed = rule === undefined ? 0 : rule.attempts === 'first' ? firstWrong : rule.attempts === 'one' ? secondWrong : 0;
  const maxFail = rule === undefined ? total : total - Math.ceil((total * rule.pct) / 100 - 1e-9);
  const lost = aimStar ? firstWrong > 0 : failed > maxFail;
  if (lost && lostSeen !== session.id && last.current === null && !saving) {
    return (
      <div className="cg-world-run cg-wm-lost" data-world-run-lost={aimStar ? 'star' : level}>
        <h3>{t('cogitaWorld.run.lostTitle')}</h3>
        <p>{aimStar ? t('cogitaWorld.run.lostStar') : t('cogitaWorld.run.lostLevel', { level, pct: rule?.pct ?? 0, attempts: rule === undefined ? '' : attemptsText(rule.attempts, t), failed, allowed: maxFail })}</p>
        <p className="cg-muted">{t('cogitaWorld.run.lostSays')}</p>
        <div className="wk-actions">
          <button type="button" className="wk-btn" autoFocus onClick={restart} data-world-run-lost-restart="">{t('cogitaWorld.run.newRound')}</button>
          <button type="button" className="wk-btn wk-btn-line" onClick={() => setLostSeen(session.id)} data-world-run-lost-go="">{t('cogitaWorld.run.goOn')}</button>
        </div>
      </div>
    );
  }
  const mistaken = lastWrong || session.retrying || Object.values(session.first).some((c) => c < 0.999);
  return (
    <div className="cg-world-run" data-world-run="ask" data-world-run-card={card.key} data-world-run-again={session.retrying ? '1' : '0'}
      data-world-run-first={Object.values(session.first).filter((c) => c >= 0.999).length}>
      {/* 2026-12-19 (owner: "there is a lack of a back button") — leave the run at any card; the answers given so far are already recorded. */}
      {placed ? <p className="cg-muted" data-world-run-count="">{session.retrying ? t('cogitaWorld.run.again') : t('cogitaWorld.run.of', { n: Math.min(n, session.order.length), all: session.order.length })}</p>
        : <p className="cg-muted"><button type="button" className="wk-link-btn" onClick={() => onClose(null)} data-world-run-back="">← {t('cogitaWorld.run.close')}</button>{' · '}{t('cogitaWorld.run.title', { name })} · {session.retrying ? t('cogitaWorld.run.again') : t('cogitaWorld.run.of', { n: Math.min(n, session.order.length), all: session.order.length })}</p>}
      {/* 2026-11-14 (Eigentümer: „ein Fortschrittsbalken zeigt, wo wir gerade stehen") — wie viele Karten des Durchgangs schon gefragt sind. */}
      <span className="cg-wm-runbar" role="progressbar" aria-valuemin={0} aria-valuemax={session.order.length} aria-valuenow={session.order.length - session.queue.length}
        aria-label={t('cogitaWorld.run.of', { n: Math.min(n, session.order.length), all: session.order.length })} data-world-run-progress={session.order.length - session.queue.length}>
        <i ref={(el) => { if (el !== null) el.style.width = `${session.order.length === 0 ? 0 : Math.round((100 * (session.order.length - session.queue.length)) / session.order.length)}%`; }} />
      </span>
      <CardFace key={`${session.id}:${card.key}:${session.attempts}:${runSkips(session)}`} card={card} lib={lib} lang={L}
        stats={{ marks: () => learner.marks(card.key, card.fingerprint, renamer(lib.merges())), spacing: learner.spacing }}
        onAnswered={(o, given, ms) => {
          if (last.current !== null) return;
          last.current = o.correctness;
          setLastWrong(o.correctness < 0.999);
          /*
            2026-11-20 (Eigentümer) — WAS SICH WIEDERHOLT, ZÄHLT EINMAL: jeder Fakt, den die Antwort richtig gab (die anderen gezeigten
            Paare, Sätze, Lücken), deckt im Durchgang jede Karte, die nur ihn fragt; und wie in jeder Powtórka zählt die Antwort für
            die anderen Karten dieses Turms, die dasselbe fragen (`answerEvidence`).
          */
          lastFacts.current = [...answerFacts(card, given, o)].filter(([, x]) => x.correctness >= 0.999).map(([f]) => f);
          const via = `run:${session.id}`;
          learner.together(() => {
            const main = learner.record(card, o.correctness, { via, ms, given: storedGiven(card, given), ...(o.hints === undefined ? {} : { hints: o.hints }) });
            /* Eine Fassung derselben Gruppe bekommt keine Abschrift: die Gruppe hat die Antwort schon (`variants.ts`). */
            for (const p of answerEvidence(card, given, o, cards).slice(1).filter((x) => card.group === undefined || x.card.group !== card.group))
              learner.record(p.card, p.correctness, { via, ...(p.given === '' ? {} : { given: p.given }), lead: main.answer.id });
          });
        }}
        onNext={next}
        /*
          2026-12-19 (owner: "skip a question without any bad consequences") — „Pomiń”: nothing recorded, never a failure; first skip →
          end of the run, second → it leaves the run and the denominator (`wmRuns.runSkip`). Only skips left: nothing is stored.
        */
        onSkip={() => {
          if (key === null || last.current !== null) return;
          const s = runSkip(session, key);
          if (!runDone(s)) { setSession(s); return; }
          setSession(s);
          if (counted(s).length === 0 || s.attempts === 0) { onClose(null); return; }
          finish(s);
        }} />
      {mistaken ? (
        <div className="wk-note cg-wm-restart" data-world-run-restart-hint="">
          <span>{t('cogitaWorld.run.restartSays')}</span>
          <button type="button" className="wk-btn wk-btn-line is-small" onClick={restart} data-world-run-restart="">{t('cogitaWorld.run.restart')}</button>
        </div>
      ) : (
        <p className="cg-wm-restart"><button type="button" className="wk-link-btn" onClick={restart} data-world-run-restart="">{t('cogitaWorld.run.restart')}</button></p>
      )}
    </div>
  );
}
