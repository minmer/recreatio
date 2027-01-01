using System.Security.Cryptography;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>Bereiche zeigen, ihre Mitglieder und Schlüssel; Zugang weitergeben.</summary>
public static partial class Area
{
    /* -- Zeigen ------------------------------------------------------------- */

    /// <summary>
    /// Die Bereiche, an denen eine meiner Rollen ein Zertifikat hält — mit den
    /// Epochen, für die ich auch einen Schlüssel habe.
    ///
    /// <para>
    /// Beides getrennt ausgewiesen, weil es zwei verschiedene Dinge sind. Ein
    /// Bereich, den ich lesen DARF, dessen Schlüssel ich aber nicht habe, ist
    /// kein Fehler: er heisst „vor deiner Zeit".
    /// </para>
    /// </summary>
    private static async Task ListAsync(HttpContext ctx, Db db)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        /* Ein Konto — oder die Links mit Zugang in diesem Browser: dieselbe Liste, aus ihren Rollen. */
        var caller = await Callers.OfAsync(ctx, db, connection);
        if (caller is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var mine = caller.Roles;
        if (mine.Count == 0)
        {
            await ctx.Response.WriteAsJsonAsync(new { areas = Array.Empty<object>() });
            return;
        }

        var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));

        /*
         * 0120 — ein virtueller Bereich sagt, zu welchem Formular er gehört; die
         * Kleinbereiche darin (einer je Einsendung) stehen NICHT in dieser Liste:
         * sie sind Teil des Menschen, nicht eine Gruppe, und hundert davon in jeder
         * Auswahl wären keine Auswahl mehr. Erreicht werden sie über die Einsendung.
         */
        var ready = await Schema.VirtualAreasAsync(connection, ctx.RequestAborted);
        var virtualOf = ready
            ? "(SELECT v.module_id FROM app.virtual_area v WHERE v.area_id = a.id)"
            : "CAST(NULL AS uniqueidentifier)";
        var notInstance = ready
            ? "AND NOT EXISTS (SELECT 1 FROM app.area_instance ai WHERE ai.area_id = a.id)"
            : string.Empty;

        /* 0170: a protected part says whose it is; the lists fold it into its group. Only whoever opens the part has it in this list. */
        var parted = await Schema.EntriesAsync(connection, ctx.RequestAborted);
        var partOf = parted
            ? "(SELECT gp.group_id FROM app.group_part gp WHERE gp.area_id = a.id), (SELECT gp.part FROM app.group_part gp WHERE gp.area_id = a.id)"
            : "CAST(NULL AS uniqueidentifier), CAST(NULL AS nvarchar(8))";

        await using var cmd = new SqlCommand($"""
            SELECT a.id, a.name, a.current_epoch,
                   (SELECT COUNT(*) FROM app.key_grant g
                     WHERE g.key_kind = N'epoch' AND g.key_ref = a.id
                       AND g.destroyed_at IS NULL AND g.role_id IN ({names})) AS held,
                   (SELECT COUNT(*) FROM app.area_epoch e
                     WHERE e.area_id = a.id AND e.key_public IS NOT NULL) AS published,
                   a.parent_area_id, a.public_level, a.seat_level,

                   /*
                       MEINE eigene Stufe — die staerkste, die eine meiner
                       Rollen traegt. Ohne sie muesste die Oberflaeche raten,
                       ob sie einen Knopf anbieten darf, und ein Knopf, der
                       beim Druecken 403 sagt, ist schlimmer als keiner.

                       `certify` steht neben der Leiter (3.5) und wird deshalb
                       getrennt gemeldet — wer `admin` hat, darf es mit.
                   */
                   (SELECT TOP 1 c.capability FROM app.certificate c
                     WHERE c.scope_kind = N'area' AND c.scope_id = a.id
                       AND c.revoked_at IS NULL AND c.expires_at > @now
                       AND c.capability <> N'certify'
                       AND c.subject_role_id IN ({names})
                     ORDER BY CASE c.capability
                                WHEN N'admin' THEN 3 WHEN N'write' THEN 2 ELSE 1 END DESC) AS mine,

                   CAST(CASE WHEN EXISTS (
                        SELECT 1 FROM app.certificate c
                         WHERE c.scope_kind = N'area' AND c.scope_id = a.id
                           AND c.revoked_at IS NULL AND c.expires_at > @now
                           AND c.capability IN (N'certify', N'admin')
                           AND c.subject_role_id IN ({names})) THEN 1 ELSE 0 END AS bit) AS mayCertify,

                   /* 0054 — der eigene Bereich einer MEINER Personen. */
                   CAST(CASE WHEN a.personal_role_id IN ({names}) THEN 1 ELSE 0 END AS bit) AS personal,

                   /* Der eigene Bereich einer Rozmowa (Gruppe, zu zweit) — in Auswahllisten ein eigener Abschnitt. */
                   (SELECT TOP 1 c.kind FROM app.chat c WHERE c.area_id = a.id AND c.kind IN (N'group', N'direct')),

                   /* 0120 — der virtuelle Bereich eines Formulars. */
                   {virtualOf} AS virtual_of,

                   {partOf}
            FROM app.area a
            WHERE EXISTS (
                SELECT 1 FROM app.certificate c
                 WHERE c.scope_kind = N'area' AND c.scope_id = a.id
                   AND c.revoked_at IS NULL AND c.expires_at > @now
                   AND c.subject_role_id IN ({names}))
              {notInstance}
            ORDER BY a.name;
            """, connection);

        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i].Id);

        var areas = new List<object>();

        await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
        while (await reader.ReadAsync(ctx.RequestAborted))
        {
            areas.Add(new
            {
                areaId = Ids.ToText(reader.GetGuid(0)),
                name = reader.GetString(1),
                currentEpoch = reader.GetInt32(2),

                // Wie viele Epochen ich öffnen kann, und wie viele offenliegen.
                heldEpochs = reader.GetInt32(3),
                publishedEpochs = reader.GetInt32(4),

                /* Wo er liegt — `null` heisst: ganz aussen. */
                parentAreaId = reader.IsDBNull(5) ? null : Ids.ToText(reader.GetGuid(5)),

                /* Was von aussen geht, und was ein Formularmensch sieht (0035). */
                publicLevel = reader.GetString(6),
                seatLevel = reader.GetString(7),

                /* Und was ICH hier darf — damit die Oberflaeche nicht raet. */
                myLevel = reader.IsDBNull(8) ? null : reader.GetString(8),
                mayCertify = reader.GetBoolean(9),

                /* 0054 — „Tylko ja": nirgends anbieten, wo etwas geteilt wird. */
                personal = reader.GetBoolean(10),
                ownChat = reader.IsDBNull(11) ? null : reader.GetString(11),

                /* 0120 — das Formular, dessen virtueller Bereich er ist (sonst null). */
                virtualOf = reader.IsDBNull(12) ? null : Ids.ToText(reader.GetGuid(12)),

                /* 0170 — the group whose protected part this is, and which part (else null). */
                partOf = reader.IsDBNull(13) ? null : Ids.ToText(reader.GetGuid(13)),
                part = reader.IsDBNull(14) ? null : reader.GetString(14)
            });
        }

        await ctx.Response.WriteAsJsonAsync(new { areas });
    }

    /// <summary>
    /// Wer in diesem Bereich ist — mit dem öffentlichen Verpackungsschlüssel.
    ///
    /// <para>
    /// Den braucht der Browser, um einem Neuen den Epochenschlüssel zu
    /// verpacken. Er ist öffentlich; ihn herauszugeben verrät nichts, was nicht
    /// ohnehin an der Rolle steht.
    /// </para>
    /// </summary>
    private static async Task MembersAsync(HttpContext ctx, Db db, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        /* Auch ein Link, der den Bereich liest: wer einen Termin einträgt, wählt, wer da sein muss. */
        var caller = await Callers.OfAsync(ctx, db, connection);
        if (caller is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        if (!await MayAsync(connection, caller, id, Capability.Read, ctx.RequestAborted))
        {
            // „Darfst du nicht" und „gibt es nicht" bekommen dieselbe Antwort.
            // Sonst wäre die Fehlermeldung ein Verzeichnis aller Bereiche.
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej grupy nie ma.");
            return;
        }

        await using var cmd = new SqlCommand("""
            SELECT r.id, r.kind, r.wrap_public_key, c.capability, c.expires_at
            FROM app.certificate c
            JOIN app.role r ON r.id = c.subject_role_id AND r.revoked_at IS NULL
            WHERE c.scope_kind = N'area' AND c.scope_id = @area
              AND c.revoked_at IS NULL AND c.expires_at > @now;
            """, connection);

        cmd.Parameters.AddWithValue("@area", id);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);

        /*
         * EINE ZEILE JE ROLLE, mit ALLEN ihren Stufen.
         *
         * Die Abfrage liefert je Zertifikat eine Zeile — eine Rolle mit
         * `admin` und `certify` kaeme also zweimal. Das waere zweierlei
         * falsch: die Liste zaehlte Menschen doppelt, und wer sie anzeigt,
         * muesste selbst gruppieren.
         *
         * Zusammengefasst wird zu einer LISTE und nicht zu einem Wert:
         * `certify` steht neben der Leiter (3.5), und „die hoechste Stufe"
         * verschluckte genau den Fall, fuer den es sie gibt — den Pfarrer, der
         * jemanden aufnimmt, ohne selbst hineinzusehen.
         */
        var found = new Dictionary<Guid, (string Kind, byte[] Wrap, List<string> Caps, Dictionary<string, DateTimeOffset> Until)>();
        var order = new List<Guid>();

        await using (var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted))
        while (await reader.ReadAsync(ctx.RequestAborted))
        {
            var roleId = reader.GetGuid(0);

            if (!found.TryGetValue(roleId, out var row))
            {
                row = (reader.GetString(1), (byte[])reader[2], [], []);
                found[roleId] = row;
                order.Add(roleId);
            }

            var capability = reader.GetString(3);
            if (!row.Caps.Contains(capability)) row.Caps.Add(capability);

            /* 2026-10-22 — bis wann diese Stufe gilt: das späteste lebende Zertifikat (erneuert wird von selbst, Area.Renew.cs). */
            var until = reader.GetDateTimeOffset(4);
            if (!row.Until.TryGetValue(capability, out var had) || until > had) row.Until[capability] = until;
        }

        /* 0170: in a described group whoever only reads sees who agreed to be seen; the others are a number. */
        var unnamed = await MayAsync(connection, caller, id, Capability.Write, ctx.RequestAborted)
            ? [] : await Entry.UnnamedAsync(connection, id, ctx.RequestAborted);
        var counted = order.RemoveAll(unnamed.Contains);

        var members = order.Select(roleId =>
        {
            var row = found[roleId];

            return (object)new
            {
                roleId = Ids.ToText(roleId),
                kind = row.Kind,
                wrapPublicKey = Base64Url.Encode(row.Wrap),

                /* Alle Stufen dieser Rolle — `read`/`write`/`admin` und `certify`. */
                capabilities = row.Caps,

                /* 2026-10-22 — je Stufe, bis wann sie gilt. */
                expires = row.Until.ToDictionary(p => p.Key, p => p.Value)
            };
        }).ToList();

        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), members, unnamed = counted, guests = await GuestsAsync(connection, caller, id, ctx.RequestAborted) });
    }

    /// <summary>
    /// 2026-12-31 — WHO READS HERE WITHOUT BELONGING: the roles of classes that hold the key alone (<see cref="GuestAsync"/>), each with its classes. The
    /// name of a class says who lets people in here, or who reads the class; for everybody else it is a class without a name. Not for a link.
    /// </summary>
    private static async Task<List<object>> GuestsAsync(SqlConnection connection, Caller caller, Guid id, CancellationToken ct)
    {
        var list = new List<object>();
        if (caller.AccountId is null) return list;
        var lets = await MayAsync(connection, caller, id, Capability.Certify, ct);
        /* One line for each class, not for each of its roles: who learns and who leads hold the key both. */
        foreach (var same in (await Library.GuestsOfAsync(connection, id, ct)).GroupBy(g => string.Join(",", g.Classes.Order())))
        {
            var classes = same.First().Classes;
            var names = new List<string?>();
            foreach (var one in classes)
            {
                await using var cmd = new SqlCommand("SELECT name FROM app.area WHERE id = @id;", connection);
                cmd.Parameters.AddWithValue("@id", one);
                names.Add(lets || await MayAsync(connection, caller, one, Capability.Read, ct) ? await cmd.ExecuteScalarAsync(ct) as string : null);
            }
            list.Add(new { roleIds = same.Select(g => Ids.ToText(g.Role)).Distinct().ToArray(), classes = names });
        }
        return list;
    }

    /// <summary>
    /// Die Huellen der Epochenschluessel, die MEINE Rollen halten.
    ///
    /// <para>
    /// <b>Der Dienst gibt hier nichts preis.</b> Was hinausgeht, ist genau das,
    /// was ohnehin schon fuer diese Rolle verpackt in der Zuteilung liegt — mit
    /// dem RSA-Privatschluessel dieser Rolle, den nur der Browser hat. Ohne ihn
    /// ist es Rauschen.
    /// </para>
    ///
    /// <para>
    /// Warum es das ueberhaupt gibt: der Epochenschluessel entsteht im Browser
    /// und lebt im Speicher des Tabs. Nach einem Neuladen waere er fort, und mit
    /// ihm die Faehigkeit, die Epoche offenzulegen oder ein weiteres Feld zu
    /// versiegeln. Das ist derselbe Weg, auf dem der Bund (`keys.ts`) schon die
    /// Rollenschluessel zurueckholt — nur eben fuer die Epoche.
    /// </para>
    /// </summary>
    private static async Task MyKeysAsync(HttpContext ctx, Db db, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        /* Auch die Linkrollen eines Browsers: ihre Hüllen öffnet nur, wer das Geheimnis des Links kennt. */
        var caller = await Callers.OfAsync(ctx, db, connection, learning: true);
        if (caller is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        /* 2026-12-30 — or a role of theirs holds the key alone, for a world its class attached (GuestAsync): these are the keys then. */
        var member = await MayAsync(connection, caller, id, Capability.Read, ctx.RequestAborted);
        if (!member && !await HoldsKeyAloneAsync(connection, caller.RoleIds, id, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej grupy nie ma.");
            return;
        }

        var mine = caller.Roles;

        if (mine.Count == 0)
        {
            await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), keys = Array.Empty<object>() });
            return;
        }

        var names = string.Join(", ", mine.Select((_, i) => $"@r{i}"));

        await using var cmd = new SqlCommand(!member
            ? $"""
            SELECT g.role_id, a.current_epoch, g.sealed_blob, g.sealed_held
            FROM app.key_grant g JOIN app.area a ON a.id = g.key_ref
            WHERE g.key_kind = N'{Library.GuestKind}' AND g.key_ref = @area AND g.destroyed_at IS NULL AND g.role_id IN ({names});
            """
            : $"""
            SELECT role_id, key_epoch, sealed_blob, sealed_held
            FROM app.key_grant
            WHERE key_kind = N'epoch' AND key_ref = @area
              AND destroyed_at IS NULL AND key_epoch IS NOT NULL
              AND role_id IN ({names})
            ORDER BY key_epoch;
            """, connection);

        cmd.Parameters.AddWithValue("@area", id);
        for (var i = 0; i < mine.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", mine[i].Id);

        var keys = new List<object>();

        await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
        while (await reader.ReadAsync(ctx.RequestAborted))
        {
            keys.Add(new
            {
                // WELCHE Rolle sie aufbekommt. Ohne das muesste der Browser
                // jeden Rollenschluessel durchprobieren.
                roleId = Ids.ToText(reader.GetGuid(0)),
                epoch = reader.GetInt32(1),
                sealedBlob = reader.IsDBNull(2) ? null : Base64Url.Encode((byte[])reader[2]),
                /* 0154 — die zweite Hülle unter dem Schlüssel der Rolle (HeldGrants.cs). */
                sealedHeld = reader.IsDBNull(3) ? null : Base64Url.Encode((byte[])reader[3]),
                /* The key alone: there is no second envelope to write back for it. */
                alone = !member
            });
        }

        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), keys });
    }

    /* -- Weitergeben -------------------------------------------------------- */

    public sealed record GuestRequest(string? RoleId, int Epoch, string? WrappedKey, string? IssuerRoleId);

    /// <summary>
    /// 2026-12-30 — THE KEY ALONE, for a world of Orbis that a class learns with: the role of the class can open what the service hands out, and the
    /// service hands out only the attached worlds (Library.OrbisGate.cs). No certificate, so the role does not belong to the group and every other
    /// route refuses it. Allowed to whoever may let people in here. A role that already holds it, or belongs here, stays as it is.
    /// </summary>
    private static async Task GuestAsync(HttpContext ctx, Db db, Guid id, GuestRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        if (!Guid.TryParse(body.RoleId, out var subject) || !Guid.TryParse(body.IssuerRoleId, out var issuer)
            || !Base64Url.TryDecode(body.WrappedKey, out var wrapped) || wrapped.Length is 0 or > 4096)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny klucz albo podpis.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var mine = await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        if (!mine.Any(r => r.Id == issuer) || !await MayAsync(connection, mine, id, Capability.Certify, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "Tu nikogo nie wpuszczasz.");
            return;
        }
        if (await Workspace.IsAnyAccountAsync(connection, null, subject, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status409Conflict, Workspace.AccountTakesNothing);
            return;
        }
        if (await PersonalOwnerAsync(connection, id, ctx.RequestAborted) is not null)
        {
            await Fail(ctx, StatusCodes.Status409Conflict, PersonalStaysPersonal);
            return;
        }

        /*
         * 0170 — a group that asks before it lets anybody in says who can open it, and a protected part opens for whoever leads: neither gives its
         * key to a class. Under the lock of the entrances, so that a description published at this moment is seen.
         */
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);
        if (await EntryGate.LockAsync(connection, tx, ctx.RequestAborted, always: true) && await EntryGate.KeepsItsKeyAsync(connection, tx, id, ctx.RequestAborted))
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            await EntryGate.KeepsKey.WriteAsync(ctx);
            return;
        }

        /* The line keeps no number of an epoch, so it is only for a group that has one; so far every group has. */
        await using var cmd = new SqlCommand($"""
            DECLARE @out int = 0;
            IF NOT EXISTS (SELECT 1 FROM app.role WHERE id = @role AND revoked_at IS NULL) SET @out = 1;
            ELSE IF (SELECT COUNT(*) FROM app.area_epoch WHERE area_id = @area) <> 1 OR NOT EXISTS (SELECT 1 FROM app.area WHERE id = @area AND current_epoch = @epoch) SET @out = 2;
            ELSE IF NOT EXISTS (SELECT 1 FROM app.key_grant WITH (UPDLOCK, HOLDLOCK) WHERE role_id = @role AND key_kind = N'{Library.GuestKind}' AND key_ref = @area AND destroyed_at IS NULL)
                INSERT INTO app.key_grant (id, role_id, key_kind, key_ref, key_epoch, sealed_blob, granted_by_role_id, created_at)
                VALUES (@id, @role, N'{Library.GuestKind}', @area, NULL, @blob, @by, @now);
            SELECT @out;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@id", Ids.NewId());
        cmd.Parameters.AddWithValue("@role", subject);
        cmd.Parameters.AddWithValue("@area", id);
        cmd.Parameters.AddWithValue("@epoch", body.Epoch);
        cmd.Parameters.AddWithValue("@blob", wrapped);
        cmd.Parameters.AddWithValue("@by", issuer);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        var said = (int)(await cmd.ExecuteScalarAsync(ctx.RequestAborted))!;
        await tx.CommitAsync(ctx.RequestAborted);
        switch (said)
        {
            case 1: await Fail(ctx, StatusCodes.Status404NotFound, "Takiej roli nie ma."); return;
            case 2: await Fail(ctx, StatusCodes.Status409Conflict, "Klucz grupy się zmienił — odśwież stronę."); return;
        }
        await ctx.Response.WriteAsJsonAsync(new { areaId = Ids.ToText(id), roleId = Ids.ToText(subject) });
    }

    /// <summary>Does one of these roles hold the key of the group alone (<see cref="GuestAsync"/>)?</summary>
    private static async Task<bool> HoldsKeyAloneAsync(SqlConnection connection, IReadOnlyList<Guid> roles, Guid areaId, CancellationToken ct)
    {
        if (roles.Count == 0) return false;
        await using var cmd = new SqlCommand($"""
            SELECT COUNT(*) FROM app.key_grant WHERE key_kind = N'{Library.GuestKind}' AND key_ref = @area AND destroyed_at IS NULL
              AND role_id IN ({string.Join(", ", roles.Select((_, i) => $"@r{i}"))});
            """, connection);
        cmd.Parameters.AddWithValue("@area", areaId);
        for (var i = 0; i < roles.Count; i++) cmd.Parameters.AddWithValue($"@r{i}", roles[i]);
        return (int)(await cmd.ExecuteScalarAsync(ct))! > 0;
    }

    public sealed record GrantRequest(
        string RoleId, int Epoch, string WrappedKey, string IssuerRoleId, Proof Certificate);

    /// <summary>
    /// Einem anderen den Epochenschlüssel geben — und das Recht dazu.
    ///
    /// <para>
    /// <b>Zuteilung und Zertifikat entstehen zusammen</b>, in einer Transaktion.
    /// Getrennt entstünde entweder ein Recht ohne Schlüssel (darf, kann nicht)
    /// oder ein Schlüssel ohne Recht (kann, darf nicht) — und beides sieht von
    /// aussen aus wie ein Fehler der Plattform.
    /// </para>
    /// </summary>
    /// <summary>What an app shows as it is when somebody wants to give more than they have.</summary>
    internal const string GivesTooMuch = "Nikomu nie dasz wyższego prawa niż Twoje własne w tej grupie — poproś kogoś, kto ją prowadzi.";

    /// <summary>
    /// NOBODY GIVES A HIGHER RIGHT THAN THEIR OWN. Letting people in is <c>certify</c>; giving somebody the right to write also takes being
    /// allowed to write, and leading or letting people in is given by whoever leads. <paramref name="may"/>: does the giver have this in the group?
    /// </summary>
    internal static async Task<bool> MayGiveAsync(Capability given, Func<Capability, Task<bool>> may) => given switch
    {
        Capability.Read => await may(Capability.Certify),
        Capability.Write => await may(Capability.Certify) && await may(Capability.Write),
        _ => await may(Capability.Admin)
    };

    private static Task<bool> MayGiveAsync(SqlConnection connection, List<Workspace.RoleRow> mine, Guid area, Capability given, CancellationToken ct) =>
        MayGiveAsync(given, needed => MayAsync(connection, mine, area, needed, ct));

    private static async Task GrantAsync(HttpContext ctx, Db db, Guid id, GrantRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var wrong = ReadGrant(body, out var subjectId, out var issuerId, out var certificateId, out var capability,
            out var wrapped, out var signature);
        if (wrong is not null)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, wrong);
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        var mine = await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        if (!mine.Any(r => r.Id == issuerId))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "W imieniu tej roli nic nie wystawisz.");
            return;
        }

        /* DER EMPFAENGER DARF KEIN KONTO SEIN (0040) — auch kein fremdes. */
        if (await Workspace.IsAnyAccountAsync(connection, null, subjectId, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status409Conflict, Workspace.AccountTakesNothing);
            return;
        }

        // DARF: ohne `certify` lässt hier niemand jemanden herein.
        if (!await MayAsync(connection, who.Value.AccountId, id, Capability.Certify, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "Tu nikogo nie wpuszczasz.");
            return;
        }

        if (!await MayGiveAsync(connection, mine, id, capability, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, GivesTooMuch);
            return;
        }

        /*
         * „TYLKO JA" (0054) HEISST: NUR ICH. Der eigene Bereich nimmt die
         * Person, der er gehört — eine neue Epoche für sie selbst —, sonst
         * niemanden. Wer etwas mit anderen teilen will, wählt deren Gruppe.
         */
        var personalOwner = await PersonalOwnerAsync(connection, id, ctx.RequestAborted);
        if (personalOwner is not null && personalOwner != subjectId)
        {
            await Fail(ctx, StatusCodes.Status409Conflict, PersonalStaysPersonal);
            return;
        }

        /*
         * JEDER BEREICH HAT SEINE EIGENEN ROLLEN.
         *
         * Hier stand die Voraussetzung der Verschachtelung (0035): wer in
         * einen inneren Bereich soll, muss im aeusseren stehen. Sie ist
         * gefallen. Ein Katechet der Firmgruppe muss nicht zur ganzen Pfarrei
         * gehoeren, um die Gruppe zu fuehren — und wer ihn trotzdem aussen
         * haben wollte, musste ihn dort erst anlegen, nur um ihn innen
         * aufnehmen zu duerfen. Die Verschachtelung ordnet die Bereiche; wer
         * in welchem steht, entscheidet jeder fuer sich.
         */

        var issuer = await PublicSignKeyAsync(connection, issuerId, ctx.RequestAborted);
        if (issuer is null)
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej roli nie ma.");
            return;
        }

        var now = DateTimeOffset.UtcNow;
        var unproven = CheckGrantCertificate(body, id, subjectId, issuerId, certificateId, capability, issuer, signature, now,
            out var record);
        if (unproven is not null)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, unproven);
            return;
        }

        var leads = await MayAsync(connection, mine, id, Capability.Admin, ctx.RequestAborted);

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);
        var gate = await EntryGate.WatchAsync(connection, tx, id, [], ctx.RequestAborted);
        /* 0170 — whoever may write in a group that asks is asked nothing: only an administrator lets somebody in like this. */
        if (gate is not null && capability != Capability.Read && !leads)
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            await EntryGate.AdminOnly.WriteAsync(ctx);
            return;
        }

        /* 0170 — bringing somebody in is the first step of every conversation (Chat/ContactRules.cs); the area of two people as well. */
        if (await ContactRules.RefusedAsync(ctx, await ContactRules.GrantAsync(connection, tx, who.Value.AccountId, subjectId, id, ctx.RequestAborted))) return;

        try
        {
            /* 0170: a protected part gives its key only to whom the description of the group names. */
            if (await Entry.GrantRefusalAsync(connection, tx, id, subjectId, ctx.RequestAborted) is { } narrow)
            {
                await tx.RollbackAsync(ctx.RequestAborted);
                await narrow.WriteAsync(ctx);
                return;
            }

            await GrantKeyAsync(connection, tx, subjectId, id, body.Epoch, wrapped, issuerId, now,
                ctx.RequestAborted);

            await InsertCertificateAsync(connection, tx, record!, signature, ctx.RequestAborted);
            if (await EntryGate.RefusedAsync(ctx, gate, tx)) return;
            await tx.CommitAsync(ctx.RequestAborted);
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            await Fail(ctx, StatusCodes.Status409Conflict, "Ta rola ma już ten klucz.");
            return;
        }
        catch
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            throw;
        }

        await ctx.Response.WriteAsJsonAsync(new
        {
            areaId = Ids.ToText(id),
            roleId = Ids.ToText(subjectId),
            epoch = body.Epoch
        });
    }

    /// <summary>Was am Antrag selbst nicht stimmt (alles 400) — oder <c>null</c>. Auch für die Gruppe in einem Zug (Groups.cs).</summary>
    internal static string? ReadGrant(
        GrantRequest body, out Guid subjectId, out Guid issuerId, out Guid certificateId, out Capability capability,
        out byte[] wrapped, out byte[] signature)
    {
        subjectId = issuerId = certificateId = Guid.Empty;
        capability = default;
        wrapped = signature = [];

        if (!Guid.TryParse(body.RoleId, out subjectId)
            || !Guid.TryParse(body.IssuerRoleId, out issuerId)
            || !Guid.TryParse(body.Certificate?.Id ?? string.Empty, out certificateId))
            return "Nieczytelny identyfikator.";

        if (body.Epoch < 1) return "Epoka zaczyna się od 1.";

        if (!Capabilities.TryParse(body.Certificate!.Capability, out capability)) return "Stopień: read, write, admin albo certify.";

        try
        {
            wrapped = Base64Url.Decode(body.WrappedKey ?? string.Empty);
            signature = Base64Url.Decode(body.Certificate.Signature ?? string.Empty);
        }
        catch (FormatException)
        {
            return "Nieczytelny klucz albo podpis.";
        }

        return null;
    }

    /// <summary>
    /// Das Zertifikat der Zuteilung: Datum, Dauer und die Unterschrift des Ausstellers (alles 400) — oder <c>null</c>;
    /// dann steht es in <paramref name="record"/>.
    /// </summary>
    internal static string? CheckGrantCertificate(
        GrantRequest body, Guid areaId, Guid subjectId, Guid issuerId, Guid certificateId, Capability capability,
        byte[] issuer, byte[] signature, DateTimeOffset now, out CertificateRecord? record)
    {
        record = null;
        var issuedAt = DateTimeOffset.FromUnixTimeSeconds(body.Certificate!.IssuedAt);
        var expiresAt = DateTimeOffset.FromUnixTimeSeconds(body.Certificate.ExpiresAt);

        if (issuedAt > now + ClockSlack || issuedAt < now - ClockSlack
            || expiresAt <= issuedAt || expiresAt > now + MaxLife)
            return "Data albo ważność zaświadczenia się nie zgadza.";

        var made = new CertificateRecord
        {
            Id = certificateId,
            SubjectRoleId = subjectId,
            ScopeKind = ScopeKind.Area,
            ScopeId = areaId,
            Capability = capability,
            IssuedByRoleId = issuerId,
            IssuedUtc = issuedAt,
            ExpiresUtc = expiresAt
        };

        if (!Verify(made, issuer, signature)) return "Podpis się nie zgadza.";

        record = made;
        return null;
    }
}
