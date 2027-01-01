/* 0172 — SOURCES: WHAT THE SERVICE HAS TO KNOW OF RIGHTS (2026-12-31).

   The service opens nothing: whether a text is free, protected or shown with permission stands sealed in the library. What it needs is one number
   for each full text and each file: how far it may go. It hands out no further than that (Library/Library.Rights.cs).

   This script belongs to the whole work on sources. Every part of it is a block of its own, adds only, asks only for its own tables and can be
   added later without touching the others. Runs on SQL Server 2012/2014; running it again changes nothing. The service of before does not know
   these tables and goes on as before. Down step (not run by the service): Sql/down/0172_sources_down.sql. */

/* ======================================================================================================================
   BLOCK 1. RIGHTS

   library_guard   this library keeps rights. One row for each library that ever switched it on; none: everything as before.
     keeps         1: on. 0: it was on and is off again.
     changed_at    when that was said last. Whoever reads asks for what changed since a time; switching on or off changes what they may have.

   library_reach   how far one entry or one file goes. Exactly one of the two ids. It hangs on the id, so it goes along when an entry moves.
     reach         0 whoever may write there · 1 members · 2 a class and every other place · 3 an access link · 4 everybody.
                   NULL: nothing said, the rule for the kind holds (a full text and a file: 0; anything else: 4).
     until_at      a permission that ends: from then on 0.
     assistant     may an assistant read it (the connector)? NULL: nothing said (a full text: no; anything else: yes).
     widest        the widest it ever went. Only somebody who could have it is told that it is gone.
   ====================================================================================================================== */

IF OBJECT_ID('app.library_guard', 'U') IS NULL
    CREATE TABLE app.library_guard
    (
        library_id  uniqueidentifier  NOT NULL,
        keeps       bit               NOT NULL,
        changed_at  datetimeoffset(7) NOT NULL,
        CONSTRAINT pk_library_guard PRIMARY KEY (library_id),
        CONSTRAINT fk_library_guard_library FOREIGN KEY (library_id) REFERENCES app.library (id) ON DELETE CASCADE
    );
GO

IF OBJECT_ID('app.library_reach', 'U') IS NULL
    CREATE TABLE app.library_reach
    (
        seq         bigint            IDENTITY(1, 1) NOT NULL,
        entry_id    uniqueidentifier  NULL,
        file_id     uniqueidentifier  NULL,
        reach       tinyint           NULL,
        until_at    datetimeoffset(7) NULL,
        assistant   bit               NULL,
        widest      tinyint           NOT NULL,
        changed_at  datetimeoffset(7) NOT NULL,
        CONSTRAINT pk_library_reach PRIMARY KEY (seq),
        CONSTRAINT fk_library_reach_entry FOREIGN KEY (entry_id) REFERENCES app.library_entry (id) ON DELETE CASCADE,
        CONSTRAINT fk_library_reach_file FOREIGN KEY (file_id) REFERENCES app.library_file (id) ON DELETE CASCADE,
        CONSTRAINT ck_library_reach_one CHECK ((entry_id IS NOT NULL AND file_id IS NULL) OR (entry_id IS NULL AND file_id IS NOT NULL)),
        CONSTRAINT ck_library_reach_range CHECK ((reach IS NULL OR reach <= 4) AND widest <= 4)
    );
GO

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_library_reach_entry' AND object_id = OBJECT_ID('app.library_reach'))
    CREATE UNIQUE INDEX ux_library_reach_entry ON app.library_reach (entry_id) INCLUDE (reach, until_at, assistant, widest, changed_at) WHERE entry_id IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_library_reach_file' AND object_id = OBJECT_ID('app.library_reach'))
    CREATE UNIQUE INDEX ux_library_reach_file ON app.library_reach (file_id) INCLUDE (reach, until_at, assistant, widest, changed_at) WHERE file_id IS NOT NULL;
GO

/* Is there a record of a right in this library? Asked whenever somebody reads who is not a member (Library.Rights.cs). */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_library_entry_rights' AND object_id = OBJECT_ID('app.library_entry'))
    CREATE INDEX ix_library_entry_rights ON app.library_entry (library_id) WHERE kind = N'rights';
GO

/* ======================================================================================================================
   END OF BLOCK 1. Further blocks (fetching) follow below this line.
   ====================================================================================================================== */

/* ======================================================================================================================
   BLOCK 2. FETCHING A PASSAGE FROM A WEBSITE

   fetch_source    one website with one edition: how its address is made from a place, how a passage is recognised there, who may use it. Data, no text of
                   anybody. Read by everybody (as far as it is for them), written by the operator of the service only (Library/FetchSources.cs).
     source_key    its name in addresses
     position      the order in which the sources are offered
     body          the template as JSON (frontend: library/fetch/template.ts)
     version       counts every change; a check belongs to one version
     check_ok      what the small check said last. NULL: not checked since the last change. Everybody but the operator gets a passage only after a 1.
     check_says    the places of the check and what came of each; never a word of the text
   ====================================================================================================================== */

IF OBJECT_ID('app.fetch_source', 'U') IS NULL
    CREATE TABLE app.fetch_source
    (
        source_key  nvarchar(40)      NOT NULL,
        position    int               NOT NULL,
        body        nvarchar(max)     NOT NULL,
        version     int               NOT NULL,
        check_ok    bit               NULL,
        checked_at  datetimeoffset(7) NULL,
        check_says  nvarchar(4000)    NULL,
        changed_at  datetimeoffset(7) NOT NULL,
        CONSTRAINT pk_fetch_source PRIMARY KEY (source_key),
        CONSTRAINT ck_fetch_source_body CHECK (DATALENGTH(body) <= 131072)
    );
GO

/* ======================================================================================================================
   END OF BLOCK 2.
   ====================================================================================================================== */
