using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>Einstellungen eines Bereichs: der offengelegte Schlüssel, Eltern, öffentliche Stufe, Stufe der Plätze, auflösen, umbenennen.</summary>
public static partial class Area
{
    /* -- Offengelegt -------------------------------------------------------- */

    /// <summary>
    /// Einen offengelegten Epochenschlüssel holen — OHNE Konto.
    ///
    /// <para>
    /// Das ist die Gegenseite von <see cref="SetPublicAsync"/> und der Grund,
    /// warum „öffentlich" hier etwas bedeutet: ein Besucher, den die Plattform
    /// nicht kennt, bekommt den Schlüssel und öffnet damit, was offen sein soll.
    /// </para>
    ///
    /// <para>
    /// Eine nicht offengelegte Epoche antwortet wie eine, die es nicht gibt.
    /// Der Unterschied ginge sonst als Verzeichnis hinaus.
    /// </para>
    /// </summary>
    private static async Task PublicKeyAsync(HttpContext ctx, Db db, Guid id, int? epoch)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        await using var cmd = new SqlCommand(epoch is null
            ? """
              SELECT TOP 1 epoch, key_public FROM app.area_epoch
              WHERE area_id = @area AND key_public IS NOT NULL
              ORDER BY epoch DESC;
              """
            : """
              SELECT epoch, key_public FROM app.area_epoch
              WHERE area_id = @area AND epoch = @epoch AND key_public IS NOT NULL;
              """, connection);

        cmd.Parameters.AddWithValue("@area", id);
        if (epoch is not null) cmd.Parameters.AddWithValue("@epoch", epoch.Value);

        await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);

        if (!await reader.ReadAsync(ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Nic tu nie jest jawne.");
            return;
        }

        await ctx.Response.WriteAsJsonAsync(new
        {
            areaId = Ids.ToText(id),
            epoch = reader.GetInt32(0),
            key = Base64Url.Encode((byte[])reader[1])
        });
    }

    public sealed record PublicRequest(string Level, string? Key);

    /// <summary>
    /// Wie weit dieser Bereich nach aussen offen steht (0035).
    ///
    /// <code>
    ///   none    niemand von aussen
    ///   read    jeder darf lesen        (Messzeiten)
    ///   write   jeder darf lesen und einsenden
    /// </code>
    ///
    /// <para>
    /// <b>Absicht und Schluessel gehen zusammen.</b> Lesen von aussen ist
    /// nicht eine Erlaubnis, sondern ein SCHLUESSEL: wer ihn hat, liest. Diese
    /// Stelle setzt deshalb beides in einem Zug — wer hochsetzt, schickt den
    /// veroeffentlichten Epochenschluessel mit; wer auf <c>none</c> zurueckgeht,
    /// nimmt ihn zurueck.
    /// </para>
    ///
    /// <para>
    /// <b>Zuruecknehmen ist kein Ungeschehenmachen</b>, und der Dienst tut auch
    /// nicht so. Wer den Schluessel gelesen hat, hat ihn; was aufhoert, ist der
    /// Zugriff auf das, was danach kommt. Solange es keine Epochenrotation
    /// gibt, gilt das uneingeschraenkt, und die Oberflaeche hat es zu sagen.
    /// </para>
    /// </summary>
    private static async Task SetPublicAsync(HttpContext ctx, Db db, Guid id, PublicRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var level = (body.Level ?? string.Empty).Trim().ToLowerInvariant();

        if (level is not ("none" or "read" or "write"))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Otwartość: none, read albo write.");
            return;
        }

        byte[]? key = null;

        if (level != "none")
        {
            try { key = Base64Url.Decode(body.Key ?? string.Empty); }
            catch (FormatException)
            {
                await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny klucz.");
                return;
            }

            if (key.Length != KeySize)
            {
                await Fail(ctx, StatusCodes.Status400BadRequest,
                    "Żeby otworzyć grupę, trzeba podać jej klucz epoki (32 bajty).");
                return;
            }
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        if (!await MayAsync(connection, who.Value.AccountId, id, Capability.Admin, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej grupy nie ma.");
            return;
        }

        if (level != "none" && await PersonalOwnerAsync(connection, id, ctx.RequestAborted) is not null)
        {
            await Fail(ctx, StatusCodes.Status409Conflict, PersonalStaysPersonal);
            return;
        }

        /* 0170: a protected part never gives its key to everybody; nor does a group in which somebody agreed to show their name. */
        if (level != "none" && await Entry.NarrowAsync(connection, id, Entry.Act.OpenToAll, ctx.RequestAborted) is { } narrow)
        {
            await narrow.WriteAsync(ctx);
            return;
        }

        /* 0172 — nor does a group whose library keeps rights, while there are whole texts or files in it that not everybody may have. */
        var wasPublic = await Profiles.PublicAreaAsync(connection, id, ctx.RequestAborted);
        if (level != "none" && !wasPublic && await Library.NotForEverybodyAsync(connection, id, ctx.RequestAborted) is var closed && closed > 0)
        {
            await Library.FailOpeningAsync(ctx, closed);
            return;
        }

        /*
         * 0129 — WAS ÖFFENTLICH IST, BRAUCHT JEMANDEN, DER DAFÜR GERADESTEHT: ein jawny Bereich
         * zeigt jedem seine Formulare, Termine und Bibliotheken. Zurück auf „nur mit Zugang" geht immer.
         */
        if (level != "none" && await Controllers.OfAreaAsync(connection, id, ctx.RequestAborted) is null)
        {
            await Fail(ctx, StatusCodes.Status409Conflict,
                "Grupa może być jawna dopiero wtedy, gdy ktoś odpowiada za jej dane — wpisz administratora danych w ustawieniach grupy.");
            return;
        }

        /*
         * 2026-12-30 — THE CARDS THAT ARE READ IN THIS AREA GO OUT TO EVERYBODY, with their pictures: the page of such a picture must open
         * for whoever decides this (PageFiles.cs). A card whose main page is public is out already.
         */
        if (level != "none" && !await Profiles.PublicAreaAsync(connection, id, ctx.RequestAborted))
        {
            var pictures = new List<(Guid? Audience, string? Text)>();
            await using (var cards = new SqlCommand($"""
                SELECT p.image_id FROM app.area_profile p
                WHERE p.card_area_id = @id AND p.image_id IS NOT NULL AND (p.slug_id IS NULL OR {PageFiles.Limited("p.slug_id")});
                """, connection))
            {
                cards.Parameters.AddWithValue("@id", id);
                await using var reader = await cards.ExecuteReaderAsync(ctx.RequestAborted);
                while (await reader.ReadAsync(ctx.RequestAborted)) pictures.Add((null, PageFiles.NameOf(reader.GetGuid(0))));
            }
            if (await PageFiles.RefusalAsync(connection, who.Value.AccountId, null, pictures, [], ctx.RequestAborted) is { } notYours)
            {
                await Fail(ctx, StatusCodes.Status403Forbidden, notYours);
                return;
            }
        }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);

        try
        {
            await using (var set = new SqlCommand(
                "UPDATE app.area SET public_level = @level WHERE id = @id;", connection, tx))
            {
                set.Parameters.AddWithValue("@level", level);
                set.Parameters.AddWithValue("@id", id);
                await set.ExecuteNonQueryAsync(ctx.RequestAborted);
            }

            /* 0172 — and once more, now that the group is held: a text or a file may have arrived since the question above. */
            if (level != "none" && !wasPublic && await Library.NotForEverybodyAsync(connection, id, ctx.RequestAborted, tx: tx) is var late && late > 0)
            {
                await tx.RollbackAsync(ctx.RequestAborted);
                await Library.FailOpeningAsync(ctx, late);
                return;
            }

            await using (var epoch = new SqlCommand("""
                UPDATE app.area_epoch SET key_public = @key
                WHERE area_id = @area AND epoch = (SELECT current_epoch FROM app.area WHERE id = @area);
                """, connection, tx))
            {
                epoch.Parameters.AddBlob("@key", key);
                epoch.Parameters.AddWithValue("@area", id);
                await epoch.ExecuteNonQueryAsync(ctx.RequestAborted);
            }

            await tx.CommitAsync(ctx.RequestAborted);
            PageFiles.Forget();
        }
        catch
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            throw;
        }

        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), publicLevel = level });
    }

    public sealed record SeatLevelRequest(string Level);

    /// <summary>
    /// Was jemand sieht, der ueber ein FORMULAR hereinkommt (0035).
    ///
    /// <code>
    ///   own     nur das Eigene (Vorgabe)
    ///   read    dazu das Gemeinsame lesen
    ///   write   dazu beitragen
    /// </code>
    ///
    /// <para>
    /// <b>Das Eigene ist nie die Frage.</b> Wer sich anmeldet, bekommt einen
    /// Platz und damit vollen Zugriff auf seine eigene Einsendung — sie gehoert
    /// ihm. Hier geht es nur um das Uebrige.
    /// </para>
    ///
    /// <para>
    /// <b>Die Stufe haengt am BEREICH und nicht am Formular.</b> Das Formular
    /// sagt, wohin es fuehrt; was man dort sieht, sagt der Verwalter — einmal,
    /// und nicht je Anmeldung.
    /// </para>
    /// </summary>
    private static async Task SetSeatLevelAsync(HttpContext ctx, Db db, Guid id, SeatLevelRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var level = (body.Level ?? string.Empty).Trim().ToLowerInvariant();

        if (level is not ("own" or "read" or "write"))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Dostęp z formularza: own, read albo write.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        if (!await MayAsync(connection, who.Value.AccountId, id, Capability.Admin, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej grupy nie ma.");
            return;
        }

        /* 0170: whoever enters has a personal link in the protected part and must not read the others there. */
        if (level != "own" && await Entry.NarrowAsync(connection, id, Entry.Act.SeatsRead, ctx.RequestAborted) is { } narrow)
        {
            await narrow.WriteAsync(ctx);
            return;
        }

        await using (var set = new SqlCommand(
            "UPDATE app.area SET seat_level = @level WHERE id = @id;", connection))
        {
            set.Parameters.AddWithValue("@level", level);
            set.Parameters.AddWithValue("@id", id);
            await set.ExecuteNonQueryAsync(ctx.RequestAborted);
        }

        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), seatLevel = level });
    }

    public sealed record DropRequest(string RoleId);

    /// <summary>2026-12-23 — Phase 0 (§14.3 A2): was beim Hinausnehmen herauskommt.</summary>
    internal enum DropOutcome { Dropped, NotAllowed, LastAdmin }

    /// <summary>
    /// 2026-12-23 — Phase 0 (PEOPLE-AND-GROUPS.md §14.1, §14.3 A2): DARF DIESER RUFER DIESE ROLLE HINAUSNEHMEN?
    ///
    /// <code>
    ///   eine andere Rolle      nur wer den Bereich FÜHRT (admin). certify lässt hinein, nicht hinaus —
    ///                          auch nicht einen, der führt
    ///   die eigene Person      immer (<see cref="IsOwnRole"/>): hinausgehen darf jeder selbst
    ///   der letzte Führende    nie, auch nicht er selbst: ohne admin bliebe niemand, der hineinlässt,
    ///                          umbenennt, die Rechte ordnet oder den Bereich löscht
    /// </code>
    ///
    /// <para>
    /// Zuerst das Dürfen, dann der letzte Führende: wer gar nicht darf, erfährt auch nicht, wer hier führt.
    /// <paramref name="otherAdmins"/> zählt die ANDEREN lebenden Rollen mit einem lebenden <c>admin</c> hier.
    /// </para>
    /// </summary>
    internal static DropOutcome MayDrop(bool callerAdmin, bool own, bool targetAdmin, int otherAdmins)
    {
        if (!own && !callerAdmin) return DropOutcome.NotAllowed;
        if (targetAdmin && otherAdmins <= 0) return DropOutcome.LastAdmin;
        return DropOutcome.Dropped;
    }

    /// <summary>
    /// 2026-12-23 — DIE EIGENE ROLLE, genau: eine PERSON (<c>kind = 'person'</c>), die das Konto des Rufers SELBST
    /// hält — Tiefe 1 in <see cref="Workspace.RolesOfAsync"/>, eine Kante <c>holds</c> unmittelbar von seiner Wurzel
    /// (im Browser: <c>personsOf(graph)</c>).
    ///
    /// <para>
    /// <b>Nicht die eigene:</b> eine Gruppe oder ein Amt, das er nur mitträgt — auch wenn er es als einziger hält. Es
    /// steht für eine Aufgabe, nicht für ihn: wer es aus dem Bereich nimmt, nimmt es jedem, der es trägt oder später
    /// trägt, und das ist eine Handlung an der Rolle (§14.2), kein Hinausgehen. Ebensowenig eine Person unter einer
    /// solchen Rolle (Tiefe ≥ 2, etwa ein Mitglied unter „Wspólnota"), die Rolle eines Links und das Konto selbst
    /// (es hält nie ein Zertifikat, 0040). Wer aus so einer Rolle gehen will, verlässt die ROLLE, nicht den Bereich.
    /// </para>
    /// </summary>
    internal static bool IsOwnRole(IEnumerable<Workspace.RoleRow> mine, Guid roleId) =>
        mine.Any(r => r.Id == roleId && r.Depth == 1 && r.Kind == "person");

    /// <summary>
    /// Der Kern von <see cref="DropAsync"/>, ohne HTTP — auch für die Prüfungen (Api.Tests RightsChecks).
    /// <c>Own</c>: die Rolle war die eigene Person (für die Antwort an den letzten Führenden).
    /// </summary>
    internal static async Task<(DropOutcome Outcome, bool Own)> DropOfAsync(
        SqlConnection connection, Guid accountId, Guid areaId, Guid subjectId, CancellationToken ct)
    {
        var mine = await Workspace.RolesOfAsync(connection, accountId, ct);
        var own = IsOwnRole(mine, subjectId);
        var callerAdmin = await MayAsync(connection, mine, areaId, Capability.Admin, ct);

        /* Die erste Regel von MayDrop schon hier: wer nicht darf, bekommt keine Sperre und keine Zählung. */
        if (!own && !callerAdmin) return (DropOutcome.NotAllowed, own);

        /*
         * 0120 — ein virtueller Bereich ist die Regel seiner Kleinbereiche: wer
         * hier hinausgeht, geht auch aus jedem Kleinbereich darin hinaus. Die
         * Browser der Leiter haben die Zertifikate dort nach dieser Regel
         * geschrieben; zurücknehmen kann sie der Dienst selbst.
         */
        var instances = await Schema.VirtualAreasAsync(connection, ct)
            ? """

                UPDATE app.certificate SET revoked_at = @now
                WHERE scope_kind = N'area' AND subject_role_id = @role AND revoked_at IS NULL
                  AND scope_id IN (SELECT ai.area_id FROM app.area_instance ai WHERE ai.virtual_area_id = @area);

                UPDATE app.key_grant SET destroyed_at = @now
                WHERE key_kind = N'epoch' AND role_id = @role AND destroyed_at IS NULL
                  AND key_ref IN (SELECT ai.area_id FROM app.area_instance ai WHERE ai.virtual_area_id = @area);
                """
            : string.Empty;

        var now = DateTimeOffset.UtcNow;
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);

        try
        {
            /* 0170 — entries can end with this: the lock of the entrances comes before the row of the group, as everywhere. */
            await EntryGate.LockAsync(connection, tx, ct);
            /*
             * WER HIER NOCH FÜHRT — in derselben Transaktion, hinter der Sperre der Bereichszeile: zwei Führende,
             * die einander zugleich hinausnehmen, zählen nacheinander, und der zweite sieht, dass er der letzte ist.
             * Gezählt wird wie in der Liste der Mitglieder: lebende Rollen mit lebendem admin.
             */
            var admins = new List<Guid>();
            await using (var cmd = new SqlCommand("""
                SELECT id FROM app.area WITH (UPDLOCK, ROWLOCK) WHERE id = @area;

                SELECT DISTINCT c.subject_role_id
                FROM app.certificate c
                JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
                WHERE c.scope_kind = N'area' AND c.scope_id = @area AND c.capability = N'admin'
                  AND c.revoked_at IS NULL AND c.expires_at > @now;
                """, connection, tx))
            {
                cmd.Parameters.AddWithValue("@area", areaId);
                cmd.Parameters.AddWithValue("@now", now);
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct)) { /* die Sperre */ }
                await reader.NextResultAsync(ct);
                while (await reader.ReadAsync(ct)) admins.Add(reader.GetGuid(0));
            }

            var verdict = MayDrop(callerAdmin, own, admins.Contains(subjectId), admins.Count(a => a != subjectId));
            if (verdict != DropOutcome.Dropped)
            {
                await tx.RollbackAsync(ct);
                return (verdict, own);
            }

            await using (var cmd = new SqlCommand($"""
                UPDATE app.certificate SET revoked_at = @now
                WHERE scope_kind = N'area' AND scope_id = @area
                  AND subject_role_id = @role AND revoked_at IS NULL;

                UPDATE app.key_grant SET destroyed_at = @now
                WHERE key_kind IN (N'epoch', N'{Library.GuestKind}') AND key_ref = @area
                  AND role_id = @role AND destroyed_at IS NULL;

                /* 0170: whoever leaves a protected part loses its second envelope too, or they would still be counted as somebody who sees it. */
                IF OBJECT_ID(N'app.group_part', N'U') IS NOT NULL
                    DELETE FROM app.intake_holder
                     WHERE area_id = @area AND role_id = @role AND EXISTS (SELECT 1 FROM app.group_part WHERE area_id = @area);
                {instances}
                """, connection, tx))
            {
                cmd.Parameters.AddWithValue("@now", now);
                cmd.Parameters.AddWithValue("@area", areaId);
                cmd.Parameters.AddWithValue("@role", subjectId);
                await cmd.ExecuteNonQueryAsync(ct);
            }
            await Entry.EndGoneAsync(connection, tx, [subjectId], now, ct);

            await tx.CommitAsync(ct);
        }
        catch
        {
            await tx.RollbackAsync(ct);
            throw;
        }

        return (DropOutcome.Dropped, own);
    }

    /// <summary>
    /// Eine Rolle wieder hinausnehmen.
    ///
    /// <para>
    /// <b>Wer darf</b> (2026-12-23, Phase 0, §14.3 A2): eine andere Rolle nimmt nur hinaus, wer den Bereich führt
    /// (admin) — vorher genügte certify, auch gegen einen, der führt. Die eigene Person nimmt jeder selbst hinaus. Den
    /// letzten Führenden niemand, auch nicht er selbst (<see cref="MayDrop"/>).
    /// </para>
    ///
    /// <para>
    /// <b>Nur dieser Bereich.</b> Wer innen noch steht, bleibt dort: jeder
    /// Bereich hat seine eigenen Rollen, und aussen hinauszugehen nimmt einem
    /// innen nichts.
    /// </para>
    ///
    /// <para>
    /// <b>Und was er gelesen hat, hat er gelesen.</b> Das Zertifikat faellt,
    /// die Zuteilung faellt — der Schluessel, den sein Browser einmal
    /// ausgepackt hat, faellt nicht. Ohne Epochenrotation gibt es dagegen kein
    /// Mittel, und es waere unredlich, hier etwas anderes anzudeuten.
    /// </para>
    /// </summary>
    private static async Task DropAsync(HttpContext ctx, Db db, Guid id, DropRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        if (!Guid.TryParse(body.RoleId, out var subjectId))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny identyfikator roli.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        var (outcome, own) = await DropOfAsync(connection, who.Value.AccountId, id, subjectId, ctx.RequestAborted);

        if (outcome == DropOutcome.NotAllowed)
        {
            await Fail(ctx, StatusCodes.Status403Forbidden,
                "Kogoś innego z grupy usuwa tylko ten, kto ją prowadzi. Sam odejść możesz zawsze.");
            return;
        }

        if (outcome == DropOutcome.LastAdmin)
        {
            await Fail(ctx, StatusCodes.Status409Conflict, own
                ? "Prowadzisz tę grupę jako ostatnia osoba — nie możesz z niej odejść. Najpierw daj prowadzenie komuś innemu albo usuń grupę."
                : "To ostatni prowadzący tę grupę — grupa nie może zostać bez prowadzącego.");
            return;
        }

        await ctx.Response.WriteAsJsonAsync(new
        {
            areaId = Ids.ToText(id),
            roleId = Ids.ToText(subjectId),
            dropped = true,

            /* Ehrlich gesagt, nicht verschwiegen. */
            note = "Klucz, który ta rola już otworzyła, zostaje u niej. Odcięty jest dostęp do tego, co dalej."
        });
    }

    public sealed record RenameRequest(string Name);

    /// <summary>
    /// 0081 — EIN BEREICH BEKOMMT EINEN NEUEN NAMEN. Der Name steht offen da
    /// (wie beim Anlegen) — beim Baustein „Napisz do nas" ist er das, was der
    /// Mensch mit dem Link liest: „Napisz do: …". Umbenennen darf, wer ihn führt.
    /// </summary>
    private static async Task RenameAsync(HttpContext ctx, Db db, Guid id, RenameRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var name = (body.Name ?? string.Empty).Trim();
        if (name.Length is 0 or > MaxName)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Grupa potrzebuje nazwy.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await MayAsync(connection, who.Value.AccountId, id, Capability.Admin, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "Nazwę zmienia ten, kto prowadzi grupę.");
            return;
        }

        /* 0120 — die Kleinbereiche eines virtuellen Bereichs tragen seinen Namen (nie den eines Menschen). */
        var instances = await Schema.VirtualAreasAsync(connection, ctx.RequestAborted)
            ? "UPDATE app.area SET name = @name WHERE id IN (SELECT ai.area_id FROM app.area_instance ai WHERE ai.virtual_area_id = @id);"
            : string.Empty;

        await using var cmd = new SqlCommand($"UPDATE app.area SET name = @name WHERE id = @id; {instances}", connection);
        cmd.Parameters.AddWithValue("@id", id);
        cmd.Parameters.AddWithValue("@name", name);
        await cmd.ExecuteNonQueryAsync(ctx.RequestAborted);

        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), name });
    }
}
