using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-11-03 — VIELE EINTRÄGE IN EINEM ZUG, ALLE ODER KEINER (der Import einer Baza wiedzy).
///
/// <para>
/// Ein Import legt neue Rodzaje und Einträge an und ändert bestehende, die auf sie zeigen. Einzeln
/// gespeichert, blieb nach einem Fehler die Hälfte stehen — ein Feld, das auf einen Rodzaj zeigt, den
/// es nie gab. Hier geht der ganze Zapis in EINER Transaktion: jeder Eintrag wird geprüft (gehört er
/// dieser Bibliothek, ist sein Stand noch der, auf dem der Browser geändert hat), und nur, wenn alle
/// stimmen, wird geschrieben — in der Reihenfolge, in der sie kommen. Sonst bleibt alles, wie es war,
/// und die Antwort nennt jeden Eintrag, der nicht ging.
/// </para>
///
/// <para>
/// Wie <see cref="SaveAsync"/> je Eintrag: die alte Hülle bleibt als Fassung, der Dienst liest nichts.
/// </para>
///
/// <para>
/// 2026-11-03 — AUCH LÖSCHEN IM SELBEN ZUG (`remove`: Kennung und Stand): ein Import, der Einträge anlegt, ändert und
/// löscht, geht ganz oder gar nicht. Gelöscht wird wie bei <see cref="RemoveAsync"/> — die letzte Hülle bleibt als
/// Fassung (wiederherstellbar), ein Grabstein für den Abgleich —, und nur, was in dieser Bibliothek liegt, noch nicht
/// gelöscht ist und den Stand hat, den der Browser sah.
/// </para>
/// </summary>
public static partial class Library
{
    /// <summary>Höchstens so viele Einträge in einem Zapis.</summary>
    public const int MaxSaveBatch = 5000;
    /// <summary>Höchstens so viele Bytes versiegelter Hüllen zusammen.</summary>
    public const long MaxSaveBatchBytes = 40L * 1024 * 1024;
    /// <summary>Wie gross die Anfrage sein darf (base64 und JSON um die Hüllen).</summary>
    private const long MaxSaveBatchRequest = 64L * 1024 * 1024;

    /*
     * 2026-11-22 (A4) — EIN GROSSER IMPORT IN STÜCKEN (0143): der Browser legt die versiegelten Einträge Stück für Stück
     * ab (`…/entries/save/stage`, je Anfrage unter der Grenze des IIS von 30 MB), das letzte `…/entries/save` mit
     * `"stage"` schreibt alle in EINER Transaktion — mit denselben Prüfungen wie ein Zapis aus einem Guss.
     */
    /// <summary>Höchstens so viele Einträge (mit Löschungen) in einem Zapis aus Stücken.</summary>
    public const int MaxStagedItems = 20_000;
    /// <summary>Höchstens so viele Bytes versiegelter Hüllen in einem Zapis aus Stücken.</summary>
    public const long MaxStagedBytes = 160L * 1024 * 1024;
    /// <summary>Ein Stück: so viele Einträge, so viele Bytes Hüllen (der Browser schickt höchstens 2000 und ~12 MB).</summary>
    public const int MaxStagePartItems = 5000;
    public const long MaxStagePartBytes = 24L * 1024 * 1024;
    /// <summary>Ein Stück bleibt unter der Grenze des IIS (30 000 000 Bytes je Anfrage).</summary>
    private const long MaxStageRequest = 30_000_000;
    private const int MaxStageParts = 1000;
    /// <summary>Was so lange liegt (ein abgebrochener Import), räumt das nächste Stück fort.</summary>
    private static readonly TimeSpan StageLife = TimeSpan.FromHours(1);

    public sealed record SaveManyEntry(string? EntryId, string? Kind, int Epoch, string? Sealed, int Version);
    public sealed record SaveManyRemove(string? EntryId, int Version);
    /// <summary>2026-11-22 — `Stage`: das Zeichen der abgelegten Stücke (0143); sie kommen vor `Entries` und `Remove`.</summary>
    /// <summary>0172 — <c>Reach</c>: how far whole texts and files go (Library.Rights.cs); always in the last request, also of a save in pieces.</summary>
    public sealed record SaveManyRequest(List<SaveManyEntry>? Entries, List<SaveManyRemove>? Remove = null, string? Stage = null, List<SaveManyReach>? Reach = null);
    /// <summary>2026-11-22 — ein Stück: ohne `Token` beginnt es einen neuen Zapis (dann `Part` 0); dasselbe Stück zweimal ersetzt das erste.</summary>
    public sealed record SaveStageRequest(string? Token, int Part, List<SaveManyEntry>? Entries, List<SaveManyRemove>? Remove = null);

    /// <summary>Ein geprüfter Eintrag, der in diesem Zapis gelöscht wird.</summary>
    public sealed record SaveManyGone(Guid Id, int Version);

    /// <summary>Ein geprüfter Eintrag eines Zapis.</summary>
    public sealed record SaveManyRow(Guid Id, string Kind, int Epoch, byte[] Sealed, int Version);

    private static void MapBatch(WebApplication app)
    {
        app.MapPost("/workspace/library/{id:guid}/entries/save", SaveManyAsync)
            .WithMetadata(new Microsoft.AspNetCore.Mvc.RequestSizeLimitAttribute(MaxSaveBatchRequest));
        app.MapPost("/workspace/library/{id:guid}/entries/save/stage", StageAsync)
            .WithMetadata(new Microsoft.AspNetCore.Mvc.RequestSizeLimitAttribute(MaxStageRequest));
        /* 2026-12-08 — mehrere Bibliotheken in EINER Transaktion (ein Werk und seine Baza wiedzy). */
        app.MapPost("/workspace/library/save-together", SaveTogetherAsync)
            .WithMetadata(new Microsoft.AspNetCore.Mvc.RequestSizeLimitAttribute(MaxSaveBatchRequest));
        /* 2026-12-26 — viele Einträge in eine andere Baza desselben Bereichs, und was sich dabei ändert, in EINER Transaktion (Library.MoveTogether.cs). */
        app.MapPost("/workspace/library/move-together", MoveTogetherAsync)
            .WithMetadata(new Microsoft.AspNetCore.Mvc.RequestSizeLimitAttribute(MaxSaveBatchRequest));
    }

    /// <summary>
    /// Was hereinkommt, ohne Datenbank geprüft (<c>Api.Tests/LibraryChecks.cs</c>): 1 bis <see cref="MaxSaveBatch"/>
    /// Einträge, jeder einmal, mit Art, Epoche, Hülle (48 Bytes bis 4 MB) und Stand; zusammen höchstens
    /// <see cref="MaxSaveBatchBytes"/>. Die Reihenfolge bleibt.
    /// </summary>
    public static (List<SaveManyRow>? Rows, string? Error) ReadSaveMany(SaveManyRequest? body) => ReadSaveMany(body, MaxSaveBatch, MaxSaveBatchBytes);

    /// <summary>2026-11-22 — dasselbe mit anderen Grenzen: ein Stück (<see cref="MaxStagePartItems"/>), ein Zapis aus Stücken (<see cref="MaxStagedItems"/>).</summary>
    public static (List<SaveManyRow>? Rows, string? Error) ReadSaveMany(SaveManyRequest? body, int maxItems, long maxBytes)
    {
        /* 0172 — a right alone may change, without any entry. */
        var marks = body?.Reach is { Count: > 0 };
        var list = body?.Entries ?? (body?.Remove is { Count: > 0 } || marks ? [] : null);
        var all = (list?.Count ?? 0) + (body?.Remove?.Count ?? 0);
        if (list is null || all == 0 && !marks || all > maxItems) return (null, $"Od 1 do {maxItems} wpisów w jednym zapisie.");
        var rows = new List<SaveManyRow>(list.Count);
        var seen = new HashSet<Guid>();
        long total = 0;
        foreach (var one in list)
        {
            if (one is null || !Guid.TryParse(one.EntryId, out var id)) return (null, "Nieczytelny identyfikator wpisu.");
            var name = Ids.ToText(id);
            if (!seen.Add(id)) return (null, $"Wpis {name} stoi w zapisie dwa razy.");
            if (!IsKind(one.Kind)) return (null, $"Nieznany rodzaj wpisu {name}.");
            if (one.Epoch < 1) return (null, "Nie ma takiej epoki grupy.");
            if (one.Version < 0) return (null, $"Nieczytelny stan wpisu {name}.");
            if (!Base64Url.TryDecode(one.Sealed, out var bytes) || bytes.Length is < 48 or > (int)MaxSealed)
                return (null, $"Zapieczętowany wpis {name} musi mieć najwyżej 4 MB.");
            total += bytes.Length;
            if (total > maxBytes) return (null, $"Zapis jest za duży (więcej niż {maxBytes / (1024 * 1024)} MB) — podziel go na mniejsze części.");
            rows.Add(new SaveManyRow(id, one.Kind!, one.Epoch, bytes, one.Version));
        }
        return (rows, null);
    }

    /// <summary>
    /// 2026-11-03 — was gelöscht wird, ohne Datenbank geprüft: jede Kennung einmal, nicht zugleich gespeichert, ein Stand
    /// ab 1 (es gibt ihn). Leer, wenn nichts gelöscht wird.
    /// </summary>
    public static (List<SaveManyGone>? Gone, string? Error) ReadSaveRemove(SaveManyRequest? body, IReadOnlyList<SaveManyRow> rows)
    {
        var gone = new List<SaveManyGone>();
        var saved = rows.Select(r => r.Id).ToHashSet();
        var seen = new HashSet<Guid>();
        foreach (var one in body?.Remove ?? [])
        {
            if (one is null || !Guid.TryParse(one.EntryId, out var id)) return (null, "Nieczytelny identyfikator wpisu do usunięcia.");
            var name = Ids.ToText(id);
            if (!seen.Add(id)) return (null, $"Wpis {name} stoi na liście do usunięcia dwa razy.");
            if (saved.Contains(id)) return (null, $"Wpis {name} jest w tym zapisie i do zapisania, i do usunięcia.");
            if (one.Version < 1) return (null, $"Nieczytelny stan wpisu {name} do usunięcia.");
            gone.Add(new SaveManyGone(id, one.Version));
        }
        return (gone, null);
    }

    /// <summary>
    /// 2026-11-03 — welche Löschungen nicht gehen (<paramref name="had"/>: Bibliothek, Stand, schon gelöscht) — ohne
    /// Datenbank prüfbar.
    /// </summary>
    public static List<SaveManyProblem> RemoveManyProblems(Guid library, IReadOnlyList<SaveManyGone> gone, IReadOnlyDictionary<Guid, (Guid Library, int Version, bool Deleted)> had)
    {
        var problems = new List<SaveManyProblem>();
        foreach (var one in gone)
        {
            var name = Ids.ToText(one.Id);
            if (!had.TryGetValue(one.Id, out var now) || now.Deleted) problems.Add(new SaveManyProblem(name, "nie ma go już w bibliotece (nie ma czego usunąć)", 0));
            else if (now.Library != library) problems.Add(new SaveManyProblem(name, "należy do innej biblioteki", null));
            else if (now.Version != one.Version) problems.Add(new SaveManyProblem(name, "ktoś zmienił go w międzyczasie", now.Version));
        }
        return problems;
    }

    /// <summary>Ein Problem eines Eintrags, wie die Antwort es nennt.</summary>
    public sealed record SaveManyProblem(string EntryId, string Error, int? Version);

    /// <summary>
    /// Welche Einträge nicht gehen, aus dem, was die Datenbank für sie hält (<paramref name="had"/>: Bibliothek und Stand
    /// der vorhandenen) — leer, wenn alle gehen. Ohne Datenbank prüfbar.
    /// </summary>
    public static List<SaveManyProblem> SaveManyProblems(Guid library, IReadOnlyList<SaveManyRow> rows, IReadOnlyDictionary<Guid, (Guid Library, int Version)> had)
    {
        var problems = new List<SaveManyProblem>();
        foreach (var row in rows)
        {
            var name = Ids.ToText(row.Id);
            if (had.TryGetValue(row.Id, out var now))
            {
                if (now.Library != library) problems.Add(new SaveManyProblem(name, "należy do innej biblioteki", null));
                else if (now.Version != row.Version) problems.Add(new SaveManyProblem(name, "ktoś zmienił go w międzyczasie", now.Version));
            }
            else if (row.Version != 0)
            {
                problems.Add(new SaveManyProblem(name, "nie ma go już w bibliotece", 0));
            }
        }
        return problems;
    }

    private static async Task SaveManyAsync(HttpContext ctx, Db db, Guid id, SaveManyRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        /* 2026-11-22 (A4) — mit "stage": erst die abgelegten Stücke dieses Kontos und dieser Bibliothek, dann der Rest dieser Anfrage. */
        Guid? token = null;
        if (!string.IsNullOrEmpty(body?.Stage))
        {
            if (!Guid.TryParse(body.Stage, out var parsed))
            {
                await Fail(ctx, StatusCodes.Status400BadRequest, "Nic nie zapisano: nieczytelny znacznik części zapisu.");
                return;
            }
            token = parsed;
        }

        var (reach, reachError) = ReadReach(body?.Reach);
        if (reach is null) { await Fail(ctx, StatusCodes.Status400BadRequest, $"Nic nie zapisano: {reachError}"); return; }

        List<SaveManyRow>? rows = null;
        List<SaveManyGone>? gone = null;
        if (token is null)
        {
            (rows, var error) = ReadSaveMany(body);
            if (rows is null)
            {
                await Fail(ctx, StatusCodes.Status400BadRequest, $"Nic nie zapisano: {error}");
                return;
            }
            (gone, var goneError) = ReadSaveRemove(body, rows);
            if (gone is null)
            {
                await Fail(ctx, StatusCodes.Status400BadRequest, $"Nic nie zapisano: {goneError}");
                return;
            }
        }

        ServiceFault.NothingSavedYet(ctx);
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var library = await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write);
        if (library is null) return;
        if (token is Guid stage)
        {
            var parts = await StagedPartsAsync(connection, stage, id, who.Value.AccountId, ctx.RequestAborted);
            if (parts.Count == 0)
            {
                await Fail(ctx, StatusCodes.Status409Conflict, "Nic nie zapisano: części tego zapisu już nie ma (minęła godzina albo zapis się zakończył) — zapisz jeszcze raz.");
                return;
            }
            var merged = MergeStage(parts, body);
            (rows, var error) = ReadSaveMany(merged, MaxStagedItems, MaxStagedBytes);
            if (rows is not null) (gone, error) = ReadSaveRemove(merged, rows);
            if (rows is null || gone is null)
            {
                await DropStageAsync(connection, null, stage, ctx.RequestAborted);
                await Fail(ctx, StatusCodes.Status400BadRequest, $"Nic nie zapisano: {error}");
                return;
            }
        }
        if (rows is null || gone is null) return;
        if (rows.Any(r => r.Epoch > library.Value.CurrentEpoch))
        {
            if (token is Guid stale) await DropStageAsync(connection, null, stale, ctx.RequestAborted);
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nic nie zapisano: nie ma takiej epoki grupy.");
            return;
        }
        /* 2026-12-25 (0151) — in a collection notes every entry carries the one neutral kind. */
        var libraryKind = await KindOfLibraryAsync(connection, id, ctx.RequestAborted) ?? "";
        if (rows.Any(r => !NoteKindFits(libraryKind, r.Kind)))
        {
            if (token is Guid odd) await DropStageAsync(connection, null, odd, ctx.RequestAborted);
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nic nie zapisano: w notatkach każdy wpis ma ten sam rodzaj.");
            return;
        }

        if (reach.Count > 0 && !await Schema.RightsAsync(connection, ctx.RequestAborted)) { await FailNoRights(ctx); return; }

        var leads = await LeadsForAsync(connection, who.Value.AccountId, library.Value.AreaId, reach, ctx.RequestAborted);

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);

        var (problems, had, growth) = await LockPartAsync(connection, tx, id, rows, gone, reach, ctx.RequestAborted);
        if (problems.Count > 0)
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            if (token is Guid conflicted) await DropStageAsync(connection, null, conflicted, ctx.RequestAborted);
            ctx.Response.StatusCode = StatusCodes.Status409Conflict;
            var stale = problems.Any(p => p.Version is not null);
            await ctx.Response.WriteAsJsonAsync(new
            {
                error = $"Nic nie zapisano: {problems.Count} {(problems.Count == 1 ? "wpis nie może" : "wpisów nie może")} być zapisanych ({string.Join("; ", problems.Take(5).Select(p => $"{p.EntryId}: {p.Error}"))}{(problems.Count > 5 ? "; …" : "")}).",
                verdict = stale ? "stale" : "conflict",
                problems = problems.Select(p => new { entryId = p.EntryId, error = p.Error, version = p.Version })
            });
            return;
        }

        if (await FullAsync(connection, tx, id, growth, MaxEntriesOf(ctx), ctx.RequestAborted) is int entries)
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            if (token is Guid full) await DropStageAsync(connection, null, full, ctx.RequestAborted);
            await FailEntriesFull(ctx, id, entries, growth, MaxEntriesOf(ctx));
            return;
        }

        var begun = DateTimeOffset.UtcNow;
        var (saved, removed) = await WritePartAsync(connection, tx, id, rows, gone, had, who.Value.AccountId, DateTimeOffset.MinValue, ctx.RequestAborted);
        if (await RightsHoldAsync(ctx, connection, tx, id, reach, begun, leads) is not int waits)
        {
            if (token is Guid refused) await DropStageAsync(connection, null, refused, ctx.RequestAborted);
            return;
        }

        /* 2026-11-22 — die Stücke gehen mit derselben Transaktion: geschrieben ist, was sie trugen. */
        if (token is Guid done) await DropStageAsync(connection, tx, done, ctx.RequestAborted);

        ServiceFault.MayBeSaved(ctx);
        await tx.CommitAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { saved = saved.Count, entries = saved, removed, waits });
    }

    /*
     * 2026-12-08 — DIE GEMEINSAMEN SCHRITTE EINES ZAPIS (eine Bibliothek), damit derselbe Zapis auch mehrere Bibliotheken in
     * EINER Transaktion schreiben kann (`/workspace/library/save-together`: das Werk im Skryptorium und seine Baza wiedzy).
     */

    /// <summary>
    /// Sperrt, was es schon gibt (bis zum Ende der Transaktion), und nennt, was nicht geht — leer, wenn alles geht. `Growth`
    /// (2026-12-29): um so viele Einträge wächst die Bibliothek — neue und wiedergeholte dazu, gelöschte fort.
    /// 0172 — what only gets a mark is locked here too, always the entries first, then the marks: two saves that mark the same thing would otherwise both
    /// find no mark and both write one, or wait for each other.
    /// </summary>
    private static async Task<(List<SaveManyProblem> Problems, Dictionary<Guid, (Guid Library, int Version)> Had, int Growth)> LockPartAsync(
        SqlConnection connection, SqlTransaction tx, Guid library, IReadOnlyList<SaveManyRow> rows, IReadOnlyList<SaveManyGone> gone, IReadOnlyList<ReachRow> marks, CancellationToken ct)
    {
        var had = new Dictionary<Guid, (Guid Library, int Version)>();
        var hadGone = new Dictionary<Guid, (Guid Library, int Version, bool Deleted)>();
        foreach (var chunk in rows.Select(r => r.Id).Concat(gone.Select(g => g.Id)).Concat(marks.Where(m => m.Entry is not null).Select(m => m.Entry!.Value)).Distinct().Chunk(500))
        {
            var names = string.Join(", ", chunk.Select((_, i) => $"@i{i}"));
            /* By their ids and nothing else: in a small table the database likes to read a whole other index instead, and holds it while another save needs it (1205).
               With 7,000 entries it chooses this way by itself, with the same number of pages read: naming it costs nothing there. */
            await using var read = new SqlCommand(
                $"SELECT id, library_id, version, CASE WHEN deleted_at IS NULL THEN 0 ELSE 1 END FROM app.library_entry WITH (UPDLOCK, HOLDLOCK, FORCESEEK (pk_library_entry (id))) WHERE id IN ({names});", connection, tx) { CommandTimeout = SaveTimeout };
            for (var i = 0; i < chunk.Length; i++) read.Parameters.AddWithValue($"@i{i}", chunk[i]);
            await using var reader = await read.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                had[reader.GetGuid(0)] = (reader.GetGuid(1), reader.GetInt32(2));
                hadGone[reader.GetGuid(0)] = (reader.GetGuid(1), reader.GetInt32(2), reader.GetInt32(3) == 1);
            }
        }
        foreach (var chunk in marks.Where(m => m.File is not null).Select(m => m.File!.Value).Chunk(500))
        {
            await using var hold = new SqlCommand($"DECLARE @one int; SELECT @one = size FROM app.library_file WITH (UPDLOCK, HOLDLOCK, FORCESEEK (pk_library_file (id))) WHERE id IN ({string.Join(", ", chunk.Select((_, i) => $"@f{i}"))});", connection, tx) { CommandTimeout = SaveTimeout };
            for (var i = 0; i < chunk.Length; i++) hold.Parameters.AddWithValue($"@f{i}", chunk[i]);
            await hold.ExecuteNonQueryAsync(ct);
        }
        var problems = SaveManyProblems(library, rows, had);
        problems.AddRange(RemoveManyProblems(library, gone, hadGone));
        return (problems, had, rows.Count(r => !hadGone.TryGetValue(r.Id, out var before) || before.Deleted) - gone.Count);
    }

    /// <summary>
    /// 0172 — the marks of this save, and whether what arrived may lie here (Library.Rights.cs). <c>null</c>: said no, everything rolled back. Otherwise how
    /// many marks wait for whoever leads the group.
    /// </summary>
    private static async Task<int?> RightsHoldAsync(HttpContext ctx, SqlConnection connection, SqlTransaction tx, Guid library, List<ReachRow> reach, DateTimeOffset begun, bool leads)
    {
        if (await WriteReachAsync(connection, tx, library, reach, begun, leads, ctx.RequestAborted) is not int waits)
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nic nie zapisano: oznaczenie praw nazywa coś, czego nie ma w tej bibliotece.");
            return null;
        }
        if (await SettleAsync(connection, tx, library, SavedIds, moved: false, marked: reach.Count > 0, ctx.RequestAborted) is { Count: > 0 } unmarked)
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            await FailUnmarkedAsync(ctx, library, unmarked);
            return null;
        }
        return waits;
    }

    /* -- 2026-12-08: EIN ZAPIS ÜBER MEHRERE BIBLIOTHEKEN ------------------------------------------------------------- */

    /// <summary>Höchstens so viele Bibliotheken in einem gemeinsamen Zapis.</summary>
    public const int MaxTogetherParts = 8;

    /// <summary>2026-12-08 — der Teil einer Bibliothek: wie ein Zapis (`Entries`, `Remove`) oder ihre abgelegten Stücke (`Stage`).</summary>
    public sealed record SaveTogetherPart(string? Library, List<SaveManyEntry>? Entries, List<SaveManyRemove>? Remove = null, string? Stage = null, List<SaveManyReach>? Reach = null);
    public sealed record SaveTogetherRequest(List<SaveTogetherPart>? Parts);

    /// <summary>Ein gelesener Teil: seine Bibliothek, das Zeichen seiner Stücke (oder keines) und, ohne Stücke, seine geprüften Zeilen.</summary>
    public sealed record TogetherPart(Guid Library, Guid? Stage, SaveManyRequest Body, List<SaveManyRow>? Rows, List<SaveManyGone>? Gone, bool Leads = false);

    /// <summary>
    /// 2026-12-08 — was ein gemeinsamer Zapis trägt, ohne Datenbank geprüft (<c>Api.Tests/LibraryChecks.cs</c>): 1 bis
    /// <see cref="MaxTogetherParts"/> Teile, jede Bibliothek einmal; ein Teil ohne Stücke wie ein Zapis, zusammen höchstens
    /// <see cref="MaxSaveBatch"/> Einträge und <see cref="MaxSaveBatchBytes"/>; kein Eintrag in zwei Teilen.
    /// </summary>
    public static (List<TogetherPart>? Parts, string? Error) ReadSaveTogether(SaveTogetherRequest? body)
    {
        var list = body?.Parts;
        if (list is null || list.Count == 0 || list.Count > MaxTogetherParts) return (null, $"Od 1 do {MaxTogetherParts} bibliotek w jednym zapisie.");
        var parts = new List<TogetherPart>(list.Count);
        var libraries = new HashSet<Guid>();
        int items = 0;
        long bytes = 0;
        foreach (var one in list)
        {
            if (one is null || !Guid.TryParse(one.Library, out var library)) return (null, "Nieczytelny identyfikator biblioteki.");
            if (!libraries.Add(library)) return (null, $"Biblioteka {Ids.ToText(library)} stoi w zapisie dwa razy.");
            var (reach, reachError) = ReadReach(one.Reach);
            if (reach is null) return (null, $"Biblioteka {Ids.ToText(library)}: {reachError}");
            var request = new SaveManyRequest(one.Entries, one.Remove, Reach: one.Reach);
            if (!string.IsNullOrEmpty(one.Stage))
            {
                if (!Guid.TryParse(one.Stage, out var stage)) return (null, "Nieczytelny znacznik części zapisu.");
                if ((one.Entries?.Count ?? 0) + (one.Remove?.Count ?? 0) > 0) return (null, $"Biblioteka {Ids.ToText(library)}: albo części zapisu, albo wpisy.");
                parts.Add(new TogetherPart(library, stage, request, null, null));
                continue;
            }
            var (rows, error) = ReadSaveMany(request);
            if (rows is null) return (null, $"Biblioteka {Ids.ToText(library)}: {error}");
            var (gone, goneError) = ReadSaveRemove(request, rows);
            if (gone is null) return (null, $"Biblioteka {Ids.ToText(library)}: {goneError}");
            items += rows.Count + gone.Count;
            bytes += rows.Sum(r => (long)r.Sealed.Length);
            if (items > MaxSaveBatch) return (null, $"Od 1 do {MaxSaveBatch} wpisów w jednym zapisie (bez części).");
            if (bytes > MaxSaveBatchBytes) return (null, $"Zapis jest za duży (więcej niż {MaxSaveBatchBytes / (1024 * 1024)} MB) — podziel go na mniejsze części.");
            parts.Add(new TogetherPart(library, null, request, rows, gone));
        }
        return (parts, CrossPartProblem(parts.Where(p => p.Rows is not null).Select(p => (p.Rows!, p.Gone!))));
    }

    /// <summary>2026-12-08 — ein Eintrag gehört zu einer Bibliothek: steht er in zwei Teilen, geht nichts. <c>null</c>, wenn keiner.</summary>
    public static string? CrossPartProblem(IEnumerable<(List<SaveManyRow> Rows, List<SaveManyGone> Gone)> parts)
    {
        var seen = new HashSet<Guid>();
        foreach (var (rows, gone) in parts)
        {
            foreach (var id in rows.Select(r => r.Id).Concat(gone.Select(g => g.Id)).Distinct())
                if (!seen.Add(id)) return $"Wpis {Ids.ToText(id)} stoi w zapisie w dwóch bibliotekach.";
        }
        return null;
    }

    /// <summary>
    /// 2026-12-08 — EIN ZAPIS, MEHRERE BIBLIOTHEKEN, EINE TRANSAKTION. Ein Werk im Skryptorium und seine Baza wiedzy ändern sich
    /// zusammen (ein Import trägt beide Teile, und was der eine Teil löscht, ändert der andere mit): jede Bibliothek wird
    /// geprüft wie bei <see cref="SaveManyAsync"/> (schreiben dürfen, Epoche, Stand jedes Eintrags, Platz), und nur, wenn ALLE
    /// stimmen, wird geschrieben — sonst bleibt alles, wie es war, und die Antwort nennt jeden Eintrag jeder Bibliothek.
    /// </summary>
    private static async Task SaveTogetherAsync(HttpContext ctx, Db db, SaveTogetherRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        var (read, error) = ReadSaveTogether(body);
        if (read is null || error is not null)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, $"Nic nie zapisano: {error}");
            return;
        }

        ServiceFault.NothingSavedYet(ctx);
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var parts = await OpenPartsAsync(ctx, connection, who.Value.AccountId, read);
        if (parts is null) return;

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);
        var answer = await WritePartsAsync(ctx, connection, tx, who.Value.AccountId, parts);
        if (answer is null) return;
        ServiceFault.MayBeSaved(ctx);
        await tx.CommitAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { parts = answer });
    }

    /*
     * 2026-12-26 — DIE ZWEI HÄLFTEN DES GEMEINSAMEN ZAPIS: lesen und prüfen (vor der Transaktion), sperren und schreiben (in
     * ihr). Zwei Aufrufer: `save-together` und `move-together` (Library.MoveTogether.cs), das davor Einträge umhängt. Jede
     * Hälfte antwortet bei einem Nein selbst, räumt die Stücke fort und gibt `null`.
     */

    private static async Task DropStagesAsync(SqlConnection connection, IEnumerable<TogetherPart> read, CancellationToken ct)
    {
        foreach (var p in read) if (p.Stage is Guid s) await DropStageAsync(connection, null, s, ct);
    }

    /// <summary>Die Teile, bereit zum Schreiben: das Recht je Bibliothek, die abgelegten Stücke gelesen, Arten, Epochen, Zahl.</summary>
    private static async Task<List<(TogetherPart Part, List<SaveManyRow> Rows, List<SaveManyGone> Gone)>?> OpenPartsAsync(
        HttpContext ctx, SqlConnection connection, Guid account, IReadOnlyList<TogetherPart> read)
    {
        var dropStages = () => DropStagesAsync(connection, read, ctx.RequestAborted);
        /* Dieselbe Reihenfolge der Sperren für jeden gemeinsamen Zapis: nach der Kennung der Bibliothek. */
        var parts = new List<(TogetherPart Part, List<SaveManyRow> Rows, List<SaveManyGone> Gone)>();
        foreach (var part in read.OrderBy(p => p.Library))
        {
            var library = await AllowedAsync(ctx, connection, account, part.Library, Capability.Write);
            if (library is null) { await dropStages(); return null; }
            var rows = part.Rows;
            var gone = part.Gone;
            if (part.Stage is Guid stage)
            {
                var staged = await StagedPartsAsync(connection, stage, part.Library, account, ctx.RequestAborted);
                if (staged.Count == 0)
                {
                    await dropStages();
                    await Fail(ctx, StatusCodes.Status409Conflict, "Nic nie zapisano: części tego zapisu już nie ma (minęła godzina albo zapis się zakończył) — zapisz jeszcze raz.");
                    return null;
                }
                var merged = MergeStage(staged, null);
                string? stagedError;
                (rows, stagedError) = ReadSaveMany(merged, MaxStagedItems, MaxStagedBytes);
                if (rows is not null) (gone, stagedError) = ReadSaveRemove(merged, rows);
                if (rows is null || gone is null)
                {
                    await dropStages();
                    await Fail(ctx, StatusCodes.Status400BadRequest, $"Nic nie zapisano: biblioteka {Ids.ToText(part.Library)}: {stagedError}");
                    return null;
                }
            }
            var partKind = await KindOfLibraryAsync(connection, part.Library, ctx.RequestAborted) ?? "";
            if (!rows!.All(r => NoteKindFits(partKind, r.Kind)))
            {
                await dropStages();
                await Fail(ctx, StatusCodes.Status400BadRequest, $"Nic nie zapisano: biblioteka {Ids.ToText(part.Library)}: w notatkach każdy wpis ma ten sam rodzaj.");
                return null;
            }
            if (rows!.Any(r => r.Epoch > library.Value.CurrentEpoch))
            {
                await dropStages();
                await Fail(ctx, StatusCodes.Status400BadRequest, $"Nic nie zapisano: biblioteka {Ids.ToText(part.Library)}: nie ma takiej epoki grupy.");
                return null;
            }
            parts.Add((part with { Leads = await LeadsForAsync(connection, account, library.Value.AreaId, ReadReach(part.Body.Reach).Rows!, ctx.RequestAborted) }, rows!, gone!));
        }
        if (read.Any(p => p.Body.Reach is { Count: > 0 }) && !await Schema.RightsAsync(connection, ctx.RequestAborted))
        {
            await dropStages();
            await FailNoRights(ctx);
            return null;
        }
        var cross = CrossPartProblem(parts.Select(p => (p.Rows, p.Gone)));
        if (cross is null && parts.Sum(p => p.Rows.Count + p.Gone.Count) > MaxStagedItems) cross = $"najwyżej {MaxStagedItems} wpisów w jednym zapisie.";
        if (cross is not null)
        {
            await dropStages();
            await Fail(ctx, StatusCodes.Status400BadRequest, $"Nic nie zapisano: {cross}");
            return null;
        }
        return parts;
    }

    /// <summary>
    /// Sperren, prüfen, schreiben — in der Transaktion des Aufrufers, der sie abschliesst. Die Antwort nennt je Bibliothek, was
    /// geschrieben wurde; bei einem Nein ist die Transaktion zurückgerollt. <paramref name="notBefore"/>: frühestens diese Zeit
    /// tragen die geschriebenen Einträge (nach dem, was derselbe Zug vorher umgehängt hat).
    /// </summary>
    private static async Task<List<object>?> WritePartsAsync(
        HttpContext ctx, SqlConnection connection, SqlTransaction tx, Guid account,
        IReadOnlyList<(TogetherPart Part, List<SaveManyRow> Rows, List<SaveManyGone> Gone)> parts, DateTimeOffset? notBefore = null)
    {
        var dropStages = () => DropStagesAsync(connection, parts.Select(p => p.Part), ctx.RequestAborted);
        var problems = new List<(Guid Library, SaveManyProblem Problem)>();
        var hads = new List<Dictionary<Guid, (Guid Library, int Version)>>();
        var growths = new List<int>();
        foreach (var (part, rows, gone) in parts)
        {
            var (found, had, growth) = await LockPartAsync(connection, tx, part.Library, rows, gone, ReadReach(part.Body.Reach).Rows!, ctx.RequestAborted);
            problems.AddRange(found.Select(f => (part.Library, f)));
            hads.Add(had);
            growths.Add(growth);
        }
        if (problems.Count > 0)
        {
            await tx.RollbackAsync(ctx.RequestAborted);
            await dropStages();
            ctx.Response.StatusCode = StatusCodes.Status409Conflict;
            await ctx.Response.WriteAsJsonAsync(new
            {
                error = $"Nic nie zapisano: {problems.Count} {(problems.Count == 1 ? "wpis nie może" : "wpisów nie może")} być zapisanych ({string.Join("; ", problems.Take(5).Select(p => $"{p.Problem.EntryId}: {p.Problem.Error}"))}{(problems.Count > 5 ? "; …" : "")}).",
                verdict = problems.Any(p => p.Problem.Version is not null) ? "stale" : "conflict",
                problems = problems.Select(p => new { library = Ids.ToText(p.Library), entryId = p.Problem.EntryId, error = p.Problem.Error, version = p.Problem.Version })
            });
            return null;
        }
        for (var i = 0; i < parts.Count; i++)
        {
            if (await FullAsync(connection, tx, parts[i].Part.Library, growths[i], MaxEntriesOf(ctx), ctx.RequestAborted) is not int entries) continue;
            await tx.RollbackAsync(ctx.RequestAborted);
            await dropStages();
            await FailEntriesFull(ctx, parts[i].Part.Library, entries, growths[i], MaxEntriesOf(ctx));
            return null;
        }

        var answer = new List<object>(parts.Count);
        for (var i = 0; i < parts.Count; i++)
        {
            var (part, rows, gone) = parts[i];
            var begun = DateTimeOffset.UtcNow;
            var (saved, removed) = await WritePartAsync(connection, tx, part.Library, rows, gone, hads[i], account, notBefore ?? DateTimeOffset.MinValue, ctx.RequestAborted);
            if (await RightsHoldAsync(ctx, connection, tx, part.Library, ReadReach(part.Body.Reach).Rows!, begun, part.Leads) is not int waits) { await dropStages(); return null; }
            if (part.Stage is Guid done) await DropStageAsync(connection, tx, done, ctx.RequestAborted);
            answer.Add(new { library = Ids.ToText(part.Library), saved = saved.Count, entries = saved, removed, waits });
        }
        return answer;
    }

    /* -- 2026-11-22 (A4): die Stücke eines grossen Zapis (0143) ------------------------------------------------------- */

    private static readonly System.Text.Json.JsonSerializerOptions StageJson = new(System.Text.Json.JsonSerializerDefaults.Web);

    /// <summary>
    /// Die Stücke in ihrer Reihenfolge, dann der Rest der letzten Anfrage — ein Zapis, wie er aus einem Guss gekommen
    /// wäre. Ohne Datenbank prüfbar (<c>Api.Tests/LibraryChecks.cs</c>).
    /// </summary>
    public static SaveManyRequest MergeStage(IEnumerable<SaveManyRequest?> parts, SaveManyRequest? tail)
    {
        var entries = new List<SaveManyEntry>();
        var remove = new List<SaveManyRemove>();
        foreach (var part in parts.Append(tail))
        {
            if (part is null) continue;
            if (part.Entries is not null) entries.AddRange(part.Entries);
            if (part.Remove is not null) remove.AddRange(part.Remove);
        }
        return new SaveManyRequest(entries, remove);
    }

    /// <summary>Ein Stück, gelesen wie ein Zapis (mit den Grenzen eines Stücks) — <c>null</c>, oder warum nicht.</summary>
    public static string? ReadStagePart(SaveStageRequest? body)
    {
        if (body is null) return "Pusta część zapisu.";
        if (body.Part < 0 || body.Part >= MaxStageParts) return $"Część zapisu musi mieć numer od 0 do {MaxStageParts - 1}.";
        if (string.IsNullOrEmpty(body.Token) && body.Part != 0) return "Nowy zapis zaczyna się od części 0.";
        if (!string.IsNullOrEmpty(body.Token) && !Guid.TryParse(body.Token, out _)) return "Nieczytelny znacznik części zapisu.";
        var asBatch = new SaveManyRequest(body.Entries, body.Remove);
        var (rows, error) = ReadSaveMany(asBatch, MaxStagePartItems, MaxStagePartBytes);
        if (rows is null) return error;
        var (gone, goneError) = ReadSaveRemove(asBatch, rows);
        return gone is null ? goneError : null;
    }

    private static async Task<List<SaveManyRequest?>> StagedPartsAsync(SqlConnection connection, Guid token, Guid library, Guid account, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT payload FROM app.library_save_stage
             WHERE token = @token AND library_id = @library AND account_id = @account AND created_at >= @since
             ORDER BY part;
            """, connection) { CommandTimeout = SaveTimeout };
        cmd.Parameters.AddWithValue("@token", token);
        cmd.Parameters.AddWithValue("@library", library);
        cmd.Parameters.AddWithValue("@account", account);
        cmd.Parameters.AddWithValue("@since", DateTimeOffset.UtcNow - StageLife);
        var parts = new List<SaveManyRequest?>();
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) parts.Add(System.Text.Json.JsonSerializer.Deserialize<SaveManyRequest>((byte[])reader[0], StageJson));
        return parts;
    }

    private static async Task DropStageAsync(SqlConnection connection, SqlTransaction? tx, Guid token, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("DELETE FROM app.library_save_stage WHERE token = @token;", connection, tx) { CommandTimeout = SaveTimeout };
        cmd.Parameters.AddWithValue("@token", token);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    /// <summary>
    /// EIN STÜCK ABLEGEN. Ohne <c>token</c>: ein neuer Zapis (Teil 0), die Antwort nennt sein Zeichen. Mit: ein weiteres
    /// Stück desselben Kontos und derselben Bibliothek; dasselbe Stück noch einmal ersetzt das erste. Was zusammen mehr
    /// wäre als ein Zapis aus Stücken tragen darf, wird schon hier abgelehnt. Gespeichert ist damit noch nichts.
    /// </summary>
    private static async Task StageAsync(HttpContext ctx, Db db, Guid id, SaveStageRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        var problem = ReadStagePart(body);
        if (problem is not null)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, $"Nic nie zapisano: {problem}");
            return;
        }

        ServiceFault.NothingSavedYet(ctx);
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var library = await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write);
        if (library is null) return;

        await using (var old = new SqlCommand("DELETE FROM app.library_save_stage WHERE created_at < @before;", connection) { CommandTimeout = SaveTimeout })
        {
            old.Parameters.AddWithValue("@before", DateTimeOffset.UtcNow - StageLife);
            await old.ExecuteNonQueryAsync(ctx.RequestAborted);
        }

        var items = (body.Entries?.Count ?? 0) + (body.Remove?.Count ?? 0);
        long bytes = 0;
        foreach (var one in body.Entries ?? []) bytes += Base64Url.TryDecode(one.Sealed, out var raw) ? raw.Length : 0;
        var token = string.IsNullOrEmpty(body.Token) ? Guid.NewGuid() : Guid.Parse(body.Token);
        if (!string.IsNullOrEmpty(body.Token))
        {
            int count, hadItems;
            long hadBytes;
            await using (var sum = new SqlCommand("""
                SELECT COUNT(*), COALESCE(SUM(CASE WHEN part <> @part THEN items END), 0), COALESCE(SUM(CASE WHEN part <> @part THEN bytes END), CAST(0 AS bigint))
                  FROM app.library_save_stage
                 WHERE token = @token AND library_id = @library AND account_id = @account;
                """, connection))
            {
                sum.Parameters.AddWithValue("@token", token);
                sum.Parameters.AddWithValue("@part", body.Part);
                sum.Parameters.AddWithValue("@library", id);
                sum.Parameters.AddWithValue("@account", who.Value.AccountId);
                await using var reader = await sum.ExecuteReaderAsync(ctx.RequestAborted);
                await reader.ReadAsync(ctx.RequestAborted);
                (count, hadItems, hadBytes) = (reader.GetInt32(0), reader.GetInt32(1), reader.GetInt64(2));
            }
            if (count == 0)
            {
                await Fail(ctx, StatusCodes.Status409Conflict, "Nic nie zapisano: części tego zapisu już nie ma (minęła godzina) — zapisz jeszcze raz.");
                return;
            }
            if (hadItems + items > MaxStagedItems || hadBytes + bytes > MaxStagedBytes)
            {
                await DropStageAsync(connection, null, token, ctx.RequestAborted);
                await Fail(ctx, StatusCodes.Status400BadRequest, $"Nic nie zapisano: najwyżej {MaxStagedItems} wpisów i {MaxStagedBytes / (1024 * 1024)} MB w jednym zapisie.");
                return;
            }
        }

        var payload = System.Text.Json.JsonSerializer.SerializeToUtf8Bytes(new SaveManyRequest(body.Entries, body.Remove), StageJson);
        await using (var put = new SqlCommand("""
            DELETE FROM app.library_save_stage WHERE token = @token AND part = @part;
            INSERT INTO app.library_save_stage (token, part, library_id, account_id, items, bytes, payload, created_at)
            VALUES (@token, @part, @library, @account, @items, @bytes, @payload, @now);
            """, connection) { CommandTimeout = SaveTimeout })
        {
            put.Parameters.AddWithValue("@token", token);
            put.Parameters.AddWithValue("@part", body.Part);
            put.Parameters.AddWithValue("@library", id);
            put.Parameters.AddWithValue("@account", who.Value.AccountId);
            put.Parameters.AddWithValue("@items", items);
            put.Parameters.AddWithValue("@bytes", bytes);
            put.Parameters.AddBlob("@payload", payload);
            put.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await put.ExecuteNonQueryAsync(ctx.RequestAborted);
        }
        await ctx.Response.WriteAsJsonAsync(new { token = token.ToString(), part = body.Part, items, bytes });
    }
}
