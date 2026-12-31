/* 0170 — RULES, AGREEMENTS AND ENTRY (documentation/recreatio/AGES-AND-PROTECTION.md and GROUP-RULES.md, 2026-12-30).

   One file for one package; every part has its own marked block. Only adds. Runs on SQL Server 2012/2014; running it again changes
   nothing. A service that does not know these things goes on as before; a service that knows them hides them until this step has run
   (Infrastructure/Schema.cs). Down step (not run by the service): Sql/down/0170_rules_agreements_entry_down.sql. */

/* ======================================================================================================================
   BLOCK 1 — "NO NEW CONVERSATION WITH THIS PERSON", AND REPORTING A PERSON (AGES-AND-PROTECTION.md, point 12)

   contact_rule  whoever made it wants no new conversation with somebody. While the row stands the service refuses it in both
                 directions (Chat/ContactRules.cs). Lifting a rule deletes the row; there is no history.

                 The rule stands between ACCOUNTS, not between roles: which roles, persons and personal links belong to an account is
                 looked up at the moment of each check. Against a personal link that no account holds yet it stands on the link, and
                 follows to the account once somebody binds it.

                 account_id / access_id                  who made it: an account - or a personal link (room for people without an
                                                         account; nothing writes it yet)
                 against_account_id / against_access_id  whom it is against. NO foreign keys on purpose: a service that does not know
                                                         this table must still be able to delete an account or a link. The present one
                                                         tidies up (AreaPurge.cs, AccountDeletion.cs).
                 label_sealed                            how I call this person in my list, sealed in my browser; the service cannot
                                                         read it.

   pair_area     the area of a conversation between two people that was deleted by both. Without the conversation such an area looks like
                 any small group; the service has to know what it was, or it could be used on past a rule. Written for every such
                 conversation, whether there is a rule or not.

   report        two more things that can be reported (a person, a personal link) and one more reason: a child may be in danger.
                 Only the lists of allowed words change; nothing stored is touched.
   ====================================================================================================================== */

IF OBJECT_ID('app.contact_rule', 'U') IS NULL
BEGIN
    CREATE TABLE app.contact_rule
    (
        id                 uniqueidentifier  NOT NULL,
        account_id         uniqueidentifier  NULL,
        access_id          uniqueidentifier  NULL,
        against_account_id uniqueidentifier  NULL,
        against_access_id  uniqueidentifier  NULL,
        label_sealed       varbinary(1024)   NULL,
        created_at         datetimeoffset(7) NOT NULL,
        CONSTRAINT pk_contact_rule PRIMARY KEY (id),
        CONSTRAINT fk_contact_rule_account FOREIGN KEY (account_id) REFERENCES app.account (id) ON DELETE CASCADE,
        CONSTRAINT fk_contact_rule_access FOREIGN KEY (access_id) REFERENCES app.access (id) ON DELETE CASCADE,
        CONSTRAINT ck_contact_rule_owner CHECK ((account_id IS NULL AND access_id IS NOT NULL) OR (account_id IS NOT NULL AND access_id IS NULL)),
        CONSTRAINT ck_contact_rule_against CHECK ((against_account_id IS NULL AND against_access_id IS NOT NULL) OR (against_account_id IS NOT NULL AND against_access_id IS NULL))
    );
END
GO

/* The lookup from the side of whoever made it. Not unique on purpose: every rule somebody makes is a row of its own, also when another
   one means the same human. A refusal of the second one would tell which persons and links belong together. */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_contact_rule_account' AND object_id = OBJECT_ID('app.contact_rule'))
    CREATE INDEX ix_contact_rule_account ON app.contact_rule (account_id, against_account_id, against_access_id) INCLUDE (created_at) WHERE account_id IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_contact_rule_access' AND object_id = OBJECT_ID('app.contact_rule'))
    CREATE INDEX ix_contact_rule_access ON app.contact_rule (access_id, against_account_id, against_access_id) INCLUDE (created_at) WHERE access_id IS NOT NULL;
GO
/* The lookup from the other side. */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_contact_rule_against_account' AND object_id = OBJECT_ID('app.contact_rule'))
    CREATE INDEX ix_contact_rule_against_account ON app.contact_rule (against_account_id) INCLUDE (account_id, access_id, created_at) WHERE against_account_id IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_contact_rule_against_access' AND object_id = OBJECT_ID('app.contact_rule'))
    CREATE INDEX ix_contact_rule_against_access ON app.contact_rule (against_access_id) INCLUDE (account_id, access_id, created_at) WHERE against_access_id IS NOT NULL;
GO

/* "Which links belong to this person" is asked for every message between two people. */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_registration_role' AND object_id = OBJECT_ID('app.registration'))
    CREATE INDEX ix_registration_role ON app.registration (role_id) INCLUDE (access_id) WHERE role_id IS NOT NULL;
GO

IF OBJECT_ID('app.pair_area', 'U') IS NULL
BEGIN
    CREATE TABLE app.pair_area
    (
        area_id  uniqueidentifier NOT NULL,
        pair_key nvarchar(80)     NOT NULL,
        CONSTRAINT pk_pair_area PRIMARY KEY (area_id),
        CONSTRAINT fk_pair_area_area FOREIGN KEY (area_id) REFERENCES app.area (id) ON DELETE CASCADE
    );
END
GO

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'ck_report_kind'
           AND parent_object_id = OBJECT_ID(N'app.report') AND definition NOT LIKE N'%person%')
    ALTER TABLE app.report DROP CONSTRAINT ck_report_kind;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'ck_report_kind' AND parent_object_id = OBJECT_ID(N'app.report'))
    ALTER TABLE app.report ADD CONSTRAINT ck_report_kind CHECK (item_kind IN
        (N'page', N'part', N'file', N'form', N'message', N'entry', N'item', N'share', N'link', N'event', N'person', N'seat'));
GO
IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'ck_report_reason'
           AND parent_object_id = OBJECT_ID(N'app.report') AND definition NOT LIKE N'%danger%')
    ALTER TABLE app.report DROP CONSTRAINT ck_report_reason;
GO
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = N'ck_report_reason' AND parent_object_id = OBJECT_ID(N'app.report'))
    ALTER TABLE app.report ADD CONSTRAINT ck_report_reason CHECK (reason IN (N'data', N'illegal', N'other', N'danger'));
GO

/* ================================================== END OF BLOCK 1 ================================================== */

/* ======================================================================================================================
   BLOCK 2 — WHO AGREED TO THE TERMS OF USE (documentation/recreatio/LEGAL-TEXTS.md, section F)

   app.agreement   who agreed to the terms of use before writing for the first time: which version, in which language, when. One line is
                   about exactly one of three: an account, a place with a personal link, or a link somebody writes with who has neither.
                   An account and a place agree to a version once; a link may be used by many people, each of them agrees in their own browser.

   The lines go with the account, the place or the link (ON DELETE CASCADE): the service that runs today deletes those and does not know this
   table. A service that knows it asks nobody until this step has run.
   ====================================================================================================================== */

IF OBJECT_ID('app.agreement', 'U') IS NULL
    CREATE TABLE app.agreement
    (
        id             uniqueidentifier   NOT NULL,
        account_id     uniqueidentifier   NULL,
        access_id      uniqueidentifier   NULL,
        invitation_id  uniqueidentifier   NULL,
        version        int                NOT NULL,
        lang           nvarchar(8)        NOT NULL,
        agreed_at      datetimeoffset(7)  NOT NULL,
        CONSTRAINT pk_agreement PRIMARY KEY (id),
        CONSTRAINT ck_agreement_whose CHECK (
            CASE WHEN account_id IS NULL THEN 0 ELSE 1 END + CASE WHEN access_id IS NULL THEN 0 ELSE 1 END + CASE WHEN invitation_id IS NULL THEN 0 ELSE 1 END = 1),
        CONSTRAINT ck_agreement_version CHECK (version >= 1),
        CONSTRAINT fk_agreement_account FOREIGN KEY (account_id) REFERENCES app.account (id) ON DELETE CASCADE,
        CONSTRAINT fk_agreement_access FOREIGN KEY (access_id) REFERENCES app.access (id) ON DELETE CASCADE,
        CONSTRAINT fk_agreement_invitation FOREIGN KEY (invitation_id) REFERENCES app.invitation (id) ON DELETE CASCADE
    );
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_agreement_account' AND object_id = OBJECT_ID('app.agreement'))
    CREATE UNIQUE INDEX ux_agreement_account ON app.agreement (account_id, version) WHERE account_id IS NOT NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_agreement_access' AND object_id = OBJECT_ID('app.agreement'))
    CREATE UNIQUE INDEX ux_agreement_access ON app.agreement (access_id, version) WHERE access_id IS NOT NULL;
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_agreement_invitation' AND object_id = OBJECT_ID('app.agreement'))
    CREATE INDEX ix_agreement_invitation ON app.agreement (invitation_id, version) WHERE invitation_id IS NOT NULL;
GO
/* ================================================== END OF BLOCK 2 ================================================== */

/* ======================================================================================================================
   BLOCK 3, "GROUP RULES" — A GROUP THAT DESCRIBES HOW ONE ENTERS IT (GROUP-RULES.md, sections 1 to 8)

   group_entry          one row: this group describes its entry. Without a row a group is as every group was before.
                        version 0: nothing is published yet, so nothing is asked and nobody can enter through a description.
                        asking: who may ask to be let in (nobody, whoever has the address, or the description is open to read).
   group_part           a protected part of a group is a group of its own (its own key), and this row says of which one:
                        person    what only the person and the administrators see
                        leaders   what whoever leads the group sees too
                        extra     one more part with readers of its own
   group_entry_version  every published description, word for word. A row is never changed: somebody agreed to exactly this text.
   group_person         one entry of one person: which description was asked, which one they agreed to, and the name the others may
                        see (sealed under the key of the group, and only with an agreement: ck_group_person_shown).
   group_agreement      every yes and every no to a description, with its day. Rows are only added.
   group_cleared        an answer that was deleted because it was no longer needed: it is not asked for again.
   group_person.group_id  not a person entered but a whole group: this one, through the role of those who lead it (role_id).
   group_through        a member of a group that entered another one, and that they have answered what the large group asks about members:
                        with an entry of their own (registration_id; there through_id is the entry of their group), or with nothing (NULL).
                        member_id is their person, or their personal link in the small group.
   invitation.asks_at   from then on a link leads to the description first. NULL: a link as before.

   NO foreign keys on purpose, as in 0169: a service that does not know these tables must still be able to delete a group, a personal
   link or an account. The present one tidies up (AreaPurge.cs).
   ====================================================================================================================== */

IF OBJECT_ID('app.group_entry', 'U') IS NULL
    CREATE TABLE app.group_entry
    (
        area_id            uniqueidentifier  NOT NULL CONSTRAINT pk_group_entry PRIMARY KEY,
        form_id            uniqueidentifier  NULL,
        version            int               NOT NULL CONSTRAINT df_group_entry_version DEFAULT 0,
        asking             nvarchar(8)       NOT NULL CONSTRAINT df_group_entry_asking DEFAULT N'no',
        created_at         datetimeoffset(7) NOT NULL,
        created_by_role_id uniqueidentifier  NOT NULL,
        CONSTRAINT ck_group_entry_asking CHECK (asking IN (N'no', N'ask', N'open'))
    );
GO
IF OBJECT_ID('app.group_part', 'U') IS NULL
    CREATE TABLE app.group_part
    (
        area_id    uniqueidentifier  NOT NULL CONSTRAINT pk_group_part PRIMARY KEY,
        group_id   uniqueidentifier  NOT NULL,
        part       nvarchar(8)       NOT NULL,
        created_at datetimeoffset(7) NOT NULL,
        CONSTRAINT ck_group_part CHECK (part IN (N'person', N'leaders', N'extra') AND area_id <> group_id)
    );
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_group_part_group' AND object_id = OBJECT_ID('app.group_part'))
    CREATE INDEX ix_group_part_group ON app.group_part (group_id);
GO
IF OBJECT_ID('app.group_entry_version', 'U') IS NULL
    CREATE TABLE app.group_entry_version
    (
        area_id         uniqueidentifier  NOT NULL,
        version         int               NOT NULL,
        doc             nvarchar(max)     NOT NULL,
        made_at         datetimeoffset(7) NOT NULL,
        made_by_role_id uniqueidentifier  NOT NULL,
        CONSTRAINT pk_group_entry_version PRIMARY KEY (area_id, version)
    );
GO
IF OBJECT_ID('app.group_person', 'U') IS NULL
    CREATE TABLE app.group_person
    (
        registration_id uniqueidentifier  NOT NULL CONSTRAINT pk_group_person PRIMARY KEY,
        area_id         uniqueidentifier  NOT NULL,
        access_id       uniqueidentifier  NOT NULL,
        role_id         uniqueidentifier  NULL,
        /* entered through somebody else: a leader, later perhaps a parent */
        through_id      uniqueidentifier  NULL,
        by_role_id      uniqueidentifier  NULL,
        version         int               NOT NULL,
        asked_version   int               NOT NULL,
        /* who answers for the data, as this person was told last: id:version */
        told_controller nvarchar(60)      NULL,
        /* NULL: does not agree, or was not asked */
        agreed_version  int               NULL,
        name_sealed     varbinary(max)    NULL,
        shown_sealed    varbinary(max)    NULL,
        shown_epoch     int               NULL,
        created_at      datetimeoffset(7) NOT NULL,
        let_in_at       datetimeoffset(7) NULL,
        ended_at        datetimeoffset(7) NULL,
        CONSTRAINT ck_group_person_shown CHECK ((name_sealed IS NULL AND shown_sealed IS NULL) OR (agreed_version IS NOT NULL AND shown_epoch IS NOT NULL))
    );
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_group_person_role' AND object_id = OBJECT_ID('app.group_person'))
    CREATE UNIQUE INDEX ux_group_person_role ON app.group_person (area_id, role_id) WHERE role_id IS NOT NULL AND ended_at IS NULL AND through_id IS NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_group_person_access' AND object_id = OBJECT_ID('app.group_person'))
    CREATE INDEX ix_group_person_access ON app.group_person (access_id) INCLUDE (area_id);
GO
IF OBJECT_ID('app.group_agreement', 'U') IS NULL
    CREATE TABLE app.group_agreement
    (
        id              uniqueidentifier  NOT NULL CONSTRAINT pk_group_agreement PRIMARY KEY,
        registration_id uniqueidentifier  NOT NULL,
        version         int               NOT NULL,
        agreed          bit               NOT NULL,
        at              datetimeoffset(7) NOT NULL
    );
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_group_agreement_reg' AND object_id = OBJECT_ID('app.group_agreement'))
    CREATE INDEX ix_group_agreement_reg ON app.group_agreement (registration_id, at);
GO
IF COL_LENGTH('app.invitation', 'asks_at') IS NULL
    ALTER TABLE app.invitation ADD asks_at datetimeoffset(7) NULL;
GO
IF OBJECT_ID('app.group_cleared', 'U') IS NULL
    CREATE TABLE app.group_cleared
    (
        registration_id uniqueidentifier  NOT NULL,
        field_id        uniqueidentifier  NOT NULL,
        cleared_at      datetimeoffset(7) NOT NULL,
        CONSTRAINT pk_group_cleared PRIMARY KEY (registration_id, field_id)
    );
GO

IF COL_LENGTH('app.group_person', 'group_id') IS NULL
    ALTER TABLE app.group_person ADD group_id uniqueidentifier NULL;
GO
/* A table made by an earlier state of this file has everything but what came last. */
IF COL_LENGTH('app.group_person', 'told_controller') IS NULL
    ALTER TABLE app.group_person ADD told_controller nvarchar(60) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_group_person_group' AND object_id = OBJECT_ID('app.group_person'))
    CREATE INDEX ix_group_person_group ON app.group_person (group_id) WHERE group_id IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_group_person_through' AND object_id = OBJECT_ID('app.group_person'))
    CREATE INDEX ix_group_person_through ON app.group_person (through_id) WHERE through_id IS NOT NULL;
GO
IF OBJECT_ID('app.group_through', 'U') IS NULL
    CREATE TABLE app.group_through
    (
        through_id      uniqueidentifier  NOT NULL,
        member_id       uniqueidentifier  NOT NULL,
        version         int               NOT NULL,
        registration_id uniqueidentifier  NULL,
        /* who answers for the data over there, as this member was told last: id:version */
        told_controller nvarchar(60)      NULL,
        at              datetimeoffset(7) NOT NULL,
        CONSTRAINT pk_group_through PRIMARY KEY (through_id, member_id)
    );
GO
IF COL_LENGTH('app.group_through', 'told_controller') IS NULL
    ALTER TABLE app.group_through ADD told_controller nvarchar(60) NULL;
GO

/* ============================================= END OF BLOCK "GROUP RULES" ============================================= */

/* ======================================================================================================================
   BLOCK 4, FILES OF A GROUP — WHERE A FILE OF A PAGE STANDS, WHERE THE SERVICE CANNOT READ IT (GROUP-RULES.md, answer 2;
   Pages/PageFiles.Places.cs)

   page_file_place  one row for a file at one place of one page.

                    place    parts, look, logic, subject, menu: what a SEALED page shows, as the browser says it when it saves. The
                             service cannot read such a page, and from these rows it learns which file only a part for one group
                             shows. A row without a file says that this kind of place was told: only a page that told all five is
                             judged by them, every other sealed page as before. They are replaced with every save, and go when the
                             page is opened again.
                             gone: the last place of the file was a part for the group `area_id`, on this page, and that place is no
                             more. The file stays with this group. The row goes when the file gets a new place.
                    part_id  the part of the page, only for `parts`. For whom that part is stands at the part itself (slug_part).

                    Only the file has a foreign key, and it goes with the file, so that a service that does not know this table can still
                    remove everything. The rows without a file of a page that is gone mean nothing; the present service tidies up.
   ====================================================================================================================== */

IF OBJECT_ID('app.page_file_place', 'U') IS NULL
BEGIN
    CREATE TABLE app.page_file_place
    (
        id       bigint            NOT NULL IDENTITY(1, 1),
        slug_id  uniqueidentifier  NOT NULL,
        place    nvarchar(8)       NOT NULL,
        part_id  uniqueidentifier  NULL,
        area_id  uniqueidentifier  NULL,
        file_id  uniqueidentifier  NULL,
        noted_at datetimeoffset(7) NOT NULL,
        CONSTRAINT pk_page_file_place PRIMARY KEY (id),
        CONSTRAINT fk_page_file_place_file FOREIGN KEY (file_id) REFERENCES app.page_image (id) ON DELETE CASCADE,
        CONSTRAINT ck_page_file_place_place CHECK (place IN (N'parts', N'look', N'logic', N'subject', N'menu', N'gone')),
        CONSTRAINT ck_page_file_place_gone CHECK (place <> N'gone' OR (file_id IS NOT NULL AND area_id IS NOT NULL))
    );
END
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_page_file_place_page' AND object_id = OBJECT_ID('app.page_file_place'))
    CREATE INDEX ix_page_file_place_page ON app.page_file_place (slug_id, place) INCLUDE (file_id, part_id);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_page_file_place_file' AND object_id = OBJECT_ID('app.page_file_place'))
    CREATE INDEX ix_page_file_place_file ON app.page_file_place (file_id, place) INCLUDE (slug_id, area_id);
GO

/* ================================================== END OF BLOCK 4 ================================================== */
