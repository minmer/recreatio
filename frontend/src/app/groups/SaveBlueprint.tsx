/**
 * P5 — „ZAPISZ JAKO WZÓR" an jeder Gruppe, die ich führe: ihre Rollen mit ihren Rechten und was sie hat (Rozmowa,
 * Kanał, Terminarz; aus einem Bauplan auch Formular und Baza) als Bauplan — ohne Menschen und ohne ihre Namen. Er
 * bleibt auf diesem Gerät („Nowa grupa" bietet ihn an) und lässt sich als Datei mitnehmen.
 */

import { useEffect, useState } from 'react';

import { loadMembers } from '../areas/area';
import { keyFrom } from '../areas/areaJson';
import { loadCalendars } from '../calendar/calendar';
import { loadChats } from '../chat/chat';
import type { Thing } from '../communities/community';
import { useT } from '../core/i18n';
import { keysFor } from '../core/ringOf';
import { whoNow } from '../core/session';
import { memberLines } from '../people/groupData';
import { namesFor } from '../people/names';
import { Modal } from '../ui/Modal';
import { downloadBlueprint, saveBlueprint } from './blueprints';
import { readBlueprint, shapeToBlueprint, type GroupShape } from './groupPlan';
import { loadGroupSetup } from './groupStore';

/** Die Gestalt einer Gruppe, wie ein Bauplan sie braucht — aus dem, was der Dienst und der Bund jetzt sagen. */
export async function groupShapeOf(areaId: string, groupName: string): Promise<GroupShape> {
  const who = whoNow();
  const ring = who === null ? null : await keysFor(who).then((k) => k.ring, () => null);
  const [{ members }, setup, chats, calendars] = await Promise.all([
    loadMembers(areaId),
    loadGroupSetup(ring, areaId).catch(() => null),
    loadChats().then((r) => r.chats, () => []),
    loadCalendars().then((r) => r.calendars, () => [])
  ]);
  const lines = memberLines(members).filter((m) => !m.person);
  const names = await namesFor(lines.map((l) => l.roleId), [areaId]).catch(() => new Map<string, string>());
  const read = setup === null ? null : readBlueprint(setup.stored.blueprint, 'device');
  const bp = read !== null && 'blueprint' in read ? read.blueprint : null;
  const keyOf = new Map(Object.entries(setup?.stored.roles ?? {}).map(([key, roleId]) => [roleId.toLowerCase(), key]));

  const roles = lines.flatMap((l) => {
    const position = bp?.positions.find((p) => p.key === keyOf.get(l.roleId));
    const name = names.get(l.roleId) ?? position?.name ?? null;
    /* Eine Linkrolle von früher (an Bereichen statt an Rollen) ist kein Teil der Gruppe. */
    if (name === null || (position === undefined && name.startsWith('Link: '))) return [];
    return [{ name, capability: l.how, ...(position === undefined ? {} : { position }) }];
  });

  const here = (kind: string) => chats.some((c) => c.areaId.toLowerCase() === areaId.toLowerCase() && c.kind === kind);
  const found: Thing[] = [
    ...(here('area') ? ['chat' as const] : []),
    ...(here('channel') ? ['channel' as const] : []),
    ...(calendars.some((c) => c.areaId.toLowerCase() === areaId.toLowerCase()) ? ['calendar' as const] : [])
  ];
  const later = (bp?.blueprint.things ?? []).filter((x) => typeof x !== 'string');

  return {
    name: bp?.blueprint.name ?? groupName,
    groupName,
    kind: bp?.blueprint.kind ?? null,
    roles,
    things: [...found, ...later],
    ...(bp?.blueprint.settings === undefined ? {} : { settings: bp.blueprint.settings }),
    ...(bp?.blueprint.under === undefined ? {} : { under: bp.blueprint.under }),
    ...(bp?.blueprint.rename === undefined ? {} : { rename: bp.blueprint.rename }),
    ...(bp?.blueprint.words === undefined ? {} : { words: bp.blueprint.words })
  };
}

export function SaveBlueprint({ areaId, groupName, onClose }: { areaId: string; groupName: string; onClose: () => void }) {
  const t = useT();
  const [shape, setShape] = useState<GroupShape | 'failed' | null>(null);
  const [name, setName] = useState('');
  const [said, setSaid] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void groupShapeOf(areaId, groupName).then((s) => { if (live) { setShape(s); setName(s.name); } }, () => { if (live) setShape('failed'); });
    return () => { live = false; };
  }, [areaId, groupName]);

  /* Der Name des Bauplans ersetzt seine Worte: wer ihn umbenennt, meint den neuen Namen in jeder Sprache. */
  const doc = shape === null || shape === 'failed' ? null
    : shapeToBlueprint({ ...shape, name, ...(name.trim() === shape.name ? {} : { words: undefined }) });

  const save = () => {
    if (doc === null) return;
    const done = saveBlueprint(doc);
    if ('error' in done) { setFailed(done.error); return; }
    setFailed(null);
    setSaid(t('groups.save.saved'));
  };

  return (
    <Modal title={t('groups.save.title')} onClose={onClose}>
      <div className="wk-group-save" data-group-save={areaId}>
        <p>{t('groups.save.says')}</p>
        {shape === null && <p className="wk-card-muted">{t('groups.new.loading')}</p>}
        {shape === 'failed' && <p className="wk-error">{t('people.person.failed')}</p>}
        {shape !== null && shape !== 'failed' && (
          <>
            <label className="wk-field">
              <span>{t('groups.save.name')}</span>
              <input value={name} maxLength={120} onChange={(e) => { setName(e.target.value); setSaid(null); }} data-group-save-name="" />
            </label>
            <p className="wk-card-muted" data-group-save-roles="">{t('groups.save.roles', { count: shape.roles.length })}</p>
            {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
            {said !== null && <p className="wk-done" role="status" data-group-saved="">{said}</p>}
            <div className="wk-actions">
              <button type="button" className="wk-btn" disabled={doc === null || name.trim() === '' || shape.roles.length === 0} onClick={save} data-group-save-go="">{t('groups.save.save')}</button>
              <button type="button" className="wk-link-btn" disabled={doc === null || shape.roles.length === 0}
                onClick={() => { if (doc !== null) downloadBlueprint(doc, keyFrom(name, 40)); }}>{t('groups.save.download')}</button>
              <button type="button" className="wk-link-btn" onClick={onClose}>{t('common.close')}</button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
