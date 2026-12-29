using System.Data;
using System.Security.Cryptography;
using System.Text.Json;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-29 (0168) — WHAT A REVIEWING ASSISTANT NEEDS (documentation/orbis/REVIEW-LOG.md): the review keys of a collection and the
/// fingerprints of its content, one sealed part per link and collection, under the same key C as the snapshot but BESIDE it.
///
/// <para>
/// <b>Why beside it.</b> The snapshot stays what it is, to the byte, whether somebody may review or not: no reader is disturbed, nothing
/// is built anew when the right is given or taken back, a browser that does not know the review log cannot lose the keys by building
/// the snapshot again, and the service can delete the keys at once (<see cref="DropReviewPartsAsync"/>) although it cannot open them.
/// </para>
///
/// <para>
/// <b>When it is opened.</b> Only for a call that carries the token of a connection whose link may review, and only for that call: C, the
/// keys R and everything read with them are zeroed at its end. The service stores neither C nor R.
/// </para>
/// </summary>
public static partial class AiAccess
{
    private const int MaxReviewPart = 8 * 1024 * 1024;
    private const long MaxReviewOpened = 64L * 1024 * 1024;
    private const int MaxRestsSealed = 8000;

    private static void MapReviewPart(WebApplication app)
    {
        app.MapPut("/workspace/area/{areaId:guid}/ai-access/{id:guid}/part/{libraryId:guid}/review", UploadReviewAsync);
        app.MapGet("/workspace/library/marks", MarksAsync);
    }

    /// <summary>
    /// WHO MAY REVIEW THROUGH WHICH LINK NOW: neither the link nor the connection ran out, and the owner of the connection still leads the
    /// area (also a connection the assistant has not claimed yet). The last one is asked with the same question as everywhere else.
    /// </summary>
    private static async Task<List<(Guid Access, Guid Owner)>> ReviewersAsync(SqlConnection connection, Guid? area, Guid? access, CancellationToken ct)
    {
        var rows = new List<(Guid Access, Guid Area, Guid Owner)>();
        await using (var cmd = new SqlCommand($"""
            SELECT DISTINCT l.access_id, a.area_id, c.account_id
            FROM app.ai_mcp_link l JOIN app.ai_mcp_connection c ON c.id = l.connection_id JOIN app.ai_access a ON a.id = l.access_id
            WHERE l.may_review = 1 AND c.expires_at > SYSDATETIMEOFFSET() AND a.expires_at > SYSDATETIMEOFFSET() AND a.key_wrapped IS NOT NULL
                  {(area is null ? "" : "AND a.area_id = @area")} {(access is null ? "" : "AND a.id = @access")};
            """, connection))
        {
            if (area is not null) cmd.Parameters.AddWithValue("@area", area.Value);
            if (access is not null) cmd.Parameters.AddWithValue("@access", access.Value);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) rows.Add((reader.GetGuid(0), reader.GetGuid(1), reader.GetGuid(2)));
        }
        var leads = new Dictionary<(Guid, Guid), bool>();
        var found = new List<(Guid, Guid)>();
        foreach (var r in rows)
        {
            if (!leads.TryGetValue((r.Owner, r.Area), out var yes)) leads[(r.Owner, r.Area)] = yes = await Area.MayAsync(connection, r.Owner, r.Area, Capability.Admin, ct);
            if (yes) found.Add((r.Access, r.Owner));
        }
        return found;
    }

    /// <summary>Which links of an area may review, and the state from which each review part was made (with the sealed list of what it rests on).</summary>
    private static async Task<(HashSet<Guid> Reviewing, Dictionary<(Guid, Guid), (string? Mark, byte[]? Rests)> From)> ReviewStateAsync(SqlConnection connection, Guid areaId, CancellationToken ct)
    {
        var from = new Dictionary<(Guid, Guid), (string?, byte[]?)>();
        if (!await Schema.ReviewAsync(connection, ct)) return ([], from);
        var reviewing = (await ReviewersAsync(connection, areaId, null, ct)).Select(r => r.Access).ToHashSet();
        if (reviewing.Count == 0) return (reviewing, from);
        await using var cmd = new SqlCommand("""
            SELECT p.access_id, p.library_id, p.review_mark, p.review_rests FROM app.ai_access_part p JOIN app.ai_access a ON a.id = p.access_id
            WHERE a.area_id = @area AND p.review_mark IS NOT NULL;
            """, connection);
        cmd.Parameters.AddWithValue("@area", areaId);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
            if (reviewing.Contains(reader.GetGuid(0))) from[(reader.GetGuid(0), reader.GetGuid(1))] = (reader.GetString(2), reader.IsDBNull(3) ? null : (byte[])reader[3]);
        return (reviewing, from);
    }

    /// <summary>
    /// THE KEYS GO as soon as nobody may review through the link any more: the right was taken back, the connection or the link ran out, its
    /// owner leads no more. Asked wherever one of these can come to light, never on a clock.
    /// </summary>
    internal static async Task DropReviewPartsAsync(SqlConnection connection, CancellationToken ct)
    {
        if (!await Schema.ReviewAsync(connection, ct)) return;
        var held = new List<Guid>();
        await using (var cmd = new SqlCommand("SELECT DISTINCT access_id FROM app.ai_access_part WHERE review_mark IS NOT NULL;", connection))
        {
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) held.Add(reader.GetGuid(0));
        }
        if (held.Count == 0) return;
        var reviewing = (await ReviewersAsync(connection, null, null, ct)).Select(r => r.Access).ToHashSet();
        foreach (var access in held.Where(a => !reviewing.Contains(a)))
        {
            await using var drop = new SqlCommand("UPDATE app.ai_access_part SET review_sealed = NULL, review_mark = NULL, review_at = NULL, review_rests = NULL WHERE access_id = @id;", connection);
            drop.Parameters.AddWithValue("@id", access);
            await drop.ExecuteNonQueryAsync(ct);
        }
    }

    /// <summary>
    /// The marks (<see cref="MarkSql"/>) of collections the caller reads as a member: a review part also depends on the Lexicon its towers name,
    /// in whatever area that lies. What they may not read is left out. Nothing is written down: which layer rests on what stays sealed.
    /// </summary>
    private static async Task MarksAsync(HttpContext ctx, Db db, string? ids)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        var wanted = (ids ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries).Select(x => Guid.TryParse(x, out var id) ? id : Guid.Empty).Distinct().ToList();
        if (wanted.Count is 0 or > MaxRests || wanted.Contains(Guid.Empty)) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna prośba."); return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var may = new Dictionary<Guid, bool>();
        var marks = new Dictionary<string, string>();
        foreach (var (id, (area, mark)) in await MarksOfAsync(connection, wanted, ctx.RequestAborted))
        {
            if (!may.TryGetValue(area, out var yes)) may[area] = yes = await Area.MayAsync(connection, who.Value.AccountId, area, Capability.Read, ctx.RequestAborted);
            if (yes) marks[Ids.ToText(id)] = mark;
        }
        ctx.Response.Headers.CacheControl = "no-store";
        await ctx.Response.WriteAsJsonAsync(new { marks });
    }

    /// <summary>As many collections as the towers of one layer may name.</summary>
    private const int MaxRests = 50;

    private static async Task<Dictionary<Guid, (Guid Area, string Mark)>> MarksOfAsync(SqlConnection connection, IReadOnlyList<Guid> ids, CancellationToken ct)
    {
        var out_ = new Dictionary<Guid, (Guid, string)>();
        if (ids.Count == 0) return out_;
        await using var cmd = new SqlCommand($"SELECT l.id, l.area_id, {MarkSql} FROM app.library l WHERE l.id IN ({string.Join(", ", ids.Select((_, i) => $"@l{i}"))});", connection);
        for (var i = 0; i < ids.Count; i++) cmd.Parameters.AddWithValue($"@l{i}", ids[i]);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) out_[reader.GetGuid(0)] = (reader.GetGuid(1), reader.GetString(2));
        return out_;
    }

    private static readonly System.Text.RegularExpressions.Regex ReviewMarkPattern = new("^(.+):e([0-9]{1,9})(:r[0-9a-f]{16})?:f[0-9]+$", System.Text.RegularExpressions.RegexOptions.CultureInvariant);

    /// <summary>
    /// The mark of a review part (<c>review/reviewPart.ts</c>): the mark of the content, the epoch, a digest of the marks of what it rests on
    /// (only if it rests on something), the shape. <c>null</c>: none of ours.
    /// </summary>
    internal static (string Content, int Epoch)? ReviewMarkOf(string? mark) =>
        mark is not null && ReviewMarkPattern.Match(mark) is { Success: true } m && int.TryParse(m.Groups[2].ValueSpan, out var epoch) ? (m.Groups[1].Value, epoch) : null;

    /// <summary>The browser of somebody who writes in the area brings the part — refused while nobody may review through the link.</summary>
    /// <param name="rests">
    /// So many bytes at the beginning of the body are another envelope: which collections the targets rest on and their marks then, sealed
    /// with C, for the next browser that asks whether the part is old. (Not in the address: IIS cuts long ones.)
    /// </param>
    private static async Task UploadReviewAsync(HttpContext ctx, Db db, Guid areaId, Guid id, Guid libraryId, string? mark, int? rests)
    {
        var limit = ctx.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>();
        if (limit is { IsReadOnly: false }) limit.MaxRequestBodySize = MaxReviewPart;
        if (ctx.Request.ContentType != "application/octet-stream" || ctx.Request.ContentLength is not long size
            || size < Crypto.HeaderSize + Crypto.NonceSize + Crypto.TagSize || size > MaxReviewPart || !IsMark(mark) || ReviewMarkOf(mark) is not var (_, epoch))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, $"Dane do przeglądu mogą mieć najwyżej {MaxReviewPart / (1024 * 1024)} MB.");
            return;
        }
        var front = rests ?? 0;
        if (front is < 0 or > MaxRestsSealed || size - front < Crypto.HeaderSize + Crypto.NonceSize + Crypto.TagSize)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna prośba.");
            return;
        }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await PartKeyAsync(ctx, db, connection, areaId, id, libraryId) is not var (keyId, expires)) return;
        if (!await Schema.ReviewAsync(connection, ctx.RequestAborted) || expires <= DateTimeOffset.UtcNow)
        {
            await Fail(ctx, StatusCodes.Status409Conflict, "Ten link nie służy teraz do przeglądu.");
            return;
        }
        var blob = new byte[size];
        await ctx.Request.Body.ReadExactlyAsync(blob, ctx.RequestAborted);
        var restsSealed = front == 0 ? null : blob[..front];
        if (front > 0) blob = blob[front..];
        if (!IsSealed(blob) || !Crypto.ReadHeader(blob).KeyId.AsSpan().SequenceEqual(keyId)
            || (restsSealed is not null && (!IsSealed(restsSealed) || !Crypto.ReadHeader(restsSealed).KeyId.AsSpan().SequenceEqual(keyId))))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Dane do przeglądu nie są zapieczętowane kluczem tego dostępu.");
            return;
        }
        var owners = (await ReviewersAsync(connection, areaId, id, ctx.RequestAborted)).Select(r => r.Owner).Distinct().ToList();
        if (owners.Count == 0)
        {
            await Fail(ctx, StatusCodes.Status409Conflict, "Ten link nie służy teraz do przeglądu.");
            return;
        }
        /* The right is asked in the same statement: taken back meanwhile, nothing is stored. So is the key: after somebody left, not under the C they know. */
        await using var cmd = new SqlCommand($"""
            UPDATE p SET review_sealed = @blob, review_mark = @mark, review_at = SYSDATETIMEOFFSET(), review_rests = @rests
            FROM app.ai_access_part p WHERE p.access_id = @id AND p.library_id = @library AND {NowSql}
              AND EXISTS (SELECT 1 FROM app.ai_access a JOIN app.area ar ON ar.id = a.area_id WHERE a.id = @id AND a.epoch = @epoch AND ar.current_epoch = @epoch AND a.expires_at > SYSDATETIMEOFFSET())
              AND EXISTS (SELECT 1 FROM app.ai_mcp_link l JOIN app.ai_mcp_connection c ON c.id = l.connection_id
                          WHERE l.access_id = @id AND l.may_review = 1 AND c.expires_at > SYSDATETIMEOFFSET() AND c.account_id IN ({string.Join(", ", owners.Select((_, i) => $"@o{i}"))}));
            """, connection);
        for (var i = 0; i < owners.Count; i++) cmd.Parameters.AddWithValue($"@o{i}", owners[i]);
        cmd.Parameters.Add("@now_key", SqlDbType.VarBinary, 16).Value = keyId;
        cmd.Parameters.AddWithValue("@epoch", epoch);
        cmd.Parameters.Add("@rests", SqlDbType.VarBinary, MaxRestsSealed).Value = (object?)restsSealed ?? DBNull.Value;
        cmd.Parameters.AddWithValue("@id", id);
        cmd.Parameters.AddWithValue("@library", libraryId);
        cmd.Parameters.AddBlob("@blob", blob);
        cmd.Parameters.Add("@mark", SqlDbType.VarChar, 120).Value = mark!;
        if (await cmd.ExecuteNonQueryAsync(ctx.RequestAborted) == 0) { await Waits(ctx); return; }
        await ctx.Response.WriteAsJsonAsync(new { libraryId = Ids.ToText(libraryId), mark });
    }

    /* -- For one call of an assistant ---------------------------------------------------------------------- */

    /// <summary>Something that can be checked: a tower, an entry. <c>Print</c>: the fingerprint of its content now; <c>Rests</c>: what it builds on.</summary>
    internal sealed record ReviewTarget(string Id, string? Name, string? Title, string? In, string Print, IReadOnlyList<string> Rests);

    /// <summary>The review part of one collection, open for one call.</summary>
    internal sealed class ReviewBook : IDisposable
    {
        internal required Guid Library { get; init; }
        internal required string Kind { get; init; }
        internal required Guid Area { get; init; }
        internal required string AreaName { get; init; }
        internal required ReviewStore.Actor Who { get; init; }
        /// <summary>The present epoch of the area — the service knows it; a record is only taken under this one.</summary>
        internal required int Epoch { get; init; }
        /// <summary>False: the content, or a collection its targets rest on, changed since the part was made.</summary>
        internal required bool Current { get; set; }
        /// <summary>The snapshot the assistant reads was made from the same state as the fingerprints here. Else a print says nothing about what was read.</summary>
        internal bool Together { get; set; }
        /// <summary>The collections its targets rest on, with their marks when the part was made.</summary>
        internal Dictionary<Guid, string> Rests { get; } = [];
        internal string Name { get; init; } = "";
        internal string? MadeAt { get; init; }
        internal long? State { get; init; }
        internal Dictionary<int, byte[]> Keys { get; } = [];
        internal byte[] SlotKey { get; init; } = [];
        internal Dictionary<string, ReviewTarget> Targets { get; } = new(StringComparer.OrdinalIgnoreCase);
        /// <summary>What targets rest on in other collections: name and fingerprint when the part was made.</summary>
        internal Dictionary<string, (string? Name, string Print)> Others { get; } = new(StringComparer.OrdinalIgnoreCase);

        public void Dispose()
        {
            foreach (var key in Keys.Values) CryptographicOperations.ZeroMemory(key);
            CryptographicOperations.ZeroMemory(SlotKey);
            Keys.Clear();
        }
    }

    /// <summary>A collection whose part is not there. <c>Waits</c>: somebody left, and the link needs a new key from a leader first (AiAccess.Renew.cs).</summary>
    internal sealed record ReviewMissing(Guid Library, string Kind, string Area, bool Waits);

    /// <summary>The review parts of the links of a connection that may review. <c>Missing</c>: collections whose part an author's browser has not made yet.</summary>
    internal static async Task<(List<ReviewBook> Books, List<ReviewMissing> Missing)> OpenReviewsAsync(Db db, AiMcpConnections.Opened connection, CancellationToken ct)
    {
        var books = new List<ReviewBook>();
        var missing = new List<ReviewMissing>();
        await using var sql = await db.OpenAsync(ct);
        if (!await Schema.ReviewAsync(sql, ct)) return (books, missing);
        foreach (var (access, secret) in connection.Review)
        {
            byte[]? wrapped = null;
            await using (var cmd = new SqlCommand("SELECT key_wrapped FROM app.ai_access WHERE id = @id AND token_sha256 = @hash AND expires_at > SYSDATETIMEOFFSET();", sql))
            {
                cmd.Parameters.AddWithValue("@id", access);
                cmd.Parameters.Add("@hash", SqlDbType.VarBinary, 32).Value = Token.HashSecret(secret);
                wrapped = await cmd.ExecuteScalarAsync(ct) as byte[];
            }
            if (wrapped is null) continue;
            var linkKey = LinkKey(secret, access);
            byte[]? key = null;
            try
            {
                key = Crypto.Open(linkKey, WrapAad(access), wrapped);
                /* The right is read again here, from the row: taken back a moment ago, it is over. */
                await using var parts = new SqlCommand($"""
                    SELECT p.library_id, l.kind, l.area_id, ar.name, ar.current_epoch, p.review_sealed, p.review_mark, {MarkSql}, p.mark, a.epoch
                    FROM app.ai_access_part p
                    JOIN app.ai_mcp_link m ON m.access_id = p.access_id AND m.connection_id = @connection AND m.may_review = 1
                    JOIN app.ai_access a ON a.id = p.access_id
                    JOIN app.library l ON l.id = p.library_id AND l.area_id = a.area_id AND l.kind <> N'studio'
                    JOIN app.area ar ON ar.id = l.area_id
                    WHERE p.access_id = @access ORDER BY l.created_at;
                    """, sql);
                parts.Parameters.AddWithValue("@connection", connection.Id);
                parts.Parameters.AddWithValue("@access", access);
                await using var reader = await parts.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct))
                {
                    var library = reader.GetGuid(0);
                    var (kind, area, areaName, epoch) = (reader.GetString(1), reader.GetGuid(2), reader.IsDBNull(3) ? "" : reader.GetString(3), reader.GetInt32(4));
                    if (books.Any(b => b.Library == library)) continue;
                    /* C is older than the key of the area: who left knows it. Nothing is opened until a leader's browser made a new one. */
                    if (reader.IsDBNull(9) || reader.GetInt32(9) < epoch) { missing.Add(new(library, kind, areaName, true)); continue; }
                    if (reader.IsDBNull(5) || ReviewMarkOf(reader.GetString(6)) is not var (content, made) || made != epoch) { missing.Add(new(library, kind, areaName, false)); continue; }
                    var current = content == reader.GetString(7);
                    var together = !reader.IsDBNull(8) && MarkBase(reader.GetString(8)) == content;
                    byte[]? json = null;
                    try
                    {
                        json = Gunzip(Crypto.Open(key, ReviewStore.PartAad(library), (byte[])reader[5]), MaxReviewOpened);
                        using var doc = JsonDocument.Parse(json);
                        var book = ReadReview(doc.RootElement, library, kind, area, areaName, epoch, current, new ReviewStore.Actor(access, connection.Id, []));
                        if (book is null) missing.Add(new(library, kind, areaName, false)); else { book.Together = together; books.Add(book); }
                    }
                    catch (Exception e) when (e is DecryptException or InvalidDataException or JsonException)
                    {
                        missing.Add(new(library, kind, areaName, false));
                    }
                    finally { if (json is not null) CryptographicOperations.ZeroMemory(json); }
                }
            }
            catch (DecryptException) { /* A link that does not open shows nothing. */ }
            finally
            {
                CryptographicOperations.ZeroMemory(linkKey);
                if (key is not null) CryptographicOperations.ZeroMemory(key);
            }
        }
        /* Has a Lexicon entry a tower builds on changed since? The marks say so, whatever area it lies in. */
        var marks = await MarksOfAsync(sql, [.. books.SelectMany(b => b.Rests.Keys).Distinct().Take(500)], ct);
        foreach (var book in books)
            if (book.Rests.Any(r => r.Value != "-" && marks.TryGetValue(r.Key, out var now) && now.Mark != r.Value)) book.Current = false;
        return (books, missing);
    }

    /// <summary>The part as the browser wrote it (frontend/src/app/review/reviewPart.ts). <c>null</c>: another version, another collection, no keys.</summary>
    internal static ReviewBook? ReadReview(JsonElement root, Guid library, string kind, Guid area, string areaName, int epoch, bool current, ReviewStore.Actor who)
    {
        if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("v", out var v) || !v.TryGetInt32(out var version) || version != 1) return null;
        if (!string.Equals(Str(root, "library"), Ids.ToText(library), StringComparison.OrdinalIgnoreCase)) return null;
        if (!Base64Url.TryDecode(Str(root, "slotKey"), out var slotKey) || slotKey.Length != Crypto.KeySize) return null;
        var book = new ReviewBook
        {
            Library = library, Kind = kind, Area = area, AreaName = areaName, Epoch = epoch, Current = current, Who = who,
            Name = Str(root, "name") ?? PartLabel(kind), MadeAt = Str(root, "madeAt"), SlotKey = slotKey,
            State = root.TryGetProperty("state", out var state) && state.ValueKind == JsonValueKind.Number && state.TryGetInt64(out var n) ? n : null
        };
        if (root.TryGetProperty("keys", out var keys) && keys.ValueKind == JsonValueKind.Array)
            foreach (var one in keys.EnumerateArray())
                if (one.TryGetProperty("epoch", out var e) && e.TryGetInt32(out var at) && Base64Url.TryDecode(Str(one, "key"), out var key) && key.Length == Crypto.KeySize) book.Keys[at] = key;
        if (book.Keys.Count == 0) { book.Dispose(); return null; }
        if (root.TryGetProperty("rests", out var rests) && rests.ValueKind == JsonValueKind.Object)
            foreach (var one in rests.EnumerateObject())
                if (Guid.TryParse(one.Name, out var on) && one.Value.ValueKind == JsonValueKind.String && book.Rests.Count < MaxRests) book.Rests[on] = one.Value.GetString()!;
        if (root.TryGetProperty("targets", out var targets) && targets.ValueKind == JsonValueKind.Array)
            foreach (var t in targets.EnumerateArray())
                if (Str(t, "id") is string id && Str(t, "print") is string print)
                    book.Targets[id] = new ReviewTarget(id, Str(t, "name"), Str(t, "title"), Str(t, "in"), print, Strs(t, "rests"));
        if (root.TryGetProperty("others", out var others) && others.ValueKind == JsonValueKind.Object)
            foreach (var o in others.EnumerateObject())
                if (Str(o.Value, "print") is string print) book.Others[o.Name] = (Str(o.Value, "name"), print);
        return book;
    }
}
