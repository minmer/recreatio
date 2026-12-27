using System.Collections.Concurrent;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0164 — HOW THE MAP LOADS AND MOVES (documentation/COGITA.md, "Map telemetry").
///
/// <code>
///   POST /telemetry/map            one report (text/plain, a flat JSON object) — without an account, without a cookie
///   GET  /telemetry/map?days=7     the newest reports, for everybody
/// </code>
///
/// Everybody may read it, so nothing about a person may get in: only the keys of <see cref="Keys"/> are kept, only numbers, yes/no and
/// short technical words. The sender's address limits the number of reports in memory and is never written down.
/// </summary>
public static partial class MapTelemetry
{
    private const int MaxBytes = 8 * 1024, MaxBody = 4000, PerHour = 600, PerDayAll = 20_000, KeepDays = 60, MaxRows = 1000;

    private static readonly HashSet<string> Kinds = new(StringComparer.Ordinal) { "load", "move", "error", "left", "crash" };

    /// <summary>The same words as `MapReport` in the browser (`worldmap/wmTelemetry.ts`).</summary>
    private static readonly HashSet<string> Keys = new(StringComparer.Ordinal)
    {
        "build", "app",
        /* the device */
        "os", "browser", "gpu", "memoryGb", "cores", "touch", "screenW", "screenH", "dpr", "net", "downMbit", "saveData", "offline",
        /* the load */
        "totalMs", "sinceOpenMs", "worldMs", "mapMs", "progressMs", "drawMs", "buildMs", "phase", "entries", "cards", "towers", "regions",
        "codeN", "codeMs", "codeKb", "codeMaxMs", "apiN", "apiMs", "apiKb", "apiMaxMs", "imageN", "imageMs", "imageKb", "imageMaxMs",
        /* the picture */
        "mode", "choice", "notice", "tier", "tierWhy", "compileMs", "firstFrameMs", "triangles", "calls", "samples", "canvasW", "canvasH", "heapMb",
        /* moving */
        "frames", "frameAvg", "frameP50", "frameP95", "frameMax", "slowShare", "draws", "drawAvg", "drawP95", "drawMax", "msMoving", "msSharp", "pace", "plain",
        "longN", "longMs", "longMax", "tapN", "tapMax", "tapWait", "tapWork", "seconds",
        /* what blocked the page: named calculations and program files, before the load (early…), during it and while moving */
        "beforeMs", "paintMs", "codeReadyMs", "layoutMs",
        "heavy1", "heavy2", "heavy3", "heavy4", "heavy5", "heavyOther", "block1", "block2", "block3", "block4", "block5",
        "earlyN", "earlyMs", "earlyMax", "early1", "early2", "early3", "early4", "earlyOther", "earlyBlock1", "earlyBlock2", "earlyBlock3", "earlyBlock4",
        /* what went wrong */
        "why", "detail"
    };

    [GeneratedRegex(@"[^\p{L}\p{N} .,:;()\[\]_+\-*/=#%<>'""]")]
    private static partial Regex Odd();

    [GeneratedRegex(@"^[a-z0-9-]{1,24}$")]
    private static partial Regex Word();

    public static void Map(WebApplication app)
    {
        app.MapPost("/telemetry/map", async Task<IResult> (HttpContext ctx, Db db) =>
        {
            try { return await SaveAsync(ctx, db); }
            catch (SqlException e) when (e.Number == NoTable) { return Results.NoContent(); }
        });
        app.MapGet("/telemetry/map", async (HttpContext ctx, Db db) =>
        {
            try { await ListAsync(ctx, db); }
            catch (SqlException e) when (e.Number == NoTable) { await ctx.Response.WriteAsJsonAsync(new { days = 0, reports = Array.Empty<object>() }, ctx.RequestAborted); }
        });
    }

    /// <summary>"Invalid object name": the service runs before 0164 was applied, or after its down step. The map must not notice.</summary>
    private const int NoTable = 208;

    /* -- One report ------------------------------------------------------------------- */

    private static async Task<IResult> SaveAsync(HttpContext ctx, Db db)
    {
        if (ctx.Request.ContentLength is > MaxBytes) return Results.StatusCode(StatusCodes.Status413PayloadTooLarge);
        if (!Allowed(ctx)) return Results.StatusCode(StatusCodes.Status429TooManyRequests);

        var raw = await ReadAsync(ctx);
        if (raw is null || Clean(raw) is not { } report) return Results.BadRequest();

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        await using var command = new SqlCommand("""
            IF (SELECT COUNT(*) FROM app.map_telemetry WHERE at > DATEADD(day, -1, SYSDATETIMEOFFSET())) < @most
                INSERT INTO app.map_telemetry (at, visit, kind, problem, body) VALUES (SYSDATETIMEOFFSET(), @visit, @kind, @problem, @body);
            """, connection);
        command.Parameters.AddWithValue("@most", PerDayAll);
        command.Parameters.AddWithValue("@visit", report.Visit);
        command.Parameters.AddWithValue("@kind", report.Kind);
        command.Parameters.AddWithValue("@problem", report.Problem);
        command.Parameters.AddWithValue("@body", report.Body);
        await command.ExecuteNonQueryAsync(ctx.RequestAborted);

        /* Now and then the old ones go; no clock of its own for so little. */
        if (Random.Shared.Next(50) == 0)
        {
            await using var old = new SqlCommand("DELETE TOP (5000) FROM app.map_telemetry WHERE at < DATEADD(day, -@keep, SYSDATETIMEOFFSET());", connection);
            old.Parameters.AddWithValue("@keep", KeepDays);
            await old.ExecuteNonQueryAsync(ctx.RequestAborted);
        }

        return Results.NoContent();
    }

    private static async Task<byte[]?> ReadAsync(HttpContext ctx)
    {
        var buffer = new byte[MaxBytes + 1];
        var length = 0;
        int read;
        while (length < buffer.Length && (read = await ctx.Request.Body.ReadAsync(buffer.AsMemory(length), ctx.RequestAborted)) > 0) length += read;
        return length is 0 or > MaxBytes ? null : buffer[..length];
    }

    public sealed record Report(Guid Visit, string Kind, string Problem, string Body);

    /// <summary>The report rebuilt from what is known; <c>null</c>: not a report.</summary>
    public static Report? Clean(byte[] raw)
    {
        try
        {
            using var document = JsonDocument.Parse(raw);
            var root = document.RootElement;
            if (root.ValueKind != JsonValueKind.Object) return null;
            if (!root.TryGetProperty("visit", out var v) || v.ValueKind != JsonValueKind.String || !Guid.TryParse(v.GetString(), out var visit)) return null;
            if (!root.TryGetProperty("kind", out var k) || k.ValueKind != JsonValueKind.String || !Kinds.Contains(k.GetString()!)) return null;
            var problem = root.TryGetProperty("problem", out var p) && p.ValueKind == JsonValueKind.String && Word().IsMatch(p.GetString()!) ? p.GetString()! : "none";

            using var stream = new MemoryStream();
            using (var writer = new Utf8JsonWriter(stream))
            {
                writer.WriteStartObject();
                var seen = new HashSet<string>(StringComparer.Ordinal);
                foreach (var field in root.EnumerateObject())
                {
                    if (!Keys.Contains(field.Name) || !seen.Add(field.Name)) continue;
                    switch (field.Value.ValueKind)
                    {
                        case JsonValueKind.Number when field.Value.TryGetDouble(out var n) && double.IsFinite(n) && Math.Abs(n) < 1e10:
                            writer.WriteNumber(field.Name, Math.Round(n, 1));
                            break;
                        case JsonValueKind.True: writer.WriteBoolean(field.Name, true); break;
                        case JsonValueKind.False: writer.WriteBoolean(field.Name, false); break;
                        case JsonValueKind.String:
                            var text = Odd().Replace(field.Value.GetString()!, " ").Replace("//", " ");
                            writer.WriteString(field.Name, text.Length > 120 ? text[..120] : text);
                            break;
                    }
                }
                writer.WriteEndObject();
            }

            var body = Encoding.UTF8.GetString(stream.ToArray());
            return body.Length > MaxBody ? null : new Report(visit, k.GetString()!, problem, body);
        }
        catch (Exception e) when (e is JsonException or InvalidOperationException) { return null; }
    }

    /* -- For everybody ---------------------------------------------------------------- */

    private static async Task ListAsync(HttpContext ctx, Db db)
    {
        var days = int.TryParse(ctx.Request.Query["days"], out var d) ? Math.Clamp(d, 1, KeepDays) : 7;

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        await using var command = new SqlCommand("""
            SELECT TOP (@rows) id, at, visit, kind, problem, body FROM app.map_telemetry
            WHERE at > DATEADD(day, -@days, SYSDATETIMEOFFSET()) ORDER BY id DESC;
            """, connection);
        command.Parameters.AddWithValue("@rows", MaxRows);
        command.Parameters.AddWithValue("@days", days);

        var reports = new List<object>();
        await using (var reader = await command.ExecuteReaderAsync(ctx.RequestAborted))
            while (await reader.ReadAsync(ctx.RequestAborted))
                reports.Add(new
                {
                    id = reader.GetInt64(0),
                    at = reader.GetDateTimeOffset(1),
                    visit = Ids.ToText(reader.GetGuid(2)),
                    kind = reader.GetString(3),
                    problem = reader.GetString(4),
                    body = JsonSerializer.Deserialize<JsonElement>(reader.GetString(5))
                });

        ctx.Response.Headers.CacheControl = "no-store";
        await ctx.Response.WriteAsJsonAsync(new { days, reports }, ctx.RequestAborted);
    }

    /* -- Against masses --------------------------------------------------------------- */

    private static readonly ConcurrentDictionary<string, (DateTimeOffset From, int Count)> Recent = new();

    /// <summary>At most <see cref="PerHour"/> per address and hour (a whole class sits behind one address), in memory only.</summary>
    private static bool Allowed(HttpContext ctx)
    {
        var now = DateTimeOffset.UtcNow;
        if (Recent.Count > 2000)
            foreach (var (key, had) in Recent)
                if (had.From < now.AddHours(-1)) Recent.TryRemove(key, out _);

        var entry = Recent.AddOrUpdate(ctx.Connection.RemoteIpAddress?.ToString() ?? "?", _ => (now, 1),
            (_, had) => had.From < now.AddHours(-1) ? (now, 1) : (had.From, had.Count + 1));
        return entry.Count <= PerHour;
    }
}
