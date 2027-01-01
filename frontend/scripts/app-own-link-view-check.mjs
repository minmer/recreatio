/**
 * 2026-12-31 (0171, DECISIONS R30, R31, R32, R34) — THE PERSONAL LINK IN THE WINDOW: a link that was handed over and is opened for the first time, the closed
 * door, "your link" with what happened to it, the accounts that hold the place (R36: seen, asked about with a new link, let go only with a way in left), "Was
 * that you?" before anything is connected, links for many at once, the words of whoever leads, and which kind a class code is. The real components (`harness/ownLink.tsx`) at
 * 390 and 1280 in German and Polish: nothing is wider than the window, everything to press is large enough, looking uses nothing up.
 *
 *   node scripts/app-own-link-view-check.mjs        (OWN_LINK_SHOTS=<folder> keeps pictures)
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildPage } from './harness/build.mjs';
import { findBrowser, launch } from './harness/cdp.mjs';

let passed = 0, failed = 0;
const check = (name, got, want = true) => {
  if (JSON.stringify(got) === JSON.stringify(want)) { passed += 1; console.log(`ok   ${name}`); } else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
if (findBrowser() === null) { console.log('no browser: skipped'); process.exit(0); }
const workspace = await mkdtemp(join(tmpdir(), 'app-own-link-'));
let b = null;
try {
  const page = await buildPage(workspace, 'ownLink', join(process.cwd(), 'scripts/harness/ownLink.tsx'), {
    lang: 'en', body: 'margin:0', alias: [/core\/ringOf$/, /roles\/roleNames$/, /orbis\/store\/placeAlong$/].map((one) => [one, join(process.cwd(), 'scripts/harness/ownLinkStub.ts')])
  });
  b = await launch({ page, width: 390, height: 844, touch: true });
  const look = `(() => { const show = (e) => e.getClientRects().length > 0; return { wide: document.documentElement.scrollWidth,
    small: [...document.querySelectorAll('button, input:not([readonly]), summary')].filter((e) => show(e) && !e.matches('.wk-modal-x')).map((e) => (e.matches('[type=radio], [type=checkbox]') ? e.closest('label') : e)).filter((e) => e.getBoundingClientRect().height < (e.matches('.wk-link-btn') ? 20 : 34)).map((e) => e.textContent), text: document.body.innerText }; })()`;
  const press = (sel) => b.eval(`document.querySelector('${sel}').click()`);
  const shot = async (name) => { if (process.env.OWN_LINK_SHOTS) await b.shot(join(process.env.OWN_LINK_SHOTS, `${name}.png`)); };
  for (const [width, height] of [[390, 844], [1280, 860]]) for (const lang of ['de', 'pl']) {
    await b.size(width, height, width < 700);
    const at = `${width} ${lang}`;
    const good = async (name) => { const v = await b.eval(look); check(`${at} ${name}: fits, everything can be pressed, no key without its words`, [v.wide <= width, v.small, /\w+\.\w+\.\w+/.test(v.text.replace(/https?:\S+|file:\S+/g, ''))], [true, [], false]); await shot(`${name}-${width}-${lang}`); return v.text; };

    await b.open(`view=handed&lang=${lang}`, 300);
    check(`${at} handed over: the page waits for a press`, await b.until("!!document.querySelector('[data-link-take]:not(:disabled)') && document.body.innerText.includes('Marek')"));
    await good('handed');
    check(`${at} … looking took nothing`, await b.eval("__asked.some((a) => a.includes('take'))"), false);
    await press('[data-link-take]');
    check(`${at} … pressed: a link of one's own, to copy`, await b.until("!!document.querySelector('[data-link-mine] [data-own-link]')"));
    check(`${at} … it is another one`, await b.eval("document.querySelector('[data-own-link]').value.includes('miejsce=') && !document.querySelector('[data-own-link]').value.includes('handed-link')"));
    await good('taken');
    await press('[data-link-go]');
    check(`${at} … and on to the page, with one place`, await b.until("document.querySelector('[data-page]')?.innerText === '1 place'"));

    for (const kind of ['leader', 'first', 'person']) for (const held of [0, 1]) {
      await b.open(`view=closed&case=${kind}&held=${held}&lang=${lang}`, 200);
      check(`${at} closed (${kind}${held ? ', with an account' : ''}): it says so, and the advice is one that works`, await b.until(`!!document.querySelector('[data-link-ended=${kind}] [data-link-advice=${held ? 'account' : 'leader'}]')`));
      await good(`closed-${kind}${held ? '-held' : ''}`);
    }
    await b.open(`view=closed&case=back&held=1&claimed=1&lang=${lang}`, 200);
    check(`${at} closed, because an account came back: said, and that whoever leads can help here`, await b.until("!!document.querySelector('[data-link-ended=back] [data-link-advice=claimed]')") && await b.eval("document.querySelector('[data-link-advice=account]') === null"));
    await good('closed-claimed');

    await b.open(`view=closed&case=person&held=1&say=1&lang=${lang}`, 200);
    check(`${at} closed, and somebody else's account is there: "that was not me" instead of an advice that does not work`, await b.until("!!document.querySelector('[data-link-not-me=asks] button')") && await b.eval("document.querySelector('[data-link-advice]') === null && !__asked.some((a) => a.includes('claim'))"));
    await good('closed-not-me');
    await press('[data-link-not-me-yes]');
    check(`${at} … pressed: said once, and whom to ask now; no way in`, await b.until("!!document.querySelector('[data-link-not-me=done]')") && await b.eval("__asked.filter((a) => a.includes('claim')).length === 1 && document.querySelector('[data-link-not-me] button') === null && !document.body.innerHTML.includes('miejsce=')"));
    await good('closed-not-me-done');
    await b.open(`view=closed&case=person&held=1&say=no&lang=${lang}`, 200);
    await b.until("!!document.querySelector('[data-link-not-me-yes]')");
    await press('[data-link-not-me-yes]');
    check(`${at} … refused: it says so, and the button stays`, await b.until("!!document.querySelector('[data-link-not-me=failed] [role=alert]') && !document.querySelector('[data-link-not-me-yes]').disabled"));

    /* The accounts that hold the place. */
    await b.open(`view=care&case=accounts&lang=${lang}`, 300);
    check(`${at} two accounts: said without unfolding anything`, await b.until("!!document.querySelector('[data-link-accounts=\"2\"]')", 20000));
    await press('[data-link-care] summary');
    check(`${at} … each by name, and which one leads; nobody says "only you"`, await b.until("document.querySelector('[data-place-account=leads]')?.innerText.includes('Marek') && document.querySelector('[data-place-account=other]')?.innerText.includes('Ewa')")
      && await b.eval("!/Nur du|Tylko Ty/.test(document.body.innerText)"));
    check(`${at} … connecting stands in what happened, and by whom`, await b.eval("/Marek: (Konto verbunden|konto połączone)/.test(document.querySelector('[data-link-history]').innerText)"));
    await press('[data-link-new]');
    check(`${at} … a new link asks about each of them; nobody is chosen before`, await b.until("document.querySelectorAll('[data-place-choice]').length === 2") && await b.eval("document.querySelectorAll('[data-place-stays]:checked').length === 0 && document.querySelector('[data-link-new-yes]').disabled"));
    await good('accounts');
    await press('[data-place-choice=leads] [data-place-stays=false]');
    await press('[data-place-choice=other] [data-place-stays=true]');
    await b.until("!document.querySelector('[data-link-new-yes]').disabled");
    await press('[data-link-new-yes]');
    await b.until("__sent.some((s) => s.path === 'take')");
    check(`${at} … the one goes, the other gets the new link`, await b.eval("(() => { const t = __sent.find((s) => s.path === 'take').body; return [t.away.length, t.away[0].endsWith('ba'), t.copies.length, t.copies[0].roleId.endsWith('bb')]; })()"), [1, true, 1, true]);

    /* Connecting: asked before. */
    await b.open(`view=bind&left=3&lang=${lang}`, 300);
    check(`${at} connect: before the press it says what that means`, await b.until("(document.querySelector('[data-bind-means]')?.innerText.length ?? 0) > 100", 20000));
    await good('bind');
    const connect = async () => { await b.until("!!document.querySelector('[data-seat-bind] button[type=submit]:not(:disabled)')"); await press('[data-seat-bind] button[type=submit]'); };
    await connect();
    check(`${at} … somebody learned there: asked first, nothing is connected`, await b.until("!!document.querySelector('[data-bind-first=ask]')") && await b.eval("!__asked.some((a) => a.includes('bind'))"));
    await good('bind-ask');
    await press('[data-bind-no]');
    check(`${at} … "no": nothing is connected`, await b.until("!!document.querySelector('[data-bind-first=no]')") && await b.eval("!__asked.some((a) => a.includes('bind')) && !__said.includes('brought')"));
    await press('[data-bind-back]');
    await connect();
    await b.until("!!document.querySelector('[data-bind-care]')");
    await press('[data-bind-care]');
    check(`${at} … the place of somebody else in the family: connected, and what was learned stays there`, await b.until("!!document.querySelector('[data-seat-bound=stays]')") && await b.eval("__asked.filter((a) => a === 'POST bind').length === 1 && !__said.includes('brought')"));
    await b.open(`view=bind&left=3&lang=${lang}`, 300);
    await connect();
    await b.until("!!document.querySelector('[data-bind-yes]')");
    await press('[data-bind-yes]');
    check(`${at} … "yes": connected with the name, and it comes along`, await b.until("!!document.querySelector('[data-seat-bound=came]')") && await b.eval("__said.includes('yes') && typeof __sent.find((s) => s.path === 'bind').body.nameSealed === 'string'"));
    await b.open(`view=bind&left=0&lang=${lang}`, 300);
    await connect();
    check(`${at} … nobody learned there: no question`, await b.until("!!document.querySelector('[data-seat-bound=nothing]')"));
    /* 2027-01-01 — right after connecting: keep your link, and what happens without it. */
    check(`${at} … connected: save or print the own link, and nobody can help without it, whoever leads neither`, await b.until("!!document.querySelector('[data-bind-keep] [data-own-link]')")
      && await b.eval("/(auch nicht, wer die Gruppe leitet|także ten, kto prowadzi grupę)/.test(document.querySelector('[data-bind-keep]').innerText) && document.querySelector('[data-bind-keep] [data-own-link]').value.includes('miejsce=kept-link')"));
    await good('bind-keep');
    await b.eval("(() => { const own = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow'); Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', { configurable: true, get() { const w = own.get.call(this), doc = this.contentDocument; if (w !== null) w.print = () => { window.__sheet = { words: doc.body.textContent, code: doc.querySelector('svg') !== null }; }; return w; } }); })()");
    await press('[data-bind-keep] [data-own-link-print]');
    check(`${at} … printed: whose place, the address, a code for the camera, and the same sentence`, await b.eval("window.__sheet?.code === true && window.__sheet.words.includes('Nela Harbour') && window.__sheet.words.includes('miejsce=kept-link') && /(auch nicht, wer die Gruppe leitet|także ten, kto prowadzi grupę)/.test(window.__sheet.words)"));
    await b.open(`view=bind&left=-1&lang=${lang}`, 300);
    await connect();
    check(`${at} … it cannot be looked up: nothing is connected`, await b.until("!!document.querySelector('[data-bind-first=unread]')") && await b.eval("!__asked.some((a) => a.includes('bind'))"));

    /* A link others may know: said before connecting, and offered once after it. */
    await b.open(`view=bind&left=0&case=known&lang=${lang}`, 300);
    check(`${at} connect with a link others may know: said before, with the button for a new one`, await b.until("!!document.querySelector('[data-bind-old=before] [data-bind-renew]')", 20000));
    await good('bind-old');
    await connect();
    check(`${at} … offered right after`, await b.until("!!document.querySelector('[data-seat-bound=nothing] [data-bind-old=after] [data-bind-renew]')"));
    check(`${at} … first the question about a new link, then which one to keep`, await b.eval("document.querySelector('[data-bind-keep]') === null"));
    await good('bind-old-after');
    await press('[data-bind-renew]');
    await b.until("!!document.querySelector('[data-link-new-yes]:not(:disabled)')");
    check(`${at} … nothing is made before the press`, await b.eval("__asked.some((a) => a.includes('take'))"), false);
    await press('[data-link-new-yes]');
    check(`${at} … pressed: a new link, and it says so`, await b.until("!!document.querySelector('[data-bind-old=made]')") && await b.eval("__asked.filter((a) => a === 'POST take').length"), 1);
    check(`${at} … and it is the new one that is to be kept`, await b.until("!!document.querySelector('[data-bind-keep] [data-own-link]')") && await b.eval("!document.querySelector('[data-bind-keep] [data-own-link]').value.includes('kept-link')"));
    await b.open(`view=bind&left=0&case=known&lang=${lang}`, 300);
    await b.until("!!document.querySelector('[data-bind-old=before]')", 20000);
    await connect();
    await b.until("!!document.querySelector('[data-bind-renew-no]')");
    await press('[data-bind-renew-no]');
    check(`${at} … "not now": it is offered once, and the one in use is to be kept`, await b.until("!document.querySelector('[data-bind-old]') && !!document.querySelector('[data-seat-bound=nothing]') && !!document.querySelector('[data-bind-keep]')"));
    await b.open(`view=bind&left=0&lang=${lang}`, 300);
    await b.until("!!document.querySelector('[data-seat-bind]')", 20000);
    await new Promise((r) => setTimeout(r, 400));
    check(`${at} … a link of one's own: nothing of it`, await b.eval("document.querySelector('[data-bind-old]') === null"));

    /* Somebody took the account away. */
    await b.open(`view=back&lang=${lang}`, 300);
    check(`${at} taken away: the day until which it can come back, and one button`, await b.until("/2026/.test(document.querySelector('[data-seat-back=offer]')?.innerText ?? '') && document.querySelectorAll('[data-seat-back] button').length === 1", 20000));
    await good('back');
    check(`${at} … looking changed nothing`, await b.eval("__asked.some((a) => a.includes('back'))"), false);
    await press('[data-seat-back-yes]');
    check(`${at} … "I did not do this": the new link is shown`, await b.until("!!document.querySelector('[data-seat-back=done] [data-own-link]')"));
    check(`${at} … sent with the link for the account, its name, and signed`, await b.eval("(() => { const s = __sent.find((x) => x.path === 'back').body; return ['tokenSha256', 'seatKeySealed', 'linkSealed', 'nameSealed'].every((k) => typeof s[k] === 'string'); })()"));
    check(`${at} … nobody else is there: nothing is said of others`, await b.eval("document.querySelector('[data-seat-back-others]') === null"));
    await good('back-done');
    await b.open(`view=back&case=two&lang=${lang}`, 300);
    await b.until("!!document.querySelector('[data-seat-back-yes]')", 20000);
    await press('[data-seat-back-yes]');
    check(`${at} … another account is there: said, and it gets the new link`, await b.until("!!document.querySelector('[data-seat-back-others=\"1\"]')") && await b.eval("(() => { const s = __sent.find((x) => x.path === 'holder-link').body; return s.copies.length === 1 && s.copies[0].roleId.endsWith('bb'); })()"));
    await good('back-two');
    for (const why of ['over', 'leads']) {
      await b.open(`view=back&case=${why}&lang=${lang}`, 300);
      await b.until("!!document.querySelector('[data-seat-back-yes]')", 20000);
      await press('[data-seat-back-yes]');
      check(`${at} … ${why}: it says why, and makes nothing`, await b.until("(document.querySelector('[data-seat-back=offer] [role=alert]')?.innerText.length ?? 0) > 30") && await b.eval("!__sent.some((x) => x.path === 'back')"));
      await good(`back-${why}`);
    }
    await b.open(`view=back&case=faster&lang=${lang}`, 300);
    await b.until("!!document.querySelector('[data-seat-back-yes]')", 20000);
    await press('[data-seat-back-yes]');
    check(`${at} … another device was quicker: back, and no link that does not work`, await b.until("!!document.querySelector('[data-seat-back=done]')") && await b.eval("document.querySelector('[data-seat-back] [data-own-link]') === null"));
    await b.open(`view=closed&case=person&held=1&back=1&say=1&lang=${lang}`, 200);
    check(`${at} … the same behind the link that ended`, await b.until("!!document.querySelector('[data-link-ended] [data-seat-back-yes]')", 20000) && await b.eval("document.querySelector('[data-link-not-me]') === null && document.querySelector('[data-link-advice]') === null"));
    await good('closed-back');
    await b.open(`view=account&case=two&lang=${lang}`, 300);
    check(`${at} two accounts after coming back: said to both, and who did it as far as it is known`, await b.until("!!document.querySelector('[data-place-two]')", 20000)
      && await b.eval("/(nicht angemeldet|bez logowania): /.test(document.querySelector('[data-link-history]').innerText) && !!document.querySelector('[data-place-away]')"));
    await good('account-two');
    await b.open(`view=account&case=waits&lang=${lang}`, 300);
    check(`${at} whoever leads made a link: it waits, and who made it stands there`, await b.until("!!document.querySelector('[data-place-waits]') && !!document.querySelector('[data-place-two]')", 20000) && await b.until("document.querySelector('[data-link-history]')?.innerText.includes('Marek')"));
    await good('account-waits');
    await b.open(`view=care&case=claimed&lang=${lang}`, 200);
    check(`${at} two say that the place is theirs: one sentence on the page, nothing opened, and nothing that leads to it but one fold`, await b.until("!!document.querySelector('[data-place-told] summary')", 20000)
      && await b.eval("!document.querySelector('[data-link-care]').open && !document.querySelector('[data-place-told] details').open && document.querySelectorAll('[data-place-told] summary, [data-place-told] button, [data-place-told] a').length === 1"));
    await good('care-told');
    await b.open(`view=care&case=claimed&kept=1&lang=${lang}`, 200);
    check(`${at} … not read yet: it stands there again`, await b.until("!!document.querySelector('[data-place-told] summary')"));
    await press('[data-place-told] summary');
    await b.until("document.querySelector('[data-place-told] details').open");
    await b.eval('new Promise((done) => setTimeout(done, 200))');
    await good('care-told-open');
    await b.open(`view=care&case=claimed&kept=1&lang=${lang}`, 200);
    check(`${at} … read once: gone from the page`, await b.until("!!document.querySelector('[data-link-care] summary')") && await b.eval("document.querySelector('[data-place-told]') === null"));
    await b.until("!!document.querySelector('[data-link-care] summary')", 20000);
    await press('[data-link-care] summary');
    check(`${at} … and a line in the fold, also for whoever has only the link`, await b.until("!!document.querySelector('[data-link-care] [data-place-two]')"));
    await good('care-claimed');

    /* Letting go. */
    await b.open(`view=account&lang=${lang}`, 300);
    await b.until("!!document.querySelector('[data-place-leave]')", 20000);
    check(`${at} in the account: one's own account is named as such`, await b.eval("document.querySelector('[data-place-account=mine]').innerText.includes('Nela Harbour')"));
    await press('[data-place-leave]');
    check(`${at} … the last way in: the link is shown first, and has to be saved`, await b.until("!!document.querySelector('[data-place-leaving=last] [data-own-link]')") && await b.eval("document.querySelector('[data-place-leave-yes]').disabled"));
    await good('leave');
    await press('[data-place-saved]');
    await b.until("!document.querySelector('[data-place-leave-yes]').disabled");
    await press('[data-place-leave-yes]');
    check(`${at} … then it goes, with the link that was shown`, await b.until("globalThis.__gone === true") && await b.eval("typeof __sent.find((s) => s.path === 'let-go').body.tokenSha256 === 'string'"));
    await b.open(`view=account&case=unknown&lang=${lang}`, 300);
    await b.until("!!document.querySelector('[data-place-leave]')", 20000);
    await b.eval('0');
    check(`${at} … a link of one's own that the account does not know works on: said`, (await press('[data-place-leave]'), await b.until("!!document.querySelector('[data-place-leaving=free]')")) && await b.eval("!document.querySelector('[data-place-leave-yes]').disabled"));
    await good('leave-elsewhere');

    /* Links for many. */
    await b.open(`view=many&lang=${lang}`, 300);
    await b.until("!!document.querySelector('[data-hand-make]')");
    check(`${at} links for many: nothing is made before the press`, await b.eval("!__asked.some((a) => a.startsWith('hand'))"));
    await good('many');
    await press('[data-hand-make]');
    check(`${at} … two made, one failed and is named`, await b.until("!!document.querySelector('[data-hand-links=\"2/3\"] [data-hand-print]') && document.querySelector('[data-hand-links] [role=alert]').innerText.includes('Ben')"));
    await press('[data-hand-make]');
    check(`${at} … the missing one is made, the others not again`, await b.until("!!document.querySelector('[data-hand-links=\"3/3\"] [data-hand-print]')") && await b.eval("__asked.filter((a) => a.startsWith('hand')).length"), 4);
    await good('many-made');

    await b.open(`view=care&lang=${lang}`, 200);
    await b.until("!!document.querySelector('[data-link-care] summary')");
    check(`${at} your link: folded, the address does not stand on the screen`, await b.eval("document.querySelector('[data-own-link]') === null"));
    await press('[data-link-care] summary');
    check(`${at} … unfolded: only you have it, and who made it`, await b.until("!!document.querySelector('[data-link-whose=own]') && document.querySelector('[data-link-history]').innerText.includes('Marek')"));
    await press('[data-link-new]');
    await b.until("!!document.querySelector('[data-link-new-yes]')");
    check(`${at} … a new one is asked about first`, await b.eval("__asked.some((a) => a.includes('take'))"), false);
    await good('care');

    await b.open(`view=care&case=slow&lang=${lang}`, 200);
    await b.until("!!document.querySelector('[data-link-care] summary')");
    await press('[data-link-care] summary');
    await b.until("!!document.querySelector('[data-link-new]')");
    await press('[data-link-new]');
    await b.until("!!document.querySelector('[data-link-new-yes]')");
    await press('[data-link-new-yes]');
    await b.until("!!document.querySelector('[data-link-history]')");
    check(`${at} a new link, and the answer about the old one comes last: the page still says whose the place is`, await b.eval("new Promise((done) => setTimeout(() => done(!!document.querySelector('[data-link-history]')), 2000))"));
    await b.open(`view=care&case=known&lang=${lang}`, 200);
    await b.until("!!document.querySelector('[data-link-care] summary')");
    await press('[data-link-care] summary');
    check(`${at} a link from before: it says that others may have it`, await b.until("!!document.querySelector('[data-link-whose=known]')"));
    await good('care-known');

    await b.open(`view=kinds&lang=${lang}`, 200);
    check(`${at} class codes: both kinds are named`, await b.until("!!document.querySelector('[data-class-code-kind=old]') && !!document.querySelector('[data-class-code-kind=learning]')"));
    await good('kinds');

    /* 2027-01-01 — is a code of the old kind still open: said for every class. `shown`: the code of the class itself; `behind`: an older one behind a new code. */
    for (const [which, count, button, more] of [['none', 0, 0, false], ['shown', 1, 1, false], ['behind', 1, 1, false], ['theirs', 2, 1, true], ['nobodys', 1, 0, true]]) {
      await b.open(`view=codes&case=${which}&lang=${lang}`, 200);
      check(`${at} old codes (${which}): how many, one button where it can be ended`, await b.until(`document.querySelector('[data-class-old-codes]')?.dataset.classOldCodes === '${count}'`) && await b.eval("document.querySelectorAll('[data-class-old-replace]').length"), button);
      check(`${at} … and what somebody else made is said`, await b.eval("/(jemand anderes|ktoś inny)/.test(document.querySelector('[data-class-old-codes]').innerText)"), more);
      check(`${at} … looking ends nothing`, await b.eval("__asked.filter((a) => a.startsWith('POST'))"), []);
      await good(`codes-${which}`);
    }
    await b.open(`view=codes&case=old-service&lang=${lang}`, 200);
    check(`${at} old codes, and a service that does not know the question: what is known of the code that is shown`, await b.until("!!document.querySelector('[data-class-code-kind=old]')"));

    await b.open(`view=office&case=free&lang=${lang}`, 300);
    check(`${at} whoever leads: no link of somebody else, a new one can be made`, await b.until("!!document.querySelector('[data-link-issue]')") && await b.eval("!document.body.innerHTML.includes('miejsce=')"));
    await good('office-free');
    await b.open(`view=office&case=held&lang=${lang}`, 300);
    await b.until("document.body.innerText.length > 40");
    check(`${at} … not for a place with an account`, await b.eval("document.querySelector('[data-link-issue]') === null"));
    await good('office-held');
    check(`${at} … and what helps if the link went to the wrong person`, await b.eval("/„(Das war ich nicht|To nie ja)[“”]/.test(document.body.innerText)"));
    await b.open(`view=office&case=claimed&lang=${lang}`, 300);
    check(`${at} … two claim the place: since when, both by name, and a new link can be made here`, await b.until("/2026/.test(document.querySelector('[data-seat-claimed=\"2\"]')?.innerText ?? '') && /Nela Harbour, Ewa/.test(document.querySelector('[data-seat-claimed=\"2\"]').innerText)") && await b.eval("!!document.querySelector('[data-seat-claim-hand=true]') && !!document.querySelector('[data-link-issue]')"));
    check(`${at} … and that the new link goes on with everything done there, by both`, await b.eval("/(ganz gleich von wem|bez względu na to, kto)/.test(document.querySelector('[data-seat-claim-hand=true]').innerText)"));
    await good('office-claimed');
    await b.open(`view=office&case=inside&lang=${lang}`, 300);
    check(`${at} … not by whoever is in the place themselves: said, and no button`, await b.until("!!document.querySelector('[data-seat-claim-hand=false]')") && await b.eval("document.querySelector('[data-link-issue]') === null"));
    check(`${at} … and what helps if nobody else leads: letting the place go`, await b.eval("/(Meine Plätze|Moje miejsca)/.test(document.querySelector('[data-seat-claim-hand]').innerText)"));
    await good('office-inside');
    await b.open(`view=office&case=waits&lang=${lang}`, 300);
    check(`${at} … it says that the last one still waits`, await b.until("!!document.querySelector('[data-link-waits]')"));
    await good('office-waits');
  }
  check('no fault in the console', b.problems ?? [], []);
} catch (e) { failed += 1; console.error('FAIL the check stopped:', e); }
if (b !== null) await b.close();
await rm(workspace, { recursive: true, force: true }).catch(() => undefined);
console.log(`\n${passed} ok, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
