using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0169 — THE BIN FOR PAGES (documentation/recreatio/DECISIONS.md, R20).
///
/// <para>
/// A page that is put aside is shown to nobody for <see cref="Days"/> days: not the page, not its files, not in any list, not to those who
/// lead it either. Nothing of it is changed, so it comes back exactly as it was. Its address stays taken. After that the daily job removes
/// it for good (<c>PageBin.Purge.cs</c>). Pages below it are pages of their own and stay, unless they are put aside as well.
/// </para>
///
/// <para>
/// <b>Whoever gives something out asks <see cref="Out"/>.</b> It is a piece of SQL that also holds where step 0169 has not run: then nothing
/// lies in the bin. So nobody has to find out beforehand whether the column is there, and there is no moment in which a page in the bin
/// would be shown because nobody had looked yet. Pages, their files and the pages for an assistant ask through <see cref="Takedowns"/>.
/// </para>
///
/// <para>
/// <b>The right</b> is the one for opening a page below (<see cref="Access"/>): whoever leads the address, proved by the signature of the
/// leading role. Every page is one request with its own signature, because every page has its own leader and its own history.
/// </para>
/// </summary>
public static partial class PageBin
{
    internal const int Days = 30;

    internal const string NotReady = "Migracja 0169 nie jest jeszcze zastosowana na serwerze.";
    internal const string InBin = "Ta strona jest w koszu. Przywróć ją najpierw (Strony → Kosz).";

    /// <summary>
    /// SQL: the page <paramref name="column"/> lies in the bin. The column must be written with its table (<c>s.id</c>). The bare
    /// <c>deleted_at</c> is the one of <c>app.slug</c>; where that column does not exist it is the empty one of the line around it.
    /// </summary>
    internal static string Out(string column) => $"""
        EXISTS (SELECT 1 FROM (SELECT CAST(NULL AS datetimeoffset(7)) AS deleted_at) nobin
                 WHERE EXISTS (SELECT 1 FROM app.slug WHERE id = {column} AND deleted_at IS NOT NULL))
        """;

    /// <summary>SQL: the module <paramref name="column"/> stands on pages, and every one of them lies in the bin.</summary>
    internal static string OnlyOut(string column) => $"""
        (EXISTS (SELECT 1 FROM app.slug_part b1 WHERE b1.module_id = {column})
         AND NOT EXISTS (SELECT 1 FROM app.slug_part b2 WHERE b2.module_id = {column} AND NOT {Out("b2.slug_id")}))
        """;

    /// <summary>
    /// What stays of a page that was removed for good while a module or a card still shows a file of it: a line without address, text or
    /// parts that holds these files and says who led the page. It opens for nobody and is in no list; the daily job removes it when nothing
    /// shows them any more.
    /// </summary>
    internal const string Kept = "removed-files/";

    /// <summary>SQL: the address <paramref name="path"/> is such a line.</summary>
    internal static string IsKept(string path) => $"LEFT({path}, {Kept.Length}) = N'{Kept}'";

    internal static async Task<string?> KeptPathAsync(SqlConnection connection, Guid slugId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"SELECT s.path FROM app.slug s WHERE s.id = @id AND {IsKept("s.path")};", connection);
        cmd.Parameters.AddWithValue("@id", slugId);
        return await cmd.ExecuteScalarAsync(ct) as string;
    }

    private static volatile bool ready;

    /// <summary>Has step 0169 run? Asked until it is a yes, then remembered. Only for what writes or lists the bin; hiding does not need it.</summary>
    internal static async Task<bool> ReadyAsync(SqlConnection connection, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (ready) return true;
        await using var cmd = new SqlCommand("SELECT CASE WHEN COL_LENGTH('app.slug', 'deleted_at') IS NULL THEN 0 ELSE 1 END;", connection, tx);
        return ready = (int)(await cmd.ExecuteScalarAsync(ct))! == 1;
    }

    /// <summary>For the checks: as if the service had been started anew.</summary>
    internal static void Forget() => ready = false;

    internal static async Task<bool> IsOutAsync(SqlConnection connection, Guid slugId, CancellationToken ct, SqlTransaction? tx = null)
    {
        await using var cmd = new SqlCommand($"SELECT TOP 1 1 FROM app.slug s WHERE s.id = @id AND {Out("s.id")};", connection, tx);
        cmd.Parameters.AddWithValue("@id", slugId);
        return await cmd.ExecuteScalarAsync(ct) is not null;
    }

    /// <summary>A page in the bin is not changed: <c>true</c>, and the answer is written.</summary>
    internal static async Task<bool> RefusedAsync(HttpContext ctx, SqlConnection connection, Guid slugId)
    {
        if (!await IsOutAsync(connection, slugId, ctx.RequestAborted)) return false;
        await RefuseAsync(ctx);
        return true;
    }

    internal static Task RefuseAsync(HttpContext ctx) => Fail(ctx, StatusCodes.Status409Conflict, InBin, "in-bin");

    /// <summary>Why an address cannot be given out: a page in the bin still holds it, and until when; <c>null</c>: not for that reason.</summary>
    internal static async Task<string?> HeldAsync(SqlConnection connection, string path, CancellationToken ct, SqlTransaction? tx = null)
    {
        if (!await ReadyAsync(connection, ct, tx)) return null;
        await using var cmd = new SqlCommand("SELECT deleted_at FROM app.slug WHERE path = @path;", connection, tx);
        cmd.Parameters.AddWithValue("@path", path);
        return await cmd.ExecuteScalarAsync(ct) is DateTimeOffset since ? HeldText(since) : null;
    }

    /// <summary>The address is taken by a page in the bin: <c>true</c>, and the answer is written — with the code and the day, for the app to word.</summary>
    internal static async Task<bool> HeldRefusedAsync(HttpContext ctx, SqlConnection connection, string path)
    {
        if (!await ReadyAsync(connection, ctx.RequestAborted)) return false;
        await using var cmd = new SqlCommand("SELECT deleted_at FROM app.slug WHERE path = @path;", connection);
        cmd.Parameters.AddWithValue("@path", path);
        if (await cmd.ExecuteScalarAsync(ctx.RequestAborted) is not DateTimeOffset since) return false;
        ctx.Response.StatusCode = StatusCodes.Status409Conflict;
        await ctx.Response.WriteAsJsonAsync(new { error = HeldText(since), code = "address-in-bin", until = Late(since) ? (DateTimeOffset?)null : since.AddDays(Days) });
        return true;
    }

    /// <summary>The thirty days are over and it is still there: the daily job has not come yet, or it waits for a decision.</summary>
    private static bool Late(DateTimeOffset since) => since.AddDays(Days) < DateTimeOffset.UtcNow;

    private static string HeldText(DateTimeOffset since) => Late(since)
        ? "Ten adres należy do strony, która jest w koszu — nie jest jeszcze wolny. Tę stronę można przywrócić: Strony → Kosz."
        : $"Ten adres należy do strony, która jest w koszu — będzie wolny {since.AddDays(Days).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)}. Tę stronę można przywrócić: Strony → Kosz.";

    /// <summary>
    /// Is this form reachable through pages in the bin only? One that adds to another form is also opened from the page of that form, so both
    /// must lie there.
    /// </summary>
    internal static async Task<bool> FormOutAsync(SqlConnection connection, Guid formId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"""
            SELECT TOP 1 1 FROM app.module m
            WHERE (m.id = @id OR m.id = (SELECT module_id FROM app.slug_part WHERE id = @id))
              AND {OnlyOut("m.id")} AND (m.extends_id IS NULL OR {OnlyOut("m.extends_id")});
            """, connection);
        cmd.Parameters.AddWithValue("@id", formId);
        return await cmd.ExecuteScalarAsync(ct) is not null;
    }

    /* -- Entries of a menu --------------------------------------------------------------------------------------- */

    /// <summary>Where an entry leads in the register, as <c>menuPath.ts</c> reckons it; <c>null</c>: outside, or only a heading.</summary>
    internal static string? TargetOf(string? kind, string? target, string from)
    {
        if (kind == "abs") return (target ?? "").Trim('/').ToLowerInvariant();
        if (kind != "rel") return null;
        var steps = from.Split('/', StringSplitOptions.RemoveEmptyEntries).ToList();
        foreach (var step in (target ?? "").Split('/', StringSplitOptions.RemoveEmptyEntries))
        {
            if (step == ".") continue;
            if (step == "..") { if (steps.Count > 0) steps.RemoveAt(steps.Count - 1); }
            else steps.Add(step.ToLowerInvariant());
        }
        return string.Join('/', steps);
    }

    /// <summary>All pages a menu leads to.</summary>
    internal static HashSet<string> TargetsOf(JsonElement items, string from)
    {
        var found = new HashSet<string>(StringComparer.Ordinal);
        void Walk(JsonElement list)
        {
            if (list.ValueKind != JsonValueKind.Array) return;
            foreach (var one in list.EnumerateArray())
            {
                if (one.ValueKind != JsonValueKind.Object) continue;
                if (TargetOf(Text(one, "kind"), Text(one, "target"), from) is { } path) found.Add(path);
                if (one.TryGetProperty("children", out var children)) Walk(children);
            }
        }
        Walk(items);
        return found;
    }

    private static string? Text(JsonElement one, string name) =>
        one.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;

    /// <summary>
    /// The menu without what leads to <paramref name="gone"/>. An entry with others below it stays as a heading; a heading with nothing left
    /// below it goes. The stored menu is not touched: when the page comes back, so does its entry.
    /// </summary>
    internal static JsonElement Without(JsonElement items, string from, IReadOnlySet<string> gone)
    {
        JsonArray Walk(JsonArray list)
        {
            var kept = new JsonArray();
            foreach (var node in list)
            {
                if (node is not JsonObject one) continue;
                var copy = (JsonObject)one.DeepClone();
                var below = Walk(copy["children"] as JsonArray ?? []);
                var had = (copy["children"] as JsonArray)?.Count ?? 0;
                var out_ = TargetOf((string?)copy["kind"], (string?)copy["target"], from) is { } path && gone.Contains(path);
                if (out_)
                {
                    if (below.Count == 0) continue;
                    copy["kind"] = "none";
                    copy["target"] = "";
                }
                else if ((string?)copy["kind"] == "none" && had > 0 && below.Count == 0) continue;
                copy["children"] = below;
                kept.Add((JsonNode)copy);
            }
            return kept;
        }
        return items.ValueKind != JsonValueKind.Array ? items
            : JsonSerializer.SerializeToElement(Walk((JsonArray)JsonNode.Parse(items.GetRawText())!));
    }

    /// <summary>Which of these addresses lead to a page in the bin — directly or as another address of one.</summary>
    internal static async Task<HashSet<string>> OutOfAsync(SqlConnection connection, IReadOnlyCollection<string> paths, CancellationToken ct)
    {
        var found = new HashSet<string>(StringComparer.Ordinal);
        foreach (var some in paths.Chunk(500))
        {
            await using var cmd = new SqlCommand($"""
                SELECT s.path FROM app.slug s LEFT JOIN app.slug t ON s.alias_of IS NOT NULL AND t.path = s.alias_of
                WHERE s.path IN ({string.Join(", ", some.Select((_, i) => $"@p{i}"))}) AND ({Out("s.id")} OR {Out("t.id")});
                """, connection);
            for (var i = 0; i < some.Length; i++) cmd.Parameters.AddWithValue($"@p{i}", some[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) found.Add(reader.GetString(0));
        }
        return found;
    }

    /// <summary>
    /// What the menu of a page looks like for whoever reads it, and which entries the browser has to leave out itself. For visitors they are
    /// left out here. Whoever may change the page gets the menu as it is stored, and beside it the addresses in the bin. The menu of a sealed
    /// page cannot be read here: its readers get marks of the addresses in the bin that the same role leads, and compare them with the
    /// entries they have. A mark names no address.
    /// </summary>
    internal static async Task<(JsonElement Items, IReadOnlyCollection<string>? Gone, Marks? Marks)> MenuAsync(
        SqlConnection connection, string from, JsonElement items, bool editable, CancellationToken ct)
    {
        if (items.ValueKind != JsonValueKind.Array)
        {
            var same = await SameLeaderAsync(connection, from, ct);
            return same.Count == 0 ? (items, null, null) : editable ? (items, same, null) : (items, null, Marks.Of(same));
        }
        var gone = await OutOfAsync(connection, TargetsOf(items, from), ct);
        if (gone.Count == 0) return (items, null, null);
        return editable ? (items, gone, null) : (Without(items, from, gone), null, null);
    }

    /// <summary>Addresses as fingerprints, with a salt of this one answer. The same in `pages/pageBin.ts`.</summary>
    internal sealed record Marks(string Salt, IReadOnlyList<string> All)
    {
        internal static Marks Of(IEnumerable<string> paths)
        {
            var salt = Base64Url.Encode(RandomNumberGenerator.GetBytes(16));
            return new Marks(salt, [.. paths.Select((one) => MarkOf(salt, one)).Order(StringComparer.Ordinal)]);
        }

        internal static string MarkOf(string salt, string path) => Base64Url.Encode(SHA256.HashData(Encoding.UTF8.GetBytes($"{salt}\n{path}"))[..12]);
    }

    private static async Task<List<string>> SameLeaderAsync(SqlConnection connection, string path, CancellationToken ct)
    {
        var found = new List<string>();
        await using var cmd = new SqlCommand($"""
            SELECT TOP 200 o.path FROM app.slug o
            WHERE {Out("o.id")} AND o.claimed_by_role_id = (
                SELECT TOP 1 u.claimed_by_role_id FROM app.slug u
                WHERE u.claimed_by_role_id IS NOT NULL AND (u.path = @path OR LEFT(@path, LEN(u.path) + 1) = u.path + N'/')
                ORDER BY LEN(u.path) DESC)
            ORDER BY o.path;
            """, connection);
        cmd.Parameters.AddWithValue("@path", path);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) found.Add(reader.GetString(0));
        return found;
    }

    internal static Task Fail(HttpContext ctx, int status, string message, string? code = null)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message, code });
    }
}
