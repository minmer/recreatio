using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0109 — WAS COGITA AN DER BIBLIOTHEK BRAUCHT (COGITA.md §2, §8).
///
/// <para>
/// <b>Fassungen</b> [N9]: jedes Speichern lässt die vorige Hülle stehen
/// (<see cref="SaveAsync"/>); hier werden sie gelistet und einzeln geholt.
/// Wiederhergestellt wird im Browser — er öffnet die alte Hülle und speichert
/// sie als neue Fassung. Der Dienst liest keine davon.
/// </para>
///
/// <para>
/// <b>Dateien</b> [G10]: Erzählton, Bilder, Filme einer Bibliothek, versiegelt
/// unter dem Schlüssel ihres Bereichs wie jeder Eintrag. Sie liegen als Dateien
/// neben der Datenbank (<c>Cogita:FileDirectory</c>), ein Ordner je Bibliothek.
/// 2026-10-22 (Schritt 8): wer eine öffentliche Baza wiedzy ohne Konto liest,
/// holt ihre Dateien versiegelt (<c>/library/{id}/file/{fileId}/sealed</c>,
/// <c>Library.Areas.cs</c>) und öffnet sie mit dem offengelegten Schlüssel
/// des Bereichs. Offene Kopien neben der Hülle entstehen nicht mehr; alte
/// werden nur noch zurückgezogen (Porządki).
/// </para>
///
/// <para>
/// <b>Lesen ohne Konto</b>: über die Links dieses Browsers (der Rufer) oder
/// über einen Platz, dessen Rollen den Bereich lesen — ein Firmling lernt mit
/// seinem Link, ohne Konto.
/// </para>
/// </summary>
public static partial class Library
{
    private const long MaxFile = 50L * 1024 * 1024;
    private const int MaxVersionsListed = 200;

    private static void MapCogita(WebApplication app)
    {
        app.MapGet("/workspace/library/{id:guid}/entry/{entryId:guid}/versions", VersionsAsync);
        app.MapGet("/workspace/library/{id:guid}/entry/{entryId:guid}/version/{version:int}", VersionAsync);

        app.MapGet("/workspace/library/{id:guid}/files", FilesAsync);
        app.MapPut("/workspace/library/{id:guid}/file/{fileId:guid}", UploadAsync);
        app.MapGet("/workspace/library/{id:guid}/file/{fileId:guid}", DownloadAsync);
        app.MapDelete("/workspace/library/{id:guid}/file/{fileId:guid}", DropFileAsync);
        /* 2026-12-29 — many at once (an import of an Orbis layer leaves hundreds of old packs). */
        app.MapPost("/workspace/library/{id:guid}/files/remove", DropFilesAsync);
        /* 2026-10-22 (Schritt 8) — nur noch zurückziehen: eine alte offene Kopie verlässt den Dienst. */
        app.MapDelete("/workspace/library/{id:guid}/file/{fileId:guid}/public", UnpublishFileAsync);
        /* 2026-12-11 — Medien in Stücken (Odcinki; Library.Media.cs). */
        MapMedia(app);

        /* Ein Platz liest die Bibliothek eines Bereichs, den seine Rollen lesen. */
        app.MapGet("/seat/{token}/libraries", SeatLibrariesAsync);
        app.MapGet("/seat/{token}/library/{id:guid}", SeatLibraryRowAsync);
        app.MapGet("/seat/{token}/library/{id:guid}/entries", SeatEntriesAsync);
        app.MapPost("/seat/{token}/library/{id:guid}/entries/pick", SeatPickAsync);
        app.MapGet("/seat/{token}/library/{id:guid}/file/{fileId:guid}", SeatFileAsync);
    }

    /* -- Wer liest -------------------------------------------------------------------------- */

    /// <summary>Die Bibliothek, wenn dieser Rufer (Konto oder Links) dort lesen darf — sonst schon die Antwort.</summary>
    private static async Task<(Guid AreaId, int CurrentEpoch)?> ReadableAsync(
        HttpContext ctx, SqlConnection connection, Caller caller, Guid id, bool byId = false)
    {
        /* 2026-12-25 (0151) — a collection notes only for its owner's account, never through a link. */
        var library = await LibraryAsync(connection, id, ctx.RequestAborted, caller.AccountId);
        if (library is null || !await CallerReadsAsync(connection, caller, id, library.Value.AreaId, ctx.RequestAborted, byId))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej biblioteki nie ma.");
            return null;
        }
        return library;
    }

    /// <summary>Liest dieser Platz den Bereich — über eine Freigabe (0035) oder die Rollen seines Formulars (0091)?</summary>
    internal static async Task<bool> SeatReadsAsync(SqlConnection connection, Guid seatId, Guid areaId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT CASE WHEN EXISTS (SELECT 1 FROM app.access_grant WHERE access_id = @seat AND area_id = @area)
                          OR EXISTS (SELECT 1 FROM app.access_role_area WHERE access_id = @seat AND area_id = @area)
                        THEN 1 ELSE 0 END;
            """, connection);
        cmd.Parameters.AddWithValue("@seat", seatId);
        cmd.Parameters.AddWithValue("@area", areaId);
        return (int)(await cmd.ExecuteScalarAsync(ct) ?? 0) == 1;
    }

    /// <summary>
    /// 2026-12-03 (Eigentümer: „die Fortschritte werden nicht gespeichert") — DARF EIN PLATZ MIT DIESER BAZA LERNEN (seine eigenen
    /// Antworten speichern, seinen Termin, Hinweise an die Autoren)? Wenn er ihren Bereich liest (<see cref="SeatReadsAsync"/>) —
    /// ODER wenn der Bereich für alle lesbar ist (<c>public_level</c>): dann öffnet er die Baza ohnehin (die Weltkarte auf der Seite).
    /// Vorher wies der Dienst die Antworten eines solchen Platzes ab (404); sie blieben unbemerkt in seinem Browser und fehlten auf
    /// jedem anderen Gerät. WOHIN die Antworten gehen, prüft der Aufrufer weiter für sich (der Bereich des Platzes, seiner Rollen).
    /// </summary>
    internal static async Task<bool> SeatUsesAsync(SqlConnection connection, Guid seatId, Guid areaId, CancellationToken ct)
    {
        if (await SeatReadsAsync(connection, seatId, areaId, ct)) return true;
        await using var cmd = new SqlCommand("SELECT CASE WHEN EXISTS (SELECT 1 FROM app.area WHERE id = @area AND public_level <> N'none') THEN 1 ELSE 0 END;", connection);
        cmd.Parameters.AddWithValue("@area", areaId);
        return (int)(await cmd.ExecuteScalarAsync(ct) ?? 0) == 1;
    }

    private static async Task<(Guid AreaId, int CurrentEpoch)?> SeatLibraryAsync(
        HttpContext ctx, SqlConnection connection, string token, Guid id, bool byId = false)
    {
        var seat = await Seat.LiveSeatAsync(connection, token, gated: true, ctx.RequestAborted, learning: true);
        var library = seat is null ? null : await LibraryAsync(connection, id, ctx.RequestAborted);
        if (seat is null || library is null || !await SeatOpensAsync(connection, seat.Value.Id, id, library.Value.AreaId, ctx.RequestAborted, byId))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej biblioteki nie ma.");
            return null;
        }
        return library;
    }

    /// <summary>
    /// 2026-12-29 — which collections a seat reads: the ones <see cref="SeatLibraryRowAsync"/> gives one by one to who knows
    /// their id, as a list (the entrance of a group asks it). The same areas (<see cref="SeatReadsAsync"/>), never a
    /// collection <c>notes</c>, nothing to write.
    /// </summary>
    private static async Task SeatLibrariesAsync(HttpContext ctx, Db db, string token)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var seat = await Seat.LiveSeatAsync(connection, token, gated: true, ctx.RequestAborted, learning: true);
        if (seat is null) { await Fail(ctx, StatusCodes.Status404NotFound, "Tego miejsca nie ma."); return; }

        /* 2026-12-30 — of the layers of Orbis only the ones this place was made for (Library.OrbisGate.cs). */
        var orbis = await OrbisOfSeatAsync(connection, seat.Value.Id, ctx.RequestAborted);
        var learns = await OnlyLearnsAsync(connection, seat.Value.Id, ctx.RequestAborted);
        var also = orbis.Elsewhere;
        var kept = await PlaceGatesAsync(connection, seat.Value.Id, ctx.RequestAborted);
        var layers = new List<(int At, Guid Id, Guid Area)>();
        var rows = new List<object>();
        await using (var cmd = new SqlCommand($"""
            SELECT l.id, l.area_id, l.epoch, l.name_sealed, l.created_at,
                   COALESCE((SELECT MAX(e.updated_at) FROM app.library_entry e WHERE e.library_id = l.id), l.updated_at),
                   (SELECT COUNT(*) FROM app.library_entry e WHERE e.library_id = l.id AND e.deleted_at IS NULL),
                   (SELECT COUNT(*) FROM app.library_entry e WHERE e.library_id = l.id AND e.published_at IS NOT NULL),
                   l.kind
            FROM app.library l
            WHERE l.kind <> N'notes' {(learns ? $"AND l.kind IN ({LearnedWhole})" : "")}
              AND (EXISTS (SELECT 1 FROM app.access_grant g WHERE g.access_id = @seat AND g.area_id = l.area_id)
                   OR EXISTS (SELECT 1 FROM app.access_role_area r WHERE r.access_id = @seat AND r.area_id = l.area_id)
                   {(also.Count == 0 ? "" : $"OR (l.kind = N'{OrbisKind}' AND l.id IN ({Names(also, "o")}))")})
            ORDER BY l.created_at;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@seat", seat.Value.Id);
            Bind(cmd, also, "o");
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted))
            {
                if (reader.GetString(8) == OrbisKind) layers.Add((rows.Count, reader.GetGuid(0), reader.GetGuid(1)));
                /* 0172 — a library that keeps rights counts what a place gets of it. */
                (int Entries, DateTimeOffset? Updated)? seen = kept.TryGetValue(reader.GetGuid(0), out var found) ? found : null;
                rows.Add(new
                {
                    libraryId = Ids.ToText(reader.GetGuid(0)),
                    areaId = Ids.ToText(reader.GetGuid(1)),
                    epoch = reader.GetInt32(2),
                    nameSealed = Base64Url.Encode((byte[])reader[3]),
                    createdAt = reader.GetDateTimeOffset(4),
                    updatedAt = seen?.Updated ?? reader.GetDateTimeOffset(5),
                    entries = seen?.Entries ?? reader.GetInt32(6),
                    published = reader.GetInt32(7),
                    kind = reader.GetString(8),
                    beneath = reader.GetString(8) == OrbisKind && orbis.OnlyBeneath(reader.GetGuid(0)),
                    writes = false
                });
            }
        }
        var closed = new HashSet<int>();
        foreach (var one in layers) if (!await orbis.MadeForAsync(connection, one.Id, one.Area, ctx.RequestAborted)) closed.Add(one.At);
        await ctx.Response.WriteAsJsonAsync(new { libraries = rows.Where((_, at) => !closed.Contains(at)) }, ctx.RequestAborted);
    }

    /// <summary>
    /// Die Bibliothek, wie ein Platz sie sieht: ihr Bereich (daran hängen die
    /// Schlüssel, die der Platz hält) und ihr versiegelter Name — dieselbe
    /// Zeile wie in der Liste eines Kontos, ohne Schreibrecht.
    /// </summary>
    private static async Task SeatLibraryRowAsync(HttpContext ctx, Db db, string token, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        /* 2026-12-30 — also a world for everybody that a class of this place attached: it was made for it (Library.OrbisGate.cs). */
        var seat = await Seat.LiveSeatAsync(connection, token, gated: true, ctx.RequestAborted, learning: true);
        var library = seat is null ? null : await LibraryAsync(connection, id, ctx.RequestAborted);
        var kind = library is null ? null : await KindOfLibraryAsync(connection, id, ctx.RequestAborted);
        if (seat is null || library is null || !(kind == OrbisKind
                ? await (await OrbisOfSeatAsync(connection, seat.Value.Id, ctx.RequestAborted)).MadeForAsync(connection, id, library.Value.AreaId, ctx.RequestAborted)
                : await SeatOpensAsync(connection, seat.Value.Id, id, library.Value.AreaId, ctx.RequestAborted, byId: true)))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej biblioteki nie ma.");
            return;
        }
        /* 0171 — a place only for learning gets of this source what it names by id, not the list (Library.Learning.cs). */
        var cited = !LearnsFrom(kind, byId: false) && await OnlyLearnsAsync(connection, seat.Value.Id, ctx.RequestAborted);
        (int Entries, DateTimeOffset? Updated)? seen = await GateAsync(connection, id, Reach.Class, ctx.RequestAborted) is { } gate ? await SeenAsync(connection, gate, id, ctx.RequestAborted) : null;
        await using var cmd = new SqlCommand("""
            SELECT l.area_id, l.epoch, l.name_sealed, l.created_at,
                   COALESCE((SELECT MAX(e.updated_at) FROM app.library_entry e WHERE e.library_id = l.id), l.updated_at),
                   (SELECT COUNT(*) FROM app.library_entry e WHERE e.library_id = l.id AND e.deleted_at IS NULL),
                   (SELECT COUNT(*) FROM app.library_entry e WHERE e.library_id = l.id AND e.published_at IS NOT NULL),
                   l.kind
            FROM app.library l WHERE l.id = @id;
            """, connection);
        cmd.Parameters.AddWithValue("@id", id);
        await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
        if (!await reader.ReadAsync(ctx.RequestAborted)) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiej biblioteki nie ma."); return; }
        await ctx.Response.WriteAsJsonAsync(new
        {
            libraryId = Ids.ToText(id),
            areaId = Ids.ToText(reader.GetGuid(0)),
            epoch = reader.GetInt32(1),
            nameSealed = Base64Url.Encode((byte[])reader[2]),
            createdAt = reader.GetDateTimeOffset(3),
            updatedAt = seen?.Updated ?? reader.GetDateTimeOffset(4),
            entries = seen?.Entries ?? reader.GetInt32(5),
            published = reader.GetInt32(6),
            kind = reader.GetString(7),
            cited,
            writes = false
        }, ctx.RequestAborted);
    }

    /// <summary>Der Abgleich für einen Platz — dieselbe Antwort wie für ein Konto (<see cref="EntriesAsync"/>).</summary>
    private static async Task SeatEntriesAsync(HttpContext ctx, Db db, string token, Guid id, string? since, string? light, string? ids, string? kinds, string? paged = null, string? after = null)
    {
        var only = ids is null ? null : ParseIds(ids);
        if (ids is not null && (only is null || only.Count > MaxHeavyBatch)) { await Fail(ctx, StatusCodes.Status400BadRequest, $"Podaj od 1 do {MaxHeavyBatch} identyfikatorów."); return; }
        var ofKinds = kinds is null ? null : ParseKinds(kinds);
        if (kinds is not null && ofKinds is null) { await Fail(ctx, StatusCodes.Status400BadRequest, $"Podaj od 1 do {MaxKinds} rodzajów."); return; }
        if (!SinceOf(since, out var from) || !PageOf(paged, after, out var page)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny stan."); return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await SeatLibraryAsync(ctx, connection, token, id, byId: only is not null) is null) return;
        await WriteEntriesAsync(ctx, connection, id, from, light == "1", only, ofKinds, page, await GateAsync(connection, id, Reach.Class, ctx.RequestAborted));
    }

    /// <summary>2026-12-10 — viele Einträge ganz für einen Platz (<see cref="PickAsync"/>): eine Welt in Teilen.</summary>
    private static async Task SeatPickAsync(HttpContext ctx, Db db, string token, Guid id, PickRequest body)
    {
        var only = ReadPick(body);
        if (only is null) { await Fail(ctx, StatusCodes.Status400BadRequest, $"Podaj od 1 do {MaxPick} identyfikatorów."); return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await SeatLibraryAsync(ctx, connection, token, id, byId: true) is null) return;
        await WriteEntriesAsync(ctx, connection, id, null, false, only, gate: await GateAsync(connection, id, Reach.Class, ctx.RequestAborted));
    }

    /* -- Fassungen ---------------------------------------------------------------------------- */

    private static async Task<bool> EntryOfAsync(SqlConnection connection, Guid id, Guid entryId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT 1 FROM app.library_entry WHERE id = @entry AND library_id = @library;", connection);
        cmd.Parameters.AddWithValue("@entry", entryId);
        cmd.Parameters.AddWithValue("@library", id);
        return await cmd.ExecuteScalarAsync(ct) is not null;
    }

    /// <summary>
    /// 2026-12-25 (order „Circles", package 4; 0158) — the versions an entry left in this collection when it moved to another one:
    /// the newest departure, for those who may WRITE here (the history of the old circle stays with its writers).
    /// <c>null</c>: none, or not for this caller.
    /// </summary>
    private static async Task<DateTimeOffset?> LeftHereAsync(SqlConnection connection, Caller caller, Guid areaId, Guid id, Guid entryId, CancellationToken ct)
    {
        if (!await HistoryLeftAsync(connection, null, ct) || !await Area.MayAsync(connection, caller, areaId, Capability.Write, ct)) return null;
        await using var cmd = new SqlCommand("SELECT MAX(left_at) FROM app.library_entry_version_left WHERE entry_id = @entry AND from_library_id = @library;", connection);
        cmd.Parameters.AddWithValue("@entry", entryId);
        cmd.Parameters.AddWithValue("@library", id);
        var at = await cmd.ExecuteScalarAsync(ct);
        return at is DateTimeOffset d ? d : null;
    }

    /// <summary>Die früheren Fassungen eines Eintrags, die jüngste zuerst — ohne Hülle (die holt <see cref="VersionAsync"/>).</summary>
    private static async Task VersionsAsync(HttpContext ctx, Db db, Guid id, Guid entryId)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var caller = await Callers.OfAsync(ctx, db, connection, learning: true);
        if (caller is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        var library = await ReadableAsync(ctx, connection, caller, id);
        if (library is null) return;
        DateTimeOffset? leftAt = null;
        if (!await EntryOfAsync(connection, id, entryId, ctx.RequestAborted)
            && (leftAt = await LeftHereAsync(connection, caller, library.Value.AreaId, id, entryId, ctx.RequestAborted)) is null)
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiego wpisu nie ma.");
            return;
        }
        /* 0172 — a right that got narrower holds for the earlier versions as well (Library.Rights.cs). */
        var gate = await GateAsync(connection, id, caller, library.Value.AreaId, ctx.RequestAborted);
        if (leftAt is null && !await EntryPassesAsync(connection, gate, entryId, ctx.RequestAborted)) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiego wpisu nie ma."); return; }

        var versions = new List<object>();
        await using (var cmd = new SqlCommand(leftAt is null ? $"""
            SELECT TOP ({MaxVersionsListed}) version, kind, epoch, written_at, written_by_account_id, DATALENGTH(sealed)
            FROM app.library_entry_version v WHERE entry_id = @entry AND {VersionPasses(gate)} ORDER BY version DESC;
            """ : $"""
            SELECT TOP ({MaxVersionsListed}) version, kind, epoch, written_at, written_by_account_id, DATALENGTH(sealed)
            FROM app.library_entry_version_left v WHERE entry_id = @entry AND from_library_id = @library AND left_at = @left AND {VersionPasses(gate)} ORDER BY version DESC;
            """, connection))
        {
            gate?.Bind(cmd);
            cmd.Parameters.AddWithValue("@entry", entryId);
            if (leftAt is not null) { cmd.Parameters.AddWithValue("@library", id); cmd.Parameters.AddWithValue("@left", leftAt.Value); }
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted))
            {
                var by = reader.IsDBNull(4) ? (Guid?)null : reader.GetGuid(4);
                versions.Add(new
                {
                    version = reader.GetInt32(0),
                    kind = reader.GetString(1),
                    epoch = reader.GetInt32(2),
                    writtenAt = reader.GetDateTimeOffset(3),
                    /* Wer — nur, ob man es selbst war: die Namen der anderen kennt der Dienst nicht. */
                    byMe = by is not null && by == caller.AccountId,
                    size = Convert.ToInt64(reader.GetValue(5))
                });
            }
        }

        /* 0172 — of one that moved away nothing is left for this reader: as if it had never been here. */
        if (leftAt is not null && gate is { Keeps: true } && versions.Count == 0) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiego wpisu nie ma."); return; }
        await ctx.Response.WriteAsJsonAsync(new { entryId = Ids.ToText(entryId), versions, leftAt });
    }

    private static async Task VersionAsync(HttpContext ctx, Db db, Guid id, Guid entryId, int version)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var caller = await Callers.OfAsync(ctx, db, connection, learning: true);
        if (caller is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        var library = await ReadableAsync(ctx, connection, caller, id);
        if (library is null) return;
        DateTimeOffset? leftAt = null;
        if (!await EntryOfAsync(connection, id, entryId, ctx.RequestAborted)
            && (leftAt = await LeftHereAsync(connection, caller, library.Value.AreaId, id, entryId, ctx.RequestAborted)) is null)
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiego wpisu nie ma.");
            return;
        }
        var gate = await GateAsync(connection, id, caller, library.Value.AreaId, ctx.RequestAborted);
        if (leftAt is null && !await EntryPassesAsync(connection, gate, entryId, ctx.RequestAborted)) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiego wpisu nie ma."); return; }

        await using var cmd = new SqlCommand(leftAt is null
            ? $"SELECT kind, epoch, sealed, written_at FROM app.library_entry_version v WHERE entry_id = @entry AND version = @version AND {VersionPasses(gate)};"
            : $"SELECT kind, epoch, sealed, written_at FROM app.library_entry_version_left v WHERE entry_id = @entry AND from_library_id = @library AND left_at = @left AND version = @version AND {VersionPasses(gate)};", connection);
        gate?.Bind(cmd);
        cmd.Parameters.AddWithValue("@entry", entryId);
        cmd.Parameters.AddWithValue("@version", version);
        if (leftAt is not null) { cmd.Parameters.AddWithValue("@library", id); cmd.Parameters.AddWithValue("@left", leftAt.Value); }
        await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
        if (!await reader.ReadAsync(ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, leftAt is not null && gate is { Keeps: true } ? "Takiego wpisu nie ma." : "Takiej wersji nie ma.");
            return;
        }

        await ctx.Response.WriteAsJsonAsync(new
        {
            entryId = Ids.ToText(entryId),
            version,
            kind = reader.GetString(0),
            epoch = reader.GetInt32(1),
            @sealed = Base64Url.Encode((byte[])reader[2]),
            writtenAt = reader.GetDateTimeOffset(3)
        });
    }

    /* -- Dateien -------------------------------------------------------------------------------- */

    internal static string FileRoot(IConfiguration config) =>
        Path.GetFullPath(config["Cogita:FileDirectory"] ?? Path.Combine(AppContext.BaseDirectory, "private-cogita-files"));

    private static string FileFolder(IConfiguration config, Guid libraryId) => Path.Combine(FileRoot(config), libraryId.ToString("N"));

    private static string SealedPath(IConfiguration config, Guid libraryId, Guid fileId) =>
        Path.Combine(FileFolder(config, libraryId), fileId.ToString("N") + ".sealed");

    private static string PublicPath(IConfiguration config, Guid libraryId, Guid fileId) =>
        Path.Combine(FileFolder(config, libraryId), fileId.ToString("N") + ".public");

    /// <summary>Der Ordner einer gelöschten Bibliothek — nach dem Commit; was liegen bleibt, ist versiegelt und ohne Zeile.</summary>
    internal static void DropFiles(IConfiguration config, Guid libraryId)
    {
        try
        {
            var folder = FileFolder(config, libraryId);
            if (Directory.Exists(folder)) Directory.Delete(folder, recursive: true);
        }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    private static void DropFile(IConfiguration config, Guid libraryId, Guid fileId)
    {
        foreach (var path in new[] { SealedPath(config, libraryId, fileId), PublicPath(config, libraryId, fileId) })
        {
            try { File.Delete(path); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        }
    }

    private static async Task FilesAsync(HttpContext ctx, Db db, IConfiguration config, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var caller = await Callers.OfAsync(ctx, db, connection, learning: true);
        if (caller is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        if (await ReadableAsync(ctx, connection, caller, id) is not { } library) return;
        var gate = await GateAsync(connection, id, caller, library.AreaId, ctx.RequestAborted);

        var files = new List<object>();
        long total = 0;
        await using (var cmd = new SqlCommand($"""
            SELECT id, epoch, size, created_at, public_size, public_type, public_at
            FROM app.library_file WHERE library_id = @library{(gate is null ? "" : $" AND {gate.PassesFile("library_file.id")}")} ORDER BY created_at;
            """, connection))
        {
            gate?.Bind(cmd);
            cmd.Parameters.AddWithValue("@library", id);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted))
            {
                total += reader.GetInt32(2);
                files.Add(new
                {
                    fileId = Ids.ToText(reader.GetGuid(0)),
                    epoch = reader.GetInt32(1),
                    size = reader.GetInt32(2),
                    createdAt = reader.GetDateTimeOffset(3),
                    publicSize = reader.IsDBNull(4) ? (int?)null : reader.GetInt32(4),
                    publicType = reader.IsDBNull(5) ? null : reader.GetString(5),
                    publicAt = reader.IsDBNull(6) ? (DateTimeOffset?)null : reader.GetDateTimeOffset(6)
                });
            }
        }

        await ctx.Response.WriteAsJsonAsync(new { files, total, quota = LibraryQuota(config) });
    }

    /// <summary>Den Leib der Anfrage als Datei ablegen — genau <paramref name="size"/> Bytes, sonst nichts.</summary>
    internal static async Task CopyBodyAsync(HttpContext ctx, string path, long size)
    {
        await using var file = new FileStream(path, FileMode.Create, FileAccess.Write, FileShare.None, 81920, true);
        var buffer = new byte[81920];
        long total = 0;
        int read;
        while ((read = await ctx.Request.Body.ReadAsync(buffer, ctx.RequestAborted)) > 0)
        {
            total += read;
            if (total > size) throw new BadHttpRequestException("File too large", 413);
            await file.WriteAsync(buffer.AsMemory(0, read), ctx.RequestAborted);
        }
        if (total != size) throw new BadHttpRequestException("Incomplete file", 400);
        await file.FlushAsync(ctx.RequestAborted);
    }

    private static void AllowBody(HttpContext ctx)
    {
        var limit = ctx.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>();
        if (limit is { IsReadOnly: false }) limit.MaxRequestBodySize = MaxFile;
    }

    /// <summary>
    /// EINE DATEI HINAUFLADEN — versiegelt im Browser, die Kennung von dort
    /// (die AAD nennt sie). Wer schreiben darf; höchstens 50 MB je Datei, die Quote
    /// der Bibliothek (Library.Quota.cs) und genug Platz auf dem Datenträger.
    /// </summary>
    private static async Task UploadAsync(HttpContext ctx, Db db, IConfiguration config, Guid id, Guid fileId, int? epoch, int? reach = null)
    {
        AllowBody(ctx);
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        if (ctx.Request.ContentType != "application/octet-stream" || ctx.Request.ContentLength is not long size || size < 32 || size > MaxFile)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Zaszyfrowany plik musi mieć najwyżej 50 MB.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var library = await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write);
        if (library is null) return;

        if (epoch is not int e || e < 1 || e > library.Value.CurrentEpoch)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nie ma takiej epoki grupy.");
            return;
        }
        (var may, reach) = await FileMayComeAsync(ctx, connection, who.Value.AccountId, id, library.Value.AreaId, reach);
        if (!may) return;

        /* Several files of one library at the same moment: the database may stop one of them (1205). Nothing is read from
         * the request yet, so it simply asks again. */
        SqlTransaction begun;
        (long Used, bool Exists) now;
        for (var attempt = 1; ; attempt++)
        {
            begun = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);
            try { now = await RoomAsync(connection, begun, id, fileId, ctx.RequestAborted); break; }
            catch (SqlException x) when (x.Number == 1205 && attempt < 5)
            {
                await begun.DisposeAsync();
                await Task.Delay(Random.Shared.Next(10, 60) * attempt, ctx.RequestAborted);
            }
            catch { await begun.DisposeAsync(); throw; }
        }
        await using var tx = begun;
        if (now.Exists) { await Fail(ctx, StatusCodes.Status409Conflict, "Ten plik już jest."); return; }
        var quotaBytes = LibraryQuota(config);
        if (!QuotaFits(now.Used, size, quotaBytes)) { await FailLibraryFull(ctx, quotaBytes, now.Used); return; }
        if (!DiskRoom(config, size)) { await FailDiskFull(ctx); return; }

        Directory.CreateDirectory(FileFolder(config, id));
        var path = SealedPath(config, id, fileId);
        try
        {
            await CopyBodyAsync(ctx, path, size);
            if (!await FileMayStayAsync(connection, tx, id, library.Value.AreaId, reach, ctx.RequestAborted))
            {
                await tx.RollbackAsync(ctx.RequestAborted);
                try { File.Delete(path); } catch (IOException) { }
                await FailFileAsync(ctx, id, reach, reach is null);
                return;
            }
            await using var insert = new SqlCommand("""
                INSERT INTO app.library_file (id, library_id, epoch, size, created_at) VALUES (@id, @library, @epoch, @size, SYSDATETIMEOFFSET());
                """, connection, tx);
            insert.Parameters.AddWithValue("@id", fileId);
            insert.Parameters.AddWithValue("@library", id);
            insert.Parameters.AddWithValue("@epoch", e);
            insert.Parameters.AddWithValue("@size", (int)size);
            await insert.ExecuteNonQueryAsync(ctx.RequestAborted);
            await MarkFileAsync(connection, tx, fileId, reach, ctx.RequestAborted);
            await tx.CommitAsync(ctx.RequestAborted);
        }
        catch
        {
            try { File.Delete(path); } catch (IOException) { }
            throw;
        }

        await ctx.Response.WriteAsJsonAsync(new { fileId = Ids.ToText(fileId), epoch = e, size });
    }

    /// <summary>What a library's files take, locked until the end of the transaction, and whether this file is there already.</summary>
    private static async Task<(long Used, bool Exists)> RoomAsync(SqlConnection connection, SqlTransaction tx, Guid id, Guid fileId, CancellationToken ct)
    {
        await using var quota = new SqlCommand("""
            SELECT COALESCE(SUM(CAST(size AS bigint)), 0) FROM app.library_file WITH (UPDLOCK, HOLDLOCK) WHERE library_id = @library;
            SELECT COUNT(*) FROM app.library_file WHERE id = @id;
            """, connection, tx);
        quota.Parameters.AddWithValue("@library", id);
        quota.Parameters.AddWithValue("@id", fileId);
        await using var reader = await quota.ExecuteReaderAsync(ct);
        await reader.ReadAsync(ct);
        var used = reader.GetInt64(0);
        await reader.NextResultAsync(ct);
        await reader.ReadAsync(ct);
        return (used, reader.GetInt32(0) > 0);
    }

    private static async Task<(int Size, int Epoch, int? PublicSize, string? PublicType)?> FileRowAsync(
        SqlConnection connection, Guid id, Guid fileId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand(
            "SELECT size, epoch, public_size, public_type FROM app.library_file WHERE id = @id AND library_id = @library;", connection);
        cmd.Parameters.AddWithValue("@id", fileId);
        cmd.Parameters.AddWithValue("@library", id);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        if (!await reader.ReadAsync(ct)) return null;
        return (reader.GetInt32(0), reader.GetInt32(1), reader.IsDBNull(2) ? null : reader.GetInt32(2), reader.IsDBNull(3) ? null : reader.GetString(3));
    }

    private static async Task SendSealedAsync(HttpContext ctx, SqlConnection connection, IConfiguration config, Guid id, Guid fileId, Gate? gate)
    {
        var row = await FileRowAsync(connection, id, fileId, ctx.RequestAborted);
        var path = SealedPath(config, id, fileId);
        /* 0172 — a file nobody said may go to this reader is not there. */
        if (row is not null && !await FilePassesAsync(connection, gate, fileId, ctx.RequestAborted)) row = null;
        if (row is null || !File.Exists(path)) { ctx.Response.StatusCode = StatusCodes.Status404NotFound; return; }
        /* 2026-12-11 — mit Range (Library.Media.cs): ein Spieler holt nur die Stücke, die er spielt. */
        await SendSealedFileAsync(ctx, path, row.Value.Epoch, askAgain: gate is { Keeps: true });
    }

    private static async Task DownloadAsync(HttpContext ctx, Db db, IConfiguration config, Guid id, Guid fileId)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var caller = await Callers.OfAsync(ctx, db, connection, learning: true);
        if (caller is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        if (await ReadableAsync(ctx, connection, caller, id, byId: true) is not { } library) return;
        await SendSealedAsync(ctx, connection, config, id, fileId, await GateAsync(connection, id, caller, library.AreaId, ctx.RequestAborted));
    }

    private static async Task SeatFileAsync(HttpContext ctx, Db db, IConfiguration config, string token, Guid id, Guid fileId)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await SeatLibraryAsync(ctx, connection, token, id, byId: true) is null) return;
        await SendSealedAsync(ctx, connection, config, id, fileId, await GateAsync(connection, id, Reach.Class, ctx.RequestAborted));
    }

    private static async Task DropFileAsync(HttpContext ctx, Db db, IConfiguration config, Guid id, Guid fileId)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write) is null) return;

        await using var drop = new SqlCommand("DELETE FROM app.library_file WHERE id = @id AND library_id = @library;", connection);
        drop.Parameters.AddWithValue("@id", fileId);
        drop.Parameters.AddWithValue("@library", id);
        var gone = await drop.ExecuteNonQueryAsync(ctx.RequestAborted);
        if (gone > 0) DropFile(config, id, fileId);
        await ctx.Response.WriteAsJsonAsync(new { fileId = Ids.ToText(fileId), deleted = gone > 0 });
    }

    /// <summary>Which files a <c>…/files/remove</c> names, each once — <c>null</c>: none, more than <see cref="MaxRemove"/> or one that is no id.</summary>
    public static List<Guid>? ReadFileIds(List<string>? ids)
    {
        if (ids is null || ids.Count is 0 or > MaxRemove) return null;
        var seen = new HashSet<Guid>();
        foreach (var raw in ids)
        {
            if (!Guid.TryParse(raw, out var one)) return null;
            seen.Add(one);
        }
        return [.. seen];
    }

    /// <summary>
    /// 2026-12-29 — MANY FILES AT ONCE, each like <see cref="DropFileAsync"/>: only files of this library, for who may write in it. An id that is
    /// not (or no longer) a file here is passed over, so a second try after a lost answer is no mistake. The rows go in one statement, the files
    /// on the disk after it.
    /// </summary>
    private static async Task DropFilesAsync(HttpContext ctx, Db db, IConfiguration config, Guid id, RemoveManyRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        var ids = ReadFileIds(body.Ids);
        if (ids is null) { await Fail(ctx, StatusCodes.Status400BadRequest, $"Podaj od 1 do {MaxRemove} identyfikatorów plików."); return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write) is null) return;

        var gone = new List<Guid>();
        await using (var drop = new SqlCommand($"""
            DELETE FROM app.library_file OUTPUT deleted.id WHERE library_id = @library AND id IN ({string.Join(", ", ids.Select((_, i) => $"@f{i}"))});
            """, connection))
        {
            drop.Parameters.AddWithValue("@library", id);
            for (var i = 0; i < ids.Count; i++) drop.Parameters.AddWithValue($"@f{i}", ids[i]);
            await using var reader = await drop.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted)) gone.Add(reader.GetGuid(0));
        }
        foreach (var file in gone) DropFile(config, id, file);
        await ctx.Response.WriteAsJsonAsync(new { deleted = gone.Count });
    }

    private static async Task UnpublishFileAsync(HttpContext ctx, Db db, IConfiguration config, Guid id, Guid fileId)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write) is null) return;

        await using var update = new SqlCommand("""
            UPDATE app.library_file SET public_size = NULL, public_type = NULL, public_at = NULL
            WHERE id = @id AND library_id = @library;
            """, connection);
        update.Parameters.AddWithValue("@id", fileId);
        update.Parameters.AddWithValue("@library", id);
        var changed = await update.ExecuteNonQueryAsync(ctx.RequestAborted);
        try { File.Delete(PublicPath(config, id, fileId)); } catch (IOException) { } catch (UnauthorizedAccessException) { }
        await ctx.Response.WriteAsJsonAsync(new { fileId = Ids.ToText(fileId), unpublished = changed > 0 });
    }
}
