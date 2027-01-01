/* 0174 — GETTING BACK INTO AN ACCOUNT WITH THE HELP OF CHOSEN PEOPLE (CLAUDE.md "No superior over an account", 2027-01-01).

   Only adds. Runs on SQL Server 2012/2014; running it again changes nothing. A service that does not know these tables goes on as before, and a service that
   knows them shows nothing of it until this step has run. Down step (not run by the service): Sql/down/0174_recovery_down.sql.

   THE SERVICE KNOWS NO KEY. The browser of the person seals the master key under a random key R ("the box"), splits R into parts of which any two give it
   back, and seals each part for one helper. Only the new device of the person ever holds the box and two parts together.

   recovery_helper   somebody the person asked to help. invited -> accepted -> part of the set -> ended. What the person calls them is sealed in the browser.
   recovery_set      the box, and how long one has to wait. One at a time per account; a new one ends the old one and empties it.
   recovery_device   a new device that waits: sixteen digits computed from its public key, and the hash of its secret.
   recovery_request  a helper asked for somebody. objected_at ends it for good, finished_at uses it up. It also ends when nobody
                     joins within seven days, when it is not used within thirty days after the wait, and when it is withdrawn.
   recovery_consent  one helper agreed, once: their part, sealed anew for the device.
   recovery_record   who asked, agreed, objected, finished. Nothing in it is ever changed or deleted; every line carries the hash of the one before.

   NO foreign keys to app.account on purpose: a service of before must still be able to delete an account. */

IF OBJECT_ID('app.recovery_set', 'U') IS NULL
CREATE TABLE app.recovery_set
(
    id          uniqueidentifier  NOT NULL,
    account_id  uniqueidentifier  NOT NULL,
    wait_days   int               NOT NULL,
    box_sealed  varbinary(256)    NULL,
    created_at  datetimeoffset(7) NOT NULL,
    ended_at    datetimeoffset(7) NULL,
    CONSTRAINT pk_recovery_set PRIMARY KEY (id),
    CONSTRAINT ck_recovery_set_wait CHECK (wait_days BETWEEN 7 AND 30),
    CONSTRAINT ck_recovery_set_box CHECK ((ended_at IS NULL AND box_sealed IS NOT NULL) OR (ended_at IS NOT NULL AND box_sealed IS NULL))
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_recovery_set_one' AND object_id = OBJECT_ID('app.recovery_set'))
    CREATE UNIQUE INDEX ux_recovery_set_one ON app.recovery_set (account_id) WHERE ended_at IS NULL;
GO

IF OBJECT_ID('app.recovery_helper', 'U') IS NULL
CREATE TABLE app.recovery_helper
(
    id                uniqueidentifier  NOT NULL,
    account_id        uniqueidentifier  NOT NULL,
    token_sha256      varbinary(32)     NOT NULL,
    label_sealed      varbinary(1024)   NOT NULL,
    from_sealed       varbinary(1024)   NOT NULL,
    created_at        datetimeoffset(7) NOT NULL,
    helper_account_id uniqueidentifier  NULL,
    accepted_at       datetimeoffset(7) NULL,
    public_key        varbinary(256)    NULL,
    public_key_mac    varbinary(32)     NULL,
    private_sealed    varbinary(1024)   NULL,
    set_id            uniqueidentifier  NULL,
    place             int               NULL,
    share_sealed      varbinary(512)    NULL,
    card_sealed       varbinary(max)    NULL,
    ended_at          datetimeoffset(7) NULL,
    CONSTRAINT pk_recovery_helper PRIMARY KEY (id),
    CONSTRAINT fk_recovery_helper_set FOREIGN KEY (set_id) REFERENCES app.recovery_set (id),
    CONSTRAINT ck_recovery_helper_self CHECK (helper_account_id IS NULL OR helper_account_id <> account_id),
    CONSTRAINT ck_recovery_helper_place CHECK (place IS NULL OR place BETWEEN 1 AND 255),
    CONSTRAINT ck_recovery_helper_ended CHECK (ended_at IS NULL OR share_sealed IS NULL)
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_recovery_helper_token' AND object_id = OBJECT_ID('app.recovery_helper'))
    CREATE UNIQUE INDEX ux_recovery_helper_token ON app.recovery_helper (token_sha256);
GO
/* The same account helps the same person only once: two invitations taken by one account never make two parts. */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_recovery_helper_once' AND object_id = OBJECT_ID('app.recovery_helper'))
    CREATE UNIQUE INDEX ux_recovery_helper_once ON app.recovery_helper (account_id, helper_account_id) WHERE ended_at IS NULL AND helper_account_id IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_recovery_helper_helps' AND object_id = OBJECT_ID('app.recovery_helper'))
    CREATE INDEX ix_recovery_helper_helps ON app.recovery_helper (helper_account_id) WHERE ended_at IS NULL AND helper_account_id IS NOT NULL;
GO

IF OBJECT_ID('app.recovery_device', 'U') IS NULL
CREATE TABLE app.recovery_device
(
    number        char(16)          NOT NULL,
    public_key    varbinary(256)    NOT NULL,
    secret_sha256 varbinary(32)     NOT NULL,
    created_at    datetimeoffset(7) NOT NULL,
    expires_at    datetimeoffset(7) NOT NULL,
    CONSTRAINT pk_recovery_device PRIMARY KEY (number)
);
GO

IF OBJECT_ID('app.recovery_request', 'U') IS NULL
CREATE TABLE app.recovery_request
(
    id            uniqueidentifier  NOT NULL,
    account_id    uniqueidentifier  NOT NULL,
    set_id        uniqueidentifier  NOT NULL,
    by_helper_id  uniqueidentifier  NOT NULL,
    device_number char(16)          NOT NULL,
    asked_at      datetimeoffset(7) NOT NULL,
    effective_at  datetimeoffset(7) NOT NULL,
    objected_at   datetimeoffset(7) NULL,
    finished_at   datetimeoffset(7) NULL,
    ended_at      datetimeoffset(7) NULL,
    CONSTRAINT pk_recovery_request PRIMARY KEY (id),
    CONSTRAINT fk_recovery_request_set FOREIGN KEY (set_id) REFERENCES app.recovery_set (id),
    CONSTRAINT fk_recovery_request_helper FOREIGN KEY (by_helper_id) REFERENCES app.recovery_helper (id),
    CONSTRAINT uq_recovery_request_device UNIQUE (device_number),
    /* Whatever the service does: never less than seven days, and never both objected and finished. */
    CONSTRAINT ck_recovery_request_wait CHECK (effective_at >= DATEADD(day, 7, asked_at)),
    CONSTRAINT ck_recovery_request_early CHECK (finished_at IS NULL OR finished_at >= effective_at),
    CONSTRAINT ck_recovery_request_over CHECK (objected_at IS NULL OR finished_at IS NULL),
    CONSTRAINT ck_recovery_request_ended CHECK ((ended_at IS NULL AND objected_at IS NULL AND finished_at IS NULL) OR ended_at IS NOT NULL)
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_recovery_request_one' AND object_id = OBJECT_ID('app.recovery_request'))
    CREATE UNIQUE INDEX ux_recovery_request_one ON app.recovery_request (account_id) WHERE ended_at IS NULL;
GO

IF OBJECT_ID('app.recovery_consent', 'U') IS NULL
CREATE TABLE app.recovery_consent
(
    request_id uniqueidentifier  NOT NULL,
    helper_id  uniqueidentifier  NOT NULL,
    for_device varbinary(512)    NULL,
    at         datetimeoffset(7) NOT NULL,
    CONSTRAINT pk_recovery_consent PRIMARY KEY (request_id, helper_id),
    CONSTRAINT fk_recovery_consent_request FOREIGN KEY (request_id) REFERENCES app.recovery_request (id),
    CONSTRAINT fk_recovery_consent_helper FOREIGN KEY (helper_id) REFERENCES app.recovery_helper (id)
);
GO

IF OBJECT_ID('app.recovery_record', 'U') IS NULL
CREATE TABLE app.recovery_record
(
    account_id    uniqueidentifier NOT NULL,
    sequence      int              NOT NULL,
    kind          nvarchar(16)     NOT NULL,
    by_helper_id  uniqueidentifier NULL,
    request_id    uniqueidentifier NULL,
    at_ms         bigint           NOT NULL,
    previous_hash varbinary(32)    NOT NULL,
    entry_hash    varbinary(32)    NOT NULL,
    CONSTRAINT pk_recovery_record PRIMARY KEY (account_id, sequence),
    CONSTRAINT ck_recovery_record_kind CHECK (kind IN (N'set', N'set-ended', N'asked', N'agreed', N'objected', N'finished', N'password', N'withdrawn', N'expired', N'accepted', N'left', N'dropped', N'opened', N'blocked'))
);
GO
/* Only adding. Whoever owns the database can still take the trigger away: that shows, because every browser remembers the last line it saw. */
IF OBJECT_ID('app.tr_recovery_record_keep', 'TR') IS NULL
    EXEC (N'CREATE TRIGGER app.tr_recovery_record_keep ON app.recovery_record INSTEAD OF UPDATE, DELETE AS
BEGIN
    SET NOCOUNT ON;
    RAISERROR (N''The record of getting back into an account is never changed.'', 16, 1);
    ROLLBACK TRANSACTION;
END');
GO
