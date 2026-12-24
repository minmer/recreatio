# People & Groups — answer to the common goal

This is the answer of the **People & Groups** session to `COMMON-GOAL.md`, section 9. It explains each point in
full, so that it can be read without knowing my other documents.

It was checked on 24 December 2026 at commit `06f91a85`. The working tree also holds uncommitted work of the other
sessions (styles, world map); I did not read it.

**How to read it:**
- Section 0 explains the words.
- Sections 1–11 answer the ten questions, plus the open question of section 8 of the goal.
- **Checked** means I looked at the code at that commit; the file and line are named. **Proposal** means my judgement,
  for you to decide.
- `§` numbers without a file name point into `documentation/PEOPLE-AND-GROUPS.md`, my main document.

## In short

1. **The goal fits my part well.**
   - A person is already a reference and not a table, and the person and group windows collect everything and store
     nothing.
   - Situation 1 ("the man from the SMS") needs entry points and one timeline section, not a new structure.
2. **My strongest objection.** Notes about people will be the most sensitive data the app ever holds, and they are
   planned before the gap through which the service can open everything (gap 1, sign-in).
   - Today the rented service host could open every key of every account that signs in, and nobody would notice.
   - Close gap 1 first. It is in my part, and it is about as big as Phase 0.
3. **Of the "three places for notes", only one should move.**
   - The register's notes are the parish office's shared record.
   - The contact's note belongs to the phone's address book.
   - Only the private note goes to Cogita.
4. **§5.3 promises more than a service that checks rights can keep.** What can be kept: no content, no names, no
   meaning, and only as much of the bare shape (ids, counts, times) as rights and delivery need.
5. **Rule 1 needs one more sentence:** kept once by its owner, with sealed copies for each audience. Otherwise every
   sealed hand-over looks like a double.
6. **My first step: "the man from the SMS".**
   - The person window opens from SMS, contacts, register, Masses and bookings.
   - It learns the kind `contact`.
   - It shows "last contact".
   - No migration, no data move.
7. **Two findings from the survey of readable columns (§6) should not wait for the big plan.**
   - Files on sealed pages lie unsealed on disk, and the service hands them to anyone who has the id, without checking
     the page's seal.
   - The names of knowledge bases and the lesson times of classes are written a second time, in plain text, beside
     the import keys, although they are sealed everywhere else.

---

## 0. The words used here

| Word | What it is | Where in the code |
|---|---|---|
| **Area** | The technical form of every group: a class, Oaza, a chat of its own, my private space. It has a name, a parent, and keys | `app.area`, `backend/Api/Areas/` |
| **Epoch** | One generation of an area's key (AES-256). All content of the area is sealed under its newest epoch; older epochs stay to read older content | `app.area_epoch` |
| **Role** | Who acts. Every role has two RSA-4096 key pairs: one to *wrap* (receive sealed keys) and one to *sign*. Kinds: `account` (the root of one account), `person` (a human speaking through the account), `group` (a role held by several, e.g. "Teachers of 7a"), `link` (the role behind an access link) | `app.role`, `backend/Kernel/RoleKeys.cs` |
| **Certificate** | "Role R holds right C on area A, since T", signed. Rights are `read`, `write`, `certify` (may hand on rights) and `admin` (leads). This is how the service decides what anyone may do | `app.certificate`, `Area.MayAsync` |
| **Key grant** | A sealed envelope: "the key of X, sealed for role R". Today it is RSA-OAEP to R's wrap key | `app.key_grant.sealed_blob` |
| **Account root role** | The one role of an account from which all its keys hang. Its key is *derived* from the master key | `Auth.cs` `MakePersonRole` |
| **PasswordKey** | Argon2id(password, salt), computed in the browser. Today it is the key that seals the master key | `Kernel/Password.cs` |
| **Master key** | A random 32-byte key per account; everything of the account hangs from it | `app.account.master_key_sealed` |
| **Seat** | A place for someone without an account: a form entry with a personal link, a guest who came by class QR code | `app.access` |
| **Access link** | A link that gives a role (`#/<aim>?dostep=T`). Whoever opens it holds that link role | `Roles/Roles.Invites.cs` |
| **Session link** | A short link into one live session: 2 hours by default, 15 minutes to 4 hours, never extended. Whoever comes through it is not a member | §14.6 |
| **Personal area ("Tylko ja")** | An area of one person that the service lets nobody else into | `app.area.personal_role_id`, `Area.Members.cs:385-396` |
| **Setup document** | One sealed document per area, with a version check and 20 old versions. Communities and my notes use it | `app.area_setup` |
| **Signed record** | Append-only list of changes: who (person), with which right (role), what, when, signed in the browser | `app.change`, `Kernel/ChangeRecord.cs` |
| **Person reference** | How the app points at a human: `{kind: person, seat or link, id}`. Several references can be the same human; only a private note says so | `frontend/src/app/people/refs.ts` |
| **Release** | A copy of my own data (name, phone) sealed for one group, so that its leaders can read it. I can withdraw it | `person_value`, `person_release`, `Identity/Person.cs` |
| **Section** | One part of the person or group window, registered by its module. It answers "nothing", "locked", "shown" or "failed" | `people/sections.ts`, `people/things.ts` |
| **Where-call** | `GET /workspace/where/seat/{id}` or `/role/{id}`: "where does this id appear that I may see?", under rules R1–R7 (§2 below) | `backend/Api/Areas/Where.cs` |

---

## 1. What I look after right now

### 1.1 Correction of the table at the top

The goal names for me: areas, roles, links, communities, the person and group windows, contacts, SMS, calendar, forms
and sign-in. I also look after the following, because Phase 0 and Phase 1 changed them. They should be in my row, so
that nobody takes them up by accident:

- **Chat:** rooms, messages, the signed message record (version 2, Phase 1), and deleting a direct chat for one side
  (0149).
- **The signed record** of pages, modules and menus (Phase 1, part 1).
- **Masses, bookings, the register (Kartoteka), addresses.** They are Recreatio, and the person window must open from
  them.
- **Notifications, reports ("Sprawy"), account settings, account deletion.**

**Not mine:** AI access and the MCP server (`backend/Api/Library/AiAccess.cs`, `Library/AiMcp*.cs`). They live in the
Library's code, so Library & Scriptorium keep them. A rule of mine will touch them: a base about people is never
followed by an AI access (§8, §10).

### 1.2 What is finished, half finished, not pushed

**Phase 0, "Fix now": finished and live.**
- It closed the security defects S1–S6 of §8.1:
  - Every reader of an area could open the personal links of its guests and act in their name.
  - Anyone who came by a role's link could revoke, rename or empty that role.
  - Every member of a community could read its leaders-only fields (health, diet, parents).
  - A phone number could be released under a public key.
  - Renewing a certificate brought expired members back.
- It also made every act on a role signed, and limited session links.
- Production steps 1–6 of §16.6 are done: migrations 0148 and 0149, service, site, securing the links and community
  data, and emptying the old envelopes.
- **Step 7 waits on time:** from about the end of January 2027 each area's settings list the personal links not
  renewed for 30 days, and the leader sends new ones. Nothing depends on it.

**Deleting an area together with its sub-areas:** finished, committed, deployed by you.

**Phase 1, "See and sign": finished and committed** up to `06f91a85`. Its five parts:

| Part | What it gives you |
|---|---|
| 1. Signed record | Every change of a page, module, menu or chat message says which person did it and with which role, signed. The group window's history reads it |
| 2. Person window | A tap on a name opens one window, with eight sections (§2.2) |
| 3. Group window | A tap on a group name opens its people, sub-groups, things and history; the gear leads to the access settings |
| 4. "Same person" notes | In the person window you can say "these two entries are the same person", or "not the same", with a note. Only you can read it |
| 5. Settings → Access and keys | Roles, links and keys stand behind the group window's gear, not in daily work |

**Production state of Phase 1.**
- The site build in git (`docs/`) contains it.
- The live service answers the new addresses: probed without signing in, `/workspace/area/{id}/history` and
  `/workspace/where/seat/{id}` answer 401 (exists, sign in first), where an unknown address answers 404. So the service
  is published.
- **Unknown to me: whether migration 0150 is applied on production.** Without it everything works, but the records of
  pages and chat messages stay version 1 and do not carry the person. Section 0 of
  `backend/Api/Sql/diagnostics/p0-counts.sql`, or `migrate --dry-run`, tells.

**Uncommitted work of mine:** none.

**Offered, no answer yet:** a "group window" button on the area page, in the area list and on community units. Today
the group window opens only from a person window or from inside another group window.

**Found today, not changed:** a direct chat is technically an area. So it appears in the person window under "Groups",
as "Rozmowa — prowadzi" in your screenshot. The search already leaves direct chats out (`shell/SearchPalette.tsx:92`,
`ownChat !== 'direct'`). The person window should do the same, or name it "conversation". The change is small; it
waits for your word because the brief said to change nothing else now.

**Found by the survey of readable columns, not changed** (§6.1):
- **Page files.** `GET /page-image/{id}` serves a page's file to anyone who has the id, without checking whether the
  page is sealed (`Pages/PageImage.cs:285-309`). The file lies unsealed on disk.
- **Names beside the import keys.** `area_import_key.ref_text` is plain text. Mostly it holds generic words from the
  code ("Uczniowie", a role's kind label) or public page paths, and that reveals nothing new. But two writers put real
  data there: the **name of a knowledge base** used by a course or class (`areas/KindBases.tsx:276`), and the **weekday
  and time of a class's lessons** (`areas/school.ts:423`). Both are sealed everywhere else. The import keys themselves
  (`item_key`) are words that the author of a JSON import chose.

Both are mine to fix, as small steps of their own. They wait for your word.

**Not begun:**
- Phase 2, "Acting": picker, groups of groups, "remove from group", per-seat roles.
- Phase 3, "Classes and time": one class shape, rename and rollover, groups fed from a form field.

---

## 2. How my part works

### 2.1 In ten sentences

1. Access rests on four things: **areas** (with keys in epochs), **roles** (two RSA key pairs each),
   **certificates** (a signed "role holds right on area") and **key grants** (sealed envelopes of keys).
2. The browser makes and holds the keys. The service checks signatures and rights (`Area.MayAsync`) and stores
   envelopes it cannot open, apart from the sign-in gap in §3.2.
3. Every act on a role, page, module, menu or chat message is signed in the browser by the person and by the role
   that allowed it. It is kept in the append-only `app.change`.
4. **A person is not a table.** A person is a reference `{person | seat | link, id}`. Names are sealed per area and
   opened only in the browser.
5. The person window and the group window are **shells with registries**. Each module (forms, steps, chat, calendar,
   Cogita) registers its own section, and the window keeps none of the data.
6. Each section loads on its own and answers "nothing", "locked", "shown" or "failed" within at most 20 seconds.
7. The service answers "where does this id appear" only within what the asker may read anyway (R1–R7, §2.3).
8. "Same person" and "not the same" are a sealed document in the maker's personal area.
9. Every step that touches existing data runs **new beside old**: compared row by row, with the old side kept until you
   confirm. Migrations are idempotent, carry a checksum, and are never edited once applied.
10. Nothing in the code names a concrete group. Kinds, mappings and rename patterns are the leader's sealed data.

### 2.2 What happens when you tap a name

Take the chat settings of a group, and the member "Anna" in the list.

1. The list already holds Anna's reference, for example `person:3f2a…` (her person role). The name is shown by
   `PersonName`, which makes it a button.
2. The tap opens the person window with that reference. It asks the service once per reference: "where does
   `person:3f2a…` appear that I may see?" (`GET /workspace/where/role/3f2a…`).
3. The service answers with ids, rights and dates: member of area X since 5 October, sent messages in chat Y, a form
   entry in form Z. For each kind of place the viewer cannot open, it says only "here is something" (locked), with no
   number.
4. Every registered section takes that answer and opens what it can **in the browser**, with the viewer's keys. The
   sections, in order:
   - **How they came in:** account, link, form entry, class QR code or community link, with the date.
   - **Groups:** where they are a member or have a seat, with the right and since when. Each group name opens the
     group window.
   - **Form entries** the viewer's office may read.
   - **Tasks:** the steps of those entries.
   - **Next meeting**, from those entries and steps.
   - **Conversations** the viewer shares with them.
   - **Learning** the viewer may see (Cogita).
   - **Notes:** the viewer's own private note and "same person".
5. Nothing of this is stored. Closing the window forgets it.

Only persons and accounts open the person window. A role such as "Koordynator …" stays text, because a role is not a
person (fixed on 24 December). Who stands behind a role is shown in the group window, and only to whoever leads that
role (decision 3).

### 2.3 The rules the service keeps when it answers "where" (R1–R7, `Areas/Where.cs:15-30`)

| Rule | What it says | Why |
|---|---|---|
| R1 | Only a signed-in account may ask; never a seat or a link | A link holder must not explore people |
| R2 | A role matches only rows where it *itself* is the subject, author, holder or sender; never "who stands behind a group role" | Otherwise the window would reveal the hidden holders of shared roles |
| R3 | Every row passes the same check as the list it comes from (reading the area, leading the form's office, reading the chat) | The window must never show more than the lists do |
| R4 | The same filters as the lists: live certificates, sent messages, visible entries | The same |
| R5 | No count of hidden places, only "here is something", once per kind | A number would already say something |
| R6 | An unknown id and an id of which nothing is visible get the same answer | Otherwise one could test whether a person exists |
| R7 | One id per call, never a list | A list would tell the service which entries someone connects in their sealed notes |

### 2.4 How the keys hang together (as it is today)

```
password                      never leaves the device
  │ Argon2id(password_salt)   in the browser
  ▼
PasswordKey ─────────────────► sent to the service at every sign-in (the gap, §3.2)
  │ opens
  ▼
master key                    random, one per account (app.account.master_key_sealed)
  │ derive(master key, root role id)
  ▼
account root role key ──► opens the root's private RSA halves
  │ opens the key grants addressed to the root
  ▼
role keys of my person roles ──► their private RSA halves
  │ open the key grants addressed to them
  ▼
keys of group roles, area epochs (AES-256)
  │ open
  ▼
content: messages, form answers, names, notes, calendars, …
```

Whoever holds the master key of an account can walk this chain to the end. That is the point of §3.2.

---

## 3. How I see the goal

### 3.1 What is right

- **The five things and the connections between them describe what my part already does.** A person is referenced,
  never copied, and the window computes, never keeps (your rule 2). Building on it costs little.
- **Situation 1 is mostly entry points and one timeline.**
  - The person window exists. What is missing: it does not open from an SMS, it does not know a contact, and it has no
    "last contact" section.
  - Those are three additions to an existing structure (§9).
- **"The backbone stays in the background"** is exactly what Phase 1 did: daily work shows people and groups; roles,
  links and keys are behind the gear.
- **Rules 3 and 4 together are right**, and there is proof in the code. The community compiler
  (`frontend/src/app/communities/communityCompile.ts`) already turns positions written as data into roles and
  certificates. So a blueprint as data is possible, without building a construction kit.

### 3.2 My strongest objection: no more private data before gap 1 is closed

**What happens at sign-in today** (checked: `backend/Api/Identity/Auth.cs:209-273`,
`backend/Kernel/Password.cs:131-150`).

1. The browser computes PasswordKey = Argon2id(password, password_salt).
2. It sends PasswordKey to `/auth/login`.
3. The service computes Argon2id(PasswordKey, login_salt) and compares it with `login_verifier`. If they are equal, it
   starts a session and returns `master_key_sealed`.
4. `master_key_sealed` is sealed **under PasswordKey itself** (`Crypto.Seal(passwordKey, …, masterKey)`). So at the
   moment of every sign-in the service holds the one key that opens the account's master key, and from there
   everything (§2.4).

**What happens at registration today** (`Auth.cs`, `RegisterAsync`):
- The service makes the master key (`Crypto.NewSymmetricKey()`, line 116).
- It derives the root role key, and computes the root role's two RSA-4096 pairs (`MakePersonRole`).
- So the service knew every key of every account's root at birth.

**Other places where the service sees PasswordKey:**
- Account deletion (`Identity/AccountDeletion.cs:157`), to confirm.
- "Keep me signed in" (`Identity/Keeping.cs`) is done well: the browser seals PasswordKey under a key that never leaves
  the device, and the service cannot open that envelope.
- I found **no password change** in the service or in the app.

**Who could use the gap.** Not someone with a stolen copy of the database: they find only envelopes. It is whoever
controls the running service, which is the rented host. That could be its staff, an attacker on that machine, or a
changed build of the service. They could record PasswordKeys at sign-in, quietly, for weeks. Nobody would notice,
because nothing in the data changes. The comment in `Kernel/RoleKeys.cs` ("not even the operator") is therefore not
true today. My own §8.1 lists it as S7, "outside this task", so nobody has been given it.

**Why it must come before the notes.**
- The person window does not make this worse. Someone with the master key can collect everything just as the window
  does.
- But the goal adds **new private data**: "who is this to me", dated notes, connections between people. That is the
  most sensitive thing the app will ever hold, and situation 1 promises that nobody but you can see it. Today that
  promise is true against a thief of the database, and false against the host.

**Why the fix is worth it here in particular.**
- The site is published from git (`docs/`, served at recreatio.pl) and the service runs on a rented host: two different
  places.
- When the service no longer receives anything that opens content, the host is out of the circle of trust. What is left
  to trust is the code in git and the way it is published, exactly as your §5.3 says honestly.

**What closing gap 1 means, concretely** (proposal; level A).

1. **Two keys from one password.** The browser computes PasswordKey as now (one Argon2id run, so the same cost on a
   phone), then derives from it two different keys:
   - SignInKey, which is sent to the service;
   - OpenKey, which never leaves the browser.
2. **A new verifier from SignInKey**, written beside the old one. A new master key, made in the browser and sealed
   under OpenKey, written beside the old `master_key_sealed`.
3. **A new account root role, made in the browser.** The old root's keys were computed by the service, so a new master
   key alone is not enough.
   - The browser makes new RSA pairs and seals their private halves under a key derived from the new master key.
   - It seals the grants the old root held again to the new root's wrap key. These are the role keys of my person
     roles, usually one or two per account (0040: the root holds only persons).
   - It issues the certificates again.
   - The old root stays until the comparison is equal.
4. **From then on sign-in sends only SignInKey.** Registration happens entirely in the browser, and the service only
   stores. Account deletion confirms with SignInKey. "Keep me signed in" keeps OpenKey instead of PasswordKey. A
   password change becomes possible: it re-seals one envelope.
5. **It happens at each account's next sign-in**, because only the account's own browser can do it. It is resumable,
   and you see "N of M accounts moved". Accounts that never sign in again stay on the old chain; what happens to them
   is your decision.
6. **The two copies:** the old verifier, master envelope and root role are kept until you confirm, as with every step
   so far. Going back means publishing the previous service and site; the old fields are still complete.

**What level A does not do, honestly said.**
- If the host *already* copied keys in the past, it keeps them, and with them the person roles' keys and the area
  epochs reachable from them.
- To cut off such a past copy (level B) would mean replacing the person roles' keys too, and giving every area a new
  epoch. The app cannot rotate epochs yet (§8.6).
- Level B is much larger. I see no sign that it is needed. Level A protects against the realistic case: the host is
  honest today and broken into tomorrow.

**Size:**
- Kernel, `Identity/`, `core/session.ts`, and one additive migration (new columns beside the old ones on `app.account`
  and the root role).
- Tests for both chains, and the comparison per account.
- About as big as Phase 0. It needs its own design pass before I write code.

### 3.3 The other points, one by one

**(a) §5.3, "nobody may be able to work out anything about a person from the database", cannot be kept as written.**
- The service checks rights. To do that it must see which role holds which right on which area, and since when (the
  certificates), and which account speaks through which role. That shape stays readable as long as the service
  decides rights, and it must decide them; otherwise anyone could write anywhere.
- What can be kept: no content, no names, no meaning, and the shape reduced to what rights and delivery need.
- One readable name is missing from gap 3: the **login name** (`app.account.login_id`, `nvarchar(64)`, plain, checked
  in `Sql/0001_identity.sql:35`). It is often a real name or an e-mail address, and it is the one place that ties a real
  person to the whole shape.
- It could be stored as a keyed hash (the service looks it up by the hash of what is typed), at the price that the
  service can no longer list or show login names.
- I propose to write the target as: *"A copy of the database contains no content, no names and no meaning. What
  remains is the bare shape that rights need: ids, rights and times, without a name to attach them to."*

**(b) Rule 1, "a thing is stored once", needs one sentence more.**
- Proposed wording: *A thing is kept once by its owner. Every other audience gets a sealed copy, one envelope per
  audience, refreshed from the one source.*
- Example: my phone number is kept once, under my own key (`person_value`). Each group I release it to gets its own
  sealed copy (`person_release`), because each group has a different key. When I change the number, my browser corrects
  every copy.
- Without this sentence every release looks like a double, and some well-meaning tidy-up will "merge" them into one
  readable row.

**(c) "One place for notes" mixes two different jobs.** The goal counts three places for notes. They are not three
copies of one thing:

| Place | Who writes, who reads | What it is | Proposal |
|---|---|---|---|
| `people/notesDoc.ts` (Phase 1) | only me | private memory | **moves** to the Cogita base about people (the note text; "same person" stays with me) |
| Register (Kartoteka): household notes, a note per household member, kolęda visit notes (`registry/Kartoteka.tsx:363-400`) | the parish office team, together | the office's shared record | **stays** where it arises (rule 2). Moving it into my private base would take it away from the office |
| Contact note (`phone/contactStore.ts:101`) | me | the vCard `NOTE` field of the phone's address book; it goes back to the phone at every sync | **stays** a field of the contact; the window shows it as "from the address book" |

**(d) The base about people in Cogita is the right engine, but the service cannot recognise it.**
- A Cogita base's purpose lies in its sealed settings (`cogita/store.ts:125`, `purpose?: 'work'`), so the service
  cannot tell a base about people from a base about verbs.
- Every protection then rests on browser code in many places: no AI follow, no publishing, no sharing, no world index,
  no moving. One forgotten place is enough.
- **Proposal:** a readable marker "people" on the library row. It reveals only that this account keeps such a base,
  which nearly every account will. With it **the service itself refuses**:
  - an AI access to it, and following it with "whole area";
  - a public key;
  - grants to any other role;
  - moving it;
  - an import over it.
- "Forget" removes **all versions**. Today the Library keeps the last envelope of a deleted entry as an old version
  (`TombstoneSql`, `Library/Library.cs:652`).
- The personal area already refuses every other member (`Area.Members.cs:385-396`). The marker adds the same certainty
  for everything else.

**(e) "Osoby: one list, contacts and everyone from my groups" must follow decision 3.**
- Decision 3 (§13.3): whoever leads a role sees the persons behind it, and nothing about other roles.
- So the list may contain:
  - my contacts;
  - the persons behind roles I lead;
  - the seats in areas I lead;
  - members whose name the group gave me.

  Never the members of a group I only read.
- With 14 classes and 80+ candidates the browser computes this from many areas. So the sealed cache of rule 2 is
  needed from the start, not as a later improvement.

**(f) "One step makes all of it, or nothing" is not how creating works today.**
- Making a group with its kind, roles, links, chat and calendar is a series of separate requests. A failure in the
  middle leaves half a group behind. In `cogita/classes/classes.ts` the function that should take such a half group
  apart even swallows its own failures (§16.5).
- A blueprint needs **one request that writes the whole bundle in one transaction**, after the browser has made all
  the keys. The Library already does this for works and bases ("save together").
- That request is the real work of "one blueprint", more than the data format.

**(g) "Who does what" already has a place.** The People section of the group window (§17.3) shows the roles of the
group and, for the roles you lead, the persons in them, plus "N people by link, until 18:40" for a session link. "She
leads from now on" and "he has left" should be actions in that section, not a second view.

**(h) The menu (4.6).**
- Your block table leaves out Lampy (BLE lamps, SMS edition), Sprawy (reports, shown when something waits) and the
  account's own settings.
- "Parish" as a block name fits you, but not a teacher who has no Masses. The block should show only what the person's
  modules contain, and take its name from them.

---

## 4. Where the goal contradicts my documents or the code

### 4.1 Statements of the goal that I checked and found true

- `phone/`, `registry/`, `masses/` and `bookings/` do not use `PersonName`. The only components outside `people/` that
  open the person window are in `areas/`, `calendar/`, `chat/`, `cogita/`, `communities/`, `forms/`, `library/` and
  `shell/`.
- An SMS thread's menu leads to the contact card (`phone/SmsApp.tsx:691`).
- `people/refs.ts:14`: `PersonRefKind = 'person' | 'seat' | 'link'`.
- `calendar/PeoplePicker.tsx:44-47` offers only members of the area (persons and roles).
- "Next meeting" reads only form entries and the states of their task steps (`steps/personSection.tsx:55-95`). The
  calendar is not asked.
- Notes in three places: `people/notesDoc.ts`, the contact (`phone/contactStore.ts`) and the register (household,
  person and visit notes). See §3.3 (c) for why they are not doubles.
- The search (Ctrl K) finds views, settings, areas (not direct chats), modules, pages, chats and the contents of open
  libraries. It finds no people, contacts or appointments (`shell/SearchPalette.tsx:36-98`).
- Gap 1: true (§3.2). `Auth.cs:116` makes the master key; `:211` reads PasswordKey at sign-in.
- Gap 2: migration 0037 added `key_grant.sealed_held` (`Sql/0037_aes_at_rest.sql:123`). It is used nowhere in the
  source; only the migration file has it.
- `FollowAreaAsync` (`Library/AiAccess.cs:90`), `TombstoneSql` (`Library/Library.cs:652`) and `audienceWords`
  (`library/LibraryAreaBox.tsx:29`) exist as described.
- §4.1 of my document counts twelve ways a group arises; rows 4–6 are the three classes that do not know each other.
- The last migration is 0150.

### 4.2 Statements that are not quite true

- **"20 entries in the menu"** holds only in the SMS edition (`shell/WorkspaceFrame.tsx:91-121`):
  - without it there are 17;
  - SMS, Kontakty and Lampy make 20;
  - Sprawy makes 21 when something waits.

### 4.3 Real contradictions

| # | Place | The goal says | My document or the code | What I propose |
|---|---|---|---|---|
| 1 | §13.1 and §17.4 (your decision 1, built 24 December, live) | The note about a person moves to Cogita | One `people-notes` document in the personal area holds both the verdicts ("same", "not the same") and one note per person | The verdicts stay. The note text goes to Cogita once its interface exists. If notes already exist on production, moving them is a **data move**, and waits for you (new beside old, compared). To avoid even that: hide the note field now and keep the verdicts, so that nothing new needs moving later |
| 2 | §10.1 building block 1, `people/refs.ts`, `people/notesDoc.ts:41` | A contact can be joined with the other entries of the same person | Only person, seat and link. **`notesOf` throws away every pair with a kind it does not know.** A browser tab still on the old site would delete `contact:` pairs at its next save | Ship "keep what you do not know" first. Add the kind `contact` one release later (§9) |
| 3 | §13.3 (decision 3) | "Osoby": everyone from my groups | A leader sees persons only behind the roles they lead | The list follows decision 3 (§3.3 e) |
| 4 | §12.1 (order of the phases) | Blueprint and "who does what" earlier | Phase 2 (acting) comes before Phase 3 (classes) | **Making** a group from a blueprint can come right after Phase 1, beside Phase 2. **Feeding** a class from a form field needs per-seat roles (building block 8, Phase 2), and stays after it |
| 5 | §4.1 row 5, `cogita/classes/classes.ts:136-176` | "A class is a group like every other", under the school | A Cogita class is an area **under the knowledge base's area**, with its own role key `students`, not under the school | Merging the three classes is Phase 3 work, together with Cogita (§8) |
| 6 | `Kernel/RoleKeys.cs` comment | — | It says not even the operator can reach a role's keys | Not true while gap 1 is open (§3.2). The comment is corrected when gap 1 is closed |

---

## 5. Doubles in my part that the goal does not name

| Double | Where | Why it matters | What makes it one |
|---|---|---|---|
| **Three blueprint systems** | Area kinds: `areas/kindBase.tsx` + `area_profile` (0133/0134). Community blueprints: `area_setup` + `communities/communityCompile.ts` (0137). Cogita classes: `cogita/classes/classes.ts` | Three ways to make a group with roles; they do not know each other | One blueprint format, run by the community compiler (§7.1) |
| **Membership computed in 8 places** in the service, and seat membership in 5 variants | `Chat.cs`, `Area.cs`, `Audience.cs`, `Chat.LinkPerson.cs`, `Chat.List.cs`, `Notify.cs`, `Push.cs`, `Workspace.cs` (§8.3) | A fix in one place misses the others, and B9 and B10 were exactly that | One SQL view or function `members_of(area)`, used everywhere (Phase 2 plans the view `access_role_area`) |
| **More than ten name stores** | Role display name, `person_value`, `person_release`, `area_member_name`, `access.name_sealed` and `own_name_sealed`, form answers, `claim.holder_name_sealed`, community document, register, contacts, join events, `invitation.label` (§8.3) | The same human is called differently in different lists | The person window already shows "the name this list gives"; one rule for which name wins in which place |
| **Six fallback labels for an unknown person** | "Account …", "person abcd", "Person without a name", `slice(-6)`, `slice(-4)`, "someone" | Looks like six different people | One function, one wording |
| **Two kinds of link** | Invitations (link roles, `Roles.Invites.cs`) and seat links (`access.token`) | Two lifetimes, two ways to end, two lists | Phase 2, building block 9 ("a link that stays") |
| **13 task systems**, 5 meanings of "Zadanie"; attendance in 6 places; the celebrant in 3 | §6 of `PEOPLE-AND-GROUPS.md` | "Who must be there" is answered differently in each place | Phase 3: one word "Zadanie" and one "Dyżur" (duty), with duty words as data (§7.2) |
| `module.member_role_id` beside `module_role` | `Forms/Form.Members.cs:336-342` | Two answers to "which role does this form give" | Phase 2 |
| **"Who reads this" in several small versions** | `audienceWords` (Library), the chat's "Uczestnicy (1 + 1 z linkiem)", `areas/AudienceForms.tsx`, the MCP access overview | Four places to get wrong | One function (§8) |
| **A person's phone number in up to five places**, kept by different people | own data and releases, contact, form answer, community document, household in the register | Not a double of ownership (§3.3 b), but the person window must show them as one person | "Same person" suggestions from equal numbers (§9) |
| **A direct chat is an area**, so it counts as a group | §1.2 | Noise in the person window | Leave direct chats out of "Groups", as the search does |

---

## 6. Readable columns of my tables

**How this was made.**
- Every migration 0001–0150 was read, and each table is given in its final shape after all `ALTER`, `DROP` and
  renames.
- I checked the surprising findings by hand: page images, `area_import_key`, `chat.pair_key` and `form_group.name`.
- "Readable" means: whoever has a copy of the database can read it without any key.
- Sealed columns (`…_sealed`, `sealed_blob`, envelopes) are only named, not explained.

### 6.0 Four facts first

1. **Public areas are public in the database too.** `area_epoch.key_public` (`Sql/0019_area_named.sql:112`) holds the
   raw key of a public area, by design. Everything sealed under it can be read by whoever has the database.
2. **The signed record is readable.** `app.change.record` is `varbinary`, but it holds plain canonical JSON: act,
   thing, role, person, time, a hash of the content (`Kernel/ChangeRecord.cs`). It must be readable, because it is
   verified. It shows which person of which account changed which page or role, and when.
3. **Page texts are plain until the page is sealed.** Page columns hold plain text, or an envelope `rcs1.…` once the
   page is sealed (0121).
4. **There is no IP address and no browser fingerprint anywhere.** That is good.

### 6.1 Table by table

**Sign-in, accounts, devices.**

| Table | Readable | Reveals | The service needs it for | Seal? |
|---|---|---|---|---|
| `account` | `id`, `person_role_id`, **`login_id`** (nvarchar 64), `key_keeping`, `created_at`, `disabled_at` | **The login name**, often a real name or e-mail; which root role is whose | Finding the account at sign-in (`Auth.cs:65, 222`) | `login_id`: as a keyed hash, with a change (§3.3 a). The rest: no |
| `session` | account, created / expires / revoked | When and how often someone signs in | Sessions | No (short-lived rows; old ones could be deleted) |
| `account_key`, `account_state` | account, device id, times | Number of devices, last use | "Keep me signed in" | No |
| `notify_device` | account, **`label`** (the device name typed), platform, **`push_token`**, times | Which phone; the FCM token ties it to a Google account | Delivering push (the push carries only `{kind: check}`) | Token: no. `label`: yes |
| `notify_seen`, `online` | account, kind, subject, times | When someone last looked at a form; when last in the app | "New since", "send when online" | No |
| `ai_access`, `ai_oauth_*`, `ai_mcp_*` | account, area, **`client_name`**, `redirect_uri`, scope, uses, times | Which AI client a person connected to which group | AI access (Library's part) | Client name: yes |

**Areas, roles, rights.**

| Table | Readable | Reveals | The service needs it for | Seal? |
|---|---|---|---|---|
| `area` | ids, parent, `personal_role_id`, **`name`** (nvarchar 200), `public_level`, `seat_level`, times | **The name of every group**, class, mini area and group chat. With the role graph: which person is in "Oaza" or "AA" | Sorting lists (`Area.Members.cs:101`), duty digests (`Notify.Duties.cs`), the Mass board | **Yes, with a change:** sealed under the area key like member names. Sorting and digests move to the browser. Public areas stay public anyway |
| `role` | id, `kind`, `key_layout`, times; public halves | That a role exists, and its kind | Everything | No (the name is already sealed) |
| `role_edge`, `certificate`, `key_grant` (who, what, since, by whom) | all ids, rights, times; signatures | **The shape:** who holds which position on which group, since when, given by whom | Every right, push routing | No (§3.3 a) |
| `intake`, `intake_holder` | area, role, times | Who may open a group's personal links | Phase 0 | No |
| `area_profile` | kind (event / group / course / school / class), category, archive state, ids | What kind a group is | Kind tools, publishing | Kind: no. Category: yes |
| **`area_import_key`** | **`ref_text`** (nvarchar 400), `item_key` | Mostly generic words from the code ("Uczniowie", "Obecność", a role's kind label) and public page paths: nothing new. But also **the name of a knowledge base** (`KindBases.tsx:276`) and **the weekday and time of lessons** (`school.ts:423`), both sealed everywhere else. `item_key` holds the keys a JSON import's author chose | Import and export by key | **Yes**: `ref_text` is a convenience; the key and the id are enough |
| `area_setup`, `area_setup_history` | area, epoch, version, times | That a community or notes document exists, and when it changed | Version check | No |
| `data_controller_version` | name, address, e-mail, phone, DPO name and contact | The controller of a group's data, and possibly a natural person as data protection officer | The legal notice, which must be public | No, on purpose |
| `change` (0148/0150) | thing, act, role, person, seat, area, time; the record JSON | Who changed what, when (fact 2) | Verifying and listing history | No, on purpose |

**Links and seats.**

| Table | Readable | Reveals | The service needs it for | Seal? |
|---|---|---|---|---|
| `access` (seat) | area, issuer, invitation, origin (self / office / link), status, view count, times | That a seat belongs to a group, who made it, how often the link was opened | Opening a seat, Phase 0 checks | No |
| `access_holder`, `access_role`, `access_grant`, `access_slug` | ids, times | **Which account holds which seat**, which roles it gives | Rights | No |
| `invitation` | **`label`** (nvarchar 200), `aim` (path), purpose, capability, uses, times | Free text of the issuer. For community personal links: **"Osobisty link · position · unit"**, i.e. a person's place in plain words | Shown before sign-in when the link is opened (`Roles.Invites.cs:353, 453`), "via" in chats | **Yes, with a change:** sealed under a key derived from the link itself (like `sealed_role_key`) |
| `invitation_redemption` | invitation, role, time | Who came in through which link, when | Use counts | No |

**Calendar, Masses, bookings.**

| Table | Readable | Reveals | The service needs it for | Seal? |
|---|---|---|---|---|
| `calendar` | **`title`**, **`description`**, area, time zone, kind | What a calendar is about ("Kolęda 2027", "Spowiedź") | The public Mass board and digests use the title. The description: no reader found | Title: yes, except for calendars on a public board. Description: **yes** |
| `calendar_item` | kind (appointment / task / mass / confession / visit), **start, end, repeat**, status, ids, `plan_origin` | **A person's timetable**, even though titles are sealed | Repeats, the board, reminders | Times: no. `plan_origin`: yes |
| **`calendar_presence`** | item, occurrence, **role**, **duty** (present / celebrant / lead) | **Who must be at which appointment**, who celebrates which Mass | Shown only to the office (`Mass.Show.cs:224`); moved with occurrences | **Yes, with a change:** the pins sealed inside the item; the purge (`AreaPurge.cs:568`) adapted |
| `occurrence_record`, `mass_intention` | **`text_public`** (the intention read aloud), role (who celebrates, who signed up), list, status | The intention text and who signed up | The board without an account | Text: no, it is public on purpose. Role: with a change |
| `calendar_value` | `public_label`, `public_value` | What a scheme shows on the board | The board | No, on purpose |
| `task`, `task_done` | scheduling, owner, done by, times | When someone ticks a personal task | Reminders | No (titles sealed) |
| `resource` | **`name`**, kind (including `person`), capacity, rules | What or **who** can be booked | Public booking pages, sorting (`Bookings.Resources.cs:24`) | Only where it is not public |
| `claim` | resource, item, seat, role, **start, end**, status, by office | "Seat X has a meeting with person Y at time T" | Overlaps, capacity, approval | Times: no. The holder's name is already sealed |

**Forms.**

| Table | Readable | Reveals | The service needs it for | Seal? |
|---|---|---|---|---|
| `module` | kind, audience, settings, **`config`** (including `needs`: minor / health / insurance) | **That a form collects health or minors' data** | The service enforces `config` (`0121:20-22`) | `needs`: with a change only |
| `form_group` | **`name`** survives only where the table already had rows when 0097 ran (`0097:65-73`). 0097 says the earlier 0096 was never shipped, so probably nowhere | Names of form folders, if it survived | Nothing | **Yes:** empty it after its sealed copy is compared |
| `slug_field` | `identity_role` (given name / surname / phone / born / address / e-mail) | Which kind of personal data a form asks | Identity fields | No |
| `registration` | form, seat, role, **submitted at**, round, hidden, confirmed | **Who filled in which form**, and when | The portal, extensions, uniqueness, office lists | No |
| `person_release` | role, field, area, time | "This person shared their phone or birth date with group X" | Listing releases (`Person.cs:119`) | No |
| `value_check` | origin (sms / self), sent, verified | That a phone number was confirmed by SMS on that date | Verification | No |
| **`task_presence`**, `task_answer`, `task_day`, `step_mark` | **answer (yes / maybe / no), absent / excused**, day, by whom | **Attendance and excused absences per day** | Counting places for duties (`Form.Tasks.cs:476-525`) | With a change: a separate plain counter, the answers sealed |

**Register, phone, chat, pages.**

| Table | Readable | Reveals | The service needs it for | Seal? |
|---|---|---|---|---|
| `address_part`, `address_place` | street names, **house, flat**, `norm_key` | That a household record exists at this exact flat (plain "like a city map", 0071) | Unique addresses per area | With a change: a keyed index instead of `norm_key` |
| `household` | area, **place**, version, times | **Which flat has a record, and when it changed** (visit dates) | Version check | `place_id` into the sealed document, with a change |
| `phone_contact`, `phone_sms_batch`, `phone_file`, `phone_share`, `phone_lamp` | ids, counts, sizes, times | Nothing about whom or what | Storage | — |
| `phone_outbox` | **`device`** ("Pixel 8"), error, times | Which phone sends | Sending | Device: yes |
| `chat` | kind, **`pair_key`** = "roleA\|roleB" | **Who talks to whom directly** | One direct chat per pair (`Chat.List.cs:388`) | **Yes**: a keyed hash of the pair does the same job |
| `chat_message`, `chat_message_version` | author (role / seat / person), topic, schedule, times | Who wrote in which room, when | Delivery, order | No (bodies sealed) |
| `chat_read`, `chat_hidden`, `chat_presence` | account, times, typing, read | When someone read or typed | Read marks | No |
| `chat_mark` | **`value`** (the reaction itself) | Reactions | Counting | Yes |
| `chat_preference` | **`settings`** JSON: time zone, weekly availability, muted, read receipts | When someone is available | Quiet hours (`Chat.Features.cs:186-190`) | Only availability is needed; the rest could be sealed |
| `slug` and its page tables | path, note, mode, claim; texts plain until sealed | Public pages, by design | Serving pages | Already sealable (0121) |
| **`page_image`** | file name, type, size, creator. **The file itself lies unsealed on disk** (`public-page-files/<id>.img`) and **`GET /page-image/{id}` serves it without any check of the page's seal** (`Pages/PageImage.cs:77-83, 186, 285-309`) | **Files of sealed pages**, PDFs included, for anyone with the id | Serving images | **Yes, with a change:** encrypt in the browser under the page key, check access when serving. This is gap 5 of the goal, confirmed |
| `report`, `takedown` | item, path, reason, state, whose content | Whose content was blocked, and why | The operator's duty | No |
| `cogita_game_position` (Cogita's) | player, team, **latitude, longitude**, time | Live location during a game | The game; deleted at its end (`Cogita.Game.cs:315`) | Temporary; fine as it is if deleting is reliable |

### 6.2 The ten readable things that reveal the most

| # | What | Can it be sealed? |
|---|---|---|
| 1 | `account.login_id`, the login name | With a change: a keyed hash; the browser keeps the text |
| 2 | The role graph: `role_edge`, `certificate`, `key_grant`, `account.person_role_id` | **No.** Rights and push routing need it (§3.3 a) |
| 3 | `area.name`, which with item 2 names every group a person is in | With a change: under the area key |
| 4 | `invitation.label`, a person's position and unit for community links | With a change: under a key from the link |
| 5 | `registration` + `module.config.needs`: who filled in which form, also health and minors' forms | Ids: no. `needs`: only with a change |
| 6 | `task_presence` and its siblings: attendance and excused absence per day | With a change: counter apart, answers sealed |
| 7 | `claim` times + `resource.name` of kind `person`: who meets whom, when | Times: no. Names: only where not public |
| 8 | `address_place` + `household`: the exact flat of a household record, and visit dates | With a change: a keyed index |
| 9 | `occurrence_record.text_public` and its role: names of the dead, who signed up | Text: no, public by purpose. Role: with a change |
| 10 | `page_image` files of sealed pages, served to anyone with the id | Yes, with a change (gap 5) |

Close behind:
- `calendar_presence`, `chat.pair_key` and `area_import_key.ref_text`: each can be sealed or hashed with a small
  change.
- `chat_preference.settings`: partly needed.
- `notify_device.push_token` and the signed record: no, both on purpose.

### 6.3 What this adds to the gaps of the goal

- **Gap 3, readable words.** The goal's list is right: `area.name`, `calendar.title`, `calendar.description`,
  `resource.name` and `invitation.label`, all confirmed. Add four more:
  - `account.login_id`;
  - `area_import_key.ref_text`, which repeats knowledge-base names and lesson times in plain text;
  - `form_group.name`, a leftover, probably empty;
  - `chat.pair_key`.
- **Gap 4, the web of relations.** Confirmed with more members: `calendar_presence`, `task_presence`, `claim`,
  `registration`, `access_holder`, `notify_seen`, `online`, `chat_read`. They split into three groups:
  - what rights need (keep);
  - what counting needs (a counter apart);
  - what only the browser needs (`calendar_presence`, `chat.pair_key`: seal or hash).
- **Gap 5, page files.** Confirmed, and slightly worse than written: not only stored openly, but served by id without
  a check.
- **Not a gap:** `area_epoch.key_public`, intention texts on the board and the controller's notice are public on
  purpose. The "who reads this" line must say so ("Everyone, because this area is public").

### 6.4 Gap 2 explained (RSA envelopes that stay)

- Content lies under AES-256, which a future quantum computer weakens only to about 128 bits. That is still enough.
- The keys to that content lie in RSA envelopes beside their public halves: `key_grant.sealed_blob` →
  `role.wrap_public_key`, and in forms `registration_value.wrapped_key` and `access.seat_key_for_intake` →
  `intake.public_key` (`Sql/0037_aes_at_rest.sql:1-35`).
- Whoever breaks one RSA modulus, for example a group's intake key, holds every form entry and personal link sealed for
  it.
- 0037's plan: the first browser that opens an envelope seals the key again under a symmetric key only it has, and the
  RSA envelope goes. RSA then protects a key only until the next sign-in, not for ten years.
- It fits the two-copies rule: write `sealed_held` beside `sealed_blob`, compare, and empty `sealed_blob` only on your
  word.
- Signatures (certificates, the signed record) can stay RSA. Breaking them later lets someone forge, not read, and a
  forgery in twenty years does not open old content.

---

## 7. Where a new case needs code today

### 7.1 Kinds of group and their roles

**Today.** `areas/kindBase.tsx:174-215` defines the roles of each kind in code:

```ts
export const ORGANISERS: RoleDef = { key: 'organisers', capability: 'admin', legacy: 'Organizatorzy', … };
export const HELPERS:    RoleDef = { key: 'helpers',    capability: 'write', … };
export const STUDENTS:   RoleDef = …;
export const readersOf = (kind) => (kind === 'class' ? STUDENTS : LEARNERS);
export const holdsBases = (kind) => kind === 'course' || kind === 'class';
```

`areas/AreaKindPanel.tsx` acts on them. A choir with "conductor, singers, helpers", or the altar servers, would need
code.

**Data instead** (proposal). A blueprint, typed by you or imported, and saved from any existing group:

```json
{
  "blueprint": "class",
  "words": { "pl": "Klasa", "de": "Klasse", "en": "Class" },
  "under": "school",
  "roles": [
    { "key": "teachers", "words": { "pl": "Nauczyciele" }, "may": "admin", "link": { "days": 365 } },
    { "key": "students", "words": { "pl": "Uczniowie" },   "may": "read",  "learns": true, "link": { "days": 365 } },
    { "key": "parents",  "words": { "pl": "Rodzice" },     "may": "read" }
  ],
  "things": ["chat", "calendar", { "form": "roster", "feeds": "students" }],
  "rename": "{number}{letter}"
}
```

It is run by the one compiler that communities already use. It writes roles, certificates, links, chat and calendar in
one request (§3.3 f).

**What stays code:** what "admin" or "read" allows, how links are sealed, how the roster feeds a role. That is
behaviour (your rule 4).

### 7.2 Duties at an appointment

**Today.**
- `calendar/calendar.ts:260`: `type Duty = 'present' | 'celebrant' | 'lead'`. The service refuses anything else
  (`Calendar/Calendar.Settings.cs:382-383`).
- "Organist of this Mass", your own example, cannot be said without code. The 13 task systems have the same problem.

**Data instead.** The duty words belong to the calendar, or to the group's blueprint, sealed with its scheme:

```json
{ "duties": [ { "key": "celebrant", "words": { "pl": "Celebrans" } },
              { "key": "organist",  "words": { "pl": "Organista" } } ] }
```

The service keeps only "this role is pinned to this appointment", and the duty word travels sealed. Existing rows keep
their `duty` until a comparison says the sealed copy is equal (new beside old).

### 7.3 A concrete form and concrete roles in code

**Today.**
- `areas/ClassTools.tsx:55`: `const ROSTER = 'uczniowie'`. The class roster is found by the name of a form.
- Cogita recognises a class by the role keys `students`/`learners` and by a `library base-<id>` key
  (`cogita/classes/classModel.ts:33-47`).

**Data instead.** The class's blueprint names its roster form and the role that learns (`"learns": true` above).
Cogita asks the group "which of your roles learns?" instead of searching for a key.

---

## 8. What I need from the others, and what they must not touch

### 8.1 From Cogita

**The interface for the base about people.** It is plugged into the person window as **one registered section**, so
Cogita writes its own section file and I keep the slot and the order. Sketch:

```ts
interface PeopleMemory {
  /** The entry for these references (the same person may have several), or none, or "locked". */
  entryFor(refs: PersonRef[]): Promise<MemoryEntry | null | 'locked'>;
  setLine(refs: PersonRef[], line: string): Promise<void>;        // "who is this to me"
  addNote(refs: PersonRef[], text: string, at: Date): Promise<void>;
  pointsAt(refs: PersonRef[]): Promise<Pointer[]>;                 // what in my bases points at this person
  forget(entryId: string): Promise<void>;                          // with every old version
}
```

**Classes:**
- They stop making their own areas and roles, and take the group's learning role (Phase 3, together).
- A class has no list of people of its own; it asks the group.

**Please do not touch:**
- key, role and certificate code (`backend/Kernel`, `backend/Api/Identity`, `backend/Api/Roles`, the rights in
  `backend/Api/Areas`);
- `frontend/src/app/core/session.ts`;
- the shells in `frontend/src/app/people/`.

Adding your own section file is welcome.

### 8.2 From Library & Scriptorium

- **A question to `refIndex`:** "what points at `person:<id>` or `area:<id>`?", across the open libraries. The person
  window can then show "you spoke about him in…", and the group window "texts for this group".
- **The marker "people" on the library row**, and a "forget" that removes every version (§3.3 d).
- **AI access** never follows a base marked "people", whatever you decide in §10.
- **"Who reads this, and why":** I would make the one function for the whole app, and `audienceWords` becomes a call
  to it. Do you agree?
- **Please do not touch:** the same places as in §8.1.

### 8.3 From both

- Say the migration number before you write the file. The last one is 0150.
- Do not change `registerPersonSection` or `registerGroupThings` (`people/sections.ts`, `people/things.ts`) without
  asking. New sections are welcome.

### 8.4 The common address (your question in 4.1 of the goal)

**Proposal: `kind:id`, optionally followed by `#where`.**

| Example | Means |
|---|---|
| `person:3f2a…` | a person role |
| `seat:91c0…` | a seat (form entry with personal link, class guest) |
| `contact:5be1…` | a contact in my address book (new, §9) |
| `area:77d4…` | a group |
| `item:0a19…#2026-12-25T10:00` | one occurrence of a calendar item |
| `@zs/t/krzyz`, `@@ze-skarbca:@zs/t/krzyz` | works and knowledge, as today; the import check turns them into ids |
| `…#J 21,15`, `…#bar 12`, `…#t=754` | a place inside the target: a verse, a bar, a second |

- **The form is not new.** `people/refs.ts` writes `person:<id>`, the signed record writes its thing as `area:<id>` or
  `page:…`, and the search uses `area:`, `module:`, `chat:` and `page:`.
- **What is needed is one small parser and formatter** in `core/`, used by all three parts. Nothing stored is
  rewritten; old forms are read as they are.
- **People are addressed by id only, never by a lasting name or a handle.** A handle such as `@anna-nowak` would put a
  name in plain text into imports, MCP texts and logs.
- **The connection itself** lies inside the sealed content of the thing that points (your rule). The way back is
  computed by `refIndex` for works and knowledge, and by the where-calls for people.

---

## 9. My sensible first step: "the man from the SMS"

### 9.1 What you will see

A text message arrives. In the SMS thread, the sender's name is a button. It opens the person window, which now shows:
- **The contact:** numbers, e-mail, birthday, and the note from the address book.
- **Last contact**, newest first:
  - the last SMS with its date and first line;
  - the last message in a conversation you share;
  - appointments where he is pinned.

  Each is read from its own place and computed in the browser.
- **"Same person?"** suggestions:
  - a form entry or a group member with the **same phone number** (normalised the same way as the SMS app does it,
    `phone/numbers.ts` `phoneKey`);
  - entries with the same name.

  One tap joins them; that is the existing "same person" note.
- **The other sections**, for every entry joined to him.

The same window opens from the contact list, the register, Masses (whoever is pinned to a Mass) and bookings (who
booked). Names typed as free text, for example in an intention, stay text: they are not a reference to anyone.

### 9.2 What is built

- `PersonName` in `phone/`, `registry/`, `masses/` and `bookings/`.
- The kind `contact` in `people/refs.ts`, and a section "Contact" that reads the contact from my own address book.
- A section "Last contact" with one small contract: every module delivers lines of the form
  `{at, what, open}` (when, one line of what, where a tap leads). In the first step SMS, chat and calendar deliver;
  forms and tasks follow.
- Suggestions by equal numbers.
- Tests in `scripts/app-people-check.mjs`; all words in en/de/pl.

### 9.3 In which order, and why two releases

1. **Release 1:** `notesOf` keeps references of kinds it does not know, unchanged (today it throws them away,
   `notesDoc.ts:41`).
2. **Release 2, after release 1 is live:** the kind `contact`, the entry points, the two sections.

Otherwise a tab still on the old site would delete the new `contact:` pairs at its next save.

### 9.4 What has to come before

- Nothing in production.
- Whether 0150 is applied does not matter for this step.
- Your answer about the notes does not block it either.

### 9.5 Size and risks

- **Size:**
  - no migration, no data move, no new service address expected;
  - about the size of Phase 1's person window: some ten files, with tests and three languages.
- **The SMS archive.** It lies in sealed batches per conversation, and each batch has a small sealed overview with "from
  when to when, and the last one" (`phone/smsArchive.ts:1-22`, `ArchivedConversation.last`). So "last SMS" comes from
  the overview, without opening the messages. *Still to check while building: whether the overview carries the first
  line.*
- **Contact ids must stay stable across imports.** Today an import from the phone merges by the phone's lookup key, so
  the ids stay.
- **A wrong suggestion** (two people share a family landline) is only a suggestion. Nothing joins without your tap, and
  "not the same" makes it disappear for good.

### 9.6 What to try by hand afterwards

- Open an SMS thread, tap the name: the person window opens with the contact and the last SMS.
- A candidate whose form entry has the same number: the suggestion appears. Join them, and their form entry and groups
  appear in the same window.
- Mark "not the same": the suggestion does not come back.
- Open the same person from the register and from a Mass.

### 9.7 What I would do after it, in this order

1. **Gap 1** (§3.2): designed first, then built as its own phase, account by account, compared. Before the notes about
   people grow.
2. **Splitting the notes**, as soon as Cogita's interface exists (§4.3, row 1).
3. **The blueprint**, with the one-request create (§7.1, §3.3 f).
4. **"Who reads this, and why"**, one function for the whole app, and the menu.
5. **Gaps 2–4**: symmetric holding (§6.4), sealing the readable words, thinning the web of relations, each new beside
   old.

---

## 10. The open question: may an AI access ever read the notes about people?

You decide this yourself. What each answer means technically:

| | **Never, technically impossible** | **Closed, but openable for one occasion** |
|---|---|---|
| The service | Refuses any AI access to a base marked "people", and "whole area" following skips it. A test proves both | Accepts one access to a **chosen part** only, with a short life (like session links: at most a few hours, never extended). It is shown in the signed record: who opened it, when, for what |
| The browser | Never builds a snapshot of such a base | Builds the snapshot under that access's key, only of the chosen entries. At the end the snapshot is **deleted**, not kept as an old version |
| What cannot be taken back | Nothing leaves | What the AI read during that time has left the app, to the AI provider |
| Changing your mind later | Needs a code change | Already possible |
| Needs first, in both cases | The marker "people" (§3.3 d) | The same |

---

## 11. Where I work

- **In the same folder as the others:** your checkout of `main`, with changes left uncommitted for you to commit. I have
  no copy of my own.
- **The shared checks see everyone's work in progress.** `tsc`, `npm run app:i18n` and `npm run app:check` run over the
  work of all three, so a failure there may be someone else's half-finished step. I therefore always report which checks
  are mine. On 24 December, for example, the style check fails on 557 grey hint lines against a limit of 553, none of
  them from my changes.
- **A commit of everything at once mixes the parts.** When a step is done, I name my files and give you a commit
  message that names my part.
