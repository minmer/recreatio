using System.Text.Json;
using System.Text.Json.Nodes;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// What has been in the bin for <see cref="Days"/> days goes for good, once a day (<see cref="ReportSweep"/>).
///
/// <para>
/// One page after the other, each in a transaction of its own that asks first whether the page still lies there: one that was brought back
/// meanwhile is not touched, and what failed is tried again the next day. With the page go its texts, its menu, its files, who may open it
/// and other addresses that lead to it; then its address is free.
/// </para>
///
/// <para>
/// <b>What belongs to somebody else stays.</b> Forms with their answers stay with their group and are closed, because nobody can reach them
/// any more. Modules of a group stay with the group. A page that shows the menu of this one gets a copy. A file goes to a page of the same
/// leader that shows it; is it only a module or a card that does, it stays under a line without address (<see cref="Kept"/>). A page of
/// somebody else inherits nothing. Whoever answers for the pages below through this page goes on answering for them.
/// </para>
///
/// <para>
/// <b>Reported or blocked</b> (0130): the page waits in the bin until that is decided, and what is blocked stays blocked.
/// </para>
/// </summary>
public static partial class PageBin
{
    /// <summary>So many pages in one round: the next round takes the rest.</summary>
    private const int PerRound = 200;

    /// <summary>So many lines with kept files in one look over all texts.</summary>
    private const int PerLook = 1000;

    /// <summary>
    /// SQL: its time is over, by the clock of the service (<c>@before</c>) and by the one of the database, and nothing about it waits for a
    /// decision: no open report on the page, a part or a file of it, and no block. A page deleted after a report keeps its address (0130), here as well.
    /// </summary>
    private const string Due = """
        s.deleted_at IS NOT NULL AND s.deleted_at <= @before AND s.deleted_at <= DATEADD(day, -30, SYSDATETIMEOFFSET())
          AND NOT EXISTS (SELECT 1 FROM (SELECT item_kind, item_id FROM app.takedown WHERE state = N'blocked' OR item_kind = N'page'
                                         UNION ALL SELECT item_kind, item_id FROM app.report WHERE state IN (N'received', N'blocked', N'objected')) w
                           WHERE (w.item_kind = N'page' AND w.item_id = s.id)
                              OR (w.item_kind = N'part' AND EXISTS (SELECT 1 FROM app.slug_part wp WHERE wp.slug_id = s.id AND (wp.id = w.item_id OR wp.module_id = w.item_id)))
                              OR (w.item_kind = N'file' AND EXISTS (SELECT 1 FROM app.page_image wi WHERE wi.slug_id = s.id AND wi.id = w.item_id)))
        """;

    /// <summary>All pages whose time is over. Returns how many went.</summary>
    internal static async Task<int> PurgeAsync(SqlConnection connection, IConfiguration config, DateTimeOffset now, ILogger? log, CancellationToken ct)
    {
        if (!await ReadyAsync(connection, ct)) return 0;
        var due = new List<Guid>();
        await using (var cmd = new SqlCommand($"SELECT TOP {PerRound} s.id FROM app.slug s WHERE {Due} AND NOT {IsKept("s.path")} ORDER BY s.deleted_at, s.id;", connection))
        {
            cmd.Parameters.AddWithValue("@before", now.AddDays(-Days));
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) due.Add(reader.GetGuid(0));
        }
        due.AddRange(await KeptDueAsync(connection, now, ct));

        var gone = 0;
        foreach (var id in due)
        {
            try
            {
                if (await PurgeOneAsync(connection, config, id, now, ct, log)) gone++;
            }
            catch (Exception e) when (!ct.IsCancellationRequested)
            {
                /* One page never stops the others, whatever is wrong with it. */
                log?.LogWarning(e, "Page {Page} in the bin could not be removed; tried again tomorrow.", id);
                if (connection.State != System.Data.ConnectionState.Open)
                {
                    await connection.CloseAsync();
                    await connection.OpenAsync(ct);
                }
            }
        }
        if (gone > 0) PageFiles.Forget();
        return gone;
    }

    /// <summary>
    /// The lines that hold kept files (<see cref="Kept"/>) and have something to give up: a file that nothing shows any more, or that a page
    /// can take. All of them are looked at every day, many with one look; what has nothing to give up is not touched.
    /// </summary>
    private static async Task<List<Guid>> KeptDueAsync(SqlConnection connection, DateTimeOffset now, CancellationToken ct)
    {
        var lines = new List<(Guid Id, int Files)>();
        await using (var cmd = new SqlCommand($"""
            SELECT s.id, (SELECT COUNT(*) FROM app.page_image i WHERE i.slug_id = s.id) FROM app.slug s
            WHERE {IsKept("s.path")} AND {Due} ORDER BY s.deleted_at, s.id;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@before", now.AddDays(-Days));
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) lines.Add((reader.GetGuid(0), reader.GetInt32(1)));
        }

        var due = new List<Guid>();
        foreach (var some in lines.Chunk(PerLook))
        {
            var fates = await PageFiles.FatesAsync(connection, [.. some.Select((one) => one.Id)], ct);
            due.AddRange(some.Where((one) => one.Files == 0 || fates[one.Id].Kept.Count < one.Files).Select((one) => one.Id));
        }
        return due;
    }

    /// <summary>Who gets a file that something else shows is asked before the transaction: it is a question about rights.</summary>
    internal static async Task<bool> PurgeOneAsync(SqlConnection connection, IConfiguration config, Guid id, DateTimeOffset now, CancellationToken ct, ILogger? log = null) =>
        await PurgeWithAsync(connection, config, id, (await PageFiles.FatesAsync(connection, [id], ct))[id], now, ct, log);

    internal static async Task<bool> PurgeWithAsync(
        SqlConnection connection, IConfiguration config, Guid id, PageFiles.Fate fate, DateTimeOffset now, CancellationToken ct, ILogger? log = null)
    {
        bool wasKept, stays;

        var files = new List<Guid>();
        await using (var tx = (SqlTransaction)await connection.BeginTransactionAsync(ct))
        {
            string path;
            await using (var still = new SqlCommand($"""
                SELECT s.path FROM app.slug s WITH (UPDLOCK, HOLDLOCK)
                WHERE s.id = @id AND {Due} AND s.host IS NULL AND s.alias_of IS NULL
                  AND NOT EXISTS (SELECT 1 FROM app.slug a WHERE a.alias_of = s.path AND a.host IS NOT NULL);
                """, connection, tx))
            {
                still.Parameters.AddWithValue("@id", id);
                still.Parameters.AddWithValue("@before", now.AddDays(-Days));
                if (await still.ExecuteScalarAsync(ct) is not string found) { await tx.RollbackAsync(ct); return false; }
                path = found;
            }
            wasKept = path.StartsWith(Kept, StringComparison.Ordinal);

            foreach (var (file, page) in fate.Heirs)
            {
                await using var hand = new SqlCommand("""
                    UPDATE app.page_image SET slug_id = @to WHERE id = @file AND slug_id = @id AND EXISTS (SELECT 1 FROM app.slug t WHERE t.id = @to);
                    """, connection, tx);
                hand.Parameters.AddWithValue("@to", page);
                hand.Parameters.AddWithValue("@file", file);
                hand.Parameters.AddWithValue("@id", id);
                if (await hand.ExecuteNonQueryAsync(ct) == 1) continue;

                /* The page that should take it, or the file itself, went at this moment: nothing of this page is removed before that is asked anew. */
                await tx.RollbackAsync(ct);
                log?.LogWarning("Page {Page} in the bin was not removed: file {File} could not be handed over; tried again tomorrow.", id, file);
                return false;
            }

            /* A file of another page whose last place was a part for a group here stays with this group (0170). */
            var stood = await PageFiles.StandingAsync(connection, tx, [id], ct);
            if (!wasKept) await MenusLetGoAsync(connection, tx, id, path, now, ct);

            await using (var cmd = new SqlCommand($"""
                DECLARE @gone TABLE (id uniqueidentifier NOT NULL PRIMARY KEY);
                INSERT INTO @gone SELECT id FROM app.slug WHERE id = @id OR alias_of = @path;

                /* Files that a module or a card still shows: they stay, and with them who led the page and for whom it was. */
                DECLARE @keep TABLE (id uniqueidentifier NOT NULL PRIMARY KEY);
                INSERT INTO @keep SELECT i.id FROM app.page_image i WHERE i.slug_id = @id AND i.id IN ({(fate.Kept.Count == 0 ? "NULL" : string.Join(", ", fate.Kept.Select((one) => $"'{one:D}'")))});
                DECLARE @stays bit = CASE WHEN EXISTS (SELECT 1 FROM @keep) THEN 1 ELSE 0 END;
                DECLARE @leader uniqueidentifier = (SELECT TOP 1 u.claimed_by_role_id FROM app.slug u
                                                     WHERE u.claimed_by_role_id IS NOT NULL AND (u.path = @path OR LEFT(@path, LEN(u.path) + 1) = u.path + N'/')
                                                     ORDER BY LEN(u.path) DESC);

                /* Whoever answers for the pages below answered through this one: it is written on them now. */
                UPDATE d SET controller_area_id = p.controller_area_id
                  FROM app.slug d JOIN app.slug p ON p.id = @id
                 WHERE p.controller_area_id IS NOT NULL AND d.controller_area_id IS NULL
                   AND LEFT(d.path, LEN(p.path) + 1) = p.path + N'/' AND d.id NOT IN (SELECT id FROM @gone)
                   AND NOT EXISTS (SELECT 1 FROM app.slug b
                                    WHERE b.controller_area_id IS NOT NULL AND LEFT(b.path, LEN(p.path) + 1) = p.path + N'/'
                                      AND LEFT(d.path, LEN(b.path) + 1) = b.path + N'/');

                /* Forms that stand nowhere else: they stay with every answer, and take no more. One without a group joins the group that has its answers. */
                UPDATE m SET closed_at = COALESCE(m.closed_at, @now),
                             area_id = COALESCE(m.area_id, (SELECT TOP 1 f.area_id FROM app.slug_field f WHERE f.part_id = m.id
                                                             GROUP BY f.area_id ORDER BY COUNT(*) DESC, f.area_id))
                  FROM app.module m
                 WHERE m.kind = N'form'
                   AND EXISTS (SELECT 1 FROM app.slug_part x WHERE x.module_id = m.id AND x.slug_id IN (SELECT id FROM @gone))
                   AND NOT EXISTS (SELECT 1 FROM app.slug_part x WHERE x.module_id = m.id AND x.slug_id NOT IN (SELECT id FROM @gone))
                   AND (m.extends_id IS NULL
                        OR NOT EXISTS (SELECT 1 FROM app.slug_part x WHERE x.module_id = m.extends_id AND x.slug_id NOT IN (SELECT id FROM @gone)))
                   AND NOT EXISTS (SELECT 1 FROM app.area_import_key k WHERE k.item_kind = N'form' AND k.item_key = @ask AND k.ref_id = m.id);

                /* Modules that belong to no group and stood only here: their content goes, the empty line stays (something may hang on it). */
                DECLARE @mods TABLE (id uniqueidentifier);
                INSERT INTO @mods
                SELECT DISTINCT p.module_id FROM app.slug_part p JOIN app.module m ON m.id = p.module_id
                 WHERE p.slug_id IN (SELECT id FROM @gone) AND m.area_id IS NULL AND m.kind <> N'form'
                   AND NOT EXISTS (SELECT 1 FROM app.slug_part o WHERE o.module_id = p.module_id AND o.slug_id NOT IN (SELECT id FROM @gone));
                DELETE FROM app.slug_part WHERE slug_id IN (SELECT id FROM @gone);
                UPDATE app.module SET config = NULL WHERE id IN (SELECT id FROM @mods);

                DELETE FROM app.slug_menu WHERE slug_id IN (SELECT id FROM @gone) OR uses_slug_id IN (SELECT id FROM @gone);
                DELETE FROM app.access_slug WHERE slug_id IN (SELECT id FROM @gone);
                DELETE FROM app.slug_area WHERE slug_id IN (SELECT id FROM @gone) AND NOT (@stays = 1 AND slug_id = @id);
                UPDATE app.area_profile SET slug_id = NULL WHERE slug_id IN (SELECT id FROM @gone);
                UPDATE app.area_profile SET after_slug_id = NULL WHERE after_slug_id IN (SELECT id FROM @gone);

                DECLARE @images TABLE (id uniqueidentifier NOT NULL PRIMARY KEY);
                INSERT INTO @images SELECT id FROM app.page_image WHERE slug_id IN (SELECT id FROM @gone) AND id NOT IN (SELECT id FROM @keep);
                UPDATE app.area_profile SET image_id = NULL WHERE image_id IN (SELECT id FROM @images);
                UPDATE app.slug_page SET image_id = NULL WHERE image_id IN (SELECT id FROM @images);
                DELETE FROM app.slug_page WHERE slug_id IN (SELECT id FROM @gone);
                DELETE FROM app.page_image WHERE id IN (SELECT id FROM @images);
                DELETE FROM app.slug WHERE id IN (SELECT id FROM @gone) AND NOT (@stays = 1 AND id = @id);
                IF @stays = 1
                    UPDATE app.slug SET path = @kept, claimed_by_role_id = @leader, claimed_at = COALESCE(claimed_at, @now), controller_area_id = NULL, note = NULL,
                           page_logic = NULL, page_mode = NULL, page_theme = NULL, page_subject = NULL, page_seal = NULL
                     WHERE id = @id;

                SELECT @stays;
                SELECT id FROM @images;
                """, connection, tx))
            {
                cmd.CommandTimeout = 120;
                cmd.Parameters.AddWithValue("@id", id);
                cmd.Parameters.AddWithValue("@path", path);
                cmd.Parameters.AddWithValue("@kept", $"{Kept}{id:N}");
                cmd.Parameters.AddWithValue("@now", now);
                cmd.Parameters.AddWithValue("@ask", Form.AskKey);
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                await reader.ReadAsync(ct);
                stays = reader.GetBoolean(0);
                await reader.NextResultAsync(ct);
                while (await reader.ReadAsync(ct)) files.Add(reader.GetGuid(0));
            }
            await PageFiles.TidyAsync(connection, tx, ct);
            await PageFiles.RememberAsync(connection, tx, stood, ct);
            await tx.CommitAsync(ct);
        }

        foreach (var file in files)
            if (!PageImage.DeleteFiles(config, file)) log?.LogWarning("File {File} of a removed page could not be deleted from the disk; it belongs to no page any more.", file);
        return !(wasKept && stays);
    }

    /// <summary>
    /// Entries of other menus that lead to the page go (they were not shown any more), and a page that showed the menu of this one gets it as
    /// its own. The copy says every address in full: „oaza" meant the one below the page that goes. A sealed menu cannot be read here and
    /// stays as it is.
    /// </summary>
    private static async Task MenusLetGoAsync(SqlConnection connection, SqlTransaction tx, Guid page, string path, DateTimeOffset now, CancellationToken ct)
    {
        var ways = new HashSet<string>(StringComparer.Ordinal) { path };
        var menus = new List<(Guid At, string From, string? Menu, Guid? Uses)>();
        await using (var cmd = new SqlCommand("""
            SELECT path FROM app.slug WHERE alias_of = @path;
            SELECT m.slug_id, s.path, m.menu, m.uses_slug_id FROM app.slug_menu m JOIN app.slug s ON s.id = m.slug_id;
            """, connection, tx))
        {
            cmd.Parameters.AddWithValue("@path", path);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) ways.Add(reader.GetString(0));
            await reader.NextResultAsync(ct);
            while (await reader.ReadAsync(ct))
                menus.Add((reader.GetGuid(0), reader.GetString(1), reader.IsDBNull(2) ? null : reader.GetString(2), reader.IsDBNull(3) ? null : reader.GetGuid(3)));
        }

        JsonElement? Read(string? text)
        {
            if (text is null) return null;
            try
            {
                using var document = JsonDocument.Parse(text);
                return document.RootElement.ValueKind == JsonValueKind.Array ? document.RootElement.Clone() : null;
            }
            catch (JsonException) { return null; }
        }

        foreach (var one in menus)
        {
            if (one.At == page || one.Uses is not null) continue;
            /* Saved by somebody at this moment: then the new menu is the one that lets go of the entry. */
            var (menu, tries) = (one.Menu, 0);
            while (Read(menu) is { } items && TargetsOf(items, one.From).Overlaps(ways)
                   && !await ReplaceMenuAsync(connection, tx, one.At, menu, null, Without(items, one.From, ways).GetRawText(), now, ct) && ++tries < 5)
            {
                await using var again = new SqlCommand("SELECT menu FROM app.slug_menu WHERE slug_id = @at;", connection, tx);
                again.Parameters.AddWithValue("@at", one.At);
                menu = await again.ExecuteScalarAsync(ct) as string;
            }
        }

        if (Read(menus.FirstOrDefault((one) => one.At == page).Menu) is not { } own) return;
        var copy = Whole(Without(own, path, ways), path);
        foreach (var one in menus.Where((one) => one.Uses == page && one.At != page)) await ReplaceMenuAsync(connection, tx, one.At, null, page, copy, now, ct);
    }

    /// <summary>
    /// Writes a menu only over the one that was read (<paramref name="was"/>), or over „the menu of that page" (<paramref name="uses"/>).
    /// <c>false</c>: somebody has saved another one meanwhile, and that one stays. With nothing left in it, it is no menu any more.
    /// </summary>
    internal static async Task<bool> ReplaceMenuAsync(
        SqlConnection connection, SqlTransaction? tx, Guid at, string? was, Guid? uses, string menu, DateTimeOffset now, CancellationToken ct)
    {
        var same = uses is null ? "uses_slug_id IS NULL AND menu COLLATE Latin1_General_BIN2 = @was" : "uses_slug_id = @uses";
        await using var cmd = new SqlCommand(menu == "[]" ? $"DELETE FROM app.slug_menu WHERE slug_id = @at AND {same};"
            : $"UPDATE app.slug_menu SET menu = @menu, uses_slug_id = NULL, updated_at = @now WHERE slug_id = @at AND {same};", connection, tx);
        cmd.Parameters.AddWithValue("@menu", menu);
        cmd.Parameters.AddWithValue("@now", now);
        cmd.Parameters.AddWithValue("@at", at);
        cmd.Parameters.AddWithValue("@was", (object?)was ?? DBNull.Value);
        cmd.Parameters.AddWithValue("@uses", (object?)uses ?? DBNull.Value);
        return await cmd.ExecuteNonQueryAsync(ct) > 0;
    }

    /// <summary>The menu with every address in full.</summary>
    internal static string Whole(JsonElement items, string from)
    {
        var all = (JsonArray)JsonNode.Parse(items.GetRawText())!;
        void Walk(JsonArray list)
        {
            foreach (var node in list)
            {
                if (node is not JsonObject one) continue;
                if ((string?)one["kind"] == "rel")
                {
                    one["target"] = TargetOf("rel", (string?)one["target"], from);
                    one["kind"] = "abs";
                }
                if (one["children"] is JsonArray below) Walk(below);
            }
        }
        Walk(all);
        return all.ToJsonString();
    }
}
