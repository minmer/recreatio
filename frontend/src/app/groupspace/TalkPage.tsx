/**
 * THE CONVERSATION inside the entrance: the room the app has, for whoever stands here. An account speaks as a role it can sign for; whoever
 * belongs only through a link holds no such role, so the page says what is possible and offers to ask, instead of a field that fails.
 */

import { useCallback, useEffect, useState } from 'react';

import { LinkChatRoom } from '../chat/LinkChatJoin';
import { PageChatRoom } from '../chat/PageChatView';
import { SeatChatBody } from '../chat/SeatChatView';
import { useT } from '../core/i18n';
import { personFor, type HeldPerson } from '../links/linkPerson';
import type { ThingLine } from '../people/things';
import { useSeat } from '../seats/seatView';
import { Loading } from '../ui/Loading';
import { entrancePath } from './arrange';
import { AskBox } from './AskPage';
import { same, type Caller } from './caller';
import { markSeen } from './seen';

export function TalkPage({ caller, chats, item, again }: { readonly caller: Caller; readonly chats: readonly ThingLine[]; readonly item?: string; readonly again: () => void }) {
  const t = useT();
  const chosen = chats.find((c) => same(c.chat!.chatId, item)) ?? chats[0]!;
  const { chatId, kind, speaks } = chosen.chat!;
  /* Whoever leaves the conversation has read it: the start then counts from here. */
  useEffect(() => {
    const seen = () => { if (caller.kind === 'link') markSeen(caller.areaId); };
    seen();
    /* Also what came, or was written here, while it stood open. */
    window.addEventListener('pagehide', seen);
    return () => { window.removeEventListener('pagehide', seen); seen(); again(); };
  }, [caller.kind, caller.areaId, again]);

  return (
    <section className="gs-talk" aria-label={t('groupHome.talk.title')} data-group-room={chatId}>
      {chats.length > 1 && (
        <nav className="gs-rooms" aria-label={t('groupHome.talk.which')}>
          {chats.map((c) => <a key={c.key} href={entrancePath(caller.areaId, 'rozmowa', c.chat!.chatId)} aria-current={c === chosen ? 'page' : undefined}>{c.label}<small>{c.note}</small></a>)}
        </nav>
      )}
      {caller.kind === 'account' && !speaks && kind === 'area' && (
        <div className="gs-ask-write" data-group-ask-write="">
          <p className="gs-say">{t('groupHome.talk.askToWrite')}</p>
          <AskBox areaId={caller.areaId} who={caller.who} toWrite onIn={again} />
        </div>
      )}
      {caller.kind === 'account' ? <PageChatRoom key={chatId} chatId={chatId} ring={caller.me.ring} asRoleId={caller.me.person.id} />
        : caller.kind === 'seat' ? <SeatRoom key={chatId} token={caller.token} chatId={chatId} />
          : <LinkRoom key={chatId} chatId={chatId} />}
    </section>
  );
}

/** A link reads. Whoever has said who they are writes as that person. */
function LinkRoom({ chatId }: { readonly chatId: string }) {
  const [person, setPerson] = useState<HeldPerson | null | undefined>(undefined);
  const look = useCallback(() => { void personFor(chatId).then(setPerson, () => setPerson(null)); }, [chatId]);
  useEffect(look, [look]);
  if (person === undefined) return <Loading lines={4} />;
  return person === null ? <LinkChatRoom chatId={chatId} under={null} onJoined={look} /> : <SeatRoom token={person.token} chatId={chatId} />;
}

function SeatRoom({ token, chatId }: { readonly token: string; readonly chatId: string }) {
  const { seat, failed } = useSeat(token, null);
  if (seat !== null) return <SeatChatBody seat={seat} only={chatId} />;
  return failed !== null ? <p className="wk-error" role="alert">{failed}</p> : <Loading lines={4} />;
}
