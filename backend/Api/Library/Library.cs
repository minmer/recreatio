using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// DIE BIBLIOTHEK (0064) — Werke, Personen, Zitate, Themen und die eigenen
/// Texte (Predigten, Kapitel, Artikel) als EIN Bestand, auf den alles andere
/// zeigt: die Seite, die eine Predigt samt Quellen zeigt, die Sammlung von
/// Zitaten, das Ordnen eines Buches — und später Cogita.
///
/// <para>
/// <b>Der Dienst liest keinen Eintrag.</b> Jeder liegt als EINE Hülle unter
/// dem Schlüssel des Bereichs, dem die Bibliothek gehört. Gesucht, verwiesen
/// und formatiert wird im Browser, der die ganze Bibliothek offen hält; der
/// Dienst gleicht nur ab (<c>updated_at</c>) und verhindert, dass ein alter
/// Stand einen neueren überschreibt (<c>version</c>).
/// </para>
///
/// <para>
/// <b>Wer liest, entscheidet der Bereich</b> (seit 2026-10-22,
/// <c>Library.Areas.cs</c>): seine Mitglieder über
/// <c>/workspace/library/{id}/entries</c>, und ist er öffentlich (und die
/// Bibliothek durchgesehen, 0122), jeder über <c>/library/{id}/open</c> —
/// dieselben Hüllen, geöffnet im Browser. Offene Fassungen gibt es keine
/// neuen mehr; die alten zieht <c>Library.Publish.cs</c> zurück (Schritt 8).
/// </para>
/// </summary>
public static partial class Library
{
    private const int MaxName = 4096;
    private const long MaxSealed = 4L * 1024 * 1024;
    private const int MaxBatch = 1000;

    public static void Map(WebApplication app)
    {
        app.MapGet("/workspace/libraries", ListAsync);
        app.MapPost("/workspace/libraries", CreateAsync);
        app.MapPost("/workspace/library/{id:guid}", RenameAsync);
        app.MapDelete("/workspace/library/{id:guid}", DeleteAsync);

        app.MapGet("/workspace/library/{id:guid}/entries", EntriesAsync);
        /* 2026-12-29 — how many entries there are and may be, for the preview of an import (Library.Room.cs). */
        app.MapGet("/workspace/library/{id:guid}/room", EntryRoomAsync);
        /* 2026-12-10 — viele Einträge ganz, nach Kennung (eine Welt in Teilen, Cogita `worldScope.ts`): bis MaxPick, im Körper statt in der Adresse. */
        app.MapPost("/workspace/library/{id:guid}/entries/pick", PickAsync);
        app.MapPut("/workspace/library/{id:guid}/entry/{entryId:guid}", SaveAsync);
        app.MapDelete("/workspace/library/{id:guid}/entry/{entryId:guid}", RemoveAsync);
        /* 2026-10-23 — viele auf einmal (Zaznaczone → Usuń, „Stare wpisy"): wie einzeln, in einer Transaktion. */
        app.MapPost("/workspace/library/{id:guid}/entries/remove", RemoveManyAsync);
        /* 2026-11-03 — viele auf einmal speichern, alle oder keiner (ein Import einer Baza wiedzy, Library.Batch.cs). */
        MapBatch(app);
        /* 2026-10-22 (Schritt 8) — nur noch Zurückziehen: die alten offenen Fassungen gehen, gelesen wird über /open. */
        app.MapPost("/workspace/library/{id:guid}/publish", PublishAsync);
        /* 2026-12-25 (0151) — forget: an entry with all its versions and files, out of the import records (Library.Notes.cs). */
        app.MapPost("/workspace/library/{id:guid}/forget", ForgetAsync);

        /* 2026-10-22 — Sichtbarkeit allein durch den Bereich: öffentlich lesen, wo es liegt, umziehen (Library.Areas.cs). */
        MapAreas(app);
        MapVoices(app);
        /* 2026-12-29 (0167) — Orbis: what this service can already do (Library.Orbis.cs). */
        MapOrbis(app);
        /* 2026-12-29 (0168) — the review log of a collection (Library.Review.cs). */
        MapReview(app);
        /* 2026-12-31 (0172) — a library that keeps rights (Library.Rights.cs). */
        MapRights(app);

        /* 0109 — Fassungen, versiegelte Dateien, Lesen über einen Platz oder Link (Library.Cogita.cs). */
        MapCogita(app);
    }

    /* -- Prüfen, was hereinkommt ---------------------------------------------------------- */

    /// <summary>Eine Art ist ein Wort aus Kleinbuchstaben — wie in <c>ck_library_entry_kind</c>.</summary>
    public static bool IsKind(string? kind) =>
        kind is { Length: >= 2 and <= 32 } && kind.All(c => c is >= 'a' and <= 'z' or >= '0' and <= '9' or '_' or '-');

    /// <summary>
    /// The library and its area. 2026-12-25 (0151) — a collection <c>notes</c> only for <paramref name="owner"/>, the account
    /// whose personal area holds it; for everyone else (a link, a seat, the public, another account) it does not exist.
    /// </summary>
    private static async Task<(Guid AreaId, int CurrentEpoch)?> LibraryAsync(SqlConnection connection, Guid id, CancellationToken ct, Guid? owner = null)
    {
        Guid areaId;
        int epoch;
        string kind;
        await using (var cmd = new SqlCommand("""
            SELECT l.area_id, a.current_epoch, l.kind FROM app.library l JOIN app.area a ON a.id = l.area_id WHERE l.id = @id;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            if (!await reader.ReadAsync(ct)) return null;
            (areaId, epoch, kind) = (reader.GetGuid(0), reader.GetInt32(1), reader.GetString(2));
        }
        if (kind == NotesKind && (owner is not Guid account || !await OwnsPersonalAreaAsync(connection, account, areaId, ct))) return null;
        return (areaId, epoch);
    }

    /// <summary>Die Bibliothek, wenn dieses Konto dort darf, was es will — sonst schon die Antwort.</summary>
    private static async Task<(Guid AreaId, int CurrentEpoch)?> AllowedAsync(
        HttpContext ctx, SqlConnection connection, Guid accountId, Guid id, Capability needed)
    {
        var library = await LibraryAsync(connection, id, ctx.RequestAborted, accountId);
        if (library is null || !await CallerReadsAsync(connection, new Caller(accountId, await Workspace.RolesOfAsync(connection, accountId, ctx.RequestAborted)), id, library.Value.AreaId, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej biblioteki nie ma.");
            return null;
        }

        if (needed != Capability.Read && !await Area.MayAsync(connection, accountId, library.Value.AreaId, needed, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "W tej bibliotece możesz tylko czytać.");
            return null;
        }

        return library;
    }

    /* -- Die Bibliotheken ------------------------------------------------------------------ */

    /*
     * 0110 — `Kind`: `books` (die Bibliothek, Vorgabe) oder `knowledge` (eine
     * Baza wiedzy für Cogita) — zwei Strukturen nebeneinander, ein Speicher.
     */
    public sealed record LibraryRequest(string? LibraryId, string? AreaId, int Epoch, string? NameSealed, string? Kind = null);

    /// <summary>
    /// Was eine Bibliothek ist — `null`, wenn das Wort keines ist. 2026-10-23
    /// (0124): dazu das Skryptorium (`writing`) — Texte, Wygłoszenia, Projekte.
    /// </summary>
    public static string? LibraryKind(string? kind) => (kind ?? "").Trim() switch
    {
        "" or "books" => "books",
        "knowledge" => "knowledge",
        "writing" => "writing",
        "liturgy" => "liturgy",
        /* 2026-12-25 (0151) — my own notes: only in my personal area (Library.Notes.cs). */
        "notes" => "notes",
        /* 2026-12-25 (0160) — the Cantorium, the recording studio of an area: one per area, sealed like the rest. */
        "studio" => "studio",
        /* 2026-12-29 (0167) — one layer of an Orbis world: as many per area as wanted (Library.Orbis.cs). */
        OrbisKind => OrbisKind,
        _ => null
    };

    /// <summary>Die Bibliotheken der Bereiche, deren Schlüssel ich halte — mit dem, was ich dort darf.</summary>
    /*
     * 2026-10-27 — auch für einen Link ohne Konto (den Rufer), wie schon seine Einträge (`EntriesAsync`): wer über
     * den Link eines Kurses lernt, findet hier dessen Baza wiedzy — ohne diese Zeile öffnet die Seite sie ihm nicht.
     * Er sieht nur Bibliotheken der Bereiche, deren Schlüssel seine Linkrollen halten, also nichts, was er nicht
     * schon lesen darf. Mit Sitzung zählt wie bisher nur das Konto.
     */
    private static async Task ListAsync(HttpContext ctx, Db db)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var caller = await Callers.OfAsync(ctx, db, connection, learning: true);
        if (caller is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var held = await HeldLinks.KeyedAreasAsync(connection, caller.RoleIds, ctx.RequestAborted);
        var rows = new List<(Guid Id, Guid AreaId, int Epoch, byte[] Name, DateTimeOffset Created, DateTimeOffset Updated, int Entries, int Published, string Kind, DateTimeOffset? AreaRule)>();
        var hasRule = await HasAreaRuleAsync(connection, ctx.RequestAborted);

        /* 2026-12-30 — worlds of Orbis a class of this caller attached, in groups they do not belong to (Library.OrbisGate.cs). */
        var orbis = await OrbisOfAsync(connection, caller, ctx.RequestAborted);
        var also = orbis.AsGuest;

        if (held.Count + also.Count > 0)
        {
            var names = held.Count == 0 ? "NULL" : string.Join(", ", held.Select((_, i) => $"@h{i}"));
            await using var cmd = new SqlCommand($"""
                SELECT l.id, l.area_id, l.epoch, l.name_sealed, l.created_at,
                       COALESCE((SELECT MAX(e.updated_at) FROM app.library_entry e WHERE e.library_id = l.id), l.updated_at),
                       (SELECT COUNT(*) FROM app.library_entry e WHERE e.library_id = l.id AND e.deleted_at IS NULL),
                       (SELECT COUNT(*) FROM app.library_entry e WHERE e.library_id = l.id AND e.published_at IS NOT NULL),
                       l.kind, {(hasRule ? "l.area_rule_at" : "CAST(NULL AS datetimeoffset)")}
                FROM app.library l
                WHERE (l.area_id IN ({names}) {(also.Count == 0 ? "" : $"OR (l.kind = N'{OrbisKind}' AND l.id IN ({Names(also, "o")}))")})
                  AND (l.kind <> N'notes' OR (@owner IS NOT NULL AND EXISTS (
                        SELECT 1 FROM app.area pa WHERE pa.id = l.area_id AND pa.personal_role_id IN ({(caller.AccountId is null || caller.Roles.Count == 0 ? "NULL" : string.Join(", ", caller.Roles.Select((_, i) => $"@m{i}")))}))))
                ORDER BY l.created_at;
                """, connection);
            for (var i = 0; i < held.Count; i++) cmd.Parameters.AddWithValue($"@h{i}", held[i]);
            Bind(cmd, also, "o");
            cmd.Parameters.AddWithValue("@owner", (object?)caller.AccountId ?? DBNull.Value);
            if (caller.AccountId is not null) for (var i = 0; i < caller.Roles.Count; i++) cmd.Parameters.AddWithValue($"@m{i}", caller.Roles[i].Id);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted))
            {
                rows.Add((reader.GetGuid(0), reader.GetGuid(1), reader.GetInt32(2), (byte[])reader[3],
                    reader.GetDateTimeOffset(4), reader.GetDateTimeOffset(5), reader.GetInt32(6), reader.GetInt32(7), reader.GetString(8),
                    reader.IsDBNull(9) ? null : reader.GetDateTimeOffset(9)));
            }
        }

        /* … and nothing of Orbis a link or a pupil was not given. */
        rows.RemoveAll(r => r.Kind == OrbisKind && !orbis.Opens(r.Id, r.AreaId));

        /* 0171 — a code that is only for learning lists worlds, and no other collection unless another link of theirs opens it (Library.Learning.cs). */
        if (caller.Whole is { } whole)
        {
            var other = (await HeldLinks.KeyedAreasAsync(connection, [.. whole.Select(r => r.Id)], ctx.RequestAborted)).ToHashSet();
            rows.RemoveAll(r => !LearnsFrom(r.Kind, byId: false) && !other.Contains(r.AreaId));
        }

        /* Wo ich schreiben darf — je Bereich einmal gefragt, nicht je Bibliothek. */
        var writes = new Dictionary<Guid, bool>();
        var open = new Dictionary<Guid, bool>();
        foreach (var area in rows.Select(r => r.AreaId).Distinct())
        {
            writes[area] = await Area.MayAsync(connection, caller, area, Capability.Write, ctx.RequestAborted);
            open[area] = await AreaIsPublicAsync(connection, area, ctx.RequestAborted);
        }

        /* 0172 — of a library that keeps rights no more is counted than this reader gets, and a changed right is news for them (Library.Rights.cs). */
        for (var i = 0; i < rows.Count; i++)
        {
            if (!MayKeepRights(rows[i].Kind) || writes[rows[i].AreaId] && !caller.ByLinks || await GateAsync(connection, rows[i].Id, caller, rows[i].AreaId, ctx.RequestAborted) is not { } gate) continue;
            var (seen, news) = await SeenAsync(connection, gate, rows[i].Id, ctx.RequestAborted);
            rows[i] = rows[i] with { Entries = seen, Updated = news ?? rows[i].Updated };
        }

        await ctx.Response.WriteAsJsonAsync(new
        {
            libraries = rows.Select(r => new
            {
                libraryId = Ids.ToText(r.Id),
                areaId = Ids.ToText(r.AreaId),
                epoch = r.Epoch,
                nameSealed = Base64Url.Encode(r.Name),
                createdAt = r.Created,
                updatedAt = r.Updated,
                entries = r.Entries,
                published = r.Published,
                kind = r.Kind,
                writes = writes[r.AreaId],
                /* 2026-10-22 — wer liest: der Bereich (offen oder nicht) und ob die Umstellung durchgesehen ist (0122). */
                areaPublic = open[r.AreaId],
                areaRuleAt = r.AreaRule
            })
        });
    }

    private static async Task<int?> CurrentEpochAsync(SqlConnection connection, Guid areaId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT current_epoch FROM app.area WHERE id = @id;", connection);
        cmd.Parameters.AddWithValue("@id", areaId);
        return await cmd.ExecuteScalarAsync(ct) as int?;
    }

    private static byte[]? ParseName(string? sealedName, out string error)
    {
        error = string.Empty;
        if (!Base64Url.TryDecode(sealedName, out var name) || name.Length is 0 or > MaxName)
        {
            error = "Biblioteka potrzebuje nazwy.";
            return null;
        }
        return name;
    }

    /// <summary>Eine Bibliothek anlegen — die Kennung kommt aus dem Browser: die AAD ihres Namens nennt sie.</summary>
    private static async Task CreateAsync(HttpContext ctx, Db db, LibraryRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        if (!Guid.TryParse(body.LibraryId, out var id) || !Guid.TryParse(body.AreaId, out var areaId))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Biblioteka musi przyjść z własnym identyfikatorem i grupą.");
            return;
        }

        var name = ParseName(body.NameSealed, out var error);
        if (name is null) { await Fail(ctx, StatusCodes.Status400BadRequest, error); return; }

        var kind = LibraryKind(body.Kind);
        if (kind is null) { await Fail(ctx, StatusCodes.Status400BadRequest, "Biblioteka (books), baza wiedzy (knowledge), skryptorium (writing), liturgia (liturgy), Cantorium (studio) albo świat Orbis (orbis)."); return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        if (kind == NotesKind && !await NotesMayBeMadeAsync(ctx, connection, who.Value.AccountId, areaId)) return;

        if (!await Area.MayAsync(connection, who.Value.AccountId, areaId, Capability.Write, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, kind switch { "knowledge" => "W tej grupie nie możesz zakładać baz wiedzy.", "writing" => "W tej grupie nie możesz zakładać skryptorium.", "studio" => "W tej grupie nie możesz zakładać Cantorium.", OrbisKind => "W tej grupie nie możesz zakładać światów Orbis.", _ => "W tej grupie nie możesz zakładać bibliotek." });
            return;
        }

        /*
         * 2026-10-22 — jeder Bereich hat SEINE Bibliothek: wer liest, entscheidet der Bereich, also gibt es je Bereich eine.
         * 2026-10-23 (0124) — ebenso höchstens ein Skryptorium. 2026-12-25 (0160) — und ein Cantorium.
         */
        if (kind is "books" or "writing" or "studio")
        {
            await using var taken = new SqlCommand("SELECT COUNT(*) FROM app.library WHERE area_id = @area AND kind = @kind;", connection);
            taken.Parameters.AddWithValue("@area", areaId);
            taken.Parameters.AddWithValue("@kind", kind);
            if ((int)(await taken.ExecuteScalarAsync(ctx.RequestAborted))! > 0)
            {
                await Fail(ctx, StatusCodes.Status409Conflict, kind == "writing" ? "Ta grupa ma już swoje skryptorium." : kind == "studio" ? "Ta grupa ma już swoje Cantorium." : "Ta grupa ma już swoją bibliotekę.");
                return;
            }
        }

        var current = await CurrentEpochAsync(connection, areaId, ctx.RequestAborted);
        if (current is null || body.Epoch < 1 || body.Epoch > current)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nie ma takiej epoki grupy.");
            return;
        }

        await using var insert = new SqlCommand("""
            INSERT INTO app.library (id, area_id, epoch, name_sealed, created_at, updated_at, kind)
            VALUES (@id, @area, @epoch, @name, @now, @now, @kind);
            """, connection);
        insert.Parameters.AddWithValue("@kind", kind);
        insert.Parameters.AddWithValue("@id", id);
        insert.Parameters.AddWithValue("@area", areaId);
        insert.Parameters.AddWithValue("@epoch", body.Epoch);
        insert.Parameters.AddBlob("@name", name);
        insert.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);

        try
        {
            await insert.ExecuteNonQueryAsync(ctx.RequestAborted);
        }
        catch (SqlException e) when (e.Number is 2601 or 2627)
        {
            await Fail(ctx, StatusCodes.Status409Conflict, "Ta biblioteka już jest.");
            return;
        }
        catch (SqlException e) when (kind == OrbisKind && e.Number == 547 && e.Message.Contains("ck_library_kind", StringComparison.Ordinal))
        {
            /* 0167 has not run yet: the CHECK refuses the kind, nothing was written. */
            ctx.Response.StatusCode = StatusCodes.Status409Conflict;
            await ctx.Response.WriteAsJsonAsync(new { error = "Światy Orbis przyjmie usługa po migracji 0167.", verdict = "migration" });
            return;
        }

        /* 2026-10-24 (0128) — die Links für AI, die ihrem Bereich folgen, zeigen ihn ab jetzt auch (die Abschrift baut der Browser). */
        if (kind != NotesKind) await AiAccess.FollowAreaAsync(connection, null, areaId, ctx.RequestAborted);

        /* 2026-10-22 — eine neue Bibliothek kennt nur die Regel des Bereichs: nichts durchzusehen. */
        if (await HasAreaRuleAsync(connection, ctx.RequestAborted))
        {
            await using var rule = new SqlCommand("UPDATE app.library SET area_rule_at = @now WHERE id = @id;", connection);
            rule.Parameters.AddWithValue("@id", id);
            rule.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await rule.ExecuteNonQueryAsync(ctx.RequestAborted);
        }

        await ctx.Response.WriteAsJsonAsync(new { libraryId = Ids.ToText(id) });
    }

    private static async Task RenameAsync(HttpContext ctx, Db db, Guid id, LibraryRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var name = ParseName(body.NameSealed, out var error);
        if (name is null) { await Fail(ctx, StatusCodes.Status400BadRequest, error); return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var library = await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write);
        if (library is null) return;

        if (body.Epoch < 1 || body.Epoch > library.Value.CurrentEpoch)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nie ma takiej epoki grupy.");
            return;
        }

        await using var update = new SqlCommand(
            "UPDATE app.library SET epoch = @epoch, name_sealed = @name, updated_at = @now WHERE id = @id;", connection);
        update.Parameters.AddWithValue("@id", id);
        update.Parameters.AddWithValue("@epoch", body.Epoch);
        update.Parameters.AddBlob("@name", name);
        update.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        await update.ExecuteNonQueryAsync(ctx.RequestAborted);

        await ctx.Response.WriteAsJsonAsync(new { libraryId = Ids.ToText(id) });
    }

    /// <summary>
    /// Eine Bibliothek GANZ löschen — mit allem, was darin steht, auch dem
    /// Veröffentlichten. Seiten, die einen ihrer Texte zeigten, sagen danach,
    /// dass er nicht mehr da ist.
    /// </summary>
    private static async Task DeleteAsync(HttpContext ctx, Db db, IConfiguration config, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write) is null) return;

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);
        await using (var drop = new SqlCommand("""
            DELETE FROM app.library_public_ref
             WHERE entry_id IN (SELECT id FROM app.library_entry WHERE library_id = @id)
                OR ref_id   IN (SELECT id FROM app.library_entry WHERE library_id = @id);
            DELETE FROM app.library_entry_version WHERE entry_id IN (SELECT id FROM app.library_entry WHERE library_id = @id);
            DELETE FROM app.library_file WHERE library_id = @id;
            IF OBJECT_ID(N'app.library_moved', N'U') IS NOT NULL DELETE FROM app.library_moved WHERE from_library_id = @id;
            IF OBJECT_ID(N'app.library_entry_version_left', N'U') IS NOT NULL DELETE FROM app.library_entry_version_left WHERE from_library_id = @id;
            DELETE FROM app.learn_batch WHERE library_id = @id;
            DELETE FROM app.learn_due WHERE library_id = @id;
            UPDATE app.cogita_session SET library_id = NULL WHERE library_id = @id;
            DELETE FROM app.library_entry WHERE library_id = @id;
            DELETE FROM app.library WHERE id = @id;
            """, connection, tx))
        {
            drop.Parameters.AddWithValue("@id", id);
            await drop.ExecuteNonQueryAsync(ctx.RequestAborted);
        }
        await tx.CommitAsync(ctx.RequestAborted);

        /* 0109 — die versiegelten Dateien der Bibliothek liegen in ihrem eigenen Ordner. */
        DropFiles(config, id);

        await ctx.Response.WriteAsJsonAsync(new { libraryId = Ids.ToText(id), deleted = true });
    }

    /* -- Die Einträge ------------------------------------------------------------------------ */

    /// <summary>
    /// ABGLEICH: alles (ohne <c>since</c>) oder was sich seitdem geändert hat —
    /// dann auch die Grabsteine. <c>now</c> wird VOR dem Lesen genommen; der
    /// Browser fragt beim nächsten Mal ab diesem Stand, und zwei Sekunden
    /// Überlappung fangen ab, was gleichzeitig geschrieben wurde.
    /// </summary>
    private static async Task EntriesAsync(HttpContext ctx, Db db, Guid id, string? since, string? light, string? ids, string? kinds, string? paged = null, string? after = null)
    {
        var only = ids is null ? null : ParseIds(ids);
        var ofKinds = kinds is null ? null : ParseKinds(kinds);
        if (kinds is not null && ofKinds is null)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, $"Podaj od 1 do {MaxKinds} rodzajów.");
            return;
        }
        if (ids is not null && (only is null || only.Count > MaxHeavyBatch))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, $"Podaj od 1 do {MaxHeavyBatch} identyfikatorów.");
            return;
        }
        if (!SinceOf(since, out var from) || !PageOf(paged, after, out var page))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny stan.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);

        /* 0109 — lesen darf auch ein Link mit Zugang (der Rufer): wer einen Kurs liest, braucht kein Konto. */
        var caller = await Callers.OfAsync(ctx, db, connection, learning: true);
        if (caller is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        if (await ReadableAsync(ctx, connection, caller, id, byId: only is not null) is not { } library) return;

        await WriteEntriesAsync(ctx, connection, id, from, light == "1", only, ofKinds, page, await GateAsync(connection, id, caller, library.AreaId, ctx.RequestAborted));
    }

    /// <summary>2026-12-10 — der Körper von <c>…/entries/pick</c>: die Kennungen der Einträge, die ganz kommen sollen.</summary>
    public sealed record PickRequest(List<string>? Ids);

    /// <summary>
    /// 2026-12-10 — EINE WELT IN TEILEN (Cogita, COGITA.md §19): der Browser kennt aus dem versiegelten Verzeichnis der Welt
    /// (<c>worldindex</c>) die Kennungen dessen, was er laden will, und holt sie hier ganz — bis <see cref="MaxPick"/> je Anfrage,
    /// im Körper (500 Kennungen passen in keine Adresse). Der Dienst erfährt nur Kennungen, wie bei <c>ids=…</c>.
    /// </summary>
    private static async Task PickAsync(HttpContext ctx, Db db, Guid id, PickRequest body)
    {
        var only = ReadPick(body);
        if (only is null) { await Fail(ctx, StatusCodes.Status400BadRequest, $"Podaj od 1 do {MaxPick} identyfikatorów."); return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var caller = await Callers.OfAsync(ctx, db, connection, learning: true);
        if (caller is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        if (await ReadableAsync(ctx, connection, caller, id, byId: true) is not { } library) return;
        await WriteEntriesAsync(ctx, connection, id, null, false, only, gate: await GateAsync(connection, id, caller, library.AreaId, ctx.RequestAborted));
    }

    /// <summary>Höchstens so viele Kennungen in einem <c>…/entries/pick</c>.</summary>
    public const int MaxPick = 1000;

    /// <summary>Die Kennungen eines <c>…/entries/pick</c>, jede einmal — <c>null</c>: keine, zu viele oder eine, die keine ist.</summary>
    public static List<Guid>? ReadPick(PickRequest? body)
    {
        if (body?.Ids is null || body.Ids.Count is 0 or > MaxPick) return null;
        var seen = new HashSet<Guid>();
        var out_ = new List<Guid>();
        foreach (var raw in body.Ids)
        {
            if (!Guid.TryParse(raw, out var one)) return null;
            if (seen.Add(one)) out_.Add(one);
        }
        return out_;
    }

    /// <summary>Höchstens so viele Arten in <c>kinds=…</c>.</summary>
    public const int MaxKinds = 30;

    /// <summary>
    /// 2026-12-10 — <c>kinds=a,b</c>: nur Einträge dieser Arten (die Art im Klartext, wie sie der Dienst ohnehin kennt — etwa
    /// <c>worldindex</c>, das versiegelte Verzeichnis einer Welt in Teilen). Jede Art einmal; <c>null</c>: leer, zu viele oder keine Art.
    /// </summary>
    public static List<string>? ParseKinds(string? kinds)
    {
        var out_ = new List<string>();
        foreach (var part in (kinds ?? string.Empty).Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            if (!IsKind(part)) return null;
            if (!out_.Contains(part)) out_.Add(part);
        }
        return out_.Count is 0 or > MaxKinds ? null : out_;
    }

    /// <summary>`since` gelesen — zwei Sekunden früher, damit Gleichzeitiges nicht durchfällt; leer: alles.</summary>
    internal static bool SinceOf(string? since, out DateTimeOffset? from)
    {
        from = null;
        if (string.IsNullOrWhiteSpace(since)) return true;
        if (!DateTimeOffset.TryParse(since, out var parsed)) return false;
        from = parsed.AddSeconds(-2);
        return true;
    }

    /// <summary>Die Einträge (oder was sich seit <paramref name="from"/> geändert hat) — für Konto, Link und Platz dieselbe Antwort.</summary>
    /*
     * 2026-10-24 — SCHWERE ARTEN. Ein Teil eines Quellentexts (`sourcepart`) ist gross (ein
     * Buch der Bibel, ein Kapitel eines Buches); der Abgleich mit `light=1` bringt nur seine
     * Zeile ohne Hülle (`heavy: true`), der Leser holt ihn bei Bedarf mit `ids=…`. Ein älterer
     * Browser fragt ohne `light` und bekommt alles wie bisher.
     */
    public static readonly string[] HeavyKinds = ["sourcepart"];
    private const int MaxHeavyBatch = 50;
    private static readonly string HeavyList = string.Join(", ", HeavyKinds.Select(k => $"N'{k}'"));

    private static async Task WriteEntriesAsync(HttpContext ctx, SqlConnection connection, Guid id, DateTimeOffset? from, bool light = false, List<Guid>? only = null, List<string>? kinds = null, EntryPage? page = null, Gate? gate = null)
    {
        if (only is not null) page = null;
        var now = DateTimeOffset.UtcNow;
        var where = only is not null
            ? $"deleted_at IS NULL AND id IN ({string.Join(", ", only.Select((_, i) => $"@e{i}"))})"
            : from is null ? "deleted_at IS NULL" : "updated_at >= @since";
        /* 2026-12-10 — nur diese Arten (`kinds=`); die Kennungen eines `ids`/`pick` gelten ohne. */
        if (kinds is not null && only is null) where += $" AND kind IN ({string.Join(", ", kinds.Select((_, i) => $"@k{i}"))})";
        var sealedColumn = light && only is null ? $"CASE WHEN kind IN ({HeavyList}) THEN NULL ELSE sealed END" : "sealed";
        /* 0130 — ein nach einer Meldung gesperrter Eintrag geht als Grabstein hinaus; wiederhergestellt kommt er zurück. */
        var blocked = Takedowns.Exists("entry", "library_entry.id");
        /* 0172 — and so does one whose rights do not reach this reader, if they could have had it before; otherwise it is not there (Library.Rights.cs). */
        if (gate is not null)
        {
            var sync = only is null && from is not null;
            if (sync) where = where.Replace("updated_at >= @since", $"(updated_at >= @since OR {gate.Touched("library_entry.")})");
            where += $" AND {gate.Shown("library_entry.", sync)}";
            blocked = $"({blocked} OR NOT ({gate.Passes("library_entry.")}))";
        }
        await using var cmd = new SqlCommand($"""
            SELECT {page?.Top}id, kind, epoch, CASE WHEN {blocked} THEN NULL ELSE {sealedColumn} END, version, created_at, updated_at,
                   CASE WHEN {blocked} THEN COALESCE(deleted_at, updated_at) ELSE deleted_at END, published_at, published_as,
                   CAST(CASE WHEN kind IN ({HeavyList}) THEN 1 ELSE 0 END AS bit)
            FROM app.library_entry
            WHERE library_id = @id AND {where}{page?.Where("")}
            ORDER BY updated_at{page?.Order("")};
            """, connection) { CommandTimeout = SaveTimeout };
        page?.Bind(cmd);
        gate?.Bind(cmd);
        cmd.Parameters.AddWithValue("@id", id);
        if (only is not null) for (var i = 0; i < only.Count; i++) cmd.Parameters.AddWithValue($"@e{i}", only[i]);
        else if (from is not null) cmd.Parameters.AddWithValue("@since", from.Value);
        if (kinds is not null && only is null) for (var i = 0; i < kinds.Count; i++) cmd.Parameters.AddWithValue($"@k{i}", kinds[i]);

        var entries = new List<object>();
        string? next = null;
        long bytes = 0;
        await using (var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted))
        {
            while (await reader.ReadAsync(ctx.RequestAborted))
            {
                var hull = reader.IsDBNull(3) ? null : (byte[])reader[3];
                bytes += hull?.Length ?? 0;
                entries.Add(new
                {
                    entryId = Ids.ToText(reader.GetGuid(0)),
                    kind = reader.GetString(1),
                    epoch = reader.GetInt32(2),
                    @sealed = hull is null ? null : Base64Url.Encode(hull),
                    version = reader.GetInt32(4),
                    createdAt = reader.GetDateTimeOffset(5),
                    updatedAt = reader.GetDateTimeOffset(6),
                    deletedAt = reader.IsDBNull(7) ? (DateTimeOffset?)null : reader.GetDateTimeOffset(7),
                    publishedAt = reader.IsDBNull(8) ? (DateTimeOffset?)null : reader.GetDateTimeOffset(8),
                    publishedAs = reader.IsDBNull(9) ? null : reader.GetString(9),
                    heavy = light && only is null && reader.GetBoolean(10) && reader.IsDBNull(7) ? true : (bool?)null
                });
                if (page is null || (entries.Count < PageRows && bytes < PageBytes)) continue;
                next = NextOf(reader.GetDateTimeOffset(6), reader.GetGuid(0));
                cmd.Cancel();
                break;
            }
        }

        /* 2026-10-22 — was seitdem in einen anderen Bereich zog, ist HIER fort: es kommt als gelöscht. */
        if (next is null && from is not null && only is null && kinds is null) await MovedAwayAsync(connection, id, from.Value, entries, gate, visitor: false, ctx.RequestAborted);
        /* 2026-12-25 (0151) — what was forgotten since that day: a mark without a kind, the other devices drop their copy. */
        if (next is null && from is not null && only is null) await ForgottenSinceAsync(connection, id, from.Value, entries, ctx.RequestAborted);

        /* 0172 — does this library keep rights? Also for whoever writes: what they print or show to others follows the records. The rows stay last, the browser
           reads a long list in pieces and looks for its end there (keptRows.ts). */
        var keeps = gate is null ? await KeepsRightsAsync(connection, null, id, ctx.RequestAborted) : gate.Keeps;
        await ctx.Response.WriteAsJsonAsync(new { now, next, keeps = keeps ? true : (bool?)null, entries });
    }

    /// <summary><c>Version</c>: der Stand, auf dem der Browser geändert hat — 0 für einen neuen Eintrag.</summary>
    public sealed record EntryRequest(string? Kind, int Epoch, string? Sealed, int Version);

    /// <summary>
    /// Einen Eintrag speichern. Ist er inzwischen von jemand anderem geändert
    /// worden, kommt 409 mit dem Stand, der jetzt gilt — der Browser holt ihn
    /// und zeigt, was sich unterscheidet, statt still zu überschreiben.
    /// </summary>
    private static async Task SaveAsync(HttpContext ctx, Db db, Guid id, Guid entryId, EntryRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        if (!IsKind(body.Kind))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieznany rodzaj wpisu.");
            return;
        }

        if (!Base64Url.TryDecode(body.Sealed, out var sealedBytes) || sealedBytes.Length is < 48 or > (int)MaxSealed)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Zapieczętowany wpis musi mieć najwyżej 4 MB.");
            return;
        }

        ServiceFault.NothingSavedYet(ctx);
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var library = await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write);
        if (library is null) return;
        if (!NoteKindFits(await KindOfLibraryAsync(connection, id, ctx.RequestAborted) ?? "", body.Kind))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "W notatkach każdy wpis ma ten sam rodzaj.");
            return;
        }

        if (body.Epoch < 1 || body.Epoch > library.Value.CurrentEpoch)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nie ma takiej epoki grupy.");
            return;
        }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);

        (Guid Library, int Version)? had = null;
        var adds = true;
        await using (var read = new SqlCommand(
            "SELECT library_id, version, CASE WHEN deleted_at IS NULL THEN 0 ELSE 1 END FROM app.library_entry WITH (UPDLOCK, HOLDLOCK) WHERE id = @id;", connection, tx))
        {
            read.Parameters.AddWithValue("@id", entryId);
            await using var reader = await read.ExecuteReaderAsync(ctx.RequestAborted);
            if (await reader.ReadAsync(ctx.RequestAborted)) (had, adds) = ((reader.GetGuid(0), reader.GetInt32(1)), reader.GetInt32(2) == 1);
        }

        if (had is not null && had.Value.Library != id)
        {
            await Fail(ctx, StatusCodes.Status409Conflict, "Ten wpis należy do innej biblioteki.");
            return;
        }

        if ((had?.Version ?? 0) != body.Version)
        {
            ctx.Response.StatusCode = StatusCodes.Status409Conflict;
            await ctx.Response.WriteAsJsonAsync(new
            {
                error = "Ktoś zmienił ten wpis w międzyczasie — wczytaj nowszą wersję.",
                verdict = "stale",
                version = had?.Version ?? 0
            });
            return;
        }

        if (adds && await FullAsync(connection, tx, id, 1, MaxEntriesOf(ctx), ctx.RequestAborted) is int entries)
        {
            await FailEntriesFull(ctx, id, entries, 1, MaxEntriesOf(ctx));
            return;
        }

        var now = DateTimeOffset.UtcNow;

        /*
         * 0109 — DIE FASSUNGEN [N9]: was jetzt überschrieben wird, bleibt als
         * Fassung stehen, mit dem Konto, das es geschrieben hatte. Wiederhergestellt
         * wird im Browser — er öffnet die alte Hülle und speichert sie als neue.
         */
        if (had is not null)
        {
            await using var keep = new SqlCommand("""
                INSERT INTO app.library_entry_version (entry_id, version, kind, epoch, sealed, written_at, written_by_account_id)
                SELECT id, version, kind, epoch, sealed, updated_at, written_by_account_id
                  FROM app.library_entry
                 WHERE id = @id AND sealed IS NOT NULL
                   AND NOT EXISTS (SELECT 1 FROM app.library_entry_version v WHERE v.entry_id = @id AND v.version = app.library_entry.version);
                """, connection, tx);
            keep.Parameters.AddWithValue("@id", entryId);
            await keep.ExecuteNonQueryAsync(ctx.RequestAborted);
        }

        await using (var save = new SqlCommand(had is null
            ? """
              INSERT INTO app.library_entry (id, library_id, kind, epoch, sealed, version, created_at, updated_at, written_by_account_id)
              VALUES (@id, @library, @kind, @epoch, @sealed, 1, @now, @now, @account);
              """
            : """
              UPDATE app.library_entry
                 SET kind = @kind, epoch = @epoch, sealed = @sealed, version = version + 1,
                     updated_at = @now, deleted_at = NULL, written_by_account_id = @account
               WHERE id = @id;
              """, connection, tx))
        {
            save.Parameters.AddWithValue("@id", entryId);
            save.Parameters.AddWithValue("@library", id);
            save.Parameters.AddWithValue("@kind", body.Kind!);
            save.Parameters.AddWithValue("@epoch", body.Epoch);
            save.Parameters.AddBlob("@sealed", sealedBytes);
            save.Parameters.AddWithValue("@now", now);
            save.Parameters.AddWithValue("@account", who.Value.AccountId);
            await save.ExecuteNonQueryAsync(ctx.RequestAborted);
        }

        /* 0172 — no whole text into a public group without a word that everybody may read it, where rights are kept, and no other words under an old one. */
        if (await SettleAsync(connection, tx, id, "SELECT @one", moved: false, marked: false, ctx.RequestAborted, entryId) is { Count: > 0 } unmarked)
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            await FailUnmarkedAsync(ctx, id, unmarked);
            return;
        }

        ServiceFault.MayBeSaved(ctx);
        await tx.CommitAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { entryId = Ids.ToText(entryId), version = (had?.Version ?? 0) + 1, updatedAt = now });
    }

    /// <summary>
    /// Einen Eintrag (<c>@entry</c> in <c>@library</c>) zum Grabstein machen. 0109 — die letzte Hülle bleibt als Fassung:
    /// ein gelöschter Eintrag lässt sich wiederholen. Das UPDATE steht zuletzt (<c>@@ROWCOUNT</c> in <see cref="RemoveManyAsync"/>).
    /// 2026-11-30 — auch die offenen Verweise nur, wenn der Eintrag in <c>@library</c> liegt (vorher jede Kennung, auch fremde).
    /// </summary>
    private const string TombstoneSql = """
        INSERT INTO app.library_entry_version (entry_id, version, kind, epoch, sealed, written_at, written_by_account_id)
        SELECT id, version, kind, epoch, sealed, updated_at, written_by_account_id
          FROM app.library_entry
         WHERE id = @entry AND library_id = @library AND sealed IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM app.library_entry_version v WHERE v.entry_id = @entry AND v.version = app.library_entry.version);
        DELETE FROM app.library_public_ref
         WHERE (entry_id = @entry OR ref_id = @entry)
           AND EXISTS (SELECT 1 FROM app.library_entry WHERE id = @entry AND library_id = @library);
        UPDATE app.library_entry
           SET sealed = NULL, deleted_at = @now, updated_at = @now, version = version + 1,
               published_at = NULL, published_as = NULL, public_key = NULL, public_sort = NULL,
               public_summary = NULL, public_json = NULL
         WHERE id = @entry AND library_id = @library AND deleted_at IS NULL;

        """;

    /// <summary>
    /// Löschen: der Eintrag wird zum Grabstein — ohne Hülle und ohne offene
    /// Fassung —, damit andere Browser beim Abgleich davon erfahren.
    /// </summary>
    private static async Task RemoveAsync(HttpContext ctx, Db db, Guid id, Guid entryId)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write) is null) return;

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);
        int changed;
        await using (var drop = new SqlCommand(TombstoneSql, connection, tx))
        {
            drop.Parameters.AddWithValue("@entry", entryId);
            drop.Parameters.AddWithValue("@library", id);
            drop.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            changed = await drop.ExecuteNonQueryAsync(ctx.RequestAborted);
        }
        await tx.CommitAsync(ctx.RequestAborted);

        await ctx.Response.WriteAsJsonAsync(new { entryId = Ids.ToText(entryId), deleted = changed > 0 });
    }

    public sealed record RemoveManyRequest(List<string>? Ids);

    /// <summary>
    /// 2026-10-23 — VIELE EINTRÄGE LÖSCHEN, ausdrücklich und bestätigt (im
    /// Browser: zaznaczone wpisy, „Stare wpisy"). Je Eintrag dasselbe wie
    /// <see cref="RemoveAsync"/>: die letzte Hülle bleibt als Fassung, ein
    /// Grabstein für den Abgleich. Höchstens <see cref="MaxRemove"/> auf einmal.
    /// </summary>
    private static async Task RemoveManyAsync(HttpContext ctx, Db db, Guid id, RemoveManyRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var ids = new List<Guid>();
        foreach (var text in body.Ids ?? [])
        {
            if (!Guid.TryParse(text, out var one)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny identyfikator wpisu."); return; }
            if (!ids.Contains(one)) ids.Add(one);
        }
        if (ids.Count == 0 || ids.Count > MaxRemove)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, $"Od 1 do {MaxRemove} wpisów naraz.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write) is null) return;

        var now = DateTimeOffset.UtcNow;
        var deleted = 0;
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);
        foreach (var entryId in ids)
        {
            await using var drop = new SqlCommand(TombstoneSql + "SELECT @@ROWCOUNT;", connection, tx);
            drop.Parameters.AddWithValue("@entry", entryId);
            drop.Parameters.AddWithValue("@library", id);
            drop.Parameters.AddWithValue("@now", now);
            deleted += Convert.ToInt32(await drop.ExecuteScalarAsync(ctx.RequestAborted) ?? 0);
        }
        await tx.CommitAsync(ctx.RequestAborted);

        await ctx.Response.WriteAsJsonAsync(new { deleted });
    }

    private const int MaxRemove = 500;

private static Task Fail(HttpContext ctx, int status, string message)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message });
    }
}
