using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-06 — BEREICHE LÖSCHEN, an EINER Stelle. Früher stand das alles im Löschen eines Kontos
/// (<see cref="AccountDeletion"/>); jetzt löscht auch der Bereich selbst sich (<see cref="AreaDeletion"/>), und
/// beide gehen durch diese zwei Schritte:
///
/// <code>
///   AreasAsync   die Bereiche in #dead mit allem, was an ihnen hängt (in der Reihenfolge der Fremdschlüssel,
///                alle ohne Kaskade): Kalender, Termine, Dinge, Gespräche, Aufgaben, Bibliotheken mit Einträgen
///                und Antworten, Cogita-Sitzungen, Adressen, das Telefon, Formulare mit Einsendungen, Plätze,
///                Seiten nur dieser Bereiche (geleert), Zertifikate, Schlüssel, Epochen — zuletzt die Zeilen
///                in app.area. Wer geradestand (0129), endet sichtbar, nichts davon wird gelöscht. Der eigene
///                Fortschritt eines Lernenden, der bleibt, zieht in seinen eigenen Bereich um (<see cref="KeptBatch"/>).
///   RolesAsync   was die Rollen in #doomed anderswo hinterlassen — sie werden Grabsteine (die Zeile bleibt,
///                widerrufen, ohne private Schlüssel und Namen), ihre Kanten, Zuteilungen, Zertifikate und Links
///                gehen, ihre Nachrichten werden geleert.
/// </code>
///
/// <para>
/// Beide erwarten die Arbeitstabellen <c>#dead</c> und <c>#doomed</c> auf der Verbindung (<see cref="PrepareAsync"/>
/// oder die Analyse des Kontos) und laufen in der Transaktion des Rufers. Der Dienst löscht nur Zeilen — er braucht
/// dafür keinen Schlüssel. Dateien (Anhänge, Ordner der Bibliotheken und des Telefons, Bilder der Seiten) gehen erst
/// NACH dem Commit (<see cref="DropFiles"/>): scheiterte die Transaktion, zeigten sonst Zeilen auf fehlende Dateien.
/// </para>
///
/// <para>
/// Was ein Bereich aus dem Löschen eines Kontos nie hat (dort sterben nur private Bereiche ohne Plätze, Seiten
/// und fremde Antworten — die Analyse des Kontos wählt sie so), trifft dort keine Zeile: Plätze, gebundene Seiten,
/// Bausteine auf Seiten. Für das Konto bleibt es also, wie es war.
/// </para>
/// </summary>
internal static class AreaPurge
{
    /// <summary>Was nach dem Commit von der Platte geht.</summary>
    internal sealed class Leftovers
    {
        public readonly HashSet<Guid> Attachments = [];
        public readonly List<Guid> Libraries = [];
        public readonly List<Guid> Phones = [];
        public readonly List<Guid> PageImages = [];
    }

    /// <summary>
    /// Die Arbeitstabellen <c>#dead</c> (Bereiche) und <c>#doomed</c> (Rollen) — in einem Stapel ohne Parameter, damit
    /// die folgenden Befehle auf derselben Verbindung sie noch sehen (der Pool räumt sie danach ab).
    /// </summary>
    internal static async Task PrepareAsync(SqlConnection connection, SqlTransaction? tx, CancellationToken ct)
    {
        await using var create = new SqlCommand("""
            IF OBJECT_ID('tempdb..#dead') IS NOT NULL DROP TABLE #dead;
            IF OBJECT_ID('tempdb..#doomed') IS NOT NULL DROP TABLE #doomed;
            IF OBJECT_ID('tempdb..#part') IS NOT NULL DROP TABLE #part;
            CREATE TABLE #part (id uniqueidentifier PRIMARY KEY, group_id uniqueidentifier NOT NULL);
            CREATE TABLE #dead (id uniqueidentifier PRIMARY KEY);
            CREATE TABLE #doomed (id uniqueidentifier PRIMARY KEY);
            """, connection, tx);
        await create.ExecuteNonQueryAsync(ct);
    }

    /// <summary>Der Text der beiden Schritte — Api.Tests prüft, dass jede Tabelle mit einem Fremdschlüssel auf einen Bereich darin vorkommt.</summary>
    internal static string Text => Areas + Roles;

    /// <summary>
    /// 2026-12-23 — P0.5 (B16, Entscheidung 4: „was jemand nur für sich behielt, bleibt seins") — EIN STAPEL, DER BLEIBT
    /// (Bedingung über <c>b</c> = <c>app.learn_batch</c>; braucht <c>#dead</c>, <c>#doomed</c>, <c>#libs</c>). Ein Lernender,
    /// der in einem sterbenden Bereich lernte (einer Klasse, einem Kurs), verliert seinen eigenen Fortschritt nicht: der
    /// Stapel ist für ihn selbst versiegelt (<c>key_for_holder</c>, sein RSA- oder P-256-Schlüssel), unabhängig vom Bereich.
    /// Er bleibt, wenn
    /// <code>
    ///   der Bereich stirbt, die Baza nicht           (stirbt die Baza, gibt es nichts mehr, worauf er sich bezieht)
    ///   er eine Person hat, die bleibt               (ein Konto; nie eine Person eines gelöschten Kontos)
    ///   oder einen Platz, der bleibt                 (ein Platz eines anderen Bereichs; die Plätze DES Bereichs gehen mit ihm —
    ///                                                 ohne Platz öffnet niemand mehr den Schlüssel, auch der Mensch nicht)
    ///   und kein Hinweis an die Autoren ist          (flags, counts gehören der Baza, nicht dem Lernenden)
    /// </code>
    /// Die Vorschau des Löschens zählt mit derselben Bedingung (<c>AreaDeletion</c>), was bleibt.
    /// </summary>
    internal const string KeptBatch = """
        (b.area_id IN (SELECT id FROM #dead)
         AND b.library_id NOT IN (SELECT id FROM #libs)
         AND b.kind NOT IN (N'flags', N'counts')
         AND ((b.holder_role_id IS NOT NULL AND b.holder_role_id NOT IN (SELECT id FROM #doomed))
              OR (b.holder_access_id IS NOT NULL
                  AND b.holder_access_id NOT IN (SELECT x.id FROM app.access x WHERE x.area_id IN (SELECT id FROM #dead)))))
        """;

    /// <summary>Die Bereiche in <c>#dead</c> löschen, mit allem, was an ihnen hängt.</summary>
    internal static async Task AreasAsync(SqlConnection connection, SqlTransaction tx, DateTimeOffset now, Leftovers left, CancellationToken ct)
    {
        await PruneSealsAsync(connection, tx, ct);
        await ContactRules.LinksGoAsync(connection, tx, ct);
        /* 0170 — a group that goes leaves the groups it had entered, and with it what its members sent there ends. */
        await Entry.GroupsGoAsync(connection, tx, now, ct);

        /* 0170 — the pages that lose something with these areas: a file whose last place there was a part for a group stays with that group. */
        var pages = new List<Guid>();
        await using (var which = new SqlCommand("""
            SELECT p.slug_id FROM app.slug_part p JOIN app.module m ON m.id = p.module_id WHERE m.area_id IN (SELECT id FROM #dead)
            UNION SELECT w.slug_id FROM app.slug_area w WHERE w.area_id IN (SELECT id FROM #dead);
            """, connection, tx))
        {
            await using var row = await which.ExecuteReaderAsync(ct);
            while (await row.ReadAsync(ct)) pages.Add(row.GetGuid(0));
        }
        var stood = await PageFiles.StandingAsync(connection, tx, pages, ct);

        await using (var cmd = new SqlCommand(Areas, connection, tx) { CommandTimeout = 120 })
        {
            cmd.Parameters.AddWithValue("@now", now);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) left.Attachments.Add(reader.GetGuid(0));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) left.Libraries.Add(reader.GetGuid(0));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) left.Phones.Add(reader.GetGuid(0));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) left.PageImages.Add(reader.GetGuid(0));
        }
        await PageFiles.TidyAsync(connection, tx, ct);
        await PageFiles.RememberAsync(connection, tx, stood, ct);
    }

    /// <summary>Die Rollen in <c>#doomed</c> werden Grabsteine; was sie anderswo hinterlassen, geht.</summary>
    internal static async Task RolesAsync(SqlConnection connection, SqlTransaction tx, DateTimeOffset now, Leftovers left, CancellationToken ct)
    {
        await using var cmd = new SqlCommand(Roles, connection, tx) { CommandTimeout = 120 };
        cmd.Parameters.AddWithValue("@now", now);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) left.Attachments.Add(reader.GetGuid(0));
    }

    /// <summary>Nach dem Commit: die Dateien, auf die keine Zeile mehr zeigt. Bleibt eine liegen, ist sie versiegelt und ohne Zeile.</summary>
    internal static void DropFiles(IConfiguration config, Leftovers left)
    {
        foreach (var id in left.Attachments)
        {
            try { File.Delete(Chat.AttachmentFile(config, id)); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
        foreach (var id in left.Libraries) Library.DropFiles(config, id);
        foreach (var id in left.Phones) Phone.DropFiles(config, id);
        foreach (var id in left.PageImages) PageImage.DeleteFiles(config, id);
    }

    /// <summary>
    /// 0121 — eine versiegelte Seite, die AUCH an einem bleibenden Bereich hängt, verliert die Hüllen ihres
    /// Schlüssels unter den sterbenden Bereichen (wie beim Umbinden, <c>Slug.AreasAsync</c>). Eine Seite NUR
    /// sterbender Bereiche wird im Stapel geleert — samt Siegel.
    /// </summary>
    private static async Task PruneSealsAsync(SqlConnection connection, SqlTransaction tx, CancellationToken ct)
    {
        if (!await Page.SealReadyAsync(connection, ct, tx)) return;

        var dead = new HashSet<Guid>();
        var seals = new List<(Guid Slug, string Seal)>();
        await using (var cmd = new SqlCommand("""
            SELECT id FROM #dead;
            SELECT s.id, s.page_seal FROM app.slug s
             WHERE s.page_seal IS NOT NULL
               AND EXISTS (SELECT 1 FROM app.slug_area a WHERE a.slug_id = s.id AND a.area_id IN (SELECT id FROM #dead))
               AND EXISTS (SELECT 1 FROM app.slug_area a WHERE a.slug_id = s.id AND a.area_id NOT IN (SELECT id FROM #dead));
            """, connection, tx))
        await using (var reader = await cmd.ExecuteReaderAsync(ct))
        {
            while (await reader.ReadAsync(ct)) dead.Add(reader.GetGuid(0));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct)) seals.Add((reader.GetGuid(0), reader.GetString(1)));
        }

        foreach (var (slug, json) in seals)
        {
            var seal = Page.ReadSeal(json);
            if (seal is null) continue;
            var kept = seal with { Wraps = seal.Wraps.Where(w => w.Area is null || !dead.Contains(w.Area.Value)).ToList() };
            if (kept.Wraps.Count == seal.Wraps.Count || kept.Wraps.Count == 0) continue;
            await using var prune = new SqlCommand("UPDATE app.slug SET page_seal = @seal WHERE id = @slug;", connection, tx);
            prune.Parameters.AddWithValue("@seal", Page.WriteSeal(kept));
            prune.Parameters.AddWithValue("@slug", slug);
            await prune.ExecuteNonQueryAsync(ct);
        }
    }

    /// <summary>
    /// Die sterbenden Bereiche — in der Reihenfolge der Fremdschlüssel (alle ohne Kaskade). Gibt aus: die Anhänge der
    /// Gespräche, die Bibliotheken, die Bereiche mit Telefon-Dateien, die Bilder geleerter Seiten.
    /// </summary>
    private const string Areas = $"""
        SET XACT_ABORT ON;

        CREATE TABLE #keep (id uniqueidentifier PRIMARY KEY, area_id uniqueidentifier NOT NULL);
        CREATE TABLE #cals (id uniqueidentifier PRIMARY KEY);
        CREATE TABLE #items (id uniqueidentifier PRIMARY KEY);
        CREATE TABLE #mods (id uniqueidentifier PRIMARY KEY);
        CREATE TABLE #chats (id uniqueidentifier PRIMARY KEY);
        CREATE TABLE #files (id uniqueidentifier PRIMARY KEY);
        CREATE TABLE #libs (id uniqueidentifier PRIMARY KEY);
        CREATE TABLE #phone (id uniqueidentifier PRIMARY KEY);
        CREATE TABLE #seats (id uniqueidentifier PRIMARY KEY);
        CREATE TABLE #pages (id uniqueidentifier PRIMARY KEY);
        CREATE TABLE #images (id uniqueidentifier PRIMARY KEY);

        INSERT INTO #cals (id) SELECT id FROM app.calendar WHERE area_id IN (SELECT id FROM #dead);
        INSERT INTO #items (id)
        SELECT id FROM app.calendar_item
        WHERE calendar_id IN (SELECT id FROM #cals) OR visibility_area_id IN (SELECT id FROM #dead);
        INSERT INTO #mods (id) SELECT id FROM app.module WHERE area_id IN (SELECT id FROM #dead);
        -- 2026-12-06: die Plätze (Menschen mit Link, Einsendungen) der Bereiche; ihre Gespräche gehen mit denen der Bereiche.
        INSERT INTO #seats (id) SELECT id FROM app.access WHERE area_id IN (SELECT id FROM #dead);
        INSERT INTO #chats (id) SELECT id FROM app.chat
         WHERE area_id IN (SELECT id FROM #dead) OR seat_id IN (SELECT id FROM #seats);
        -- 2026-12-06: Seiten, die NUR an sterbenden Bereichen hängen, werden geleert (die Adresse bleibt, wer sie belegt hat, auch);
        -- Seiten, die auch an einem bleibenden hängen, verlieren nur diese Bindung.
        -- 0169: files that were kept when their page went (PageBin.Kept) only lose the binding: a module or a card elsewhere may
        -- still show them, and once nothing does, the daily job removes them.
        INSERT INTO #pages (id)
        SELECT DISTINCT sa.slug_id FROM app.slug_area sa
         WHERE sa.area_id IN (SELECT id FROM #dead)
           AND NOT EXISTS (SELECT 1 FROM app.slug_area o WHERE o.slug_id = sa.slug_id AND o.area_id NOT IN (SELECT id FROM #dead))
           AND NOT EXISTS (SELECT 1 FROM app.slug k WHERE k.id = sa.slug_id AND LEFT(k.path, 14) = N'removed-files/');

        -- ===== Die sterbenden Bereiche ====================================

        -- Fremdes, das nur auf sie ZEIGT, zeigt künftig ins Leere statt ins Nichts.
        UPDATE app.calendar SET visibility_area_id = NULL
         WHERE visibility_area_id IN (SELECT id FROM #dead) AND id NOT IN (SELECT id FROM #cals);
        UPDATE app.calendar_item SET reserve_area_id = NULL
         WHERE reserve_area_id IN (SELECT id FROM #dead) AND id NOT IN (SELECT id FROM #items);
        UPDATE app.resource SET reserve_area_id = NULL
         WHERE reserve_area_id IN (SELECT id FROM #dead) AND area_id NOT IN (SELECT id FROM #dead);
        UPDATE app.resource SET calendar_id = NULL
         WHERE calendar_id IN (SELECT id FROM #cals) AND area_id NOT IN (SELECT id FROM #dead);
        -- 0129 — WER GERADESTAND, ENDET SICHTBAR, und nichts davon wird gelöscht: Datensätze mit Heimat
        -- in einem sterbenden Bereich werden geschlossen und ihre Anschlüsse enden überall; die
        -- Anschlüsse sterbender Bereiche enden auch. Wo die Kette abreisst, steht es in
        -- area_parent_ended — damit „wer stand am Tag X dafür gerade" eine Antwort behält. Die
        -- Bereiche, die so niemanden mehr haben, nehmen nichts mehr an, bis jemand geradesteht.
        UPDATE app.controller_attachment
           SET state = N'ended', ended_at = @now, ended_reason = N'home-deleted'
         WHERE state = N'live'
           AND controller_id IN (SELECT id FROM app.data_controller WHERE home_area_id IN (SELECT id FROM #dead) AND closed_at IS NULL);
        UPDATE app.controller_attachment
           SET state = N'ended', ended_at = @now, ended_reason = N'area-deleted'
         WHERE state = N'live' AND area_id IN (SELECT id FROM #dead);
        UPDATE app.controller_attachment
           SET state = N'cancelled', decided_at = @now
         WHERE state IN (N'asked', N'offered')
           AND (area_id IN (SELECT id FROM #dead)
                OR controller_id IN (SELECT id FROM app.data_controller WHERE home_area_id IN (SELECT id FROM #dead)));
        UPDATE app.data_controller SET closed_at = @now, closed_reason = N'home-deleted'
         WHERE home_area_id IN (SELECT id FROM #dead) AND closed_at IS NULL;
        INSERT INTO app.area_parent_ended (area_id, parent_area_id, ended_at)
        SELECT a.id, a.parent_area_id, @now FROM app.area a
         WHERE a.parent_area_id IS NOT NULL
           AND (a.parent_area_id IN (SELECT id FROM #dead) OR a.id IN (SELECT id FROM #dead));
        UPDATE app.slug SET controller_area_id = NULL WHERE controller_area_id IN (SELECT id FROM #dead);
        -- 0133 — Profile, die in einem sterbenden Bereich veröffentlichten: dorthin geht nichts mehr, und die
        -- Wizytówka unter seinem Schlüssel öffnet niemand mehr. Fragen unter seinem Schlüssel ebenso. (Ein
        -- Baustein nur für seine Menschen bleibt so: ohne sie sieht ihn niemand ausser dem, der die Seite führt.)
        -- Dynamisch: vor 0133 fehlen Tabelle und Spalte, und eine fehlende liesse den ganzen Stapel nicht übersetzen.
        IF OBJECT_ID('app.area_profile', 'U') IS NOT NULL
            EXEC sp_executesql N'
                UPDATE app.area_profile SET publish_area_id = NULL WHERE publish_area_id IN (SELECT id FROM #dead);
                UPDATE app.area_profile SET card_sealed = NULL, card_area_id = NULL, card_epoch = NULL WHERE card_area_id IN (SELECT id FROM #dead);';
        IF COL_LENGTH('app.module', 'label_area_id') IS NOT NULL
            EXEC sp_executesql N'UPDATE app.module SET label_area_id = NULL WHERE label_area_id IN (SELECT id FROM #dead);';
        -- Ein Zertifikat, das eine Zusage befugte, bleibt (zurückgenommen) — sonst liesse sich die Unterschrift nicht mehr prüfen.
        UPDATE app.certificate SET revoked_at = COALESCE(revoked_at, @now)
         WHERE id IN (SELECT certificate_id FROM app.controller_attachment WHERE certificate_id IS NOT NULL)
           AND (scope_id IN (SELECT id FROM #dead) OR subject_role_id IN (SELECT id FROM #doomed));

        UPDATE app.area SET parent_area_id = NULL
         WHERE parent_area_id IN (SELECT id FROM #dead) AND id NOT IN (SELECT id FROM #dead);
        UPDATE app.module SET extends_id = NULL
         WHERE extends_id IN (SELECT id FROM #mods) AND id NOT IN (SELECT id FROM #mods);
        -- 0070: ein Teil eines sterbenden Termins, der selbst bleibt, wird ein eigener Termin.
        UPDATE app.calendar_item SET parent_item_id = NULL
         WHERE parent_item_id IN (SELECT id FROM #items) AND id NOT IN (SELECT id FROM #items);

        -- Termine
        -- 0132: Einträge an Vorkommen (die Intentionen sind dorthin gezogen), Werte und Schemata unter toten Bereichen.
        IF OBJECT_ID(N'app.occurrence_record', N'U') IS NOT NULL
        BEGIN
            DELETE FROM app.mass_intention_field
             WHERE intention_id IN (SELECT id FROM app.occurrence_record WHERE item_id IN (SELECT id FROM #items));
            DELETE FROM app.mass_intention
             WHERE id IN (SELECT id FROM app.occurrence_record WHERE item_id IN (SELECT id FROM #items));
            DELETE FROM app.occurrence_record_value
             WHERE record_id IN (SELECT id FROM app.occurrence_record WHERE item_id IN (SELECT id FROM #items))
                OR area_id IN (SELECT id FROM #dead);
            DELETE FROM app.occurrence_record WHERE item_id IN (SELECT id FROM #items);
            DELETE FROM app.calendar_value WHERE item_id IN (SELECT id FROM #items) OR area_id IN (SELECT id FROM #dead);
            -- Als eigener Stapel: vor 0132 gibt es die Spalte nicht, und der ganze Text liesse sich sonst nicht übersetzen.
            EXEC sp_executesql N'UPDATE app.calendar_item SET scheme_id = NULL
             WHERE scheme_id IN (SELECT id FROM app.calendar_doc WHERE area_id IN (SELECT id FROM #dead));';
            DELETE FROM app.calendar_doc WHERE area_id IN (SELECT id FROM #dead);
        END
        DELETE FROM app.mass_intention_field
         WHERE intention_id IN (SELECT id FROM app.mass_intention WHERE item_id IN (SELECT id FROM #items))
            OR area_id IN (SELECT id FROM #dead);
        DELETE FROM app.mass_intention    WHERE item_id IN (SELECT id FROM #items);
        DELETE FROM app.calendar_presence WHERE item_id IN (SELECT id FROM #items);
        DELETE FROM app.calendar_field    WHERE item_id IN (SELECT id FROM #items) OR area_id IN (SELECT id FROM #dead);
        DELETE FROM app.calendar_exception WHERE item_id IN (SELECT id FROM #items);
        DELETE FROM app.offer_state
         WHERE item_id IN (SELECT id FROM #items)
            OR resource_id IN (SELECT id FROM app.resource WHERE area_id IN (SELECT id FROM #dead));
        DELETE FROM app.claim
         WHERE item_id IN (SELECT id FROM #items)
            OR resource_id IN (SELECT id FROM app.resource WHERE area_id IN (SELECT id FROM #dead));
        DELETE FROM app.slot_booking WHERE item_id IN (SELECT id FROM #items);
        DELETE FROM app.slot_request WHERE item_id IN (SELECT id FROM #items);
        DELETE FROM app.item_slot    WHERE item_id IN (SELECT id FROM #items);

        -- Dinge: Kinder vor Eltern (ein Zimmer zeigt auf sein Haus).
        WHILE EXISTS (SELECT 1 FROM app.resource WHERE area_id IN (SELECT id FROM #dead))
            DELETE FROM app.resource
             WHERE area_id IN (SELECT id FROM #dead)
               AND id NOT IN (SELECT parent_id FROM app.resource WHERE parent_id IS NOT NULL);

        DELETE FROM app.calendar_item WHERE id IN (SELECT id FROM #items);
        DELETE FROM app.calendar      WHERE id IN (SELECT id FROM #cals);

        -- Gespräche
        DELETE FROM app.chat_mark
         WHERE message_id IN (SELECT id FROM app.chat_message WHERE chat_id IN (SELECT id FROM #chats));
        INSERT INTO #files (id) SELECT id FROM app.chat_attachment WHERE chat_id IN (SELECT id FROM #chats);
        DELETE FROM app.chat_attachment WHERE chat_id IN (SELECT id FROM #chats);
        DELETE FROM app.chat_presence WHERE chat_id IN (SELECT id FROM #chats);
        DELETE FROM app.chat_preference
         WHERE scope_id IN (SELECT id FROM #chats) OR scope_id IN (SELECT id FROM #dead);
        DELETE FROM app.chat_message_version
         WHERE message_id IN (SELECT id FROM app.chat_message WHERE chat_id IN (SELECT id FROM #chats));
        -- 0080/0081: Formulare an einer Rozmowa oder an „Napisz do nas" (Audience) — von beiden Seiten her.
        DELETE FROM app.audience_form
         WHERE (subject_kind = N'chat' AND subject_id IN (SELECT id FROM #chats))
            OR (subject_kind = N'module' AND subject_id IN (SELECT id FROM #mods))
            OR module_id IN (SELECT id FROM #mods);
        DELETE FROM app.chat_read     WHERE chat_id IN (SELECT id FROM #chats);
        DELETE FROM app.chat_seat_key WHERE chat_id IN (SELECT id FROM #chats);
        DELETE FROM app.chat_message  WHERE chat_id IN (SELECT id FROM #chats);
        -- 0068: die Themen gehören zur Rozmowa.
        DELETE FROM app.topic WHERE chat_id IN (SELECT id FROM #chats);
        DELETE FROM app.chat          WHERE id IN (SELECT id FROM #chats);

        -- Aufgaben
        DELETE FROM app.task_done WHERE task_id IN (SELECT id FROM app.task WHERE area_id IN (SELECT id FROM #dead));
        DELETE FROM app.task      WHERE area_id IN (SELECT id FROM #dead);

        -- Bibliotheken (0064) — mit allem, was darin steht, auch dem Veröffentlichten
        INSERT INTO #libs (id) SELECT id FROM app.library WHERE area_id IN (SELECT id FROM #dead);

        -- 0109: Cogita — Sitzungen der sterbenden Bereiche, Antworten, Fassungen und Dateien ihrer Bibliotheken.
        DELETE FROM app.cogita_game_position WHERE session_id IN (SELECT id FROM app.cogita_session WHERE area_id IN (SELECT id FROM #dead));
        DELETE FROM app.cogita_game_state    WHERE session_id IN (SELECT id FROM app.cogita_session WHERE area_id IN (SELECT id FROM #dead));
        DELETE FROM app.cogita_session_key   WHERE session_id IN (SELECT id FROM app.cogita_session WHERE area_id IN (SELECT id FROM #dead));
        DELETE FROM app.cogita_session_event WHERE session_id IN (SELECT id FROM app.cogita_session WHERE area_id IN (SELECT id FROM #dead));
        DELETE FROM app.cogita_session       WHERE area_id IN (SELECT id FROM #dead);
        UPDATE app.cogita_session SET library_id = NULL WHERE library_id IN (SELECT id FROM #libs);
        -- 2026-12-23 — P0.5 (B16, Entscheidung 4): DER EIGENE FORTSCHRITT BLEIBT BEIM LERNENDEN ({nameof(KeptBatch)}).
        -- Er zieht um, ohne neu versiegelt zu werden: in den eigenen Bereich der Person, sonst (noch keiner) in den Bereich
        -- der Baza — wie der Browser ohne eigenen Bereich auch schickt (answersTo.ts) —, ein Platz in seinen Bereich. Nur der
        -- Schlüssel für den sterbenden Bereich (key_for_area, area_epoch) geht: seine Przyjęcia und Epochen gibt es danach
        -- nicht mehr, und niemand anderes soll den Stapel an seinem neuen Ort öffnen. Die eigene Liste fragt nur nach dem
        -- Halter (Cogita.OwnBatchesCommand), sie findet ihn dort wie vorher.
        INSERT INTO #keep (id, area_id)
        SELECT z.id, z.dest FROM (
            SELECT b.id, COALESCE(
                       (SELECT TOP 1 p.id FROM app.area p
                         WHERE b.holder_role_id IS NOT NULL AND p.personal_role_id = b.holder_role_id AND p.id NOT IN (SELECT id FROM #dead)),
                       (SELECT x.area_id FROM app.access x
                         WHERE x.id = b.holder_access_id AND x.area_id NOT IN (SELECT id FROM #dead)),
                       (SELECT l.area_id FROM app.library l
                         WHERE l.id = b.library_id AND l.area_id NOT IN (SELECT id FROM #dead))) AS dest
              FROM app.learn_batch b
             WHERE {KeptBatch}) z
         WHERE z.dest IS NOT NULL;
        UPDATE b SET b.area_id = k.area_id, b.key_for_area = NULL
          FROM app.learn_batch b JOIN #keep k ON k.id = b.id;
        IF COL_LENGTH('app.learn_batch', 'area_epoch') IS NOT NULL
            EXEC sp_executesql N'UPDATE app.learn_batch SET area_epoch = NULL WHERE id IN (SELECT id FROM #keep);';
        -- Was nicht bleibt: Stapel gelöschter Personen und der Plätze des Bereichs, Hinweise, alles zu einer sterbenden Baza.
        DELETE FROM app.learn_batch WHERE area_id IN (SELECT id FROM #dead) OR library_id IN (SELECT id FROM #libs);
        DELETE FROM app.learn_due   WHERE library_id IN (SELECT id FROM #libs);
        DELETE FROM app.library_entry_version WHERE entry_id IN (SELECT id FROM app.library_entry WHERE library_id IN (SELECT id FROM #libs));
        DELETE FROM app.library_file          WHERE library_id IN (SELECT id FROM #libs);
        IF OBJECT_ID(N'app.library_moved', N'U') IS NOT NULL DELETE FROM app.library_moved WHERE from_library_id IN (SELECT id FROM #libs);
        -- 0158: versions an entry left in a dying collection when it moved on.
        IF OBJECT_ID(N'app.library_entry_version_left', N'U') IS NOT NULL DELETE FROM app.library_entry_version_left WHERE from_library_id IN (SELECT id FROM #libs);
        -- 0143: halbe Importe in eine sterbende Bibliothek (ohne Fremdschlüssel).
        IF OBJECT_ID(N'app.library_save_stage', N'U') IS NOT NULL DELETE FROM app.library_save_stage WHERE library_id IN (SELECT id FROM #libs);
        -- 2026-12-06: andere Bereiche, die sich eine sterbende Baza merkten (ein Kurs, eine Klasse), merken sich nichts mehr.
        IF OBJECT_ID(N'app.area_import_key', N'U') IS NOT NULL
            DELETE FROM app.area_import_key
             WHERE item_kind = N'library' AND ref_id IN (SELECT id FROM #libs) AND area_id NOT IN (SELECT id FROM #dead);

        DELETE FROM app.library_public_ref
         WHERE entry_id IN (SELECT e.id FROM app.library_entry e JOIN app.library l ON l.id = e.library_id WHERE l.area_id IN (SELECT id FROM #dead))
            OR ref_id   IN (SELECT e.id FROM app.library_entry e JOIN app.library l ON l.id = e.library_id WHERE l.area_id IN (SELECT id FROM #dead));
        DELETE FROM app.library_entry WHERE library_id IN (SELECT id FROM app.library WHERE area_id IN (SELECT id FROM #dead));
        DELETE FROM app.library       WHERE area_id IN (SELECT id FROM #dead);

        -- Adressen und Haushalte (0071): das Verzeichnis eines Gebiets geht mit ihm.
        DELETE FROM app.household     WHERE area_id IN (SELECT id FROM #dead)
                                         OR place_id IN (SELECT id FROM app.address_place WHERE area_id IN (SELECT id FROM #dead));
        DELETE FROM app.address_place WHERE area_id IN (SELECT id FROM #dead);

        -- 0114: das Telefon — Kontakte, das Archiv der SMS und seine Dateien (die Ordner gehen nach dem Commit);
        -- 0116: was im Browser für das Telefon zum Senden wartet. Bewacht: ohne die Migration fehlen die Tabellen,
        -- und ein Konto muss sich trotzdem löschen lassen.
        IF OBJECT_ID('app.phone_file', 'U') IS NOT NULL
        BEGIN
            INSERT INTO #phone (id) SELECT DISTINCT area_id FROM app.phone_file WHERE area_id IN (SELECT id FROM #dead);
            DELETE FROM app.phone_file      WHERE area_id IN (SELECT id FROM #dead);
            DELETE FROM app.phone_sms_batch WHERE area_id IN (SELECT id FROM #dead);
            DELETE FROM app.phone_contact   WHERE area_id IN (SELECT id FROM #dead);
        END
        IF OBJECT_ID('app.phone_outbox', 'U') IS NOT NULL
            DELETE FROM app.phone_outbox WHERE area_id IN (SELECT id FROM #dead);
        -- 0117: Pliki przez link — die Dateien liegen im Ordner des Bereichs und gehen mit ihm.
        IF OBJECT_ID('app.phone_share', 'U') IS NOT NULL
        BEGIN
            INSERT INTO #phone (id) SELECT DISTINCT area_id FROM app.phone_share
             WHERE area_id IN (SELECT id FROM #dead) AND area_id NOT IN (SELECT id FROM #phone);
            DELETE FROM app.phone_share WHERE area_id IN (SELECT id FROM #dead);
        END
        -- 0125: Połączenia, die Pliki przez link anlegen (Thunderbird) — die eines toten Bereichs; ihre Links in
        -- Bereichen, die bleiben, gelten weiter, nur ohne lesbares Etikett. (Die eines gelöschten KONTOS gehen dort.)
        -- Dynamisch: vor der Migration fehlt die SPALTE `device_id`, und eine fehlende Spalte liesse den ganzen
        -- Stapel nicht übersetzen.
        IF OBJECT_ID('app.phone_share_device', 'U') IS NOT NULL
            EXEC sp_executesql N'
                UPDATE app.phone_share SET device_id = NULL
                 WHERE device_id IN (SELECT id FROM app.phone_share_device WHERE area_id IN (SELECT id FROM #dead));
                DELETE FROM app.phone_share_device WHERE area_id IN (SELECT id FROM #dead);';
        -- 0118: Lampy — die Geräte und ihre Sygnały gehen mit dem Bereich.
        IF OBJECT_ID('app.phone_lamp', 'U') IS NOT NULL
            DELETE FROM app.phone_lamp WHERE area_id IN (SELECT id FROM #dead);

        -- 2026-12-06 — Seiten: Bausteine sterbender Bereiche verschwinden von jeder Seite; Seiten nur sterbender
        -- Bereiche werden geleert (Inhalt, Bausteine, Menü, Bilder, Siegel, Aussehen), damit eine Seite mit Zugang
        -- nicht ungebunden — öffentlich — dasteht. Eine andere Seite, die ihr Menü übernahm, behält eine Abschrift.
        DELETE FROM app.slug_part WHERE module_id IN (SELECT id FROM #mods) OR slug_id IN (SELECT id FROM #pages);
        UPDATE m SET menu = u.menu, uses_slug_id = NULL, updated_at = @now
          FROM app.slug_menu m JOIN app.slug_menu u ON u.slug_id = m.uses_slug_id
         WHERE m.uses_slug_id IN (SELECT id FROM #pages) AND m.slug_id NOT IN (SELECT id FROM #pages) AND u.menu IS NOT NULL;
        DELETE FROM app.slug_menu WHERE slug_id IN (SELECT id FROM #pages) OR uses_slug_id IN (SELECT id FROM #pages);
        DELETE FROM app.access_slug WHERE slug_id IN (SELECT id FROM #pages);
        INSERT INTO #images (id) SELECT id FROM app.page_image WHERE slug_id IN (SELECT id FROM #pages);
        DELETE FROM app.slug_page WHERE slug_id IN (SELECT id FROM #pages);
        DELETE FROM app.page_image WHERE id IN (SELECT id FROM #images);
        UPDATE app.slug SET page_logic = NULL, page_mode = NULL, page_theme = NULL, page_subject = NULL, page_seal = NULL
         WHERE id IN (SELECT id FROM #pages);
        DELETE FROM app.slug_area WHERE area_id IN (SELECT id FROM #dead);

        -- Formulare und Bausteine (0098: mit dem, was zu ihren Aufgaben gesagt wurde)
        DELETE FROM app.task_answer
         WHERE step_id IN (SELECT id FROM app.form_step
                            WHERE module_id IN (SELECT id FROM #mods) OR area_id IN (SELECT id FROM #dead))
            OR registration_id IN (SELECT id FROM app.registration WHERE part_id IN (SELECT id FROM #mods));
        DELETE FROM app.task_day
         WHERE step_id IN (SELECT id FROM app.form_step
                            WHERE module_id IN (SELECT id FROM #mods) OR area_id IN (SELECT id FROM #dead))
            OR registration_id IN (SELECT id FROM app.registration WHERE part_id IN (SELECT id FROM #mods));
        -- 0099: was zu den Terminen gesagt wurde, und die Funktionen darin
        DELETE FROM app.task_presence
         WHERE step_id IN (SELECT id FROM app.form_step
                            WHERE module_id IN (SELECT id FROM #mods) OR area_id IN (SELECT id FROM #dead))
            OR registration_id IN (SELECT id FROM app.registration WHERE part_id IN (SELECT id FROM #mods));
        DELETE FROM app.task_duty
         WHERE step_id IN (SELECT id FROM app.form_step
                            WHERE module_id IN (SELECT id FROM #mods) OR area_id IN (SELECT id FROM #dead));
        DELETE FROM app.step_mark
         WHERE step_id IN (SELECT id FROM app.form_step
                            WHERE module_id IN (SELECT id FROM #mods) OR area_id IN (SELECT id FROM #dead))
            OR registration_id IN (SELECT id FROM app.registration WHERE part_id IN (SELECT id FROM #mods));
        DELETE FROM app.form_step
         WHERE module_id IN (SELECT id FROM #mods) OR area_id IN (SELECT id FROM #dead);
        DELETE FROM app.value_check
         WHERE registration_id IN (SELECT id FROM app.registration WHERE part_id IN (SELECT id FROM #mods))
            OR field_id IN (SELECT id FROM app.slug_field
                             WHERE part_id IN (SELECT id FROM #mods)
                                OR area_id IN (SELECT id FROM #dead) OR label_area_id IN (SELECT id FROM #dead));
        DELETE FROM app.registration_value
         WHERE registration_id IN (SELECT id FROM app.registration WHERE part_id IN (SELECT id FROM #mods))
            OR field_id IN (SELECT id FROM app.slug_field
                             WHERE part_id IN (SELECT id FROM #mods)
                                OR area_id IN (SELECT id FROM #dead) OR label_area_id IN (SELECT id FROM #dead));
        -- 0091 — ein Rollenzugang „über ein Formular", das geht, bleibt — nur ohne das Formular.
        UPDATE app.access_role SET module_id = NULL WHERE module_id IN (SELECT id FROM #mods);
        -- 0120 — Rollen und virtuelle Bereiche sterbender Formulare; ein Kleinbereich, den noch
        -- jemand hält (ein Platz), bleibt als gewöhnlicher Bereich stehen. Bewacht: ohne die
        -- Migration fehlen die Tabellen, und ein Konto muss sich trotzdem löschen lassen.
        IF OBJECT_ID(N'app.area_instance', N'U') IS NOT NULL
        BEGIN
            DELETE FROM app.area_instance
             WHERE area_id IN (SELECT id FROM #dead) OR virtual_area_id IN (SELECT id FROM #dead)
                OR virtual_area_id IN (SELECT area_id FROM app.virtual_area WHERE module_id IN (SELECT id FROM #mods))
                OR registration_id IN (SELECT id FROM app.registration WHERE part_id IN (SELECT id FROM #mods));
            DELETE FROM app.virtual_area WHERE area_id IN (SELECT id FROM #dead) OR module_id IN (SELECT id FROM #mods);
            DELETE FROM app.module_role  WHERE module_id IN (SELECT id FROM #mods);
        END
        -- 0170, block GROUP RULES: how one enters the dead groups, which parts they had, and who entered with which answer. An entry
        -- goes with its form or with its personal link too. Guarded: without the migration the tables are missing.
        IF OBJECT_ID(N'app.group_person', N'U') IS NOT NULL
        BEGIN
            DELETE FROM app.group_agreement
             WHERE registration_id IN (SELECT id FROM app.registration WHERE part_id IN (SELECT id FROM #mods))
                OR registration_id IN (SELECT registration_id FROM app.group_person
                                        WHERE area_id IN (SELECT id FROM #dead) OR access_id IN (SELECT id FROM #seats));
            DELETE FROM app.group_cleared
             WHERE registration_id IN (SELECT id FROM app.registration WHERE part_id IN (SELECT id FROM #mods))
                OR registration_id IN (SELECT registration_id FROM app.group_person
                                        WHERE area_id IN (SELECT id FROM #dead) OR access_id IN (SELECT id FROM #seats));
            DELETE FROM app.group_through
             WHERE member_id IN (SELECT id FROM #seats)
                OR through_id IN (SELECT registration_id FROM app.group_person
                                   WHERE area_id IN (SELECT id FROM #dead) OR group_id IN (SELECT id FROM #dead) OR access_id IN (SELECT id FROM #seats));
            DELETE FROM app.group_person
             WHERE area_id IN (SELECT id FROM #dead) OR access_id IN (SELECT id FROM #seats)
                OR registration_id IN (SELECT id FROM app.registration WHERE part_id IN (SELECT id FROM #mods));
            UPDATE app.group_entry SET form_id = NULL WHERE form_id IN (SELECT id FROM #mods);
            DELETE FROM app.group_entry_version WHERE area_id IN (SELECT id FROM #dead);
            DELETE FROM app.group_part  WHERE area_id IN (SELECT id FROM #dead) OR group_id IN (SELECT id FROM #dead);
            DELETE FROM app.group_entry WHERE area_id IN (SELECT id FROM #dead);
        END
        UPDATE app.registration SET base_id = NULL
         WHERE base_id IN (SELECT id FROM app.registration WHERE part_id IN (SELECT id FROM #mods))
           AND part_id NOT IN (SELECT id FROM #mods);
        DELETE FROM app.registration WHERE part_id IN (SELECT id FROM #mods);
        DELETE FROM app.slug_field
         WHERE part_id IN (SELECT id FROM #mods)
            OR area_id IN (SELECT id FROM #dead) OR label_area_id IN (SELECT id FROM #dead);
        DELETE FROM app.form_design WHERE module_id IN (SELECT id FROM #mods) OR area_id IN (SELECT id FROM #dead);
        DELETE FROM app.module      WHERE id IN (SELECT id FROM #mods);

        -- Was sonst am Bereich hängt
        -- 0097 — eine Gruppe von Formularen gehört ihrem Bereich; ihre Formulare anderswo stehen danach lose.
        UPDATE app.module SET form_group_id = NULL, group_position = NULL
         WHERE form_group_id IN (SELECT id FROM app.form_group WHERE area_id IN (SELECT id FROM #dead));
        DELETE FROM app.form_group       WHERE area_id IN (SELECT id FROM #dead);
        DELETE FROM app.intake           WHERE area_id IN (SELECT id FROM #dead);
        -- 2026-12-23 (Phase 0) — die Vergleiche der beiden Kopien (Plätze, Annahme, Wurzel) gehören ihrem Bereich; ohne ihn belegen sie nichts.
        IF OBJECT_ID('app.move_check', 'U') IS NOT NULL DELETE FROM app.move_check WHERE area_id IN (SELECT id FROM #dead);
        DELETE FROM app.person_release   WHERE area_id IN (SELECT id FROM #dead);
        DELETE FROM app.area_member_name WHERE area_id IN (SELECT id FROM #dead);
        DELETE FROM app.area_controller  WHERE area_id IN (SELECT id FROM #dead);
        DELETE FROM app.topic_message
         WHERE topic_id IN (SELECT id FROM app.topic WHERE area_id IN (SELECT id FROM #dead))
            OR message_id IN (SELECT id FROM app.message WHERE area_id IN (SELECT id FROM #dead));
        DELETE FROM app.topic      WHERE area_id IN (SELECT id FROM #dead);
        DELETE FROM app.message    WHERE area_id IN (SELECT id FROM #dead);
        DELETE FROM app.attachment WHERE area_id IN (SELECT id FROM #dead);

        -- 2026-12-06 — die Plätze: was sie in bleibenden Gesprächen schrieben, ihr Lernstand und ihre Schlüssel gehen;
        -- wo eine bleibende Zeile sie nur nennt, nennt sie sie nicht mehr (oder geht, wenn sie ohne sie nichts ist).
        DELETE FROM app.chat_mark
         WHERE message_id IN (SELECT id FROM app.chat_message WHERE author_access_id IN (SELECT id FROM #seats));
        DELETE FROM app.chat_message_version
         WHERE message_id IN (SELECT id FROM app.chat_message WHERE author_access_id IN (SELECT id FROM #seats));
        DELETE FROM app.chat_message WHERE author_access_id IN (SELECT id FROM #seats);
        UPDATE app.topic SET created_by_access_id = NULL WHERE created_by_access_id IN (SELECT id FROM #seats);
        UPDATE app.claim SET access_id = NULL WHERE access_id IN (SELECT id FROM #seats) AND role_id IS NOT NULL;
        -- 0169: a note "this booking is theirs" goes with the link; the booking (a name the office entered) stays.
        IF COL_LENGTH('app.claim', 'noted_at') IS NOT NULL
            EXEC sp_executesql N'UPDATE app.claim SET noted_access_id = NULL, noted_at = NULL WHERE noted_access_id IN (SELECT id FROM #seats);';
        DELETE FROM app.claim WHERE access_id IN (SELECT id FROM #seats);
        UPDATE app.slot_booking SET access_id = NULL WHERE access_id IN (SELECT id FROM #seats) AND role_id IS NOT NULL;
        DELETE FROM app.slot_booking WHERE access_id IN (SELECT id FROM #seats);
        UPDATE app.slot_request SET asked_by_access_id = NULL WHERE asked_by_access_id IN (SELECT id FROM #seats) AND asked_by_role_id IS NOT NULL;
        DELETE FROM app.slot_request WHERE asked_by_access_id IN (SELECT id FROM #seats);
        UPDATE app.item_slot SET host_access_id = NULL WHERE host_access_id IN (SELECT id FROM #seats);
        UPDATE app.registration SET access_id = NULL WHERE access_id IN (SELECT id FROM #seats);
        DELETE FROM app.learn_batch WHERE holder_access_id IN (SELECT id FROM #seats);
        DELETE FROM app.learn_due   WHERE holder_access_id IN (SELECT id FROM #seats);
        DELETE FROM app.cogita_session_event WHERE author_access_id IN (SELECT id FROM #seats);
        DELETE FROM app.cogita_session_key   WHERE access_id IN (SELECT id FROM #seats);
        DELETE FROM app.chat_seat_key  WHERE access_id IN (SELECT id FROM #seats);
        DELETE FROM app.seat_identity  WHERE access_id IN (SELECT id FROM #seats);
        DELETE FROM app.access_slug    WHERE access_id IN (SELECT id FROM #seats);
        DELETE FROM app.access_role    WHERE access_id IN (SELECT id FROM #seats);
        DELETE FROM app.access_holder  WHERE access_id IN (SELECT id FROM #seats);
        DELETE FROM app.access_grant   WHERE access_id IN (SELECT id FROM #seats);
        DELETE FROM app.access         WHERE id IN (SELECT id FROM #seats);

        DELETE FROM app.access_grant WHERE area_id IN (SELECT id FROM #dead);
        DELETE FROM app.certificate WHERE scope_kind = N'area' AND scope_id IN (SELECT id FROM #dead)
           AND id NOT IN (SELECT certificate_id FROM app.controller_attachment WHERE certificate_id IS NOT NULL);
        DELETE FROM app.key_grant   WHERE key_kind IN (N'epoch', N'shared_view') AND key_ref IN (SELECT id FROM #dead);
        DELETE FROM app.area_epoch  WHERE area_id IN (SELECT id FROM #dead);
        DELETE FROM app.area        WHERE id IN (SELECT id FROM #dead);

        SELECT id FROM #files;
        SELECT id FROM #libs;
        SELECT id FROM #phone;
        SELECT id FROM #images;
        """;

    /// <summary>
    /// Was die Rollen in <c>#doomed</c> anderswo hinterlassen — und die Rollen selbst als Grabsteine. Gibt die
    /// Anhänge aus, die sie hochgeladen hatten.
    /// </summary>
    private const string Roles = """
        SET XACT_ABORT ON;

        CREATE TABLE #files (id uniqueidentifier PRIMARY KEY);

        -- 0109: die eigenen Fortschritte gehen mit; in fremden Sitzungen, was die Rollen schrieben.
        DELETE FROM app.learn_batch WHERE holder_role_id IN (SELECT id FROM #doomed);
        DELETE FROM app.learn_due   WHERE holder_role_id IN (SELECT id FROM #doomed);
        DELETE FROM app.cogita_session_event
         WHERE author_role_id IN (SELECT id FROM #doomed) OR author_person_id IN (SELECT id FROM #doomed);

        -- 0170, block GROUP RULES: whoever goes shows no name in a group any more and is no longer in it; what they once agreed to
        -- stays with their answers until an administrator deletes those.
        IF OBJECT_ID(N'app.group_person', N'U') IS NOT NULL
        BEGIN
            -- A group whose leading role goes is in the other groups no longer, and what its members sent there ends with it.
            UPDATE m SET name_sealed = NULL, shown_sealed = NULL, shown_epoch = NULL, agreed_version = NULL, ended_at = @now
              FROM app.group_person m JOIN app.group_person g ON g.registration_id = m.through_id
             WHERE m.ended_at IS NULL AND g.role_id IN (SELECT id FROM #doomed);
            DELETE FROM app.group_through WHERE member_id IN (SELECT id FROM #doomed);
            UPDATE app.group_person
               SET role_id = NULL, name_sealed = NULL, shown_sealed = NULL, shown_epoch = NULL, agreed_version = NULL,
                   ended_at = COALESCE(ended_at, @now)
             WHERE role_id IN (SELECT id FROM #doomed);
        END

        DELETE FROM app.person_release   WHERE role_id IN (SELECT id FROM #doomed);
        DELETE FROM app.person_value     WHERE role_id IN (SELECT id FROM #doomed);
        DELETE FROM app.area_member_name WHERE role_id IN (SELECT id FROM #doomed);
        DELETE FROM app.calendar_presence WHERE role_id IN (SELECT id FROM #doomed);
        UPDATE app.mass_intention SET celebrant_role_id = NULL WHERE celebrant_role_id IN (SELECT id FROM #doomed);
        -- 0132: wer an einem Eintrag hing (wer odprawia, wer sich angemeldet hat), hängt dort nicht mehr.
        IF OBJECT_ID(N'app.occurrence_record', N'U') IS NOT NULL
            UPDATE app.occurrence_record SET role_id = NULL WHERE role_id IN (SELECT id FROM #doomed);

        -- Künftige Buchungen geben den Platz frei; vergangene sind Geschichte der Gemeinschaft.
        DELETE FROM app.claim        WHERE role_id IN (SELECT id FROM #doomed) AND ends_at > @now;
        IF COL_LENGTH('app.claim', 'noted_at') IS NOT NULL
            EXEC sp_executesql N'UPDATE app.claim SET noted_role_id = NULL, noted_at = NULL WHERE noted_role_id IN (SELECT id FROM #doomed);';
        DELETE FROM app.slot_booking WHERE role_id IN (SELECT id FROM #doomed) AND occurrence_at > @now;
        DELETE FROM app.slot_request WHERE asked_by_role_id IN (SELECT id FROM #doomed) AND occurrence_at > @now;

        DELETE FROM app.access_holder WHERE role_id IN (SELECT id FROM #doomed);
        DELETE FROM app.invitation_redemption
         WHERE role_id IN (SELECT id FROM #doomed)
            OR invitation_id IN (SELECT id FROM app.invitation WHERE role_id IN (SELECT id FROM #doomed));
        -- 0095 — Personen aus den Links dieser Rollen: ihr Link geht, sie gehen mit.
        UPDATE app.access SET revoked_at = COALESCE(revoked_at, @now), status = N'revoked', invitation_id = NULL
         WHERE invitation_id IN (SELECT id FROM app.invitation WHERE role_id IN (SELECT id FROM #doomed));
        DELETE FROM app.invitation WHERE role_id IN (SELECT id FROM #doomed);

        DELETE FROM app.key_grant
         WHERE role_id IN (SELECT id FROM #doomed)
            OR (key_kind <> N'epoch' AND key_ref IN (SELECT id FROM #doomed));
        DELETE FROM app.certificate WHERE subject_role_id IN (SELECT id FROM #doomed)
           AND id NOT IN (SELECT certificate_id FROM app.controller_attachment WHERE certificate_id IS NOT NULL);
        DELETE FROM app.role_edge
         WHERE from_role_id IN (SELECT id FROM #doomed) OR to_role_id IN (SELECT id FROM #doomed);

        -- Eigene Nachrichten: der Inhalt geht, die Stelle im Gespräch bleibt („usunięta").
        INSERT INTO #files (id)
        SELECT id FROM app.chat_attachment WHERE uploaded_by IN (SELECT id FROM #doomed);
        DELETE FROM app.chat_attachment WHERE uploaded_by IN (SELECT id FROM #doomed);
        DELETE FROM app.chat_mark WHERE principal_id IN (SELECT id FROM #doomed);
        DELETE FROM app.chat_presence WHERE principal_id IN (SELECT id FROM #doomed);
        DELETE FROM app.chat_preference WHERE principal_id IN (SELECT id FROM #doomed);
        -- 0111 — wann jemand zuletzt in der App war, geht mit ihm.
        DELETE FROM app.online WHERE principal_id IN (SELECT id FROM #doomed);

        DELETE FROM app.chat_message_version
         WHERE message_id IN (SELECT id FROM app.chat_message WHERE author_role_id IN (SELECT id FROM #doomed));
        UPDATE app.chat_message
           SET body_sealed = NULL,
               deleted_at = COALESCE(deleted_at, @now),
               deleted_by_role_id = COALESCE(deleted_by_role_id, author_role_id),
               changed_at = @now,
               schedule_state = CASE WHEN schedule_state = N'pending' THEN N'cancelled' ELSE schedule_state END
         WHERE author_role_id IN (SELECT id FROM #doomed);

        -- Die Rollen selbst: Grabsteine. Ohne privaten Schlüssel und Namen öffnen sie nichts mehr.
        UPDATE app.role
           SET display_name_sealed = NULL,
               sign_private_sealed = NULL,
               wrap_private_sealed = NULL,
               revoked_at = COALESCE(revoked_at, @now)
         WHERE id IN (SELECT id FROM #doomed);

        SELECT id FROM #files;
        """;
}
