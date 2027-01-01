using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Kernel;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-21 (Eigentümer: „auch wenn ich nicht angemeldet bin … eine vorübergehende Sitzung mit einem QR-Code; die Schlüssel leben
/// zwei Stunden; entsteht ein neuer, ist der alte von selbst gelöscht") — DIE VORÜBERGEHENDE SITZUNG (0147) hinter dem Baustein
/// <c>cogita-play</c>.
///
/// <code>
///   anlegen     POST /cogita/play — ohne Konto; der Baustein muss auf einer Seite stehen, eine Gruppe erlauben und diese Baza nennen,
///               und wer ruft, muss die Baza lesen dürfen (öffentlich, Konto oder Link)
///   führen      das Geheimnis des Gastgebers (Kopf X-Cogita-Host) — der Dienst hält nur seinen Abdruck. Niemand sonst führt sie,
///               auch nicht, wer im Bereich schreibt: den Schlüssel der Sitzung haben nur ihr Browser und der QR
///   zwei Stunden  <c>ends_at</c> steht beim Anlegen fest und wird nie länger; danach gibt es sie nicht mehr (404), der Takt löscht sie
///   eine neue   nennt die vorige und ihr Geheimnis: die vorige wird gleich gelöscht, ihre Geräte sehen das Ende
/// </code>
///
/// Eine Sitzung ohne Gastgeberrolle IST vorübergehend — so läuft der Dienst auch, bevor 0147 eingespielt ist.
/// </summary>
public static partial class Cogita
{
    public const string HostHeader = "X-Cogita-Host";
    public const string PlayPart = "cogita-play";
    /// <summary>„Wybór nauki": seine Wege können Sitzungen sein (<c>pages/parts/choose.tsx</c>).</summary>
    public const string ChoosePart = "cogita-choose";

    /// <summary>So lange lebt eine vorübergehende Sitzung.</summary>
    public static readonly TimeSpan TemporaryFor = TimeSpan.FromHours(2);

    /// <summary>So viele zugleich je Baustein — eine ganze Schule, kein Missbrauch.</summary>
    private const int MaxTemporaryPerModule = 200;
    /// <summary>So viele legt eine Adresse in zehn Minuten an (eine Klasse teilt sich oft eine).</summary>
    private const int MaxTemporaryPerAddress = 60;
    /// <summary>Was eine vorübergehende Sitzung höchstens fasst — sie gehört niemandem, der dafür einsteht.</summary>
    private const int MaxTemporaryEvents = 12_000;
    private const long MaxTemporaryBytes = 24L * 1024 * 1024;

    private static readonly ConcurrentDictionary<string, (DateTime Window, int Count)> TemporaryCalls = new(StringComparer.Ordinal);

    private static void MapTemporary(WebApplication app)
    {
        app.MapPost("/cogita/play", CreateTemporaryAsync);
        app.MapDelete("/cogita/play/{id:guid}", DeleteTemporaryAsync);
    }

    /// <summary>Gehört das Geheimnis zum Abdruck? 32–128 Zeichen Base64url, in fester Zeit verglichen.</summary>
    public static bool HostMatches(byte[]? hash, string? secret)
    {
        var s = (secret ?? string.Empty).Trim();
        if (hash is not { Length: 32 } || s.Length is < 32 or > 128) return false;
        return CryptographicOperations.FixedTimeEquals(SHA256.HashData(Encoding.UTF8.GetBytes(s)), hash);
    }

    /// <summary>
    /// BIETET DIESER BAUSTEIN EINE GRUPPE AN — über diese Baza? Ist seine Einstellung versiegelt (eine Seite nur mit Zugang, 0121), kann
    /// der Dienst sie nicht lesen; dann zählt die Art, und dass der Rufer die Baza liest. (geprüft ohne Datenbank)
    /// 2026-12-21 — auch „Wybór nauki" (<c>cogita-choose</c>): wenn einer seiner Wege eine Sitzung ist, die eine Gruppe zulässt.
    /// </summary>
    public static bool OffersGroup(string kind, string? config, Guid library)
    {
        if (kind is not (PlayPart or ChoosePart) || string.IsNullOrWhiteSpace(config)) return false;
        try
        {
            using var doc = JsonDocument.Parse(config);
            if (doc.RootElement.ValueKind != JsonValueKind.Object) return false;
            if (!doc.RootElement.TryGetProperty("library", out var l) || l.ValueKind != JsonValueKind.String) return false;
            if (!Guid.TryParse(l.GetString(), out var named) || named != library) return false;
            if (kind == ChoosePart) return doc.RootElement.TryGetProperty("items", out var items) && HasGroupSession(items);
            return !AloneOnly(doc.RootElement);
        }
        catch (JsonException) { return Page.IsEnvelope(config); }
    }

    private static bool AloneOnly(JsonElement settings) => settings.TryGetProperty("modes", out var m) && m.ValueKind == JsonValueKind.String && m.GetString() == "alone";

    /// <summary>Die Wege von „Wybór nauki" (<c>chooseModel.ts</c>, <c>readWays</c>): eine JSON-Liste, meist als Zeichenkette gespeichert, oder von Hand eine Zeile je Weg.</summary>
    private static bool HasGroupSession(JsonElement items)
    {
        if (items.ValueKind == JsonValueKind.Array) return items.EnumerateArray().Any(IsGroupSession);
        if (items.ValueKind == JsonValueKind.Object) return IsGroupSession(items);
        if (items.ValueKind != JsonValueKind.String) return false;
        var said = items.GetString()!;
        try
        {
            using var list = JsonDocument.Parse(said);
            return list.RootElement.ValueKind != JsonValueKind.String && HasGroupSession(list.RootElement);
        }
        catch (JsonException) { return said.Split([',', '\n']).Any(IsSessionWord); }
    }

    private static bool IsGroupSession(JsonElement way)
    {
        if (way.ValueKind == JsonValueKind.String) return IsSessionWord(way.GetString()!);
        if (way.ValueKind != JsonValueKind.Object || !way.TryGetProperty("item", out var item) || item.ValueKind != JsonValueKind.String || !IsSessionWord(item.GetString()!)) return false;
        return !(way.TryGetProperty("settings", out var s) && s.ValueKind == JsonValueKind.Object && AloneOnly(s));
    }

    private static bool IsSessionWord(string item) => item.Split(':')[0].Trim().ToLowerInvariant() is "session" or "contest" or "live";

    /// <summary>Wer an eine vorübergehende Sitzung darf: der Gastgeber mit seinem Geheimnis, wer das Geheimnis des Links oder den Code hat — und nur bis zu ihrem Ende.</summary>
    private static async Task<Presence?> TemporaryPresenceAsync(SqlConnection connection, SessionRow session, Credentials cred, CancellationToken ct)
    {
        if (Over(session)) return null;
        if (!string.IsNullOrWhiteSpace(cred.Host) && HostMatches(await HostHashAsync(connection, session.Id, ct), cred.Host))
            return new Presence(session, true, null, [], null, false);
        return session.State != "closed" && JoinMatches(session, cred.Join) ? new Presence(session, false, null, [], null, true) : null;
    }

    /// <summary>Vorübergehend und um?</summary>
    internal static bool Over(SessionRow s) => s.HostRoleId is null && (s.EndsAt is null || s.EndsAt <= DateTimeOffset.UtcNow);

    private static async Task<byte[]?> HostHashAsync(SqlConnection connection, Guid session, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT host_sha256 FROM app.cogita_session_temporary WHERE session_id = @id;", connection);
        cmd.Parameters.AddWithValue("@id", session);
        return await cmd.ExecuteScalarAsync(ct) as byte[];
    }

    /// <summary>Hat diese Sitzung noch Platz? Nur für vorübergehende.</summary>
    private static async Task<bool> TemporaryFullAsync(SqlConnection connection, Guid session, long adding, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT COUNT(*), COALESCE(SUM(CAST(COALESCE(DATALENGTH(sealed), 0) + COALESCE(DATALENGTH(plain), 0) AS bigint)), 0)
            FROM app.cogita_session_event WHERE session_id = @id;
            """, connection);
        cmd.Parameters.AddWithValue("@id", session);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        await reader.ReadAsync(ct);
        return reader.GetInt32(0) >= MaxTemporaryEvents || reader.GetInt64(1) + adding > MaxTemporaryBytes;
    }

    private static bool TooOften(HttpContext ctx)
    {
        var now = DateTime.UtcNow;
        var window = TimeSpan.FromMinutes(10);
        var who = ctx.Connection.RemoteIpAddress?.ToString() ?? "?";
        var count = TemporaryCalls.AddOrUpdate(who, (now, 1), (_, was) => now - was.Window > window ? (now, 1) : (was.Window, was.Count + 1)).Count;
        if (TemporaryCalls.Count > 10_000)
            foreach (var old in TemporaryCalls.Where(p => now - p.Value.Window > window).ToList()) TemporaryCalls.TryRemove(old.Key, out _);
        return count > MaxTemporaryPerAddress;
    }

    /// <summary>Kennung, Titel (versiegelt) und beide Abdrücke kommen aus dem Browser; <c>PreviousId</c>/<c>PreviousHost</c>: seine vorige, die jetzt geht.</summary>
    public sealed record TemporaryRequest(
        string? SessionId, string? ModuleId, string? LibraryId, string? TitleSealed, string? HostHash, string? JoinHash, string? PreviousId, string? PreviousHost);

    private static async Task CreateTemporaryAsync(HttpContext ctx, Db db, IHubContext<CogitaHub> hub, TemporaryRequest body)
    {
        var ct = ctx.RequestAborted;
        ctx.Response.Headers.CacheControl = "no-store";
        if (!Guid.TryParse(body.SessionId, out var id) || !Guid.TryParse(body.ModuleId, out var module) || !Guid.TryParse(body.LibraryId, out var library)
            || !Blob(body.HostHash, 32, out var hostHash) || hostHash.Length != 32
            || !Blob(body.JoinHash, 32, out var joinHash) || joinHash.Length != 32
            || !Blob(body.TitleSealed, MaxTitle, out var title))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna sesja.");
            return;
        }
        if (TooOften(ctx))
        {
            ctx.Response.Headers.RetryAfter = "600";
            await Fail(ctx, StatusCodes.Status429TooManyRequests, "Za dużo nowych sesji naraz — spróbuj za kilka minut.");
            return;
        }

        await using var connection = await db.OpenAsync(ct);

        /* 1. Der Baustein: steht auf einer Seite, ist nicht gesperrt, bietet eine Gruppe über diese Baza an. */
        string? kind = null, config = null;
        await using (var find = new SqlCommand($"""
            SELECT TOP 1 COALESCE(m.kind, p.kind), COALESCE(m.config, p.config)
            FROM app.slug_part p LEFT JOIN app.module m ON m.id = p.module_id
            WHERE (p.module_id = @module OR p.id = @module) AND NOT {Takedowns.PartBlocked("p")} AND NOT {Takedowns.Exists("page", "p.slug_id")};
            """, connection))
        {
            find.Parameters.AddWithValue("@module", module);
            await using var reader = await find.ExecuteReaderAsync(ct);
            if (await reader.ReadAsync(ct)) { kind = reader.GetString(0); config = reader.IsDBNull(1) ? null : reader.GetString(1); }
        }
        if (kind is null || !OffersGroup(kind, config, library))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Ta strona nie oferuje gry w grupie.");
            return;
        }

        /* 2. Die Baza: wer sie nicht lesen darf, stellt aus ihr auch keine Fragen. */
        var areaId = await LibraryAreaAsync(connection, library, ct);
        var reads = areaId is not null && await Library.ReadableAsync(connection, await Callers.OfAsync(ctx, db, connection, learning: true), library, areaId.Value, ct);
        if (!reads && areaId is not null && ctx.Request.Headers[SeatHeader].ToString() is { Length: > 0 } token)
        {
            /* Ein Platz (ein Mensch ohne Konto, mit seinem Link) liest die Baza, wie er die Seite liest. */
            var seat = await Seat.LiveSeatAsync(connection, token, gated: true, ct, learning: true);
            reads = seat is not null && await Library.SeatPlaysAsync(connection, seat.Value, library, areaId.Value, ct);
        }
        if (areaId is null || !reads)
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej biblioteki nie ma.");
            return;
        }

        try
        {
            await using (var open = new SqlCommand("""
                SELECT COUNT(*) FROM app.cogita_session_temporary t JOIN app.cogita_session s ON s.id = t.session_id
                WHERE t.module_id = @module AND s.ends_at > SYSDATETIMEOFFSET();
                """, connection))
            {
                open.Parameters.AddWithValue("@module", module);
                if ((int)(await open.ExecuteScalarAsync(ct) ?? 0) >= MaxTemporaryPerModule)
                {
                    await Fail(ctx, StatusCodes.Status429TooManyRequests, "Z tej strony gra teraz zbyt wiele grup — spróbuj później.");
                    return;
                }
            }

            var ends = DateTimeOffset.UtcNow + TemporaryFor;
            for (var attempt = 0; ; attempt++)
            {
                await using var insert = new SqlCommand("""
                    SET XACT_ABORT ON;
                    BEGIN TRANSACTION;
                    INSERT INTO app.cogita_session
                        (id, area_id, library_id, kind, state, epoch, title_sealed, host_role_id, page_path, join_sha256, join_code, ends_at, created_at, updated_at)
                    VALUES (@id, @area, @library, N'contest', N'lobby', 1, @title, NULL, NULL, @join, @code, @ends, SYSDATETIMEOFFSET(), SYSDATETIMEOFFSET());
                    INSERT INTO app.cogita_session_temporary (session_id, host_sha256, module_id, created_at) VALUES (@id, @host, @module, SYSDATETIMEOFFSET());
                    COMMIT TRANSACTION;
                    """, connection);
                insert.Parameters.AddWithValue("@id", id);
                insert.Parameters.AddWithValue("@area", areaId.Value);
                insert.Parameters.AddWithValue("@library", library);
                insert.Parameters.AddBlob("@title", title);
                insert.Parameters.Add("@join", System.Data.SqlDbType.VarBinary, 32).Value = joinHash;
                insert.Parameters.Add("@host", System.Data.SqlDbType.VarBinary, 32).Value = hostHash;
                insert.Parameters.AddWithValue("@code", RandomNumberGenerator.GetString(CodeAlphabet, 6));
                insert.Parameters.AddWithValue("@ends", ends);
                insert.Parameters.AddWithValue("@module", module);
                try { await insert.ExecuteNonQueryAsync(ct); break; }
                catch (SqlException e) when (e.Number is 2601 or 2627)
                {
                    if (await SessionAsync(connection, id, ct) is not null) { await Fail(ctx, StatusCodes.Status409Conflict, "Ta sesja już jest."); return; }
                    if (attempt >= 9) throw;
                    // Der Code war schon vergeben — noch einmal.
                }
            }
        }
        catch (SqlException e) when (e.Number is 208 or 515)
        {
            /* 0147 fehlt noch: alles andere läuft weiter, nur das noch nicht. */
            await Fail(ctx, StatusCodes.Status503ServiceUnavailable, "Gra w grupie nie jest jeszcze włączona na serwerze.");
            return;
        }

        /* 3. Erst wenn die neue steht, geht die vorige — und nur mit ihrem Geheimnis. */
        if (Guid.TryParse(body.PreviousId, out var previous) && previous != id) await EndTemporaryAsync(connection, hub, previous, body.PreviousHost, ct);

        var made = await SessionAsync(connection, id, ct);
        await ctx.Response.WriteAsJsonAsync(Told(made!, true));
    }

    /// <summary>Der Gastgeber macht Schluss: alles, was sie enthielt, ist weg.</summary>
    private static async Task DeleteTemporaryAsync(HttpContext ctx, Db db, IHubContext<CogitaHub> hub, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (!await EndTemporaryAsync(connection, hub, id, ctx.Request.Headers[HostHeader].ToString(), ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej sesji nie ma.");
            return;
        }
        await ctx.Response.WriteAsJsonAsync(new { sessionId = Ids.ToText(id), deleted = true });
    }

    private static async Task<bool> EndTemporaryAsync(SqlConnection connection, IHubContext<CogitaHub> hub, Guid id, string? secret, CancellationToken ct)
    {
        var session = await SessionAsync(connection, id, ct);
        if (session is null || session.HostRoleId is not null || !HostMatches(await HostHashAsync(connection, id, ct), secret)) return false;
        await DropSessionAsync(connection, id, ct);
        LiveRoom.Close(id);
        /* Wer noch dabei ist, sieht gleich, dass Schluss ist (wer fragt statt hört, bekommt 404). */
        try { await hub.Clients.Group(CogitaHub.All(id)).SendAsync("state", Told(session with { State = "closed" }, false), ct); } catch (Exception) { /* niemand verbunden */ }
        return true;
    }

    /// <summary>DER TAKT: was über seine zwei Stunden ist, wird gelöscht.</summary>
    internal static async Task SweepTemporaryAsync(SqlConnection connection, CancellationToken ct)
    {
        var over = new List<Guid>();
        await using (var cmd = new SqlCommand("SELECT TOP 200 id FROM app.cogita_session WHERE host_role_id IS NULL AND ends_at <= SYSDATETIMEOFFSET();", connection))
        {
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) over.Add(reader.GetGuid(0));
        }
        foreach (var id in over) { await DropSessionAsync(connection, id, ct); LiveRoom.Close(id); }
    }
}
