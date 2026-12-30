/* 0170 — RULES, AGREEMENTS AND ENTRY (documentation/recreatio/GROUP-RULES.md, 2026-12-30).

   One file for one package; every part has its own marked block. Only adds. Runs on SQL Server 2012/2014; running it again changes
   nothing. A service that does not know these things goes on as before; a service that knows them hides them until this step has run
   (Infrastructure/Schema.cs). Down step (not run by the service): Sql/down/0170_rules_agreements_entry_down.sql. */

/* ======================================================================================================================
   BLOCK "GROUP RULES" — A GROUP THAT DESCRIBES HOW ONE ENTERS IT (GROUP-RULES.md, sections 1 to 8)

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

/* ============================================= END OF BLOCK "GROUP RULES" ============================================= */
