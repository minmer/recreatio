using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text.Json;
using Kernel;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// SITZUNGEN (0109, COGITA.md §10) — ein eigener Kern neben dem Chat, der
/// dessen Stücke teilt.
///
/// <para>
/// <b>Eine Sitzung ist ein Strom von Ereignissen in einem Bereich.</b> Der
/// Gastgeber stellt Fragen (ohne Antworten [L3]), deckt auf, zählt; die
/// Teilnehmer melden sich an und antworten. Der Schlüssel der Sitzung kommt aus
/// der Epoche des Bereichs, abgeleitet wie der Chatschlüssel; Mitglieder rechnen
/// ihn selbst, ein Platz bekommt ihn über seine P-256-Identität
/// (<c>cogita_session_key</c>), wer mit dem Link des Quiz kommt, hat ihn hinter
/// der Raute. Antworten gehen an die Annahme des Bereichs — sie liest nur, wer
/// die Rolle der Annahme hält: der Gastgeber und die Leiter [I10].
/// </para>
///
/// <para>
/// <b>Wer mitmacht</b> [I7]: ein Konto, ein Link mit Zugang, ein Platz (ein
/// Mensch aus einem Formular), oder — mit dem Geheimnis oder dem Code der
/// Sitzung — jemand ganz ohne alles, der sich beim Mitmachen vorstellt.
/// </para>
///
/// <para>
/// <b>Echtzeit</b> [I4]: ein SignalR-Hub auf demselben Hosting
/// (<see cref="CogitaHub"/>). Geschrieben wird immer über REST; der Hub trägt
/// nur aus — Fragen an alle, Antworten an die Gastgeber. Ohne WebSocket fragt
/// der Browser selbst nach.
/// </para>
/// </summary>
public static partial class Cogita
{
    private const int MaxEventSealed = 64 * 1024;
    private const int MaxEventPlain = 16 * 1024;
    private const int MaxEventsAtOnce = 50;
    private const int MaxEventsPerSession = 50_000;
    private const int MaxTitle = 4096;

    /// <summary>2026-11-22 (0144) — dazu <c>lesson</c> (die Klasse geht eine Erzählung zusammen) und <c>task</c> (eine Zadanie: Ziel, Klasse, Frist).</summary>
    /// <summary>2026-12-02 (0146) — dazu <c>contest</c> (Zawody, Cogita.Contest.cs).</summary>
    private static readonly HashSet<string> SessionKinds = new(StringComparer.Ordinal) { "live", "async", "sync", "story", "game", "shared", "lesson", "task", "contest", Together };

    /// <summary>Gibt es diese Art einer Sitzung? (geprüft ohne Datenbank, <c>Api.Tests/CogitaChecks.cs</c>)</summary>
    public static bool IsSessionKind(string kind) => SessionKinds.Contains(kind);

    /// <summary>Darf ein Teilnehmer (nicht der Gastgeber) ein Ereignis dieser Art schicken?</summary>
    public static bool IsParticipantKind(string kind) => ParticipantKinds.Contains(kind);
    private static readonly HashSet<string> States = new(StringComparer.Ordinal) { "lobby", "running", "paused", "finished", "closed" };

    /// <summary>Was ein Teilnehmer schicken darf — alles andere ist Sache des Gastgebers.</summary>
    private static readonly HashSet<string> ParticipantKinds = new(StringComparer.Ordinal) { "join", "answer", "leave", "hello", "react", "ready", "attempt", "progress", "help", "prompt" };

    /// <summary>Was der Dienst selbst schreibt (im Spiel) — offen, für alle.</summary>
    private static readonly HashSet<string> ServiceKinds = new(StringComparer.Ordinal) { "trigger", "tick", "zone" };

    public const string SeatHeader = "X-Recreatio-Seat";
    public const string JoinHeader = "X-Cogita-Join";

    private static void MapSessions(WebApplication app)
    {
        app.MapPost("/workspace/cogita/sessions", CreateSessionAsync);
        app.MapGet("/workspace/cogita/sessions", ListSessionsAsync);
        app.MapGet("/workspace/cogita/session/{id:guid}/seats", SessionSeatsAsync);
        app.MapPost("/workspace/cogita/session/{id:guid}/keys", SessionKeysAsync);
        app.MapDelete("/workspace/cogita/session/{id:guid}", DeleteSessionAsync);

        app.MapGet("/seat/{token}/cogita/sessions", SeatSessionsAsync);

        /* Mit Konto, Link, Platz oder dem Geheimnis der Sitzung (Köpfe X-Recreatio-Seat, X-Cogita-Join). */
        app.MapPost("/cogita/join", JoinCodeAsync);
        app.MapGet("/cogita/session/{id:guid}", OneSessionAsync);
        app.MapGet("/cogita/session/{id:guid}/events", EventsAsync);
        app.MapPost("/cogita/session/{id:guid}/events", PostEventsAsync);
        app.MapPost("/cogita/session/{id:guid}/state", StateAsync);
        /* 2026-12-23 (P0.6, §14.6) — der Gastgeber beendet den Link oder macht einen neuen (Cogita.Session.cs, unten). */
        app.MapPost("/cogita/session/{id:guid}/link/end", EndLinkAsync);
        app.MapPost("/cogita/session/{id:guid}/link/new", NewLinkAsync);

        /* 2026-12-02 (0146) — Zawody: die Uhr des Dienstes. */
        MapContest(app);
        /* 2026-12-21 (0147) — die vorübergehende Sitzung einer Seite, ohne Konto. */
        MapTemporary(app);
        /* 2026-12-27 (0161) — pray and sing together: which editions may be shown live (Cogita.Together.cs). */
        MapTogether(app);
    }

    /* -- Die Sitzung ---------------------------------------------------------------------------- */

    /// <summary>2026-12-23 (0148, §14.6) — dazu <c>JoinUntil</c> (das Ende von Link und Code, nicht der Sitzung) und <c>JoinRound</c> (die Runde des Geheimnisses).</summary>
    internal sealed record SessionRow(
        Guid Id, Guid AreaId, Guid? LibraryId, string Kind, string State, int Epoch, byte[]? Title, Guid? HostRoleId,
        string? PagePath, byte[]? JoinHash, string? JoinCode, DateTimeOffset? EndsAt,
        DateTimeOffset CreatedAt, DateTimeOffset UpdatedAt, DateTimeOffset? StartedAt, DateTimeOffset? ClosedAt,
        DateTimeOffset? JoinUntil = null, int JoinRound = 0);

    private const string SessionColumns = """
        id, area_id, library_id, kind, state, epoch, title_sealed, host_role_id, page_path, join_sha256, join_code, ends_at,
        created_at, updated_at, started_at, closed_at, join_until, join_round
        """;

    private static SessionRow ReadSession(SqlDataReader r) => new(
        r.GetGuid(0), r.GetGuid(1), r.IsDBNull(2) ? null : r.GetGuid(2), r.GetString(3), r.GetString(4), r.GetInt32(5),
        r.IsDBNull(6) ? null : (byte[])r[6], r.IsDBNull(7) ? null : r.GetGuid(7), r.IsDBNull(8) ? null : r.GetString(8),
        r.IsDBNull(9) ? null : (byte[])r[9], r.IsDBNull(10) ? null : r.GetString(10),
        r.IsDBNull(11) ? null : r.GetDateTimeOffset(11),
        r.GetDateTimeOffset(12), r.GetDateTimeOffset(13), r.IsDBNull(14) ? null : r.GetDateTimeOffset(14), r.IsDBNull(15) ? null : r.GetDateTimeOffset(15),
        r.IsDBNull(16) ? null : r.GetDateTimeOffset(16), r.GetInt32(17));

    internal static async Task<SessionRow?> SessionAsync(SqlConnection connection, Guid id, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"SELECT {SessionColumns} FROM app.cogita_session WHERE id = @id;", connection);
        cmd.Parameters.AddWithValue("@id", id);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct) ? ReadSession(reader) : null;
    }

    internal static object Told(SessionRow s, bool host, int? linkPeople = null) => new
    {
        sessionId = Ids.ToText(s.Id),
        areaId = Ids.ToText(s.AreaId),
        libraryId = s.LibraryId is { } l ? Ids.ToText(l) : null,
        kind = s.Kind,
        state = s.State,
        epoch = s.Epoch,
        titleSealed = s.Title is null ? null : Base64Url.Encode(s.Title),
        /* 2026-12-21 (0147) — ohne Gastgeberrolle: eine vorübergehende Sitzung (Cogita.Temporary.cs). */
        hostRoleId = s.HostRoleId is { } h ? Ids.ToText(h) : null,
        pagePath = s.PagePath,
        /* Den Code sieht, wer ihn weitergibt; das Geheimnis kennt der Dienst nicht. */
        joinCode = host ? s.JoinCode : null,
        joinable = s.JoinHash is not null || s.JoinCode is not null,
        /* 2026-12-04 — der Hash (nicht das Geheimnis) für den Gastgeber: jedes seiner Geräte erkennt daran, ob es das Geheimnis aus dem Sitzungsschlüssel ableiten kann. */
        joinHash = host && s.JoinHash is not null ? Base64Url.Encode(s.JoinHash) : null,
        /* 2026-12-23 (§14.6) — bis wann Link und Code gelten (null: kein Link, oder eine Sitzung von vorher, bis der Takt ihr ein Ende gibt); die Runde, aus der jedes Gerät des Gastgebers das Geheimnis ableitet. */
        joinUntil = s.JoinUntil,
        joinRound = host ? s.JoinRound : (int?)null,
        endsAt = s.EndsAt,
        createdAt = s.CreatedAt,
        updatedAt = s.UpdatedAt,
        startedAt = s.StartedAt,
        closedAt = s.ClosedAt,
        host,
        /* 2026-12-24 (§17.3) — nur in der Liste: wie viele gerade allein mit dem Link da sind (LiveRoom.ByLink). */
        linkPeople
    };

    /* -- Wer ist dabei ---------------------------------------------------------------------------- */

    /// <summary>Wie jemand an eine Sitzung kommt: Konto (Keks), Links, Platz, Geheimnis oder Code — und (0147) das Geheimnis dessen, der eine vorübergehende führt.</summary>
    internal sealed record Credentials(string? Links, string? Seat, string? Join, string? Host = null);

    internal sealed record Presence(SessionRow Session, bool Host, Guid? AccountId, IReadOnlyList<Guid> Roles, Guid? SeatId, bool ByJoin);

    internal static Credentials CredentialsOf(HttpContext ctx) => new(
        ctx.Request.Headers[Callers.Header].ToString(),
        ctx.Request.Headers[SeatHeader].ToString(),
        ctx.Request.Headers[JoinHeader].ToString(),
        ctx.Request.Headers[HostHeader].ToString());

    /// <summary>Der Rufer mit ausdrücklich genannten Links — ein WebSocket kann keine eigenen Köpfe schicken.</summary>
    private static async Task<Caller?> CallerOfAsync(HttpContext ctx, Db db, SqlConnection connection, string? links)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is not null)
            return new Caller(who.Value.AccountId, await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted));
        var held = await HeldLinks.RoleRowsAsync(connection, links, ctx.RequestAborted);
        return held.Count == 0 ? null : new Caller(null, held);
    }

    private static async Task<bool> HasSeatKeyAsync(SqlConnection connection, Guid sessionId, Guid seatId, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT TOP 1 1 FROM app.cogita_session_key WHERE session_id = @s AND access_id = @a;", connection);
        cmd.Parameters.AddWithValue("@s", sessionId);
        cmd.Parameters.AddWithValue("@a", seatId);
        return await cmd.ExecuteScalarAsync(ct) is not null;
    }

    /// <summary>Stimmt das Geheimnis (oder der Code) der Sitzung? In fester Zeit verglichen.</summary>
    private static bool JoinMatches(SessionRow s, string? join)
    {
        if (string.IsNullOrWhiteSpace(join)) return false;
        var given = join.Trim();
        if (given.StartsWith("code:", StringComparison.Ordinal))
        {
            var code = given[5..].Trim().ToUpperInvariant();
            return s.JoinCode is not null && code.Length == s.JoinCode.Length
                && CryptographicOperations.FixedTimeEquals(System.Text.Encoding.UTF8.GetBytes(code), System.Text.Encoding.UTF8.GetBytes(s.JoinCode));
        }
        if (s.JoinHash is null) return false;
        var hash = SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(given));
        return CryptographicOperations.FixedTimeEquals(hash, s.JoinHash);
    }

    /// <summary>
    /// 2026-12-23 (§14.6) — LEBT DER LINK (und der Code)? Bis <c>join_until</c>. Eine vorübergehende Sitzung (0147) hat ihr eigenes,
    /// festes Ende (<see cref="Over"/>); eine Sitzung ohne <c>join_until</c> (vom Dienst davor) lebt, bis der Takt ihr eines gibt.
    /// </summary>
    internal static bool JoinOpen(SessionRow s, DateTimeOffset now) => s.HostRoleId is null || s.JoinUntil is null || s.JoinUntil > now;

    /// <summary>Darf man mit diesem Geheimnis (oder Code) jetzt hinein?</summary>
    internal static bool JoinAdmits(SessionRow s, string? join, DateTimeOffset now) => s.State != "closed" && JoinOpen(s, now) && JoinMatches(s, join);

    /// <summary>
    /// Der Raum prüft dieselben Ausweise nur alle 20 s (<see cref="LiveRoom"/>), die Zeile der Sitzung aber immer frisch: wer allein mit
    /// dem Link da ist, ist mit seinem Ende draußen — gleich, auch nach „Nowy link" (das alte Geheimnis passt nicht mehr).
    /// </summary>
    internal static Presence? StillIn(Presence? p, Credentials cred) =>
        p is { ByJoin: true } && !JoinAdmits(p.Session, cred.Join, DateTimeOffset.UtcNow) ? null : p;

    private static async Task<bool> JoinsInAsync(SqlConnection connection, Guid seat, Guid area, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"SELECT 1 FROM app.access h WHERE h.id = @seat AND {Audience.JoinsIn("h", "@area")};", connection);
        cmd.Parameters.AddWithValue("@seat", seat);
        cmd.Parameters.AddWithValue("@area", area);
        return await cmd.ExecuteScalarAsync(ct) is not null;
    }

    /// <summary>
    /// SQL: anybody can join this session now with its link or its code, also without an account (<see cref="JoinAdmits"/>). For the overview of a
    /// group (<c>Entry.Overview.cs</c>).
    /// </summary>
    internal static string JoinableSql(string s) => $"""
        {s}.state <> N'closed' AND ({s}.join_sha256 IS NOT NULL OR {s}.join_code IS NOT NULL)
        AND (({s}.host_role_id IS NULL AND {s}.ends_at > @now) OR ({s}.host_role_id IS NOT NULL AND ({s}.join_until IS NULL OR {s}.join_until > @now)))
        """;

    internal static async Task<Presence?> PresenceAsync(HttpContext ctx, Db db, SqlConnection connection, Guid id, Credentials cred)
    {
        var ct = ctx.RequestAborted;
        var session = await SessionAsync(connection, id, ct);
        if (session is null) return null;
        if (session.HostRoleId is not { } hostRole) return await TemporaryPresenceAsync(connection, session, cred, ct);

        var caller = await CallerOfAsync(ctx, db, connection, cred.Links);
        if (caller is not null)
        {
            var host = caller.Holds(hostRole) || await Area.MayAsync(connection, caller, session.AreaId, Capability.Write, ct);
            if (host || await Area.MayAsync(connection, caller, session.AreaId, Capability.Read, ct))
                return new Presence(session, host, caller.AccountId, caller.RoleIds, null, false);
        }

        if (!string.IsNullOrWhiteSpace(cred.Seat))
        {
            var seat = await Seat.LiveSeatAsync(connection, cred.Seat, gated: true, ct);
            /* 0170 — not whoever only filled in a form of a group that asks before one enters: the same people the lesson is listed for. */
            if (seat is not null && (await JoinsInAsync(connection, seat.Value.Id, session.AreaId, ct)
                || await HasSeatKeyAsync(connection, id, seat.Value.Id, ct)))
                return new Presence(session, false, null, [], seat.Value.Id, false);
        }

        /* 2026-12-23 (§14.6) — Geheimnis und Code nur bis zum Ende des Links; Mitglieder (Rolle, Platz) oben bleiben. */
        if (JoinAdmits(session, cred.Join, DateTimeOffset.UtcNow))
            return new Presence(session, false, null, [], null, true);

        return null;
    }

    /* -- Anlegen und finden --------------------------------------------------------------------- */

    /// <summary>2026-12-23 (§14.6) — <c>JoinMinutes</c>: wie lange Link und Code leben (15–240, ohne Angabe 120).</summary>
    public sealed record SessionRequest(
        string? SessionId, string? AreaId, string? LibraryId, string? Kind, int Epoch, string? TitleSealed, string? HostRoleId,
        string? PagePath, string? JoinHash, bool JoinCode, DateTimeOffset? EndsAt, int? JoinMinutes = null,
        /* 2026-12-27 (0161) — only `together`: the entries of the editions shown, and at most how many devices. */
        IReadOnlyList<string>? Texts = null, int? MaxDevices = null,
        /* 2026-12-28 — only `together`: everybody at their own pace, for so many days (without: led, at most 4 hours). */
        int? JoinDays = null);

    private const string CodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

    /* -- Die Zeit des Links (§14.6, Eigentümer 2026-12-23) --------------------------------------- */

    /// <summary>So lange lebt ein Link (und ein Code) einer geführten Sitzung HÖCHSTENS — die eine Grenze; nie verlängert.</summary>
    public static readonly TimeSpan JoinCeiling = TimeSpan.FromHours(4);
    /// <summary>So kurz mindestens.</summary>
    public const int MinJoinMinutes = 15;
    /// <summary>Ohne Wahl — und für die Sitzungen von vorher, wenn der Takt ihnen ein Ende gibt.</summary>
    public const int DefaultJoinMinutes = 120;

    /// <summary>Die gewählte Zeit in Minuten, in die Grenzen gelegt (geprüft ohne Datenbank, <c>Api.Tests/SessionLinkChecks.cs</c>).</summary>
    public static int JoinMinutes(int? asked) => asked is not { } m ? DefaultJoinMinutes : Math.Clamp(m, MinJoinMinutes, (int)JoinCeiling.TotalMinutes);

    /// <summary>Das Ende eines Links, der jetzt entsteht.</summary>
    public static DateTimeOffset JoinUntilFrom(DateTimeOffset now, int? asked) => now + TimeSpan.FromMinutes(JoinMinutes(asked));

    /// <summary>
    /// Woraus der Browser das Geheimnis einer Runde ableitet (HKDF-SHA-256, 24 Bytes, Base64url; der Dienst kennt nur den Abdruck):
    /// Runde 0 genau wie bisher aus dem Sitzungsschlüssel — jede weitere aus dem Bereichsschlüssel der Epoche der Sitzung, denn den
    /// Sitzungsschlüssel trägt jeder Link hinter der Raute (<c>k=</c>): wer den alten Link hat, könnte sonst den neuen ausrechnen.
    /// (<c>frontend/src/app/cogita/sessionLink.ts</c>; geprüft in <c>SessionLinkChecks</c> und <c>app-session-link-check.mjs</c>.)
    /// </summary>
    public static string JoinInfo(string sessionIdText, int round) =>
        round <= 0 ? $"recreatio:v1:cogita-session-join:{sessionIdText}" : $"recreatio:v1:cogita-session-join:{sessionIdText}:{round}";

    /// <summary>
    /// EINE SITZUNG ANLEGEN — wer im Bereich schreibt, mit einer seiner Rollen
    /// als Gastgeber. Die Kennung kommt aus dem Browser (die AAD des Titels
    /// nennt sie), ebenso der Hash des Geheimnisses im Link; den Code würfelt
    /// der Dienst.
    /// </summary>
    private static async Task CreateSessionAsync(HttpContext ctx, Db db, SessionRequest body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        var kind = (body.Kind ?? string.Empty).Trim();
        if (!Guid.TryParse(body.SessionId, out var id) || !Guid.TryParse(body.AreaId, out var areaId)
            || !Guid.TryParse(body.HostRoleId, out var host) || !SessionKinds.Contains(kind))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna sesja.");
            return;
        }

        byte[]? title = null;
        if (!string.IsNullOrEmpty(body.TitleSealed) && !Blob(body.TitleSealed, MaxTitle, out title))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny tytuł.");
            return;
        }
        byte[]? joinHash = null;
        if (!string.IsNullOrEmpty(body.JoinHash) && (!Blob(body.JoinHash, 32, out joinHash) || joinHash.Length != 32))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny klucz dołączenia.");
            return;
        }
        var pagePath = string.IsNullOrWhiteSpace(body.PagePath) ? null : body.PagePath.Trim();
        if (pagePath is { Length: > 400 })
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Za długi adres strony.");
            return;
        }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var mine = await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        if (!mine.Any(r => r.Id == host) || Workspace.IsAccount(mine, host))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, "Gospodarzem jest jedna z Twoich ról.");
            return;
        }
        /* 2026-12-02 (0146) — Zawody legt an, wer den Bereich liest (höchstens 5 offene je Rolle); alles andere, wer dort schreibt. */
        var contest = kind == "contest";
        if (!await Area.MayAsync(connection, new Caller(who.Value.AccountId, mine), areaId, contest ? Capability.Read : Capability.Write, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status403Forbidden, contest ? "Zawody zakłada ktoś, kto czyta grupę." : "Sesję prowadzi ktoś, kto pisze w grupie.");
            return;
        }
        if (contest && await OpenContestsAsync(connection, host, ctx.RequestAborted) >= MaxOpenContests)
        {
            await Fail(ctx, StatusCodes.Status429TooManyRequests, $"Masz już {MaxOpenContests} otwartych zawodów — zakończ któreś.");
            return;
        }

        await using (var epoch = new SqlCommand("SELECT current_epoch FROM app.area WHERE id = @id;", connection))
        {
            epoch.Parameters.AddWithValue("@id", areaId);
            if (await epoch.ExecuteScalarAsync(ctx.RequestAborted) is not int current || body.Epoch < 1 || body.Epoch > current)
            {
                await Fail(ctx, StatusCodes.Status400BadRequest, "Nie ma takiej epoki grupy.");
                return;
            }
        }

        int? maxDevices = null;
        /* 2026-12-28 — a link everybody reads at their own pace: its end stands in ends_at, which a led one leaves empty (Cogita.Together.cs). */
        DateTimeOffset? ownPace = kind == Together && body.JoinDays is { } days ? OwnPaceUntil(DateTimeOffset.UtcNow, days) : null;
        if (kind == Together)
        {
            if (joinHash is null) { await Fail(ctx, StatusCodes.Status400BadRequest, "Bez linku nikt nie dołączy."); return; }
            var gate = await TogetherGateAsync(connection, new Caller(who.Value.AccountId, mine), body.Texts, ownPace is not null, ctx.RequestAborted);
            if (gate.Message is not null) { await Fail(ctx, gate.Status, gate.Message); return; }
            var most = ownPace is null ? MaxOpenTogether : MaxOpenOwnPace;
            if (await OpenTogetherAsync(connection, host, ownPace is not null, ctx.RequestAborted) >= most) { await Fail(ctx, StatusCodes.Status429TooManyRequests, ownPace is null ? $"Prowadzisz już {most} takich spotkań — zakończ któreś." : $"Masz już {most} otwartych linków — zakończ któryś."); return; }
            maxDevices = Math.Clamp(Math.Min(body.MaxDevices ?? 30, gate.Devices ?? MostDevices), 1, MostDevices);
        }

        if (Guid.TryParse(body.LibraryId, out var library))
        {
            var libraryArea = await LibraryAreaAsync(connection, library, ctx.RequestAborted);
            if (libraryArea is null || !await Library.CallerReadsAsync(connection, new Caller(who.Value.AccountId, mine), library, libraryArea.Value, ctx.RequestAborted))
            {
                await Fail(ctx, StatusCodes.Status404NotFound, "Takiej biblioteki nie ma.");
                return;
            }
        }

        /* 2026-12-23 (§14.6) — Link und Code leben ab jetzt so lange, wie gewählt (höchstens 4 h), nie länger. */
        DateTimeOffset? joinUntil = ownPace is not null ? ownPace : joinHash is not null || body.JoinCode ? JoinUntilFrom(DateTimeOffset.UtcNow, body.JoinMinutes) : null;
        string? code = null;
        for (var attempt = 0; attempt < 10; attempt++)
        {
            code = body.JoinCode ? RandomNumberGenerator.GetString(CodeAlphabet, 6) : null;
            await using var insert = new SqlCommand("""
                INSERT INTO app.cogita_session
                    (id, area_id, library_id, kind, state, epoch, title_sealed, host_role_id, page_path, join_sha256, join_code, ends_at, created_at, updated_at, join_until)
                VALUES (@id, @area, @library, @kind, N'lobby', @epoch, @title, @host, @page, @hash, @code, @ends, SYSDATETIMEOFFSET(), SYSDATETIMEOFFSET(), @joinUntil);
                """, connection);
            insert.Parameters.Add("@joinUntil", System.Data.SqlDbType.DateTimeOffset).Value = (object?)joinUntil ?? DBNull.Value;
            insert.Parameters.AddWithValue("@id", id);
            insert.Parameters.AddWithValue("@area", areaId);
            insert.Parameters.Add("@library", System.Data.SqlDbType.UniqueIdentifier).Value = Guid.TryParse(body.LibraryId, out var lib) ? lib : DBNull.Value;
            insert.Parameters.AddWithValue("@kind", kind);
            insert.Parameters.AddWithValue("@epoch", body.Epoch);
            insert.Parameters.AddBlob("@title", title);
            insert.Parameters.AddWithValue("@host", host);
            insert.Parameters.AddWithValue("@page", (object?)pagePath ?? DBNull.Value);
            insert.Parameters.Add("@hash", System.Data.SqlDbType.VarBinary, 32).Value = (object?)joinHash ?? DBNull.Value;
            insert.Parameters.AddWithValue("@code", (object?)code ?? DBNull.Value);
            insert.Parameters.AddWithValue("@ends", (object?)(kind == Together ? ownPace : body.EndsAt) ?? DBNull.Value);
            try
            {
                await insert.ExecuteNonQueryAsync(ctx.RequestAborted);
                break;
            }
            catch (SqlException e) when (e.Number is 2601 or 2627)
            {
                if (await SessionAsync(connection, id, ctx.RequestAborted) is not null)
                {
                    await Fail(ctx, StatusCodes.Status409Conflict, "Ta sesja już jest.");
                    return;
                }
                if (!body.JoinCode) throw;
                // Der Code war schon vergeben — noch einmal.
            }
        }

        /* The column of 0161 is only touched by its own kind: everything else works before the migration has run. */
        if (maxDevices is { } atMost)
        {
            await using var limit = new SqlCommand("UPDATE app.cogita_session SET max_devices = @most WHERE id = @id;", connection);
            limit.Parameters.AddWithValue("@most", atMost);
            limit.Parameters.AddWithValue("@id", id);
            await limit.ExecuteNonQueryAsync(ctx.RequestAborted);
        }
        var made = await SessionAsync(connection, id, ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(Told(made!, true));
    }

    /// <summary>Die Sitzungen der Bereiche, die ich lese — die neuesten zuerst.</summary>
    private static async Task ListSessionsAsync(HttpContext ctx, Db db, string? areaId, string? libraryId)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }

        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var mine = await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        var held = await Agenda.HeldAreasAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        if (Guid.TryParse(areaId, out var only)) held = held.Where(a => a == only).ToList();

        var rows = new List<SessionRow>();
        if (held.Count > 0)
        {
            var names = string.Join(", ", held.Select((_, i) => $"@a{i}"));
            await using var cmd = new SqlCommand($"""
                SELECT TOP 200 {SessionColumns} FROM app.cogita_session
                WHERE area_id IN ({names}) {(Guid.TryParse(libraryId, out _) ? "AND library_id = @library" : "")}
                  AND host_role_id IS NOT NULL AND kind <> N'together'
                  AND (state <> N'closed' OR updated_at > DATEADD(day, -60, SYSDATETIMEOFFSET()))
                ORDER BY updated_at DESC;
                """, connection);
            for (var i = 0; i < held.Count; i++) cmd.Parameters.AddWithValue($"@a{i}", held[i]);
            if (Guid.TryParse(libraryId, out var lib)) cmd.Parameters.AddWithValue("@library", lib);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted)) rows.Add(ReadSession(reader));
        }

        var writes = new Dictionary<Guid, bool>();
        var told = new List<object>();
        foreach (var s in rows)
        {
            if (!writes.TryGetValue(s.AreaId, out var w)) writes[s.AreaId] = w = await Area.MayAsync(connection, new Caller(who.Value.AccountId, mine), s.AreaId, Capability.Write, ctx.RequestAborted);
            told.Add(Told(s, w || mine.Any(r => r.Id == s.HostRoleId), s.State == "closed" ? 0 : LiveRoom.ByLink(s.Id)));
        }
        await ctx.Response.WriteAsJsonAsync(new { sessions = told });
    }

    /// <summary>Für einen Platz: die Sitzungen seines Bereichs, seiner Rollen, und die, für die er einen Schlüssel bekam.</summary>
    private static async Task SeatSessionsAsync(HttpContext ctx, Db db, string token)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var seat = await Seat.LiveSeatAsync(connection, token, gated: true, ctx.RequestAborted);
        if (seat is null) { await Fail(ctx, StatusCodes.Status404NotFound, "Tego miejsca nie ma."); return; }

        var rows = new List<SessionRow>();
        await using (var cmd = new SqlCommand($"""
            SELECT TOP 100 {SessionColumns} FROM app.cogita_session s
            WHERE s.state NOT IN (N'closed') AND s.host_role_id IS NOT NULL AND s.kind <> N'together'
              AND (EXISTS (SELECT 1 FROM app.access h WHERE h.id = @seat AND {Audience.JoinsIn("h", "s.area_id")})
                   OR EXISTS (SELECT 1 FROM app.cogita_session_key k WHERE k.session_id = s.id AND k.access_id = @seat))
            ORDER BY s.updated_at DESC;
            """, connection))
        {
            cmd.Parameters.AddWithValue("@seat", seat.Value.Id);
            await using var reader = await cmd.ExecuteReaderAsync(ctx.RequestAborted);
            while (await reader.ReadAsync(ctx.RequestAborted)) rows.Add(ReadSession(reader));
        }

        var keys = await SeatKeysAsync(connection, rows.Select(r => r.Id).ToList(), seat.Value.Id, ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new
        {
            sessions = rows.Select(s => new
            {
                session = Told(s, false),
                keys = keys.TryGetValue(s.Id, out var k) ? k : []
            })
        });
    }

    private static async Task<Dictionary<Guid, List<object>>> SeatKeysAsync(SqlConnection connection, IReadOnlyList<Guid> sessions, Guid seatId, CancellationToken ct)
    {
        var map = new Dictionary<Guid, List<object>>();
        if (sessions.Count == 0) return map;
        var names = string.Join(", ", sessions.Select((_, i) => $"@s{i}"));
        await using var cmd = new SqlCommand($"""
            SELECT session_id, epoch, key_sealed FROM app.cogita_session_key WHERE access_id = @seat AND session_id IN ({names});
            """, connection);
        cmd.Parameters.AddWithValue("@seat", seatId);
        for (var i = 0; i < sessions.Count; i++) cmd.Parameters.AddWithValue($"@s{i}", sessions[i]);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct))
        {
            var s = reader.GetGuid(0);
            if (!map.TryGetValue(s, out var list)) map[s] = list = [];
            list.Add(new { epoch = reader.GetInt32(1), keySealed = Base64Url.Encode((byte[])reader[2]) });
        }
        return map;
    }

    public sealed record JoinRequest(string? Code);

    /// <summary>
    /// EIN CODE ZUM EINTIPPEN — er sagt, welche Sitzung es ist, und gibt das
    /// Mitmachen. Einen Schlüssel gibt er nicht: das Telefon zeigt die Knöpfe,
    /// die Fragen stehen auf der Leinwand.
    /// </summary>
    private static async Task JoinCodeAsync(HttpContext ctx, Db db, JoinRequest body)
    {
        var code = (body.Code ?? string.Empty).Trim().ToUpperInvariant();
        if (code.Length != 6 || code.Any(c => !CodeAlphabet.Contains(c)))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Kod ma sześć znaków.");
            return;
        }
        /* 2026-12-23 (§14.6) — höchstens 20 falsche Codes je Adresse in zehn Minuten; ein Versuch zählt, bis er sich als richtig erweist. */
        var who = ctx.Connection.RemoteIpAddress?.ToString() ?? "?";
        var now = DateTime.UtcNow;
        if (!TakeCodeTry(who, now))
        {
            ctx.Response.Headers.RetryAfter = ((int)Math.Ceiling((CodeTriesWait(who, now) ?? WrongCodeWindow).TotalSeconds)).ToString(System.Globalization.CultureInfo.InvariantCulture);
            await Fail(ctx, StatusCodes.Status429TooManyRequests, "Za dużo błędnych kodów — spróbuj za kilka minut.");
            return;
        }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var session = await SessionByCodeAsync(connection, code, ctx.RequestAborted);
        if (session is null)
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Nie ma sesji z takim kodem.");
            return;
        }
        GiveBackCodeTry(who);
        if (!JoinOpen(session, DateTimeOffset.UtcNow))
        {
            await Fail(ctx, StatusCodes.Status410Gone, "Ten kod już nie działa — poproś prowadzącego o nowy.");
            return;
        }
        await ctx.Response.WriteAsJsonAsync(new { session = Told(session, false), join = $"code:{code}" });
    }

    /// <summary>Die Sitzung zu einem Code — offen (nicht geschlossen; eine vorübergehende vor ihrem Ende). Ob der Code noch lebt, sagt <see cref="JoinOpen"/>.</summary>
    internal static async Task<SessionRow?> SessionByCodeAsync(SqlConnection connection, string code, CancellationToken ct)
    {
        await using var cmd = new SqlCommand($"SELECT {SessionColumns} FROM app.cogita_session WHERE join_code = @code AND state <> N'closed' AND (host_role_id IS NOT NULL OR ends_at > SYSDATETIMEOFFSET());", connection);
        cmd.Parameters.AddWithValue("@code", code);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        return await reader.ReadAsync(ct) ? ReadSession(reader) : null;
    }

    /* -- Codes raten (§14.6): höchstens 20 falsche je Adresse in zehn Minuten, im Speicher wie TooOften ------------------------- */

    private const int MaxWrongCodes = 20;
    private static readonly TimeSpan WrongCodeWindow = TimeSpan.FromMinutes(10);
    private static readonly ConcurrentDictionary<string, (DateTime Window, int Count)> CodeTries = new(StringComparer.Ordinal);

    /// <summary>
    /// Einen Versuch nehmen — <c>false</c>: diese Adresse hat ihre 20 falschen schon. Gezählt wird VOR der Abfrage (sonst kämen viele
    /// gleichzeitige Versuche alle durch); ein richtiger Code gibt seinen zurück (<see cref="GiveBackCodeTry"/>). (geprüft ohne Datenbank)
    /// </summary>
    internal static bool TakeCodeTry(string who, DateTime now)
    {
        var taken = CodeTries.AddOrUpdate(who, (now, 1), (_, was) => now - was.Window >= WrongCodeWindow ? (now, 1) : (was.Window, Math.Min(was.Count, MaxWrongCodes) + 1));
        if (CodeTries.Count > 10_000)
            foreach (var old in CodeTries.Where(p => now - p.Value.Window >= WrongCodeWindow).ToList()) CodeTries.TryRemove(old.Key, out _);
        return taken.Count <= MaxWrongCodes;
    }

    /// <summary>Der Code war richtig: sein Versuch zählt nicht als falsch.</summary>
    internal static void GiveBackCodeTry(string who) =>
        CodeTries.AddOrUpdate(who, (DateTime.UtcNow, 0), (_, was) => (was.Window, Math.Max(0, Math.Min(was.Count, MaxWrongCodes + 1) - 1)));

    /// <summary>Wie lange diese Adresse noch warten muss — <c>null</c>: gar nicht.</summary>
    internal static TimeSpan? CodeTriesWait(string who, DateTime now) =>
        CodeTries.TryGetValue(who, out var was) && now - was.Window < WrongCodeWindow && was.Count >= MaxWrongCodes ? was.Window + WrongCodeWindow - now : null;

    /// <summary>Die Sitzung, für wen auch immer dabei ist — dazu, ob er sie führt, und für einen Platz seine Schlüssel.</summary>
    private static async Task OneSessionAsync(HttpContext ctx, Db db, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var presence = await PresenceAsync(ctx, db, connection, id, CredentialsOf(ctx));
        if (presence is null) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiej sesji nie ma."); return; }

        var keys = presence.SeatId is { } seat
            ? (await SeatKeysAsync(connection, [id], seat, ctx.RequestAborted)).GetValueOrDefault(id) ?? []
            : [];
        await ctx.Response.WriteAsJsonAsync(new
        {
            session = Told(presence.Session, presence.Host),
            seatId = presence.SeatId is { } s ? Ids.ToText(s) : null,
            keys,
            /* Die Annahme des Bereichs — dorthin gehen die Antworten (öffentlich, wie bei einem Formular). */
            intake = await HasIntakeAsync(connection, presence.Session.AreaId, ctx.RequestAborted)
        });
    }

/// <summary>Eine Sitzung ganz löschen — mit ihren Ereignissen, Schlüsseln und dem Spiel.</summary>
    private static async Task DeleteSessionAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var mine = await Workspace.RolesOfAsync(connection, who.Value.AccountId, ctx.RequestAborted);
        var session = await SessionAsync(connection, id, ctx.RequestAborted);
        if (session is null || !(mine.Any(r => r.Id == session.HostRoleId) || await Area.MayAsync(connection, new Caller(who.Value.AccountId, mine), session.AreaId, Capability.Write, ctx.RequestAborted)))
        {
            await Fail(ctx, StatusCodes.Status404NotFound, "Takiej sesji nie ma.");
            return;
        }
        await DropSessionAsync(connection, id, ctx.RequestAborted);
        await ctx.Response.WriteAsJsonAsync(new { sessionId = Ids.ToText(id), deleted = true });
    }

    internal static async Task DropSessionAsync(SqlConnection connection, Guid id, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            DELETE FROM app.cogita_game_position WHERE session_id = @id;
            DELETE FROM app.cogita_game_state WHERE session_id = @id;
            DELETE FROM app.cogita_session_key WHERE session_id = @id;
            DELETE FROM app.cogita_session_event WHERE session_id = @id;
            DELETE FROM app.cogita_session WHERE id = @id;
            """, connection);
        cmd.Parameters.AddWithValue("@id", id);
        await cmd.ExecuteNonQueryAsync(ct);
    }

    /* -- Der Link einer geführten Sitzung: beenden, neu (P0.6, §14.6) ---------------------------------------------------------- */

    /// <summary><c>Round</c>: die neue Runde (die jetzige + 1) — aus ihr leitet der Browser das Geheimnis ab, dessen Abdruck <c>JoinHash</c> ist.</summary>
    public sealed record NewLinkRequest(int Round, string? JoinHash, int? JoinMinutes);

    /// <summary>Wer am Link etwas tut: ein Gastgeber einer geführten, nicht geschlossenen Sitzung, die einen Link oder Code hat. Sonst schon geantwortet, <c>null</c>.</summary>
    private static async Task<Presence?> LinkHostAsync(HttpContext ctx, Db db, SqlConnection connection, Guid id)
    {
        var presence = await PresenceAsync(ctx, db, connection, id, CredentialsOf(ctx));
        if (presence is null) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiej sesji nie ma."); return null; }
        if (!presence.Host) { await Fail(ctx, StatusCodes.Status403Forbidden, "Link zmienia gospodarz."); return null; }
        /* 0147 — die vorübergehende Sitzung bleibt, wie sie ist: zwei feste Stunden, eine neue ersetzt sie. */
        if (presence.Session.HostRoleId is null) { await Fail(ctx, StatusCodes.Status409Conflict, "Ta sesja ma stały czas — nowa zastępuje poprzednią."); return null; }
        if (presence.Session.State == "closed") { await Fail(ctx, StatusCodes.Status409Conflict, "Ta sesja jest zamknięta."); return null; }
        if (presence.Session.JoinHash is null && presence.Session.JoinCode is null) { await Fail(ctx, StatusCodes.Status409Conflict, "Ta sesja nie ma linku ani kodu."); return null; }
        return presence;
    }

    /// <summary>
    /// „ZAKOŃCZ LINK" — Link und Code enden jetzt. Die Sitzung geht für ihre Mitglieder (Rolle, Platz) weiter; wer allein mit dem
    /// Link da ist, ist draußen (der nächste Abruf: 404; im Hub gleich). Ein zweites Mal ändert nichts.
    /// </summary>
    private static async Task EndLinkAsync(HttpContext ctx, Db db, IHubContext<CogitaHub> hub, Guid id)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await LinkHostAsync(ctx, db, connection, id) is not { } leads) return;
        /* 0161 — `together` lives by its link: its end is the end of all. */
        if (leads.Session.Kind == Together) { await EndTogetherAsync(connection, hub, leads.Session, ctx.RequestAborted); await ctx.Response.WriteAsJsonAsync(Told(leads.Session with { State = "closed" }, true)); return; }
        await EndLinkRowAsync(connection, id, DateTimeOffset.UtcNow, ctx.RequestAborted);
        await LinkChangedAsync(ctx, connection, hub, id);
    }

    /// <summary>Das Ende des Links auf jetzt — nur, wenn er noch lebt (nie später als gesetzt). <c>true</c>: er lebte.</summary>
    internal static async Task<bool> EndLinkRowAsync(SqlConnection connection, Guid id, DateTimeOffset now, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            UPDATE app.cogita_session SET join_until = @now, updated_at = @now
            WHERE id = @id AND host_role_id IS NOT NULL AND (join_sha256 IS NOT NULL OR join_code IS NOT NULL)
              AND (join_until IS NULL OR join_until > @now);
            """, connection);
        cmd.Parameters.AddWithValue("@id", id);
        cmd.Parameters.AddWithValue("@now", now);
        return await cmd.ExecuteNonQueryAsync(ct) > 0;
    }

    /// <summary>
    /// „NOWY LINK" — die nächste Runde: ein neues Geheimnis (sein Abdruck aus dem Browser), ein neuer Code (hatte sie einen), ein neues
    /// Ende: jetzt + die gewählte Zeit, höchstens 4 h. Das alte Geheimnis und der alte Code passen nicht mehr; wer mit ihnen da war, ist draußen.
    /// </summary>
    private static async Task NewLinkAsync(HttpContext ctx, Db db, IHubContext<CogitaHub> hub, Guid id, NewLinkRequest body)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var presence = await LinkHostAsync(ctx, db, connection, id);
        if (presence is null) return;
        var s = presence.Session;
        if (s.Kind == Together) { await Fail(ctx, StatusCodes.Status409Conflict, "To spotkanie ma jeden link — zacznij nowe."); return; }
        byte[]? hash = null;
        if (s.JoinHash is not null && (!Blob(body.JoinHash, 32, out hash) || hash.Length != 32 || CryptographicOperations.FixedTimeEquals(hash, s.JoinHash)))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelny klucz nowego linku.");
            return;
        }
        if (!await NewLinkRowAsync(connection, s, body.Round, hash, body.JoinMinutes, DateTimeOffset.UtcNow, ctx.RequestAborted))
        {
            await Fail(ctx, StatusCodes.Status409Conflict, "Link tej sesji właśnie się zmienił — odśwież.");
            return;
        }
        await LinkChangedAsync(ctx, connection, hub, id);
    }

    /// <summary>
    /// Die nächste Runde schreiben — nur aus der Runde davor (zwei Geräte zugleich: eines gewinnt, das andere liest neu). <c>hash</c>:
    /// der neue Abdruck, wenn die Sitzung einen Link hat; ein Code wird neu gewürfelt, wenn sie einen hat. <c>false</c>: falsche Runde.
    /// </summary>
    internal static async Task<bool> NewLinkRowAsync(SqlConnection connection, SessionRow s, int round, byte[]? hash, int? minutes, DateTimeOffset now, CancellationToken ct)
    {
        if (round != s.JoinRound + 1 || (s.JoinHash is not null && hash is not { Length: 32 })) return false;
        for (var attempt = 0; ; attempt++)
        {
            await using var cmd = new SqlCommand("""
                UPDATE app.cogita_session
                   SET join_round = @round, join_sha256 = @hash, join_code = @code, join_until = @until, updated_at = @now
                 WHERE id = @id AND join_round = @was AND host_role_id IS NOT NULL;
                """, connection);
            cmd.Parameters.AddWithValue("@id", s.Id);
            cmd.Parameters.AddWithValue("@round", round);
            cmd.Parameters.AddWithValue("@was", s.JoinRound);
            cmd.Parameters.Add("@hash", System.Data.SqlDbType.VarBinary, 32).Value = s.JoinHash is null ? DBNull.Value : (object)hash!;
            cmd.Parameters.Add("@code", System.Data.SqlDbType.NVarChar, 16).Value = s.JoinCode is null ? DBNull.Value : (object)RandomNumberGenerator.GetString(CodeAlphabet, 6);
            cmd.Parameters.AddWithValue("@until", JoinUntilFrom(now, minutes));
            cmd.Parameters.AddWithValue("@now", now);
            try { return await cmd.ExecuteNonQueryAsync(ct) > 0; }
            catch (SqlException e) when (e.Number is 2601 or 2627 && attempt < 9) { /* Der Code war schon vergeben — noch einmal. */ }
        }
    }

    /// <summary>Nach dem Ende oder der neuen Runde: wer nur mit dem Link im Hub ist, geht hinaus; alle Geräte der Gastgeber hören die neue Zeile.</summary>
    private static async Task LinkChangedAsync(HttpContext ctx, SqlConnection connection, IHubContext<CogitaHub> hub, Guid id)
    {
        await DropLinkConnectionsAsync(hub, id, ctx.RequestAborted);
        var now = await SessionAsync(connection, id, ctx.RequestAborted);
        if (now is null) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiej sesji nie ma."); return; }
        try { await hub.Clients.Group(CogitaHub.Hosts(id)).SendAsync("state", Told(now, true), ctx.RequestAborted); } catch (Exception) { /* niemand verbunden */ }
        await ctx.Response.WriteAsJsonAsync(Told(now, true));
    }

    /// <summary>
    /// DER TAKT (<c>Cogita.Game.cs</c>, jede Minute): Sitzungen mit Link oder Code ohne Ende — vom Dienst davor angelegt, oder sie liefen
    /// beim Ausrollen — bekommen jetzt + 2 h. So bricht nichts, was läuft, auf einmal ab. Nicht die vorübergehenden (0147), nicht die geschlossenen.
    /// </summary>
    internal static async Task<int> GiveLinksAnEndAsync(SqlConnection connection, DateTimeOffset now, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            UPDATE app.cogita_session SET join_until = @until
            WHERE join_until IS NULL AND host_role_id IS NOT NULL AND (join_sha256 IS NOT NULL OR join_code IS NOT NULL) AND state <> N'closed';
            """, connection);
        cmd.Parameters.AddWithValue("@until", JoinUntilFrom(now, DefaultJoinMinutes));
        return await cmd.ExecuteNonQueryAsync(ct);
    }

    /* -- Wer im Hub allein mit dem Link da ist ---------------------------------------------------------------------------------- */

    /// <summary>Je Sitzung die Verbindungen des Hubs, die allein mit dem Link (Geheimnis oder Code) hineinkamen — im Speicher, wie der Raum.</summary>
    private static readonly ConcurrentDictionary<Guid, ConcurrentDictionary<string, byte>> LinkConnections = new();

    /// <summary>Hat der Takt etwas nachzusehen?</summary>
    internal static bool HasLinkConnections => !LinkConnections.IsEmpty;

    /// <summary>Der Hub meldet eine Verbindung, die allein mit dem Link hineinkam (<c>CogitaHub.EnterAsync</c>).</summary>
    internal static void NoteLinkConnection(Guid session, string connectionId) =>
        LinkConnections.GetOrAdd(session, _ => new ConcurrentDictionary<string, byte>(StringComparer.Ordinal))[connectionId] = 0;

    /// <summary>Der Link ist um: diese Verbindungen verlassen die Gruppe der Sitzung — sie hören nichts mehr, und ein neues <c>Join</c> wird abgewiesen.</summary>
    internal static async Task DropLinkConnectionsAsync(IHubContext<CogitaHub> hub, Guid session, CancellationToken ct)
    {
        if (!LinkConnections.TryRemove(session, out var connections)) return;
        foreach (var connection in connections.Keys)
        {
            try { await hub.Groups.RemoveFromGroupAsync(connection, CogitaHub.All(session), ct); }
            catch (Exception) { /* schon fort */ }
        }
    }

    /// <summary>
    /// DER TAKT (alle 5 s): bei Sitzungen mit solchen Verbindungen nachsehen, ob ihr Link inzwischen von selbst um ist — oder die Sitzung
    /// zu, gelöscht, vorbei. Dann gehen sie hinaus.
    /// </summary>
    internal static async Task SweepLinkConnectionsAsync(SqlConnection connection, IHubContext<CogitaHub> hub, CancellationToken ct)
    {
        var all = LinkConnections.Keys.ToList();
        var now = DateTimeOffset.UtcNow;
        for (var at = 0; at < all.Count; at += 500)
        {
            var ids = all.Skip(at).Take(500).ToList();
            var rows = new Dictionary<Guid, SessionRow>();
            await using (var cmd = new SqlCommand($"SELECT {SessionColumns} FROM app.cogita_session WHERE id IN ({string.Join(", ", ids.Select((_, i) => $"@s{i}"))});", connection))
            {
                for (var i = 0; i < ids.Count; i++) cmd.Parameters.AddWithValue($"@s{i}", ids[i]);
                await using var reader = await cmd.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct)) { var row = ReadSession(reader); rows[row.Id] = row; }
            }
            foreach (var id in ids)
                if (!rows.TryGetValue(id, out var s) || s.State == "closed" || Over(s) || !JoinOpen(s, now)) await DropLinkConnectionsAsync(hub, id, ct);
        }
    }
}
