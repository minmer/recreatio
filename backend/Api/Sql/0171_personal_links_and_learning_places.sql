/* 0171 — THE PERSONAL LINK BELONGS TO THE PERSON, AND A CLASS PLACE THAT IS ONLY FOR LEARNING
   (documentation/recreatio/DECISIONS.md R30 and following, 2026-12-31).

   Only adds; touches no row that is there. Runs on SQL Server 2012/2014; running it again changes nothing. The service of before does not know
   these columns and goes on as before; the new one keeps everything as it was until this step has run (Infrastructure/Schema.cs).
   Down step (not run by the service): Sql/down/0171_personal_links_and_learning_places_down.sql. */

/* ======================================================================================================================
   1. THE LINK (app.access, app.access_holder; Forms/Seat.Links.cs)

   link_own_at           since when the link in use is one that only the person has: made by themselves, or by their first opening.
                         NULL: a link from before, or one that somebody else has seen. It goes on working.

   handed_token_sha256   a link that whoever leads has made and hands over. It stands beside token_sha256 and not in it: no query that looks for
   handed_key_sealed     a place by its link finds it, so it opens nothing. It can do one thing: be taken over by the first who opens it, who
   handed_at             gets a link of their own for it. While it waits, token_sha256 holds a value nobody knows.

   link_mark             what token_sha256 was when these columns were written last. Only while both are equal do link_own_at and handed_* count: a
                         service from before that changes the link (after going back to it) does not know them, and nothing out of date is believed.

   handed_asks           the link that waits still asks its first questions, although verified_at is set: an account came back meanwhile and has a link of
                         its own beside it, which asks nothing.

   claimed_at            since when two say that the place is theirs: the first time an account that was taken away came back, or somebody whose link ended
                         said "that was not me" (kind claim below). It stays. Only at such a
                         place whoever leads may hand over a new link although an account is connected (Forms/Seat.Claimed.cs).

   access_holder.link_sealed   the link in use, sealed for the person whose account holds the place (RSA, under their public key). With it the
                         place opens on every device of this account. Whoever leads cannot open it.
   access_holder.name_sealed   who holds the place with their account: their name, sealed under the key of the place, so that the person sees it.

   access_holder.away_key_sealed   an account that somebody else took away can come back for 30 days. The key it had (seat_key_sealed) waits here until
   access_holder.back_until        then; seat_key_sealed is empty and `until` is set, so for every query the account is out. NULL: nothing to come back
                         with. Emptied when the days are over, when the account comes back or is connected anew, and when it is deleted (Forms/Seat.Back.cs).
   ====================================================================================================================== */

IF COL_LENGTH('app.access', 'link_own_at') IS NULL
    ALTER TABLE app.access ADD link_own_at datetimeoffset(7) NULL;
GO
IF COL_LENGTH('app.access', 'handed_token_sha256') IS NULL
    ALTER TABLE app.access ADD handed_token_sha256 varbinary(32) NULL;
GO
IF COL_LENGTH('app.access', 'handed_key_sealed') IS NULL
    ALTER TABLE app.access ADD handed_key_sealed varbinary(max) NULL;
GO
IF COL_LENGTH('app.access', 'handed_at') IS NULL
    ALTER TABLE app.access ADD handed_at datetimeoffset(7) NULL;
GO
IF COL_LENGTH('app.access', 'link_mark') IS NULL
    ALTER TABLE app.access ADD link_mark varbinary(32) NULL;
GO
IF COL_LENGTH('app.access', 'handed_asks') IS NULL
    ALTER TABLE app.access ADD handed_asks bit NOT NULL CONSTRAINT df_access_handed_asks DEFAULT (0);
GO
IF COL_LENGTH('app.access', 'claimed_at') IS NULL
    ALTER TABLE app.access ADD claimed_at datetimeoffset(7) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ux_access_handed_token' AND object_id = OBJECT_ID('app.access'))
    CREATE UNIQUE INDEX ux_access_handed_token ON app.access (handed_token_sha256) WHERE handed_token_sha256 IS NOT NULL;
GO

IF COL_LENGTH('app.access_holder', 'link_sealed') IS NULL
    ALTER TABLE app.access_holder ADD link_sealed varbinary(max) NULL;
GO
IF COL_LENGTH('app.access_holder', 'name_sealed') IS NULL
    ALTER TABLE app.access_holder ADD name_sealed varbinary(1024) NULL;
GO
IF COL_LENGTH('app.access_holder', 'away_key_sealed') IS NULL
    ALTER TABLE app.access_holder ADD away_key_sealed varbinary(max) NULL;
GO
IF COL_LENGTH('app.access_holder', 'back_until') IS NULL
    ALTER TABLE app.access_holder ADD back_until datetimeoffset(7) NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_access_holder_back' AND object_id = OBJECT_ID('app.access_holder'))
    CREATE INDEX ix_access_holder_back ON app.access_holder (role_id, back_until) WHERE back_until IS NOT NULL;
GO

/* ======================================================================================================================
   2. WHAT HAPPENED TO THE PLACE (app.access_link_note)

   One row for each link that ended or was made anew, and for each account that was connected or is no longer. For the person to read: they may
   have no account and cannot read app.change.

   kind          leader   whoever leads made a new one (signed: change_seq names the entry in app.change, thing "seat")
                 first    the first opening took over the one that was handed over
                 person   a new one was made with the link
                 account  a new one was made with an account that holds the place (signed as well)
                 connect  an account was connected with the place
                 letgo    an account let the place go (signed as well)
                 away     an account was taken away, with the link or by another account that holds the place
                 back     an account that was taken away came back, and made a new link with it (signed as well)
                 claim    somebody with a link that ended said "that was not me", while an account holds the place. It opens nothing and is not signed
   by_role_id    who did it, as the service knows it: the person whose account signed or was connected, or who was signed in when they took an account
                 away. NULL: done with the link, by nobody the service knows
   by_sealed     their name, sealed under the key of the place together with their role: the person can read it, the service cannot. It is
                 shown only if the role in it is by_role_id, so nobody can put the seal of somebody else there
   about_role_id, about_sealed   the same for the account that was taken away
   ended_sha256  the fingerprint of the link that ended. Whoever opens that one is told that it was replaced, and when.
   ended_beside_sha256   … and of the one that was in force beside it, where a link that waited ended together with the link of an account that came back
   ====================================================================================================================== */

IF OBJECT_ID('app.access_link_note', 'U') IS NULL
BEGIN
    CREATE TABLE app.access_link_note
    (
        id            uniqueidentifier  NOT NULL,
        access_id     uniqueidentifier  NOT NULL,
        kind          nvarchar(16)      NOT NULL,
        made_at       datetimeoffset(7) NOT NULL,
        by_role_id    uniqueidentifier  NULL,
        by_sealed     varbinary(1024)   NULL,
        about_role_id uniqueidentifier  NULL,
        about_sealed  varbinary(1024)   NULL,
        ended_sha256  varbinary(32)     NULL,
        ended_beside_sha256 varbinary(32) NULL,
        change_seq    int               NULL,
        CONSTRAINT pk_access_link_note PRIMARY KEY (id),
        CONSTRAINT fk_access_link_note_access FOREIGN KEY (access_id) REFERENCES app.access (id) ON DELETE CASCADE,
        CONSTRAINT ck_access_link_note_kind CHECK (kind IN (N'leader', N'first', N'person', N'account', N'connect', N'letgo', N'away', N'back', N'claim'))
    );
END
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_access_link_note_access' AND object_id = OBJECT_ID('app.access_link_note'))
    CREATE INDEX ix_access_link_note_access ON app.access_link_note (access_id, made_at);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_access_link_note_ended' AND object_id = OBJECT_ID('app.access_link_note'))
    CREATE INDEX ix_access_link_note_ended ON app.access_link_note (ended_sha256) WHERE ended_sha256 IS NOT NULL;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'ix_access_link_note_ended_beside' AND object_id = OBJECT_ID('app.access_link_note'))
    CREATE INDEX ix_access_link_note_ended_beside ON app.access_link_note (ended_beside_sha256) WHERE ended_beside_sha256 IS NOT NULL;
GO

/* ======================================================================================================================
   3. ONLY FOR LEARNING (app.invitation, app.access)

   invitation.learn_only  a class code whose places are only for learning. 0 for every code that exists: such codes, and the places made with them,
                          keep what they can do until somebody decides otherwise.
   access.learn_only      the place that was made with such a code. The service gives it worlds, tasks, lessons, contests and its own results and
                          refuses the rest (Seat.LiveSeatAsync, Audience.cs).
   ====================================================================================================================== */

IF COL_LENGTH('app.invitation', 'learn_only') IS NULL
    ALTER TABLE app.invitation ADD learn_only bit NOT NULL CONSTRAINT df_invitation_learn_only DEFAULT (0);
GO
IF COL_LENGTH('app.access', 'learn_only') IS NULL
    ALTER TABLE app.access ADD learn_only bit NOT NULL CONSTRAINT df_access_learn_only DEFAULT (0);
GO
