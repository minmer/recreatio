/**
 * WHAT GOES WITH AN APPOINTMENT: its group, the group's page, the conversation (and topic) and the forms — each only when it
 * exists and this account can read it. Everything is asked AFTER the dialog stands, one question each, and a line appears
 * when its answer is there; nothing waits for another, and a refusal simply leaves the line out.
 */

import { useEffect, useState, type MouseEvent } from 'react';

import type { AreaRow } from '../areas/area';
import { loadPublicProfile } from '../areas/profile';
import { areaKeysFor, chatKeysOf, loadChats } from '../chat/chat';
import { chatEndpoint } from '../chat/chatFeatures';
import { chatTitles } from '../chat/chatShared';
import { loadTopics, openTopics } from '../chat/chatTopics';
import { useT } from '../core/i18n';
import type { Me } from '../core/me';
import { loadModules } from '../modules/module';
import { openGroup } from '../people/personStore';
import { formPath, pagePath, viewPath } from '../routes';
import { askText } from '../ui/dialogs';
import { Icon, type IconName } from '../ui/icons';
import { splitPath } from '../ui/pathName';

interface Line { readonly key: string; readonly icon: IconName; readonly label: string; readonly href: string }

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

async function conversation(me: Me, areas: readonly AreaRow[], areaId: string, chatId: string | null, topicId: string | null, t: ReturnType<typeof useT>): Promise<Line[]> {
  const { chats } = await loadChats();
  /* The conversation it came from, if readable; otherwise the group's own. */
  const row = chats.find((c) => chatId !== null && same(c.chatId, chatId))
    ?? chats.find((c) => same(c.areaId, areaId) && c.kind === 'area');
  if (row === undefined) return [];
  const name = (await chatTitles(me, [row], areas)).get(row.chatId) ?? row.areaName;
  let topic: string | null = null;
  if (topicId !== null && chatId !== null && same(row.chatId, chatId)) {
    try {
      const { topics } = await loadTopics(chatEndpoint(row.chatId));
      const mine = topics.filter((one) => same(one.topicId, topicId));
      const keys = await chatKeysOf(row.chatId, await areaKeysFor(me.ring, row.areaId, mine.map((one) => one.epoch)));
      topic = (await openTopics(keys, mine))[0]?.title ?? null;
    } catch { /* the conversation stands without its topic */ }
  }
  return [{
    key: 'chat', icon: 'chat', href: viewPath('chat', row.chatId),
    label: topic === null ? t('connected.links.conversation', { name: splitPath(name).last }) : t('connected.links.topic', { name: splitPath(name).last, topic })
  }];
}

async function page(areaId: string, t: ReturnType<typeof useT>): Promise<Line[]> {
  const profile = await loadPublicProfile(areaId);
  const path = profile.main?.path;
  return path === undefined || path === null || path === '' ? [] : [{ key: 'page', icon: 'globe', href: pagePath(path), label: t('connected.links.page') }];
}

async function forms(areas: readonly AreaRow[], areaId: string, t: ReturnType<typeof useT>): Promise<Line[]> {
  const office = (areas.find((a) => same(a.areaId, areaId))?.myLevel ?? 'read') !== 'read';
  const { modules } = await loadModules();
  return modules
    .filter((m) => m.kind === 'form' && m.areaId !== null && same(m.areaId, areaId) && !m.closed && (office || (m.audience === 'public' && m.pages.length > 0)))
    .slice(0, 3)
    .map((m) => ({ key: `form:${m.moduleId}`, icon: 'form' as const, href: office ? formPath(m.moduleId) : pagePath(m.pages[0]!), label: t('connected.links.form', { name: m.name }) }));
}

export function EventLinks({ me, areas, areaId, chatId = null, topicId = null, unsaved }: {
  me: Me;
  areas: readonly AreaRow[];
  /** The area of the appointment's calendar: its group. */
  areaId: string;
  chatId?: string | null;
  topicId?: string | null;
  /** The editor: are there changes that following a link would lose? */
  unsaved?: () => boolean;
}) {
  const t = useT();
  const area = areas.find((a) => same(a.areaId, areaId));
  /* A private calendar belongs to no group. */
  const group = area !== undefined && area.personal !== true ? area : null;
  const [found, setFound] = useState<Readonly<Record<string, readonly Line[]>>>({});

  useEffect(() => {
    let alive = true;
    setFound({});
    const put = (slot: string, work: Promise<Line[]>) => {
      void work.then((lines) => { if (alive && lines.length > 0) setFound((was) => ({ ...was, [slot]: lines })); }, () => undefined);
    };
    if (group !== null || chatId !== null) put('chat', conversation(me, areas, areaId, chatId, topicId, t));
    if (group !== null) {
      put('page', page(areaId, t));
      put('form', forms(areas, areaId, t));
    }
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [areaId, chatId, topicId, group?.areaId]);

  const lines = ['page', 'chat', 'form'].flatMap((slot) => found[slot] ?? []);
  if (group === null && lines.length === 0) return null;

  const leave = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (unsaved?.() !== true) return;
    e.preventDefault();
    void askText(t('connected.links.leave')).then((yes) => { if (yes) window.location.hash = href.slice(1); });
  };

  return (
    <section className="wk-box wk-ev-links" aria-label={t('connected.links.title')} data-ev-links="">
      {group !== null && (
        <button type="button" className="wk-line wk-line-first" data-group-open={group.areaId} data-ev-link="group"
          onClick={() => openGroup(group.areaId, group.name)}>
          <span className="wk-line-ic"><Icon name="users" /></span>
          <span className="wk-line-text"><span className="wk-line-title">{group.name}</span><span className="wk-line-sub">{t('people.group.window')}</span></span>
          <span className="wk-line-end"><Icon name="next" /></span>
        </button>
      )}
      {lines.map((one) => (
        <a key={one.key} className="wk-line" href={one.href} onClick={(e) => leave(e, one.href)} data-ev-link={one.key}>
          <span className="wk-line-ic"><Icon name={one.icon} /></span>
          <span className="wk-line-text"><span className="wk-line-title">{one.label}</span></span>
          <span className="wk-line-end"><Icon name="next" /></span>
        </a>
      ))}
    </section>
  );
}
