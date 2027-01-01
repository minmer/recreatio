using Kernel;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-11 — MEDIEN EINER BAZA IN STÜCKEN (documentation/cogita-layers/DESIGN.md §5, D5–D7).
///
/// <para>
/// Ein Odcinek (Hörspiel, Podcast, Film) ist länger, als eine Datei in EINER Hülle sein darf (50 MB). Der Browser versiegelt
/// ihn Stück für Stück (<c>cogita/media/mediaSeal.ts</c>: der Anfang mit dem versiegelten Kopf, dann Stücke zu 4 MiB, jedes
/// eine Hülle des Kernels unter dem Schlüssel der Datei, abgeleitet vom Epochenschlüssel des Bereichs) und schickt jedes für
/// sich: <c>PUT …/media/{fileId}/part/{n}</c> (n = 0 der Anfang, 1… die Stücke). Bricht das Netz ab, geht nur dieses Stück noch
/// einmal. <c>POST …/media/{fileId}/finish?epoch&amp;parts</c> setzt sie in ihrer Reihenfolge zu EINER versiegelten Datei
/// zusammen — neben den anderen Dateien der Bibliothek, mit einer Zeile <c>app.library_file</c> wie jede (dieselbe Quote,
/// dasselbe Löschen, dieselben Wege zum Lesen). Gelesen wird sie in Bereichen (<c>Range</c>, <see cref="SendSealedFileAsync"/>):
/// der Browser holt nur die Stücke, die er gerade spielt.
/// </para>
///
/// <para>
/// 2026-12-23 — die Quote und der freie Platz auf dem Datenträger: Library.Quota.cs, schon beim Stück geprüft.
/// </para>
///
/// <para>
/// Der Dienst öffnet nichts: er prüft nur Grössen, das Kennzeichen am Anfang („RCP2") und die Quote. Liegengebliebene Stücke
/// (kein finish) räumt jedes neue Stück nach einem Tag fort.
/// </para>
/// </summary>
public static partial class Library
{
    /// <summary>Ein Medium, unversiegelt (D7) — lange Filme gehören in Segmente.</summary>
    internal const long MaxMedia = 500L * 1024 * 1024;

    /// <summary>Ein Stück: 4 MiB und seine Hülle — mit Luft, wie bei den Dateilinks.</summary>
    internal const long MaxMediaPart = 8L * 1024 * 1024 + 64 * 1024;

    /// <summary>Der Anfang und höchstens so viele Stücke (500 MB / 4 MiB = 125).</summary>
    internal const int MaxMediaParts = 200;

    /// <summary>Die ganze versiegelte Datei: das Medium, je Stück 48 Bytes Hülle, der Anfang.</summary>
    internal const long MaxMediaSealed = MaxMedia + MaxMediaParts * 48L + 65536;

    private static readonly TimeSpan MediaPartsKept = TimeSpan.FromHours(24);

    private static void MapMedia(WebApplication app)
    {
        app.MapPut("/workspace/library/{id:guid}/media/{fileId:guid}/part/{n:int}", MediaPartAsync)
            .WithMetadata(new Microsoft.AspNetCore.Mvc.RequestSizeLimitAttribute(MaxMediaPart));
        app.MapPost("/workspace/library/{id:guid}/media/{fileId:guid}/finish", MediaFinishAsync);
    }

    /// <summary>Passt ein Medium noch in die Bibliothek (dieselbe Quote wie jede Datei, Library.Quota.cs)?</summary>
    internal static bool MediaFits(long used, long size, long quota) => size > 0 && size <= MaxMediaSealed && QuotaFits(used, size, quota);

    private static async Task<long> UsedAsync(SqlConnection connection, SqlTransaction? tx, Guid id, CancellationToken ct)
    {
        await using var cmd = new SqlCommand(tx is null
            ? "SELECT COALESCE(SUM(CAST(size AS bigint)), 0) FROM app.library_file WHERE library_id = @library;"
            : "SELECT COALESCE(SUM(CAST(size AS bigint)), 0) FROM app.library_file WITH (UPDLOCK, HOLDLOCK) WHERE library_id = @library;", connection, tx);
        cmd.Parameters.AddWithValue("@library", id);
        return (long)(await cmd.ExecuteScalarAsync(ct) ?? 0L);
    }

    internal static string MediaPartPath(string folder, Guid fileId, int n) =>
        Path.Combine(folder, "media-" + fileId.ToString("N") + ".part-" + n.ToString(System.Globalization.CultureInfo.InvariantCulture));

    /// <summary>Darf ein Stück so aussehen? Nummer, Art, Länge.</summary>
    internal static bool MediaPartShape(int n, string? contentType, long? length) =>
        n >= 0 && n < MaxMediaParts && contentType == "application/octet-stream" && length is long size && size >= 1 && size <= MaxMediaPart;

    /// <summary>Beginnt hier eine Datei in Stücken („RCP2", dann die Länge des Kopfs — höchstens 64 KB)?</summary>
    internal static bool LooksPieced(ReadOnlySpan<byte> first) =>
        first.Length >= 8 && first[0] == 0x52 && first[1] == 0x43 && first[2] == 0x50 && first[3] == 0x32
        && System.Buffers.Binary.BinaryPrimitives.ReadUInt32BigEndian(first[4..8]) is var head && head > 0 && head + 8 <= 65536;

    /// <summary>Stücke fortschaffen — die einer Datei, oder (<paramref name="olderThan"/>) die liegengebliebenen aller Dateien.</summary>
    internal static void DropMediaParts(string folder, Guid? fileId, TimeSpan? olderThan)
    {
        if (!Directory.Exists(folder)) return;
        var pattern = fileId is Guid one ? "media-" + one.ToString("N") + ".part-*" : "media-*.part-*";
        foreach (var path in Directory.EnumerateFiles(folder, pattern))
        {
            try
            {
                if (olderThan is TimeSpan age && File.GetLastWriteTimeUtc(path) > DateTime.UtcNow - age) continue;
                File.Delete(path);
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }
    }

    /// <summary>Die Stücke 0…<paramref name="parts"/>−1 einer Datei: wie gross zusammen, und welche fehlen.</summary>
    internal static (long Size, List<int> Missing) MediaPartsOf(string folder, Guid fileId, int parts)
    {
        long size = 0;
        var missing = new List<int>();
        for (var n = 0; n < parts; n++)
        {
            var part = MediaPartPath(folder, fileId, n);
            if (File.Exists(part)) size += new FileInfo(part).Length;
            else missing.Add(n);
        }
        return (size, missing);
    }

    /// <summary>Die Bytes der anderen Stücke dieser Datei (ohne <paramref name="except"/>) — damit keine über die Grenze wächst.</summary>
    internal static long OtherMediaParts(string folder, Guid fileId, string except) =>
        !Directory.Exists(folder) ? 0 : Directory.EnumerateFiles(folder, "media-" + fileId.ToString("N") + ".part-*")
            .Where(one => !one.EndsWith(".tmp", StringComparison.Ordinal) && !string.Equals(one, except, StringComparison.OrdinalIgnoreCase))
            .Sum(one => new FileInfo(one).Length);

    /// <summary>Die Stücke in ihrer Reihenfolge zu einer Datei — erst unter einem Zwischennamen, dann unter ihrem.</summary>
    internal static async Task JoinMediaPartsAsync(string folder, Guid fileId, int parts, string target, long size, CancellationToken ct)
    {
        var temp = target + ".joining";
        try
        {
            await using (var file = new FileStream(temp, FileMode.Create, FileAccess.Write, FileShare.None, 81920, true))
            {
                for (var n = 0; n < parts; n++)
                {
                    await using var part = new FileStream(MediaPartPath(folder, fileId, n), FileMode.Open, FileAccess.Read, FileShare.Read, 81920, true);
                    await part.CopyToAsync(file, ct);
                }
                await file.FlushAsync(ct);
                if (file.Length != size) throw new IOException("Media parts changed while joining.");
            }
            File.Move(temp, target, overwrite: false);
        }
        catch
        {
            try { File.Delete(temp); } catch (IOException) { }
            throw;
        }
    }

    /// <summary>
    /// EINE VERSIEGELTE DATEI HINAUS — mit <c>Range</c> (ein Spieler holt nur, was er spielt; ein abgebrochenes Herunterladen
    /// nur den Rest). Für die Dateien eines Kontos, eines Platzes und einer öffentlichen Baza gleich.
    /// </summary>
    /// <param name="askAgain">0172 — from a library that keeps rights: the browser asks every time, so a right that got narrower holds at once.</param>
    internal static Task SendSealedFileAsync(HttpContext ctx, string path, int epoch, bool askAgain = false)
    {
        ctx.Response.Headers.CacheControl = askAgain ? "private, no-cache" : "private, max-age=86400";
        ctx.Response.Headers.XContentTypeOptions = "nosniff";
        ctx.Response.Headers["X-Epoch"] = epoch.ToString(System.Globalization.CultureInfo.InvariantCulture);
        return TypedResults.PhysicalFile(Path.GetFullPath(path), "application/octet-stream", enableRangeProcessing: true).ExecuteAsync(ctx);
    }

    /// <summary>EIN STÜCK. Dasselbe Stück zweimal ersetzt das erste — ein abgebrochenes darf einfach noch einmal kommen.</summary>
    private static async Task MediaPartAsync(HttpContext ctx, Db db, IConfiguration config, Guid id, Guid fileId, int n, int? reach = null)
    {
        var limit = ctx.Features.Get<Microsoft.AspNetCore.Http.Features.IHttpMaxRequestBodySizeFeature>();
        if (limit is { IsReadOnly: false }) limit.MaxRequestBodySize = MaxMediaPart;

        if (!MediaPartShape(n, ctx.Request.ContentType, ctx.Request.ContentLength))
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Niepoprawny kawałek nagrania.");
            return;
        }
        var size = ctx.Request.ContentLength!.Value;

        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        if (await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write) is not { } library) return;
        /* 0172 — said at the first piece already: nobody uploads for an hour to be refused at the end. */
        if (!(await FileMayComeAsync(ctx, connection, who.Value.AccountId, id, library.AreaId, reach)).May) return;
        if (await FileRowAsync(connection, id, fileId, ctx.RequestAborted) is not null)
        {
            await Fail(ctx, StatusCodes.Status409Conflict, "Ten plik już jest.");
            return;
        }

        var folder = FileFolder(config, id);
        Directory.CreateDirectory(folder);
        DropMediaParts(folder, null, MediaPartsKept);

        var path = MediaPartPath(folder, fileId, n);
        var others = OtherMediaParts(folder, fileId, path);
        if (others + size > MaxMediaSealed)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nagranie może mieć najwyżej 500 MB.");
            return;
        }
        /* 2026-12-23 — schon beim Stück: passt das Nagranie noch in die Bibliothek, und bleibt auf dem Datenträger genug frei
           (das Stück, und beim Zusammensetzen die ganze Datei daneben)? Sonst ginge ein langes Hochladen erst am Ende schief. */
        var quotaBytes = LibraryQuota(config);
        var used = await UsedAsync(connection, null, id, ctx.RequestAborted);
        if (!QuotaFits(used, others + size, quotaBytes)) { await FailLibraryFull(ctx, quotaBytes, used); return; }
        if (!DiskRoom(config, PartNeeds(others, size))) { await FailDiskFull(ctx); return; }

        /* Erst ganz, dann unter seinem Namen: ein halb angekommenes Stück zählt nie als da. */
        var temp = path + ".tmp";
        try
        {
            await CopyBodyAsync(ctx, temp, size);
            File.Move(temp, path, overwrite: true);
        }
        catch
        {
            try { File.Delete(temp); } catch (IOException) { }
            throw;
        }

        await ctx.Response.WriteAsJsonAsync(new { part = n, size });
    }

    /// <summary>
    /// DIE STÜCKE ZUSAMMENSETZEN und die Datei anlegen. Fehlen Stücke, sagt die Antwort welche (409, <c>missing</c>); ein
    /// zweites finish nach einem Abbruch sagt, was schon da ist.
    /// </summary>
    private static async Task MediaFinishAsync(HttpContext ctx, Db db, IConfiguration config, Guid id, Guid fileId, int? epoch, int? parts, int? reach = null)
    {
        if (parts is not int count || count < 2 || count > MaxMediaParts)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Niepoprawna liczba kawałków.");
            return;
        }

        var who = await Auth.WhoAsync(ctx, db);
        if (who is null) { ctx.Response.StatusCode = StatusCodes.Status401Unauthorized; return; }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var library = await AllowedAsync(ctx, connection, who.Value.AccountId, id, Capability.Write);
        if (library is null) return;
        if (epoch is not int e || e < 1 || e > library.Value.CurrentEpoch)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nie ma takiej epoki grupy.");
            return;
        }

        /* Schon angelegt (ein wiederholtes finish): sagen, was da ist. */
        if (await FileRowAsync(connection, id, fileId, ctx.RequestAborted) is { } had)
        {
            await ctx.Response.WriteAsJsonAsync(new { fileId = Ids.ToText(fileId), epoch = had.Epoch, size = had.Size, already = true });
            return;
        }
        (var may, reach) = await FileMayComeAsync(ctx, connection, who.Value.AccountId, id, library.Value.AreaId, reach);
        if (!may) return;

        var folder = FileFolder(config, id);
        var (size, missing) = MediaPartsOf(folder, fileId, count);
        if (missing.Count > 0)
        {
            ctx.Response.StatusCode = StatusCodes.Status409Conflict;
            await ctx.Response.WriteAsJsonAsync(new { error = "Brakuje kawałków nagrania — wyślij je jeszcze raz.", missing });
            return;
        }
        if (size > MaxMediaSealed)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Nagranie może mieć najwyżej 500 MB.");
            return;
        }
        var first = new byte[8];
        await using (var head = new FileStream(MediaPartPath(folder, fileId, 0), FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            if (await head.ReadAtLeastAsync(first, 8, throwOnEndOfStream: false, ctx.RequestAborted) < 8 || !LooksPieced(first))
            {
                await Fail(ctx, StatusCodes.Status400BadRequest, "To nie jest zaszyfrowane nagranie.");
                return;
            }
        }

        await using var tx = (SqlTransaction)await connection.BeginTransactionAsync(ctx.RequestAborted);
        var quotaBytes = LibraryQuota(config);
        var used = await UsedAsync(connection, tx, id, ctx.RequestAborted);
        if (!MediaFits(used, size, quotaBytes)) { await FailLibraryFull(ctx, quotaBytes, used); return; }
        /* Die Stücke liegen schon auf dem Datenträger; das Zusammensetzen braucht die ganze Datei noch einmal daneben. */
        if (!DiskRoom(config, size)) { await FailDiskFull(ctx); return; }

        var path = SealedPath(config, id, fileId);
        try
        {
            await JoinMediaPartsAsync(folder, fileId, count, path, size, ctx.RequestAborted);
            if (!await FileMayStayAsync(connection, tx, id, library.Value.AreaId, reach, ctx.RequestAborted))
            {
                await tx.RollbackAsync(ctx.RequestAborted);
                try { File.Delete(path); } catch (IOException) { }
                await FailFileAsync(ctx, id, reach, reach is null);
                return;
            }
            await using var insert = new SqlCommand("""
                INSERT INTO app.library_file (id, library_id, epoch, size, created_at) VALUES (@id, @library, @epoch, @size, SYSDATETIMEOFFSET());
                """, connection, tx);
            insert.Parameters.AddWithValue("@id", fileId);
            insert.Parameters.AddWithValue("@library", id);
            insert.Parameters.AddWithValue("@epoch", e);
            insert.Parameters.AddWithValue("@size", (int)size);
            await insert.ExecuteNonQueryAsync(ctx.RequestAborted);
            await MarkFileAsync(connection, tx, fileId, reach, ctx.RequestAborted);
            await tx.CommitAsync(ctx.RequestAborted);
        }
        catch
        {
            try { File.Delete(path); } catch (IOException) { }
            throw;
        }

        DropMediaParts(folder, fileId, null);
        await ctx.Response.WriteAsJsonAsync(new { fileId = Ids.ToText(fileId), epoch = e, size });
    }
}
