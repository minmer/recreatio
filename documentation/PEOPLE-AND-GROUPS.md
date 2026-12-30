# People, groups and access — analysis and design

Status: analysis 2026-12-20; the owner's decisions of the same day and a second reading of the code are built in
(2026-12-21), and so are his decisions of 2026-12-23: one build with checkpoints, two copies for every step that
touches data (§12.2), helpers accepted (§14.5), session links as the one exception (§14.6). Phase 0 is approved and being
built (§12.2). Every claim
is tied to `path:line` (repo-relative). Where a document and the code disagree, the code wins and the place is marked
**DOC/CODE**. Earlier proposals (the page "Working with many groups") are checked in §8.7.

Contents: 0 In one page · 1 Constraints checked · 2 Answers to the open questions · 3 Doors · 4 Groups ·
5 People lists · 6 Tasks · 7 Chats and "its people" · 8 The mess · 9 Target as experience · 10 Target as structure
(designs A–E) · 11 Scenarios · 12 Plan (phases, Phase 0 in detail, Phase 1, migrations, tests, risks) ·
13 Decisions of the owner · 14 Who may take rights away (14.6 session links) · 15 The signed record of changes

---

## 0. In one page

**What is wrong.**
- **A person has no identity across doors.** It is a person role, a seat (one per form, link or device), or a
  personal link role (§3.7). The connections that do exist are hidden on purpose or half-built: `access_holder` is
  visible only to the person, and holders of a group role are hidden from its leaders (`backend/Api/Roles/Roles.cs:227-228`).
  There are more than ten name stores (§8.3).
- **Groups come in twelve shapes** (§4). Underneath they are mostly the same thing, an area. There are three
  different "classes" that share one kind and one role key.
- **The service gives nothing through nesting** (`backend/Api/Areas/Area.cs:113-140`). Levels exist only where the
  communities importer writes them out as certificates.
- **Nothing targets several groups.** All three task models and the chat are one group at a time (§6, §7).
- **No time.** Nothing ends a membership on a date, and certificate renewal even revives expired ones (§4.3).

**Fix first (Phase 0, §12.2).** These defects need no design decision:
1. Any account that reads an area can open every link person's seat key. It can then act as them; in a class, a
   student can act as any guest classmate.
2. Anyone who redeemed a role link can revoke, rename or retype the role it gives. In a class, one student can
   remove "Uczniowie" for everyone, or silently cut off everybody who joined through the class code. Eight more paths
   let someone who does not lead take access away from others (§14.3).
3. With "sub-units see", the community root document can be opened by every member link, leaders-only fields
   (health, diet, parent phone) included.
4. A person release can be sealed under a public key.

Details are in §8.1.

**Recommendation: Design B, "one shape for groups, windows over everything"** (§10.3).
- Every group is an area, and so is a selection of groups ("a group made of groups").
- A person window and a group window are computed in the browser from sections that modules register.
- "Same person" is a private note of the leader who makes it (§13.1).
- Only the one who leads takes rights away (§14).
- Every change is recorded and signed: role, person, time (§15).
- Memberships get an end.
- Any group can be renamed and rolled over each year instead of moving people, so no link changes.

It needs small additive migrations and no new cryptography. Key rotation is decided out.

**State (2026-12-23):** Phase 0 approved for building, testing and going live in the planned order, each production
step on its own confirmation (§12.2). The seven questions are answered (§13); direct chat deletion is decided (§14.3);
groups fed from a form field are general (§13.4).

---

## 1. Your constraints, checked against the code

| # | Constraint (as you stated it) | Verdict | Evidence |
|---|---|---|---|
| 1 | The browser holds the keys; the service stores ciphertext and never decrypts (except the AI link) | **QUALIFIED.** It holds at rest. But at registration the service generates the master key, and at every login it receives the Argon2id result (PasswordKey), which alone opens `master_key_sealed`. The comment says the opposite | `backend/Api/Identity/Auth.cs:116` (master key on the server), `:211` (PasswordKey received), **DOC/CODE** `Auth.cs:22-23` |
| 2 | Names are sealed (0097) | **CONFIRMED, with leaks.** `invitation.label` is plaintext; a community link label is position + unit name. Chat members get it as `via`. Area names are plaintext, including mini areas | `backend/Api/Chat/Chat.Messages.cs:103-105`; `backend/Api/Forms/Form.Virtual.cs:969` |
| 3 | Every seat has its own key, wrapped under the link key and under the area epoch key (`seat_key_for_area`, 0023) | **CHANGED.** The envelope depends on the origin. A self-registered seat has its key under the **intake RSA** key (`seat_key_for_intake`), not the area epoch. A link person's seat is under the area epoch key, which every reader of the area holds (defect S1). `seat_key_for_office` is never read | `backend/Api/Forms/Form.Submit.cs:375-403`; `frontend/src/app/links/linkPerson.ts:167`; `backend/Api/Forms/Seat.cs:128-137` |
| 4 | A public self-registration makes a new seat; a token submission attaches; one submission has one seat | **CONFIRMED, with gaps.** A submission has **at most** one seat: office entries and claim-only entries have none. The token path does not check that the form relates to the seat's area, so another area's office cannot name or relink such a seat | `backend/Api/Forms/Form.Submit.cs:189-209, 273-277`; `backend/Api/Forms/Form.Entries.cs:186-197` |
| 5 | Person data is `person_value`, released per area as `person_release` | **CONFIRMED, with gaps.** A release may be sealed under a **public** epoch key. The area is not in the AAD. Any non-account role, not only kind `person`, can hold values | `frontend/src/app/account/person.ts:192-204, 68-69`; `backend/Api/Identity/Person.cs:327-403, 497-513` |
| 6 | Creating a role = 2× RSA-4096 | **CONFIRMED.** Registration makes 4 pairs: the root on the server (comment: ~15 s), the first person in the browser. Every link is a role. Seats are deliberately not roles | `backend/Kernel/RoleKeys.cs:57-91`; `backend/Api/Identity/Auth.cs:134, 283`; `frontend/src/app/core/crypto.ts:562-588`; `backend/Api/Sql/0091_role_access.sql:26-27` |
| 7 | No key rotation; epochs only at area or mini-area creation | **CONFIRMED.** The reasons `member_left` and `rotation` exist only in a CHECK constraint. Two comments promise effects that do not happen | `backend/Api/Areas/Area.Create.cs:227-249`; `backend/Api/Forms/Form.Virtual.cs:957-962`; `backend/Api/Sql/0001_identity.sql:189-190`; **DOC/CODE** `backend/Api/Roles/Roles.Invites.cs:599`, `frontend/src/app/links/AccessLinks.tsx:21-23` |
| 8 | Certificates last 2 years and are renewed in a leader's browser; community links last 365 days | **CONFIRMED, plus a bug.** Renewal also renews **expired** certificates and makes the renewer the issuer. Class links also last 365 days, kind-role links 90 or 365, the default is 30. No endpoint extends a link | `backend/Api/Areas/Area.Renew.cs:42-52, 142-150, 193-203`; `frontend/src/app/communities/communityImport.ts:279`; `frontend/src/app/cogita/classes/classes.ts:180-185`; `backend/Api/Roles/Roles.Invites.cs:40-48, 81, 141` |
| 9 | Collecting data needs a data controller | **CONFIRMED, with gaps.** The rule is "nearest live controller up the chain, depth 16". Re-parenting rewrites the answer for past dates. A form's clause comes from the module's area, while answers go to each field's area | `backend/Api/Areas/Controllers.cs:84-122, 81-82`; `backend/Api/Areas/Area.Setup.cs:202-260`; `backend/Api/Forms/Form.cs:405-425` |
| 10 | The service never re-seals | **CONFIRMED.** The 0037 re-wrap happens in the office's browser | `frontend/src/app/forms/useFormOffice.tsx:529`; `backend/Api/Forms/Form.Config.cs:107-123` |
| 11 | A Cogita class = an area of kind `class` under the base's area, role "Uczniowie", an intake and a QR link, from one base | **CONFIRMED, with nuances.** The class goes under the base area **only if** the creator may admit people there; otherwise it is top level. The intake is sealed for the **creator's person**, so co-teachers cannot open progress. The kind is the same as a 0134 school class | `frontend/src/app/cogita/classes/classes.ts:136-176, 148, 166` |
| 12 | `learn_batch` belongs to a role or a seat | **CONFIRMED** | `backend/Api/Sql/0109_cogita.sql:81-103` |
| 13 | Chat messages carry `author_role_id` (0052) | **CONFIRMED, plus more.** Messages also carry `author_access_id` (0053, the seat) and `author_person_id` (0095). The person is in neither the signature nor the AAD | `backend/Api/Sql/0052_chat.sql:68`; `0053_chat_seats.sql:85-103`; `0095_chat_person.sql:21-24`; `backend/Kernel/MessageRecord.cs:22-40` |

---

## 2. Answers to the questions you could not settle

### 2.1 Can the leader of a base's area open learners' progress?

**No. Only the class creator can.**

How a batch is sealed (`frontend/src/app/cogita/learn.ts:409-425`):
- One random key K seals the batch (AAD `cogita|learn_batch|<id>`).
- `key_for_holder` is K, RSA-wrapped to the person role's wrap key (account learner) or P-256-wrapped to the
  seat's chat identity (guest) (`frontend/src/app/cogita/holders.ts:27-55`).
- `key_for_area` is K, RSA-wrapped to the **intake** public key of the target area (`holders.ts:133-173`). For 0136
  mini areas it is sealed under the epoch key instead. It is NULL for a personal area and for `run` batches.

Where the batch goes:

| Situation | Target area | Source |
|---|---|---|
| Learning on the class page | that class | `frontend/src/app/cogita/classes/ClassPage.tsx:643` |
| Learning in Nauka | the **first** class of the base, sorted by name (bug B3) | `frontend/src/app/cogita/classes/classes.ts:123-125` |
| No class | the learner's own area (no `key_for_area`) | — |
| The base has `storageAreaId` | that area | — |

Who can read it:
- The class intake is sealed for the creator's person role (`classes.ts:166`;
  `frontend/src/app/forms/intake.ts:51-58, 89-91`), so only the creator opens it.
- A co-teacher with admin on the class can list the ciphertext but not open it.
- The base area's leader cannot even list it. Rights are exact-scope (`backend/Api/Areas/Area.cs:113-140`), and the
  service reports such batches only as `hiddenAreas`/`hiddenLearners` (`backend/Api/Cogita/Cogita.cs:566-573`).
- `GET /workspace/learn/area/{id}/batches` needs only Read (`Cogita.cs:474`). Students therefore see classmates'
  holder ids, times and counts, but no content.

### 2.2 How is a seat's chat message stored, and how does the UI name it?

**Storage.**
- `author_access_id` = the seat, signed with the seat's P-256 identity (`backend/Api/Chat/Chat.Messages.cs:545-557`).
- `author_role_id` and `author_person_id` are NULL.
- The sealed body carries `name` (self-claimed) and `via` (`frontend/src/app/chat/chat.ts:384-389`).
- A link person's `via` also comes from plaintext `invitation.label` (`Chat.Messages.cs:103-105`).

**Display.**
1. `messageAuthor` (`frontend/src/app/chat/chatAuthor.ts:127-141`) takes the name from the body first, then the
   office's seat name. That order prefers the self-claimed name (`chatAuthor.ts:130`).
2. `authorText` makes "Imię Nazwisko (Rola)" (`chatAuthor.ts:143`).
3. The result is drawn as plain text, `div.ch-author`, which is **not clickable**
   (`frontend/src/app/chat/ChatLog.tsx:886-889`).

The client already holds `authorRoleId`, `authorPersonId` and `authorSeatId` for every message
(`Chat.Messages.cs:232-256`). A click can therefore open a person window without any server change.

### 2.3 What does `Audience.PeopleOf` cover?

It covers **seats only**. It is a predicate on one `app.access` row (`backend/Api/Areas/Audience.cs:104-112`) with
four branches:
1. the seat's own area;
2. a live, not hidden registration of a form attached through `audience_form`;
3. the `access_role_area` view;
4. an `access_grant`.

It misses:
- account persons, who belong through certificates and `holds`;
- anonymous link holders, who cannot be listed at all, only counted per link;
- the area hierarchy;
- `is_hidden` in branches 3–4.

Its callers are the chat, one-to-one meetings, "Napisz do nas", the bell and the read-messages step (§7).

**Verdict:** it is not a definition of "members of a group" on its own. A usable definition is:
- members = certificate holders on the area, expanded through `holds`;
- ∪ seats per `PeopleOf`;
- ∪ link holders, as a number per link.

### 2.4 Can a leader add an existing seat or person to another area's role without the person?

| Who | Possible? | How | Limits |
|---|---|---|---|
| Account person, or a personal link role | **Yes** | `joinArea`/`GrantAsync` gives **any existing role** a certificate plus an epoch key grant. The subject only has to exist and must not be an account root; the granter must certify the area (`backend/Api/Areas/Area.Members.cs:325-420`) | The person reads the area at their next load. No new link is needed |
| Account person into a **group role** (holds) | **No** | `AddHolderAsync` needs the leader to reach the holder (`backend/Api/Roles/Roles.Edit.cs:232`) and the holder's signature (`:285`) | Only the person can add themselves, by redeeming a link |
| Seat into a role | **Only in bulk, per form** | `/members/role` then `/members/enroll`: every live seat of **that** form (`backend/Api/Forms/Form.Members.cs:390-431`). The key handover needs a browser that opens the seat key (`:440-514`) | No per-seat choice. **Removing one role from one seat is impossible** (only `AreaPurge` deletes `access_role`). A role taken off the form stays held without a key ("half-held", `Form.Members.cs:486-491`) |
| Seat into an arbitrary area (`access_grant`) | **No endpoint** | Only the mini areas of its own registration (`Form.Virtual.cs:941-951`) | — |

Consequences for religion groups:
- Students with accounts and personal links can be added one by one today, through certificates.
- Guests (seats) need a per-seat role endpoint, which is building block BB8 below.

### 2.5 Several bases, link lifetimes, `mergeCommunities`

**Several bases.** Everything is per base: progress, sessions, tasks and the class world
(`backend/Api/Cogita/Cogita.cs:507`; `frontend/src/app/cogita/classes/subWorld.ts:288-291`). But:
- the join link names only the first base (`classes.ts:186`);
- a guest is recognised only on that base's page (`frontend/src/app/seats/seatKeep.ts:373-374`);
- account students are listed only where the base matches the link (`TeacherConsole.tsx:327-332`);
- LearnerHome opens `bases[0]` (`frontend/src/app/cogita/classes/LearnerHome.tsx:72, 145`).

**Link lifetimes.**
- Personal and class links last 365 days. **No endpoint extends a link**; "Nowy kod QR" makes a new one
  (`classes.ts:217-228`).
- Expiry blocks only new redemptions and anonymous use. Accounts that joined keep access, because their edge has
  no expiry, and link seats keep access too (`backend/Api/Roles/Roles.Invites.cs:516-527`;
  `backend/Api/Forms/Seat.Own.cs:185-201`).
- An expired class code is still shown as the QR (bug B6).

**`mergeCommunities`.** It matches by key + name, drops the second part's link mark without revoking it, and
leaves an orphan link alive (`frontend/src/app/communities/communityImport.ts:367-376`). `addPeople` also matches by
key + name (`communityEdit.ts:118-128`). The JSON import matches **by key alone**, a slug of at most 40 characters,
so "Wójcik" and "Wojcik" merge (`communityJson.ts:286-297`; `frontend/src/app/areas/areaJson.ts:93-97`).

### 2.6 Why `list_pages` and `search` of the MCP connection fail

**It is a bug, not a limit of the connection.**
- I called the live tools today. `list_pages`, `get_page` and `search` fail.
- `get_access_overview` and `search_entries` work with the same connection.
- The three failing tools share one function, `PagesOfAsync` (`backend/Api/Library/AiMcp.Pages.cs:96-154`).
- `search` fails as a whole because its page part catches only `McpException`, so any other exception takes down
  the entry results too (`AiMcp.Pages.cs:404-420`; `backend/Api/Library/AiMcp.cs:749-765`).

**The cause (found on the second reading):** the query uses `STRING_AGG` (`AiMcp.Pages.cs:111`), and the production
server does not know that function. Two places in the code say so and use `FOR XML PATH` instead
(`backend/Api/Pages/Module.cs:79, 132-137`). LocalDB (2019) knows it, so a local run never shows the failure. The API log of production would
confirm it; I have not seen that log.

**The same function stands in one more place:** `backend/Api/Cogita/Cogita.Events.cs:319`, the list of seats that still
need the key of a live Cogita session. If production does not know `STRING_AGG`, guests without an account get no
session key there.

The repair is `FOR XML PATH('')` in both places. In addition `PageHitsAsync` catches every exception and logs it, so a
page failure never empties `search`.

### 2.7 Where the duplicate structures live

The full inventory is in §3–§7. The duplicates themselves are collected in §8.3.

---

## 3. Inventory: the doors

### 3.1 Overview

| Door | What it creates | Identity handle | What opens it | Who can open it | Expiry |
|---|---|---|---|---|---|
| **Account** | `account` + root role (kind `account`, server) + person role P (browser) | person role id | master key ← PasswordKey | the account; the service at login (§1 row 1) | session 14 days |
| **Access link, anonymous** | nothing | none (shared secret T) | HKDF(T) → link role keys | everyone with T | `invitation.expires_at` |
| **Access link joined to the account** | edge P→L (holds), `key_grant`, `invitation_redemption` | person role id | P's wrap key | the account; redemptions are listed to the link **creator** only (`Roles.Invites.cs:232`) | none (the edge has no expiry) |
| **Link person ("Przedstaw się")** | `access` origin `link` + `access_role(seat, L)` | seat id | own link key; **area epoch key** | the person; **every reader of the area** (S1) | none |
| **Form, self-registration** | `access` origin `self`, `registration`, values, `access_role` (pending) | seat id | own link key; intake RSA | the person; the office (holder of the intake role) | none |
| **Form, existing seat token** | a new `registration` on the old seat | seat id (same) | as above | that form's office opens the values, but **not the seat** if the seat lives in another area | — |
| **Form, signed in** | still a self-seat; optional `access_holder` bind (seat ↔ own role) | seat id (+ hidden bind) | as above + RSA to the bound role | the bind: the person only | — |
| **Office entry** | `registration`, `by_office=1`, **no seat** | registration id | intake | the office | — |
| **Cogita class QR** | new account + redeem / sign in + redeem / guest = link person in the class area, named "Imię Nazwisko (Klasa)" | person role id / seat id | as above | the creator's intake for progress; class readers for names | link 365 days |
| **Community personal link** | one link role per person, holding all their position roles, aim `moje` | link role id (+ person or seat once they act) | T | the person; the community root (S3) | 365 days; a **new link on every role change** |

### 3.2 Account (registration)

Trace: `backend/Api/Identity/Auth.cs:87-188` → `frontend/src/app/shell/accountCreate.ts:16-35` →
`frontend/src/app/roles/roles.ts:162-233` → `backend/Api/Roles/Roles.Edit.cs:26-152`. If the person step fails, the
account stays without a person (`accountCreate.ts:20-25`).

```
password ─Argon2id─► PasswordKey (browser; SENT at register/login, Auth.cs:211)
PasswordKey ─AEAD─► account.master_key_sealed          MasterKey generated on the SERVER (Auth.cs:116)
MasterKey ─HKDF "role-read:<root>"─► rootKey ─► root wrap/sign private keys (kind 'account', no name)
root ──holds──► person P (kind 'person', browser-made 2× RSA-4096)
  roleKey_P ─► person_value(P, field)                   (account/person.ts:65-66)
  area epoch key ─► person_release(P, field, area)      (area not in the AAD; may be a PUBLIC key)
```

### 3.3 Access link (anonymous, joined, link person)

```
T (URL #/<aim>?dostep=T; localStorage recreatio:link:v1, up to 20)        links/linkKeep.ts:23-26
 ├─HKDF "invite:proof"─► proof ─SHA256─► invitation.token_sha256           links/linkAccess.ts:105-117
 └─HKDF "invite:seal" ─► { roleKey_L, signKey_L only for admin links }
roleKey_L ─► wrap_private_L ─► key_grant L→G (role key of the given role G; sign key only with "lead")
creator C ──holds──► L ──holds──► G ──epoch grants──► area keys          links/linkAccess.ts:239-254
joined:   P ──holds (signed by P)──► L ; roleKey_L RSA-wrapped to P      Roles/Roles.Invites.cs:565-588
link person seat S (origin 'link', invitation_id, created_by = L):        Chat/Chat.LinkPerson.cs:318-345
  own link key ─► S ;  AREA EPOCH KEY ─► S  ;  S ─► link_sealed (its own link) ;  S ─► roleKey_L
  area epoch key ─► name_sealed ("Imię Nazwisko (Klasa · Szkoła)")        links/linkPerson.ts:136-176
```

Without a session the browser acts as the link roles (`backend/Api/Infrastructure/Caller.cs:37-83`). With a session
only the account counts (`Caller.cs:62-66`).

### 3.4 Form entries

```
seat S (32 B), one per self-registration                      forms/submissions.ts:119-207
  access.seat_key_sealed    = AES(own link key, S)
  access.seat_key_for_intake= RSA(intake public key of the name field's area, S)   ← office opens
  access.seat_key_for_area  = AES(area epoch, S)   (link seats; legacy office seats)
  access_holder.seat_key_sealed = RSA(bound role, S)   (made by the person; leaders see only a count)
  S ─► own_name_sealed, link_sealed, registration_value.seat_key_sealed, access_role.key_sealed,
       access_grant.sealed_blob (mini areas), seat_identity (P-256, chats)
registration (part_id, access_id ≤ 1, role_id [UI never sends], base_id, round_key, by_office, is_hidden,
              withdrawn_at [never written])
  registration_value: value_sealed = AES(V)  AAD = field id only (forms/form.ts:137)
                      wrapped_key  = RSA(intake of the field's area, V) → office re-wraps under its role key
```

`/members/enroll` gives the form's roles to every seat of that form, in bulk (`backend/Api/Forms/Form.Members.cs:390-431`).
A key handover by a member who opens the seat makes the role actually usable (`frontend/src/app/roles/memberRole.ts:161-188`).

### 3.5 Cogita class QR and progress

```
class area (kind 'class') ─ students role "Uczniowie (<class>)" reads class + BASE AREA     classes.ts:154-157
intake (private half sealed for the CREATOR'S person)                                        classes.ts:166
join link L (365 d, unlimited, aim workspace/klasa/<area>/<first base>) holds students role   classes.ts:179-190
learn_batch: K ─► sealed;  key_for_holder = RSA(person) | P-256(seat identity);
             key_for_area = RSA(intake of target area) | AES(epoch) (0136) | NULL              cogita/learn.ts:409-425
```

The three ways to join are listed in §3.1. A guest's name has the class baked in (`links/linkPerson.ts:136-137`).

### 3.6 Community personal link

`frontend/src/app/communities/communityImport.ts:271-285`:
- one `createLink(..., expiresDays: 365, aim: 'moje')` per person;
- the link role holds all of that person's position roles;
- when the sorted role set changes, a new link is made and the old one is revoked with `dropMembers`.

The root area stores the **whole** community document: `{doc, state, view}` (`communityImport.ts:162, 327`). Each
unit area stores a `UnitView` with names and positions, which its readers and link holders open
(`frontend/src/app/communities/communityCompile.ts:292-306`; `MyUnits.tsx:62`).

### 3.7 What connects entries of one human today

| Structure | What it says | Visible to |
|---|---|---|
| root ─holds→ person | the account owns persons | the account |
| person ─holds→ link role + `invitation_redemption` | joined through link X | the account; the link's **creator** (`Roles.Invites.cs:225-262`) |
| `access_holder` | "this seat is me" (made by the person with the seat link, any non-account role, no undo) | the person; leaders see a count (`Seat.cs:141-142`; `Seat.Open.cs:422-494`) |
| `registration.access_id` | an entry belongs to a seat; several forms can share one seat | the office |
| `access.invitation_id` | the seat came through link X | area readers |
| `learn_batch.holder_role_id` XOR `holder_access_id` | progress belongs to a role or a seat | holder; area intake |
| `chat_message.author_*` | who spoke | chat readers |
| seat reused in **one browser** | `personFor` (`links/linkPerson.ts:110-122`) | the device |

Missing pieces:
- Nothing joins two seats of one human.
- Nothing joins a seat to an account for a leader.
- Nothing joins progress made as a role with progress made as a seat.
- Anonymous link holders have no identity at all.

---

## 4. Inventory: groups

### 4.1 Every way a group arises

| # | Shape | Storage | Entry point | Members are | Levels |
|---|---|---|---|---|---|
| 1 | Plain area | `area`, `area_epoch`, `key_grant`, `certificate` | `POST /workspace/area` (`Areas/Area.Create.cs:44-293`); `areas/NewArea.tsx` | roles with a live certificate (`Area.Members.cs:170-176`), then persons behind them through `holds` | `parent_area_id`, nothing inherited |
| 2 | Area with a kind (0133/0134): event, group, organisation, course, school, class | `area_profile` | `POST /workspace/area/{id}/profile` (`Areas/Profiles.cs:228-253`); `workspace/Starters.tsx` | fixed kind roles (organisers, helpers, participants, members, leaders, learners, students, teachers), each with one shared link (90 days; 365 days for learners) | children list (`Profiles.cs:182-214`) |
| 3 | Community unit (0137) | area + `area_setup` (sealed document, history of 20) | `communities/*`, `Areas/Area.Setup.cs` | `doc.persons[].places`; one link role per person | the document tree = the area tree; rights written out as certificates (`communityCompile.ts:243-286`); automatic subgroups and councils |
| 4 | School class (0134) | area of kind `class` under `school` | `areas/SchoolTools.tsx:62-82` | roster **form** `uczniowie` (entries); shared roles `students`/`parents`, not linked to the roster | school > class; teachers role joined as admin to each class one by one |
| 5 | Cogita class | area of kind `class` **under the base area**, role key `students` | `cogita/classes/classes.ts:136-176` | QR seats + accounts that redeemed **my** link | none to the school |
| 6 | Course | area of kind `course`, role `learners` | `Starters.tsx:140` | link holders | — |
| 7 | Role of kind `group` | `role`, `role_edge` | `/workspace/roles`, holders | holders; **hidden from the leader if they come from other accounts** (`Roles.cs:227-228`) | role graph |
| 8 | Form member roles / virtual areas (0091/0120) | `module_role`, `virtual_area`, `area_instance` | form settings | the form's seats | one mini area per entry and rule |
| 9 | Chat of kind `group` | its own top-level area | `chat/chat.ts:736-770` | invitees | none |
| 10 | Helper areas ("Napisz do nas", organisers, personal "Tylko ja") | area | various | chosen roles | — |
| 11 | `form_group` | folder of **forms** | 0096 | — | — |
| 12 | Phone contact "groups" | string labels in sealed contacts | `phone/contactStore.ts:95` | — | — |

Shapes 4, 5 and 6 share the kind `class` and the role key `students`/`learners`. Cogita treats **any** area with a
`library base-<id>` key as a class (`cogita/classes/classModel.ts:33-47`). That gives three classes that do not know
each other.

### 4.2 Levels

**The service inherits nothing.** `MayAsync` is exact-scope (`Area.cs:113-140`).

Where levels exist anyway:
- **Communities** write them out. Every `lead` position gets admin plus all epoch keys on every unit below
  (`communityCompile.ts:259-261`, executed by `joinArea` in `communityImport.ts:218-240`).
- **Schools** do the same by hand.
- **Implicit levels per module**, each with its own depth:
  - data controller (16);
  - one-to-one meetings with seats below (`Audience.cs:116-143`);
  - bookings (`Bookings.Offers.cs:183-195`);
  - event lists (32);
  - Cogita answer areas (`Cogita.cs:194-206`);
  - duties (16);
  - the re-parent loop check (64).

**Re-parenting** (`Area.Setup.cs:202-260`):
- It needs admin on the area and on the new parent, but **not** on the old one.
- It changes only `parent_area_id` and writes **no history**.
- The controller history is therefore wrong (`Controllers.cs:81-95`), and pages stay at the old address.

### 4.3 Time

| Column | Written? | Read? | Usable as an end? |
|---|---|---|---|
| `certificate.expires_at` | always 2 years (`areas/area.ts:258`) | everywhere | **No.** Renewal revives expired certificates (`Area.Renew.cs:42-52, 142-150`) |
| `role_edge.expires_at` | **never** (`Roles.Store.cs:199-216`; the browser signs NIL: `roles/roles.ts:92-108`) | ~11 queries (`Roles/RoleEdges.cs:13-14`), but **not** the view `access_role_area` (`Sql/0091_role_access.sql:92`) | Almost: write, sign, fix the view |
| `access.expires_at`, `access_holder.until` | never | some | no |
| `invitation.expires_at` | 1–3650 days | `Roles/HeldLinks.cs:56-58` | only until redemption |
| `area_profile.archive_mode/archived_at` | yes | closes forms only (`Profiles.cs:469-470, 727-744`) | not for memberships |

Community `life.yearUntil` ends only the weekly series; `life.yearFrom` and `Position.term` have no effect
(`community.ts:53, 153-188`). **No rollover exists anywhere.** COMMUNITIES.md:60 suggests renaming classes by hand.

---

## 5. Inventory: people lists

Identity codes:
- R = role, through a certificate
- S = seat
- Reg = registration, possibly without a seat
- L = Cogita holder
- CP = community person
- C = phone contact
- N = name text only

| List | Component | Source | Shows | Clickable? |
|---|---|---|---|---|
| Area "Osoby" | `areas/AreaPage.tsx:357-405` | `/area/{id}/members`, certificates (`Area.Members.cs:170-176`) | **roles**, kind tag; seats in another tab | no ("Usuń") |
| Form office "Osoby" | `forms/FormPeople.tsx:266-338` | registrations | Reg | name no; "Więcej" opens the inline panel |
| Page module "Lista osób" | `pages/parts/entries.tsx:97-98` | entry desk | Reg | → person page `?wpis&z` |
| Lista obecności | `steps/TaskSheet.tsx:139` | desk rows | Reg | no |
| Form links / seats | `forms/FormLinks.tsx:212-247` | `/area/{id}/seats` | S | send/relink/"Napisz" |
| School class roster | `areas/ClassTools.tsx:282-369` | form `uczniowie` | Reg | → form office |
| Cogita class console | `cogita/classes/TeacherConsole.tsx:315-347, 412-433` | `loadSeats` (no origin filter) + redeemers of **my** links + member names | S, R | no |
| Cogita sessions / contest / follow | `cogita/classes/ClassRoster.tsx:41-83`, `Sessions.tsx:392`, `contest/ContestHost.tsx`, `follow/FollowBar.tsx:79` | join events | session ids | no |
| Cogita Postępy → Osoby | `cogita/Progress.tsx:365-392` | batches + `learnerNames.ts` (heuristic search over areas) | L, only those who answered | **yes**, only to the Cogita learner page |
| Chat members | `chat/ChatSettings.tsx:113-135` | certificates | R; **seats missing** | no |
| Chat authors | `chat/ChatLog.tsx:881-888` | message ids | R, S | **no** |
| Calendar people | `calendar/PeoplePicker.tsx:25-40`, `EventDetails.tsx:277` | area members | R | no |
| Bookings | `bookings/Reservations.tsx:269, 307` | claims | S, R, N | no |
| Mass "Dopisz osobę" | `masses/MassTerms.tsx:313-336` | `loadSeats` of **every** area, one RSA per seat | S | pick |
| Community "Osoby" | `communities/CommunityView.tsx:160-224` | sealed document | CP | editable |
| Kartoteka, contacts, public "Osoby" module | `registry/Kartoteka.tsx`, `phone/ContactsApp.tsx`, `pages/parts/people.tsx` | own docs | H, C, N | no |

**Existing person views to reuse:**
- `EntryPanel` with its closed list of sections (`forms/entryDesk.ts:427-445`).
- The page-subject **registry** `SUBJECT_KINDS` (`pages/pageSubject.tsx:28-44`). Its header already expects "a group".
- The leaders' portal `office` renderers (`pages/parts/seat.tsx:56-160`). **`seat-learn` has no office renderer**
  (`pages/parts/cogitaViews.tsx:640`), so a candidate's Cogita progress is invisible there.
- `Zone` ("who sees this", `seats/SeatBar.tsx:197-205`).
- The Cogita learner page (`cogita/Progress.tsx:425-470`).

None of these link to each other.

---

## 6. Inventory: task systems

| # | UI name | Storage | Target | Done lives in | Bell |
|---|---|---|---|---|---|
| T1 | **Zadania** (nav), "Nowe zadanie", also "task from a message" | `task`, `task_done` (0054/0055/0066) | an **area**; one done-mark per occurrence for everyone (`0054:151`) | `task_done` (+ who ticked) | yes |
| T2 | Znaczniki, automatic steps "Potwierdź dane"/"Uzupełnij" | `form_step mark` + `step_mark` (0047); automatic = derived (`steps/steps.ts:558-603`) | every entry of **one form** | `step_mark` (`by_role_id` always NULL, `Form.Steps.cs:327-330`) | office overdue only |
| T3 | Zadania dla osób / Zadania osoby / Twoje zadania | `form_step task` + `task_day`, `task_answer` (0098/0141) | one form | `task_day`; `/task` endpoints have **no caller** | no |
| T4 | Zaproszenia / Lista obecności / Funkcje | `form_step` + `task_duty` + `task_presence` (0099) | one form × one appointment | `task_presence` | no |
| T5 | Wybierz termin | `form_step booking` | one form | derived from `claim` | office |
| T6 | Przeczytaj wiadomości | `form_step chat` | one form | derived | chat |
| T7 | Naucz się | `form_step learn` | one form | `step_mark` from Cogita | learn due |
| T8 | rounds "Uzupełnij" | `registration.round_key` | one form | registrations | alerts |
| T9 | **Zadaj / Zadania** (Cogita) | `cogita_session task` (0144) | **one class** (`cogita/lesson/MapClassTools.tsx:261`) | **never stored**: computed on the learner's device; the teacher has no "who did it" | no |
| T10 | Zadanie domowe — {klasa} | paused lesson session | one class | progress | no |
| T11 | Session "We własnym tempie" | `cogita_session async` | area | events | no |
| T12 | Zadanie dla klasy (school) | free text `homework` on a delivery (`areas/school.ts:124-133`) | one class | **nowhere** | chat message |
| T13 | Sprawy | derived | admins | — | yes |

Attendance is stored in six places:
- `task_presence`
- `calendar_presence`
- `occurrence_record`
- the school "obecność" sub-form
- the Cogita room pulse
- claims

T2–T8 are already one model (`form_step` with kinds) but are tied to one form and keyed by registration. T7 and T9
are the same idea on two models: "reach a Cogita target by a date".

---

## 7. Inventory: chats and "its people"

| Kind | Area | Members (read) | Write | Seats | Link holders |
|---|---|---|---|---|---|
| `area` (together) | one per area (`Sql/0080_audience.sql:61-62`) | certificates on the exact area (`backend/Api/Chat/Chat.cs:173-190`) | readers | via `PeopleOf` | read; write after introducing themselves |
| `channel` | one per area | same | write/admin | read | read |
| `seat` (one-to-one) | one per (seat, area) | **all** readers of the area | readers + the seat | that seat | no |
| `group` | own top-level area | invitees | policy (a `group` with policy `writers` is also called "Kanał") | no | read |
| `direct` | own area, pair key | two roles | both | no | no |
| `self` (Notatki) | personal area | owner | owner | no | no |

**The chat key.** Nothing is stored for members: `HKDF(epoch key, "chat:<id>:<epoch>")` (`chat/chat.ts:334-342`).
Seats get `chat_seat_key`, wrapped to their P-256 identity by any member's browser (`Chat.Seats.cs:41-133`).

**Membership is computed in eight copies of the same certificate SQL.** Seat membership has five variants, each
answering a little differently (§8.3).

**Notifications use two different membership rules:**
- the form digest uses key grants (`Calendar/Agenda.cs:131-149`);
- form push uses certificates (`Notifications/Push.cs:101-107`).

Seats and link holders are never pushed. An account that owns a seat gets no digest for that seat's chats.

**Nothing sends to several groups.** `postToClass` targets one class (`areas/school.ts:441-457`). Forward has one
target. A calendar item has one visibility area (`Calendar/Calendar.Items.cs:14-15`). The only fan-in is
`audience_form`, which brings many forms' people into one chat.

---

## 8. The mess

### 8.1 Security and privacy defects (fix regardless of design)

| # | Defect | Effect | Evidence |
|---|---|---|---|
| **S1** | `/workspace/area/{id}/seats` returns `seat_key_for_area` and `link_sealed` to any account with **Read**. A link person's seat key is sealed under the area epoch key, which every reader holds | Every reader can open every link person's seat key, then their personal link and their chat identity, and act as them. In a Cogita class every student with an account can act as any guest classmate. What cannot be recalled: below | `backend/Api/Forms/Seat.cs:122, 139-156`; `frontend/src/app/links/linkPerson.ts:167-168`; found independently by three readers |
| **S2** | `MayTouchAsync` checks only reachability, and guards only roles that are themselves link roles. `RevokeAsync`, rename and retype rely on it. `AddHolderAsync` has no "leads the role" check | Anyone who redeemed a role link can revoke, rename or retype the given role, add holders to it, and mint links the creator neither sees nor can revoke. `dropMembers` leaves those links alive. A student can revoke "Uczniowie" (API path certain; the learner-shell click path is not confirmed). **Worse, found later:** `DropHolderAsync` asks only whether the caller reaches both roles. A student reaches the class link's role and "Uczniowie", so one call removes the link's hold and with it everyone who joined through that code | `backend/Api/Roles/Roles.Store.cs:25-46`; `Roles.Edit.cs:232, 285, 330-405, 539`; `Roles.Invites.cs:232, 635-652` |
| **S3** | The community root stores `{doc, state, view}` under the root epoch key. `subunitsSee` gives every position below read on the root | Every member link decrypts the full roster, including `leadersOnly` fields (diet, health, parent, birth date) | `frontend/src/app/communities/communityImport.ts:162, 327`; `communityCompile.ts:269-272`; `community.ts:80-83`; `MyUnits.tsx:62` |
| **S4** | A person release can be sealed under a published (public) epoch key | Phone or address published | `frontend/src/app/account/person.ts:192-204`; no check in `backend/Api/Identity/Person.cs:327-403` (compare `Names.cs:63`) |
| S5 | The students role reads the whole **base area** | Students open everything sealed there (chats, calendars) | `cogita/classes/classes.ts:156` |
| S6 | Certificate renewal revives expired certificates | A removed-by-time member comes back | `backend/Api/Areas/Area.Renew.cs:42-52, 142-150` |
| S7 | The service receives the PasswordKey and generates the master key | Trust in the service, contrary to the comment (outside this task; noted for completeness) | `Identity/Auth.cs:116, 211` vs `:22-23` |

**What the exposure behind S1 cannot give back**

A reader of the area who opened a link person's seat key has the person's personal link with it, and with that everything
the person's own page shows: answers, progress, tasks, one-to-one chats, and writing in their name.
- **Whatever was already read** with such a link stays known.
- **Messages and answers written in the person's name** look exactly like the person's own. They cannot be told apart.
- **Copied keys** (the seat key, the seat's chat identity) stay with whoever copied them. After Phase 0 they open
  nothing new: the service no longer hands out the ciphertext, and the rotated link is not the one they have. Anything
  they saved before stays readable.
- **Whether anyone did it cannot be known.** Reading is not logged.
- The same holds for S3 (health, diet and parent's phone in community roots) and S4 (a phone number under a public key):
  the leak is closed, what was read stays read.

Without the personal link, progress stays closed even with a stolen key: the list for an area does not return the
holder's envelope (`backend/Api/Cogita/Cogita.cs:495-515`).

### 8.2 Bugs

| # | Bug | Evidence |
|---|---|---|
| B1 | MCP `list_pages`/`get_page`/`search` fail: `STRING_AGG` (§2.6); the same in live Cogita sessions | `Library/AiMcp.Pages.cs:111, 404-420`; `Cogita/Cogita.Events.cs:319` |
| B2 | Deleting an entry that has a mini area fails on a foreign key (no `area_instance` delete, no cascade) | `Forms/Form.Office.cs:320-352`; `Sql/0120_virtual_areas.sql:134` |
| B3 | Learning in Nauka sends answers to the alphabetically first class or course only | `cogita/classes/classes.ts:123-125` |
| B4 | A class with several bases: LearnerHome and `renewJoinLink` use `bases[0]` | `LearnerHome.tsx:72, 145`; `classes.ts:220` |
| B5 | Co-teachers cannot open progress or see the QR and account roster | `classes.ts:166, 207`; `TeacherConsole.tsx:278` |
| B6 | An expired class QR is still shown | `classes.ts:201-209`; `TeacherConsole.tsx:264-268` |
| B7 | Communities merge different people by name (JSON: by key alone); a merge leaves an orphan link | §2.5 |
| B8 | Re-parenting writes no history; controller answers for past dates change. The table for it exists (`area_parent_ended`, 0129), but only the deletion of an account writes it | `Area.Setup.cs:202-260`; `Controllers.cs:81-95`; `AreaPurge.cs:206` |
| B9 | `is_hidden` is honoured in 2 of 4 `PeopleOf` branches; hiding ends roles but not mini-area access | `Areas/Audience.cs:105-111` |
| B10 | Read receipts drop seats whose area ≠ chat area | `Chat/Chat.Features.cs:279` |
| B11 | A one-to-one chat can get policy `writers`, muting the person | `Chat.List.cs:265`; `ChatRules.cs:43` |
| B12 | `access_role` keeps the first form; hiding that entry ends a role a second form also gives; a role taken off the form becomes "half-held" | `Forms/Form.Members.cs:76, 416, 486-491` |
| B13 | A seat used for another area's form cannot be named, relinked or keyed by that office | `Forms/Form.Submit.cs:189-209`; `Form.Members.cs:98-103` |
| B14 | A guest's sealed name contains the class name; it breaks on rename or rollover | `links/linkPerson.ts:136-137` |
| B15 | Joining a class as an account uses `personsOf(graph)[0]`; `GraphAsync` has no ORDER BY, so "the first person" is random | `ClassPage.tsx:200`; `Roles.Store.cs:70-75`; `core/me.ts:52-53` |
| B16 | Deleting a class purges students' own copies of their progress (one row carries both keys); the comment says answers stay. Breaks decision 4, therefore in Phase 0 | `Areas/AreaPurge.cs:314`; `TeacherConsole.tsx:201` |
| B17 | Form answers are not bound to their registration in the AAD | `forms/form.ts:137` |
| B18 | A Cogita class that is also a 0134 class shows two student lists; the console has no origin filter (UNSETTLED until driven) | `areas/AreaKindPanel.tsx:240`; `TeacherConsole.tsx:325` |

### 8.3 Duplicate structures

| Duplicate | Where |
|---|---|
| Three "classes": 0134 class, Cogita class, course | §4.1 rows 4–6 |
| Areas **and** Wspólnoty as two entrances to the same areas | `shell/WorkspaceFrame.tsx:95, 109` |
| Four ways to compute a class's people | `useStudents`, `studentsIn`, `areaProgress`+`learnerNames`, contest entrants |
| 13 task systems with 5 meanings of "Zadanie" | §6 |
| Attendance in 6 places; the celebrant in 3 | §6 |
| Membership SQL in 8 copies; seat membership in 5 variants | `Chat.cs:117-142`, `Area.cs:113-140`, `Audience.cs:282-286`, `Chat.LinkPerson.cs:167-171`, `Chat.List.cs:66-70`, `Notify.cs:304-308, 346-349`, `Push.cs:95-107`, `Workspace.cs:316-318`; seats: `PeopleOf`, `Chat.Features.cs:279`, `Cogita.Events.cs:312`, `MayMeet`, `Form.Extension.cs:220-240` |
| More than ten name stores | role display name, `person_value`, `person_release`, `area_member_name`, `access.name_sealed`/`own_name_sealed`, answers, `claim.holder_name_sealed`, community doc, Kartoteka, contacts, join events, `invitation.label` |
| Six fallback labels for one unknown person | "Account …", "person abcd", "Person without a name", `slice(-6)`, `slice(-4)`, "someone" |
| Two kinds of link | invitations (link roles) and seat links (`access.token`) |
| `module.member_role_id` next to `module_role` | `Form.Members.cs:336-342` |

### 8.4 One word, many things — one thing, many words

| Word | Meanings |
|---|---|
| group / grupa | 8: role kind, area kind, chat kind, form folder, form subject, contact label, Cogita variant group, community subgroup |
| Zadanie | 5: T1, T3, T9, T10, T12 |
| duty | 4: `calendar_presence.duty`, `task_duty` "Funkcje", Sprawy, `dutyRecords.ts` |
| presence | 3: `chat_presence`, `calendar_presence`, `task_presence` |
| Kanał | channel kind; a `group` chat with policy `writers` |
| Kroki | form steps; community setup steps |
| person | a human (kind `person`); the account root (`account.person_role_id`, `MakePersonRole`) |
| member | old role kind; community right (= write); kind role `members` |
| one seat | `access`, seat, Platz, miejsce, osoba z linkiem, link person, Wpis |
| one area | area, obszar, Bereich, unit, jednostka |
| leading | lead = admin = holds ("Owner" in the UI) |

### 8.5 Dead branches

- Columns that are read but never written:
  - `role_edge.expires_at`
  - `access.expires_at`
  - `access_holder.until`
  - `registration.withdrawn_at` (every filter on it is inert)
- Never read: `seat_key_for_office`.
- Unreachable:
  - origin `office`;
  - `seat_level` (a visible setting with no effect);
  - the `registration.role_id` path (the UI never sends it).
- `claim_sha256`: the receipt is shown to the user but can never be redeemed.
- `/task` endpoints have no caller.
- Unused values:
  - epoch reasons `member_added`, `member_left`, `rotation`;
  - `key_grant` kinds `shared_view` and `data`;
  - edge kinds `read`, `write`, `inherits`, `supervises`.
- Community switches with no reader:
  - `tools.*`
  - `talk.direct`
  - `visibility.default`
  - `structure.founders`
  - `life.yearFrom`
  - `Position.pair`/`assign`/`term`
- The Audience promise "calendars and pages plug in" (`Audience.cs:26-29`).
- `area_setup.role_id` is always NULL.

### 8.6 Documents vs code

| Document says | Code does |
|---|---|
| ARCHITECTURE.md Keys: "an expired edge gives no reach in every query" | the `access_role_area` view and account deletion ignore expiry |
| `Sql/0035_area_shape.sql:13-20`: "who goes inside must stand outside" | the requirement was removed (`Area.Members.cs:397-407`) |
| COGITA.md:2252: teachers read the Przyjęcia | only the creator's person can (`classes.ts:166`) |
| COGITA.md:2263: answers in Nauka go to the class | only the first class (`classes.ts:124`) |
| COGITA.md:2270: students do not read the class keys | the students role reads the class area (`classes.ts:156`) |
| COMMUNITIES.md:13 sells the visibility default | no reader |
| `Chat.cs:12-24`: no own member list, no `channel` kind | `audience_form`, `chat_seat_key`, `channel` exist |
| `Chat.LinkPerson.cs:22-23`: the name is plaintext | sealed since 0097 |
| `Kernel/MessageRecord.cs:15-17`: signed on the server | signed in the browser (`chat/chat.ts:533-535`) |
| `Roles.Invites.cs:599`, `AccessLinks.tsx:21-23`: revoking takes the key for new content | no rotation exists |
| `Form.Submit.cs:86-90`: the claim receipt is "the only way back" | no endpoint redeems it |
| `Sql/0022_seat.sql:368`: the holder is kind person | any non-account role (`Seat.Open.cs:441-452`) |

### 8.7 The earlier proposals page, re-checked

| Earlier finding | Now |
|---|---|
| Same name in two units → one person | **CONFIRMED**, and the JSON import is worse (key only) |
| Personal and class links end after a year, no extension | **CONFIRMED** no extension. **CHANGED:** expiry blocks only new joiners and anonymous use; joined accounts and seats keep access |
| Two classes with one base: answers count only for the first | **CONFIRMED** (and courses count as classes) |
| A read-only teacher has no Classes tab | **CONFIRMED**; a page module is a side door |
| Joined through a shared link → cannot be removed alone | **CONFIRMED** |
| A class with several bases opens only the first | **CONFIRMED** |
| `RolesOfAsync` stale plan after a large import | not re-checked (production not inspected) |
| The "People" tab shows roles | **CONFIRMED** |
| Community switches without effect | **CONFIRMED** (§8.5) |
| Moving one person: 61 s and a new link vs 45 ms with `addHolder`/`dropHolder`, same link | consistent with the code. The link role holds the position roles, so re-pointing them keeps the link |

---

## 9. The target as experience

**Person window.** A click on any name opens it as a side sheet: in chat, Cogita progress, the form office, the
calendar, people lists, communities.

- **Header:** the best name the viewer can open, and the entries it is made of. Each entry has an icon for how it
  came in: Konto, Zgłoszenie (form), Link osobisty, Kod klasy, Link do czatu.
- **Sections in a fixed order:**
  1. how they came in;
  2. groups;
  3. form entries and answers;
  4. tasks and steps;
  5. next meeting;
  6. conversations;
  7. Cogita (world made? progress, due);
  8. notes for leaders.
- Each section is delivered by its module and says who can see it (the `Zone` pattern).
- Something the viewer cannot open is a muted line, "1 more entry — not open to you". It is never an error.
- At the bottom: "Same person?" suggestions, and "Connected by you on 3.12, undo".

**Group window.** The same shell:
- header (kind, the chain of parents, leaders);
- People (each opens the person window);
- Sub-groups;
- Things (chat, next meetings, forms, tasks, Cogita: the class console lives here);
- History (who joined and left when, renames, rollovers);
- a gear that opens **Settings → Access and keys** (roles, links, seats, AI access, data controller, JSON, delete).

Daily work never shows keys.

**Connecting entries.** Suggestions come from equal sealed names, opened in the browser, never on the server.
"Same person" and "not the same" are each one click, remembered, and undoable. The entries stay separate. An entry
that is already one seat (several forms through one token) is shown as one without asking.

**Addressing.** One picker everywhere, with these choices:
- a person;
- groups;
- saved groups-of-groups ("Wszystkie klasy 2026/27");
- a cross-cutting group (a religion group);
- "only leaders".

The picker shows the receiver count after de-duplication. Replies stay in each receiver's own group.

**Time.** Every membership shows from–until. A group can have an end ("task group until 30 June"). "New school
year" is a wizard: a preview table (old name → new name, archived, new), then "apply", then a history entry.

**Levels.** The tree of groups (Rejon > Kręgi; Oaza > teams > task groups):
- A coordinator sees down through written-out rights.
- A circle leader sees their circle.
- "Move to another Rejon" is one action that moves the access too and records it.

**Shared editing.** Every page and block shows "Edytują: … · Publikuje: …". An editors group is just a group.

**Words.**

| Today | Proposed (en / pl) |
|---|---|
| area, obszar, unit, jednostka | **Group / Grupa** |
| Wspólnoty view | **Structure / Struktura** (editor of a group tree) under Groups |
| seat, access, Platz, miejsce, osoba z linkiem | **Entry / Wejście** (Zgłoszenie for a form entry) |
| position, group role, area role | **Role / Rola** in a group |
| invitation / access link | **Access link / Link dostępu** (into a group) |
| seat link / personal link | **Personal link / Link osobisty** (to one entry) |
| Zadanie (T2–T11) | **Task / Zadanie**: done per person |
| Zadanie (T1, area chore) | **Duty / Dyżur**: done once for everyone |
| homework text (T12) | becomes a Task |
| lead / admin / Owner | **leads / prowadzi** |

---

## 10. The target as structure — designs

### 10.1 Building blocks

| Block | What | New? |
|---|---|---|
| **BB1 Entry refs** | `{person: roleId} \| {seat: seatId} \| {link: roleId}`. Every click source already holds one: chat `authorPersonId`/`authorSeatId`; Cogita holder `r:`/`s:`; office row `seatId`; members `roleId`; claims `access_id`/`role_id`; community `linkRoleId` | frontend only |
| **BB2 Section registry** | `people/sections.ts`: `registerPersonSection({id, order, load(refs, ctx) → shown \| locked \| none})`, the same for groups. Modeled on `pages/pageSubject.tsx` `SUBJECT_KINDS` and `pages/parts/registry.ts`. Each module ships one file (`forms/personSection.tsx`, `chat/…`, `calendar/…`, `cogita/…`, `steps/…`, `communities/…`) | frontend only |
| **BB3 Where-calls** | `GET /workspace/where/seat/{id}`, `GET /workspace/where/role/{id}` → `[{thing, id, areaId}]`, under the restrictions below | one backend file |
| **BB4 Same-person note** | `{verdict: same \| different, a, b, note}` in the maker's **own** personal area, private to them (§13.1) | existing `area_setup` |
| **BB5 Group window** | people of a group = certificates (names from `area_member_name`, `UnitView`) ∪ seats (`loadSeats`/`PeopleOf`) ∪ link redemptions ∪ link holders as a count; the persons behind a role only for who leads that role (§13.3) | frontend + one endpoint |
| **BB6 Groups made of groups** | an area whose members are **other groups' roles** (`joinArea` per role: one RSA wrap + one signature each, **no new role**). Sealed once, one key-grant "envelope" per member group, de-duplicated by construction (one reader = one person). Kind `group` with card flag `of: 'groups'`; a temporary one has an end | existing endpoints |
| **BB7 Membership time** | holds edges: write and sign `role_edge.expires_at` (the Kernel record already signs `expiresAt`, `Kernel/SignedRecords.cs:91`), honour it in `access_role_area`. Group end: archiving revokes non-leader certificates (no keys needed), and renewal skips archived groups and never revives expired certificates | code + the view |
| **BB8 Per-seat roles** | `POST /workspace/seat/{id}/roles` add/remove (`access_role` with `module_id` NULL = "by hand", as 0091 already says) + key handover | code only |
| **BB9 Link that stays** | community and person moves re-point the holds of the person's link role (measured 45 ms, 2 requests) instead of issuing a new link | frontend only |
| **BB10 Rename and roll over any group** | a pure plan (rename by the leader's pattern, archive, create, exceptions) shown as a preview, applied with existing endpoints; each rename is a signed change of the group (§15, `app.change`, thing `area:<id>`) and shows in the group window's history | frontend + one act |
| **BB11 Groups fed from a form field** | any form, any selection or text field, a year if wanted (§13.4): a browser-side table entry → group, "unclear" where the value maps to nothing, the leader chooses, "apply" gives the group's role (BB8) | frontend only |

**Restrictions on the where-calls** (they make it reveal nothing new):
- **R1:** accounts or link callers only, never seat tokens.
- **R2: no traversal.** A role id matches rows whose subject, author or holder is that id; a seat id matches rows
  with that `access_id`. Never expand through `role_edge` or `access_holder`: who stands behind a group role, and
  who holds a seat, is hidden from leaders today.
- **R3:** each reported thing passes the same check as its existing list endpoint (`Area.MayAsync` per area,
  `MayOfficeAsync`, the chat readers check).
- **R4:** the same row filters: live certificates, sent messages, `key_for_area IS NOT NULL`.
- **R5:** no counts of hidden places, except "something is here" inside a thing the caller already sees (precedents
  exist: `Cogita.cs:565-582` `hiddenAreas`, mini areas with `myLevel` null).
- **R6:** an unknown id and an id with nothing visible get the same answer.
- **R7: one id per GET.** A batch would tell the service which ids a sealed note joins. A GET is also kept for
  offline use.

Under R1–R6 every row the call returns is one the caller could already assemble from the existing endpoints, area
by area. You were right that the relations are plaintext in the tables. But plaintext is not the same as visible
to the caller: `access_holder` and foreign `holds` edges are hidden today. So the call must not walk them.

### 10.2 Design A — "Windows only" (minimal)

**What it is.**
- BB1–BB5: person window and group window, section registry, clickable names in every list of §5, where-calls,
  markers.
- No change to how anything is done.

**Migration.** None for the notes: they are private and lie in the maker's own area (decision 1, §13.1).

**What it solves.** Scenarios 1, 2, 9 and 10 fully. Scenarios 5 and 6 for *seeing*.

**What it leaves.** Anything across groups, time, rollover, leaving and the duplicate class shapes.

### 10.3 Design B — "One shape for groups, windows over everything" (recommended)

Design A plus the following.

**1. Groups are areas, always.**
- A selection of groups, a cross-cutting group, a temporary task group and "only leaders" are each a group made of
  groups (BB6).
- The picker resolves targets to roles. It reuses a saved group or makes a temporary one with an end date.
- A message goes to that group's **channel** (only leaders write). Each receiver gets "reply in my group", which
  opens their own group's chat or their one-to-one chat. So replies stay inside each group. (The alternative, a copy per
  group, needs no new group but shows the message twice to someone in two groups.)

**2. One class.** A class is an area of kind `class`. Its people are:
- the roster entries (seats);
- QR guests (seats);
- accounts that joined.

How the pieces fit:
- As built (Cogita package 5, 2026-12-25): Cogita's "New class" opens "New group" with the Class template, under the
  base's area. `attachBase` (`cogita/classes/classes.ts`) then attaches the base: the learning and the lead role read
  the base's area, the intake is sealed for the lead role, and the students' link is the one class code. A base added
  on the group page (`KindBases`) to a group whose template has a learning position goes the same way; a course or a
  class from before keeps the old way.
- The class intake is sealed for the class's **lead role**, not the creator's person, which fixes B5.
- Cogita "Teach" is the class's group window with the Cogita section open: the current `TeacherConsole` becomes that
  section.

**3. Leaders' area per structure.**
- Each top group (Bierzmowanie, Oaza, DK Rejon, school) gets, or reuses, an area that only its leaders read: for
  example the existing "Koordynator Bierzmowania" area.
- Notes that leaders share live there. The "same person" notes do not: they are private (§13.1).
- Its data controller answers for them.

**4. Time (BB7):** memberships with an end; groups with an end.

**5. Leaving:** one action, "Remove from group", that walks all routes of all the person's entries in that group:
- certificates;
- holds edges into the group's roles: a role's leader may revoke an edge **into** the role they lead, which is new, and
  only a leader may (§14);
- seat roles (BB8);
- mini-area grants;
- the personal link: it is re-pointed, not revoked.

The dialog says what stays with whom (§13.2). The seat itself and its link are never revoked by it, or the person would
lose what is theirs.

**6. Rename and roll over any group (BB10), fed from any form field (BB11).** Nobody moves, so no link changes. Exceptions such as a repeated year or a class
change use BB8, BB9 and certificates.

**7. Communities** become the Structure editor inside Groups:
- persons are matched only by an explicit identity;
- moves re-point links (BB9);
- the root keeps the whole document in an inner envelope for its leaders only, which fixes S3 (§12.2, P0.4).

**8. Settings move:** roles, links, seats, keys, AI access and the controller go behind the group window's gear. The
sidebar's "Obszary" and "Wspólnoty" become one "Grupy".

**Migrations:** §12.4. No new cryptography.

### 10.4 Design C — "One person, one key" (deep)

Design B plus the following.
- **A person card per human:** a P-256 key pair made in the coordinator's browser (cheap, like `seat_identity`,
  0053), with its private half in the leaders' area. Every entry is bound to it by a sealed binding.
- **Progress readable across entries:** a batch is wrapped for the card and for several areas, using a new table
  `learn_batch_area` instead of the one `key_for_area`.
- **Messages to a card** (ECDH).
- **Key rotation on leaving:** a new epoch, writes accepted only at the current epoch, seat grants per epoch, chat
  seat keys re-delivered.
- **EC keys for new personal links:** a new `key_layout`.

**Cost.** Several migrations, Kernel changes, and the risk of a key-format change on live data.

**When.** Only if B is not enough: for example, if a religion-group teacher who does not lead the classes must see
progress, or if a group needs real exclusion of those who left.

### 10.5 Considered and rejected

- **D — One big area per structure, groups as labels.** It is fast and simple. But every member holds the same key,
  so the walls between circles or teams would be only promises of the service. It fails scenarios 5, 6 and 8.
- **E — The community document as the directory of every person.** It already has persons, units and links.
  Against it:
  - it is edited as one whole document (OFFLINE.md:28-30 forbids keeping such documents);
  - one re-import costs roughly 20–35 requests per unit (`communityImport.ts:86-328`; `areas/areaImport.ts:112-519`);
  - it already leaks at the root (S3).

  Kept from it: communities as the *editor* of a group tree, not the registry of people.

### 10.6 Religion groups: a real group or a saved selection?

| | Real group (area) | Saved selection |
|---|---|---|
| Own chat, calendar, Cogita tasks, history | yes | no (it sends into the member groups) |
| Members | individual students: person roles and personal link roles through certificates **today**; guests through BB8 | whole groups |
| Cost to create | 1 area + 1 wrap and 1 signature per member | nothing |
| Right when | it meets, lasts a year, and has its own life (a religion group, an Oaza team) | a one-off message or appointment to "all 14 classes" or "all leaders" |

Recommendation: a religion group is a **real group made of individual students**. "All classes" is a saved group made
of groups. Both are the same thing technically (BB6), which is the point.

### 10.7 Your candidate direction, item by item

| Item | Keep / change |
|---|---|
| Layer 1: windows, sections, marker, one service call | **Keep**, with three changes: one GET per id under R1–R7 instead of a batch call; "something is here" only inside things already visible; the marker is a private note of its maker and needs no table (§13.1) |
| Layer 2: picker, sealed once with one envelope per group | **Keep, cheaper than expected.** A group made of groups *is* "one envelope per group": a key grant per member role. No new crypto. Bulk moves = re-pointing holds (the link stays) + per-seat roles. Rollover = renaming groups, not moving 80 people |
| Layer 3: link that stays, rotation, faster keys | **Split.** The link that stays moves to Layer 2 (BB9 works today). Rotation and EC keys stay in Layer 3 (Design C) |
| Teach as the class's group view | **Keep**, plus fixing co-teachers (B5) and first-class routing (B3) |
| Religion groups | real group, made of students (§10.6) |

---

## 11. Scenarios

| # | Scenario | A | **B** | C |
|---|---|---|---|---|
| 1 | Click a name in the Bierzmowanie chat → answers, tasks, next meeting, Cogita | pass | pass | pass |
| 2 | Connect class QR learner + form entry once, undo | pass | pass (private to its maker) | pass, stronger |
| 3 | Task to 1 / 3 / 14 classes / a religion group, once per person, answers per class | no | pass (limit below) | pass |
| 4 | Yearly rollover, history, links unbroken | no | pass | pass |
| 5 | Oaza with a temporary task group with an end; leaders see their own | see only | pass | pass |
| 6 | DK levels; a circle moves to another Rejon | see only | pass (old keys stay with the old leader) | pass (rotation) |
| 7 | Shared editing of a page/block | unchanged | pass (role, person and time next to each change, §15) | pass |
| 8 | Someone leaves | explained only | pass (one action, §13.2) | pass + key cut (decided out) |
| 9 | Viewer without keys sees "something is here" | pass | pass | pass |
| 10 | App opens from sealed offline copies | pass | pass | pass |

**Design B, scenario by scenario**

**1. Name in the Bierzmowanie chat.**
- The author line becomes a button, `onPerson({seat|person})`, in `frontend/src/app/chat/ChatLog.tsx:881-889` and
  `chat/chatAuthor.ts`.
- Sections:
  - forms: reuse `EntryPanel` parts from `forms/FormPeople.tsx` and `forms/entryDesk.ts`;
  - tasks: `steps/StepList.tsx` `PersonSteps`;
  - next meeting: `task_presence`/`form_step` items, the group calendar, claims;
  - Cogita: `cogita/Progress.tsx` learner page as a section, plus the missing `seat-learn` office renderer in
    `pages/parts/cogitaViews.tsx:640`.
- Where-calls: `backend/Api/Areas/Where.cs` (new).
- Limit: if the candidate writes as an account but registered as a seat, the two are joined only after a note
  (scenario 2).

**2. Same child as class QR learner and form entry.**
- "Same person" is a private note of the leader in their own personal area: `people/personNotes.ts` (new) over the
  existing `area_setup` (§13.1). No service change.
- Undo removes it. "Not the same" is a note too, so the suggestion never returns.
- Nothing else changes: each entry keeps its key, area and form. Neither the two persons nor a second leader see it.
- Different data controllers (school, parish) therefore do not matter: nothing passes from one to the other.

**3. Tasks to several classes.**
- One class: as today.
- Three or fourteen classes: the picker (`groups/GroupPicker.tsx`) resolves to a group made of groups (saved
  "Wszystkie klasy 2026/27", or a temporary one ending with the task). It holds **one** Cogita task session.
  `cogita/lesson/MapClassTools.tsx:244-261` takes the picked group instead of one area. A learner in two chosen
  groups reads one session, so it shows once.
- Answers stay per class: batches keep going to the learner's class. B3 is fixed with a rule: the class of that
  base that the learner belongs to and that is under a school, else the first joined. The order is kept, not
  alphabetical (`cogita/classes/classes.ts:123-125`).
- The teacher's done list is computed from the progress the teacher opens (`cogita/Sessions.tsx:339-352`).
- Religion group: a real group made of individual students (§10.6). Accounts and personal links join via
  certificates; guests via BB8 (`backend/Api/Forms/Seat.Roles.cs`, new).
- **Limit:** a religion-group teacher who does not lead the classes sees that progress exists (locked) but not its
  content. That needs C's `learn_batch_area`. In your case you teach all 14 classes, so it does not arise.

**4. Rollover.**
- Any group keeps its people and can be renamed. Each year:
  - `groups/rollover.ts` (pure) proposes renames ("7a" → "8a") by the leader's own pattern;
  - it archives the leaving group when the leader says so;
  - it creates incoming groups with their intake form or QR, or feeds them from a field of any form (BB11).
- `groups/RolloverWizard.tsx` shows the preview. It applies with existing endpoints: rename `POST /workspace/area/{id}/name`,
  archive `Profiles.cs`, create.
- Each rename goes into the group's history as a signed change (§15, thing `area:<id>`); the plan as a whole also stays in the root's sealed setup history (`Areas/Area.Setup.cs`).
- Links are untouched because nobody moves. Exceptions use BB8/BB9.
- Needs B14 fixed (no class name inside sealed names).
- A form that serves several groups feeds them from one of its fields, with a year if wanted (§13.4). Nothing in the
  code knows a concrete group.

**5. Oaza.**
- Oaza is a group with roles Koordynator (admin), Animatorzy (write) and Uczestnicy (read). Teams are sub-groups. A
  task group is a sub-group with an end date (BB7): at the end its non-leader memberships are revoked by the archive
  sweep (`Areas/Profiles.cs:727-744`), and renewal skips it (`Areas/Area.Renew.cs`).
- An animator leads only their team's area, so the group window shows only those people. Exact scope
  (`Area.cs:113-140`) makes this hold by key, not by promise.
- The animator sees the persons behind their own team's "Uczestnicy" role, and of no other (§13.3).

**6. Domowy Kościół.**
- As in communities today: the coordinator's lead position gets admin and keys in every unit below
  (`communities/communityCompile.ts:243-286`); a circle leader only their own.
- "Move to another Rejon" (`communities/communityEdit.ts:44-50` → `communityImport.ts:142`):
  - re-parents and recomputes access (old Rejon lead dropped, new one joined);
  - **new:** writes `area_parent_ended` so controller history stays right (`Areas/Area.Setup.cs:202-260`);
  - offers to move or alias the circle's pages.
- **Limit:** the old Rejon leader keeps keys already unwrapped (no rotation; Design C).

**7. Shared editing.**
- What exists today:
  - a block (module) bound to an area is edited by every writer of that area (`Pages/Module.cs:315-322`);
  - a page's title, look and layout by the role leading the address (`Pages/Access.cs:10-19`), which can be handed to
    a group role that several people hold (`Access.cs:204-213`).
- Every save publishes. This stays (decision 5).
- B adds an "Editors" group made with the picker, a visible line "Edytują …" in the page and module editors, and next to
  every change "role · person · time" from the signed record (§15). Today neither pages nor blocks record the person.

**8. Someone leaves.**
- "Remove from group" (`groups/leave.ts`) collects the person's entries (with the leader's own notes), then for this group and its
  sub-groups:
  - drops certificates (`Area.Settings.cs:248-265`);
  - revokes holds edges into the group's roles: **new rule**, the role's leader may revoke an edge into their role
    (`Roles/Roles.Edit.cs:340-405`);
  - removes seat roles (BB8);
  - drops mini-area grants;
  - re-points the personal link (BB9).
- What ends: everything the service hands out.
- What cannot be taken back (the dialog's wording: §13.2):
  - anything already read;
  - keys already unwrapped, which open everything ever sealed in that area, including future content until a key cut;
  - copies on their device until refresh or 60 days (`core/copies.ts:73`).
- Decision 4: this is enough; no key cut. Nothing the person kept for themselves is touched.

**9. "Something is here".**
- A section returns `locked` from things the viewer already sees:
  - a note that names an entry in an area the viewer does not read;
  - Cogita `hiddenAreas`;
  - a mini area with `myLevel` null;
  - a ciphertext the viewer holds but cannot open.
- 403/404 from any source becomes `none`/`locked`, never an error.
- R5 forbids asking the service about areas the viewer cannot read.

**10. Offline.**
- Every window source is a GET with ids in the path: where-calls, the maker's own notes
  (`GET /workspace/area/{id}/setup`), existing lists. They are opened with `keptFirst`, and `wasCopy` is shown.
- Notes cannot be written offline, because the key to write under must never come from a copy
  (`core/copies.ts:11-12`).
- Per-area copies are pruned when the group list refreshes, as chats already are (`chat/chat.ts:185`).

---

## 12. The plan

### 12.1 Phases

| Phase | Content | Migration | Done when |
|---|---|---|---|
| **0 — Fix now**, one build | S1, S2, S3, S4, S6; every other path on which a non-admin can take access away (§14.3); B1, B2, B3, B5, B6, B7, B8, B14, B16; limits for session links (§14.6); signed acts on roles kept from day one | **0148** (additive) | §12.2: Api.Tests and LocalDB drives pass, every comparison is equal, the owner has confirmed each production step |
| **1 — See and sign** | person window, group window with the persons behind roles, private notes about people, the signed record "role · person · time" for pages, blocks, menus and chat, Settings → Access and keys | 0149 only if the record needs more than 0148 gives | §12.3: scenarios 1, 2, 7, 9, 10 |
| **2 — Acting** | picker, groups made of groups (BB6), channel + "reply in my group", per-seat roles (BB8), Remove from group (§13.2), membership end (BB7), link that stays (BB9) | view `access_role_area`; `access.left_at` | scenarios 3, 5, 6, 8 |
| **3 — Classes and time** | one class shape, rename and rollover of any group (BB10), groups fed from any form field (BB11, §13.4), Teach as the class group window, one word "Zadanie" + "Dyżur" | none | scenario 4, before September 2027 |
| 4 — Only if needed | `learn_batch_area`, EC personal links | several | per decision |

Decided out: key cut on leaving (decision 4) and page drafts with approval (decision 5).

Migration numbers: 0147 is the temporary Cogita session (committed). The numbers here are the next free ones on
2026-12-23 and are fixed when each file is written.

### 12.2 Phase 0 in detail

As built on 2026-12-23, with the production order: §16.

**One description, one build** (owner, 2026-12-23). Phase 0 is written and published as one version of the service and
the site, with one additive migration (0148). P0.1–P0.6 below are parts of that build, not separate releases.
Checkpoints sit where existing data is touched, and every production step waits for the owner's confirmation.

#### The rule for every step that touches existing data

1. **Beside, never over.** The new is written next to the old. The move changes and deletes nothing old.
2. **Compared.** A second run in a leader's browser opens the old and the new of every row and compares what they
   open to: the bytes of a key, or the content of a document. The result goes into `app.move_check`. The next step
   refuses to start while one row is unequal or not compared.
3. **The old side stays complete until the owner confirms.** Every old envelope, old document version and old column
   stays where it was. If the previous version of the app is put back, it finds everything as before.
4. **Deleting the old side is a step of its own**, after the comparison, on the owner's confirmation. A script does
   it, and it skips every row that was not compared equal.

How I understood "da bleibt dann für die eine Seite alles": until you confirm, the old side keeps all its data, in
place and complete, so that it would still work alone. Not a partial backup from which the old state would have to be
pieced together. That is why the plan no longer needs a separate backup table for envelopes.

Two things are not data and follow their own rule:
- **An exposed personal link is a key.** When the person's own browser has made the new link (P0.3), the old one ends
  at once. The person loses nothing, because their device already holds the new one; keeping the old one alive would
  keep the exposure alive. A link that a leader renews for a guest who did not come back is a production step of its
  own (step 7 below), because that guest is locked out until they get it.
- **What people do in the app afterwards** (a leader removes someone, the office deletes an entry) is their own act,
  not a move. It is signed and kept (P0.2), not doubled.

| Step that touches data | New, beside the old | Compared | Old side until confirmed | Deleted after confirmation |
|---|---|---|---|---|
| Class intakes (B5) | a second envelope of the intake key, for the leading role, in the new table `app.intake_holder`. The one envelope in `app.intake` stays (`backend/Api/Sql/0022_seat.sql:249-262`) | the browser opens both and compares the private key | untouched; the previous version reads `app.intake` as before | nothing: the creator keeps their envelope |
| Link seats (S1) | `access.seat_key_for_intake` filled; the column exists (`Sql/0037:16`) | a second run opens both and compares the seat key | `seat_key_for_area` stays; after P0.1 the service gives it only to admins | `seat_key_for_area` emptied, for seats compared equal |
| Community roots (S3) | the new root (view + inner envelope) saved as the next version | the leader's browser opens the old and the new version and compares doc and state | the old version stays in `area_setup_history`, marked *kept*, so the trim to 20 versions skips it (`Areas/Area.Setup.cs:132-136`); only admins read that history (`Area.Setup.cs:173`) | the mark is removed and the normal trim applies |
| Session links (§14.6) | `join_until` set for open sessions that have a link: publishing time + 2 h | nothing to compare: a new column | the old columns untouched | nothing |

One exception to "the previous version finds everything": a community root saved in the new form cannot be read by
the previous version. Going back means making the kept version current again, by a script that writes it as the next
version, itself beside and not over. It also brings the leak back.

#### What changes

**P0.1 — Close the doors** (service, plus messages in the browser; no data moved)

| Item | Change | Where |
|---|---|---|
| S1, first half | The seat list and the two form lists return `seat_key_for_area` and the personal link only to an **admin** of the area. Envelopes under the intake stay as they are: only holders of the intake role can open them | `backend/Api/Forms/Seat.cs:122-156`; `Form.Members.cs:176`; `Form.Virtual.cs:692, 782` |
| S4 | A release under a published epoch key is refused by the service, and the browser no longer falls back to that key. Releases that already lie under a public key are shown to their person with "Withdraw" | `Identity/Person.cs:327-403`; `frontend/src/app/account/person.ts:192-204` |
| S6 | Renewal reads and renews only certificates that have not expired | `Areas/Area.Renew.cs:41-52, 142-150` |
| Rights | Rows A2, A3, A4, A7 and A8 of §14.3 (admin instead of write or certify) | there |
| B1 | `FOR XML PATH('')` instead of `STRING_AGG` in both places; a page failure no longer empties `search`, and it is logged | `Library/AiMcp.Pages.cs:111, 404-420`; `Cogita/Cogita.Events.cs:319` |
| B2 | Deleting an entry first deletes its mini areas (the code of `AreaPurge`) | `Forms/Form.Office.cs:312-355` |

**P0.2 — Only who leads changes a role or an address** (S2; service and browser together)
- Every act on a role is signed with that role's sign key (§14.2): row A1 of §14.3, and with the same proof A5, A6 and A9.
- **The act is kept.** It also carries the signature of the person who did it (decision 5) and is written into the
  append-only table `app.change` (§15.2), in the same transaction as the act. So "who took this away" has an answer
  from the first day. Phase 1 adds pages, blocks, menus and chat to the same table.
- Browser side: `roles/RolePanels.tsx`, `roles/RoleGraph.tsx`, `links/linkAccess.ts`, `communities/communityImport.ts`,
  `roles/rolesJson.ts`, the page's address and audience settings. Buttons the viewer may not use are not shown.
- Links and holders that people made from a role they do not lead are listed for the role's leader. Ending them is
  the leader's own act.

**P0.3 — The keys of link persons** (S1, second half, and B5; data moved in the browser, by the rule above)
1. **First the intake itself** (B5). A class intake gets a second envelope, for a leading role ("Prowadzący", or the
   teachers' role of the school) that all co-teachers hold. Without it co-teachers could not open the guests' keys
   after step 3.
2. A new link person's seat key is sealed under the **intake public key** of the area, no longer under the area key.
   An area without an intake gets one when its first link is made, so the rule `ck_access_office_way_in`
   (`Sql/0037:112-115`) stays as it is.
3. A leader's browser fills `seat_key_for_intake` for the existing link seats: open with the area key, seal under the
   intake, open the result to check, one request per seat. An interrupted run continues where it stopped. The page
   shows "18 of 23 secured".
4. **The comparison:** a second run opens both envelopes of every seat and writes the result.
5. The office opens the intake envelope when both are there, not the one the origin suggests (`officeSeatKey`).
6. **New personal links.** The person's browser rotates its own link at the next visit (`/seat/{token}/rotate`
   exists). Links not rotated after 30 days are listed for the leader, who sends a new one. Not all at once: a new
   link made by the leader kills the old one immediately and would lock guests out.
7. After every seat is compared equal and the owner has confirmed, `seat_key_for_area` is emptied.

**P0.4 — Communities** (S3, B7; data moved in the browser, by the rule above)
- The root stores `view` as today, and `{doc, state}` in an inner envelope: a random key, wrapped with RSA for the
  leading positions and for the person who saves. Everyone else reads the view and sees nothing else.
- An existing root is converted when a leader saves it once. The old version is kept and compared as in the table
  above. A leader who is added later gets the inner key at the next save.
- People are matched only by their stable id or by an explicit choice. Equal names give a warning. When two records
  are merged, the second personal link is either kept or revoked, and the person merging says which.

**P0.5 — Classes and history** (B3, B6, B8, B14, B16; no data moved)
- **B3** Answers go to the class of that base the learner is really in: the class page they are on, else the class
  under a school, else the one joined first.
- **B6** An expired class code says so and offers "Nowy kod QR".
- **B8** Moving an area to another parent writes `app.area_parent_ended` and `area.parent_since`, so controller answers
  for past dates stay right. Today only the deletion of an account writes that table (`Areas/AreaPurge.cs:206`).
  "Sprawy" reads it too, but reports an area only when no live controller is left above it
  (`Notifications/Notify.Duties.cs:83-87`), which is right after a move as well.
- **B14** A guest's sealed name is only the name. The class is shown from the area.
- **B16** Deleting a class moves each learner's own progress to their own area and drops only the class's key to it.
  Today it is deleted (`Areas/AreaPurge.cs:314`), which breaks decision 4.

**P0.6 — Session links** (§14.6; the one exception to "only who leads")
- `join_until` and `join_round` on `app.cogita_session`. The secret is derived with the round, so a new link makes
  the old one useless.
- Joining by secret or code is refused after `join_until`. Whoever is in only by the link is out at that moment;
  members by role or seat stay.
- The lifetime is chosen per session, from 15 minutes to 4 hours, default 2 hours. The host has "End link". At most
  20 wrong codes per address in 10 minutes.
- The temporary session of 0147 stays as it is: it already keeps every limit.

#### Tests

| What | Proves |
|---|---|
| Api.Tests `RoleGuardChecks` | the matrix redeemer / member / link leader / role leader × rename, retype, revoke, add, drop, make a link; an old or foreign signature is refused; leaving on one's own works |
| Api.Tests `ChangeChecks` (role acts) | every act writes one record in its own transaction; a missing role or person signature refuses the act; no way to change or delete a record |
| Api.Tests `RightsChecks` | each path of §14.3 with write, certify and admin |
| Api.Tests `SeatKeyChecks` | a reader gets no key and no link; filling the intake envelope leaves `seat_key_for_area` byte for byte as it was; a repeated run changes nothing |
| Api.Tests `MoveChecks` | the next step refuses while a row is unequal or not compared; the deletion script skips such rows; a community root marked *kept* survives 25 later saves |
| Api.Tests `SessionLinkChecks` | joining by secret and by code stops at `join_until`; 4 hours is the ceiling; a new round makes the old secret useless; a participant sees no code and cannot send host events; tries are limited |
| Api.Tests `RenewChecks`, `ReleaseChecks`, `EntryDeleteChecks`, `ParentHistoryChecks`, `ClassDeleteChecks` | S6, S4, B2, B8, B16 |
| A check that no SQL in `backend/Api` uses `STRING_AGG` | B1 cannot return through LocalDB, which knows the function |
| Frontend checks | choice of the class, matching of people, the office's choice of envelope, the inner envelope of the root, the comparison |
| LocalDB drives | a classmate cannot open a guest's seat; a student cannot remove "Uczniowie", neither by revoking nor by dropping the link's hold; a circle member sees no health data; a co-teacher opens progress; a session link ends on time |
| **Rehearsal** | the version that is live today creates seats, classes, communities and open sessions in a private LocalDB; the new version migrates and moves them; at each checkpoint the previous version is put back and must find everything as before, compared byte by byte with a copy taken before the step; then the deletion step runs and is compared again |

If you give me a backup of production, 0148 and the read-only counts also run on that copy, on this machine. The moves
need leaders' keys, so they are rehearsed on the made-up data only.

Before the build is handed over: `npm run app:i18n`, `npm --prefix frontend run app:check`, `vite build`,
`dotnet build`, Api.Tests. The local API runs only with `API_CONNECTION` set to LocalDB; the new tests refuse any
other server, as `AreaDeletionChecks.cs` does.

#### Rollback

| When | Way back |
|---|---|
| Before the deletion step | publish the previous service and site. It ignores what 0148 added, and the old side is complete. Three things do not go back by themselves: community roots already saved in the new form (the script above); seats made after publishing have only the intake envelope, so the previous version cannot open them for leaders until the new one is back (the persons are not affected); rotated links stay rotated, because the person's device already has the new one |
| After the deletion step | the previous version can no longer open the moved seats for leaders. That is why deleting waits for your confirmation, after every comparison is equal |

#### Production steps, each on its own confirmation

1. Read-only counts: areas with link seats under the area key and how many accounts read them; links whose maker does
   not lead the role they give; community roots and how many accounts read them; open sessions with a link. One file
   in `backend/Api/Sql/diagnostics/`, only SELECT.
2. Migration 0148. It only adds; the version that is live today runs on it unchanged.
3. Publishing the build. Checkpoint: the counts again, and a short list tried by hand (a student cannot remove
   "Uczniowie", a reader gets no seat key, a session link ends on time).
4. One small area, in a leader's browser: the intake for the leaders, the seats, the community root, then the
   comparison. Checkpoint: all equal.
5. The other areas, one by one, each with its comparison. Checkpoint: all equal.
6. Deleting the old side: `seat_key_for_area` of the compared seats, and the *kept* marks.
7. After 30 days: new links for guests who did not come back, one by one.

Steps 4 and 5 are done by leaders, with a button in the area's settings, because only their browsers hold the keys.
Nothing runs by itself.

### 12.3 Phase 1 — outline

1. **One click on a person** (BB1, BB2, BB3): the person window and its sections, names clickable in every list of §5,
   the missing Cogita section for the office.
2. **Private notes about people** (decision 1, §13.1): "same person", "not the same", a note, undo. Only their maker
   can open them.
3. **Group window** (BB5) with the persons behind the roles the viewer leads (decision 3, §13.3).
4. **The signed record** (decision 5, §15): pages, blocks, menus and chat messages, in the table that Phase 0 starts
   with the acts on roles. "role · person · time" next to each change, for those who may edit. Chat messages get
   version 2 of their signed record, with the person inside.
5. **Settings → Access and keys** behind the group window's gear.
6. **Written down now, built in Phase 2 and 3:** the "Remove from group" dialog (§13.2), groups fed from any form field and rename/rollover of any group (§13.4, BB10, BB11).
7. **Built in from the decisions of 2026-12-23:** a session link (§14.6) shows up in the group window only as
   "N people by link, until 18:40", never as members; the rule of two copies (§12.2) holds for any data Phase 1 moves.
   Phase 1 moves none: the record and the notes are new.

Order inside the phase: 1 → 4 → 3 → 2 → 5. The record comes early because it cannot be filled in afterwards: every
change made before it exists stays without a person. For acts on roles it already runs from Phase 0.

**DOC/CODE (owner, 2026-12-24):** the order is now 4 → 1 → 3 → 2 → 5, the record first. All five are built (§17):
the record §17.1, the person window §17.2, the group window §17.3, the notes §17.4, Settings → Access and keys §17.5.
Item 6 stays for Phase 2 and 3; the group window and the history are made so that it fits (§13.4).

### 12.4 Migrations and rollback

| Migration | Change | Rollback |
|---|---|---|
| 0148 (Phase 0) | only additions. Tables: `app.intake_holder` (area, role, envelope, made at, made by), `app.move_check` (kind, reference, compared at, by, equal), `app.change` (§15.2, a trigger refuses update and delete). Columns, all NULL or with a default: `app.area.parent_since`, `app.area_setup_history.kept`, `app.cogita_session.join_until` and `join_round`. The rule `ck_access_office_way_in` (`Sql/0037:112-115`) stays | the previous version runs on the new schema; nothing old is changed (§12.2) |
| ~~0149 (Phase 1), only if needed~~ **DOC/CODE:** 0149 went to the direct chat (Phase 0); Phase 1 is **0150** | `0150_signed_changes.sql`: `app.change.person_role_id`, `app.chat_message.record_v`, `app.chat_message_version.record_v`, all NULL. Version 2 of the message record is Kernel code; the column only says which version was signed | the previous version ignores them; version-1 records stay valid; the code writes them only when all three exist (`Schema.ChangesAsync`) |
| Phase 2 | the view `access_role_area` with edge expiry and revoked seats; `access.left_at` NULL | the previous text of the view is kept verbatim in `diagnostics/` |

No table for "same person" is needed any more (decision 1).

Applied migrations are never edited. Every new one is idempotent and recorded with its checksum.

### 12.5 Tests of the later phases

- **Pure checks (`frontend/scripts`):**
  - `app-people-check`: entry refs, notes (same, different, undo), section order, locked vs none.
  - `app-audience-resolve-check`: groups made of groups, de-duplication, leaders only.
  - `app-rollover-check`: plan from a tree, group from a field value and a year, unclear entries, preview, exceptions;
    a check that no source file names a concrete group.
  - `app-leave-check`: every route found; nothing of §13.2's "stays theirs" is touched.
- **Api.Tests:**
  - `WhereChecks`: R1–R7, including that a holder behind a group role never appears.
  - `HolderChecks`: only who leads the role gets its persons; nothing about other roles.
  - `ChangeChecks`: every save writes one record in the same transaction; a missing, foreign or repeated signature
    refuses the save; no way to change or delete a record.
- **LocalDB drives**, one per scenario 1–10, with `zz-probe-…` accounts. Offline: the drive opens windows with the
  service stopped.

### 12.6 Risks

| Risk | Guard |
|---|---|
| Someone who invites today cannot after P0.2 | intended (§14.5); the message says who can, and the role's leader can give leading with one click |
| A browser with an old copy of the app sends no signature | the service answers "refresh the app"; nothing is half-done |
| Re-wrapping stops in the middle | one request per seat, the old envelope stays in place, the run continues where it stopped |
| Guests lose their link | rotation by their own browser first; the leader's new link only after 30 days, one by one |
| The where-call leaks membership | R1–R7, an Api.Tests matrix, one id per GET |
| Wrong "same person" | never automatic; undo; "different" remembered; private to its maker |
| The record grows without bound | one row of about 1 KB per save of a page or block; the outline of §15.2 records saves, not keystrokes |
| Too many areas (groups made of groups) | they live under their maker's top group and are hidden behind their parent; temporary ones end and archive |
| Role graph cost (`Roles.Store.cs:63-104` loads every role and edge per call) grows with groups | Phase 2 limits graph reads to the caller's closure |
| Stale offline copies show lost groups | prune per-area copies on refresh |
| Live data | every move is browser-driven, beside the old and compared; the old side stays complete until you confirm; rehearsed on LocalDB (§12.2) |
| A session link outlives its session | `join_until` checked on every call; the ceiling of 4 hours is one constant (§14.6) |

---

## 13. Decisions of the owner (2026-12-20 and 2026-12-23)

| # | Question | Decision |
|---|---|---|
| 1 | Same person across controllers | A **private note** of the person who makes it, in their own sealed space. Not shared, not global, invisible to the two persons |
| 2 | Rollover | Any group keeps its people and can be renamed each year ("7a" → "8a"). Nobody is moved; the rename goes into its history |
| 3 | Who leads sees who belongs | Yes, narrowly: only the roles the viewer leads, nothing about other roles |
| 4 | Leaving | "Nothing new reaches them" is enough. What was given stays with the others; what was kept only for oneself goes with the person. No key cut |
| 5 | Shared editing | Every editor publishes on save. Every change records **and signs** the role that allowed it and the person who did it |
| 6 | Groups from a form | One form may serve several groups and stay the same every year. Made general on 2026-12-23: any form feeds groups from a field (+ year), any group rolls over; nothing names a concrete group (§13.4) |
| 7 | Order | Phase 0 first |
| + | Rights | Only an admin, the one who leads a role or area, may take rights away from others (§14) |
| 12-23 | Delivery | One description, one build, with checkpoints. Every step that touches data works with two copies, compares them, and keeps the old side complete until he confirms (§12.2) |
| 12-23 | Helpers | §14.5 accepted as written |
| 12-23 | Session links | The one exception: a short link into one live session, made by leaders and helpers (§14.6) |
| 12-23 | Direct chat | Deleting it removes it only for the one who deletes; for both only when both did. Its own switchable change (§14.3) |

### 13.1 Private notes about people (decision 1)

- **Where.** In the maker's own personal area ("Tylko ja"), as its sealed `area_setup` document
  (`kind: 'people-notes'`). The service lets nobody else into that area
  (`backend/Api/Areas/Area.Members.cs:385-396`). The document already has a version check, 20 old versions and room
  for 2 MB. No migration. Today only communities use `area_setup`, so the place is free; the communities list must
  skip the new kind.
- **Not in the preferences** (`core/prefs.ts`): one blob of at most 64 KB, the last writer wins, and an unreadable
  one silently starts empty.
- **What is in it.** `{verdict: same | different, a, b, note, at}` per pair. "Undo" removes the pair. "Not the same" is
  remembered, so the suggestion never returns.
- **Suggestions** come from equal names that this browser can open. The service learns neither the names nor the pairs.
- **A second leader makes their own.** This is the default. Later, and only if you want it: "send to a co-leader" puts
  the note as a sealed card into a direct chat, and the other person accepts it into their own notes. It would never
  be automatic.

### 13.2 Leaving (decision 4)

**The dialog says exactly this** (each language through `t()`; "7a" is the group):

> **Anna Nowak — usunąć tę osobę z grupy 7a?**
> Od teraz nic nowego z tej grupy do niej nie trafi: wiadomości, terminy, zadania, strony.
> To, co ta osoba dała innym — odpowiedzi w formularzach, wiadomości — zostaje u nich jako kopia, którą dostali.
> To, co miała tylko dla siebie — swoje postępy, notatki, dane — zostaje tylko jej i odchodzi razem z nią.
> Tego, co już przeczytała albo pobrała, nie da się cofnąć.

> **Anna Nowak — remove this person from 7a?**
> From now on nothing new from this group reaches them: messages, appointments, tasks, pages.
> What they gave to others — answers in forms, messages — stays with those people, as the copy they received.
> What they kept only for themselves — their progress, notes, data — stays theirs alone and goes with them.
> What they have already read or downloaded cannot be taken back.

("Ta osoba" keeps the Polish and German texts right for everyone; the app does not know anyone's gender.)

**Checked against the code: is anything removed or exposed that a leaver kept for themselves?**

| Thing | On leaving | Verdict |
|---|---|---|
| Own learning progress | the own list asks only for the holder (`Cogita/Cogita.cs:425-460`), not for membership | stays. The teacher keeps the copies received so far; later answers go to the person's own area, without a key for the class |
| Own progress when the **class is deleted** | deleted (`Areas/AreaPurge.cs:314`) | **breaks the rule: B16, fixed in Phase 0** |
| Personal data (`person_value`) | under the person's own role key | stays |
| Personal data released to the group | the group's copy stays until the person withdraws it, which needs only their own role | as decided |
| A phone number changed **after** leaving | the browser tries to correct every copy, but the person's key to the left area is destroyed (`Area.Settings.cs:296-298`), so it is not sent and the app says so | right. Exception: areas with a public key, closed by S4 |
| Notes, own area, chat with oneself | nobody else ever held the key | untouched |
| Answers in forms | the office keeps them; the person reads them through their personal link | right, but only if leaving does **not** revoke the seat or its link, and does not call "delete entry" |
| A guest whose seat **lives in** the class area | `PeopleOf` counts them by the seat's area (`Areas/Audience.cs:105`); the only way to end that today is to revoke the seat, which also ends reading their own progress | **gap.** Phase 2 adds `access.left_at`: it ends membership and leaves the person's own reading alone |
| Mini area of an entry | hiding the entry ends the roles but not the mini area (B9) | closed in Phase 2 with the same action |

### 13.3 Who leads a role sees its persons (decision 3)

- Today: the holders of a group role from other accounts are hidden (`backend/Api/Roles/Roles.cs:227-228`), and the area's
  list shows roles.
- New: one GET per role, answered only to someone who leads that role, proven like every act on a role (§14.2).
- **It reveals** to that leader, for each person: that they have an account; a stable id; since when; through which of
  the role's links. The id lets a leader recognise the same account in two groups they both lead. That is new.
- **It never reveals:** other roles or groups of the person, the account's name or address, or how many groups they are
  in. A person behind a link is shown as "link X", and their number.
- **Names:** the service has none. The leader sees the name the person gave to the area, or the data released to it;
  otherwise "an account without a name", and can ask for it.
- Joining should say it: "Prowadzący grupę zobaczą, że do niej należysz."

### 13.4 Groups fed from a form field, rolled over each year (decision 6, generalised 2026-12-23)

**The rule (owner, 2026-12-23):** nothing in the code knows a concrete group or community. A form is a form. Every
piece below is generic and works the same for every form and every group.

- **Any form can feed groups from one of its fields**: a selection field, or a text field. A year can be combined with
  it if the leader wants. The tool computes, for every entry, the group it belongs to from that field's value (and the
  year), in a leader's browser, because answers are sealed and the service cannot read them.
- **Not from `registration.round_key`.** The round key exists only for repeating *extensions* of a form (0077 demands
  `extends_id`), is empty on main entries, and "year" there is a calendar year.
- **The year** is the year of the entry, or the school year (an entry from June to August belongs to the school year
  that starts in September), as the leader chooses in the tool. An offset can be added ("value 7 in school year
  2026/27 → group 2028"); it is a number the leader types, not a rule in the code.
- **Unclear entries:** an entry whose field is empty, or whose value maps to no group, is shown as "unclear", and the
  leader chooses. Nothing is guessed.
- **Applied once per run:** the tool shows a table (name, value, year → group), the leader corrects what is unclear,
  then "apply" gives each person the group's role. New entries of the same form are sorted by the same mapping later.
- **Any group can be renamed and rolled over each year** ("7a" → "8a"). A group keeps its people, chat, calendar and
  links; only its shown name changes. The rename rule is the leader's (a pattern with a number that grows), not a
  list in the code.
- **Someone who repeats** or comes late is moved alone; their personal link stays.
- The form itself is never split, and old entries keep the group they have.
- Needs per-seat roles (BB8), therefore Phase 3 after Phase 2.
- Example only, from the owner's situation: one form for two grades, the same form every year, with a selection field
  for the class. That fits the rule without anything special.
- **Every rename and rollover goes into the group's history** (owner, 2026-12-24): a signed change (§15) of thing
  `area:<id>`, act `area-rename`, in `app.change` like the changes of pages. The group window shows it (§17).
- **How Phase 1 is made to fit:** a group fed from a field is an ordinary area with roles, so the person and group
  windows need nothing special for it; the person window's "how they came in" names the form entry and the group it
  fed; the group window's history reads `app.change` of the area and of its roles; the mapping (field, year, offset,
  rename pattern) is the leader's and lies sealed in the group's own setup, never in the code.

---

## 14. Who may take rights away

### 14.1 The rule

**Only the one who leads takes away.** For a role: who holds its sign key. For an area: who has admin. Three things follow:
- Who merely redeemed a link, or merely belongs, can take nothing from anyone else.
- Everyone may take away their own: leave a role, withdraw a release, unlink their own account.
- A role's leader may remove anyone from that role, also people who came through a link somebody else made. This is what
  "Remove from group" needs.

### 14.2 How it is proven for roles

Every act on a role carries a signature: rename, retype, revoke, add someone, remove someone, make a link, change or
revoke a link. It is made in the browser over a new Kernel record `RoleAct` (act, role, subject, time) and checked by
the service with the role's public sign key. It counts for ten minutes.

- A row in the database that says "has the sign key" is not enough: `AddHolderAsync` stores that envelope without
  checking it (`Roles/Roles.Edit.cs:166-315`). A signature cannot be claimed.
- The app already hands the sign key only to those who lead: `addHolder(…, lead)` (`frontend/src/app/roles/roles.ts:252`),
  links with `lead: false` for classes and kinds, communities only for `rights = lead`
  (`communities/communityCompile.ts:309-319`). So nobody who leads today loses anything.
- The one shared key for both purposes exists only on the account root, which nobody else holds
  (`frontend/src/app/core/keys.ts:309-310`).
- **A link's own role** is an exception: whoever redeemed an *admin* link also holds its sign key. Acts on it need the
  signature of the role that made the link, or of the leader of the role the link gives.
- `dropMembers` also ends links and holders that the redeemers made from the role. Existing ones are found by the
  read-only counts of §12.2 and shown to the role's leader.

### 14.3 Every path on which a non-admin can reduce someone's access today

| # | Path | Today | After |
|---|---|---|---|
| **A1** | **Roles** (S2): revoke, rename, retype, add; and **remove a holder**, `DELETE /workspace/roles/{id}/holders/{holderId}` | reaching both is enough (`Roles/Roles.Store.cs:15-50`; `Roles.Edit.cs:330-405`). A student can take the **class link** out of "Uczniowie": in one call everybody who joined through that code is out. This is worse than S2 as first described | §14.2 |
| **A2** | Removing a member from an area, `POST /workspace/area/{id}/drop` | *certify* is enough, also against an admin; the last admin can be removed (`Areas/Area.Settings.cs:248-265`) | admin; the last admin cannot be removed; one's own membership can always be ended |
| **A3** | Revoking or re-issuing a personal link | *write* in the seat's area (`Forms/Seat.Revise.cs:389-490`); the new link kills the old one | admin |
| **A4** | Hiding or deleting a form entry whose person got a role or mini area through it | whoever writes the page or **one** of the answer areas (`Forms/Form.Portal.cs:24-75`; `Form.Office.cs:273-355`); hiding ends the roles (`Form.Members.cs:106-110`) | admin if the entry gives access, else as today |
| **A5** | Handing over a page address, its alias or domain | anyone who only *belongs* to the leading role gets both rights (`Pages/Access.cs:40-85`), so an editor can move the address to a role of their own (`Access.cs:166, 239`; `Slug.Alias.cs:114, 123, 217`) | the leading role's sign key. Editing the page stays with all members |
| **A6** | Taking an area out of a page's audience | every page writer (`Pages/Slug.Areas.cs:53-58`); its readers lose the page | who leads the address. Adding stays with writers |
| **A7** | Detaching a form from a chat | write in the chat's area (`Areas/Audience.cs:248-300`); all its people lose the chat | admin |
| **A8** | Chat rules, and removing messages of others | admin **or certify** (`Chat/Chat.Versions.cs:73-74`; `Chat.Features.cs:92-118`) | admin |
| **A9** | Forgetting, withdrawing or releasing data of a **shared** role | any member of that role (`Identity/Person.cs:497-513`) | one's own person, or who leads the role |

**Checked and already right** (admin needed): deleting an area, its public and seat level, renaming, moving under
another parent (admin there and here), its setup document, creating an intake, profile and archive, virtual areas,
AI links. A form with entries cannot be deleted, and changing a form's roles keeps the people who already have them.
Chat seat keys are only added, never removed.

**Deleting a direct chat** (`Chat/Chat.Remove.cs:38-76`) can be done by either of the two. It deletes every message for
both, so the other person loses the copy they received, which goes against decision 4. Proposed: it is removed for the
one who deletes it, and gone for both only when both did so. **Decided 2026-12-23:** it is removed for the one who deletes it, and gone for
both only when both did. Built with Phase 0 as its own small change behind a switch, with its own test.

### 14.4 Where the line is

Editing content is not taking away rights, even when someone sees less afterwards: moving an appointment to another
group, making a library entry private, cancelling a booking, ending a session. This stays with those who may write. The
signed record (§15) shows who did it.

### 14.5 What changes for people who use it today

Accepted as written by the owner on 2026-12-23.

- Helpers with *write* can no longer revoke or re-issue a personal link; an admin does it.
- Someone who has only *certify* can let people in but not out.
- Office helpers with *write* can no longer hide or delete an entry through which its person got a role or a mini area.
- Someone who joined "Organizatorzy" through an ordinary link can no longer invite further organisers, until a leader of
  that role gives them leading.
- Editors of a page can no longer hand its address on.
- Leaders and helpers can still invite people into a live session with a link (§14.6).

### 14.6 Session links: the one exception (owner, 2026-12-23)

A leader or helper who opens a live session on a page can still invite people into it with a link or a code. Such a
link adds access for a few hours and takes none away, so it is outside §14.1. It is **never a role link**: the
signature of P0.2 is needed for links that give a role, not for these.

**What exists today.** Only the live kinds of Cogita sessions have links: lesson, contest, live, story, game, shared.
`async`, `sync` and `task` have none (`frontend/src/app/cogita/sessionDraft.ts:57`). I found no other place that invites into a live
session by link or code: a join code exists only on `app.cogita_session` (`Sql/0109_cogita.sql`).
- **Hosted sessions** are made by who writes in the area, contests by who reads it
  (`backend/Api/Cogita/Cogita.Session.cs:272`). The link carries the session, a secret and the session key behind `#`
  (`frontend/src/app/cogita/live.ts:365-367`); the code has six characters (`Cogita.Session.cs:223, 306`).
- **The temporary session of 0147** (module `cogita-play`, also without an account) lives a fixed 2 hours. Only the
  browser that made it can lead it, a new one ends the previous one, and it is deleted after its end
  (`Cogita/Cogita.Temporary.cs:35, 223, 261, 291-300`).

**What a link gives, checked in the code:** taking part in that one session, nothing else.
- The key in the link is derived for that session and epoch (`live.ts:139-140`) and opens nothing else of the area.
- Who comes by link has no role, no seat and no certificate: the service sees a presence without roles
  (`Cogita.Session.cs:211-212`).
- They may send only participant events (`Cogita.Session.cs:57`); state, questions and ending belong to the host.
- The code is shown only to the host (`Cogita.Session.cs:128`).
- Their answers go to the area's intake. They are given to others and stay there (decision 4).

**Three gaps in hosted sessions.** The temporary session of 0147 has none of them.
1. **A link has no end.** Joining by secret or code works until the session is *closed* (`Cogita.Session.cs:211`).
   When its `ends_at` passes, a session only becomes *finished* (`Cogita/Cogita.Game.cs:543-553`). The code is checked
   against `ends_at` only for temporary sessions (`Cogita.Session.cs:454`).
2. **A link cannot be ended alone.** Its secret is derived from the session key (`live.ts:250-252`), so only ending
   the session ends the link.
3. **Trying codes has no limit** (`Cogita.Session.cs:444-462`). Only making temporary sessions is limited
   (`Cogita.Temporary.cs:139-148`). Six characters out of 32 give about a billion codes, and every open session is one
   more hit.

**The limits** (built in P0.6):

| | Limit |
|---|---|
| Who makes one | who may host the session, as today: who writes in the area; for contests, who reads it; for the prepared session on a page, whoever reads its base, also without an account (0147) |
| Lifetime | fixed when the link is made: default 2 hours, chosen per session from 15 minutes to 4 hours. The 4 hours are one constant in the service. A link is never extended; after its end the host can make a new one, with a new secret and code. The temporary session of 0147 keeps its fixed 2 hours |
| Gives | taking part in that session, while the link lives. No role, no certificate, no seat, no entry into the group, nothing kept in an account |
| Cannot | make a link, see the code, change or end the session, remove anyone, take anyone's rights |
| Ends | by itself; earlier by the host's "End link" (the session goes on for its members) or by ending the session. Whoever is in only by the link is out at that moment. Members by role or seat stay |
| Forwarding | whoever has the link can pass it on while it lives. That cannot be prevented, only limited by the time and by ending it |
| Trying codes | at most 20 wrong codes per address in 10 minutes |

**How it fits §14.** Making the link adds access for hours inside one session. Ending it, or the session, is "ending a
session" (§14.4) and stays with the hosts. A participant can take nothing from anyone.

---

## 15. The signed record of changes (decision 5)

### 15.1 What is recorded today

| Thing | Role | Person | Signed | History |
|---|---|---|---|---|
| Chat message | yes, signed with the role's key (`backend/Kernel/MessageRecord.cs:22-40`) | stored and checked, but **not signed** (`author_person_id`, 0095) | yes | versions |
| Chat message from a personal link | — | the seat, signed with its own key | yes | versions |
| Page: title, look | the last one only (`Pages/Page.Write.cs:302-317`; `Page.Seal.cs:560`) | **no** | no | overwritten |
| Block, order of the page, menu | **no** | **no** | no | none |
| Calendar document | the last one | no | no | overwritten |
| Appointment, task | no or partly | no | no | none |
| Library and Cogita entry | no | the **account** (`library_entry_version.written_by_account_id`) | no | versions |
| Blocking after a report | yes | no | yes, chained (`takedown_ledger`, `Sql/0130`) | append-only |

So **neither pages nor blocks record the person who changed them, and in chat the person is not covered by the
signature.** Only the last row is an append-only chain, and it names no person either.

### 15.2 Proposal

**One append-only table `app.change`:** thing (kind, id), number in the thing's chain, role, person **or** seat, hash of
the saved content, hash of the previous record, time, signature.

- **The person signs, the record names the role.** Members of a role do not hold its sign key (§14.2), so only the
  person can sign. **DOC/CODE (§17.1):** the account root signs, as for the acts on roles; the person is a field of
  the signed bytes and is checked to be the account's own. A personal link signs with the seat's own key (`seat_identity`). Someone with only an anonymous
  link must first say who they are, as in chat.
- **The service checks before it saves:** the signature belongs to that person; the person has that role; the role
  allows this; the content hash is the content being saved; number and previous hash fit (**DOC/CODE:** the service
  sets number and previous hash, they are not in the signed bytes, as in Phase 0). Then content and record are
  written in one transaction. No valid record, no change.
- **Append-only:** no endpoint changes or deletes a record, and a database trigger refuses it. Only deleting the whole
  area removes its records (**DOC/CODE:** it does not; records hold no names or content and stay, §16.1).
- **Chat messages** get version 2 of their signed record, with the person inside. Old messages stay valid and are shown
  as today.
- **Rights are changes too.** Acts on roles and memberships (§14) are written into the same record, so "who took this
  away" has an answer. This part is built in Phase 0 (P0.2): the table starts there, with the acts on roles.
- **What a chain proves, and what not.** It proves order and authorship: nobody, the operator included, can change or
  remove an entry in the middle unnoticed, or forge one without the person's key (S7 is the known limit: the service
  sees what opens the keys at login). It does not stop an operator from cutting off the end; that would need the newest
  hash kept elsewhere. The browser of each editor can keep the last hash it saw and warn. That is cheap, and I suggest
  it.

### 15.3 What people see

- Next to each block, page and message version, for those who may edit: "Katecheza · Anna Nowak · 12.12, 18:40", and
  behind it the list of earlier changes.
- **Visitors of a public page see neither role nor person.**
- Names come from what the viewer can open; otherwise the role and "a person whose name you cannot see".
- What was changed before the record exists says so: "before the record began". Nothing is invented for it.
- The service learns which person changed which page. It already knows this for chat messages (0095).

Phase 1 covers pages, blocks, menus and chat. Appointments, tasks, library and Cogita entries follow with the same
table in Phase 2.

### 15.4 The check (2026-12-30)

Every night at 3:10 (Warsaw) the service reckons both records again, `app.change` and `app.takedown_ledger`. It only
reads; it repairs and deletes nothing. No migration. Code: `backend/Api/Record/`, `Kernel/RecordSeal.cs`; browser:
`reports/record.ts`, `reports/RecordLine.tsx`.

- **Each entry:** the fingerprint of the signed bytes, the columns against the signed bytes, number and link to the entry
  before, every signature with the key of its role. A role has one signing key for life, and its row stays when it is
  taken back or the account is deleted, so old entries stay verifiable.
- **One fingerprint over all chains, for a moment** (`RecordSeal`, version 1, every step with its own prefix): the running
  fingerprint of each chain up to its last entry not later than T, all chains in a fixed order. Later entries do not
  touch it, so whoever keeps `(T, root)` can have it reckoned again at any time.
- **The second place** is a file beside the service (`record-state.txt` in `RecordCheck:Directory`, otherwise
  `private-record-check` beside the program, like the files of the Library): the seals of the last month and the first of
  each month for two years, and per chain a fingerprint of its id, its length, its last fingerprint and three bytes per
  entry, so that a finding says from which entry on. It holds no id, no name, no content. About 80 bytes per chain.
- **After a finding the comparison goes on.** Every chain is kept as the last look saw it, also one with a finding. An
  earlier state that did not hold is kept beside it until the operator marks it as known, or until it holds again.
  Marking takes the record as it is now; whatever comes after is a finding of its own. A fingerprint over all chains that
  does not fit is a finding even if no single chain says why. A hundred findings are listed at a time, and only listed
  ones can be marked.
- **The third place** is the operator's browser: it keeps the last seal it saw (one number and its moment) and asks at
  each visit whether everything from then is still there. The service answers from the record alone, so this also works
  on a new server without the file. The browser takes a newer seal only when the old one held.
- **Nothing in the service removes entries**, also not when an area or an account is deleted (§16.1). So there is no
  exception to allow for: whatever is not there any more is reported. What was written and removed between two looks
  cannot be noticed; the operator's text says so.
- **Notices** stand on the line and in the bell until the operator marks them as known: the comparison begins (`new`, also
  at the very first look), the kept state could not be read (`unreadable`), the newest one was missing or damaged and the
  one before was taken (`older`), the clock of the service had been ahead (`clock`). A damaged file is put aside, a good
  one is never overwritten by it. **A restored backup** is said as what it is: the record ends earlier than it did, so
  many entries are missing, complete up to that day.
- **Cost:** short queries of 300 rows along the index, with a rest as long as each took; a few megabytes of memory.
  20,000 chains with 60,000 entries: about 3 seconds of work. One run at a time, also between two processes. A run that
  fails is in the log and is tried again after two hours.
- **What the operator sees** (Sprawy): one line; only findings and notices stand on top, open, and in the bell. "Check now" and
  "I know about this" are in it. If the service does not answer, the line says that, with a way to ask again.
- **Endpoints** (operator only): `GET /workspace/record-check[?at=&root=]`, `POST …/run`, `POST …/known`.
  By hand once a minute; a browser's seal that needs a pass through the record, six times in ten minutes.
  Settings: `RecordCheck:Directory`, `RecordCheck:Enabled` (missing = on).
- **Tests:** `RecordChecks` (both kinds of chain, what comes after a finding, keys, the file, the clock, a backup;
  `RECORD_CHAINS=20000` for many), `app-record-check`.

---

## 16. Phase 0 as built (2026-12-23)

What §12.2 planned, as it is in the code. Production steps and hand checks: §16.6.

### 16.1 Database

| Migration | Adds |
|---|---|
| `0148_phase0_access.sql` | tables `app.intake_holder`, `app.move_check`, `app.change` with the trigger `app.tr_change_append_only` (refuses every UPDATE and DELETE, error 51480, no switch); columns `app.area.parent_since`, `app.area_setup_history.kept`, `app.cogita_session.join_until` and `join_round`, `app.access.link_renewed_at` |
| `0149_chat_delete_per_side.sql` | table `app.chat_hidden` (chat, account, time): a direct chat deleted by one side |

Both only add; the version before Phase 0 runs on them unchanged. Run twice, they change nothing.

**Production is a SQL Server older than 2016.** The first 0148 used `SESSION_CONTEXT` for a switch that let area
deletion remove change records. It failed on production and was rolled back whole, so nothing was applied. Now there
is no switch: a record that must go is removed by an owner-confirmed script that names `DISABLE TRIGGER`. Change
records have no foreign key and are not removed when an area or account is deleted; they hold ids, hashes and
signatures, no names and no content. `EntryChecks` now scans every SQL text in `backend/Api` for what SQL Server before
2016 lacks (`SESSION_CONTEXT`, `STRING_AGG`, `STRING_SPLIT`, `OPENJSON`, `JSON_VALUE`, `TRIM`, `CREATE OR ALTER`,
`DROP … IF EXISTS`, `AT TIME ZONE`, `FOR JSON` and more). LocalDB knows all of these, so only the scan finds them.

### 16.2 Signed acts on roles (P0.2)

- **Record** `backend/Kernel/RoleActRecord.cs`, canonical JSON (JCS):
  `{act, at, byRoleId, kind: "role-act", roleId, signerRoleId, subject, v: 1}`, ids lowercase. Two RSA-PSS SHA-256
  signatures over the same bytes: the signer role's sign key and the account root's.
- **Wire** `{act, roleId, subject, at, signerRoleId, signature, byRoleId, bySignature}`, in the body as `act` or, for
  GET and DELETE, in the header `X-Role-Act` (base64url of the JSON). Browser: `frontend/src/app/roles/roleAct.ts`.
- **Checked** in `backend/Api/Roles/Roles.Acts.cs`: valid ten minutes either way; `by` must be the caller's account
  root; the caller must reach the signer; a repeated record is refused (unique `record_sha256`).
- **Who may sign** (`SignersOf`, l.147): for an ordinary role, only itself. For a link's own role, the role that made
  the link or a role the link gives. Removing a holder: a signer of the role or of the holder (leaving on one's own).
- **Acts:** rename, retype, revoke, add-holder, drop-holder, make-link, revoke-link; for page addresses address-open,
  address-owner, address-alias, address-domain, address-audience (A5, A6); for shared persons person-forget,
  person-release, person-withdraw (A9).
- **Kept:** each act is one row of `app.change`, written in the transaction of the act, chained per role
  (`SHA256(previous ‖ record_sha256)`, starting from 32 zero bytes, `ChainOf` l.162).
- **For the role's leader:** `GET /workspace/roles/{id}/holders` lists the links and holders made from the role, the
  newest live invitation per link (`HoldersAsync` l.403); the role panel shows them (`roles/RoleHoldersAll.tsx`).
- The browser and the service share byte vectors: `frontend/scripts/fixtures/role-act-vectors.json`, read by
  `app-role-act-check` and by `RoleActChecks`.

### 16.3 The items

| Item | Where | Test |
|---|---|---|
| S1 (first half), A3, P0.3 | service `Forms/Seat.cs`, `Seat.Keys.cs` (new: intake holders, fill, renewal), `Seat.Revise.cs`, `Seat.Own.cs`, `Form.Members.cs`, `Form.Virtual.cs`, `Chat/Chat.LinkPerson.cs`, `Forms/Form.Config.cs`; browser `seats/seat.ts`, `seatSecure.ts`, `SeatSecurePanel.tsx` (area settings, admin only), `seatRenew.ts`, `forms/intake.ts` (`openIntakePrivate`), `links/linkPerson.ts`, `links/linkAccess.ts`, `cogita/classes/TeacherConsole.tsx` | `SeatKeyChecks`, `app-seat-secure-check` |
| S2, A1, A5, A6, A9 | §16.2 | `RoleActChecks` (matrix leader / member / redeemer × every act, chain, append-only) |
| S3, B7 | `communities/communitySecure.ts`, `communityRoot.ts`, `communityImport.ts`; kept history in `Areas/Area.Setup.cs` | `CommunityChecks`, `app-community-root-check` |
| B8 | `Areas/Area.Setup.cs` (a move writes `area_parent_ended` and `parent_since`, in the same transaction), `Areas/Controllers.cs` (`ChainSql`: the parent that held at that time) | `CommunityChecks` |
| S4 | `Identity/Person.cs`, `account/person.ts`, `account/PersonCard.tsx`; a person held directly by two accounts is "own" for neither (`OwnPersonAsync`), so its data changes only with the leader's act; the browser signs whenever it leads (`roles/actRing.ts`) | `ReleaseChecks` |
| S6 | `Areas/Area.Renew.cs` | `RightsChecks` |
| A2, A7, A8 | `Areas/Area.Settings.cs`, `Areas/Audience.cs`, `Chat/Chat.Versions.cs`, `Chat/Chat.Features.cs`, `Chat/Chat.Messages.cs` (moderators = admins; certify no longer moderates) | `RightsChecks` |
| A4, B1, B2 | `Forms/Form.Portal.cs`, `Forms/Form.Office.cs`, `Library/AiMcp.Pages.cs`, `Cogita/Cogita.Events.cs`; refusals shown in the office (`forms/submissions.ts`) | `EntryChecks` |
| B3, B6, B14, B16 | `cogita/classes/*`, `Areas/AreaPurge.cs` (a learner's own progress moves to their own area) | `ClassChecks`, `AreaDeletionChecks`, `app-class-choice-check` |
| P0.6 | `Cogita/Cogita.Session.cs` (`JoinCeiling` = 4 h, one constant, l.256; default 120 min; 15–240), `Cogita/CogitaHub.cs` (link-only connections leave at the end), `cogita/SessionLinkPanel.tsx`, `cogita/live.ts` | `SessionLinkChecks`, `app-session-link-check` |
| Direct chat | `Chat/ChatHidden.cs`, `Chat/Chat.Remove.cs`, `chat/chatHidden.ts`; switch `Chat:DirectDeletePerSide` in `appsettings.json` (missing = on, `false` = deleted for both as before) | `ChatDeleteChecks`, `app-chat-hidden-check` |

### 16.4 Generic only

No Phase 0 code names a concrete group, class, school or community. Every area with link seats, every intake, every
community root and every session goes through the same path. Groups fed from a form field and the yearly rollover
are Phase 3 and follow §13.4. Cases that do not fit the general path are reported below, not special-cased.

### 16.5 Open, and found while building

**How P0.3 works as built.**
- The seat list and the two form lists give the area envelope and the personal link only to the area's admin; the
  others see "only someone who leads the area…". Renewing or withdrawing a personal link needs admin (A3).
- A new link seat is sealed under the intake when the area has one; an old browser that sends only the area
  envelope still works. An admin who makes an area link creates the intake if it is missing.
- In the area's settings, an admin sees "Keys of personal links": create the intake key, share it with a leading
  role (second envelope, compared), "Secure the links" (fill, then compare 32 bytes per seat, resumable, "18 of 23
  links secured"), and live links not renewed for 30 days. Unequal or unopenable seats are listed, never fixed.
- A person's own browser renews an exposed link once, at the next visit.
- A seat's office envelope is now written beside the intake envelope, never over it (`Form.Config.cs`).
- A comparison is accepted only for rows of the area it is recorded in (`Area.MoveCheck.cs`).

**Not built, or only partly.**
- Contests: the link lifetime is chosen at setup, but the contest host has no "End link / new link" (other sessions have it).
- Forms office: hide and delete are not hidden when the entry gives access; the service refuses with a clear message.
- Chat settings have no "Leave" for one's own persons.
- `classes.ts` `takeApart` still swallows failures (a path nothing calls today).

**Found, not changed (a rule of their own would be needed):**
- Moving a page address (`/workspace/slug/move`) needs only write.
- Members of a shared role still write its person values (`SetAsync`); only forget, release and withdraw are guarded.
- Roles of key layout 0 that are not account roots do not fit the act rule (`by` must be the account root).
- A link that gives several roles can be ended by a leader of any one of them.
- Hiding a form entry also takes its person out of the chats that entry gave.
- Renewing a personal link at the next visit ends the old link on other devices and printed QR codes; the leader
  re-issues there.
- A link seat made in an area without an intake keeps the area envelope until an admin creates the intake and
  secures the links.
- Issuers of virtual areas who have write but not admin no longer open link seats unless they hold an intake
  envelope.
- The service cannot see whether a community root is in the old or the new form (it is sealed); the counts use kept
  versions and comparisons.
- Releases that already lie under a public key stay readable until their person withdraws them (counts, section 8).
- Deleting a direct chat is per account, not per role.
- On this machine the full Api.Tests need `DOTNET_GCHighMemPercent=63` (hex, 99 %); one run lost a deadlock between
  parallel checks in `RightsChecks`, the next passed.
- The style ratchet counts 557 grey hint lines against 553. Phase 0 keeps two of them, where a button is missing
  and the line says why (`roles/RolePanels.tsx`, `areas/AudienceForms.tsx`); the others came with other work.

### 16.6 Production order

Each step waits for the owner's confirmation. "Counts" means `backend/Api/Sql/diagnostics/p0-counts.sql` run
against the production database (only SELECT); keep its output beside the step. Section 10 lists, per area, what is
not carried over yet (seats, intake, community root); it is empty when steps 4 and 5 are done everywhere. Section 11
counts the rows of every table: no Phase 0 step removes a row, so a lower number than at the step before is either
something people did meanwhile or something that fell away.

| # | Step | Then try by hand |
|---|---|---|
| 1 | Counts. Section 0 must say `has_0148 = 1` and `has_0149 = 1`; if not, `migrate --dry-run`, then `migrate` (expect "OK 0148 … OK 0149 … Fertig.") and the counts again | nothing else |
| 2 | Publish the service from the current `main`; `/session` answers 401 | rename a role you lead (works); as an account that only redeemed a link, remove someone from that role (refused); delete a direct chat with a test partner (gone for you, still there for them; after they delete too, gone for both); start a session link of 15 minutes (after 15 minutes the link and code say it ended, members stay); as a helper with write, open an area's personal links (no link, no renew or withdraw) |
| 3 | The site from the same `main` (`docs/`) | the same in a fresh tab; a tab still on the old site gets "Ta wersja aplikacji nie podpisuje zmian ról. Odśwież stronę…" on a role change, and nothing is half-done |
| 4 | One small area, in its leader's browser: Settings → "Keys of personal links": create the intake key if missing, share it with the leading role, "Secure the links" until "N of N links secured"; a community root: "Protect the community's data" → "Secure the data" (it compares at once; "Compare" is offered only when that did not finish) | Counts: the area is gone from section 10; sections 1c, 3 and 4c show equal, nothing unequal; section 11 no lower; a co-teacher opens a guest's link; a personal link opens on the guest's phone as before |
| 5 | The other areas, one by one, each with its comparison | Counts after each: no unequal, no "not compared" left in what was done; after the last area section 10 is empty (what stays is reported, not special-cased) |
| 6 | With a fresh database backup: `p0-empty-area-envelopes.sql` and `p0-release-kept-roots.sql`, each first as dry run (`@confirm = 0`), then `@confirm = 1` set by hand; `@area` lets one area go first. The seat script skips, and lists, every area where an account with admin on it does not open the intake key (counts section 10, `admins_without_intake`): share the key with a leading role they hold first | the counts: `only_intake_envelope` grows by exactly the dry run's number; section 11 unchanged (a column is emptied, no row goes); guests and co-teachers still open their seats; a second run changes nothing |
| 7 | After 30 days: the "not renewed for 30 days" list in each area's settings; the leader sends new links one by one | the guest opens the new link; the old one says it ended |

Way back before step 6: publish the previous service and site; the old envelopes and versions are all still there. A
community root saved in the new form goes back with `p0-restore-kept-root.sql` (one area, dry run first). After
step 6 the previous version cannot open emptied seats for leaders.

---

## 17. Phase 1 as built (2026-12-24)

Order by the owner: the record first (§12.3), then the person window, the group window, the notes, Settings → Access
and keys.

### 17.1 The signed record of pages, modules, menus and chat messages

- **Record** `backend/Kernel/ChangeRecord.cs`, canonical JSON:
  `{act, at, body, byRoleId, kind: "change", personId, roleId, thing, v: 1}`. `body` is the SHA-256 of the exact
  request bytes, so the record fits a sealed page too. One RSA-PSS signature, by the account root.
- **Wire:** header `X-Change`, base64url of `{act, thing, roleId, personId, body, at, byRoleId, signature}`, on every
  save. Browser: `frontend/src/app/roles/change.ts`, `changeCall`. It asks `GET /workspace/change/role?thing=&area=`
  (kept 5 minutes) which role allows the change and which own person holds it, signs, sends, and on 409
  `change-role` signs once more with the role the service names.

| Thing | Acts | Role recorded | Service |
|---|---|---|---|
| `page:<path>` | page-text, page-parts, page-logic, page-look, page-subject, page-seal | the role that leads the address | `Pages/Page.Write.cs`, `Page.Parts.cs`, `Page.Seal.cs` |
| `menu:<path>` | menu-save | the same | `Pages/Menu.cs` |
| `module:<id>` | module-create, module-save, module-remove | with an area: the nearest own role with live write there; without: the role that leads a page it stands on; created without an area: the account root | `Pages/Module.Create.cs`, `Module.Update.cs` |

- **Checked** in `backend/Api/Pages/Changes.cs`: ten minutes either way; `byRoleId` is the caller's account root;
  the person is one of the account's own; act, thing, role and body are those of the save; the signature fits the
  root's public key; the same record twice is refused. Written in the transaction of the save, chained per thing
  (`Roles.ChainOf`).
- **Switch** `Changes:Required` in `appsettings.json` (missing = on). Off: a save without the header goes through
  as before, without a record; a header that is sent is still checked.
- **History:** `GET /workspace/changes?thing=`, only for who may make the change: newest first, act, role, person,
  time; `before` when the thing is older than the first record of its kind. Shown by `roles/ChangeLine.tsx` in the
  page editor (under "Kto odpowiada za tę stronę"), the menu editor and the module settings: the last change
  folded open to the earlier ones, and "before the record began". Names come from what the viewer opens
  (`people/names.ts`: the own ring, then the member names of the page's areas); otherwise "a person whose name you
  cannot see". Visitors of a public page get nothing: the endpoint needs an editor.
- **Chat messages, version 2** (`Kernel/MessageRecord.cs`):
  `{authorPersonId, authorRoleId, bodyHash, createdAt, id, messageId, v: 2, version}`. The browser signs version 2
  whenever a person speaks (`chat/chat.ts`, send and edit) and says `recordV: 2`; the service accepts 1 and 2
  (`Chat/Chat.Messages.cs`, `Chat.Versions.cs`) and notes which in `record_v`. Messages from personal links sign
  with the seat's key as before. Old messages are untouched and stay valid.
- **Migration** `0150_signed_changes.sql`: `app.change.person_role_id`, `app.chat_message.record_v`,
  `app.chat_message_version.record_v`, all NULL. The code runs without it (`Schema.ChangesAsync`).
- **Tests:** `ChangeChecks` (vectors, pure checks, and on LocalDB the real endpoints: page, menu, module with and
  without an area, chat versions 1 and 2 and an edit); `app-change-check`. Shared bytes:
  `frontend/scripts/fixtures/change-vectors.json`.

**Decided while building (DOC/CODE against §15.2):**
- The account root signs, not the person role; the person is inside the signed bytes.
- Number and previous hash are set by the service, not signed (as for the acts on roles).
- A save of the page's parts that also changes a module's settings is one record, in the page's chain. Removing a
  sub-form from its pages is one record, in the module's chain.
- Records stay when an area or account is deleted (§16.1). A module that is gone has no readable history.
- Personal links do not edit pages, menus or modules, so no seat signs a change in Phase 1.
- **The phone app** bundles the site. A build from before cannot save pages, menus or modules while the switch is on
  ("Ta wersja aplikacji nie podpisuje zmian stron…"); its chat keeps working (version 1). Either a new build, or
  `Changes:Required = false` until it is out.

**Production order.** Each step waits for the owner.

| # | Step | Then try by hand |
|---|---|---|
| 1 | `migrate --dry-run`, then `migrate` (expect "OK 0150_signed_changes.sql") | nothing else |
| 2 | Publish the service | a tab still on the old site: saving a page says "Ta wersja aplikacji nie podpisuje zmian stron. Odśwież…" and nothing is saved; chat still sends |
| 3 | Publish the site | see the hand checks of Part 1 |

The service goes first: a new site against the old service would sign chat messages as version 2, which the old
service does not know. Way back: the previous service and site; the 0150 columns are ignored, the records stay.

### 17.2 The person window

- **Names** open it everywhere in §5: the author line of a chat message (`chat/ChatLog.tsx`, rule `person`, given by
  `ChatRoom` and `PageChatView`), chat members (`ChatSettings`), the learner page under Postępy (`cogita/Progress.tsx`),
  the class roster (`cogita/classes/TeacherConsole.tsx`), the form office (`forms/FormPeople.tsx`), the calendar
  (`calendar/EventDetails.tsx`, `PeoplePicker.tsx`), area members (`areas/AreaPage.tsx`) and communities
  (`communities/CommunityView.tsx`, a small person button next to the name field). `people/PersonName.tsx`: without an
  id the name stays text.
- **Refs** (`people/refs.ts`): `person` (a person role), `seat` (an `app.access`), `link` (an access link's role). The
  window takes a list. A chat message by a person gives the person, never the group role it spoke through.
- **The window** (`people/PersonSheet.tsx`, mounted once by `shell/WorkspaceFrame.tsx`, loaded on the first click): a
  side sheet, full width on a phone, Esc and × close it, ◀ goes back (person → group → person). Header: the name the
  click brought, or the one the viewer opens (`people/names.ts`); the entries with their icon.
- **Sections** (`people/sections.ts`, listed in `people/sectionsAll.ts`): each module registers its own, the window
  knows none. `none` hides it, `locked` is the muted line, `shown` the data (plus the muted line if something more is
  there); a network failure is "could not be loaded right now", never an error.

| # | Section | File | From |
|---|---|---|---|
| 10 | How they came in | `people/cameInSection.tsx` | the refs and the where answer: account (since the first membership), personal link and who made it (office / self / link), access link, form entry |
| 20 | Groups | `people/groupsSection.tsx` | `member` and `seat` items, one line per group, the highest right, since; each name opens the group window |
| 30 | Form entries | `forms/personSection.tsx` | `entry` items opened in the office of their form (`loadEntryDesk`), the answers folded, a link into the office at that person |
| 40 | Tasks and steps | `steps/personSection.tsx` | the same entries, the office's steps panel |
| 50 | Next meeting | `steps/personSection.tsx` | coming days of the entries' tasks and chosen appointments, at most three |
| 60 | Conversations | `chat/personSection.tsx` | `chat` items that are also in the viewer's own chat list, titled as there |
| 70 | Cogita | `cogita/personSection.tsx` | `learn` items: base, area of the answers, last answer, a link to the learner page |
| 80 | Notes | `people/notesSection.tsx` | the viewer's own notes (§17.4): same / not the same, a note, suggestions from equal names |

- **2026-12-30, bookings** (thing `booking`): `claim.access_id` / `claim.role_id`, or noted by the office (0169) — never by a name. R3: read on
  the area of the resource. Only asked for or confirmed, at most a year back. No marker for what is hidden.
- **The service** (`backend/Api/Areas/Where.cs`): `GET /workspace/where/seat/{id}` and `/workspace/where/role/{id}`,
  one id per call, answer `{items: [{thing, id, areaId, moduleId, kind, capability, origin, at, revoked, locked}]}`,
  `thing` ∈ seat, member, entry, chat, learn. R2: rows are matched on the id itself, never through `role_edge` or
  `access_holder`. R3: `Area.MayAsync` read, `Form.MayOfficeOfAsync` (new beside `Form.Where.cs`), `Chat.ReadsAsync`
  (new, `Chat.Where.cs`). R4: live certificates, sent messages, not withdrawn or hidden entries, `key_for_area` set,
  no flags/counts batches, a chat the caller put away is left out. R5: a locked marker has no id and no place, one per
  kind, only for entries (form area read, office not) and Cogita (answers in an area the caller does not read), and
  only when the answer already shows something. R6: an unknown id answers `{items: []}` like an id with nothing
  visible.
- **The office rows** now carry `roleId` (`Forms/Form.Office.cs`): the person who sent the entry with an account. An
  older service does not send it, and the office name then opens only the seat.
- **The `seat-learn` office view** (`pages/parts/cogitaViews.tsx`, `SeatLearnOffice`): on a person's page in the
  office, how much that seat knows in the base, read like the teacher's Postępy (the module's answer area, the
  person's mini areas, the form's areas; the first with batches of that seat counts). Without readable answers:
  "nothing yet" or "not open to you".
- **Tests:** `WhereChecks` (R1–R7 for seat and role on LocalDB, 20 checks); `app-people-check` (refs, registry order
  and doubles, none/locked/shown/failed, the where answer, the pure part of every section, the sheet's back step, and
  that no section names a concrete group).

**Decided while building (DOC/CODE against §9 and §10.1):**
- The muted line has no number ("Something is here — not open to you"), not "1 more entry": R5 allows no counts.
- Header icons are three (account, personal link, access link). Class code and chat link are not kinds of their own:
  they are seats or links, and "how they came in" says which.
- The where-calls answer accounts only. R1 also allowed link callers; nothing in Phase 1 opens the window without an
  account.
- "Next meeting" comes from the tasks and chosen appointments of the person's entries, not from the calendar: the
  people pinned to an appointment are a list inside it, so finding them would mean opening every calendar the viewer
  reads. A where item for pinned appointments can come later.
- No markers for places: a chat or a group the caller does not read does not appear at all.
- The sections do not say who else can see them (the `Zone` line of §9); the window shows only what the viewer
  opens, so the line would always say "you".

**Production order.** No migration. Each step waits for the owner.

| # | Step | Then try by hand |
|---|---|---|
| 1 | Publish the service | `GET /workspace/where/role/<own person id>` answers in the browser's network tab; old sites are unaffected |
| 2 | Publish the site | see the hand checks of Part 2 |

A new site against the old service: the window opens, the sections find nothing (the where-call fails quietly) and
the office name opens only the seat. Way back: the previous site; the two GETs are read-only.

### 17.3 The group window

- **Opens** from every group name in the person window (`people/groupsSection.tsx`), from the parent trail in its own
  header and from sub-groups; the same sheet, the same ◀. `people/personStore.ts` holds person, group and settings on
  one back stack.
- **Head** (`people/GroupHead.tsx`): the parent trail (each opens its group), the name, what the viewer may do here
  ("you read / write / lead", "you let people in"), who leads it, a link to the area's own page, and the gear (§17.5).
- **Sections** (`people/sections.ts`, `GROUP_ORDER`), registered like the person sections:

| # | Section | File | From |
|---|---|---|---|
| 10 | People | `people/groupPeopleSection.tsx` | members (`GET /workspace/area/{id}/members`, readers), personal links (`loadSeats`), people by session link |
| 20 | Sub-groups | `people/subgroupsSection.tsx` | direct children the viewer reads, personal areas left out |
| 30 | Things | `people/thingsSection.tsx` + `people/things.ts` | a second registry: each module gives its things of the group |
| 40 | History | `people/historySection.tsx` | `GET /workspace/area/{id}/history`, only for who leads |

- **Things registry** (`people/things.ts`, `registerGroupThings`, `THING_ORDER`): `chat/groupThings.ts`
  (conversations of the group, titled as in the chat list), `calendar/groupThings.ts` (next meetings in 30 days, at most
  three; the group's calendars), `forms/groupThings.ts` (its forms → the office), `cogita/groupThings.ts` (its
  libraries, bases and works). A module that has nothing gives nothing; the window knows none of them. Since 2026-12-29 a
  source is asked for a caller (account, access link, seat; `groupspace/caller.ts`), and the entrance of a group shows them too.
- **Persons behind a role** (decision 3, §13.3): a member that is a role, not a person, shows as "a role". If the
  viewer leads that role (`mayAct`), the line folds open and asks Phase 0's signed `GET /workspace/roles/{id}/holders`
  (act `list`) — no new endpoint. Everyone else sees the role only. A holder by access link shows as "link 'label',
  N joined", never as a list of people.
- **Joining says it** (§13.3): the screen of an invitation (`#/dolacz/…`, `links/JoinLink.tsx`) now says, above
  "Join": "Those who lead this group will see that you belong to it."
- **People by session link** (§14.6): `GET /workspace/cogita/sessions` now gives `linkPeople` per open session: how many people
  without a membership were seen in the room by its link within the last 30 seconds (`LiveRoom.ByLink`, from the
  heartbeats the room already has). The group window says "N people by link, until 18:40" (or "open by link until
  18:40" when an older service sends no number), never names them, and never counts them as members. Closed
  sessions and sessions past their link end are not shown.
- **History** (`backend/Api/Areas/Area.History.cs`): who came (first certificate) and who left (last one revoked or
  expired, none live), plus the signed changes (§15) on the group's roles and on the group itself (`thing_kind`
  `area`, which Phase 3's rename and rollover will write as `area-rename`). The subject of a change (for example whom a
  role was given to) never goes out; roles that were never members of the group are not read. At most 300 changes,
  newest first. A reader gets 403 `history-leaders` and sees the muted line; a stranger gets the same 404 as an unknown
  id. `before` says that the group is older than the first record: the window then ends with "before the record
  began".
- **Tests:** `GroupChecks` (by-link counting; history for leader, reader, stranger, no account; joined/left; changes
  on roles and on the area; nothing unrelated; the subject not leaked; order), `app-people-check` (section and thing
  order, member lines, link lines, history items, act words, sub-groups, the gear's back step).

**Decided while building (DOC/CODE against §9):**
- "People by link" is counted from live heartbeats, per instance of the service: a second instance behind a load
  balancer would count only its own room. Today there is one instance.
- Joined/left come from certificates, which exist from the start; changes only since 0148/0150. A group older than the
  record therefore shows its comings and goings, but its earlier acts say "before the record began".
- The history does not show seats (personal links) coming and going; their dates are in the office. It can be added
  as one more source of the same endpoint.
- Sub-groups are the direct children only; deeper ones open from there.

### 17.4 Private "same person" notes (decision 1, §13.1)

- **Where they lie:** one sealed document (`area_setup`, kind `people-notes`) in the maker's own personal area ("Tylko
  ja", `personal_role_id`), under that area's epoch key. Nobody else can be let into a personal area
  (`Area.Members.cs`), so neither of the two persons, nor anyone who leads a group they share, can open it. The service
  sees only that a document got a new version; it keeps 20 earlier versions like every setup. The personal area is
  made on the first save if it does not exist yet (`ensurePrivateArea`, as the calendar does).
- **What it holds** (`people/notesDoc.ts`, pure): pairs of entries (`person:` / `seat:` / `link:` + id, stored in a
  fixed order) with "same" or "not the same" and the date; one note per person (at most 2000 characters). Undo removes
  the pair: a "not the same" may then be suggested again. Nothing is merged on the service: the entries stay separate,
  the document only says which ones this browser shows together.
- **In the person window** (`people/notesSection.tsx`, section 80, always shown to the viewer): the entries joined by
  "same" (also over a third one, `connectedRefs`) are opened together — the header lists them, marking those added by
  the viewer "connected by you", and every section reads all of them. Below: the connections with Undo, the
  suggestions with "Same" / "Not the same", the folded list of "not the same" with Undo, the note, and the line "only
  you see these notes". Notes that lay on two entries before they were joined are shown together and saved as one.
- **Suggestions:** entries with an equal name (case and spaces ignored, letters not: "Michał" ≠ "Michal") among the
  members and personal links of the groups the person stands in, at most six groups, only what this browser can open
  (`membersNow`, `namesFor`, `loadSeats`). Already joined or already decided pairs are not suggested again. The service
  never learns the names or the pairs.
- **Saving** (`people/notes.ts`): always on the newest version; a second tab that saved in between gives 409 and the
  change is applied once more on its version. A document that does not open (another key, another kind) is never
  overwritten.
- **Tests:** `app-people-check` (order of a pair, replace, undo, no pair with itself, connected over a third entry,
  pairs within, notes trimmed/cut/removed, two notes shown and saved as one, the JSON round trip, a document of another
  kind is no notes, equal names, suggestions), `GroupChecks` (the owner saves, a stale version gets 409, nobody else
  writes or reads there — also not the people of a group the owner leads).

**Decided while building (DOC/CODE against §13.1):**
- The plan has a note per pair. The note is per person instead (one text for all the entries shown together), because
  a leader writes about a person, not about a pair of entries. The pair keeps a `note` field; nothing fills it yet.
- "Not the same" stays until Undo; after Undo it may be suggested again.
- `area_setup` holds one document per area; communities use it for their roots and units (kinds `community`, `root`,
  `unit`). A personal area is never a community (the communities list skips it), so the notes take its slot. If a
  personal area ever needs a second document, the notes move into a sub-key of one document; no data move is needed
  today.
- The Phase 0 count script (`Sql/diagnostics/p0-counts.sql`, sections 4, 4b and 10) treated every setup without a
  setup above it as a community root. It now leaves personal areas out, so a notes document is not reported as "root,
  no kept version". Read-only script, no migration.
- Suggestions look only into groups the person is in (where answer), not into every group the viewer reads: that keeps
  the window to a few calls, and an equal name somewhere unrelated is rarely the same person.

### 17.5 Settings → Access and keys

- **Behind the gear** of the group window head (`people/GroupSettings.tsx`), its own page in the same sheet, ◀ back to
  the group. The daily sections (people, things, history) never show keys.
- **What it shows:** what the viewer may do; how many key epochs this browser holds of how many; published epochs;
  what the public and the personal links see (the same words as the area page's Access tab); "who may do what": for
  whoever leads the group the table of §25, for others every member with its rights and the latest end of its
  certificates.
- **Where it is changed:** links to the area page's tabs Access (links, public level, keys), People, Settings (data
  controller, AI access, deletion) and the JSON/profile tab. In the sheet itself only the level of a role is changed
  (§25): one place per setting, otherwise two would drift apart.
- **Tests:** `app-people-check` (the gear opens settings on the back stack, ◀ goes back to the group).

**Decided while building (DOC/CODE against §9):** the gear is shown to every viewer of the group; what follows is only
what the area list already tells that viewer (`/workspace/areas`), so a reader sees their own level and the public
words, not more. The member list shows what `members` gives readers today (§17.3).

### 17.6 Production order of the whole of Phase 1

Parts 2–5 need no migration. Nothing existing is moved: the notes are new documents in personal areas, the rest only
reads. One publish of the service and one of the site carry all five parts. Each step waits for the owner.

| # | Step | Then try by hand |
|---|---|---|
| 1 | `migrate --dry-run`, then `migrate` (expect "OK 0150_signed_changes.sql", Part 1) | nothing else |
| 2 | Publish the service (Part 1, and the where calls, the history, `linkPeople`, `roleId` in the office) | the check of §17.1 step 2; `GET /workspace/area/<id>/history` as a leader in the network tab |
| 3 | Publish the site | the hand checks of Parts 1–5 |

A new site against an older service: the group window opens; the history section is left out (the endpoint is not
there); people by link show without a number ("open by link until …"). Way back: the previous site and service; the
notes documents stay in the personal areas and are read again by the next site.

## 18. After Phase 1: files of pages, the group window everywhere (2026-12-25)

- **Files of a sealed page** are sealed with the page (0155, ARCHITECTURE.md "Sealed pages"): the browser seals each
  file under its own key and that key under the page key; the service keeps only the sealed file, and the page opens
  it for every reader, by account or by link. Sealing a page seals its files beside the open copies, renewing the key
  rewraps them, opening the page opens them first. Pages sealed before 0155 say in their settings how many files
  lie open, with "Encrypt them" (sealed beside, fetched back, compared) and, once that is done, "Delete the open
  copies" (asks first). Code: `pages/pageFileSeal.ts`, `pages/openedFiles.ts`, `Pages/PageImage.cs`; checks
  `PageFileSealChecks` (service, LocalDB) and `app-seal-check` (browser).
- **The group window opens from the area itself**: a button in the head of the area page, one per row of the area
  list, one per unit of a community (`people/GroupButton.tsx`). Not for a personal area and not for a direct chat.
- **Direct chats are not groups**: the person window's "Groups" leaves out areas whose chat is `direct` and personal
  areas (`notGroups` in `people/groupsSection.tsx`).
- **The old note field of a person is read-only**: what stands in it is shown, nothing new is written there. Notes
  get their own place later (decision 7 keeps register and contact notes where they are).
- **A personal area takes nobody in, on any path**: membership, holding the owner's person role through another role
  (refused since 2026-12-25 in `AddHolderAsync`), links and their redemption, the public level, parent and child, and
  the mini areas of a form. `ReachesPersonalAsync` (Areas/Area.Create.cs) walks the role graph; `RoleActChecks`
  proves each path.

## 19. Joints for the other parts (2026-12-25)

- **The address** (`core/address.ts`): one written form for everything one thing can point at —
  `target [ "#" place ]`, the target an entry id, `@name`, `@@handle:@name` or `person: seat: link: contact: area:
  event: household:` followed by an id. `readAddress` / `writeAddress` read and write it, `sameTarget` compares
  without the place, `addressOfPerson` / `personOfAddress` go between a person ref and its address. People are
  addressed only by id; a name after `person:` is no address. The place is text (at most 200 characters, no "#", no
  line break); the module that owns the target reads it. Nothing stored is rewritten into this form.
- **"Own keys"** (`core/ownKeys.ts` `hasOwnKeys`, `Identity/OwnKeys.cs` `HasOwnKeysAsync`): both tell whether the
  account signs in with keys of its own (0154); the browser offers nothing the service would refuse.
- **The order of the person window**: who · last contact · my notes and connections · contact · groups ·
  appointments · form entries · tasks · conversations · learning · how they came in · the same person
  (`PERSON_ORDER`). `who` and `mine` are places another part fills (`registerPersonPlace`); they are private: opened
  from a class, a live session or a presentation (`hint.from`), they stay folded until tapped.
- **Last contact** (`people/traces.ts`, `people/lastContactSection.tsx`): every part registers one source,
  `registerTraces({ id, load(refs) })`, answering lines `{ at, what, open }` and the stores it could not look at. The
  window asks every source with all entries of the person (the "same person" ones included), shows the five newest
  lines, and says quietly when a source could not answer. Without any source the section stays away; with sources
  but no line it says so (§20).
- **The old notes move out**: `oldNoteTexts()` lists them, `clearOldNoteText(ref, text)` removes one once it was taken
  over — only if it still says the same; "the same person" stays as it is.
- Checks: `app-people-check` (section 8), `OwnKeysChecks`.

## 20. The man from the text message (2026-12-25)

A name in a text message, an address book entry, a register household, a Mass or a reservation opens the person
window. The window then gathers what this browser can open about him, and says what it did not look at.

- **More kinds of entries.** A person ref may now also be `contact:<id>` (the own address book) or
  `household:<id>#<person>` (one person inside a sealed register household). Both live only in the browser:
  `onService(ref)` is true only for person, seat and link, so the service's where-calls never see them
  (`people/refs.ts`, `people/where.ts`).
- **Household people have ids.** Each person in a household document gets an id the next time the household is saved
  (`withPersonIds` in `registry/postal.ts`). An id stays once given. People imported anew from a register JSON get
  new ids. `GET /workspace/household/{id}` (`Registry/Postal.cs`) returns one sealed household to a reader of its
  area (404 for everyone else), so the window can open it alone. In the Kartoteka, a saved person has an "Open" link.
- **Contact** (section `contact`): the name, family or organisation, numbers, e-mail, birth date and notes from the
  address book or from the register ("from the register").
- **Last contact** now has five sources:
  - `sms`: the last message of every archived conversation with one of his numbers, read from the sealed overview
    (`ArchivedConversation.last`, `lastBody`), so no message is opened (`phone/personTraces.ts`);
  - `chat`: shared conversations;
  - `forms`: form entries;
  - `calendar`: past appointments;
  - `texts`: Scriptorium texts that point at him (`library/pointsAt.ts`), with "open them too" for stores not yet
    opened.
  Calls are not known. The section shows a "none" line, and one line naming what was not looked at, with a button
  when a source can open it (the common line of joint 3, `ui/Missing.tsx`).
- **Whom an appointment names** (0153): a sealed field `people` on appointments (`calendar_field`), a JSON list of
  `{ ref, name }` sealed like the notes, so the same readers read it (`calendar/namedPeople.ts`). It is chosen in
  the editor under "More → People" from the address book, the members of the calendar's group and its register
  (`calendar/NamedPicker.tsx`), and shown in the appointment's details. When an appointment is edited, the server
  keeps the stored field unless a new one is sent, `dropPeople` is sent, or the appointment moves to another area.
  So a tab from before keeps the names. `calendar_presence` stays for those who must be there and are told.
- **Appointments** (section `appointments`): the next three and the last three that name or pin him, a year back
  and half a year ahead. They come from the own calendars and from those of groups the viewer leads. Only
  appointments that carry the field (or pin a person) are opened. The other calendars are named, with "look there
  too" (`calendar/personSection.tsx`).
- **"The same person?"** offers entries with the same number first, then those with the same name. It looks only
  among what this browser opens: the address book, the registers of the viewer's areas, and the entries of up to 40
  forms where the viewer is an office (`people/knownPeople.ts`). The service is never asked by name or number. A
  form list that takes more than ten seconds is named as not looked at.
- **The notes document changes its kind** to `people-notes-2` on its first save. Both kinds are read. A tab from
  before reads no notes under the new kind and writes none. The way back: an older site reads the document again
  once its kind is set back to `people-notes` (same shape); nothing else changed in it.
- **Where names open the window:** the head of a text-message conversation (when the other one is a contact; an
  unknown number still offers "add a contact"), the title of a contact, a person in a register household, the
  people at a Mass, and the holders of reservations (seat and person role together).
- Checks: `app-people-check` (section 9, with a made-up story from the message to the form entry),
  `CalendarPeopleChecks` (the field on save and edit, and the household call).

## 21. A group from a template (2026-12-25)

"New group": choose a kind (a class, a confirmation year, a group that meets every week, a choir, one saved on this
device, or one from a file), type the name, say what it belongs under. Everything that carries rights is made in one
step; what carries none follows.

- **One format.** A template is a `recreatio/community` document ([COMMUNITIES.md](COMMUNITIES.md)) with positions,
  one blueprint and one unit that comes from it (`"from"`). New in the format: `words` (names in en/de/pl) on
  positions and blueprints, `learns` and `link: { days }` on positions, `things`, `under` and `rename` on
  blueprints. `things`: `"chat"`, `"channel"`, `"calendar"`, `{ "form", "words", "feeds": "<position>" }`,
  `{ "base", "words" }`. `rename` is stored; nothing applies it yet.
- **The starting templates are data** (`groups/blueprints/*.json`, read with `import.meta.glob`). No code names one
  of them; `app-group-blueprints-check` makes sure.
- **Circles** (2026-12-25, order „Circles"): a blueprint may carry `circles` — the collections that belong together, with
  words in en/de/pl, `kind`, `reads` ("everyone" or positions), `writes` and `belongsTo` (read by
  `library/blueprintCircles.ts`; LIBRARY.md "Groups, help and the AI copy"; example
  `templates/communities/group-four-circles.json`). They are stored with the template; making them is not part of the
  creation yet.
- **One request** (`groups/groupCreate.ts`, `POST /workspace/groups`, `Areas/Groups.cs`). The browser computes
  every piece with the usual builders: the area with its admin certificate, the kind (only when the template names
  one), one role per position (kind `group`, held and led by the creating person) with its grant and certificate at
  the level of its rights, the name of each role in the area, one link per position with `link` (the link of a
  `lead` position leads its role), chat and channel, the calendar, and the group's document. The builders take a
  `send` (`core/send.ts`) and put their piece in a basket instead of sending it. The service checks every piece
  first and writes all of them in one transaction, or nothing. A creation broken off in the browser has sent nothing.
  The service takes the ids the browser chose (calendar and chat too) and refuses a piece that does not belong to the
  new group (a role from outside, a calendar in another area, a grant not in epoch 1).
- **A chat waits for a data controller.** The service accepts an area chat or a channel only where someone is
  responsible for personal data (0129, `Controllers.OfAreaAsync`). `mayTalk(parent)` asks first; without one, chat
  and channel are left out of the request ("waits until someone is responsible for personal data here" in the window)
  and the group says they are missing. Once a controller is named, the same button starts them.
- **What follows** (`completeGroup`): the import keys of the roles (`role:<position>`, so a kind's own tools find
  them), each form (`createModule`, and `members/role` when it `feeds` a position), each knowledge base
  (`createLibrary`), and a chat or channel that waited. Each is noted in the group's document as soon as it exists. What is missing is shown in the
  group window ("From the template"), and one button adds it.
- **The group's document** (`StoredGroup`, kind `group` in `app.area_setup`, sealed under the epoch key like a
  unit's view): the template without people, position → role, position → link, the position that learns, and what of
  the things exists. A community import refuses an area that holds it.
- **Joint 10** (`groups/learningRole.ts`): `learningRoleOf(areaId)` answers the role that learns, or `null` for a
  group from before (Cogita then keeps what it did) or when the document does not open. A link holder gets the answer
  too.
- **Who does what** (`people/GroupRoles.tsx`, from the group window's head): the roles of the group and the people in
  them, nothing else. In the template's order and words; a role added later after them. Only whoever leads a role
  sees who is in it and may act (§14): "Leads from now on" (for a holder this browser reaches: dropped and added again
  with the signing key), "Take this role away" (`drop-holder`), "Add to this role" (a link for one person, 30 days).
- **"Save as a template"** (`groups/SaveBlueprint.tsx`, leaders only): the roles with their rights, what the group
  has (chat, channel, calendar; a template's form and base), its kind and settings, no people and no names of people.
  A role from the template keeps its words, `learns` and link; any other gets `lead`/`member`/`participant` from
  admin/write/read. It is kept on this device (`localStorage`, `rc.groups.blueprints.v1`, at most 24) and can be
  downloaded as a file.
- **Nothing is converted.** Groups, classes, courses and communities that exist stay as they are; their old kind tools
  keep working.
- **Where it is reached:** "New group" under "Empty group" on the page "Groups" and, for whoever leads a group,
  "New group inside" in its window's head, next to "Who does what" and "Save as a template".
- Checks: `app-group-blueprints-check` (four files, a made-up kind with three roles from JSON, the request with real
  keys, nothing sent when interrupted, a chat that waits, saved again, who does what), `GroupCreateChecks` (the
  service: all rows, one bad piece leaves nothing, 401/403). Rehearsed once end to end on a private LocalDB copy: the
  real frontend code against the real service (a made-up kind from a JSON file, under a parent with a data controller
  and on its own; joint 10; the three acts of "who does what"; saved again; a refused request leaves no area).

## 22. Who reads this, "Osoby", the menu and the search (package 6, 2026-12-25)

In daily work the words area, key and certificate no longer appear. Each thing says who reads it, and three taps show
why somebody sees it or does not.

- **Who reads this** (joint 7, `people/whoReads.ts`, the box `people/WhoReadsBox.tsx`). One line under the thing:
  "Only you", "Everyone", "The 14 people of the choir, because it lies in this group", or the same with the roles that
  read along. "Why?" opens the chain: public, then each person by level, then each role with its holders, then the
  personal links, each with since when and given by whom. Holders show only for roles this account leads (§14). Dates
  and the giver show only for whoever leads the group, because only the leader receives the history. "Can she read
  this?" searches the people of "Osoby" and the named members. It answers yes (public, member, role, link), "only
  her own entry", "as soon as it lies open", "maybe, if she holds one of these roles" (when the holders are hidden
  from this account), or no, and names what is missing: the account, an invitation into the group, or one of its
  roles. `certify` alone is no reader.
  - **Where the line stands:** the head of the group window, the group page (not for a private group or a direct
    chat), an appointment's details, the settings of a form, the editor of a page that needs access (one line per
    bound group), the settings of a conversation (not a conversation of two), and the Library's "who reads"
    (`audienceWords` now calls `whoReadsNow`, and the old words stay until the answer is there).
  - **A conversation with one person from a form** lies with all the others of that form in one group. Its settings
    name that person ("People with a link") and add nobody: whoever were added there would join the group and read
    every such conversation. The settings say so and lead to the group.
  - **Every person of a conversation opens the window:** the members and the people with a link in its settings, and
    the name in the head of a conversation with one person (the person from a form, or the other one of two;
    `ChatHeader` takes `person`). The window lies above whatever opened it: dialog and window are layers of the same
    height, so the last one opened lies on top (the window moves itself up when a name in a later dialog opens another
    person), and Esc closes only the top layer. The window listens on the body, before the dialogs, which listen on the
    document. When it closes, the focus goes back to the name.
  - **Adding someone to a conversation** (the picker of every conversation): first the people one knows from other
    conversations, then a search over „Osoby" (persons only; the person's card is fetched when tapped), and the chat
    code folded away under "Someone not in the list".
  - **Asked once.** `whoReads(areaId)` is cached for three minutes, `whoReadsNow(areaId)` gives what is known in this
    tab, and `forgetWhoReads()` clears it. It asks only what this browser gets anyway: the members (any reader), the
    names it can open, the live links (`loadSeatRows`), the history (leaders), and the holders (roles it leads).
  - **Service:** the "joined" items of `GET /workspace/area/{id}/history` carry `byRoleId`, the role that issued the
    first membership (`Areas/Area.History.cs`).
- **"Osoby"** (`people/peopleList.ts`, `people/PeopleView.tsx`, address `#/app/people`, `#/app/people/<entry>` opens
  that person's window). One row per person, built from four sources:
  - the own address book;
  - the named person members of groups this account leads or writes in (not private groups, not direct chats, not
    itself);
  - the personal links of groups it leads;
  - the holders of roles it leads.
  - **Joined once.** Entries the "same person" notes join stand once, with a group's name before a contact's.
    "Different" stays apart.
  - **The limits.** It never shows more than the lists it comes from (DECISIONS 12). At most 80 names are opened, four
    at a time, and the ones that did not open are named. The register keeps its own place; a link leads there.
  - **The sealed copy.** The list is kept on the device as soon as it was made (`keepText('people:v1')`, the device key
    and the account key) and shown first next time, then replaced by the fresh one.
  - **Notes lines** (Cogita's notes about people). `registerPersonLines(load)` lets whoever keeps notes give each row
    its one line and the words its search also finds. Until somebody registers, rows have no line.
- **The search** (joint 8, `shell/searchSources.ts`). `registerSearch({ id, order, load(query) })`; Ctrl K asks every
  source 180 ms after the last key, each with its own 2.5 s limit, and leaves out a slow or failing one. Two sources
  are registered (`shell/searchSourcesAll.ts`, loaded on the first search):
  - **people** (`people/peopleSearch.ts`, order 10): the rows of "Osoby", at most 12, opening the window through
    "Osoby";
  - **appointments** (`calendar/calendarSearch.ts`, order 20): each appointment once, at its next time, else its last,
    a month back and half a year ahead, never a cancelled one.

  The notes are never a source.
- **The menu** (`shell/WorkspaceFrame.tsx`, `shell/PhoneBar.tsx`, `shell/navHas.ts`):
  - **The day:** Home, Calendar, Chat; Text messages and Lamps where the phone is; Cases when there are any.
  - **People:** "Osoby", "Groups" (the list of areas, renamed) and the address book on the phone. "Groups" replaces
    Areas, Communities and Roles. Their old addresses still open and light up "Groups", and the Groups page leads on
    to Communities and Roles.
  - **The parish block** shows only what this account has: Masses (a service calendar that is not archived),
    Bookings (something to book or a booking that waits), Register (a group it reads holds a register;
    `GET /workspace/registers`, `Registry/Postal.Registers.cs`), Forms (a form or new entries) and Pages (a page it
    leads or works on). It takes its name from what is in it:
    - "Parish" with Masses or a register;
    - "Office" with three or more other entries;
    - "Forms and Pages" (two by name) with two;
    - no heading with one.
  - **Work:** Library, Knowledge, Learning and Scriptorium (basic accounts: Knowledge and Learning).
  - **Settings:** Modules and Addresses; Roles moved to Groups.
  - **Kept on the device.** The answers are kept as copies (`resources`, `registers` added to `KEPT`), so the menu
    stands offline too.
- **Words.** Every daily text was reread in en/de/pl: area → group, key → access, epoch → (said as what it does).
  Form folders are now "folders", because "group" means a group of people. Left as they are: the technical screens
  (a group's settings tab: kind, keys, epoch; the data controller's legal texts; the access tab's open/close warnings;
  the intake migration panel; JSON formats and import plans; account security). The service's own error texts are
  Polish only and some still say "obszar".
- Checks: `app-who-reads-check` (the line, the chain, "can she read this?", the facts, "Osoby", Ctrl K, the menu, and
  that 371 texts of the menu, the search, "Osoby" and "who reads" say neither area, key nor certificate), `GroupChecks`
  (the history's giver, `/workspace/registers`: a leader, a reader, a stranger, a deleted register, 401).

## 23. A group and a person as whole pages (2026-12-26)

"Osoby" starts with the groups; each opens as a page of its own, and each person in it as one page with everything.
No migration and no change in the service: all of it is read through the calls the forms office already uses.

- **What a group is here** (`people/peopleGroups.ts`, pure): a form folder with its main forms, a main form without
  a folder, or an area with members or personal links. Sub-forms are never a group; they belong to their main form.
- **The order.** Opened last first, then by name. The time of opening is sealed account state
  (`people:groups:opened`), so it is the same on every device.
- **A group's page** (`PeopleGroup.tsx`, `#/workspace/people/group/<key>`): how far people are (all, to do, overdue,
  complete, unread, each with its number), a search in all answers including the sub-forms, one step or sub-form, and
  another form filled in or not. As a list or as a table with one column per step. The filter stands in the address.
- **A person's page** (`PersonPage.tsx`, `…/group/<key>/<entry>` and `…/person/<entries>`): each form entry with
  steps, answers, sub-forms, link and actions in the office's own panel (`EntryDeskPanel`), then the entries in the
  other main forms, then the remaining sections of the person window. ◀ ▶ walk through the filtered list. The person
  window leads here ("Everything on one page").
- **Same person in two forms:** the same link or account, an own "same person" note, or the same full name together
  with the same phone number. A match by name and number is said on the entry; nothing is connected or stored by it.
- Check: `app-people-group-check`.

## 24. No new conversation with a person (2026-12-30, migration 0170)

Point 12 of [recreatio/AGES-AND-PROTECTION.md](recreatio/AGES-AND-PROTECTION.md), as built. Whoever deletes a conversation
between two people can also say that they do not want a new one. The service holds the rule; the interface only offers it.

- **Between accounts.** A rule (`app.contact_rule`) stands between two accounts, or between an account and a personal link
  that no account holds yet; when the link is bound, the rule follows to the account. Which roles, persons and links belong
  to somebody is looked up at each check. The table has room for a rule made by somebody with only a personal link; nothing
  writes one yet.
- **An office is not a person.** A role that several accounts hold is never refused because of one of them, and nobody is
  reached through it: neither its links from a member, nor its members from a link. When only the two hold a role, it leads
  to the other one. A *person* that several accounts hold stays one person; that another account comes to hold it changes
  nothing.
- **One link in several hands.** Two parents often use one personal link. A rule made against them stands against the link
  and meets both, also with their accounts. The window says so for every link, because the browser does not know how many
  hold it.
- **Every rule is its own entry.** Whoever makes a rule gets a row with their own label, also when another one already means
  the same person; the answer is always the same. Lifting ends this entry only. A rule against a link of two that goes with
  its group becomes two rows, shown and lifted as one.
- **One place.** `backend/Api/Chat/ContactRules.cs`; every way asks there, inside the writing transaction: a new
  conversation of two or of a group, adding somebody to a conversation or a group, invitations, redeeming a link, "Write to
  us", groups made one by one or in batches (only this person is left out), messages, attachments, reactions, edits, topics,
  scheduled messages (they become "failed"), and the group a conversation of two lives in, with its library, voices and
  notes about questions. For an invitation the person counts who signed for this very link.
- **Both directions.** Whoever made the rule reads why it does not work, with the way to the list (409, code
  `contact-rule`). The other person always gets the same answer, "The message could not be delivered" (409, code
  `undelivered`), after the checks of rights and signature. Presence of an existing conversation then looks like being away.
- **What goes on.** Groups both are in and their conversations; what a leader writes to the whole group; renewing members.
  A conversation of a personal link with a group that several leaders read is only hidden from the leader who made the rule;
  it is refused when that leader is its only reader, or when the person of the link made the rule against the one who writes.
- **Where it is offered** (`frontend/src/app/chat/contactRules.ts`, `ContactRuleParts.tsx`): the menu of a conversation with
  one person, a choice that is not ticked in the delete window (deleting and the rule are one request), the window and the page
  of a person (not in front of a class). All rules are in Account → "No new conversations" (`account/RulesPage.tsx`); each can
  be lifted there, which deletes this entry. The name in the list is sealed for its owner (`contact_rule`).
- **Before 0170** `GET /workspace/contact-rules` answers `ready: false` and nothing of it is shown. Deleting an account, a
  group or a link deletes its rules.
- **Reporting a person** stands beside it: [REPORTS.md](REPORTS.md), "A person".
- Checks: `ContactRuleChecks` (`CHECKS_ONLY=contact`), `app-contact-rules-check`.

## 25. What a role may do in a group (2026-12-30, [GROUP-RULES.md](recreatio/GROUP-RULES.md))

Whoever only takes part reads and talks. Whoever leads or helps to lead adds and changes.

- **Talking as oneself** (`Chat/Chat.Speakers.cs`, `SpeakingHereAsync`). In the conversation of a described group (0170,
  `Entry.DescribedAsync`) a person may write who can read there, under their own name and key, without a certificate to
  write. Only a person the account itself holds, only through a way that still holds, and never in a conversation where
  only some may write (`ChatRules.PersonsSpeak`). Sending, changing, bringing back and sending later ask the same
  function; what waits to be sent (`ChatDelivery.cs`) is asked again at its time, so whoever left says nothing any more.
  Everywhere else it is as before. The message is signed by the person, so an app from before reads and checks it.
- **The templates** `weekly-group` and `choir` give members and singers `participant` (read) instead of `member`.
- **The table** (`people/RightsTable.tsx`, rules in `people/rights.ts`) behind the gear of a group, for whoever leads it: each
  role and each single person, in the group and in its protected parts, in plain words; how many people hold it, how many
  open links lead to it, how many personal links have it. The service counts (`GET /workspace/area/{id}/rights`,
  `Areas/Area.Level.cs`).
- **Another level** (`POST /workspace/area/{id}/level`): the old certificates go and the new one comes in one transaction
  behind the lock of the group; the keys stay, so there is no moment without access. Only with `admin`, also for
  `certify`. Refused by name: `last` (nobody with an account would lead), `part` (the part of the administrators),
  `outside` (a role that is not in the group: letting in is another act), `elsewhere`. A renewal that was on its way meanwhile
  brings nothing back (`Area.Renew.cs`).
- **Nothing changes by itself.** Groups from before keep their rights. The table marks what is more than in a new group,
  and one press per role changes it. The page "Groups" lists the own groups with such roles (`people/WideGroups.tsx`,
  `GET /workspace/areas/wide`); `Sql/diagnostics/group-rights.sql` lists them for the operator, read-only.
- A service from before does not know the table: the list from before stands there.
- Checks: `GroupRightsChecks` (Api.Tests), `app-group-rights-check`.
