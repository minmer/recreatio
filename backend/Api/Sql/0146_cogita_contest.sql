/*
    0146 — ZAWODY (2026-12-02): eine neue Art einer Cogita-Sitzung (0109), `contest`.

        contest  ein Wettbewerb über Fragen ausgewählter Türme einer Weltkarte: anlegen darf ihn jede und jeder, die den Bereich
                 LIESt (nicht nur, wer schreibt); bis zu 30 Teilnehmende; die Leinwand des Gastgebers entscheidet (Zeit, Punkte).

    Dazu die Liste der Teilnehmenden, damit der Dienst die Grenze von 30 hält, ohne den versiegelten Strom zu lesen:

        cogita_contest_entrant   wer beigetreten ist — die Kennung ist der Abdruck eines Geheimnisses, das nur das Gerät kennt
                                 (`X-Cogita-Entrant`, Cogita.Contest.cs); `removed_at`: vom Gastgeber entfernt, kommt nicht wieder;
                                 `posted`: wie viele Ereignisse sie schickte — eine Person füllt den Strom (50 000) nicht allein.

    Geht die Sitzung, gehen ihre Teilnehmenden mit (ON DELETE CASCADE) — die Wege, die Sitzungen löschen, bleiben, wie sie sind.
    Noch einmal ausgeführt, ändert es nichts.
*/

IF EXISTS (SELECT 1 FROM sys.check_constraints
           WHERE name = 'ck_cogita_session_kind' AND parent_object_id = OBJECT_ID('app.cogita_session')
             AND definition NOT LIKE N'%''contest''%')
    ALTER TABLE app.cogita_session DROP CONSTRAINT ck_cogita_session_kind;
GO

IF NOT EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'ck_cogita_session_kind' AND parent_object_id = OBJECT_ID('app.cogita_session'))
    ALTER TABLE app.cogita_session ADD CONSTRAINT ck_cogita_session_kind
        CHECK (kind IN (N'live', N'async', N'sync', N'story', N'game', N'shared', N'lesson', N'task', N'contest'));
GO

IF OBJECT_ID('app.cogita_contest_entrant', 'U') IS NULL
    CREATE TABLE app.cogita_contest_entrant
    (
        session_id   uniqueidentifier   NOT NULL,
        participant  nvarchar(64)       NOT NULL,
        joined_at    datetimeoffset(7)  NOT NULL,
        removed_at   datetimeoffset(7)  NULL,
        /* Wie viele Ereignisse (ausser dem Beitritt) diese Person schon schickte — höchstens 260 (Cogita.Contest.cs). */
        posted       int                NOT NULL CONSTRAINT df_cogita_contest_entrant_posted DEFAULT 0,
        CONSTRAINT pk_cogita_contest_entrant PRIMARY KEY (session_id, participant),
        CONSTRAINT fk_cogita_contest_entrant_session FOREIGN KEY (session_id) REFERENCES app.cogita_session (id) ON DELETE CASCADE
    );
GO
