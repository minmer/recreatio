using System.Data;
using System.Globalization;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0172, block "fetching" — TEMPLATES FOR WEBSITES: from which website a passage can be read, on the reader's own device.
///
/// <code>
///   GET    /library/fetch-sources                     everybody: what is for them
///   PUT    /workspace/fetch-sources/{key}             the operator writes one (with the version they saw)
///   DELETE /workspace/fetch-sources/{key}?version=    … takes one away
///   POST   /workspace/fetch-sources/{key}/check       … says what the small check found
/// </code>
///
/// <para>
/// <b>This service never asks any of these websites and never passes a text on.</b> It keeps addresses and rules, and gives everybody only what is for
/// them: how a source is read goes to the operator alone, unless the source is allowed for everybody AND its last check was right. All others get its
/// name and its link. The rules for hosts and addresses are the same as in the app (<c>library/fetch/template.ts</c>), with the same examples in both checks.
/// </para>
/// </summary>
public static partial class FetchSources
{
    public const int MaxBody = 64 * 1024;
    private const string NotOpened = "Only the switch opens a website for everybody.";
    public const int MaxSources = 60;
    private const int MaxSays = 4000;

    public static void Map(WebApplication app)
    {
        app.MapGet("/library/fetch-sources", ListAsync);
        app.MapPut("/workspace/fetch-sources/{key}", WriteAsync);
        app.MapDelete("/workspace/fetch-sources/{key}", RemoveAsync);
        app.MapPost("/workspace/fetch-sources/{key}/check", CheckedAsync);
    }

    /// <param name="Open">The operator's own switch: this source is from now on for everybody. Without it no writing opens one (a file that is brought, a template that is edited).</param>
    public sealed record WriteRequest(JsonObject? Body, int? Position, int? Version, bool? Open = null);
    public sealed record CheckRequest(bool? Ok, int? Version, JsonArray? Rows, JsonArray? Expects);

    /* -- What a template may say ------------------------------------------------------------------------------------- */

    [GeneratedRegex(@"\A[a-z0-9][a-z0-9-]{1,39}\z")] private static partial Regex Key();
    [GeneratedRegex(@"\A(?=.{4,100}\z)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}\z")] private static partial Regex Host();
    [GeneratedRegex(@"(?:\A|\.)(?:localhost|local|internal|intranet|lan|home|corp|private|arpa|onion|box|(?:nip|sslip|xip)\.io|localtest\.me|lvh\.me|recreatio\.pl)\z")] private static partial Regex Inner();
    [GeneratedRegex("[\\s\\\\<>\"^`|\\u0000-\\u001f\\u007f]")] private static partial Regex Strange();
    [GeneratedRegex(@"/\.\.?(?:/|\z)")] private static partial Regex Up();
    [GeneratedRegex(@"\{([^{}]*)\}")] private static partial Regex Hole();
    [GeneratedRegex(@"\A\d{4}-\d\d-\d\d\z")] private static partial Regex Day();
    private static readonly HashSet<string> Holes = ["book", "c", "v", "verses", "page", "title", "author", "yy", "yyyy", "mm", "dd", "roman", "hour", "office"];

    internal static bool SiteOk(string site) => Host().IsMatch(site) && !Inner().IsMatch(site);

    /// <summary>Who answers for a name; a check puts its own answer here.</summary>
    internal static Func<string, CancellationToken, Task<IPAddress[]>> Addresses = Dns.GetHostAddressesAsync;

    /// <summary>
    /// Does this name lead into somebody's own network (this machine, a router, a neighbour)? Asked once, when a template is written; the website itself is not
    /// asked. A name nobody knows, or no answer within three seconds, is let through: https and the check on the operator's device still stand before it.
    /// </summary>
    private static async Task<bool> LeadsInsideAsync(string site, CancellationToken ct)
    {
        using var soon = CancellationTokenSource.CreateLinkedTokenSource(ct);
        soon.CancelAfter(TimeSpan.FromSeconds(3));
        try { return (await Addresses(site, soon.Token)).Any(IsInner); }
        catch (Exception e) when (e is SocketException or OperationCanceledException && !ct.IsCancellationRequested) { return false; }
    }

    internal static bool IsInner(IPAddress address)
    {
        if (address.IsIPv4MappedToIPv6) address = address.MapToIPv4();
        if (IPAddress.IsLoopback(address)) return true;
        var b = address.GetAddressBytes();
        if (b.Length == 16) return address.IsIPv6LinkLocal || address.IsIPv6SiteLocal || (b[0] & 0xfe) == 0xfc || address.Equals(IPAddress.IPv6Any);
        return b[0] is 0 or 10 or 127 or >= 224 || b[0] == 172 && b[1] is >= 16 and <= 31 || b[0] == 192 && b[1] == 168 || b[0] == 169 && b[1] == 254 || b[0] == 100 && b[1] is >= 64 and <= 127;
    }

    /// <summary>An address of a template: https, the one host, and holes only behind it.</summary>
    internal static bool AddressOk(string address, string site) =>
        address.Length <= 500 && address.StartsWith($"https://{site}/", StringComparison.Ordinal) && !Strange().IsMatch(address) && !Up().IsMatch(address)
        && Hole().Matches(address).All(m => Holes.Contains(m.Groups[1].Value)) && !Hole().Replace(address, "").Any(c => c is '{' or '}')
        && Uri.TryCreate(Hole().Replace(address, "1"), UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps && uri.Host == site && uri.IsDefaultPort && uri.UserInfo.Length == 0;

    /// <summary>The first field that is not right; <c>null</c>: the template may be kept.</summary>
    internal static string? Fault(JsonObject body)
    {
        /* The same name twice in one object shows only when somebody looks into it. */
        try { return FirstFault(body); } catch (ArgumentException) { return "form"; }
    }

    private static string? FirstFault(JsonObject body)
    {
        static string? text(JsonNode? node) => node is JsonValue v && v.TryGetValue<string>(out var s) ? s.Trim() : null;
        if (Encoding.UTF8.GetByteCount(body.ToJsonString()) > MaxBody) return "size";
        if (text(body["key"]) is not { } key || !Key().IsMatch(key)) return "key";
        if (text(body["site"]) is not { } site || !SiteOk(site)) return "site";
        if (body["of"] is not null && text(body["of"]) is not ("bible" or "work" or "office")) return "of";
        var use = text(body["use"]);
        if (use is not ("link" or "me" or "allowed")) return "use";
        foreach (var name in new[] { "name", "edition" }) if (text(body[name]) is not { Length: > 0 and <= 300 }) return name;
        if (text(body["link"]) is not { } link || !AddressOk(link, site)) return "link";
        if (body["home"] is { } home && (text(home) is not { } h || !AddressOk(h, site))) return "home";
        if (use == "allowed" && !(body["allowed"] is JsonObject a && text(a["by"]) is { Length: > 0 and <= 300 } && text(a["on"]) is { } on && Day().IsMatch(on))) return "allowed";
        if (body["listen"] is JsonValue l && l.TryGetValue<bool>(out var listens) && listens && use != "link") return "use";
        if (body["works"] is { } works)
        {
            if (works is not JsonArray { Count: <= 400 } list) return "works";
            foreach (var work in list) if (work is not JsonObject w || w["home"] is { } at && (text(at) is not { } wh || !AddressOk(wh, site))) return "works";
        }
        if (body["read"] is { } read)
        {
            if (read is not JsonObject r) return "read";
            if (text(r["url"]) is not { } url || !AddressOk(url, site)) return "read.url";
            if (text(r["way"]) is not ("browser" or "app")) return "read.way";
        }
        return null;
    }

    /* -- Reading ----------------------------------------------------------------------------------------------------- */

    private static async Task<bool> IsOperatorAsync(HttpContext ctx, Db db, SqlConnection connection, IConfiguration config)
    {
        if (await Auth.WhoAsync(ctx, db) is not { } who) return false;
        return await Reports.OperatorRoleAsync(connection, config, ctx.RequestAborted) is { } role
            && (await Workspace.RolesOfAsync(connection, who.AccountId, ctx.RequestAborted)).Any(r => r.Id == role);
    }

    /// <summary>What somebody who is not the operator gets of a template: all of it only where it is allowed and was found right; else its name and its link.</summary>
    internal static JsonObject ForOthers(JsonObject body, bool right)
    {
        var allowed = (string?)body["use"] == "allowed";
        if (body["allowed"] is JsonObject a) a["by"] = "operator";
        body.Remove("expects");
        if (allowed && right) return body;
        body["use"] = "link";
        body.Remove("read");
        body.Remove("allowed");
        return body;
    }

    private static async Task ListAsync(HttpContext ctx, Db db, IConfiguration config)
    {
        ctx.Response.Headers.CacheControl = "no-store";
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await Schema.FetchSourcesAsync(connection, ctx.RequestAborted)) { await ctx.Response.WriteAsJsonAsync(new { served = false, @operator = false, sources = Array.Empty<object>() }); return; }

        var mine = await IsOperatorAsync(ctx, db, connection, config);
        var sources = new JsonArray();
        await using (var cmd = new SqlCommand("SELECT body, version, check_ok, checked_at, check_says, position FROM app.fetch_source ORDER BY position, source_key;", connection))
        await using (var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted))
        {
            while (await reader.ReadAsync(ctx.RequestAborted))
            {
                if (JsonNode.Parse(reader.GetString(0)) is not JsonObject body) continue;
                bool? right = reader.IsDBNull(2) ? null : reader.GetBoolean(2);
                if (!mine) body = ForOthers(body, right == true);
                if (right is { } r && (mine || body["read"] is not null)) body["checked"] = new JsonObject { ["ok"] = r, ["at"] = reader.IsDBNull(3) ? "" : reader.GetDateTimeOffset(3).UtcDateTime.ToString("O", CultureInfo.InvariantCulture) };
                var row = new JsonObject { ["body"] = body };
                if (mine)
                {
                    row["version"] = reader.GetInt32(1);
                    row["position"] = reader.GetInt32(5);
                    row["says"] = reader.IsDBNull(4) ? null : JsonNode.Parse(reader.GetString(4));
                }
                sources.Add(row);
            }
        }
        await ctx.Response.WriteAsJsonAsync(new { served = true, @operator = mine, sources });
    }

    /* -- Writing: the operator ----------------------------------------------------------------------------------------- */

    private static async Task WriteAsync(HttpContext ctx, string key, Db db, IConfiguration config)
    {
        ctx.Response.Headers.CacheControl = "no-store";
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await Reports.AsOperatorAsync(ctx, db, connection, config) is null) return;
        if (!await ServedAsync(ctx, connection) || await BodyAsync<WriteRequest>(ctx) is not { } asked) return;
        if (asked.Body is not { } body) { await FailAsync(ctx, 400, "form", "There is no template."); return; }
        if (Fault(body) is { } fault) { await FailAsync(ctx, 400, fault, $"The template is not right: {fault}."); return; }
        if ((string?)body["key"] != key) { await FailAsync(ctx, 400, "key", "The template has another name than its address."); return; }
        if (await LeadsInsideAsync(((string)body["site"]!).Trim(), ctx.RequestAborted)) { await FailAsync(ctx, 400, "site", "The template is not right: this name leads to an address inside a network."); return; }
        body.Remove("checked");

        /* A template that is changed has not been checked: everybody but the operator gets the link until it was. */
        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(IsolationLevel.Serializable, ctx.RequestAborted);
        if (asked.Open != true && (string?)body["use"] == "allowed" && !await OpenAlreadyAsync(connection, tx, key, ctx.RequestAborted)) { await FailAsync(ctx, 409, "open", NotOpened); return; }
        await using var cmd = new SqlCommand("""
            DECLARE @had int = (SELECT version FROM app.fetch_source WITH (UPDLOCK, HOLDLOCK) WHERE source_key = @key), @all int = (SELECT COUNT(*) FROM app.fetch_source WITH (UPDLOCK, HOLDLOCK));
            IF ISNULL(@had, 0) <> @seen SELECT -1;
            ELSE IF @had IS NULL AND @all >= @most SELECT -2;
            ELSE IF @had IS NULL
            BEGIN
                INSERT INTO app.fetch_source (source_key, position, body, version, changed_at) VALUES (@key, ISNULL(@position, ISNULL((SELECT MAX(position) FROM app.fetch_source), 0) + 1), @body, 1, @now);
                SELECT 1;
            END
            ELSE
            BEGIN
                UPDATE app.fetch_source SET body = @body, position = ISNULL(@position, position), version = @had + 1, check_ok = NULL, checked_at = NULL, check_says = NULL, changed_at = @now WHERE source_key = @key;
                SELECT @had + 1;
            END;
            """, connection, tx);
        cmd.Parameters.AddWithValue("@key", key);
        cmd.Parameters.AddWithValue("@seen", asked.Version ?? 0);
        cmd.Parameters.AddWithValue("@most", MaxSources);
        cmd.Parameters.Add("@position", SqlDbType.Int).Value = asked.Position is { } p ? Math.Clamp(p, 0, 10_000) : DBNull.Value;
        cmd.Parameters.Add("@body", SqlDbType.NVarChar, -1).Value = body.ToJsonString();
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        var said = (int)(await cmd.ExecuteScalarAsync(ctx.RequestAborted))!;
        await tx.CommitAsync(ctx.RequestAborted);
        if (said == -1) { await FailAsync(ctx, 409, "changed", "The template was changed in the meantime."); return; }
        if (said == -2) { await FailAsync(ctx, 409, "many", $"There are already {MaxSources} templates."); return; }
        await ctx.Response.WriteAsJsonAsync(new { version = said });
    }

    private static async Task<bool> OpenAlreadyAsync(SqlConnection connection, SqlTransaction tx, string key, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT body FROM app.fetch_source WITH (UPDLOCK, HOLDLOCK) WHERE source_key = @key;", connection, tx);
        cmd.Parameters.AddWithValue("@key", key);
        return await cmd.ExecuteScalarAsync(ct) is string had && JsonNode.Parse(had) is JsonObject body && (string?)body["use"] == "allowed";
    }

    private static async Task RemoveAsync(HttpContext ctx, string key, int? version, Db db, IConfiguration config)
    {
        ctx.Response.Headers.CacheControl = "no-store";
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await Reports.AsOperatorAsync(ctx, db, connection, config) is null) return;
        if (!await ServedAsync(ctx, connection)) return;
        await using var cmd = new SqlCommand("DELETE FROM app.fetch_source WHERE source_key = @key AND version = @seen;", connection);
        cmd.Parameters.AddWithValue("@key", key);
        cmd.Parameters.AddWithValue("@seen", version ?? 0);
        if (await cmd.ExecuteNonQueryAsync(ctx.RequestAborted) == 0) { await FailAsync(ctx, 409, "changed", "The template was changed in the meantime."); return; }
        await ctx.Response.WriteAsJsonAsync(new { removed = true });
    }

    /// <summary>What the check on the operator's device found. It changes nothing of the template but what it expects, when the operator says so.</summary>
    private static async Task CheckedAsync(HttpContext ctx, string key, Db db, IConfiguration config)
    {
        ctx.Response.Headers.CacheControl = "no-store";
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await Reports.AsOperatorAsync(ctx, db, connection, config) is null) return;
        if (!await ServedAsync(ctx, connection) || await BodyAsync<CheckRequest>(ctx) is not { } asked) return;
        if (asked.Ok is not { } right || asked.Version is not { } seen) { await FailAsync(ctx, 400, "form", "What the check found is missing."); return; }
        if (Rows(asked.Rows, 40) is not { } rows || rows.ToJsonString() is not { Length: <= MaxSays } says) { await FailAsync(ctx, 400, "size", "What the check found is too long."); return; }
        JsonArray? expects = null;
        if (asked.Expects is not null && (expects = Expected(asked.Expects)) is null) { await FailAsync(ctx, 400, "expects", "What is expected cannot be read."); return; }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(IsolationLevel.Serializable, ctx.RequestAborted);
        string? had;
        await using (var read = new SqlCommand("SELECT body FROM app.fetch_source WITH (UPDLOCK, HOLDLOCK) WHERE source_key = @key AND version = @seen;", connection, tx))
        {
            read.Parameters.AddWithValue("@key", key);
            read.Parameters.AddWithValue("@seen", seen);
            had = await read.ExecuteScalarAsync(ctx.RequestAborted) as string;
        }
        if (had is null || JsonNode.Parse(had) is not JsonObject body) { await FailAsync(ctx, 409, "changed", "The template was changed in the meantime."); return; }
        if (expects is not null) body["expects"] = expects;
        if (Fault(body) is { } fault) { await FailAsync(ctx, 400, fault, $"The template is not right: {fault}."); return; }
        await using (var cmd = new SqlCommand("UPDATE app.fetch_source SET body = @body, version = version + 1, check_ok = @ok, checked_at = @now, check_says = @says WHERE source_key = @key;", connection, tx))
        {
            cmd.Parameters.AddWithValue("@key", key);
            cmd.Parameters.Add("@body", SqlDbType.NVarChar, -1).Value = body.ToJsonString();
            cmd.Parameters.AddWithValue("@ok", right);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            cmd.Parameters.Add("@says", SqlDbType.NVarChar, MaxSays).Value = says;
            await cmd.ExecuteNonQueryAsync(ctx.RequestAborted);
        }
        await tx.CommitAsync(ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { version = seen + 1 });
    }

    /// <summary>The rows of a check: a place, a state, a reason. Anything else that came along is not kept, so no text can get in here.</summary>
    private static JsonArray? Rows(JsonArray? rows, int most)
    {
        var kept = new JsonArray();
        if (rows is null) return kept;
        if (rows.Count > most) return null;
        foreach (var row in rows)
        {
            if (row is not JsonObject r || Word(r["place"], 80) is not { } place || Word(r["state"], 12) is not { } state) return null;
            var one = new JsonObject { ["place"] = place, ["state"] = state };
            if (Word(r["why"], 12) is { } why) one["why"] = why;
            kept.Add(one);
        }
        return kept;
    }

    private static JsonArray? Expected(JsonArray rows)
    {
        if (rows.Count > 40) return null;
        var kept = new JsonArray();
        foreach (var row in rows)
        {
            if (row is not JsonObject r || Word(r["place"], 80) is not { } place || Word(r["mark"], 16) is not { } mark || !mark.All(char.IsAsciiHexDigitLower)) return null;
            if (Number(r["verses"]) is not { } verses || Number(r["letters"]) is not { } letters) return null;
            kept.Add(new JsonObject { ["place"] = place, ["verses"] = verses, ["letters"] = letters, ["mark"] = mark });
        }
        return kept;
    }

    private static string? Word(JsonNode? node, int most) => node is JsonValue v && v.TryGetValue<string>(out var s) && s.Length > 0 && s.Length <= most ? s : null;
    private static int? Number(JsonNode? node) => node is JsonValue v && v.TryGetValue<int>(out var n) && n is >= 0 and <= 1_000_000 ? n : null;

    /* -- Small things ---------------------------------------------------------------------------------------------------- */

    private static async Task<bool> ServedAsync(HttpContext ctx, SqlConnection connection)
    {
        if (await Schema.FetchSourcesAsync(connection, ctx.RequestAborted)) return true;
        await FailAsync(ctx, 503, "later", "This database does not know templates for websites yet (0172).");
        return false;
    }

    private static async Task<T?> BodyAsync<T>(HttpContext ctx) where T : class
    {
        if (ctx.Request.ContentLength is null or > MaxBody * 2) { await FailAsync(ctx, 413, "size", "That is too large."); return null; }
        try
        {
            if (await ctx.Request.ReadFromJsonAsync<T>(ctx.RequestAborted) is { } body) return body;
        }
        catch (JsonException) { /* the same answer as an empty one */ }
        catch (InvalidOperationException) { /* no JSON at all */ }
        await FailAsync(ctx, 400, "form", "This cannot be read.");
        return null;
    }

    private static Task FailAsync(HttpContext ctx, int status, string verdict, string message)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message, verdict }, ctx.RequestAborted);
    }
}
