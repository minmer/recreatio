/**
 * ROLLEN BENENNEN UND WÄHLEN — für die Rozmowy (wen hineinnehmen) und für
 * „Napisz do nas" (wer antwortet, 0081): wen ich schon kenne (aus meinen
 * Rozmowy, mit dem Namen, den er dort trägt) und wen ich mit seinem „kod do
 * rozmów" finde.
 */

import { useEffect, useState } from 'react';

import { loadAreas, loadMembers } from '../areas/area';
import { areaKeys, loadAreaNames, looksLikeCode, openNames, roleCard, type ChatRow, type Invitee } from '../chat/chat';
import type { Ring } from '../core/keys';
import { WorkspaceError } from '../core/session';
import { t, texts, useT } from '../core/i18n';
import type { PeopleRow } from '../people/peopleList';

/** „Osoby", wie dieses Gerät sie kennt, und ihr Suchen (aus `people/peopleList.ts`, erst beim Öffnen geladen). */
interface PeopleSource {
  readonly rows: readonly PeopleRow[];
  readonly filter: (rows: readonly PeopleRow[], query: string) => PeopleRow[];
}

interface Me {
  readonly ring: Ring;
  readonly names: ReadonlyMap<string, string>;
}

export const KIND: Record<string, string> = texts({ person: 'roles.picker.kind.person', role: 'roles.picker.kind.role', group: 'roles.picker.kind.group', account: 'roles.picker.kind.account' });

export const shortId = (id: string) => id.slice(0, 8);

/** Wie ein Mitglied heisst: sein Name in diesem Bereich, sonst meiner für meine Rollen, sonst Art und Kennung. */
export const nameOf = (roleId: string, kind: string | undefined, names: ReadonlyMap<string, string>, mine: ReadonlyMap<string, string>) => // i18n-ignore — Typen, kein Text
  names.get(roleId) ?? mine.get(roleId) ?? `${KIND[kind ?? 'person'] ?? t('roles.picker.kind.person')} · ${shortId(roleId)}`;

/** Wen ich schon kenne — aus meinen Rozmowy, mit dem Namen, den sie dort tragen. Ohne Schlüssel (`null`): niemanden. */
export function useKnown(me: Pick<Me, 'ring' | 'names'> | null, chats: readonly ChatRow[]): readonly Invitee[] {
  const [known, setKnown] = useState<readonly Invitee[]>([]);
  const key = `${me === null ? '-' : '+'}${chats.map((c) => c.chatId).join(',')}`;

  useEffect(() => {
    let alive = true;
    void (async () => {
      const out = new Map<string, Invitee>();
      if (me === null) { if (alive) setKnown([]); return; }
      for (const chat of chats) {
        let names = new Map<string, string>();
        try { names = await openNames(await areaKeys(me.ring, chat.areaId), chat.areaId, chat.names); } catch { /* ohne Namen */ }
        for (const m of chat.members) {
          if (me.ring.has(m.roleId) || out.has(m.roleId) || m.kind === 'account') continue;
          out.set(m.roleId, { roleId: m.roleId, kind: m.kind, wrapPublicKey: m.wrapPublicKey, name: nameOf(m.roleId, m.kind, names, me.names) });
        }
      }
      if (alive) setKnown([...out.values()].sort((a, b) => a.name.localeCompare(b.name)));
    })();
    return () => { alive = false; };
  }, [key]);

  return known;
}

/**
 * 0081 — WEN ICH AUS MEINEN BEREICHEN KENNE: die Rollen der Bereiche, in
 * denen ich bin, mit dem Namen, den sie dort tragen — etwa „Ksiądz" einer
 * anderen Person in „Bierzmowanie". Einmal je Ansicht; die eigenen nicht.
 */
export function useKnownInAreas(me: Pick<Me, 'ring' | 'names'> | null): readonly Invitee[] {
  const [known, setKnown] = useState<readonly Invitee[]>([]);

  useEffect(() => {
    if (me === null) { setKnown([]); return undefined; }
    let alive = true;
    void (async () => {
      const out = new Map<string, Invitee>();
      const { areas } = await loadAreas().catch(() => ({ areas: [] }));
      await Promise.all(areas.filter((a) => a.myLevel !== null && a.personal !== true).map(async (a) => {
        try {
          const [{ members }, { names: sealed }] = await Promise.all([loadMembers(a.areaId), loadAreaNames(a.areaId)]);
          let names = new Map<string, string>();
          try { names = await openNames(await areaKeys(me.ring, a.areaId), a.areaId, sealed); } catch { /* ohne Namen */ }
          for (const m of members) {
            if (me.ring.has(m.roleId) || m.kind === 'account') continue;
            const name = nameOf(m.roleId, m.kind, names, me.names);
            const had = out.get(m.roleId);
            /* Ein Name schlägt die blosse Kennung. */
            if (had === undefined || (had.name.includes(' · ') && !name.includes(' · '))) {
              out.set(m.roleId, { roleId: m.roleId, kind: m.kind, wrapPublicKey: m.wrapPublicKey, name });
            }
          }
        } catch {
          // Ein Bereich, der nicht aufgeht, hält die anderen nicht auf.
        }
      }));
      if (alive) setKnown([...out.values()].sort((x, y) => x.name.localeCompare(y.name)));
    })();
    return () => { alive = false; };
  }, [me]);

  return known;
}

/**
 * WEN HINEINNEHMEN — jemand, den ich schon aus einer Rozmowa kenne, jemand aus „Osoby" (Paket 6: gesucht beim Namen,
 * die Karte der Person erst beim Antippen), oder — zugeklappt — jemand mit seinem Kod do rozmów (und dem Namen, unter
 * dem er hier steht).
 */
export function InviteePicker({ known, chosen, single, busy, onChange }: {
  known: readonly Invitee[];
  chosen: readonly Invitee[];
  single: boolean;
  busy: boolean;
  onChange: (next: readonly Invitee[]) => void;
}) {
  const t = useT();
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [looking, setLooking] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [people, setPeople] = useState<PeopleSource | null>(null);

  /* „Osoby" — erst die Kopie dieses Geräts, dann die frische Liste; ohne sie bleibt der Kod. */
  useEffect(() => {
    let live = true;
    void import('../people/peopleList').then(async (m) => {
      const kept = m.peopleHere() ?? await m.keptPeople().catch(() => null);
      if (live && kept !== null) setPeople({ rows: kept.rows, filter: m.filterPeople });
      const fresh = await m.peopleNow();
      if (live) setPeople({ rows: fresh.rows, filter: m.filterPeople });
    }).catch(() => undefined);
    return () => { live = false; };
  }, []);

  const add = (one: Invitee) => {
    if (chosen.some((c) => c.roleId === one.roleId)) return;
    onChange(single ? [one] : [...chosen, one]);
  };

  const byCode = async () => {
    setFailed(null);
    if (!looksLikeCode(code)) { setFailed(t('roles.picker.badCode')); return; }
    if (name.trim() === '') { setFailed(t('roles.picker.needName')); return; }
    setLooking(true);
    try {
      const card = await roleCard(code);
      add({ roleId: card.roleId, kind: card.kind, wrapPublicKey: card.wrapPublicKey, name: name.trim() });
      setCode('');
      setName('');
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('roles.picker.notFound'));
    } finally {
      setLooking(false);
    }
  };

  const rest = known.filter((k) => !chosen.some((c) => c.roleId === k.roleId));

  /* Nur Personen (ein Kontakt oder ein Link ist keine Rolle, die man hineinnimmt), nicht schon da oder gewählt. */
  const personOf = (row: PeopleSource['rows'][number]) => row.refs.find((r) => r.kind === 'person') ?? null;
  const takeable = (people?.rows ?? []).filter((row) => {
    const ref = personOf(row);
    return ref !== null && !known.some((k) => k.roleId === ref.id) && !chosen.some((c) => c.roleId === ref.id);
  });
  const found = query.trim() === '' || people === null ? [] : people.filter(takeable, query).slice(0, 6);

  const fromPeople = async (row: PeopleSource['rows'][number]) => {
    const ref = personOf(row);
    if (ref === null) return;
    setFailed(null);
    setLooking(true);
    try {
      const card = await roleCard(ref.id);
      add({ roleId: card.roleId, kind: card.kind, wrapPublicKey: card.wrapPublicKey, name: row.name });
      setQuery('');
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('roles.picker.notFound'));
    } finally {
      setLooking(false);
    }
  };

  return (
    <div className="wk-field wk-chat-pick">
      <span>{single ? t('roles.picker.withWhom') : t('roles.picker.whoElse')}</span>

      {chosen.length > 0 && (
        <span className="wk-slot-people">
          {chosen.map((c) => (
            <span key={c.roleId} className="wk-tag">
              {c.name}
              <button type="button" className="wk-chip-x" aria-label={t('roles.picker.remove', { name: c.name })} disabled={busy}
                onClick={() => onChange(chosen.filter((x) => x.roleId !== c.roleId))}>×</button>
            </span>
          ))}
        </span>
      )}

      {rest.length > 0 && (!single || chosen.length === 0) && (
        <span className="wk-appt-hits">
          {rest.map((k) => (
            <button key={k.roleId} type="button" className="wk-appt-hit" disabled={busy} onClick={() => add(k)}>
              + {k.name}
            </button>
          ))}
        </span>
      )}

      {(!single || chosen.length === 0) && takeable.length > 0 && (
        <span className="wk-chat-people">
          <input type="search" value={query} placeholder={t('peopleList.findPlaceholder')} aria-label={t('peopleList.find')}
            onChange={(e) => setQuery(e.target.value)} />
          {found.length > 0 && (
            <span className="wk-appt-hits">
              {found.map((row) => (
                <button key={row.key} type="button" className="wk-appt-hit" disabled={busy || looking} onClick={() => void fromPeople(row)}>
                  + {row.name}
                </button>
              ))}
            </span>
          )}
          {query.trim() !== '' && found.length === 0 && <span className="wk-side-quiet">{t('whoReads.ask.nobody')}</span>}
        </span>
      )}

      {(!single || chosen.length === 0) && (
        <details className="wk-fold wk-chat-bycode-fold" open={people !== null && takeable.length === 0 ? true : undefined}>
          <summary>{t('roles.picker.byCode')}</summary>
          <span className="wk-chat-bycode">
            <input value={code} placeholder={t('roles.picker.codePlaceholder')} aria-label={t('roles.picker.code')}
              onChange={(e) => setCode(e.target.value)} />
            <input value={name} placeholder={t('roles.picker.namePlaceholder')} aria-label={t('roles.picker.name')}
              onChange={(e) => setName(e.target.value)} />
            <button type="button" className="wk-link-btn" disabled={busy || looking} onClick={() => void byCode()}>
              {looking ? t('roles.picker.looking') : t('roles.picker.addByCode')}
            </button>
          </span>
          <span className="wk-hint">
            {t('roles.picker.hint')}
          </span>
        </details>
      )}

      {failed !== null && <span className="wk-error">{failed}</span>}
    </div>
  );
}
