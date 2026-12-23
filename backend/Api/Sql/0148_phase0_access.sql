/*
    0148 — PHASE 0 VON documentation/PEOPLE-AND-GROUPS.md (§12.2): NUR ZUSÄTZE.

    Die Regel des Eigentümers für jeden Schritt, der vorhandene Daten anfasst: das Neue kommt NEBEN das Alte, beides wird
    Zeile für Zeile verglichen, und die alte Seite bleibt vollständig, bis er bestätigt. Darum ändert und löscht diese
    Datei nichts Bestehendes — die Fassung, die heute läuft, läuft auf dem neuen Schema unverändert weiter.

      app.intake_holder              ein ZWEITER Umschlag des Schlüssels einer Annahme, für eine weitere Rolle (die
                                     führende Rolle einer Klasse, die alle Mitlehrenden halten). Der eine Umschlag in
                                     app.intake bleibt, wie er ist.
      app.move_check                 das Ergebnis jedes Vergleichs alt ↔ neu (Plätze, Annahmen, Wurzeln einer
                                     Wspólnota). Der nächste Schritt fängt erst an, wenn alles gleich ist.
      app.change                     die Kette der Änderungen (§15): Rolle UND Person, beide unterschrieben, nur
                                     anfügbar. In Phase 0 die Handlungen an Rollen (§14.2).
      app.area.parent_since          seit wann ein Bereich unter seinem jetzigen Oberbereich hängt (B8).
      app.area_setup_history.kept    eine Fassung, die das Kürzen auf 20 überspringt, bis der Eigentümer bestätigt (P0.4).
      app.cogita_session.join_until  das Ende des Links und des Codes einer Sitzung — nicht der Sitzung (§14.6).
      app.cogita_session.join_round  die Runde des Geheimnisses: ein neuer Link macht den alten wertlos.
      app.access.link_renewed_at     wann der persönliche Link eines Platzes zuletzt erneuert wurde (P0.3).

    Noch einmal ausgeführt, ändert es nichts.
*/

IF OBJECT_ID('app.intake_holder', 'U') IS NULL
BEGIN
    CREATE TABLE app.intake_holder
    (
        area_id             uniqueidentifier   NOT NULL,
        role_id             uniqueidentifier   NOT NULL,
        /* Der private Schlüssel der Annahme, versiegelt unter dem Rollenschlüssel von role_id (wie app.intake). */
        private_key_sealed  varbinary(max)     NOT NULL,
        made_at             datetimeoffset(7)  NOT NULL,
        made_by_role_id     uniqueidentifier   NULL,
        CONSTRAINT pk_intake_holder PRIMARY KEY (area_id, role_id),
        CONSTRAINT fk_intake_holder_intake FOREIGN KEY (area_id) REFERENCES app.intake (area_id) ON DELETE CASCADE,
        CONSTRAINT fk_intake_holder_role FOREIGN KEY (role_id) REFERENCES app.role (id)
    );
END
GO

IF OBJECT_ID('app.move_check', 'U') IS NULL
BEGIN
    CREATE TABLE app.move_check
    (
        id                   uniqueidentifier   NOT NULL,
        kind                 nvarchar(32)       NOT NULL,
        ref_id               uniqueidentifier   NOT NULL,
        area_id              uniqueidentifier   NULL,
        compared_at          datetimeoffset(7)  NOT NULL,
        compared_by_role_id  uniqueidentifier   NULL,
        equal                bit                NOT NULL,
        note                 nvarchar(200)      NULL,
        CONSTRAINT pk_move_check PRIMARY KEY (id),
        CONSTRAINT ck_move_check_kind CHECK (kind IN (N'seat', N'intake', N'community-root'))
    );
    CREATE INDEX ix_move_check_ref ON app.move_check (kind, ref_id, compared_at DESC);
    CREATE INDEX ix_move_check_area ON app.move_check (area_id, kind);
END
GO

IF OBJECT_ID('app.change', 'U') IS NULL
BEGIN
    CREATE TABLE app.change
    (
        id               uniqueidentifier   NOT NULL,
        thing_kind       nvarchar(32)       NOT NULL,
        thing_id         uniqueidentifier   NOT NULL,
        seq              int                NOT NULL,
        act              nvarchar(32)       NOT NULL,
        /* Die Rolle, unter der es erlaubt war — ihre Unterschrift beweist es. */
        role_id          uniqueidentifier   NOT NULL,
        /* Wer es tat: die Wurzel des Kontos oder ein Platz. */
        by_role_id       uniqueidentifier   NULL,
        by_seat_id       uniqueidentifier   NULL,
        area_id          uniqueidentifier   NULL,
        /* Die kanonischen Bytes, die beide unterschrieben haben — so bleibt jede Zeile nachprüfbar. */
        record           varbinary(max)     NOT NULL,
        record_sha256    varbinary(32)      NOT NULL,
        role_signature   varbinary(1024)    NULL,
        by_signature     varbinary(1024)    NULL,
        prev_sha256      varbinary(32)      NULL,
        chain_sha256     varbinary(32)      NOT NULL,
        at               datetimeoffset(7)  NOT NULL,
        CONSTRAINT pk_change PRIMARY KEY (id),
        CONSTRAINT uq_change_seq UNIQUE (thing_kind, thing_id, seq),
        /* Dieselbe Unterschrift zweimal ist eine Wiederholung, keine zweite Änderung. */
        CONSTRAINT uq_change_record UNIQUE (record_sha256),
        CONSTRAINT ck_change_by CHECK (by_role_id IS NOT NULL OR by_seat_id IS NOT NULL)
    );
    CREATE INDEX ix_change_role ON app.change (role_id, at DESC);
    CREATE INDEX ix_change_area ON app.change (area_id, at DESC) WHERE area_id IS NOT NULL;
END
GO

/*
    NUR ANFÜGEN: kein UPDATE, kein DELETE — und kein Schalter, der es aufhebt. (Ein Schalter über SESSION_CONTEXT ging
    nicht: die Produktion ist ein SQL Server vor 2016 und kennt die Funktion nicht.) Muss je eine Zeile weg, tut es ein
    vom Eigentümer bestätigtes Skript ausdrücklich mit DISABLE TRIGGER — sichtbar, nicht nebenbei.
*/
IF OBJECT_ID('app.tr_change_append_only', 'TR') IS NULL
    EXEC (N'
CREATE TRIGGER app.tr_change_append_only ON app.change INSTEAD OF UPDATE, DELETE AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (SELECT 1 FROM deleted)
        THROW 51480, N''app.change: nur anfügen.'', 1;
END');
GO

IF COL_LENGTH('app.area', 'parent_since') IS NULL
    ALTER TABLE app.area ADD parent_since datetimeoffset(7) NULL;
GO

IF OBJECT_ID('app.area_setup_history', 'U') IS NOT NULL AND COL_LENGTH('app.area_setup_history', 'kept') IS NULL
    ALTER TABLE app.area_setup_history ADD kept bit NOT NULL CONSTRAINT df_area_setup_history_kept DEFAULT 0;
GO

IF COL_LENGTH('app.cogita_session', 'join_until') IS NULL
    ALTER TABLE app.cogita_session ADD join_until datetimeoffset(7) NULL;
GO

IF COL_LENGTH('app.cogita_session', 'join_round') IS NULL
    ALTER TABLE app.cogita_session ADD join_round int NOT NULL CONSTRAINT df_cogita_session_join_round DEFAULT 0;
GO

IF COL_LENGTH('app.access', 'link_renewed_at') IS NULL
    ALTER TABLE app.access ADD link_renewed_at datetimeoffset(7) NULL;
GO
