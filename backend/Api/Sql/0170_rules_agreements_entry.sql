/* 0170 — several additions of 2026-12-30, each in a block of its own; no block needs another. Only adds, runs on SQL Server 2012/2014,
   running it again changes nothing. Down step (not run by the service): Sql/down/0170_rules_agreements_entry_down.sql. */

/* == BLOCK: AGREEMENTS (documentation/recreatio/LEGAL-TEXTS.md, section F) ================================================================

   app.agreement   who agreed to the terms of use before writing for the first time: which version, in which language, when. One line is
                   about exactly one of three: an account, a place with a personal link, or a link somebody writes with who has neither.
                   An account and a place agree to a version once; a link may be used by many people, each of them agrees in their own browser.

   The lines go with the account, the place or the link (ON DELETE CASCADE): the service that runs today deletes those and does not know this
   table. A service that knows it asks nobody until this step has run. */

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
/* == END OF BLOCK: AGREEMENTS ============================================================================================================= */
