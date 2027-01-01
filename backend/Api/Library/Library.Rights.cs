using System.Data;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0172 (2026-12-31) — A LIBRARY THAT KEEPS RIGHTS.
///
/// <para>
/// Whether a text is free, protected or shown with permission stands sealed in the library; the service cannot read it. Whoever writes there says
/// for each full text and each file one number: how far it may go (<c>app.library_reach</c>). In a library that keeps rights
/// (<c>app.library_guard</c>) the service hands out nothing further than that, on every way out: the list, single entries, earlier versions,
/// files, for a member, a place, an access link, everybody and the connector. What somebody may not have is answered like something that does not
/// exist. A full text or file nobody said anything about counts as "whoever may write here"; every other entry goes out as before.
/// </para>
///
/// <para>
/// A library without a row in <c>app.library_guard</c> is not touched by any of this: <see cref="GateAsync(SqlConnection, Guid, Func{Task{int}}, CancellationToken)"/>
/// gives <c>null</c> for it, and with <c>null</c> every query is the one it was. The same for whoever may write in the library.
/// </para>
///
/// <para>
/// What the service cannot do: a text that somebody copied into another entry by hand is not found, and what a browser received once it has.
/// </para>
/// </summary>
public static partial class Library
{
    /// <summary>How far a thing goes; the smaller the number, the fewer. A reader has the same number: they get what goes at least that far.</summary>
    internal static class Reach
    {
        /// <summary>Whoever may write in the library.</summary>
        internal const int Writers = 0;
        /// <summary>Members of the group who read.</summary>
        internal const int Members = 1;
        /// <summary>A class, and every other place (a link without an account that belongs to one person).</summary>
        internal const int Class = 2;
        /// <summary>An access link, and a class code before somebody joined.</summary>
        internal const int Link = 3;
        internal const int Everybody = 4;
    }

    /// <summary>The libraries that can keep rights: those that hold the texts of others.</summary>
    internal static bool MayKeepRights(string? kind) => kind is "books" or "liturgy";

    /// <summary>
    /// The kinds that carry a whole text. Without a word about them they go to nobody but the writers. <c>figures</c>: the names, labels and formulas of the
    /// pictures of a text; each picture is a file with a mark of its own.
    /// </summary>
    internal static readonly string[] FullKinds = ["sourcepart", "wording", "lit_text", "figures"];
    /// <summary>What keeps old words of other entries (the trash, the records of an import, a proposed change): it goes no further either.</summary>
    private static readonly string[] KeepsOldWords = ["trash", "importlog", "proposal"];
    private static readonly string FullList = string.Join(", ", FullKinds.Select(k => $"N'{k}'"));
    private static readonly string ClosedList = string.Join(", ", FullKinds.Concat(KeepsOldWords).Select(k => $"N'{k}'"));
    /// <summary>What is written about a right: who gave a permission, in which letter. In EVERY library it goes to members at most, whatever a mark says.</summary>
    internal const string RecordKind = "rights";
    internal static bool IsClosedKind(string kind) => FullKinds.Contains(kind) || KeepsOldWords.Contains(kind);

    /// <summary>At most so many marks in one save: the parts of a long text, the texts of an edition.</summary>
    public const int MaxReach = 20_000;

    /* -- The marks in SQL -------------------------------------------------------------------------------------------- */

    /// <summary>SQL: how far the entry <paramref name="e"/> (<c>e.</c> or <c>library_entry.</c>) goes. Needs <c>@gNow</c>. Never NULL.</summary>
    private static string EntryReach(string e) =>
        $"COALESCE((SELECT CASE WHEN gr.until_at <= @gNow THEN 0 WHEN {e}kind = N'{RecordKind}' AND gr.reach > 1 THEN 1 ELSE gr.reach END FROM app.library_reach gr WHERE gr.entry_id = {e}id), {ByKind($"{e}kind")})";
    private static string ByKind(string kind) => $"CASE WHEN {kind} IN ({ClosedList}) THEN 0 WHEN {kind} = N'{RecordKind}' THEN 1 ELSE 4 END";
    /// <summary>SQL: the entry with this id was a whole text at some time, here or in a library it came from.</summary>
    private static string EverWhole(string id) => $"""
        (EXISTS (SELECT 1 FROM app.library_entry we WHERE we.id = {id} AND we.kind IN ({ClosedList}))
         OR EXISTS (SELECT 1 FROM app.library_entry_version wv WHERE wv.entry_id = {id} AND wv.kind IN ({ClosedList}))
         OR EXISTS (SELECT 1 FROM app.library_entry_version_left wl WHERE wl.entry_id = {id} AND wl.kind IN ({ClosedList})))
        """;
    /// <summary>
    /// SQL: the earlier versions of this entry are only for whoever writes, where rights are kept. A mark speaks about the words of today; what stood there
    /// before, nobody said anything about. So: of whatever is or ever was a whole text, and of whatever carries a mark.
    /// </summary>
    private static string OldWordsHeld(string id) => $"({EverWhole(id)} OR EXISTS (SELECT 1 FROM app.library_reach wr WHERE wr.entry_id = {id}))";
    /// <summary>SQL: the same for a file (<paramref name="id"/>: its column).</summary>
    private static string FileReach(string id) =>
        $"COALESCE((SELECT CASE WHEN gr.until_at <= @gNow THEN 0 ELSE gr.reach END FROM app.library_reach gr WHERE gr.file_id = {id}), 0)";

    /// <summary>What a reader gets of a library that keeps rights, or kept them.</summary>
    /// <param name="Level">Who asks (<see cref="Reach"/>), never a writer: for them there is no gate.</param>
    /// <param name="Keeps">false: it is off again; then the gate only sees to it that a sync brings back what was withheld.</param>
    /// <param name="Changed">When it was switched last.</param>
    /// <param name="Plain">The library never kept rights: only the records of rights in it are kept from whoever is not a member.</param>
    internal sealed record Gate(int Level, bool Keeps, DateTimeOffset Changed, DateTimeOffset Now, bool Plain = false)
    {
        /// <summary>SQL: no record of a right for anybody below a member, in no library.</summary>
        internal string NoRecord(string kind) => Level > Reach.Members ? $"{kind} <> N'{RecordKind}'" : "1 = 1";
        /// <summary>SQL: this entry goes to this reader.</summary>
        internal string Passes(string e) => $"({NoRecord($"{e}kind")} AND {(Keeps ? $"{EntryReach(e)} >= @gLevel" : "1 = 1")})";
        /// <summary>SQL: this file does.</summary>
        internal string PassesFile(string id) => Keeps ? $"{FileReach(id)} >= @gLevel" : "1 = 1";
        /// <summary>
        /// SQL: this reader could have had the entry at some time. Only then a sync says that it is gone; to anybody else it would tell that there is
        /// something.
        /// </summary>
        internal string Had(string e) => $"({NoRecord($"{e}kind")} AND {(Keeps ? $"({e}created_at < @gChanged OR {Widest(e)} >= @gLevel)" : "1 = 1")})";
        private static string Widest(string e) => $"COALESCE((SELECT gr.widest FROM app.library_reach gr WHERE gr.entry_id = {e}id), {ByKind($"{e}kind")})";
        /// <summary>SQL: the same for an entry that moved away from <c>@id</c>. A move may make its day new; what it left behind still knows the old one.</summary>
        internal string HadBeforeMove(string e) => $"""
            ({NoRecord($"{e}kind")} AND {(Keeps ? $"({e}created_at < @gChanged OR {Widest(e)} >= @gLevel OR EXISTS (SELECT 1 FROM app.library_entry_version_left gl WHERE gl.entry_id = {e}id AND gl.from_library_id = @id AND gl.written_at < @gChanged))" : "1 = 1")})
            """;
        /// <summary>SQL: what this reader may have of the entry changed since <c>@since</c>, without a new version of it.</summary>
        internal string Touched(string e) => Plain ? "1 = 0" : $"""
            (@gChanged >= @since AND ({e}kind IN ({ClosedList}) OR EXISTS (SELECT 1 FROM app.library_reach gr WHERE gr.entry_id = {e}id)))
             OR EXISTS (SELECT 1 FROM app.library_reach gr WHERE gr.entry_id = {e}id AND (gr.changed_at >= @since OR (gr.until_at >= @since AND gr.until_at <= @gNow)))
            """;
        /// <summary>SQL: the entry stands in the answer, whole or as gone. <paramref name="sync"/>: the question was what changed since a time.</summary>
        internal string Shown(string e, bool sync) => sync ? $"(({e}deleted_at IS NULL AND {Passes(e)}) OR {Had(e)})" : Passes(e);

        internal void Bind(SqlCommand cmd)
        {
            cmd.Parameters.AddWithValue("@gLevel", Level);
            cmd.Parameters.AddWithValue("@gNow", Now);
            cmd.Parameters.AddWithValue("@gChanged", Changed);
        }
    }

    /* -- Who asks ------------------------------------------------------------------------------------------------------ */

    /// <summary>
    /// Which reader somebody is in this group. Whoever holds several roles there has the widest of them. In doubt the link: it gets least of all who
    /// were let in.
    /// </summary>
    internal static async Task<int> LevelAsync(SqlConnection connection, Caller caller, Guid areaId, CancellationToken ct)
    {
        /* A link that writes is still a link: whoever has the address has it. */
        if (caller.ByLinks) return Reach.Link;
        if (await Area.MayAsync(connection, caller, areaId, Capability.Write, ct)) return Reach.Writers;
        var roles = (await WaysAsync(connection, caller.RoleIds, ct)).Where(w => w.Area == areaId && !w.Guest && w.Role is not null).Select(w => w.Role!.Value).Distinct().ToList();
        if (roles.Count == 0) return Reach.Link;
        var learn = await PupilsAndLinksAsync(connection, roles, ct);
        if (roles.Any(r => !learn.Contains(r))) return Reach.Members;
        var links = new HashSet<Guid>();
        foreach (var part in roles.Chunk(1000))
        {
            await using var cmd = new SqlCommand($"SELECT role_id FROM app.invitation WHERE purpose = N'area-link' AND role_id IN ({Names(part, "r")});", connection);
            Bind(cmd, part, "r");
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) links.Add(reader.GetGuid(0));
        }
        return roles.Any(r => !links.Contains(r)) ? Reach.Class : Reach.Link;
    }

    /// <summary>
    /// The gate of this library for a reader — <c>null</c>: it never kept rights and holds no record of one, or the reader may write here. Then nothing is
    /// different.
    /// </summary>
    private static async Task<Gate?> GateAsync(SqlConnection connection, Guid id, Func<Task<int>> level, CancellationToken ct)
    {
        if (await GuardAsync(connection, null, id, ct) is not var (keeps, changed))
        {
            if (!await HoldsRecordsAsync(connection, id, ct)) return null;
            var reads = await level();
            return reads <= Reach.Members ? null : new Gate(reads, false, DateTimeOffset.MinValue, DateTimeOffset.UtcNow, Plain: true);
        }
        var who = await level();
        return who == Reach.Writers ? null : new Gate(who, keeps, changed, DateTimeOffset.UtcNow);
    }

    private static Task<Gate?> GateAsync(SqlConnection connection, Guid id, Caller caller, Guid areaId, CancellationToken ct) =>
        GateAsync(connection, id, () => LevelAsync(connection, caller, areaId, ct), ct);

    private static Task<Gate?> GateAsync(SqlConnection connection, Guid id, int level, CancellationToken ct) =>
        GateAsync(connection, id, () => Task.FromResult(level), ct);

    /// <summary>Does this library keep rights, and since when is that so? <c>null</c>: it never did (or 0172 has not run).</summary>
    private static async Task<(bool Keeps, DateTimeOffset Changed)?> GuardAsync(SqlConnection connection, SqlTransaction? tx, Guid id, CancellationToken ct)
    {
        if (!await Schema.RightsAsync(connection, ct, tx)) return null;
        await using var cmd = new SqlCommand("SELECT keeps, changed_at FROM app.library_guard WHERE library_id = @id;", connection, tx);
        cmd.Parameters.AddWithValue("@id", id);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct) ? (reader.GetBoolean(0), reader.GetDateTimeOffset(1)) : null;
    }

    internal static async Task<bool> KeepsRightsAsync(SqlConnection connection, SqlTransaction? tx, Guid id, CancellationToken ct) =>
        await GuardAsync(connection, tx, id, ct) is (true, _);

    /// <summary>Is there a record of a right in this library? Asked with every reading, so it has an index of its own (0172).</summary>
    private static async Task<bool> HoldsRecordsAsync(SqlConnection connection, Guid id, CancellationToken ct)
    {
        if (!await Schema.RightsAsync(connection, ct)) return false;
        await using var cmd = new SqlCommand($"SELECT CASE WHEN EXISTS (SELECT 1 FROM app.library_entry WHERE library_id = @id AND kind = N'{RecordKind}') THEN 1 ELSE 0 END;", connection);
        cmd.Parameters.AddWithValue("@id", id);
        return await cmd.ExecuteScalarAsync(ct) is 1;
    }

    /* -- The pictures of a text, for a visitor -------------------------------------------------------------------- */

    /// <summary>
    /// SQL: everybody gets the entry of a text's pictures only in a library that keeps rights, and only with the mark that says so. Without the guard nobody
    /// would have asked, so there it stays with the members, as before.
    /// </summary>
    private static string PicturesHeld(Gate? gate, string e) => $"({e}kind = N'figures' AND {(gate is { Keeps: true } ? $"{EntryReach(e)} < {Reach.Everybody}" : "1 = 1")})";
    /// <summary>SQL: … and nothing says that there is one, except to those who could have had it and now have to learn that it is gone.</summary>
    private static string PicturesUnsaid(Gate? gate, string e, bool sync) => gate is null or { Plain: true } || !sync ? PicturesHeld(gate, e)
        : $"({PicturesHeld(gate, e)} AND COALESCE((SELECT gp.widest FROM app.library_reach gp WHERE gp.entry_id = {e}id), 0) < {Reach.Everybody})";

    /* -- Questions about single things ----------------------------------------------------------------------------- */

    /// <summary>Does the entry go to this reader, as it stands now?</summary>
    private static async Task<bool> EntryPassesAsync(SqlConnection connection, Gate? gate, Guid entryId, CancellationToken ct)
    {
        if (gate is null) return true;
        await using var cmd = new SqlCommand($"""
            SELECT CASE WHEN {gate.Passes("e.")}{(gate.Keeps ? $" AND NOT ({Takedowns.Exists("entry", "e.id")})" : "")} THEN 1 ELSE 0 END FROM app.library_entry e WHERE e.id = @entry;
            """, connection);
        gate.Bind(cmd);
        cmd.Parameters.AddWithValue("@entry", entryId);
        return await cmd.ExecuteScalarAsync(ct) is 1;
    }

    /// <summary>SQL: an earlier version <c>v</c> goes to this reader: never of a whole text, whatever the mark of today says (<see cref="OldWordsHeld"/>).</summary>
    private static string VersionPasses(Gate? gate) => gate is null ? "1 = 1" : $"({gate.NoRecord("v.kind")} AND {(gate.Keeps ? $"NOT {OldWordsHeld("v.entry_id")}" : "1 = 1")})";

    private static async Task<bool> FilePassesAsync(SqlConnection connection, Gate? gate, Guid fileId, CancellationToken ct)
    {
        if (gate is not { Keeps: true }) return true;
        await using var cmd = new SqlCommand($"SELECT CASE WHEN {gate.PassesFile("f.id")} THEN 1 ELSE 0 END FROM app.library_file f WHERE f.id = @file;", connection);
        gate.Bind(cmd);
        cmd.Parameters.AddWithValue("@file", fileId);
        return await cmd.ExecuteScalarAsync(ct) is 1;
    }

    /// <summary>Which of these entries go to this reader (for <c>/library/where</c>).</summary>
    private static async Task<HashSet<Guid>> PassingAsync(SqlConnection connection, Gate gate, IReadOnlyList<Guid> ids, CancellationToken ct)
    {
        var out_ = new HashSet<Guid>();
        await using var cmd = new SqlCommand($"SELECT e.id FROM app.library_entry e WHERE e.id IN ({Names(ids, "e")}) AND {gate.Passes("e.")};", connection);
        gate.Bind(cmd);
        Bind(cmd, ids, "e");
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) out_.Add(reader.GetGuid(0));
        return out_;
    }

    /// <summary>
    /// How many entries a reader sees, and when something changed for them: the list of the libraries says no more than they may know, and an app that
    /// looks whether there is news finds out that a right changed.
    /// </summary>
    private static async Task<(int Entries, DateTimeOffset? Updated)> SeenAsync(SqlConnection connection, Gate gate, Guid id, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            SELECT COUNT(CASE WHEN x.live = 1 AND x.passes = 1 THEN 1 END), MAX(CASE WHEN x.passes = 1 OR x.had = 1 THEN x.at END)
            FROM (SELECT CASE WHEN e.deleted_at IS NULL THEN 1 ELSE 0 END AS live, CASE WHEN {gate.Passes("e.")} THEN 1 ELSE 0 END AS passes,
                         CASE WHEN {gate.Had("e.")} THEN 1 ELSE 0 END AS had,
                         (SELECT MAX(t.at) FROM (SELECT e.updated_at AS at UNION ALL SELECT gr.changed_at FROM app.library_reach gr WHERE gr.entry_id = e.id
                                                 UNION ALL SELECT gr.until_at FROM app.library_reach gr WHERE gr.entry_id = e.id AND gr.until_at <= @gNow) t) AS at
                  FROM app.library_entry e WHERE e.library_id = @id) x;
            """, connection) { CommandTimeout = SaveTimeout };
        gate.Bind(cmd);
        cmd.Parameters.AddWithValue("@id", id);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        await reader.ReadAsync(ct);
        var at = reader.IsDBNull(1) ? (DateTimeOffset?)null : reader.GetDateTimeOffset(1);
        return (reader.GetInt32(0), !gate.Plain && (at is null || at < gate.Changed) ? gate.Changed : at);
    }

    /// <summary>What a place sees of every library it reads that keeps rights (or kept them): for the list of its libraries.</summary>
    private static async Task<Dictionary<Guid, (int Entries, DateTimeOffset? Updated)>> PlaceGatesAsync(SqlConnection connection, Guid seat, CancellationToken ct)
    {
        var out_ = new Dictionary<Guid, (int, DateTimeOffset?)>();
        if (!await Schema.RightsAsync(connection, ct)) return out_;
        var ids = new List<Guid>();
        await using (var cmd = new SqlCommand("""
            SELECT l.id FROM app.library l
             WHERE (EXISTS (SELECT 1 FROM app.access_grant a WHERE a.access_id = @seat AND a.area_id = l.area_id)
                    OR EXISTS (SELECT 1 FROM app.access_role_area r WHERE r.access_id = @seat AND r.area_id = l.area_id))
               AND (EXISTS (SELECT 1 FROM app.library_guard g WHERE g.library_id = l.id) OR EXISTS (SELECT 1 FROM app.library_entry e WHERE e.library_id = l.id AND e.kind = N'rights'));
            """, connection))
        {
            cmd.Parameters.AddWithValue("@seat", seat);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) ids.Add(reader.GetGuid(0));
        }
        foreach (var id in ids) if (await GateAsync(connection, id, Reach.Class, ct) is { } gate) out_[id] = await SeenAsync(connection, gate, id, ct);
        return out_;
    }

    /// <summary>The files among these that go to this reader.</summary>
    private static async Task<List<string>?> PassingFilesAsync(SqlConnection connection, Gate? gate, List<string>? files, CancellationToken ct)
    {
        if (files is null || gate is not { Keeps: true }) return files;
        var out_ = new List<string>();
        foreach (var file in files) if (await FilePassesAsync(connection, gate, Guid.Parse(file), ct)) out_.Add(file);
        return out_;
    }

    /* -- The marks come in ------------------------------------------------------------------------------------------- */

    /// <summary>
    /// How far one entry or one file goes, said by whoever saves the record of its rights, in the same transaction. <c>Reach</c> null: nothing said any
    /// more, the rule for the kind holds again. <c>Again</c>: only said again for new words, by a save that is not about rights; it never opens anything
    /// further than it is, whoever saves.
    /// </summary>
    public sealed record SaveManyReach(string? EntryId, string? FileId = null, int? Reach = null, DateTimeOffset? Until = null, bool? Assistant = null, bool? Again = null);
    public sealed record ReachRow(Guid? Entry, Guid? File, int? Reach, DateTimeOffset? Until, bool? Assistant, bool Again = false);

    /// <summary>Read and checked without a database (<c>Api.Tests/RightsReachChecks.cs</c>). Nothing: an empty list.</summary>
    public static (List<ReachRow>? Rows, string? Error) ReadReach(IReadOnlyList<SaveManyReach>? list)
    {
        var rows = new List<ReachRow>();
        if (list is null) return (rows, null);
        if (list.Count > MaxReach) return (null, $"Najwyżej {MaxReach} oznaczeń praw w jednym zapisie.");
        var seen = new HashSet<(Guid?, Guid?)>();
        foreach (var one in list)
        {
            Guid entry = default, file = default;
            var isEntry = one?.EntryId is not null && Guid.TryParse(one.EntryId, out entry);
            var isFile = one?.FileId is not null && Guid.TryParse(one.FileId, out file);
            if (one is null || isEntry == isFile || (one.EntryId is not null && !isEntry) || (one.FileId is not null && !isFile)) return (null, "Nieczytelne oznaczenie praw.");
            if (one.Reach is < Reach.Writers or > Reach.Everybody) return (null, "Nieczytelny zasięg praw.");
            if (!seen.Add((isEntry ? entry : null, isFile ? file : null))) return (null, "To samo oznaczenie praw stoi w zapisie dwa razy.");
            rows.Add(new ReachRow(isEntry ? entry : null, isFile ? file : null, one.Reach, one.Until, one.Assistant, one.Again == true));
        }
        return (rows, null);
    }

    /// <summary>Nothing was saved: this service does not know the marks yet (0172). A record of rights without them would only look like a protection.</summary>
    private static Task FailNoRights(HttpContext ctx)
    {
        ctx.Response.StatusCode = StatusCodes.Status409Conflict;
        return ctx.Response.WriteAsJsonAsync(new { error = "Nic nie zapisano: prawa przyjmie usługa po migracji 0172.", verdict = "migration" });
    }

    /// <summary>A whole text or a file would go further than anybody said it may.</summary>
    internal static Task FailRights(HttpContext ctx, string error, int count, Guid? library = null)
    {
        ctx.Response.StatusCode = StatusCodes.Status409Conflict;
        return ctx.Response.WriteAsJsonAsync(new { error, verdict = "rights", count, library = library is Guid id ? Ids.ToText(id) : null });
    }

    /// <summary>
    /// The marks of one save into <c>app.library_reach</c>. <paramref name="begun"/>: the time before anything of this save was written; what was there
    /// earlier could already be read. <c>null</c>: one of them names nothing of this library, the caller rolls back. Otherwise how many marks wait for whoever
    /// leads the group.
    /// </summary>
    /// <param name="leads">
    /// Does the person lead the group? Further than the members (a class, a link, everybody) only then. Whoever writes may narrow, and may say again how far
    /// a thing goes already; what goes beyond is taken as "members", so nothing they typed is lost, and waits.
    /// </param>
    private static async Task<int?> WriteReachAsync(SqlConnection connection, SqlTransaction tx, Guid library, IReadOnlyList<ReachRow> rows, DateTimeOffset begun, bool leads, CancellationToken ct)
    {
        if (rows.Count == 0) return 0;
        await using (var make = new SqlCommand("""
            IF OBJECT_ID(N'tempdb..#reach') IS NOT NULL DROP TABLE #reach;
            CREATE TABLE #reach (entry_id uniqueidentifier NULL, file_id uniqueidentifier NULL, reach tinyint NULL, until_at datetimeoffset(7) NULL, assistant bit NULL,
                                 base tinyint NULL, had tinyint NULL, had_until datetimeoffset(7) NULL, waits bit NOT NULL DEFAULT 0, again bit NOT NULL);
            """, connection, tx)) await make.ExecuteNonQueryAsync(ct);
        using (var table = new DataTable())
        {
            table.Columns.Add("entry_id", typeof(Guid));
            table.Columns.Add("file_id", typeof(Guid));
            table.Columns.Add("reach", typeof(byte));
            table.Columns.Add("until_at", typeof(DateTimeOffset));
            table.Columns.Add("assistant", typeof(bool));
            table.Columns.Add("again", typeof(bool));
            foreach (var r in rows)
                table.Rows.Add((object?)r.Entry ?? DBNull.Value, (object?)r.File ?? DBNull.Value, r.Reach is int n ? (byte)n : DBNull.Value, (object?)r.Until ?? DBNull.Value, (object?)r.Assistant ?? DBNull.Value, r.Again);
            using var copy = new SqlBulkCopy(connection, SqlBulkCopyOptions.Default, tx) { DestinationTableName = "#reach", BulkCopyTimeout = SaveTimeout };
            foreach (DataColumn column in table.Columns) copy.ColumnMappings.Add(column.ColumnName, column.ColumnName);
            await copy.WriteToServerAsync(table, ct);
        }

        await using var write = new SqlCommand($"""
            IF EXISTS (SELECT 1 FROM #reach m WHERE m.entry_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM app.library_entry e WHERE e.id = m.entry_id AND e.library_id = @library))
               OR EXISTS (SELECT 1 FROM #reach m WHERE m.file_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM app.library_file f WHERE f.id = m.file_id AND f.library_id = @library))
            BEGIN SELECT -1; RETURN; END;

            /* Said again: at most what stands there. Where nothing does there is nothing to say again. */
            DELETE m FROM #reach m WHERE m.again = 1 AND NOT EXISTS (SELECT 1 FROM app.library_reach r WHERE (r.entry_id = m.entry_id OR r.file_id = m.file_id) AND r.reach IS NOT NULL);
            UPDATE m SET reach = CASE WHEN r.until_at <= @now THEN 0 WHEN m.reach < r.reach THEN m.reach ELSE r.reach END,
                         until_at = CASE WHEN r.until_at IS NOT NULL AND (m.until_at IS NULL OR m.until_at > r.until_at) THEN r.until_at ELSE m.until_at END,
                         assistant = CASE WHEN m.assistant = 0 OR r.assistant = 0 THEN 0 WHEN m.assistant = 1 AND r.assistant = 1 THEN 1 END
              FROM #reach m JOIN app.library_reach r ON r.entry_id = m.entry_id OR r.file_id = m.file_id WHERE m.again = 1;

            IF @leads = 0
            BEGIN
                /* How far each goes now; a description that was a whole text once goes to nobody until somebody said so. */
                UPDATE m SET base = {ByKind("e.kind")}, had_until = r.until_at,
                             had = CASE WHEN r.until_at <= @now THEN 0 ELSE COALESCE(r.reach, CASE WHEN {EverWhole("e.id")} THEN 0 ELSE {ByKind("e.kind")} END) END
                  FROM #reach m JOIN app.library_entry e ON e.id = m.entry_id LEFT JOIN app.library_reach r ON r.entry_id = e.id;
                UPDATE m SET base = 0, had_until = r.until_at, had = CASE WHEN r.until_at <= @now THEN 0 ELSE COALESCE(r.reach, 0) END
                  FROM #reach m LEFT JOIN app.library_reach r ON r.file_id = m.file_id WHERE m.file_id IS NOT NULL;
                UPDATE #reach
                   SET waits = 1, reach = CASE WHEN had <= 1 THEN 1 WHEN COALESCE(reach, base) < had THEN COALESCE(reach, base) ELSE had END,
                       until_at = CASE WHEN had > 1 AND had_until IS NOT NULL AND (until_at IS NULL OR until_at > had_until) THEN had_until ELSE until_at END
                 WHERE COALESCE(reach, base) > 1 AND (COALESCE(reach, base) > had OR (had_until IS NOT NULL AND (until_at IS NULL OR until_at > had_until)));
            END;

            /* Said again the same: nothing changed, nobody has to ask for it anew. */
            UPDATE r
               SET reach = m.reach, until_at = m.until_at, assistant = m.assistant, changed_at = @now,
                   widest = CASE WHEN COALESCE(m.reach, {ByKind("e.kind")}) > r.widest THEN COALESCE(m.reach, {ByKind("e.kind")}) ELSE r.widest END
              FROM app.library_reach r JOIN #reach m ON m.entry_id = r.entry_id JOIN app.library_entry e ON e.id = r.entry_id
             WHERE EXISTS (SELECT m.reach, m.until_at, m.assistant EXCEPT SELECT r.reach, r.until_at, r.assistant);
            UPDATE r
               SET reach = m.reach, until_at = m.until_at, assistant = m.assistant, changed_at = @now,
                   widest = CASE WHEN COALESCE(m.reach, 0) > r.widest THEN COALESCE(m.reach, 0) ELSE r.widest END
              FROM app.library_reach r JOIN #reach m ON m.file_id = r.file_id
             WHERE EXISTS (SELECT m.reach, m.until_at, m.assistant EXCEPT SELECT r.reach, r.until_at, r.assistant);

            /* `widest`: an ordinary entry that was there before went to everybody who reads until now. */
            INSERT INTO app.library_reach (entry_id, reach, until_at, assistant, widest, changed_at)
            SELECT m.entry_id, m.reach, m.until_at, m.assistant,
                   CASE WHEN e.created_at < @begun AND {ByKind("e.kind")} > COALESCE(m.reach, 0) THEN {ByKind("e.kind")} ELSE COALESCE(m.reach, {ByKind("e.kind")}) END, @now
              FROM #reach m JOIN app.library_entry e ON e.id = m.entry_id
             WHERE NOT EXISTS (SELECT 1 FROM app.library_reach r WHERE r.entry_id = m.entry_id);
            INSERT INTO app.library_reach (file_id, reach, until_at, assistant, widest, changed_at)
            SELECT m.file_id, m.reach, m.until_at, m.assistant, COALESCE(m.reach, 0), @now
              FROM #reach m WHERE m.file_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM app.library_reach r WHERE r.file_id = m.file_id);
            SELECT COUNT(*) FROM #reach WHERE waits = 1;
            """, connection, tx) { CommandTimeout = SaveTimeout };
        write.Parameters.AddWithValue("@leads", leads);
        write.Parameters.AddWithValue("@library", library);
        write.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        write.Parameters.AddWithValue("@begun", begun);
        return await write.ExecuteScalarAsync(ct) is int waits and >= 0 ? waits : null;
    }

    /// <summary>Does the person lead this group? Asked before the transaction, and only when a mark goes further than the members.</summary>
    private static async Task<bool> LeadsForAsync(SqlConnection connection, Guid account, Guid area, IReadOnlyList<ReachRow> rows, CancellationToken ct) =>
        rows.Count > 0 && rows.Any(r => r.Reach is null or > Reach.Members) && await Area.MayAsync(connection, account, area, Capability.Admin, ct);

    /* -- What may not come in --------------------------------------------------------------------------------------- */

    /// <summary>Why a save was refused: how many entries, and which of the two rules.</summary>
    private readonly record struct NotLet(int Count, bool Keeps);

    /// <summary>
    /// WHAT A SAVE MAY NOT DO, asked at its end, before it counts; its marks are written by then.
    ///
    /// <para>In a PUBLIC group, in a library that keeps rights: no whole text arrives without the word that everybody may read it, and none gets other words
    /// without that word said again in the same save. A mark is about words, not about a place; an app that does not know marks would otherwise put new words
    /// under an old yes. One that goes to nobody but the writers may be changed as ever.</para>
    ///
    /// <para>In a public group, in a library that does not keep rights: nothing arrives, new or taken back from the trash, whose own mark says that not
    /// everybody may have it. Here nobody would ask the mark.</para>
    ///
    /// <para>Anywhere else other words without a mark in the same save lose the old one: "everybody" becomes "nothing said", anything narrower becomes "the
    /// writers". And a whole text that is saved as something else stays as closed as it was, until somebody says otherwise.</para>
    /// </summary>
    /// <param name="ids">SQL: the ids this save wrote.</param>
    /// <param name="moved">They came from another library with their marks: what they were there does not count, and their words are the same.</param>
    /// <param name="marked">There are marks in this save (<c>#reach</c> stands).</param>
    private static async Task<NotLet> SettleAsync(SqlConnection connection, SqlTransaction tx, Guid library, string ids, bool moved, bool marked, CancellationToken ct, Guid? entry = null)
    {
        if (!await Schema.RightsAsync(connection, ct, tx)) return default;
        var unsaid = marked ? "NOT EXISTS (SELECT 1 FROM #reach m WHERE m.entry_id = e.id)" : "1 = 1";
        string Before(string? kinds) => $"EXISTS (SELECT 1 FROM app.library_entry_version v WHERE v.entry_id = e.id AND v.version = e.version - 1{(kinds is null ? "" : $" AND v.kind IN ({kinds})")})";
        var whole = moved ? $"{EntryReach("e.")} < 4" : $"(({EntryReach("e.")} < 4 AND NOT {Before(FullList)}) OR ({unsaid} AND {EntryReach("e.")} > 0))";
        await using var cmd = new SqlCommand($"""
            DECLARE @keeps bit = COALESCE((SELECT keeps FROM app.library_guard WHERE library_id = @library), 0), @no int = 0;
            DECLARE @open bit = (SELECT CASE WHEN {OpenGroup("l.area_id")} THEN 1 ELSE 0 END FROM app.library l WHERE l.id = @library);
            IF @open = 1 AND @keeps = 1
                SELECT @no = COUNT(*) FROM app.library_entry e WHERE e.library_id = @library AND e.deleted_at IS NULL AND e.kind IN ({FullList}) AND e.id IN ({ids}) AND {whole};
            {(moved ? "" : $"""
            IF @open = 1 AND @keeps = 0
                SELECT @no = COUNT(*) FROM app.library_entry e JOIN app.library_reach r ON r.entry_id = e.id
                 WHERE e.library_id = @library AND e.deleted_at IS NULL AND e.kind <> N'{RecordKind}' AND e.id IN ({ids}) AND (r.reach < 4 OR r.until_at IS NOT NULL) AND NOT {Before(null)};
            IF @no = 0
            BEGIN
                UPDATE r SET reach = CASE WHEN r.reach = 4 AND r.until_at IS NULL THEN NULL ELSE 0 END, until_at = NULL, assistant = CASE WHEN r.assistant = 1 THEN NULL ELSE r.assistant END, changed_at = @gNow
                  FROM app.library_reach r JOIN app.library_entry e ON e.id = r.entry_id
                 WHERE e.library_id = @library AND e.deleted_at IS NULL AND e.kind IN ({ClosedList}) AND e.id IN ({ids}) AND {unsaid} AND (r.reach IS NOT NULL OR r.until_at IS NOT NULL OR r.assistant = 1);
                IF @keeps = 1
                BEGIN
                    UPDATE r SET reach = 0, changed_at = @gNow FROM app.library_reach r JOIN app.library_entry e ON e.id = r.entry_id
                     WHERE e.library_id = @library AND e.deleted_at IS NULL AND e.kind NOT IN ({ClosedList}) AND e.id IN ({ids}) AND r.reach IS NULL AND {unsaid} AND {Before(ClosedList)};
                    INSERT INTO app.library_reach (entry_id, reach, widest, changed_at)
                    SELECT e.id, 0, 0, @gNow FROM app.library_entry e
                     WHERE e.library_id = @library AND e.deleted_at IS NULL AND e.kind NOT IN ({ClosedList}) AND e.id IN ({ids}) AND {Before(ClosedList)}
                       AND NOT EXISTS (SELECT 1 FROM app.library_reach r WHERE r.entry_id = e.id);
                END;
            END;
            """)}
            SELECT @no, @keeps;
            """, connection, tx) { CommandTimeout = SaveTimeout };
        cmd.Parameters.AddWithValue("@library", library);
        cmd.Parameters.AddWithValue("@gNow", DateTimeOffset.UtcNow);
        if (entry is Guid one) cmd.Parameters.AddWithValue("@one", one);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        await reader.ReadAsync(ct);
        return new NotLet(reader.GetInt32(0), reader.GetBoolean(1));
    }

    private const string SavedIds = "SELECT s.id FROM #save s WHERE s.how <> 2";

    /// <summary>SQL: the group is open to everybody (as <see cref="AreaIsPublicAsync"/>).</summary>
    private static string OpenGroup(string area) => $"""
        EXISTS (SELECT 1 FROM app.area ga WHERE ga.id = {area} AND ga.public_level <> N'none' AND EXISTS (SELECT 1 FROM app.area_epoch gk WHERE gk.area_id = ga.id AND gk.key_public IS NOT NULL))
        """;

    private static Task FailUnmarkedAsync(HttpContext ctx, Guid library, NotLet no) =>
        FailRights(ctx, no.Keeps
            ? $"Nic nie zapisano: ta biblioteka pilnuje praw, a grupa jest publiczna — o {no.Count} pełnych tekstach nikt nie powiedział, że każdy może je czytać. Zmieniony tekst też tego potrzebuje. Mówi to ten, kto prowadzi grupę."
            : $"Nic nie zapisano: grupa jest publiczna, a ta biblioteka nie pilnuje praw — {no.Count} wpisów ma oznaczenie, że nie każdy może je mieć.", no.Count, library);

    /// <summary>
    /// May a file come in, and with which mark? In a public group only with the word that everybody may have it, where rights are kept; where they are not, only
    /// without a mark that says otherwise. Further than the members only from whoever leads the group. Says no itself. The mark is written with the row of the
    /// file (<see cref="MarkFileAsync"/>).
    /// </summary>
    private static async Task<(bool May, int? Mark)> FileMayComeAsync(HttpContext ctx, SqlConnection connection, Guid account, Guid id, Guid areaId, int? mark)
    {
        if (mark is < Reach.Writers or > Reach.Everybody) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny zasięg praw."); return default; }
        if (!await Schema.RightsAsync(connection, ctx.RequestAborted))
        {
            if (mark is null) return (true, null);
            await FailNoRights(ctx);
            return default;
        }
        var asked = mark;
        if (mark > Reach.Members && !await Area.MayAsync(connection, account, areaId, Capability.Admin, ctx.RequestAborted)) mark = Reach.Members;
        var keeps = await KeepsRightsAsync(connection, null, id, ctx.RequestAborted);
        if (mark == Reach.Everybody || mark is null && !keeps || !await AreaIsPublicAsync(connection, areaId, ctx.RequestAborted)) return (true, mark);
        await FailFileAsync(ctx, id, asked, keeps);
        return default;
    }

    /// <summary>
    /// THE SAME QUESTION ONCE MORE, in the transaction that writes the row of the file: the group may have been opened while the file was on its way. The group
    /// is held until the end, so it cannot be opened in between; whoever opens it counts again when they hold it (<c>Area.Settings.cs</c>).
    /// </summary>
    private static async Task<bool> FileMayStayAsync(SqlConnection connection, SqlTransaction tx, Guid id, Guid areaId, int? mark, CancellationToken ct)
    {
        if (mark == Reach.Everybody || !await Schema.RightsAsync(connection, ct, tx)) return true;
        await using (var hold = new SqlCommand("DECLARE @level nvarchar(40); SELECT @level = public_level FROM app.area WITH (HOLDLOCK) WHERE id = @area;", connection, tx) { CommandTimeout = SaveTimeout })
        {
            hold.Parameters.AddWithValue("@area", areaId);
            await hold.ExecuteNonQueryAsync(ct);
        }
        if (mark is null && !await KeepsRightsAsync(connection, tx, id, ct)) return true;
        await using var cmd = new SqlCommand($"SELECT CASE WHEN {OpenGroup("@area")} THEN 1 ELSE 0 END;", connection, tx) { CommandTimeout = SaveTimeout };
        cmd.Parameters.AddWithValue("@area", areaId);
        return await cmd.ExecuteScalarAsync(ct) is 0;
    }

    private static Task FailFileAsync(HttpContext ctx, Guid id, int? asked, bool keeps) =>
        FailRights(ctx, asked == Reach.Everybody ? "Grupa jest publiczna — że każdy może mieć ten plik, mówi ten, kto prowadzi grupę."
            : keeps ? "Ta biblioteka pilnuje praw, a grupa jest publiczna — najpierw powiedz, że każdy może mieć ten plik."
            : "Grupa jest publiczna, a ta biblioteka nie pilnuje praw — ten plik nie jest dla każdego.", 1, id);

    private static async Task MarkFileAsync(SqlConnection connection, SqlTransaction tx, Guid fileId, int? mark, CancellationToken ct)
    {
        if (mark is not int reach) return;
        await using var cmd = new SqlCommand("INSERT INTO app.library_reach (file_id, reach, widest, changed_at) VALUES (@file, @reach, @reach, @now);", connection, tx);
        cmd.Parameters.AddWithValue("@file", fileId);
        cmd.Parameters.AddWithValue("@reach", (byte)reach);
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    /// <summary>
    /// INTO A LIBRARY THAT DOES NOT KEEP RIGHTS, from wherever: there nobody asks any more, so an entry goes only where no more people read than its mark
    /// allows: into a personal group always, into any other when a link may have it, into a public one when everybody may. The mark counts also when the
    /// library it comes from does not keep rights: it may have come there from one that does. A permission that ends counts as none, nobody would see it end.
    /// How many may not.
    /// </summary>
    /// <param name="ids">SQL: the ids that move.</param>
    /// <param name="elsewhere">As <see cref="KeptElsewhereAsync"/>: what its mark says further than the members, or does not say any more, counts as the members.</param>
    private static async Task<int> LosesGuardAsync(SqlConnection connection, SqlTransaction? tx, Guid from, Guid to, Guid toArea, string ids, CancellationToken ct, Guid? entry = null, bool elsewhere = false)
    {
        if (!await Schema.RightsAsync(connection, ct, tx) || await KeepsRightsAsync(connection, tx, to, ct)) return 0;
        var unsaid = await KeepsRightsAsync(connection, tx, from, ct) ? ByKind("e.kind") : "4";
        await using var cmd = new SqlCommand($"""
            DECLARE @wide int = CASE WHEN {OpenGroup("@area")} THEN 4 WHEN EXISTS (SELECT 1 FROM app.area pa WHERE pa.id = @area AND pa.personal_role_id IS NOT NULL) THEN 0 ELSE 3 END;
            SELECT COUNT(*) FROM app.library_entry e LEFT JOIN app.library_reach r ON r.entry_id = e.id
             WHERE e.library_id IN (@from, @to) AND e.kind <> N'{RecordKind}' AND e.id IN ({ids}) AND CASE WHEN r.until_at IS NOT NULL THEN 0 {(elsewhere ? "WHEN r.changed_at IS NOT NULL AND COALESCE(r.reach, 4) > 1 THEN 1" : "")} ELSE COALESCE(r.reach, {unsaid}) END < @wide;
            """, connection, tx) { CommandTimeout = SaveTimeout };
        cmd.Parameters.AddWithValue("@area", toArea);
        cmd.Parameters.AddWithValue("@from", from);
        cmd.Parameters.AddWithValue("@to", to);
        if (entry is Guid one) cmd.Parameters.AddWithValue("@one", one);
        return (int)(await cmd.ExecuteScalarAsync(ct))!;
    }

    /// <summary>
    /// DID IT COME OUT OF A LIBRARY THAT KEEPS RIGHTS, whose group this person does not lead? Somebody who only writes there can carry an entry into a library
    /// of their own, say there how far it goes, and carry it on or back: that word is theirs, not one of those who lead. What is their own from the start is
    /// not meant. Nor what lies now in a library that keeps rights and that others lead: its mark is the word of those.
    /// </summary>
    private static async Task<bool> KeptElsewhereAsync(SqlConnection connection, Guid account, Guid from, Guid fromArea, Guid entry, CancellationToken ct)
    {
        if (!await Schema.RightsAsync(connection, ct) || !await HistoryLeftAsync(connection, null, ct)) return false;
        if (await KeepsRightsAsync(connection, null, from, ct) && !await Area.MayAsync(connection, account, fromArea, Capability.Admin, ct)) return false;
        var areas = new List<Guid>();
        await using (var cmd = new SqlCommand("""
            SELECT DISTINCT l.area_id FROM app.library_entry_version_left v JOIN app.library_guard g ON g.library_id = v.from_library_id AND g.keeps = 1 JOIN app.library l ON l.id = g.library_id
             WHERE v.entry_id = @entry AND v.from_library_id <> @from;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@entry", entry);
            cmd.Parameters.AddWithValue("@from", from);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) areas.Add(reader.GetGuid(0));
        }
        foreach (var area in areas) if (!await Area.MayAsync(connection, account, area, Capability.Admin, ct)) return true;
        return false;
    }

    /// <summary>
    /// OTHER WORDS THAT COME WITH A MOVE, before anything else is asked: as in a save (<see cref="SettleAsync"/>) the old word about how far a whole text goes was
    /// not said for them. Where nobody keeps rights, neither here nor there, "everybody" becomes "nothing said"; otherwise the writers have it.
    /// </summary>
    private static async Task ForgetMarkAsync(SqlConnection connection, SqlTransaction tx, Guid from, Guid to, Guid entry, string kind, CancellationToken ct)
    {
        if (!await Schema.RightsAsync(connection, ct, tx)) return;
        var kept = await KeepsRightsAsync(connection, tx, from, ct) || await KeepsRightsAsync(connection, tx, to, ct);
        await using var cmd = new SqlCommand($"""
            UPDATE r SET reach = {(kept ? "0" : "CASE WHEN r.reach = 4 AND r.until_at IS NULL THEN NULL ELSE 0 END")}, until_at = NULL,
                         assistant = CASE WHEN r.assistant = 1 THEN NULL ELSE r.assistant END, changed_at = @gNow
              FROM app.library_reach r JOIN app.library_entry e ON e.id = r.entry_id
             WHERE e.id = @entry AND (e.kind IN ({ClosedList}) OR @kind IN ({ClosedList})) AND (r.reach IS NOT NULL OR r.until_at IS NOT NULL OR r.assistant = 1);
            """, connection, tx);
        cmd.Parameters.AddWithValue("@entry", entry);
        cmd.Parameters.AddWithValue("@kind", kind);
        cmd.Parameters.AddWithValue("@gNow", DateTimeOffset.UtcNow);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    private static Task FailLosesGuardAsync(HttpContext ctx, Guid library, int count) =>
        FailRights(ctx, $"Nic nie przeniesiono: tamta biblioteka nie pilnuje praw i {count} wpisów poszłoby dalej, niż wolno.", count, library);

    /// <summary>
    /// WHAT AN ENTRY TAKES ALONG WHEN IT MOVES, in the same transaction, before it goes. Out of a library that keeps rights a whole text nobody said anything
    /// about takes "only the writers" along as a mark of its own: the next library may not know the rule. Into another group somebody who does not lead there
    /// brings no word that opens it to more than the members: that is for whoever leads. Where rights are kept (<paramref name="closed"/>), and for what came
    /// out of such a library before (<see cref="KeptElsewhereAsync"/>), the word is then "the members", also when it was taken away on the way: "nothing said"
    /// would open an ordinary entry to everybody.
    /// </summary>
    private static async Task CarryMarksAsync(SqlConnection connection, SqlTransaction tx, Guid from, string ids, bool leads, CancellationToken ct, bool closed = false, bool elsewhere = false, Guid? entry = null)
    {
        if (!await Schema.RightsAsync(connection, ct, tx)) return;
        var keeps = await KeepsRightsAsync(connection, tx, from, ct);
        if (!keeps && leads) return;
        await using var cmd = new SqlCommand($"""
            {(!keeps ? "" : $"""
            UPDATE r SET reach = 0, changed_at = @gNow FROM app.library_reach r JOIN app.library_entry e ON e.id = r.entry_id
             WHERE e.library_id = @from AND e.id IN ({ids}) AND e.kind IN ({ClosedList}) AND r.reach IS NULL;
            INSERT INTO app.library_reach (entry_id, reach, widest, changed_at)
            SELECT e.id, 0, 0, @gNow FROM app.library_entry e
             WHERE e.library_id = @from AND e.id IN ({ids}) AND e.kind IN ({ClosedList}) AND NOT EXISTS (SELECT 1 FROM app.library_reach r WHERE r.entry_id = e.id);
            """)}
            {(leads ? "" : $"""
            UPDATE r SET reach = {(closed || elsewhere ? "1" : "CASE WHEN r.reach = 4 AND r.until_at IS NULL THEN NULL ELSE 1 END")}, changed_at = @gNow FROM app.library_reach r JOIN app.library_entry e ON e.id = r.entry_id
             WHERE e.library_id = @from AND e.id IN ({ids}) AND r.reach > 1;
            {(!elsewhere ? "" : $"""
            UPDATE r SET reach = CASE WHEN e.kind IN ({ClosedList}) THEN 0 ELSE 1 END, changed_at = @gNow FROM app.library_reach r JOIN app.library_entry e ON e.id = r.entry_id
             WHERE e.library_id = @from AND e.id IN ({ids}) AND r.reach IS NULL;
            """)}
            """)}
            """, connection, tx) { CommandTimeout = SaveTimeout };
        cmd.Parameters.AddWithValue("@from", from);
        cmd.Parameters.AddWithValue("@gNow", DateTimeOffset.UtcNow);
        if (entry is Guid one) cmd.Parameters.AddWithValue("@one", one);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    /// <summary>
    /// HOW MANY ENTRIES AND FILES OF A GROUP ARE NOT FOR EVERYBODY. Before the group is opened to everybody that has to be nothing. Where rights are kept
    /// each of them counts, whatever its kind; where they are not, each with a mark of its own that says less than "everybody" (or a permission that ends:
    /// there nobody would see it end). What no visitor ever gets does not count: the trash, the records of an import, the records of rights.
    /// <paramref name="only"/>: of this one library.
    /// </summary>
    internal static async Task<int> NotForEverybodyAsync(SqlConnection connection, Guid areaId, CancellationToken ct, Guid? only = null, SqlTransaction? tx = null)
    {
        if (!await Schema.RightsAsync(connection, ct, tx)) return 0;
        var here = $"l.area_id = @area{(only is null ? "" : " AND l.id = @only")}";
        await using var cmd = new SqlCommand($"""
            SELECT (SELECT COUNT(*) FROM app.library_entry e JOIN app.library_guard g ON g.library_id = e.library_id AND g.keeps = 1 JOIN app.library l ON l.id = e.library_id
                     WHERE {here} AND e.deleted_at IS NULL AND e.kind NOT IN ({HiddenFromVisitors}) AND {EntryReach("e.")} < 4)
                 + (SELECT COUNT(*) FROM app.library_file f JOIN app.library_guard g ON g.library_id = f.library_id AND g.keeps = 1 JOIN app.library l ON l.id = f.library_id
                     WHERE {here} AND {FileReach("f.id")} < 4)
                 + (SELECT COUNT(*) FROM app.library_reach r JOIN app.library_entry e ON e.id = r.entry_id JOIN app.library l ON l.id = e.library_id
                     WHERE {here} AND e.deleted_at IS NULL AND e.kind NOT IN ({HiddenFromVisitors}) AND (r.reach < 4 OR r.until_at IS NOT NULL)
                       AND NOT EXISTS (SELECT 1 FROM app.library_guard g WHERE g.library_id = l.id AND g.keeps = 1))
                 + (SELECT COUNT(*) FROM app.library_reach r JOIN app.library_file f ON f.id = r.file_id JOIN app.library l ON l.id = f.library_id
                     WHERE {here} AND (r.reach < 4 OR r.until_at IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM app.library_guard g WHERE g.library_id = l.id AND g.keeps = 1));
            """, connection, tx) { CommandTimeout = SaveTimeout };
        cmd.Parameters.AddWithValue("@area", areaId);
        cmd.Parameters.AddWithValue("@gNow", DateTimeOffset.UtcNow);
        if (only is Guid one) cmd.Parameters.AddWithValue("@only", one);
        return (int)(await cmd.ExecuteScalarAsync(ct))!;
    }

    /// <summary>How many of these are whole texts of a library that keeps rights which nobody opened to people with a link (for showing live, <c>Cogita.Together.cs</c>).</summary>
    internal static async Task<int> NotForLinksAsync(SqlConnection connection, IReadOnlyList<Guid> ids, CancellationToken ct)
    {
        if (ids.Count == 0 || !await Schema.RightsAsync(connection, ct)) return 0;
        await using var cmd = new SqlCommand($"""
            SELECT COUNT(*) FROM app.library_entry e JOIN app.library_guard g ON g.library_id = e.library_id AND g.keeps = 1
             WHERE e.id IN ({Names(ids, "e")}) AND e.kind NOT IN (N'lit_edition', N'work') AND {EntryReach("e.")} < {Reach.Link};
            """, connection);
        cmd.Parameters.AddWithValue("@gNow", DateTimeOffset.UtcNow);
        Bind(cmd, ids, "e");
        return (int)(await cmd.ExecuteScalarAsync(ct))!;
    }

    internal static Task FailOpeningAsync(HttpContext ctx, int count) =>
        FailRights(ctx, $"Tej grupy nie można jeszcze otworzyć dla wszystkich: w jej bibliotekach jest {count} tekstów, plików i innych wpisów, których nie każdy może mieć. Otwórz je najpierw po kolei albo zostaw grupę zamkniętą.", count);

    /// <summary>
    /// What would go out again if this library stopped keeping rights: every entry and file that is held back from somebody now, or will be when a permission
    /// ends, and every entry whose earlier versions are held back.
    /// </summary>
    private static async Task<int> HeldBackAsync(SqlConnection connection, Guid id, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            SELECT (SELECT COUNT(*) FROM app.library_entry e LEFT JOIN app.library_reach r ON r.entry_id = e.id
                     WHERE e.library_id = @id
                       AND ((e.deleted_at IS NULL AND ({EntryReach("e.")} < CASE WHEN e.kind = N'{RecordKind}' THEN 1 ELSE 4 END OR r.until_at IS NOT NULL))
                            OR (EXISTS (SELECT 1 FROM app.library_entry_version v WHERE v.entry_id = e.id) AND {OldWordsHeld("e.id")})))
                 + (SELECT COUNT(*) FROM app.library_file f LEFT JOIN app.library_reach r ON r.file_id = f.id WHERE f.library_id = @id AND ({FileReach("f.id")} < 4 OR r.until_at IS NOT NULL));
            """, connection) { CommandTimeout = SaveTimeout };
        cmd.Parameters.AddWithValue("@id", id);
        cmd.Parameters.AddWithValue("@gNow", DateTimeOffset.UtcNow);
        return (int)(await cmd.ExecuteScalarAsync(ct))!;
    }

    /* -- Switched on and off, and what that means --------------------------------------------------------------- */

    private static void MapRights(WebApplication app)
    {
        app.MapGet("/workspace/library/{id:guid}/rights", RightsOfAsync);
        app.MapPost("/workspace/library/{id:guid}/rights", KeepRightsAsync);
    }

    /// <summary>
    /// What the service knows of the rights in a library, for whoever may write there: whether it keeps them, who reads it now, and for each whole text and
    /// each file how far it goes. From this the page shows what switching it on would take from whom, before it does.
    /// </summary>
    private static async Task RightsOfAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var library = await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write);
        if (library is null) return;
        if (!await Schema.RightsAsync(connection, ctx.RequestAborted)) { await ctx.Response.WriteAsJsonAsync(new { known = false }); return; }
        var ct = ctx.RequestAborted;
        var guard = await GuardAsync(connection, null, id, ct);
        var things = new List<object>();
        await using (var cmd = new SqlCommand($"""
            SELECT e.id, CAST(NULL AS uniqueidentifier), e.kind, r.reach, r.until_at, r.assistant, {EntryReach("e.")}
            FROM app.library_entry e LEFT JOIN app.library_reach r ON r.entry_id = e.id
            WHERE e.library_id = @id AND e.deleted_at IS NULL AND (e.kind IN ({FullList}) OR r.seq IS NOT NULL)
            UNION ALL
            SELECT CAST(NULL AS uniqueidentifier), f.id, N'', r.reach, r.until_at, r.assistant, {FileReach("f.id")}
            FROM app.library_file f LEFT JOIN app.library_reach r ON r.file_id = f.id WHERE f.library_id = @id;
            """, connection) { CommandTimeout = SaveTimeout })
        {
            cmd.Parameters.AddWithValue("@id", id);
            cmd.Parameters.AddWithValue("@gNow", DateTimeOffset.UtcNow);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                things.Add(new
                {
                    entryId = reader.IsDBNull(0) ? null : Ids.ToText(reader.GetGuid(0)),
                    fileId = reader.IsDBNull(1) ? null : Ids.ToText(reader.GetGuid(1)),
                    kind = reader.GetString(2),
                    /* What was said (null: nothing), and how far it goes today. */
                    said = reader.IsDBNull(3) ? (int?)null : reader.GetByte(3),
                    until = reader.IsDBNull(4) ? (DateTimeOffset?)null : reader.GetDateTimeOffset(4),
                    assistant = reader.IsDBNull(5) ? (bool?)null : reader.GetBoolean(5),
                    reach = reader.GetInt32(6)
                });
        }
        await ctx.Response.WriteAsJsonAsync(new
        {
            known = true,
            keeps = guard is (true, _),
            changedAt = guard?.Changed,
            /* What would go out again if it were switched off; in a public group it cannot be while there is anything. */
            back = guard is (true, _) ? await HeldBackAsync(connection, id, ct) : 0,
            open = await AreaIsPublicAsync(connection, library.Value.AreaId, ct),
            may = MayKeepRights(await KindOfLibraryAsync(connection, id, ct)),
            leads = await Area.MayAsync(connection, who.Value.AccountId, library.Value.AreaId, Capability.Admin, ct),
            readers = await ReadersAsync(connection, id, library.Value.AreaId, ct),
            things
        });
    }

    /// <summary>Which readers the library has at all: without a class there is nothing to say about a class.</summary>
    private sealed record WhoReads(bool Members, bool Classes, bool Links, bool Everybody)
    {
        /// <summary>For the sentence before the guard is switched off: exactly who will read again.</summary>
        internal string Named => string.Join(", ", new[] { (Members, "członkowie grupy"), (Classes, "uczniowie i inne miejsca"), (Links, "każdy, kto ma link"), (Everybody, "każdy, bez konta") }.Where(x => x.Item1).Select(x => x.Item2)) is { Length: > 0 } some ? some : "na razie nikt poza piszącymi, a potem każdy, kto dołączy";
    }
    private static async Task<WhoReads> ReadersAsync(SqlConnection connection, Guid id, Guid areaId, CancellationToken ct)
    {
        var roles = new List<Guid>();
        await using (var cmd = new SqlCommand("""
            SELECT c.subject_role_id FROM app.certificate c
            WHERE c.scope_kind = N'area' AND c.scope_id = @area AND c.revoked_at IS NULL AND c.expires_at > @now
            GROUP BY c.subject_role_id HAVING MAX(CASE WHEN c.capability IN (N'write', N'admin') THEN 1 ELSE 0 END) = 0;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@area", areaId);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) roles.Add(reader.GetGuid(0));
        }
        var learn = roles.Count == 0 ? [] : await PupilsAndLinksAsync(connection, roles, ct);
        await using var count = new SqlCommand("""
            SELECT CAST(CASE WHEN EXISTS (SELECT 1 FROM app.access_grant WHERE area_id = @area) OR EXISTS (SELECT 1 FROM app.access_role_area WHERE area_id = @area) THEN 1 ELSE 0 END AS bit),
                   CAST(CASE WHEN EXISTS (SELECT 1 FROM app.invitation i JOIN app.certificate c ON c.subject_role_id = i.role_id
                                           WHERE i.purpose = N'area-link' AND c.scope_kind = N'area' AND c.scope_id = @area AND c.revoked_at IS NULL AND c.expires_at > @now) THEN 1 ELSE 0 END AS bit);
            """, connection);
        count.Parameters.AddWithValue("@area", areaId);
        count.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        bool seats, links;
        await using (var reader = await count.ExecuteReaderAsync(ct)) { await reader.ReadAsync(ct); (seats, links) = (reader.GetBoolean(0), reader.GetBoolean(1)); }
        return new WhoReads(roles.Any(r => !learn.Contains(r)), seats || learn.Count > 0, links, await PublicLibraryAsync(connection, id, areaId, ct));
    }

    /// <summary><c>Seen</c>: how many things the person was told would go out again; it has to be the number of now.</summary>
    public sealed record KeepRightsRequest(bool Keeps, int? Seen = null);

    /// <summary>
    /// THIS LIBRARY KEEPS RIGHTS, or no longer. Only whoever leads the group. On is the safe direction and needs no question. Off gives back what was
    /// withheld. In a public group that would be everybody at once, so there it is refused while there is anything. In a closed one only with the number of
    /// things that would go out again and the names of those who will read them, so nobody does it without having read it. What nobody said anything about
    /// keeps "only the writers" as a mark: opened later to everybody, the group asks for each of them.
    /// </summary>
    private static async Task KeepRightsAsync(HttpContext ctx, Db db, Guid id, KeepRightsRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var library = await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write);
        if (library is null) return;
        if (!await Area.MayAsync(connection, who.Value.AccountId, library.Value.AreaId, Capability.Admin, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "To włącza i wyłącza tylko ten, kto prowadzi grupę.");
            return;
        }
        if (!await Schema.RightsAsync(connection, ctx.RequestAborted)) { await FailNoRights(ctx); return; }
        if (!MayKeepRights(await KindOfLibraryAsync(connection, id, ctx.RequestAborted)))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Praw pilnuje biblioteka albo liturgia — inne zbiory nie trzymają cudzych tekstów.");
            return;
        }
        var was = await KeepsRightsAsync(connection, null, id, ctx.RequestAborted);
        if (was && !body.Keeps && await HeldBackAsync(connection, id, ctx.RequestAborted) is var wide && wide > 0)
        {
            var open = await AreaIsPublicAsync(connection, library.Value.AreaId, ctx.RequestAborted);
            if (open || body.Seen != wide)
            {
                var readers = await ReadersAsync(connection, id, library.Value.AreaId, ctx.RequestAborted);
                ctx.Response.StatusCode = StatusCodes.Status409Conflict;
                await ctx.Response.WriteAsJsonAsync(new
                {
                    error = open
                        ? $"Tego nie można teraz wyłączyć: grupa jest publiczna i {wide} tekstów, plików i wcześniejszych wersji zobaczyłby od razu każdy. Najpierw zamknij grupę albo otwórz je po kolei."
                        : $"Po wyłączeniu {wide} tekstów, plików i wcześniejszych wersji będą mogli czytać: {readers.Named}.",
                    verdict = open ? "public" : "widens", count = wide, readers
                });
                return;
            }
        }
        if (was != body.Keeps)
        {
            await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);
            await using var set = new SqlCommand($"""
                UPDATE app.library_guard WITH (UPDLOCK, HOLDLOCK) SET keeps = @keeps, changed_at = @now WHERE library_id = @id;
                IF @@ROWCOUNT = 0 INSERT INTO app.library_guard (library_id, keeps, changed_at) VALUES (@id, @keeps, @now);
                IF @keeps = 0
                BEGIN
                    UPDATE r SET reach = 0, changed_at = @now FROM app.library_reach r JOIN app.library_entry e ON e.id = r.entry_id WHERE e.library_id = @id AND e.kind IN ({FullList}) AND r.reach IS NULL;
                    UPDATE r SET reach = 0, changed_at = @now FROM app.library_reach r JOIN app.library_file f ON f.id = r.file_id WHERE f.library_id = @id AND r.reach IS NULL;
                    INSERT INTO app.library_reach (entry_id, reach, widest, changed_at)
                    SELECT e.id, 0, 0, @now FROM app.library_entry e WHERE e.library_id = @id AND e.kind IN ({FullList}) AND NOT EXISTS (SELECT 1 FROM app.library_reach r WHERE r.entry_id = e.id);
                    INSERT INTO app.library_reach (file_id, reach, widest, changed_at)
                    SELECT f.id, 0, 0, @now FROM app.library_file f WHERE f.library_id = @id AND NOT EXISTS (SELECT 1 FROM app.library_reach r WHERE r.file_id = f.id);
                END;
                """, connection, tx) { CommandTimeout = SaveTimeout };
            set.Parameters.AddWithValue("@id", id);
            set.Parameters.AddWithValue("@keeps", body.Keeps);
            set.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            await set.ExecuteNonQueryAsync(ctx.RequestAborted);
            await tx.CommitAsync(ctx.RequestAborted);
        }
        await ctx.Response.WriteAsJsonAsync(new { keeps = body.Keeps });
    }

    /* -- The connector ------------------------------------------------------------------------------------------------- */

    /// <summary>What an assistant may read of the libraries that keep rights: which entries somebody opened to it, and which somebody closed.</summary>
    internal sealed record AssistantReads(HashSet<Guid> Open, HashSet<Guid> Closed)
    {
        /// <summary>An entry of the copy. Its kind counts when nobody said anything.</summary>
        internal bool Entry(string id, string kind) => Guid.TryParse(id, out var one) && !Closed.Contains(one) && (Open.Contains(one) || !IsClosedKind(kind));
        /// <summary>The words of a work: only when somebody said so.</summary>
        internal bool Text(string id) => Guid.TryParse(id, out var one) && Open.Contains(one) && !Closed.Contains(one);
    }

    /// <summary>For the libraries among these that keep rights; the others are not in the answer, and nothing changes for them.</summary>
    internal static async Task<Dictionary<Guid, AssistantReads>> AssistantReadsAsync(SqlConnection connection, IReadOnlyList<Guid> libraries, CancellationToken ct)
    {
        var out_ = new Dictionary<Guid, AssistantReads>();
        if (libraries.Count == 0 || !await Schema.RightsAsync(connection, ct)) return out_;
        await using var cmd = new SqlCommand($"""
            SELECT g.library_id FROM app.library_guard g WHERE g.keeps = 1 AND g.library_id IN ({Names(libraries, "l")});
            SELECT e.library_id, e.id, CAST(CASE WHEN r.until_at <= @now THEN 0 ELSE r.assistant END AS bit)
              FROM app.library_reach r JOIN app.library_entry e ON e.id = r.entry_id JOIN app.library_guard g ON g.library_id = e.library_id AND g.keeps = 1
             WHERE r.assistant IS NOT NULL AND e.library_id IN ({Names(libraries, "l")});
            """, connection) { CommandTimeout = SaveTimeout };
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        Bind(cmd, libraries, "l");
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) out_[reader.GetGuid(0)] = new AssistantReads([], []);
        await reader.NextResultAsync(ct);
        while (await reader.ReadAsync(ct)) (reader.GetBoolean(2) ? out_[reader.GetGuid(0)].Open : out_[reader.GetGuid(0)].Closed).Add(reader.GetGuid(1));
        return out_;
    }
}
