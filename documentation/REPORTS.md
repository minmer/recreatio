# Reports and takedown

*Built 2026-10-25 (migration 0130). Companions: [DATA-CONTROLLER.md](DATA-CONTROLLER.md),
[EVENTS.md](EVENTS.md). Not legal advice.*

## The rule

Every report goes to the **operator** — the role that runs the service: `Operator:RoleId` in the server configuration,
otherwise the role that leads the page `start`. The operator decides: block, restore, delete for good, or reject.
Nothing is blocked or deleted without a report, and a report can only name what the reporter can read (the service
checks it per kind: public pages for anyone; a page bound to areas, a chat message, a library entry, a non-public form
or appointment only for someone who reads that area; a shared file or a link only by the id that follows from its
secret). Anyone can report, with or without an account (`#/zglos`).

## What is open and what is sealed

Open (so the item can be found): kind, id, page path, area and controller of the item, the reason category.
Sealed in the reporter's browser for the operator role's public wrap key (AES-GCM under a random key, the key wrapped
RSA-OAEP; labels `report_text` / `report_key`): the text, an optional contact, **what the reporter saw** (for sealed
content such as a chat message the operator has no key — he gets only what the reporter leaves in the report) and the
**decision secret** S. The service stores only SHA-256(S) and SHA-256(receipt); nothing about the reporter. A report
can only be decided by someone who opens it, and only about the item it names.

## Deciding

The operator opens the queue (**Sprawy**), unseals the report with the operator role's key and acts. Each decision sends
S and one **step of the chain**, signed in the browser with the operator role's signing key
(`TakedownEntryRecord`: sequence, hash of the previous step — the first hangs on 32 zero bytes —, report, item, action,
signer, time; same bytes as `core/dutyRecords.ts`). The service checks S, that the step is the next one and hangs on the
current head, and the signature — and only then applies the effect in the same transaction. "Sprawdź łańcuch"
recomputes every hash and link and checks every signature in the browser. The chain is the log: it is never emptied.
The service checks it every night as well, together with the record of changes (PEOPLE-AND-GROUPS.md §15.4).

| Action | When | Effect |
| --- | --- | --- |
| block | new or restored report | a `takedown` row; the item is withheld everywhere (pages and files answer 451, parts become a "blocked" placeholder, messages lose their body, forms stop, appointments, library entries, shares and links disappear) |
| restore | blocked or objected | the takedown row goes; the item is back |
| delete | blocked for 14 days, or right after an objection | deleted by id, per kind (`Reports.DeleteForGoodAsync`); files after commit |
| reject | new report | nothing happens to the item |

**The author's account** (2026-12-30, `Reports.Author.cs`, `AuthorAccount.tsx`): beside a report whose content is blocked the operator can block the
account it was written with, after a question, and open it again; beside a report about a person or a personal link, the account of that person, also
before and after the report is closed. It is a signed step of the same chain (`item_kind = 'account'`). Blocked means:
`account.disabled_at` is set, every session ends, signing in is refused (the right password hears that it is blocked and whom to write to, not that there was a report), the person's connections of
an assistant and the assistant links they made rest (`AiAccess.MakerMayAsync`), the phone is not woken and hears of nothing new, messages planned for later
stay unsent. With a personal link connected with the account one still reads but does not write (`Seat.Blocked.cs`, one list of routes, kept equal to
`agreement/writing.ts` by `app-agreement-check`); links not connected with it are untouched, and a place two people hold is written with by the other one
once signed in. After opening the account all of this goes on by itself; nothing is deleted. Blocking needs the report's secret, opening again only the signature,
because the report's text is emptied after half a year. Not offered for the operator's own accounts, for what a group's role wrote, for a person who
stands in two accounts, for a personal link that two accounts hold, and for people without an account (their place in a group ends in the group). Accounts closed by hand are not touched.

No step gives anyone a key to content: blocking is a service-side refusal to serve; deleting removes rows the service
holds anyway.

## A person (2026-12-30, migration 0170)

A person or somebody with a personal link can be reported too (kinds `person` and `seat`), by an account that can see
them, from the menu of a conversation, their window and their page. The sealed letter says who it is; the reported person hears
nothing, and no group is named to the operator unless the reporter writes it. The one exception is said in the form, in general
words: reports go to the operator, so whoever wants to report the operator turns to somebody else they trust, to the police or
another authority. The person itself
cannot be blocked or deleted: the operator reads the letter, may block the account of the person ("The author's account" above, without blocked content
before it), and closes the report (the step `reject`, shown as "Close the report").

**"A child may be in danger"** (`danger`) is a reason for every report. While such a report is open, it stands first in
Sprawy, marked before it is opened, and before everything else in the operator's bell. `GET /report/operator` says with
`persons` whether the service takes both; an app does not offer them otherwise.

## The author

The bell tells the author (the role that wrote the item, or leads its page) what is blocked, why, and until when he can
object. An objection is sealed for the operator like a report (`report_objection` / `report_objection_key`).

## Retention

Sealed texts (report and objection) are emptied 183 days after a final decision (deleted, restored, rejected) by a
daily sweep; what was reported and decided stays, the chain always. Rate limit: 10 reports and 10 status checks per IP
per hour, in memory, forgotten after an hour. "A child may be in danger" has its own allowance, so that others behind the same
address cannot use it up: 10 per hour for each account, 30 per address for people who are not signed in.

## Endpoints

Public: `GET /report/operator` (the operator role's public keys), `GET /report/target`, `POST /report`,
`POST /report/status`. Operator: `GET /workspace/reports`, `GET /workspace/reports/ledger`,
`POST /workspace/report/{id}/decide`, `GET` and `POST /workspace/report/{id}/author`. Author: `GET /workspace/takedowns`, `POST /workspace/takedown/{id}/objection`.
Code: `backend/Api/Reports/`, `frontend/src/app/reports/` (client `reports.ts`, `ReportPage.tsx`, `Sprawy.tsx`).
