using System.Security.Cryptography;
using System.Text;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// WHO AGREED TO THE TERMS (0170): before somebody writes for the first time, the browser asks once and this is where the answer is kept — the
/// version, the language, the moment. Shown to the person in their account.
///
/// <para>
/// <b>Three kinds of people.</b> An account; a place with a personal link (<c>/seat/{token}/…</c>); a link that lets a browser write without
/// either. With a session it is always the account that agrees, also at a place: somebody who opens another person's place while signed in
/// agrees for themselves and not for that person.
/// </para>
///
/// <para>
/// <b>Nothing is refused here.</b> The question belongs to the browser: apps installed earlier do not know it and go on writing. Until step
/// 0170 has run the answer is "not ready", and nobody is asked.
/// </para>
/// </summary>
internal static class Agreement
{
    /// <summary>A link may be open to many: so many lines are kept for one version of one link, then it is known well enough.</summary>
    public const int MostPerLink = 500;

    public static void Map(WebApplication app)
    {
        app.MapGet("/agreement", (HttpContext ctx, Db db) => ReadAsync(ctx, db, null));
        app.MapPost("/agreement", (HttpContext ctx, Db db) => AgreeAsync(ctx, db, null));
        app.MapGet("/seat/{token}/agreement", (HttpContext ctx, Db db, string token) => ReadAsync(ctx, db, token));
        app.MapPost("/seat/{token}/agreement", (HttpContext ctx, Db db, string token) => AgreeAsync(ctx, db, token));
    }

    private sealed record Whose(string Holder, string Column, IReadOnlyList<Guid> Ids);

    public sealed record AgreeBody(int Version, string? Lang);

    /// <summary>Who is asking: the account, else the place, else the links this browser holds. <c>null</c>: nobody this service knows.</summary>
    private static async Task<Whose?> WhoseAsync(HttpContext ctx, Db db, SqlConnection connection, string? token)
    {
        if (await Auth.WhoAsync(ctx, db) is { } who) return new Whose("account", "account_id", [who.AccountId]);
        if (token is not null) return await SeatAsync(connection, token, ctx.RequestAborted) is { } seat ? new Whose("seat", "access_id", [seat]) : null;
        var links = await HeldLinks.ValidAsync(connection, HeldLinks.Proofs(ctx.Request.Headers[Callers.Header].ToString()), ctx.RequestAborted, learning: true);
        return links.Count == 0 ? null : new Whose("link", "invitation_id", links.Select(l => l.InvitationId).ToList());
    }

    private static async Task<Guid?> SeatAsync(SqlConnection connection, string token, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("""
            SELECT id FROM app.access
            WHERE token_sha256 = @token AND revoked_at IS NULL AND status = N'active' AND (expires_at IS NULL OR expires_at > @now);
            """, connection);
        cmd.Parameters.AddWithValue("@token", SHA256.HashData(Encoding.UTF8.GetBytes(token.Trim())));
        cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
        return await cmd.ExecuteScalarAsync(ct) as Guid?;
    }

    private static async Task ReadAsync(HttpContext ctx, Db db, string? token)
    {
        var ct = ctx.RequestAborted;
        ctx.Response.Headers.CacheControl = "no-store";
        await using var connection = await db.OpenAsync(ct);
        if (!await Schema.AgreementAsync(connection, ct)) { await ctx.Response.WriteAsJsonAsync(new { ready = false }, ct); return; }
        var whose = await WhoseAsync(ctx, db, connection, token);
        await SayAsync(ctx, connection, whose, ct);
    }

    /// <summary>
    /// What is known about this person. For a link: only its ids — whether THIS person agreed, their own browser knows
    /// (`agreement/gate.ts`); others who use the same link are none of their business.
    /// </summary>
    private static async Task SayAsync(HttpContext ctx, SqlConnection connection, Whose? whose, CancellationToken ct)
    {
        var agreed = new List<object>();
        if (whose is not null && whose.Holder != "link")
        {
            await using var cmd = new SqlCommand($"SELECT version, lang, agreed_at FROM app.agreement WHERE {whose.Column} = @id ORDER BY version;", connection);
            cmd.Parameters.AddWithValue("@id", whose.Ids[0]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) agreed.Add(new { version = reader.GetInt32(0), lang = reader.GetString(1), at = reader.GetDateTimeOffset(2) });
        }
        await ctx.Response.WriteAsJsonAsync(new { ready = true, holder = whose?.Holder, ids = whose?.Ids.Select(Ids.ToText).ToList() ?? [], agreed }, ct);
    }

    private static async Task AgreeAsync(HttpContext ctx, Db db, string? token)
    {
        var ct = ctx.RequestAborted;
        ctx.Response.Headers.CacheControl = "no-store";
        AgreeBody? body;
        try { body = await ctx.Request.ReadFromJsonAsync<AgreeBody>(ct); }
        catch (Exception e) when (e is System.Text.Json.JsonException or InvalidOperationException) { body = null; }
        if (body is null || body.Version is < 1 or > 1000 || body.Lang is not ("en" or "de" or "pl"))
        {
            await FailAsync(ctx, StatusCodes.Status400BadRequest, "Nieprawidłowe dane.");
            return;
        }

        await using var connection = await db.OpenAsync(ct);
        if (!await Schema.AgreementAsync(connection, ct)) { await ctx.Response.WriteAsJsonAsync(new { ready = false }, ct); return; }
        if (await WhoseAsync(ctx, db, connection, token) is not { } whose)
        {
            await FailAsync(ctx, StatusCodes.Status401Unauthorized, "Nie wiadomo, kto się zgadza.");
            return;
        }

        foreach (var id in whose.Ids)
        {
            /* An account and a place once a version (two tabs at the same moment meet at the unique index); a link once a person, up to a limit. */
            var stop = whose.Holder == "link"
                ? $"(SELECT COUNT(*) FROM app.agreement WHERE invitation_id = @id AND version = @version) < {MostPerLink}"
                : $"NOT EXISTS (SELECT 1 FROM app.agreement WITH (UPDLOCK, HOLDLOCK) WHERE {whose.Column} = @id AND version = @version)";
            await using var cmd = new SqlCommand($"""
                INSERT INTO app.agreement (id, {whose.Column}, version, lang, agreed_at)
                SELECT @row, @id, @version, @lang, @now WHERE {stop};
                """, connection);
            cmd.Parameters.AddWithValue("@row", Ids.NewId());
            cmd.Parameters.AddWithValue("@id", id);
            cmd.Parameters.AddWithValue("@version", body.Version);
            cmd.Parameters.AddWithValue("@lang", body.Lang);
            cmd.Parameters.AddWithValue("@now", DateTimeOffset.UtcNow);
            try { await cmd.ExecuteNonQueryAsync(ct); }
            catch (SqlException e) when (e.Number is 2601 or 2627) { /* The other tab was faster: it stands there. */ }
        }
        await SayAsync(ctx, connection, whose, ct);
    }

    private static Task FailAsync(HttpContext ctx, int status, string message)
    {
        ctx.Response.StatusCode = status;
        return ctx.Response.WriteAsJsonAsync(new { error = message });
    }
}
