using System.Data;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-26 — MANY ENTRIES INTO ANOTHER BASE OF THE SAME AREA, IN ONE STEP (COGITA-WORLDS.md §5: cutting a large world, and
/// joining two).
///
/// <code>
///   POST /workspace/library/move-together   { moves: [{ entryId, from, to, version }], parts: [as in save-together] }
/// </code>
///
/// <para>
/// Everything or nothing, in ONE transaction: first the moves, by a few set statements, then <c>parts</c> with the very code of
/// <c>save-together</c> (<see cref="WritePartsAsync"/>, its stages of 0143 too), which finds the moved entries in their new
/// library. An address of its own: an old service answers 404 and nothing has happened.
/// </para>
///
/// <para>
/// <b>Why the envelope may stay.</b> The seal of an entry binds its own id and the key of its AREA, not its library. Within one
/// area nothing is sealed again: seal, kind, epoch, version, <c>created_at</c>, the account that wrote it and the old versions
/// stay as they are — readers and keys are the same on both sides. So a move here keeps the history with the entry, while
/// <see cref="MoveAsync"/> (another area: another key, other readers) leaves it behind (0158). Hence: all libraries in one area.
/// </para>
///
/// <para>
/// <b>What it does like <see cref="MoveAsync"/>:</b> writing on both sides, <see cref="MayMove"/>, no deleted entry, the version
/// the browser saw, a row in <c>app.library_moved</c> (the old library's next sync says the entry is gone), and no old open copy
/// goes along (<c>published_*</c>, <c>library_public_ref</c>). <b>What both leave alone:</b> files (they stay with their library,
/// the entry says which), answers and due dates of learners, AI copies (their mark changes, the browser builds them again),
/// sessions and form steps that name the library. Names, lasting names and references are sealed: whether a name is free in the
/// new library only the browser can say.
/// </para>
/// </summary>
public static partial class Library
{
    /// <summary>At most so many entries in one move.</summary>
    public const int MaxMoves = 20_000;
    /// <summary>Seconds for each set statement: a large cut on a busy server.</summary>
    private const int MoveTimeout = 300;

    public sealed record MoveTogetherItem(string? EntryId, string? From, string? To, int Version);
    public sealed record MoveTogetherRequest(List<MoveTogetherItem>? Moves, List<SaveTogetherPart>? Parts = null);

    /// <summary>One move, read: the entry, where it lies, where it goes, the version the browser saw.</summary>
    public sealed record MoveTogetherRow(Guid Id, Guid From, Guid To, int Version);

    /// <summary>
    /// What comes in, checked without a database (<c>Api.Tests/MoveTogetherChecks.cs</c>): 1 to <see cref="MaxMoves"/> moves, each
    /// entry once, to another library, with a version; the parts as <see cref="ReadSaveTogether"/> reads them, or none; at most
    /// <see cref="MaxTogetherParts"/> libraries in all.
    /// </summary>
    public static (List<MoveTogetherRow>? Moves, List<TogetherPart>? Parts, string? Error) ReadMoveTogether(MoveTogetherRequest? body)
    {
        var list = body?.Moves;
        if (list is null || list.Count is 0 or > MaxMoves) return (null, null, $"Od 1 do {MaxMoves} wpisów w jednym przeniesieniu.");
        var moves = new List<MoveTogetherRow>(list.Count);
        var seen = new HashSet<Guid>();
        foreach (var one in list)
        {
            if (one is null || !Guid.TryParse(one.EntryId, out var id)) return (null, null, "Nieczytelny identyfikator wpisu.");
            if (!Guid.TryParse(one.From, out var from) || !Guid.TryParse(one.To, out var to)) return (null, null, "Nieczytelny identyfikator biblioteki.");
            if (!seen.Add(id)) return (null, null, $"Wpis {Ids.ToText(id)} stoi w przeniesieniu dwa razy.");
            if (from == to) return (null, null, $"Wpis {Ids.ToText(id)} już tam jest — wybierz inną bibliotekę.");
            if (one.Version < 1) return (null, null, $"Nieczytelny stan wpisu {Ids.ToText(id)}.");
            moves.Add(new MoveTogetherRow(id, from, to, one.Version));
        }
        var parts = new List<TogetherPart>();
        if (body!.Parts is { Count: > 0 })
        {
            var (read, error) = ReadSaveTogether(new SaveTogetherRequest(body.Parts));
            if (read is null || error is not null) return (null, null, error);
            parts = read;
        }
        if (LibrariesOf(moves, parts).Count > MaxTogetherParts) return (null, null, $"Najwyżej {MaxTogetherParts} bibliotek naraz.");
        return (moves, parts, null);
    }

    /// <summary>Every library a request names, once, in the order in which they are locked.</summary>
    private static List<Guid> LibrariesOf(IEnumerable<MoveTogetherRow> moves, IEnumerable<TogetherPart> parts) =>
        moves.SelectMany(m => new[] { m.From, m.To }).Concat(parts.Select(p => p.Library)).Distinct().Order().ToList();

    private static async Task MoveTogetherAsync(HttpContext ctx, Db db, MoveTogetherRequest body)
    {
        var ct = ctx.RequestAborted;
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        var (moves, read, error) = ReadMoveTogether(body);
        if (moves is null || read is null)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, $"Nic nie przeniesiono: {error}");
            return;
        }

        await using var connection = await db.OpenAsync(ct);
        async Task RefuseAsync(int status, string message)
        {
            await DropStagesAsync(connection, read, ct);
            await Fail(ctx, status, $"Nic nie przeniesiono: {message}");
        }

        /*
         * The rights first, and all of them: a library that is not there and one the caller cannot read get the same answer
         * (AllowedAsync), and nothing below is said about a library before the caller may write in every one of them.
         */
        var libraries = LibrariesOf(moves, read);
        var areas = new HashSet<Guid>();
        foreach (var id in libraries)
        {
            var library = await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write);
            if (library is null) { await DropStagesAsync(connection, read, ct); return; }
            areas.Add(library.Value.AreaId);
        }
        if (areas.Count > 1)
        {
            await RefuseAsync(StatusCodes.Status400BadRequest, "wszystkie bazy muszą leżeć w jednej grupie.");
            return;
        }

        var kinds = new Dictionary<Guid, string?>();
        foreach (var id in libraries) kinds[id] = await KindOfLibraryAsync(connection, id, ct);
        var ways = moves.Select(m => (m.From, m.To)).Distinct().ToList();
        if (ways.Any(w => !MayMove(kinds[w.From], kinds[w.To], sameArea: true)))
        {
            await RefuseAsync(StatusCodes.Status400BadRequest, "wpis przenosi się z biblioteki do biblioteki, z bazy wiedzy do bazy wiedzy albo ze skryptorium do skryptorium.");
            return;
        }

        /*
         * In a public area a base made before 0122 is closed to visitors until somebody confirmed it (area_rule_at); a new one is
         * open at once. Thousands of entries must not become public unasked: confirm the old base first.
         */
        if (await AreaIsPublicAsync(connection, areas.Single(), ct))
        {
            var settled = new Dictionary<Guid, bool>();
            foreach (var id in libraries) settled[id] = await AreaRuleSetAsync(connection, id, ct);
            if (ways.Any(w => !settled[w.From] && settled[w.To]))
            {
                await DropStagesAsync(connection, read, ct);
                ctx.Response.StatusCode = StatusCodes.Status409Conflict;
                await ctx.Response.WriteAsJsonAsync(new { error = "Nic nie przeniesiono: grupa jest publiczna, a starej bazy nikt jeszcze nie otworzył dla wszystkich — najpierw potwierdź jej otwarcie.", verdict = "rule" });
                return;
            }
        }

        /*
         * The list goes into a temporary table before the transaction (it belongs to this connection and goes with it). A first
         * look without locks: an old plan, or a second try after a lost answer, is refused before anybody has to wait.
         */
        await FillMovesAsync(connection, moves, ct);
        if (await AnswerStaleAsync(ctx, connection, null, read)) return;

        var parts = read.Count == 0 ? [] : await OpenPartsAsync(ctx, connection, who.Value.AccountId, read);
        if (parts is null) return;

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct);
        await LockForMoveAsync(connection, tx, libraries, ct);
        if (await AnswerStaleAsync(ctx, connection, tx, read)) return;

        /* 0172 — not to where nobody asks for rights, if more people would read it there than may. */
        foreach (var way in ways)
        {
            if (await LosesGuardAsync(connection, tx, way.From, way.To, areas.Single(), "SELECT m.entry_id FROM #move m WHERE m.to_id = @to AND m.from_id = @from", ct) is not (> 0 and var loses)) continue;
            await tx.RollbackAsync(ct);
            await DropStagesAsync(connection, read, ct);
            await FailLosesGuardAsync(ctx, way.To, loses);
            return;
        }

        /* All in one group: the marks were said under the same lead. */
        foreach (var from in ways.Select(w => w.From).Distinct()) await CarryMarksAsync(connection, tx, from, "SELECT m.entry_id FROM #move m WHERE m.from_id = @from", leads: true, ct);

        var now = DateTimeOffset.UtcNow;
        await MoveRowsAsync(connection, tx, moves.Count, now, ct);
        var most = MaxEntriesOf(ctx);
        if (await TooFullAsync(connection, tx, most, ct) is Guid full)
        {
            await tx.RollbackAsync(ct);
            await RefuseAsync(StatusCodes.Status400BadRequest, $"biblioteka {Ids.ToText(full)} miałaby więcej niż {most} wpisów.");
            return;
        }

        var after = now.AddTicks(moves.Count + 1);
        var answer = parts.Count == 0 ? [] : await WritePartsAsync(ctx, connection, tx, who.Value.AccountId, parts, after);
        if (answer is null) return;
        foreach (var to in ways.Select(w => w.To).Distinct())
        {
            if (await SettleAsync(connection, tx, to, "SELECT m.entry_id FROM #move m WHERE m.to_id = @library", moved: true, marked: false, ct) is not { Count: > 0 } unmarked) continue;
            await tx.RollbackAsync(ct);
            await DropStagesAsync(connection, read, ct);
            await FailUnmarkedAsync(ctx, to, unmarked);
            return;
        }

        ServiceFault.MayBeSaved(ctx);
        await tx.CommitAsync(ct);
        await ctx.Response.WriteAsJsonAsync(new { moved = moves.Count, at = now, parts = answer });
    }

    /// <summary>The moves into <c>#move</c>. No parameters in the CREATE: with them the table would end with that command.</summary>
    private static async Task FillMovesAsync(SqlConnection connection, IReadOnlyList<MoveTogetherRow> moves, CancellationToken ct)
    {
        await using (var make = new SqlCommand("""
            CREATE TABLE #move
            (
                entry_id  uniqueidentifier NOT NULL PRIMARY KEY,
                from_id   uniqueidentifier NOT NULL,
                to_id     uniqueidentifier NOT NULL,
                version   int              NOT NULL,
                place     int              NULL
            );
            """, connection)) await make.ExecuteNonQueryAsync(ct);

        using var table = new DataTable();
        table.Columns.Add("entry_id", typeof(Guid));
        table.Columns.Add("from_id", typeof(Guid));
        table.Columns.Add("to_id", typeof(Guid));
        table.Columns.Add("version", typeof(int));
        foreach (var m in moves) table.Rows.Add(m.Id, m.From, m.To, m.Version);

        using var copy = new SqlBulkCopy(connection) { DestinationTableName = "#move", BulkCopyTimeout = MoveTimeout };
        foreach (DataColumn column in table.Columns) copy.ColumnMappings.Add(column.ColumnName, column.ColumnName);
        await copy.WriteToServerAsync(table, ct);
    }

    /// <summary>
    /// What stands in the way: entries that changed, are gone (deleted, elsewhere, never there — one word for all three, the caller
    /// may not know the other library) or lie in the new library already. Then the answer is <c>stale</c> with every one of
    /// them, nothing has moved, and this returns true.
    /// </summary>
    private static async Task<bool> AnswerStaleAsync(HttpContext ctx, SqlConnection connection, SqlTransaction? tx, IReadOnlyList<TogetherPart> read)
    {
        var ct = ctx.RequestAborted;
        var problems = new List<(Guid Library, Guid Entry, string Error, int Version, bool There)>();
        await using (var look = new SqlCommand("""
            SELECT m.from_id, m.entry_id,
                   CASE WHEN e.id IS NULL OR e.deleted_at IS NOT NULL OR e.library_id NOT IN (m.from_id, m.to_id) THEN 0
                        WHEN e.library_id = m.to_id THEN 1 ELSE 2 END,
                   e.version
              FROM #move m LEFT JOIN app.library_entry e ON e.id = m.entry_id
             WHERE e.id IS NULL OR e.library_id <> m.from_id OR e.version <> m.version OR e.deleted_at IS NOT NULL
             ORDER BY m.entry_id;
            """, connection, tx) { CommandTimeout = MoveTimeout })
        {
            await using var reader = await look.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
            {
                var what = reader.GetInt32(2);
                problems.Add((reader.GetGuid(0), reader.GetGuid(1),
                    what switch { 0 => "nie ma go już w bibliotece", 1 => "jest już w nowej bibliotece", _ => "ktoś zmienił go w międzyczasie" },
                    what == 0 ? 0 : reader.GetInt32(3), what == 1));
            }
        }
        if (problems.Count == 0) return false;

        if (tx is not null) await tx.RollbackAsync(ct);
        await DropStagesAsync(connection, read, ct);
        ctx.Response.StatusCode = StatusCodes.Status409Conflict;
        await ctx.Response.WriteAsJsonAsync(new
        {
            error = $"Nic nie przeniesiono: {problems.Count} {(problems.Count == 1 ? "wpis nie może" : "wpisów nie może")} być przeniesionych ({string.Join("; ", problems.Take(5).Select(p => $"{Ids.ToText(p.Entry)}: {p.Error}"))}{(problems.Count > 5 ? "; …" : "")}).",
            verdict = "stale",
            problems = problems.Select(p => new { library = Ids.ToText(p.Library), entryId = Ids.ToText(p.Entry), error = p.Error, version = p.Version, there = p.There })
        });
        return true;
    }

    /// <summary>
    /// The locks, always in this order: the libraries by their id, then <c>app.library_entry</c> as a whole. More than about 5,000
    /// row locks would become the table lock anyway, at a moment nobody chooses. Taken at the start it does two things: no
    /// deadlock with somebody who is saving, and no reader slips through between the time the moved entries get and the moment
    /// they are written — such a reader would ask for what is newer the next time and never hear of them.
    /// </summary>
    private static async Task LockForMoveAsync(SqlConnection connection, SqlTransaction tx, IReadOnlyList<Guid> libraries, CancellationToken ct)
    {
        await using var hold = new SqlCommand($"""
            DECLARE @held uniqueidentifier, @one int;
            {string.Join("\n", libraries.Select((_, i) => $"SELECT @held = area_id FROM app.library WITH (UPDLOCK, HOLDLOCK) WHERE id = @l{i};"))}
            SELECT TOP (1) @one = version FROM app.library_entry WITH (TABLOCKX, HOLDLOCK) WHERE id = @l0;
            """, connection, tx) { CommandTimeout = MoveTimeout };
        for (var i = 0; i < libraries.Count; i++) hold.Parameters.AddWithValue($"@l{i}", libraries[i]);
        await hold.ExecuteNonQueryAsync(ct);
    }

    /// <summary>
    /// The moves themselves. <c>updated_at</c> rises by one tick (100 ns) per entry in the order a reader got them before —
    /// (updated_at, id), as the index of the sync has it —, so a list without an order of its own keeps it. Everything not named
    /// here stays: seal, kind, epoch, version, <c>created_at</c>, who wrote it, the old versions.
    /// </summary>
    private static async Task MoveRowsAsync(SqlConnection connection, SqlTransaction tx, int expected, DateTimeOffset now, CancellationToken ct)
    {
        await using var move = new SqlCommand("""
            WITH was AS
            (
                SELECT m.place, ROW_NUMBER() OVER (ORDER BY e.updated_at, e.id) AS n
                  FROM #move m JOIN app.library_entry e ON e.id = m.entry_id
            )
            UPDATE was SET place = n;

            DELETE FROM app.library_public_ref WHERE entry_id IN (SELECT entry_id FROM #move);
            DELETE FROM app.library_public_ref WHERE ref_id IN (SELECT entry_id FROM #move);
            UPDATE e
               SET published_at = NULL, published_as = NULL, public_key = NULL, public_sort = NULL, public_summary = NULL, public_json = NULL
              FROM app.library_entry e JOIN #move m ON m.entry_id = e.id
             WHERE e.published_at IS NOT NULL;

            IF OBJECT_ID(N'app.library_moved', N'U') IS NOT NULL
                INSERT INTO app.library_moved (entry_id, from_library_id, moved_at)
                SELECT entry_id, from_id, DATEADD(nanosecond, place * 100, @now) FROM #move;

            UPDATE e SET library_id = m.to_id, updated_at = DATEADD(nanosecond, m.place * 100, @now)
              FROM app.library_entry e JOIN #move m ON m.entry_id = e.id AND m.from_id = e.library_id;
            SELECT @@ROWCOUNT;
            """, connection, tx) { CommandTimeout = MoveTimeout };
        move.Parameters.AddWithValue("@now", now);
        var moved = (int)(await move.ExecuteScalarAsync(ct))!;
        /* Checked under the lock just before; anything else would be half a move — the transaction goes. */
        if (moved != expected) throw new InvalidOperationException($"move-together: {moved} of {expected} entries moved.");
    }

    /// <summary>A library that would hold more than <paramref name="most"/> entries after the moves (removed ones do not count) — <c>null</c>: none.</summary>
    private static async Task<Guid?> TooFullAsync(SqlConnection connection, SqlTransaction tx, int most, CancellationToken ct)
    {
        await using var count = new SqlCommand("""
            SELECT TOP (1) e.library_id FROM app.library_entry e
             WHERE e.library_id IN (SELECT to_id FROM #move) AND e.deleted_at IS NULL
             GROUP BY e.library_id HAVING COUNT(*) > @most;
            """, connection, tx) { CommandTimeout = MoveTimeout };
        count.Parameters.AddWithValue("@most", most);
        return await count.ExecuteScalarAsync(ct) as Guid?;
    }
}
