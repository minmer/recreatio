using System.Data;
using System.Security.Cryptography;
using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-29 (0168) — A LINK GETS A NEW KEY C WHEN ITS AREA GOT A NEW ONE (documentation/orbis/REVIEW-LOG.md, "When somebody leaves").
///
/// <para>
/// C lies under the area key of the epoch in which the link was made. Whoever left the area since then still knows it. So while the epoch
/// of a link is older than that of its area NOTHING NEW is taken in under it (<see cref="NowSql"/>: no snapshot, no piece, no review part),
/// and what is there goes on being read. The browser of the first leader who opens the app makes a new C and brings it here.
/// </para>
///
/// <para>
/// <b>Nobody connects anew.</b> The secret of the link stays, so every connection and every copied link goes on. The old C is kept, wrapped under the same secret
/// (<c>key_before</c>), and opens what was made before until it is made again: there is no moment at which an assistant finds nothing. It
/// takes nothing new in: what comes later is only accepted under the new one. What lay under a C older than that is deleted, and so are the
/// review parts: they hold the keys of the log.
/// </para>
///
/// <para>
/// What this does not do: somebody who led the area could copy the link itself. For them the link is deleted and made anew (as since 0126).
/// </para>
/// </summary>
public static partial class AiAccess
{
    /// <summary>For SQL: C of the access <c>a</c> is the one the caller sealed with, and is as new as the key of its area. Needs <c>@now_key</c>.</summary>
    private const string NowSql = """
        EXISTS (SELECT 1 FROM app.ai_access a JOIN app.area ar ON ar.id = a.area_id
                WHERE a.id = @id AND a.key_id = @now_key AND (a.epoch IS NULL OR a.epoch >= ar.current_epoch))
        """;

    /// <summary>
    /// For the bell (Notify.cs, <c>renewals.waiting</c>): also an area whose link has a key from before somebody left, for those who lead it.
    /// <paramref name="m"/>: the certificate that is asked about. Needs <c>@now</c>.
    /// </summary>
    internal static async Task<string> DueKeysSqlAsync(SqlConnection connection, string m, CancellationToken ct) => !await Schema.ReviewAsync(connection, ct) ? "" : $"""
        OR ({m}.capability = N'admin' AND EXISTS (SELECT 1 FROM app.ai_access x JOIN app.area xa ON xa.id = x.area_id
             WHERE x.area_id = {m}.scope_id AND x.key_wrapped IS NOT NULL AND x.expires_at > @now AND x.epoch < xa.current_epoch))
        """;

    private static Task Waits(HttpContext ctx)
    {
        ctx.Response.StatusCode = StatusCodes.Status409Conflict;
        return ctx.Response.WriteAsJsonAsync(new { error = "Klucz tego obszaru się zmienił — dane dla asystenta czekają, aż aplikację otworzy ktoś, kto prowadzi obszar.", verdict = "epoch" });
    }

    /// <summary>The key a stored envelope lies under: the present C, or the one before (its id stands in the header).</summary>
    internal static byte[] KeyFor(byte[] blob, byte[] key, byte[]? before) =>
        before is not null && Crypto.ReadHeader(blob).KeyId.AsSpan().SequenceEqual(Crypto.KeyId(before)) ? before : key;

    public sealed record RenewKeyRequest(string? Token, int Epoch, string? KeySealed, string? TokenSealed, string? KeyWrapped);

    /// <summary>The new C from the browser of a leader: under the present area key, and wrapped under the same secret as before.</summary>
    private static async Task RenewKeyAsync(HttpContext ctx, Db db, Guid areaId, Guid id, RenewKeyRequest body)
    {
        if (TokenOf(body.Token) is not string token || !EnvelopeOf(body.KeySealed, out var keySealed) || !EnvelopeOf(body.TokenSealed, out var tokenSealed)
            || !EnvelopeOf(body.KeyWrapped, out var keyWrapped) || !IsSealed(keySealed) || !IsSealed(tokenSealed))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Brak zapieczętowanego klucza dostępu.");
            return;
        }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var allowed = await AllowedAsync(ctx, db, connection, areaId, Capability.Admin);
        if (allowed is null) return;
        if (!await Schema.ReviewAsync(connection, ctx.RequestAborted)) { await Fail(ctx, StatusCodes.Status409Conflict, "Najpierw migracja 0168."); return; }

        byte[]? hash;
        await using (var cmd = new SqlCommand("SELECT token_sha256 FROM app.ai_access WHERE id = @id AND area_id = @area AND key_wrapped IS NOT NULL;", connection))
        {
            cmd.Parameters.AddWithValue("@id", id);
            cmd.Parameters.AddWithValue("@area", areaId);
            hash = await cmd.ExecuteScalarAsync(ctx.RequestAborted) as byte[];
        }
        if (hash is null || !CryptographicOperations.FixedTimeEquals(hash, Token.HashSecret(token))) { await Fail(ctx, StatusCodes.Status404NotFound, "Nie ma takiego dostępu."); return; }
        if (KeyIdOf(token, id, keyWrapped) is not byte[] keyId) { await Fail(ctx, StatusCodes.Status400BadRequest, "Klucz nie pasuje do linku."); return; }

        /* One statement decides: two leaders at once, or an area that changed again meanwhile — only one new C, only for the present epoch. */
        await using var update = new SqlCommand("""
            SET XACT_ABORT ON;
            BEGIN TRANSACTION;
            DECLARE @old TABLE (key_id varbinary(16));
            UPDATE a SET key_before = a.key_wrapped, key_wrapped = @wrapped, key_id = @key, key_sealed = @sealed, token_sealed = @token, epoch = @epoch
            OUTPUT deleted.key_id INTO @old
            FROM app.ai_access a JOIN app.area ar WITH (REPEATABLEREAD) ON ar.id = a.area_id
            WHERE a.id = @id AND a.epoch < @epoch AND ar.current_epoch = @epoch;
            DECLARE @done int = @@ROWCOUNT;
            IF @done = 1
            BEGIN
                UPDATE app.ai_access_part SET review_sealed = NULL, review_mark = NULL, review_at = NULL, review_rests = NULL WHERE access_id = @id;
                UPDATE app.ai_access_part SET snapshot = NULL, mark = NULL, made_at = NULL, entries = NULL
                WHERE access_id = @id AND snapshot IS NOT NULL AND SUBSTRING(snapshot, 5, 16) <> (SELECT key_id FROM @old);
                DELETE FROM app.ai_access_text WHERE access_id = @id AND SUBSTRING(blob, 5, 16) <> (SELECT key_id FROM @old);
            END;
            COMMIT TRANSACTION;
            SELECT @done;
            """, connection);
        update.Parameters.AddWithValue("@id", id);
        update.Parameters.AddWithValue("@epoch", body.Epoch);
        update.Parameters.Add("@wrapped", SqlDbType.VarBinary, MaxEnvelope).Value = keyWrapped;
        update.Parameters.Add("@sealed", SqlDbType.VarBinary, MaxEnvelope).Value = keySealed;
        update.Parameters.Add("@token", SqlDbType.VarBinary, MaxEnvelope).Value = tokenSealed;
        update.Parameters.Add("@key", SqlDbType.VarBinary, 16).Value = keyId;
        var renewed = (int)(await update.ExecuteScalarAsync(ctx.RequestAborted))! == 1;
        await ctx.Response.WriteAsJsonAsync(new { id = Ids.ToText(id), renewed });
    }

    /// <summary>Opens the wrapped C once to try it: the id of the key, or <c>null</c> if it does not fit the secret.</summary>
    private static byte[]? KeyIdOf(string token, Guid id, byte[] wrapped)
    {
        var linkKey = LinkKey(token, id);
        byte[]? key = null;
        try
        {
            key = Crypto.Open(linkKey, WrapAad(id), wrapped);
            return key.Length == Crypto.KeySize ? Crypto.KeyId(key) : null;
        }
        catch (DecryptException) { return null; }
        finally
        {
            CryptographicOperations.ZeroMemory(linkKey);
            if (key is not null) CryptographicOperations.ZeroMemory(key);
        }
    }
}
