using System.Data;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-29 — HOW MANY ENTRIES A LIBRARY MAY HOLD.
///
/// <para>
/// <c>Cogita:LibraryMaxEntries</c> (200,000 when it is missing or no whole number from 1 to 1,000,000), one number for every library, counted
/// in one place. What counts is what is there: every entry of any kind (a world's flows, templates and settings are entries too), not a
/// removed one (its row stays as a mark for the other devices) and not the old versions. Until this day the limit was 50,000 and
/// removed entries counted, so a library that was often rebuilt filled up without holding more.
/// </para>
///
/// <para>
/// A save is measured by what it leaves behind: new entries and removed ones that come back add, what it removes makes room. A save
/// that adds nothing always goes, also in a library over the limit: otherwise nobody could tidy it.
/// </para>
/// </summary>
public static partial class Library
{
    internal const int DefaultMaxEntries = 200_000;

    /// <summary>Seconds for one statement of a large save: 20,000 entries and up to 160 MB on a busy server.</summary>
    private const int SaveTimeout = 180;

    /// <summary>The limit from the settings.</summary>
    internal static int MaxEntriesOf(IConfiguration? config) =>
        int.TryParse(config?["Cogita:LibraryMaxEntries"]?.Trim(), System.Globalization.NumberStyles.None, System.Globalization.CultureInfo.InvariantCulture, out var n) && n is >= 1 and <= 1_000_000
            ? n : DefaultMaxEntries;

    private static int MaxEntriesOf(HttpContext ctx) => MaxEntriesOf(ctx.RequestServices?.GetService<IConfiguration>());

    /// <summary>Does a save fit that changes the number of entries by <paramref name="growth"/>?</summary>
    internal static bool EntriesFit(int now, int growth, int max) => growth <= 0 || (long)now + growth <= max;

    /// <summary>The entries a library holds now (without the removed ones).</summary>
    internal static async Task<int> LiveEntriesAsync(SqlConnection connection, SqlTransaction? tx, Guid library, CancellationToken ct)
    {
        await using var count = new SqlCommand("SELECT COUNT(*) FROM app.library_entry WHERE library_id = @library AND deleted_at IS NULL;", connection, tx) { CommandTimeout = SaveTimeout };
        count.Parameters.AddWithValue("@library", library);
        return (int)(await count.ExecuteScalarAsync(ct))!;
    }

    /// <summary><c>null</c>: there is room; otherwise how many entries there are now.</summary>
    private static async Task<int?> FullAsync(SqlConnection connection, SqlTransaction tx, Guid library, int growth, int max, CancellationToken ct)
    {
        if (growth <= 0) return null;
        var now = await LiveEntriesAsync(connection, tx, library, ct);
        return EntriesFit(now, growth, max) ? null : now;
    }

    /// <summary>The refusal, with its numbers: the browser says it in its own language (<c>verdict</c> <c>full</c>).</summary>
    private static Task FailEntriesFull(HttpContext ctx, Guid library, int now, int growth, int max)
    {
        ctx.Response.StatusCode = StatusCodes.Status400BadRequest;
        return ctx.Response.WriteAsJsonAsync(new
        {
            error = $"Nic nie zapisano: biblioteka ma teraz {now} wpisów, po tym zapisie miałaby {(long)now + growth}, a może mieć najwyżej {max}.",
            verdict = "full",
            library = Ids.ToText(library),
            now,
            after = (long)now + growth,
            max
        });
    }

    /// <summary>For the preview of an import: how many entries there are, how many there may be, and how many one save may carry.</summary>
    private static async Task EntryRoomAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write) is null) return;
        await ctx.Response.WriteAsJsonAsync(new { entries = await LiveEntriesAsync(connection, null, id, ctx.RequestAborted), max = MaxEntriesOf(ctx), maxItems = MaxStagedItems });
    }

    /* -- Writing many entries at once ------------------------------------------------------------------------------- */

    /// <summary>
    /// Writes the checked entries (the old seal stays as a version) and the removals (a mark) of one library. 2026-12-29: the rows go into
    /// a temporary table and from there in one step each. Before, every entry was one or two round trips to the database, ten thousand
    /// of them for a large import, with the rows locked all the while. Times are taken when the rows are there, so nobody who
    /// synchronises meanwhile misses them; <paramref name="notBefore"/>: not earlier than this.
    /// </summary>
    private static async Task<(List<object> Saved, List<object> Removed)> WritePartAsync(
        SqlConnection connection, SqlTransaction tx, Guid library, IReadOnlyList<SaveManyRow> rows, IReadOnlyList<SaveManyGone> gone,
        IReadOnlyDictionary<Guid, (Guid Library, int Version)> had, Guid account, DateTimeOffset notBefore, CancellationToken ct)
    {
        await FillSaveAsync(connection, tx, rows, gone, had, ct);
        var now = DateTimeOffset.UtcNow;
        if (notBefore > now) now = notBefore;

        await using (var write = new SqlCommand("""
            DECLARE @changed int, @added int, @removed int;

            INSERT INTO app.library_entry_version (entry_id, version, kind, epoch, sealed, written_at, written_by_account_id)
            SELECT e.id, e.version, e.kind, e.epoch, e.sealed, e.updated_at, e.written_by_account_id
              FROM app.library_entry e JOIN #save s ON s.id = e.id
             WHERE s.how <> 0 AND e.library_id = @library AND e.sealed IS NOT NULL
               AND NOT EXISTS (SELECT 1 FROM app.library_entry_version v WHERE v.entry_id = e.id AND v.version = e.version);

            UPDATE e
               SET kind = s.kind, epoch = s.epoch, sealed = s.sealed, version = e.version + 1,
                   updated_at = @now, deleted_at = NULL, written_by_account_id = @account
              FROM app.library_entry e JOIN #save s ON s.id = e.id
             WHERE s.how = 1 AND e.library_id = @library;
            SET @changed = @@ROWCOUNT;

            INSERT INTO app.library_entry (id, library_id, kind, epoch, sealed, version, created_at, updated_at, written_by_account_id)
            SELECT s.id, @library, s.kind, s.epoch, s.sealed, 1, @now, @now, @account FROM #save s WHERE s.how = 0;
            SET @added = @@ROWCOUNT;

            DELETE r FROM app.library_public_ref r JOIN #save s ON s.id = r.entry_id WHERE s.how = 2;
            DELETE r FROM app.library_public_ref r JOIN #save s ON s.id = r.ref_id WHERE s.how = 2;
            UPDATE e
               SET sealed = NULL, deleted_at = @now, updated_at = @now, version = e.version + 1,
                   published_at = NULL, published_as = NULL, public_key = NULL, public_sort = NULL,
                   public_summary = NULL, public_json = NULL
              FROM app.library_entry e JOIN #save s ON s.id = e.id
             WHERE s.how = 2 AND e.library_id = @library AND e.deleted_at IS NULL;
            SET @removed = @@ROWCOUNT;

            SELECT @changed + @added, @removed;
            """, connection, tx) { CommandTimeout = SaveTimeout })
        {
            write.Parameters.AddWithValue("@library", library);
            write.Parameters.AddWithValue("@now", now);
            write.Parameters.AddWithValue("@account", account);
            await using var reader = await write.ExecuteReaderAsync(ct);
            await reader.ReadAsync(ct);
            /* Checked under the lock just before; anything else would be half a save: the transaction goes. */
            if (reader.GetInt32(0) != rows.Count || reader.GetInt32(1) != gone.Count)
                throw new InvalidOperationException($"entries/save: {reader.GetInt32(0)} of {rows.Count} written, {reader.GetInt32(1)} of {gone.Count} removed.");
        }

        return (
            [.. rows.Select(r => (object)new { entryId = Ids.ToText(r.Id), version = (had.TryGetValue(r.Id, out var before) ? before.Version : 0) + 1, updatedAt = now })],
            [.. gone.Select(g => (object)new { entryId = Ids.ToText(g.Id), version = g.Version + 1, updatedAt = now })]);
    }

    /// <summary>The rows into <c>#save</c>; <c>how</c>: 0 new, 1 changed, 2 removed. No parameters in the CREATE: with them the table would end with that command.</summary>
    private static async Task FillSaveAsync(
        SqlConnection connection, SqlTransaction tx, IReadOnlyList<SaveManyRow> rows, IReadOnlyList<SaveManyGone> gone,
        IReadOnlyDictionary<Guid, (Guid Library, int Version)> had, CancellationToken ct)
    {
        await using (var make = new SqlCommand("""
            IF OBJECT_ID(N'tempdb..#save') IS NOT NULL DROP TABLE #save;
            CREATE TABLE #save
            (
                id      uniqueidentifier NOT NULL PRIMARY KEY,
                how     tinyint          NOT NULL,
                kind    nvarchar(32)     NULL,
                epoch   int              NULL,
                sealed  varbinary(max)   NULL
            );
            """, connection, tx) { CommandTimeout = SaveTimeout }) await make.ExecuteNonQueryAsync(ct);

        using var table = new DataTable();
        table.Columns.Add("id", typeof(Guid));
        table.Columns.Add("how", typeof(byte));
        table.Columns.Add("kind", typeof(string));
        table.Columns.Add("epoch", typeof(int));
        table.Columns.Add("sealed", typeof(byte[]));
        foreach (var r in rows) table.Rows.Add(r.Id, (byte)(had.ContainsKey(r.Id) ? 1 : 0), r.Kind, r.Epoch, r.Sealed);
        foreach (var g in gone) table.Rows.Add(g.Id, (byte)2, DBNull.Value, DBNull.Value, DBNull.Value);

        using var copy = new SqlBulkCopy(connection, SqlBulkCopyOptions.Default, tx) { DestinationTableName = "#save", BulkCopyTimeout = SaveTimeout, BatchSize = 2000 };
        foreach (DataColumn column in table.Columns) copy.ColumnMappings.Add(column.ColumnName, column.ColumnName);
        await copy.WriteToServerAsync(table, ct);
    }
}
