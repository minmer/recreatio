using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-10-22 — WER EINE BIBLIOTHEK LIEST, ENTSCHEIDET IHR BEREICH, und nur er.
///
/// <para>
/// Bis hierher gab es daneben ein zweites System: ein Eintrag wurde einzeln
/// „veröffentlicht" (eine offene Fassung neben der Hülle), Felder waren
/// „privat". Zwei Stellen, die über Sichtbarkeit entscheiden, laufen
/// irgendwann auseinander — jedes Auseinanderlaufen ist ein Leck oder eine
/// Sperre. Für Bibliotheken (Art <c>books</c>) gilt jetzt allein der Bereich:
/// seine Mitglieder lesen, und ist er öffentlich (<c>public_level</c> und ein
/// offengelegter Epochenschlüssel), liest jeder — die Hüllen, geöffnet im
/// Browser mit dem offengelegten Schlüssel (<c>/area/{id}/key</c>).
/// </para>
///
/// <code>
///   GET  /library/{id}/open           ein öffentlicher Bereich: alle Hüllen, ohne Konto — Bibliotheken und Bazy wiedzy (Schritt 8)
///   GET  /library/{id}/file/{fileId}/sealed   eine Datei derselben Bibliothek, versiegelt, unter einer offengelegten Epoche
///   GET  /library/where?ids=…          in welcher Bibliothek ein Eintrag liegt — nur, wo der Rufer lesen darf
///   POST /workspace/library/{id}/entry/{entryId}/move   einen Eintrag in eine andere Bibliothek (Baza wiedzy) tragen — die Kennung bleibt
///   POST /workspace/library/{id}/area-rule        die Umstellung dieser Bibliothek ist durchgesehen (0122)
/// </code>
///
/// 2026-10-22 (Schritt 8) — die Bazy wiedzy folgen derselben Regel: eine
/// Baza in einem öffentlichen Bereich ist, sobald ihre Umstellung bestätigt ist
/// (<c>area_rule_at</c>), als GANZE öffentlich — mit Fragen, Antworten,
/// Entwürfen, Przebiegi. Das einzelne Veröffentlichen ist fort.
/// </summary>
public static partial class Library
{
    private const int MaxWhere = 400;

    private static void MapAreas(WebApplication app)
    {
        app.MapGet("/library/{id:guid}/open", OpenEntriesAsync);
        app.MapGet("/library/{id:guid}/file/{fileId:guid}/sealed", OpenFileAsync);
        app.MapGet("/library/where", WhereAsync);
        app.MapPost("/workspace/library/{id:guid}/entry/{entryId:guid}/move", MoveAsync);
        app.MapPost("/workspace/library/{id:guid}/area-rule", AreaRuleAsync);
    }

    /// <summary>Ob 0122 schon da ist (die Spalte <c>area_rule_at</c>).</summary>
    internal static async Task<bool> HasAreaRuleAsync(SqlConnection connection, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT CASE WHEN COL_LENGTH('app.library', 'area_rule_at') IS NULL THEN 0 ELSE 1 END;", connection);
        return (int)(await cmd.ExecuteScalarAsync(ct) ?? 0) == 1;
    }

    /// <summary>
    /// Ist die Umstellung dieser Bibliothek durchgesehen? Vorher öffnet
    /// <c>/open</c> sie nicht — auch in einem öffentlichen Bereich: was dort
    /// nie veröffentlicht war, soll nicht ungefragt sichtbar werden.
    /// </summary>
    private static async Task<bool> AreaRuleSetAsync(SqlConnection connection, Guid id, CancellationToken ct)
    {
        if (!await HasAreaRuleAsync(connection, ct)) return false;
        await using var cmd = new SqlCommand("SELECT CASE WHEN area_rule_at IS NULL THEN 0 ELSE 1 END FROM app.library WHERE id = @id;", connection);
        cmd.Parameters.AddWithValue("@id", id);
        return (int)(await cmd.ExecuteScalarAsync(ct) ?? 0) == 1;
    }

    /// <summary>Die Umstellung bestätigen — wer dort schreiben darf; einmal gesetzt, bleibt sie.</summary>
    private static async Task AreaRuleAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var library = await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write);
        if (library is null) return;
        if (!await HasAreaRuleAsync(connection, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status409Conflict, "Baza danych nie zna jeszcze tej zmiany (0122).");
            return;
        }
        /* 0172 — confirmed in a public group, this library is open to everybody from now on. */
        if (library.Value.AreaId is var area && await AreaIsPublicAsync(connection, area, ctx.RequestAborted) && !await AreaRuleSetAsync(connection, id, ctx.RequestAborted)
            && await NotForEverybodyAsync(connection, area, ctx.RequestAborted, only: id) is var closed && closed > 0)
        {
            await FailOpeningAsync(ctx, closed);
            return;
        }

        await using var cmd = new SqlCommand("""
            UPDATE app.library SET area_rule_at = COALESCE(area_rule_at, @now) WHERE id = @id;
            SELECT area_rule_at FROM app.library WHERE id = @id;
            """, connection);
        cmd.Parameters.AddWithValue("@id", id);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        await ctx.Response.WriteAsJsonAsync(new { areaRuleAt = await cmd.ExecuteScalarAsync(ctx.RequestAborted) });
    }

    /// <summary>Was eine Bibliothek ist (<c>books</c>, <c>knowledge</c>) — <c>null</c>: keine.</summary>
    private static async Task<string?> KindOfLibraryAsync(SqlConnection connection, Guid id, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT kind FROM app.library WHERE id = @id;", connection);
        cmd.Parameters.AddWithValue("@id", id);
        return await cmd.ExecuteScalarAsync(ct) as string;
    }

    /// <summary>Ist der Bereich offen — eine Stufe über <c>none</c> UND ein offengelegter Schlüssel?</summary>
    private static async Task<bool> AreaIsPublicAsync(SqlConnection connection, Guid areaId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT CASE WHEN EXISTS (
                SELECT 1 FROM app.area a
                 WHERE a.id = @area AND a.public_level <> N'none'
                   AND EXISTS (SELECT 1 FROM app.area_epoch e WHERE e.area_id = a.id AND e.key_public IS NOT NULL))
            THEN 1 ELSE 0 END;
            """, connection);
        cmd.Parameters.AddWithValue("@area", areaId);
        return (int)(await cmd.ExecuteScalarAsync(ct) ?? 0) == 1;
    }

    /// <summary>
    /// EINE ÖFFENTLICHE BIBLIOTHEK, ohne Konto: dieselben Hüllen, die ein
    /// Mitglied bekommt — aber nur die unter einer offengelegten Epoche (eine
    /// andere könnte der Leser ohnehin nicht öffnen) und nur, solange der
    /// Bereich offen ist. Der Dienst öffnet nichts; er gibt weiter.
    /// </summary>
    private static async Task OpenEntriesAsync(HttpContext ctx, Db db, Guid id, string? since, string? light, string? ids, string? paged = null, string? after = null)
    {
        if (!SinceOf(since, out var from) || !PageOf(paged, after, out var page)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny stan."); return; }
        /* 2026-10-24 — schwere Arten (Teile eines Quellentexts) wie bei den Mitgliedern: leicht abgleichen, bei Bedarf holen. */
        var only = ids is null ? null : ParseIds(ids);
        if (ids is not null && (only is null || only.Count > MaxHeavyBatch)) { await Fail(ctx, StatusCodes.Status400BadRequest, $"Podaj od 1 do {MaxHeavyBatch} identyfikatorów."); return; }
        var thin = light == "1" && only is null;
        if (only is not null) page = null;

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var library = await LibraryAsync(connection, id, ctx.RequestAborted);
        if (library is null || !await PublicLibraryAsync(connection, id, library.Value.AreaId, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Ta biblioteka nie jest publiczna.");
            return;
        }

        var now = DateTimeOffset.UtcNow;
        byte[] name;
        int nameEpoch;
        await using (var head = new SqlCommand("SELECT name_sealed, epoch FROM app.library WHERE id = @id;", connection))
        {
            head.Parameters.AddWithValue("@id", id);
            await using var reader = await head.ExecuteReaderAsync(ctx.RequestAborted);
            await reader.ReadAsync(ctx.RequestAborted);
            name = (byte[])reader[0];
            nameEpoch = reader.GetInt32(1);
        }

        /* 0172 — a library that keeps rights gives everybody only what everybody may have (Library.Rights.cs). */
        var gate = await GateAsync(connection, id, Reach.Everybody, ctx.RequestAborted);
        var sync = only is null && from is not null;
        var blocked = $"({Takedowns.Exists("entry", "e.id")} OR {PicturesHeld(gate, "e.")}{(gate is null ? "" : $" OR NOT ({gate.Passes("e.")})")})";
        await using var cmd = new SqlCommand($"""
            SELECT {page?.Top}e.id, e.kind, e.epoch,
                   CASE WHEN {blocked} THEN NULL ELSE {(thin ? $"CASE WHEN e.kind IN ({HeavyList}) THEN NULL ELSE e.sealed END" : "e.sealed")} END,
                   e.version, e.created_at, e.updated_at,
                   CASE WHEN {blocked} THEN COALESCE(e.deleted_at, e.updated_at) ELSE e.deleted_at END,
                   CAST(CASE WHEN e.kind IN ({HeavyList}) THEN 1 ELSE 0 END AS bit)
            FROM app.library_entry e
            WHERE e.library_id = @id
              AND {(only is not null ? $"e.deleted_at IS NULL AND e.id IN ({string.Join(", ", only.Select((_, i) => $"@e{i}"))})" : from is null ? "e.deleted_at IS NULL" : gate is null ? "e.updated_at >= @since" : $"(e.updated_at >= @since OR {gate.Touched("e.")})")}
              {(gate is null ? "" : $"AND {gate.Shown("e.", sync)}")}
              AND (e.deleted_at IS NOT NULL OR EXISTS (
                    SELECT 1 FROM app.area_epoch k WHERE k.area_id = @area AND k.epoch = e.epoch AND k.key_public IS NOT NULL))
              AND e.kind NOT IN ({HiddenFromVisitors}) AND NOT {PicturesUnsaid(gate, "e.", sync)}{page?.Where("e.")}
            ORDER BY e.updated_at{page?.Order("e.")};
            """, connection) { CommandTimeout = SaveTimeout };
        page?.Bind(cmd);
        gate?.Bind(cmd);
        cmd.Parameters.AddWithValue("@id", id);
        cmd.Parameters.AddWithValue("@area", library.Value.AreaId);
        if (only is not null) for (var i = 0; i < only.Count; i++) cmd.Parameters.AddWithValue($"@e{i}", only[i]);
        else if (from is not null) cmd.Parameters.AddWithValue("@since", from.Value);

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
                    publishedAt = (DateTimeOffset?)null,
                    publishedAs = (string?)null,
                    heavy = thin && reader.GetBoolean(8) && reader.IsDBNull(7) ? true : (bool?)null
                });
                if (page is null || (entries.Count < PageRows && bytes < PageBytes)) continue;
                next = NextOf(reader.GetDateTimeOffset(6), reader.GetGuid(0));
                cmd.Cancel();
                break;
            }
        }

        /* 2026-12-25 (order „Circles", package 4) — an entry moved out of a public collection is gone for its visitors too. */
        if (next is null && only is null && from is not null) await MovedAwayAsync(connection, id, from.Value, entries, gate, visitor: true, ctx.RequestAborted);

        ctx.Response.Headers.CacheControl = "no-cache";
        await ctx.Response.WriteAsJsonAsync(new
        {
            now,
            next,
            libraryId = Ids.ToText(id),
            areaId = Ids.ToText(library.Value.AreaId),
            nameSealed = Base64Url.Encode(name),
            nameEpoch,
            entries,
            /* 0172 — this library keeps rights: whatever whole text is in here, somebody said that everybody may have it. */
            keeps = gate is { Keeps: true } ? true : (bool?)null,
            /* 2026-12-27 (0162) — the voices of singers who agreed (`Library.Voices.cs`): a reader without an account shows no other. */
            voices = await PassingFilesAsync(connection, gate, await VoiceFilesAsync(connection, id, ctx.RequestAborted), ctx.RequestAborted)
        });
    }

    /// <summary>
    /// 2026-12-25 (order „Circles", package 4) — what a public collection never hands to a visitor: the trash (whole removed
    /// entries with their old words) and the import records (with the old values to undo). Members of the area still read
    /// them; a visitor without an account does not, not even as a tombstone.
    /// </summary>
    /* 2026-12-29 (0167) — nor the import records of an Orbis layer (what stood there before, for taking an import back). */
    /* 2026-12-31 — nor the pictures of a source text, unless the collection keeps rights and says that everybody may have them (PicturesHeld).
       Nor the records of rights: they say who gave a permission and in which letter; what a visitor may read is decided before it is sent. */
    private const string HiddenFromVisitors = $"N'trash', N'importlog', N'proposal', N'rights', N'{OrbisImportKind}', N'{OrbisOriginKind}'";

    /// <summary>2026-12-21 — darf dieser Rufer (oder jeder) diese Bibliothek lesen? Für die vorübergehende Sitzung einer Seite (<c>Cogita.Temporary.cs</c>).</summary>
    internal static async Task<bool> ReadableAsync(SqlConnection connection, Caller? caller, Guid id, Guid areaId, CancellationToken ct) =>
        /* 2026-12-25 (0151) — a page session never reads a collection notes. */
        await KindOfLibraryAsync(connection, id, ct) != NotesKind
        && (await PublicLibraryAsync(connection, id, areaId, ct)
            || (caller is not null && await CallerReadsAsync(connection, caller, id, areaId, ct)));

    /// <summary>
    /// Öffentlich lesbar: eine Bibliothek, eine Baza wiedzy (Schritt 8) oder ein
    /// Skryptorium (0124) in einem öffentlichen Bereich, deren Umstellung bestätigt ist.
    /// </summary>
    private static async Task<bool> PublicLibraryAsync(SqlConnection connection, Guid id, Guid areaId, CancellationToken ct) =>
        await KindOfLibraryAsync(connection, id, ct) is "books" or "knowledge" or "writing" or "liturgy" or OrbisKind
        && await AreaIsPublicAsync(connection, areaId, ct)
        && await AreaRuleSetAsync(connection, id, ct);

    /// <summary>
    /// 2026-10-22 (Schritt 8) — EINE DATEI EINER ÖFFENTLICHEN BIBLIOTHEK, ohne
    /// Konto: die Hülle, wie ein Mitglied sie bekommt — nur unter einer
    /// offengelegten Epoche (eine andere könnte der Leser ohnehin nicht öffnen).
    /// Ersetzt die offenen Kopien der Dateien.
    /// </summary>
    private static async Task OpenFileAsync(HttpContext ctx, Db db, IConfiguration config, Guid id, Guid fileId)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var library = await LibraryAsync(connection, id, ctx.RequestAborted);
        var row = await FileRowAsync(connection, id, fileId, ctx.RequestAborted);
        if (library is null || row is null || !await PublicLibraryAsync(connection, id, library.Value.AreaId, ctx.RequestAborted))
        {
            ctx.Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }
        await using (var shown = new SqlCommand("SELECT CASE WHEN EXISTS (SELECT 1 FROM app.area_epoch WHERE area_id = @area AND epoch = @epoch AND key_public IS NOT NULL) THEN 1 ELSE 0 END;", connection))
        {
            shown.Parameters.AddWithValue("@area", library.Value.AreaId);
            shown.Parameters.AddWithValue("@epoch", row.Value.Epoch);
            if ((int)(await shown.ExecuteScalarAsync(ctx.RequestAborted) ?? 0) != 1) { ctx.Response.StatusCode = StatusCodes.Status404NotFound; return; }
        }
        await SendSealedAsync(ctx, connection, config, id, fileId, await GateAsync(connection, id, Reach.Everybody, ctx.RequestAborted));
    }

    /// <summary>Die Kennungen aus <c>ids=a,b,c</c> — höchstens <see cref="MaxWhere"/>, sonst <c>null</c>.</summary>
    public static List<Guid>? ParseIds(string? ids)
    {
        var out_ = new List<Guid>();
        foreach (var part in (ids ?? string.Empty).Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            if (!Guid.TryParse(part, out var one)) return null;
            if (!out_.Contains(one)) out_.Add(one);
        }
        return out_.Count is 0 or > MaxWhere ? null : out_;
    }

    /// <summary>
    /// WO LIEGT DAS, WORAUF EIN EINTRAG ZEIGT? Ein Verweis über Bereiche hinweg
    /// trägt nur die Kennung seines Ziels. Gesagt wird die Bibliothek nur, wo
    /// der Rufer sie lesen darf (Mitglied, Link, oder ein öffentlicher
    /// Bereich); sonst fehlt die Kennung in der Antwort — der Leser sieht, dass
    /// es einen Verweis gibt, und nichts darüber, nicht einmal den Titel.
    /// </summary>
    private static async Task WhereAsync(HttpContext ctx, Db db, string? ids)
    {
        var wanted = ParseIds(ids);
        if (wanted is null) { await Fail(ctx, StatusCodes.Status400BadRequest, $"Od jednego do {MaxWhere} identyfikatorów."); return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var caller = await Callers.OfAsync(ctx, db, connection, learning: true);

        /*
         * 2026-10-22 (Schritt 11) — auch Einträge einer Baza wiedzy (ein Słowo, ein Widok, auf die ein Kazanie
         * verweist). Für eine Baza gilt ihre Regel (Schritt 8): wer ihren Bereich liest — oder, ohne das,
         * nur wenn der Bereich öffentlich UND die Baza geöffnet ist. Eine Bibliothek wie bisher.
         */
        var rows = new List<(Guid Entry, Guid Library, Guid Area, string Kind, bool Hidden, bool Pictures)>();
        var names = string.Join(", ", wanted.Select((_, i) => $"@e{i}"));
        await using (var cmd = new SqlCommand($"""
            SELECT e.id, l.id, l.area_id, l.kind, CAST(CASE WHEN e.kind IN ({HiddenFromVisitors}) THEN 1 ELSE 0 END AS bit), CAST(CASE WHEN e.kind = N'figures' THEN 1 ELSE 0 END AS bit)
            FROM app.library_entry e JOIN app.library l ON l.id = e.library_id
            WHERE e.id IN ({names}) AND e.deleted_at IS NULL AND l.kind IN (N'books', N'knowledge', N'writing', N'liturgy', N'{OrbisKind}');
            """, connection))
        {
            for (var i = 0; i < wanted.Count; i++) cmd.Parameters.AddWithValue($"@e{i}", wanted[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted)) rows.Add((reader.GetGuid(0), reader.GetGuid(1), reader.GetGuid(2), reader.GetString(3), reader.GetBoolean(4), reader.GetBoolean(5)));
        }

        /* Je Bereich EINE Frage — und je Baza, ob sie geöffnet ist. */
        var member = new Dictionary<Guid, bool>();
        var open = new Dictionary<Guid, bool>();
        foreach (var area in rows.Select(r => r.Area).Distinct())
        {
            member[area] = caller is not null && await Area.MayAsync(connection, caller, area, Capability.Read, ctx.RequestAborted);
            open[area] = await AreaIsPublicAsync(connection, area, ctx.RequestAborted);
        }
        /* 2026-12-30 — of the layers of Orbis only the ones this caller opens (Library.OrbisGate.cs). */
        var orbis = caller is not null && rows.Any(r => r.Kind == OrbisKind) ? await OrbisOfAsync(connection, caller, ctx.RequestAborted) : null;
        bool Member((Guid Entry, Guid Library, Guid Area, string Kind, bool Hidden, bool Pictures) r) =>
            r.Kind == OrbisKind && orbis is not null ? orbis.Opens(r.Library, r.Area) : member[r.Area];
        var settled = new Dictionary<Guid, bool>();
        foreach (var base_ in rows.Where(r => r.Kind is "knowledge" or "liturgy" or OrbisKind).Select(r => r.Library).Distinct())
            settled[base_] = await AreaRuleSetAsync(connection, base_, ctx.RequestAborted);
        /* 2026-12-31 — Hidden: what no visitor ever gets (HiddenFromVisitors), in every collection. The id of a record of rights can be worked out, so an answer
           would say that there is one. */
        bool Readable((Guid Entry, Guid Library, Guid Area, string Kind, bool Hidden, bool Pictures) r) =>
            Member(r) || (open[r.Area] && !r.Hidden && (r.Kind is "books" or "writing" || settled.GetValueOrDefault(r.Library)));

        /* 0172 — where rights are kept, only what this reader gets: a member as a member, anybody else as everybody. */
        rows.RemoveAll(r => !Readable(r));
        foreach (var one in rows.GroupBy(r => (r.Library, r.Area)).ToList())
        {
            var reads = member[one.Key.Area];
            var gate = reads ? await GateAsync(connection, one.Key.Library, caller!, one.Key.Area, ctx.RequestAborted) : await GateAsync(connection, one.Key.Library, Reach.Everybody, ctx.RequestAborted);
            /* The pictures of a text: a visitor gets them only where rights are kept and a mark says so (PicturesHeld). */
            if (!reads && gate is not { Keeps: true }) rows.RemoveAll(r => r.Library == one.Key.Library && r.Pictures && !Member(r));
            if (gate is null) continue;
            var passing = await PassingAsync(connection, gate, [.. one.Select(r => r.Entry)], ctx.RequestAborted);
            rows.RemoveAll(r => r.Library == one.Key.Library && !passing.Contains(r.Entry));
        }

        ctx.Response.Headers.CacheControl = "no-cache";
        await ctx.Response.WriteAsJsonAsync(new
        {
            found = rows.Select(r => new { entryId = Ids.ToText(r.Entry), libraryId = Ids.ToText(r.Library) })
        });
    }

    /// <param name="Again">0172 — the words are the same, only sealed anew for the other group; without it a whole text counts as saved with other words.</param>
    public sealed record MoveRequest(string? ToLibrary, string? Kind, int Epoch, string? Sealed, int Version, bool? Again = null);

    /// <summary>
    /// Wohin ein Eintrag ziehen darf (Schreiben müssen beide Seiten dürfen):
    /// <code>
    ///   books     → books      in jeden Bereich (die Sichtbarkeit folgt dem neuen Bereich)
    ///   knowledge → knowledge  in jeden Bereich — 2026-10-22 (Schritt 8): so „veröffentlicht"
    ///                          man jetzt: man trägt etwas in eine Baza eines öffentlichen Bereichs
    ///   writing   → writing    in jeden Bereich — 2026-10-23 (0124): ein Text wird öffentlich,
    ///                          indem er in das Skryptorium eines öffentlichen Bereichs zieht
    ///   sonst                  nie — 2026-10-23: die Bibliothek hält nur Quellen, aus einer
    ///                          Baza wiedzy wird dort kein Komentarz mehr
    ///   orbis     → nowhere    2026-12-29 (0167): the ids of a layer carry the layer, so its entries never move
    /// </code>
    /// </summary>
    public static bool MayMove(string? fromKind, string? toKind, bool sameArea) => (fromKind, toKind) switch
    {
        ("books", "books") => true,
        ("knowledge", "knowledge") => true,
        ("writing", "writing") => true,
        ("liturgy", "liturgy") => true,
        /* 2026-12-25 (0160) — a session goes from one Cantorium to another (its takes go with it). */
        ("studio", "studio") => true,
        _ => false
    };

    /// <summary>
    /// EINEN EINTRAG IN EINEN ANDEREN BEREICH TRAGEN — das ist jetzt, was
    /// früher „veröffentlichen" hiess: wer ihn öffentlich will, trägt ihn in
    /// die Bibliothek eines öffentlichen Bereichs. Die Hülle kommt neu
    /// versiegelt (unter dem Schlüssel des Ziels) aus dem Browser; die
    /// Kennung bleibt, so zeigen alle Verweise weiter auf ihn. Schreiben
    /// müssen beide Seiten dürfen.
    ///
    /// 2026-10-23 (0124) — und von einem Skryptorium in ein anderes: so wird ein
    /// Text öffentlich. Zwischen den Teilen (Bibliothek, Baza wiedzy, Skryptorium)
    /// zieht nichts mehr — die Bibliothek hält nur Quellen.
    ///
    /// 2026-10-22 (Schritt 8) — und von einer Baza wiedzy in eine andere, in
    /// jeden Bereich: das ist in Cogita jetzt das Veröffentlichen. Der Browser
    /// sagt vorher, dass eine öffentliche Baza als Ganze öffentlich ist.
    /// </summary>
    private static async Task MoveAsync(HttpContext ctx, Db db, Guid id, Guid entryId, MoveRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        if (!Guid.TryParse(body.ToLibrary, out var to) || to == id) { await Fail(ctx, StatusCodes.Status400BadRequest, "Wybierz inną bibliotekę."); return; }
        if (!IsKind(body.Kind)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieznany rodzaj wpisu."); return; }
        if (!Base64Url.TryDecode(body.Sealed, out var sealedBytes) || sealedBytes.Length is < 48 or > (int)MaxSealed)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Zapieczętowany wpis musi mieć najwyżej 4 MB.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var source = await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write);
        if (source is null) return;
        var target = await AllowedAsync(ctx, connection, who.Value.AccountId, to, Capability.Write);
        if (target is null) return;
        var fromKind = await KindOfLibraryAsync(connection, id, ctx.RequestAborted);
        var toKind = await KindOfLibraryAsync(connection, to, ctx.RequestAborted);
        if (!MayMove(fromKind, toKind, source.Value.AreaId == target.Value.AreaId))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Wpis przenosi się z biblioteki do biblioteki, z bazy wiedzy do bazy wiedzy albo ze skryptorium do skryptorium.");
            return;
        }
        if (body.Epoch < 1 || body.Epoch > target.Value.CurrentEpoch) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nie ma takiej epoki grupy."); return; }

        /* 0172 — in the same group the marks were said under the same lead; into another one only whoever leads there brings a wide one along. */
        var leads = source.Value.AreaId == target.Value.AreaId || await Area.MayAsync(connection, who.Value.AccountId, target.Value.AreaId, Capability.Admin, ctx.RequestAborted);
        var elsewhere = !leads && await KeptElsewhereAsync(connection, who.Value.AccountId, id, source.Value.AreaId, entryId, ctx.RequestAborted);

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);
        int? version = null;
        await using (var read = new SqlCommand(
            "SELECT version FROM app.library_entry WITH (UPDLOCK, HOLDLOCK) WHERE id = @entry AND library_id = @library AND deleted_at IS NULL;", connection, tx))
        {
            read.Parameters.AddWithValue("@entry", entryId);
            read.Parameters.AddWithValue("@library", id);
            version = await read.ExecuteScalarAsync(ctx.RequestAborted) as int?;
        }
        if (version is null) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiego wpisu nie ma."); return; }
        if (version != body.Version)
        {
            ctx.Response.StatusCode = StatusCodes.Status409Conflict;
            await ctx.Response.WriteAsJsonAsync(new { error = "Ktoś zmienił ten wpis w międzyczasie — wczytaj nowszą wersję.", verdict = "stale", version });
            return;
        }

        /* A record of a right goes to members at most because of its kind; so it does not become something else on the way, nor anything else a record. */
        await using (var kindOf = new SqlCommand("SELECT kind FROM app.library_entry WHERE id = @entry;", connection, tx))
        {
            kindOf.Parameters.AddWithValue("@entry", entryId);
            if ((await kindOf.ExecuteScalarAsync(ctx.RequestAborted) as string == RecordKind) != (body.Kind == RecordKind)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Zapis o prawach zostaje zapisem o prawach."); return; }
        }

        if (body.Again != true && !await SameWordsAsync(connection, tx, entryId, sealedBytes, ctx.RequestAborted)) await ForgetMarkAsync(connection, tx, id, to, entryId, body.Kind!, ctx.RequestAborted);
        /* 0172 — not to where nobody asks for rights, if more people would read it there than may. */
        if (await LosesGuardAsync(connection, tx, id, to, target.Value.AreaId, "SELECT @one", ctx.RequestAborted, entryId, elsewhere) is var loses && loses > 0)
        {
            await FailLosesGuardAsync(ctx, to, loses);
            return;
        }
        await CarryMarksAsync(connection, tx, id, "SELECT @one", leads, ctx.RequestAborted, await KeepsRightsAsync(connection, tx, to, ctx.RequestAborted), elsewhere, entryId);

        var now = DateTimeOffset.UtcNow;
        /*
         * 2026-12-25 (order „Circles", package 4; 0158) — THE HISTORY STAYS IN ITS CIRCLE: the earlier versions (and the one
         * moving now, sealed for the old circle) go to app.library_entry_version_left under the old collection; the entry starts
         * again at version 1 and with today as its day, so readers of the new collection neither receive them nor learn that there
         * are any. Without 0158 the move works as before (the versions stay with the entry).
         */
        var left = await HistoryLeftAsync(connection, tx, ctx.RequestAborted);
        await using (var move = new SqlCommand(left ? """
            INSERT INTO app.library_entry_version_left (entry_id, from_library_id, left_at, version, kind, epoch, sealed, written_at, written_by_account_id)
            SELECT entry_id, @from, @now, version, kind, epoch, sealed, written_at, written_by_account_id FROM app.library_entry_version WHERE entry_id = @entry;
            INSERT INTO app.library_entry_version_left (entry_id, from_library_id, left_at, version, kind, epoch, sealed, written_at, written_by_account_id)
            SELECT id, @from, @now, version, kind, epoch, sealed, updated_at, written_by_account_id FROM app.library_entry
             WHERE id = @entry AND sealed IS NOT NULL
               AND NOT EXISTS (SELECT 1 FROM app.library_entry_version v WHERE v.entry_id = @entry AND v.version = app.library_entry.version);
            DELETE FROM app.library_entry_version WHERE entry_id = @entry;
            DELETE FROM app.library_public_ref WHERE entry_id = @entry OR ref_id = @entry;
            UPDATE app.library_entry
               SET library_id = @to, kind = @kind, epoch = @epoch, sealed = @sealed, version = 1, created_at = @now, updated_at = @now,
                   written_by_account_id = @account,
                   published_at = NULL, published_as = NULL, public_key = NULL, public_sort = NULL, public_summary = NULL, public_json = NULL
             WHERE id = @entry;
            """ : """
            INSERT INTO app.library_entry_version (entry_id, version, kind, epoch, sealed, written_at, written_by_account_id)
            SELECT id, version, kind, epoch, sealed, updated_at, written_by_account_id FROM app.library_entry
             WHERE id = @entry AND sealed IS NOT NULL
               AND NOT EXISTS (SELECT 1 FROM app.library_entry_version v WHERE v.entry_id = @entry AND v.version = app.library_entry.version);
            DELETE FROM app.library_public_ref WHERE entry_id = @entry OR ref_id = @entry;
            UPDATE app.library_entry
               SET library_id = @to, kind = @kind, epoch = @epoch, sealed = @sealed, version = version + 1, updated_at = @now,
                   written_by_account_id = @account,
                   published_at = NULL, published_as = NULL, public_key = NULL, public_sort = NULL, public_summary = NULL, public_json = NULL
             WHERE id = @entry;
            """, connection, tx))
        {
            move.Parameters.AddWithValue("@entry", entryId);
            move.Parameters.AddWithValue("@from", id);
            move.Parameters.AddWithValue("@to", to);
            move.Parameters.AddWithValue("@kind", body.Kind!);
            move.Parameters.AddWithValue("@epoch", body.Epoch);
            move.Parameters.AddBlob("@sealed", sealedBytes);
            move.Parameters.AddWithValue("@now", now);
            move.Parameters.AddWithValue("@account", who.Value.AccountId);
            await move.ExecuteNonQueryAsync(ctx.RequestAborted);
        }
        if (await SettleAsync(connection, tx, to, "SELECT @one", moved: true, marked: false, ctx.RequestAborted, entryId) is { Count: > 0 } unmarked)
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            await FailUnmarkedAsync(ctx, to, unmarked);
            return;
        }

        /*
         * Die ALTE Bibliothek muss beim nächsten Abgleich erfahren, dass er fort
         * ist: ein Grabstein mit derselben Kennung geht nicht (sie ist jetzt die
         * des Eintrags drüben) — deshalb steht der Umzug in einer eigenen Spur.
         */
        await using (var gone = new SqlCommand("""
            IF OBJECT_ID(N'app.library_moved', N'U') IS NOT NULL
                INSERT INTO app.library_moved (entry_id, from_library_id, moved_at) VALUES (@entry, @from, @now);
            """, connection, tx))
        {
            gone.Parameters.AddWithValue("@entry", entryId);
            gone.Parameters.AddWithValue("@from", id);
            gone.Parameters.AddWithValue("@now", now);
            await gone.ExecuteNonQueryAsync(ctx.RequestAborted);
        }

        await tx.CommitAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { entryId = Ids.ToText(entryId), libraryId = Ids.ToText(to), version = left ? 1 : version + 1, updatedAt = now, historyLeft = left });
    }

    /// <summary>The very same envelope as the one that is stored. Sealed anew it is another one each time: then only the app knows, and says <c>again</c>.</summary>
    private static async Task<bool> SameWordsAsync(SqlConnection connection, SqlTransaction tx, Guid entry, byte[] words, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT sealed FROM app.library_entry WHERE id = @entry;", connection, tx);
        cmd.Parameters.AddWithValue("@entry", entry);
        return await cmd.ExecuteScalarAsync(ct) is byte[] stored && stored.AsSpan().SequenceEqual(words);
    }

    /// <summary>2026-12-25 (0158) — is the table of versions left behind there?</summary>
    internal static async Task<bool> HistoryLeftAsync(SqlConnection connection, SqlTransaction? tx, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT CASE WHEN OBJECT_ID(N'app.library_entry_version_left', N'U') IS NULL THEN 0 ELSE 1 END;", connection, tx);
        return (int)(await cmd.ExecuteScalarAsync(ct) ?? 0) == 1;
    }
}

public static partial class Library
{
    /// <summary>Einträge, die seit <paramref name="since"/> aus dieser Bibliothek fortgezogen sind — als Grabsteine für den Abgleich.</summary>
    /// <remarks>0172 — as for every other tombstone: only to those who could have had the entry; to anybody else it would say that there was something.</remarks>
    private static async Task MovedAwayAsync(SqlConnection connection, Guid id, DateTimeOffset since, List<object> into, Gate? gate, bool visitor, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            IF OBJECT_ID(N'app.library_moved', N'U') IS NOT NULL
                SELECT m.entry_id, e.kind, m.moved_at FROM app.library_moved m JOIN app.library_entry e ON e.id = m.entry_id
                 WHERE m.from_library_id = @id AND m.moved_at >= @since AND e.library_id <> @id{(gate is null ? "" : $" AND {gate.HadBeforeMove("e.")}")}
                   {(visitor ? $"AND e.kind NOT IN ({HiddenFromVisitors}) AND NOT {PicturesUnsaid(gate, "e.", sync: true)}" : "")};
            """, connection);
        gate?.Bind(cmd);
        cmd.Parameters.AddWithValue("@id", id);
        cmd.Parameters.AddWithValue("@since", since);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            into.Add(new
            {
                entryId = Ids.ToText(reader.GetGuid(0)),
                kind = reader.GetString(1),
                epoch = 1,
                @sealed = (string?)null,
                version = 0,
                createdAt = reader.GetDateTimeOffset(2),
                updatedAt = reader.GetDateTimeOffset(2),
                deletedAt = (DateTimeOffset?)reader.GetDateTimeOffset(2),
                publishedAt = (DateTimeOffset?)null,
                publishedAs = (string?)null
            });
        }
    }
}
