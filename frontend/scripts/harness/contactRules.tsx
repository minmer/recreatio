/**
 * 0170 — THE HARNESS PAGE of `app-contact-rules-check.mjs`: "no new conversation with this person" where it is offered. The real parts
 * with a made-up account (`stubRuleKeys.ts`); the service is `window.fetch`, answered by the check.
 *
 * Query: at=menu|remove|removeGroup|person|personClass|own|list · lang=en|de|pl · seat=1: Ben has only a personal link
 */
import { createRoot } from 'react-dom/client';
import { Component, createElement, useState, type ReactNode } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/styles/people.css';
import '../../src/app/styles/chat.css';
import { RulesPage } from '../../src/app/account/RulesPage';
import { ChatHeader } from '../../src/app/chat/ChatKit';
import { PersonActions, useAboutPerson } from '../../src/app/chat/ContactRuleParts';
import { RemoveChat } from '../../src/app/chat/ChatRoom';
import type { RuleTarget } from '../../src/app/chat/contactRules';
import { setAppLang } from '../../src/app/core/i18n';
import { knowWho } from '../../src/app/core/session';
import { UiHosts } from '../../src/app/ui/dialogs';

class Catch extends Component<{ children: ReactNode }, { e: string | null }> {
  state = { e: null as string | null };
  static getDerivedStateFromError(e: Error) { return { e: String(e?.stack ?? e) }; }
  render() { return this.state.e !== null ? createElement('pre', { id: 'err' }, this.state.e) : this.props.children; }
}

const q = new URLSearchParams(location.search);
if (q.get('lang') !== null) setAppLang(q.get('lang') as never, false);
knowWho({ accountId: '0a1b2c3d-0000-4000-8000-0000000000f1', loginId: 'anna' } as never);

const BEN = { kind: q.get('seat') === '1' ? 'seat' as const : 'person' as const, id: '0a1b2c3d-0000-4000-8000-00000000000b' };
const CHAT = '0a1b2c3d-0000-4000-8000-0000000000c1';
const them: RuleTarget = { name: 'Ben', refs: [BEN], chatId: CHAT };

function Menu() {
  const about = useAboutPerson(them);
  return (
    <>
      <ChatHeader title="Ben" menu={[...about.items]} search="" onSearch={() => undefined} quiet={false} />
      <p id="stands">{String(about.stands)}</p>
      {about.view}
    </>
  );
}

function Remove({ group = false }: { group?: boolean }) {
  const about = useAboutPerson(group ? null : them);
  const [open, setOpen] = useState(true);
  return open ? <RemoveChat chatId={CHAT} title={group ? 'Choir' : 'Ben'} kind={group ? 'group' : 'direct'} seats={0} them={about.atRemove} onClose={() => setOpen(false)} /> : <p id="closed">closed</p>;
}

const at = q.get('at');
createRoot(document.getElementById('root')!).render(
  <Catch>
    <main className="wk-root wk-page">
      {at === 'menu' && <Menu />}
      {at === 'remove' && <Remove />}
      {at === 'removeGroup' && <Remove group />}
      {at === 'person' && <PersonActions refs={[BEN]} name="Ben" own={false} />}
      {at === 'personClass' && <PersonActions refs={[BEN]} name="Ben" own={false} from="class" />}
      {at === 'own' && <PersonActions refs={[BEN]} name="Ben" own />}
      {at === 'list' && <RulesPage />}
    </main>
    <UiHosts />
  </Catch>
);
