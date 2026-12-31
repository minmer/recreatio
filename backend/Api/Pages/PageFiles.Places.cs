using System.Collections.Concurrent;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// WHERE A FILE STANDS (0170, block "files of a group": <c>app.page_file_place</c>) — two things the pages themselves do not tell the service.
///
/// <para>
/// <b>On a sealed page</b> the service reads nothing. The browser that saves it knows the content, and says for each kind of place (the parts,
/// the look, the map, the subject, the menu) which files of this page stand there (<see cref="PageFileNames"/>). Those lines count like the texts of
/// an open page (<see cref="Texts"/>), so there is one rule for both. A page that has not told all five kinds — saved before, or by an older
/// app — is judged as a whole, as before.
/// </para>
///
/// <para>
/// <b>The last place was a part for one group.</b> Taken out of that part, a file stands nowhere, and what stands nowhere is given to whoever
/// knows its address. This one stays with the group, and with whoever may change the page, until it gets a new place
/// (<see cref="StandingAsync"/>, <see cref="RememberAsync"/>: around everything that changes what a page shows).
/// </para>
/// </summary>
internal static partial class PageFiles
{
    internal const string InParts = "parts", InLook = "look", InLogic = "logic", InSubject = "subject", InMenu = "menu";
    private const string Gone = "gone";

    /// <summary>More than any page shows (<see cref="Page.MaxParts"/>); said more, nothing counts as told.</summary>
    private const int MostNames = 5000;

    /* -- Has the step run? ------------------------------------------------------------------------------------------ */

    private static volatile bool placesReady;
    private static long placesCheckedAt;

    /// <summary>Is there <c>app.page_file_place</c>? A yes holds for good, a no for half a minute (as <see cref="PageImage.SealedReadyAsync"/>).</summary>
    internal static async Task<bool> PlacesReadyAsync(SqlConnection connection, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (placesReady) return true;
        var now = Environment.TickCount64;
        var last = Interlocked.Read(ref placesCheckedAt);
        if (last != 0 && now - last < 30_000) return false;
        await using var cmd = new SqlCommand("SELECT CASE WHEN OBJECT_ID(N'app.page_file_place', N'U') IS NULL THEN 0 ELSE 1 END;", connection, tx);
        var there = (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
        Interlocked.Exchange(ref placesCheckedAt, now);
        if (there) placesReady = true;
        return there;
    }

    /// <summary>SQL: the service cannot tell what this page shows — it is sealed and has not told all of it, or only its files are left (0169). <paramref name="s"/>: the line of <c>app.slug</c>.</summary>
    private static string Untold(string s) =>
        $"({PageBin.IsKept($"{s}.path")} OR ({s}.page_seal IS NOT NULL{(placesReady ? $" AND (SELECT COUNT(*) FROM app.page_file_place k WHERE k.slug_id = {s}.id AND k.file_id IS NULL) < 5" : "")}))";

    /// <summary>SQL for <see cref="Texts"/>: what a sealed page told, line by line, as if it stood there readable.</summary>
    private static readonly string ToldSql = $"""
            UNION ALL SELECT n.slug_id, N'page-image:' + LOWER(CONVERT(nvarchar(36), n.file_id)), p.audience_area_id, CASE WHEN {Takedowns.PartBlocked("p")} THEN 1 ELSE 0 END, p.id
              FROM app.page_file_place n JOIN app.slug z ON z.id = n.slug_id AND z.page_seal IS NOT NULL
              LEFT JOIN app.slug_part p ON p.id = n.part_id AND p.slug_id = n.slug_id
             WHERE n.place <> N'gone' AND n.file_id IS NOT NULL AND (n.part_id IS NULL OR p.id IS NOT NULL)
        """;

    /* -- A sealed page tells ------------------------------------------------------------------------------------------ */

    /// <summary>
    /// Write down what the browser said with this save. <paramref name="place"/>: what was saved (<c>null</c>: everything, the page was sealed) —
    /// told or not, the older lines of it go, for they speak of what is no more. Of the other kinds the first word counts: they come along so
    /// that a page that was sealed before knows all five after one save. Only files of the page itself. On an open page: nothing is kept.
    /// </summary>
    internal static async Task ToldAsync(SqlConnection connection, SqlTransaction tx, Guid page, string? place, PageFileNames? names, CancellationToken ct)
    {
        if (!await PlacesReadyAsync(connection, ct, tx)) return;
        await using (var cmd = new SqlCommand("""
            DECLARE @sealed bit = CASE WHEN EXISTS (SELECT 1 FROM app.slug WHERE id = @page AND page_seal IS NOT NULL) THEN 1 ELSE 0 END;
            DELETE FROM app.page_file_place WHERE slug_id = @page AND place <> N'gone' AND (@sealed = 0 OR @place IS NULL OR place = @place);
            SELECT @sealed;
            """, connection, tx))
        {
            cmd.Parameters.AddWithValue("@page", page);
            cmd.Parameters.Add("@place", System.Data.SqlDbType.NVarChar, 8).Value = (object?)place ?? DBNull.Value;
            if (!(bool)(await cmd.ExecuteScalarAsync(ct))! || names is null) return;
        }

        var told = new List<(string Place, List<(Guid? Part, string File)> Files)>();
        if (names.Parts is { } parts)
            told.Add((InParts, parts.SelectMany((one) => Guid.TryParse(one.Key, out var part) ? one.Value.Select((file) => ((Guid?)part, file)) : []).ToList()));
        foreach (var (kind, files) in new[] { (InLook, names.Look), (InLogic, names.Logic), (InSubject, names.Subject), (InMenu, names.Menu) })
            if (files is not null) told.Add((kind, files.Select((file) => ((Guid?)null, file)).ToList()));
        if (told.Sum((one) => one.Files.Count) > MostNames) return;

        foreach (var (kind, files) in told)
        {
            await using (var first = new SqlCommand("""
                INSERT INTO app.page_file_place (slug_id, place, noted_at)
                SELECT @page, @place, @now WHERE NOT EXISTS (SELECT 1 FROM app.page_file_place WHERE slug_id = @page AND place = @place AND file_id IS NULL);
                """, connection, tx))
            {
                first.Parameters.AddWithValue("@page", page);
                first.Parameters.AddWithValue("@place", kind);
                first.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
                if (await first.ExecuteNonQueryAsync(ct) == 0) continue;
            }
            foreach (var some in files.Select((one) => (one.Part, File: Guid.TryParse(one.File, out var id) ? id : Guid.Empty)).Where((one) => one.File != Guid.Empty).Distinct().Chunk(500))
            {
                await using var cmd = new SqlCommand($"""
                    INSERT INTO app.page_file_place (slug_id, place, part_id, file_id, noted_at)
                    SELECT @page, @place, v.part, i.id, @now
                    FROM (VALUES {string.Join(", ", some.Select((_, i) => $"(@p{i}, @f{i})"))}) v (part, file_id) JOIN app.page_image i ON i.id = v.file_id AND i.slug_id = @page;
                    """, connection, tx);
                cmd.Parameters.AddWithValue("@page", page);
                cmd.Parameters.AddWithValue("@place", kind);
                cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
                for (var i = 0; i < some.Length; i++)
                {
                    cmd.Parameters.Add($"@p{i}", System.Data.SqlDbType.UniqueIdentifier).Value = (object?)some[i].Part ?? DBNull.Value;
                    cmd.Parameters.AddWithValue($"@f{i}", some[i].File);
                }
                await cmd.ExecuteNonQueryAsync(ct);
            }
        }
    }

    /* -- The last place ---------------------------------------------------------------------------------------------------- */

    /// <summary>The files some pages name: for everybody the page opens for, and in parts for a group.</summary>
    internal sealed record Standing(IReadOnlyCollection<Guid> Pages, HashSet<Guid> ForAll, Dictionary<Guid, HashSet<(Guid Page, Guid Area)>> InGroups)
    {
        public bool Names(Guid file) => ForAll.Contains(file) || InGroups.ContainsKey(file);
    }

    /// <summary>What these pages name now, asked before they are changed; <c>null</c>: nothing to remember (0170 has not run, or no page).</summary>
    internal static async Task<Standing?> StandingAsync(SqlConnection connection, SqlTransaction tx, IReadOnlyCollection<Guid> pages, CancellationToken ct)
    {
        if (pages.Count == 0 || !await PlacesReadyAsync(connection, ct, tx)) return null;
        var standing = new Standing(pages, [], []);
        foreach (var some in pages.Chunk(500))
        {
            await using var cmd = new SqlCommand(Texts($"x.slug_id IN ({string.Join(", ", some.Select((_, i) => $"@s{i}"))}) AND x.t LIKE N'%page-image_%'") + ";", connection, tx);
            for (var i = 0; i < some.Length; i++) cmd.Parameters.AddWithValue($"@s{i}", some[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct))
                foreach (var file in LinkedIn(reader.GetString(1)))
                {
                    if (reader.IsDBNull(2)) { standing.ForAll.Add(file); continue; }
                    if (!standing.InGroups.TryGetValue(file, out var at)) standing.InGroups[file] = at = [];
                    at.Add((reader.GetGuid(0), reader.GetGuid(2)));
                }
        }
        return standing;
    }

    /// <summary>The same for the pages on which a module stands.</summary>
    internal static async Task<Standing?> StandingOfModuleAsync(SqlConnection connection, SqlTransaction tx, Guid module, CancellationToken ct)
    {
        if (!await PlacesReadyAsync(connection, ct, tx)) return null;
        var pages = new List<Guid>();
        await using (var cmd = new SqlCommand("SELECT DISTINCT slug_id FROM app.slug_part WHERE module_id = @module;", connection, tx))
        {
            cmd.Parameters.AddWithValue("@module", module);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) pages.Add(reader.GetGuid(0));
        }
        return await StandingAsync(connection, tx, pages, ct);
    }

    /// <summary>
    /// After the change, in the same transaction: a file these pages no longer name, and that only parts for groups named, is remembered for
    /// these groups. One that has a new place, or whose last place was for everybody, is remembered no more. If a page can no longer be read
    /// (sealed, and an older app saved it), nothing is concluded from it.
    /// </summary>
    internal static async Task RememberAsync(SqlConnection connection, SqlTransaction tx, Standing? was, CancellationToken ct)
    {
        if (was is null || await StandingAsync(connection, tx, was.Pages, ct) is not { } now) return;
        foreach (var some in was.Pages.Chunk(500))
        {
            await using var cmd = new SqlCommand($"SELECT TOP 1 1 FROM app.slug s WHERE s.page_seal IS NOT NULL AND {Untold("s")} AND s.id IN ({string.Join(", ", some.Select((_, i) => $"@s{i}"))});", connection, tx);
            for (var i = 0; i < some.Length; i++) cmd.Parameters.AddWithValue($"@s{i}", some[i]);
            if (await cmd.ExecuteScalarAsync(ct) is not null) return;
        }

        var placed = now.ForAll.Union(now.InGroups.Keys).Where((one) => !was.Names(one)).ToList();
        var removed = was.ForAll.Union(was.InGroups.Keys).Where((one) => !now.Names(one)).ToList();
        foreach (var some in placed.Concat(removed).Chunk(1000))
        {
            await using var cmd = new SqlCommand($"DELETE FROM app.page_file_place WHERE place = N'{Gone}' AND file_id IN ({string.Join(", ", some.Select((_, i) => $"@f{i}"))});", connection, tx);
            for (var i = 0; i < some.Length; i++) cmd.Parameters.AddWithValue($"@f{i}", some[i]);
            await cmd.ExecuteNonQueryAsync(ct);
        }
        foreach (var some in removed.Where((one) => !was.ForAll.Contains(one)).SelectMany((one) => was.InGroups[one].Select((at) => (File: one, at.Page, at.Area))).Chunk(500))
        {
            await using var cmd = new SqlCommand($"""
                INSERT INTO app.page_file_place (slug_id, place, area_id, file_id, noted_at)
                SELECT v.page, N'{Gone}', v.area, i.id, @now
                FROM (VALUES {string.Join(", ", some.Select((_, i) => $"(@p{i}, @a{i}, @f{i})"))}) v (page, area, file_id) JOIN app.page_image i ON i.id = v.file_id;
                """, connection, tx);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            for (var i = 0; i < some.Length; i++)
            {
                cmd.Parameters.AddWithValue($"@p{i}", some[i].Page);
                cmd.Parameters.AddWithValue($"@a{i}", some[i].Area);
                cmd.Parameters.AddWithValue($"@f{i}", some[i].File);
            }
            await cmd.ExecuteNonQueryAsync(ct);
        }
    }

    /// <summary>When pages go: what a page told that is sealed no more, or is no more, goes. Where a file stood last stays, for the file may live on elsewhere.</summary>
    internal static async Task TidyAsync(SqlConnection connection, SqlTransaction tx, CancellationToken ct)
    {
        if (!await PlacesReadyAsync(connection, ct, tx)) return;
        await using var cmd = new SqlCommand("""
            DELETE n FROM app.page_file_place n WHERE n.place <> N'gone' AND NOT EXISTS (SELECT 1 FROM app.slug s WHERE s.id = n.slug_id AND s.page_seal IS NOT NULL);
            """, connection, tx);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    /* -- The simple questions about a reader, each remembered for half a minute ---------------------------------------------- */

    private static readonly ConcurrentDictionary<(Guid Asked, Reader), Answer<Guid?>> PageOpen = new();
    private static readonly ConcurrentDictionary<(Guid Area, Reader), Answer<bool>> Reading = new();
    private static readonly ConcurrentDictionary<(Guid Page, Guid Account), Answer<bool>> Changing = new();
    private static readonly ConcurrentDictionary<Guid, Answer<Guid>> PageOfPart = new();

    private static bool Known<TKey, T>(ConcurrentDictionary<TKey, Answer<T>> store, TKey key, out T said) where TKey : notnull
    {
        var known = store.TryGetValue(key, out var one) && one.Until > Environment.TickCount64;
        said = one.Said;
        return known;
    }

    /// <summary>Does the page open for this reader under this address? The page where the content lies, or <c>null</c>.</summary>
    private static async Task<Guid?> PageOpensAsync(SqlConnection connection, Guid asked, Reader reader, CancellationToken ct)
    {
        if (Known(PageOpen, (asked, reader), out var known)) return known;
        var (until, since) = (Later, Volatile.Read(ref round));
        var page = await Page.OpensAsync(connection, asked, reader, ct);
        Keep(PageOpen, (asked, reader), page, until, since);
        return page;
    }

    private static async Task<bool> ReadsAsync(SqlConnection connection, Guid area, Reader reader, CancellationToken ct)
    {
        if (Known(Reading, (area, reader), out var known)) return known;
        var (until, since) = (Later, Volatile.Read(ref round));
        var reads = await Page.ReadsAreaAsync(connection, area, reader, ct);
        Keep(Reading, (area, reader), reads, until, since);
        return reads;
    }

    /// <summary>May this account change the page? Then it sees its files also before they are shown to anybody.</summary>
    private static async Task<bool> ChangesAsync(SqlConnection connection, Guid page, Guid account, CancellationToken ct)
    {
        return (await ChangesSomeAsync(connection, [page], account, ct)).Contains(page);
    }

    /// <summary>The same two questions for many areas and pages at a time: two commands each, however many there are.</summary>
    private static async Task<HashSet<Guid>> ReadsSomeAsync(SqlConnection connection, IEnumerable<Guid> areas, Guid account, CancellationToken ct)
    {
        var (found, open, me) = (new HashSet<Guid>(), new List<Guid>(), new Reader(ReaderKind.Account, account));
        foreach (var area in areas.Distinct())
            if (!Known(Reading, (area, me), out var reads)) open.Add(area);
            else if (reads) found.Add(area);
        if (open.Count == 0) return found;
        var (until, since) = (Later, Volatile.Read(ref round));
        var held = await Area.ReadAmongAsync(connection, account, open, ct);
        foreach (var area in open) Keep(Reading, (area, me), held.Contains(area), until, since);
        found.UnionWith(held);
        return found;
    }

    private static async Task<HashSet<Guid>> ChangesSomeAsync(SqlConnection connection, IEnumerable<Guid> pages, Guid account, CancellationToken ct)
    {
        var (found, open) = (new HashSet<Guid>(), new List<Guid>());
        foreach (var page in pages.Distinct())
            if (!Known(Changing, (page, account), out var may)) open.Add(page);
            else if (may) found.Add(page);
        if (open.Count == 0) return found;
        var (until, since) = (Later, Volatile.Read(ref round));
        var led = await Access.LedAmongAsync(connection, account, open, ct);
        foreach (var page in open) Keep(Changing, (page, account), led.Contains(page), until, since);
        found.UnionWith(led);
        return found;
    }

    private static async Task<Guid?> PageOfPartAsync(SqlConnection connection, Guid part, CancellationToken ct)
    {
        if (Known(PageOfPart, part, out var known)) return known;
        var (until, since) = (Later, Volatile.Read(ref round));
        await using var cmd = new SqlCommand("SELECT slug_id FROM app.slug_part WHERE id = @part;", connection);
        cmd.Parameters.AddWithValue("@part", part);
        if (await cmd.ExecuteScalarAsync(ct) is not Guid page) return null;
        Keep(PageOfPart, part, page, until, since);
        return page;
    }
}

/// <summary>What the browser says about a sealed page: for each kind of place the ids of the files there, for the parts by the part. A kind that is missing was not told.</summary>
public sealed record PageFileNames(
    Dictionary<string, List<string>>? Parts = null, List<string>? Look = null, List<string>? Logic = null, List<string>? Subject = null, List<string>? Menu = null);
