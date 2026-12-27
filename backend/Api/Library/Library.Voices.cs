using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-27 (0162, documentation/LIBRARY.md „Voices of a recording") — A VOICE IS A PERSON. A singer's voice in a public area is shown to
/// readers without an account only when the singer was asked and agreed. The service sees ciphertext, so it cannot tell a voice from another
/// file: it keeps the numbers of the files somebody with the right to write there declared, and hands exactly these on. What is not
/// declared is not among them, whatever a browser or an import wrote into the sealed entry.
/// <code>
///   POST /workspace/library/{id}/voices          { singer, agreed: true, files }   the voice of one singer who agreed is in these files (a mix is declared for each)
///   POST /workspace/library/{id}/voices          { agreed: true, files, of }       a mix with the voices of other files in it: whoever agreed there is heard here too (0 = none declared: refused)
///   GET  /workspace/library/{id}/voices          the files declared in this collection (who writes there)
///   POST /workspace/library/voices/withdraw      { singer }   all voices of one singer go, with their files, wherever the caller may write; elsewhere visitors do not get them any more
/// </code>
/// </summary>
public static partial class Library
{
    private const int MaxVoiceFiles = 200;

    private static void MapVoices(WebApplication app)
    {
        app.MapGet("/workspace/library/{id:guid}/voices", VoicesAsync);
        app.MapPost("/workspace/library/{id:guid}/voices", DeclareVoicesAsync);
        app.MapPost("/workspace/library/voices/withdraw", WithdrawVoicesAsync);
    }

    /// <summary><paramref name="Of"/>: instead of a singer, the declared files whose voices are heard in these.</summary>
    public sealed record VoicesRequest(string? Singer, bool? Agreed, List<string>? Files, List<string>? Of = null);
    public sealed record WithdrawVoicesRequest(string? Singer);

    /// <summary>What a request to declare voices says, or why it is refused: without the singer's „yes" nothing is declared.</summary>
    public static (byte[]? Singer, List<Guid>? Files, List<Guid>? Of, string? Error) ReadVoices(VoicesRequest? body)
    {
        if (body?.Agreed is not true) return (null, null, null, "Bez zgody osoby jej głos nie może być publiczny.");
        var singer = SingerOf(body.Singer);
        if ((singer is null) == (body.Of is null) || (body.Of is not null && body.Singer is not null)) return (null, null, null, "Nieczytelna osoba.");
        if (Distinct(body.Files) is not { } files || (body.Of is not null && Distinct(body.Of) is null)) return (null, null, null, $"Podaj od 1 do {MaxVoiceFiles} czytelnych plików.");
        return (singer, files, body.Of is null ? null : Distinct(body.Of), null);
    }

    /// <summary>Each file once; <c>null</c>: none, too many, or one that cannot be read.</summary>
    private static List<Guid>? Distinct(List<string>? texts)
    {
        var files = new List<Guid>();
        foreach (var text in texts ?? [])
        {
            if (!Guid.TryParse(text, out var file)) return null;
            if (!files.Contains(file)) files.Add(file);
        }
        return files.Count is 0 or > MaxVoiceFiles ? null : files;
    }

    /// <summary>A singer: 32 bytes made in the browser (base64url) — nothing the service could read a person from.</summary>
    public static byte[]? SingerOf(string? text)
    {
        if (string.IsNullOrEmpty(text) || text.Length > 64) return null;
        try { var bytes = Base64Url.Decode(text); return bytes.Length == 32 ? bytes : null; }
        catch (FormatException) { return null; }
    }

    internal static async Task<bool> HasVoicesAsync(SqlConnection connection, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT CASE WHEN OBJECT_ID(N'app.library_voice', N'U') IS NULL THEN 0 ELSE 1 END;", connection);
        return (int)(await cmd.ExecuteScalarAsync(ct) ?? 0) == 1;
    }

    /// <summary>The declared files of a collection — <c>null</c>: this database does not know them yet (then no voice is shown to visitors).</summary>
    private static async Task<List<string>?> VoiceFilesAsync(SqlConnection connection, Guid id, CancellationToken ct)
    {
        if (!await HasVoicesAsync(connection, ct)) return null;
        var files = new List<string>();
        await using var cmd = new SqlCommand("SELECT DISTINCT file_id FROM app.library_voice WHERE library_id = @library ORDER BY file_id;", connection);
        cmd.Parameters.AddWithValue("@library", id);
        await using var reader = await cmd.ExecuteReaderAsync(ct);
        while (await reader.ReadAsync(ct)) files.Add(Ids.ToText(reader.GetGuid(0)));
        return files;
    }

    private static async Task VoicesAsync(HttpContext ctx, Db db, Guid id)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write) is null) return;
        await ctx.Response.WriteAsJsonAsync(new { voices = await VoiceFilesAsync(connection, id, ctx.RequestAborted) });
    }

    private static async Task DeclareVoicesAsync(HttpContext ctx, Db db, Guid id, VoicesRequest? body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write) is null) return;
        var (singer, files, of, error) = ReadVoices(body);
        if (files is null) { await Fail(ctx, StatusCodes.Status400BadRequest, error!); return; }
        if (!await HasVoicesAsync(connection, ctx.RequestAborted)) { await Fail(ctx, StatusCodes.Status409Conflict, "Baza danych nie zna jeszcze tej zmiany (0162)."); return; }

        /* All or none: every file lies in this collection, and every voice a mix takes over was declared where it stands. */
        var names = string.Join(", ", files.Select((_, i) => $"@f{i}"));
        var from = string.Join(", ", (of ?? []).Select((_, i) => $"@o{i}"));
        await using var cmd = new SqlCommand(of is not null ? $"""
            IF (SELECT COUNT(*) FROM app.library_file WHERE library_id = @library AND id IN ({names})) <> @count
               OR (SELECT COUNT(DISTINCT file_id) FROM app.library_voice WHERE file_id IN ({from})) <> @of SELECT 0;
            ELSE
            BEGIN
                INSERT INTO app.library_voice (file_id, library_id, singer, agreed_at)
                SELECT f.id, f.library_id, s.singer, SYSDATETIMEOFFSET() FROM app.library_file f
                  CROSS JOIN (SELECT DISTINCT singer FROM app.library_voice WHERE file_id IN ({from})) s
                 WHERE f.id IN ({names}) AND NOT EXISTS (SELECT 1 FROM app.library_voice v WHERE v.file_id = f.id AND v.singer = s.singer);
                SELECT 1;
            END
            """ : $"""
            IF (SELECT COUNT(*) FROM app.library_file WHERE library_id = @library AND id IN ({names})) <> @count SELECT 0;
            ELSE
            BEGIN
                INSERT INTO app.library_voice (file_id, library_id, singer, agreed_at)
                SELECT f.id, f.library_id, @singer, SYSDATETIMEOFFSET() FROM app.library_file f
                 WHERE f.id IN ({names}) AND NOT EXISTS (SELECT 1 FROM app.library_voice v WHERE v.file_id = f.id AND v.singer = @singer);
                SELECT 1;
            END
            """, connection);
        for (var i = 0; i < files.Count; i++) cmd.Parameters.AddWithValue($"@f{i}", files[i]);
        cmd.Parameters.AddWithValue("@library", id);
        cmd.Parameters.AddWithValue("@count", files.Count);
        for (var i = 0; i < (of?.Count ?? 0); i++) cmd.Parameters.AddWithValue($"@o{i}", of![i]);
        if (of is not null) cmd.Parameters.AddWithValue("@of", of.Count);
        else cmd.Parameters.Add("@singer", System.Data.SqlDbType.Binary, 32).Value = singer!;
        if (await cmd.ExecuteScalarAsync(ctx.RequestAborted) is not 1) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiego pliku tu nie ma."); return; }
        await ctx.Response.WriteAsJsonAsync(new { voices = files.Select(Ids.ToText) });
    }

    /// <summary>
    /// ALL VOICES OF ONE SINGER GO: rows and files, in every collection this account may write in. Where it may not (somebody else's mix with this
    /// voice), the file stays with them and loses its declarations: visitors do not get it any more. Only who knows the singer's hash can ask,
    /// and that is made in the studio.
    /// </summary>
    private static async Task WithdrawVoicesAsync(HttpContext ctx, Db db, IConfiguration config, WithdrawVoicesRequest? body)
    {
        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        if (SingerOf(body?.Singer) is not { } singer) { await Fail(ctx, StatusCodes.Status400BadRequest, "Nieczytelna osoba."); return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var gone = new List<(Guid Library, Guid File)>();
        var hidden = 0;
        if (await HasVoicesAsync(connection, ctx.RequestAborted))
        {
            var rows = new List<(Guid Library, Guid Area, Guid File)>();
            await using (var list = new SqlCommand("SELECT v.library_id, l.area_id, v.file_id FROM app.library_voice v JOIN app.library l ON l.id = v.library_id WHERE v.singer = @singer;", connection))
            {
                list.Parameters.Add("@singer", System.Data.SqlDbType.Binary, 32).Value = singer;
                await using var reader = await list.ExecuteReaderAsync(ctx.RequestAborted);
                while (await reader.ReadAsync(ctx.RequestAborted)) rows.Add((reader.GetGuid(0), reader.GetGuid(1), reader.GetGuid(2)));
            }
            foreach (var group in rows.GroupBy(r => (r.Library, r.Area)))
            {
                if (!await Area.MayAsync(connection, who.Value.AccountId, group.Key.Area, Capability.Write, ctx.RequestAborted))
                {
                    foreach (var row in group)
                    {
                        await using var hide = new SqlCommand("DELETE FROM app.library_voice WHERE file_id = @id;", connection);
                        hide.Parameters.AddWithValue("@id", row.File);
                        await hide.ExecuteNonQueryAsync(ctx.RequestAborted);
                        hidden++;
                    }
                    continue;
                }
                foreach (var row in group)
                {
                    await using var drop = new SqlCommand("DELETE FROM app.library_file WHERE id = @id AND library_id = @library;", connection);
                    drop.Parameters.AddWithValue("@id", row.File);
                    drop.Parameters.AddWithValue("@library", row.Library);
                    await drop.ExecuteNonQueryAsync(ctx.RequestAborted);
                    DropStoredFile(config, row.Library, row.File);
                    gone.Add((row.Library, row.File));
                }
            }
        }
        await ctx.Response.WriteAsJsonAsync(new { files = gone.Select(g => new { libraryId = Ids.ToText(g.Library), fileId = Ids.ToText(g.File) }), hidden });
    }
}
