/**
 * THE HARNESS PAGE of `app-agreement-view-check.mjs`: a small form that writes through `call()` with the real doorkeeper before it
 * (`agreement/start.ts`), the line to the legal pages, the sign in the header of a page without a foot, the foot of a group. A made-up
 * service answers.
 *
 * With `case=message|person|seat` instead: the line of the operator that blocks an account (`reports/AuthorAccount.tsx`).
 *
 * Query: lang=en|de|pl · dark=1 · look=trail|… · known=0 (agreed to an earlier version) · day=2027-03-01
 */
import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import '../../src/app/app.css';
import '../../src/app/ui/ui.css';
import '../../src/app/styles/reports.css';
import { startAgreement } from '../../src/app/agreement/start';
import { AgreedLine } from '../../src/app/agreement/AgreedLine';
import { LegalLinks } from '../../src/app/agreement/LegalLinks';
import { setAppLang } from '../../src/app/core/i18n';
import { call } from '../../src/app/core/session';
import { holdPage, startTheme } from '../../src/app/core/theme';
import { GroupFooter } from '../../src/app/groupspace/GroupFooter';
import { AboutPage } from '../../src/app/reports/AboutPage';
import { AuthorAccount } from '../../src/app/reports/AuthorAccount';
import { UiHosts } from '../../src/app/ui/dialogs';

const q = new URLSearchParams(location.search);
const win = window as unknown as Record<string, unknown>;
if (q.get('lang') !== null) setAppLang(q.get('lang') as never, false);
startTheme();
holdPage({ mode: q.get('dark') === '1' ? 'dark' : 'light' });

const sent: string[] = [];
const agreed: { version: number; lang: string; at: string }[] = q.get('known') === '1' ? [{ version: 1, lang: 'en', at: '2027-01-05T10:00:00Z' }] : [];
win.__sent = sent;
window.fetch = async (url, init) => {
  const path = new URL(String(url), 'https://recreatio.pl').pathname, method = init?.method ?? 'GET';
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  if (path.endsWith('/agreement')) {
    if (method === 'POST') agreed.push({ ...(JSON.parse(String(init!.body)) as { version: number; lang: string }), at: new Date().toISOString() });
    return json({ ready: true, holder: 'account', ids: ['a1'], agreed });
  }
  if (path.endsWith('/author')) return json({ state: q.get('blocked') === '1' ? 'blocked' : 'open', accountId: 'a9' });
  if (path.endsWith('/controller')) return json({ areaId: 'g1', controller: { id: 'c1', version: 1, name: 'Example School', address: 'Example Street 1, 00-001 Example', email: 'office@example.org', phone: null, dpoName: null, dpoContact: null, authority: null, sourceAreaId: 'g1' } });
  if (method !== 'GET') sent.push(`${method} ${path} ${String(init?.body)}`);
  return json({ ok: true });
};
startAgreement();

function Writing() {
  const [text, setText] = useState('');
  const [says, setSays] = useState('');
  return (
    <form className="wk-form" onSubmit={(e) => {
      e.preventDefault();
      call('/workspace/chat/c1/messages', { method: 'POST', body: JSON.stringify({ text }) }).then(() => { setText(''); setSays('sent'); }, (x: Error) => setSays(x.message));
    }}>
      <input id="text" value={text} onChange={(e) => setText(e.target.value)} aria-label="Message" />
      <button id="send" className="wk-btn">→</button>
      <p id="says" role="status">{says}</p>
    </form>
  );
}

const about = q.get('case') as 'message' | 'person' | 'seat' | null;
createRoot(document.getElementById('root')!).render(about !== null ? (
  <div className="wk-root" style={{ minHeight: '100vh', padding: 16 }}>
    <AuthorAccount kind={about} reportId="r1" ring={{} as never} opRole="o1" head={{} as never} secret="s" onDecided={() => undefined} />
    <UiHosts />
  </div>
) : (
  <div className="wk-root" style={{ minHeight: '100vh', padding: 16 }}>
    <header style={{ display: 'flex', justifyContent: 'flex-end' }}><AboutPage pageId="p1" responsible={null} restricted={false} /></header>
    <Writing />
    <AgreedLine />
    <LegalLinks pages={['privacy', 'terms', 'children', 'deletion']} />
    <GroupFooter areaId="g1" />
  </div>
));
