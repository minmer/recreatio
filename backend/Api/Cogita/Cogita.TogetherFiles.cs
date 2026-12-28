using Kernel;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 2026-12-28 (documentation/LITURGY.md, „Share by link") — THE SHEET MUSIC OF A LINK: sealed pieces under the key of the link, beside the session, without
/// a table of their own.
///
/// <code>
///   where        <c>&lt;Cogita:FileDirectory&gt;/together/&lt;session&gt;/&lt;file&gt;-&lt;n&gt;</c> — the folder belongs to the session and goes with it
///   who writes   the host, as long as the session stands: <c>PUT /cogita/session/{id}/file/{file}/{n}</c>; the same piece twice replaces the first
///   who reads    whoever may follow (the same check as for the text): <c>GET</c>, piece by piece, never kept by the browser
///   how much     <see cref="MaxTogetherBytes"/> per link, and the server's drive keeps its free space (Library.Quota.cs)
/// </code>
///
/// Names, kinds and the order of the pages stand in the sealed text; here are only random numbers and sizes. A folder whose session is gone (its area was
/// deleted, the service stopped in between) is taken away by the clock.
/// </summary>
public static partial class Cogita
{
    /// <summary>One piece: 1 MiB and its envelope — with room.</summary>
    public const int MaxTogetherPiece = 1024 * 1024 + 4096;
    /// <summary>All pieces of one link: 100 MB of pages and what sealing adds. The browser says „100 MB" before it sends.</summary>
    public const long MaxTogetherBytes = 104L * 1024 * 1024;
    private const int MaxTogetherPieces = 1500;
    private const int MaxPiecesOfFile = 64;

    private static string? togetherRoot;

    private static void MapTogetherFiles(WebApplication app)
    {
        togetherRoot = Path.Combine(Library.FileRoot(app.Configuration), "together");
        app.MapPut("/cogita/session/{id:guid}/file/{fileId:guid}/{n:int}", PutTogetherPieceAsync)
            .WithMetadata(new Microsoft.AspNetCore.Mvc.RequestSizeLimitAttribute(MaxTogetherPiece));
        app.MapGet("/cogita/session/{id:guid}/file/{fileId:guid}/{n:int}", GetTogetherPieceAsync);
    }

    internal static string TogetherFolder(string root, Guid session) => Path.Combine(root, session.ToString("N"));
    internal static string TogetherPiecePath(string root, Guid session, Guid file, int n) =>
        Path.Combine(TogetherFolder(root, session), $"{file:N}-{n.ToString(System.Globalization.CultureInfo.InvariantCulture)}");

    /// <summary>What a link holds: bytes and pieces, without the one that is about to be replaced.</summary>
    internal static (long Bytes, int Pieces) TogetherHolds(string root, Guid session, string? except = null)
    {
        var folder = new DirectoryInfo(TogetherFolder(root, session));
        if (!folder.Exists) return (0, 0);
        var files = folder.EnumerateFiles().Where(f => !f.Name.EndsWith(".tmp", StringComparison.Ordinal) && (except is null || !string.Equals(f.FullName, Path.GetFullPath(except), StringComparison.OrdinalIgnoreCase))).ToList();
        return (files.Sum(f => f.Length), files.Count);
    }

    /// <summary>May one more piece of this size come?</summary>
    internal static bool TogetherFits(long bytes, int pieces, long size) => size > 0 && size <= MaxTogetherPiece && bytes + size <= MaxTogetherBytes && pieces < MaxTogetherPieces;

    internal static void DropTogetherFiles(string? root, Guid session)
    {
        if (root is null) return;
        try
        {
            var folder = TogetherFolder(root, session);
            if (Directory.Exists(folder)) Directory.Delete(folder, recursive: true);
        }
        catch (IOException) { /* the clock takes it with its next round */ }
        catch (UnauthorizedAccessException) { }
    }

    private static async Task PutTogetherPieceAsync(HttpContext ctx, Db db, IConfiguration config, Guid id, Guid fileId, int n)
    {
        var limit = ctx.Features.Get<IHttpMaxRequestBodySizeFeature>();
        if (limit is { IsReadOnly: false }) limit.MaxRequestBodySize = MaxTogetherPiece;
        if (n < 0 || n >= MaxPiecesOfFile || ctx.Request.ContentType != "application/octet-stream" || ctx.Request.ContentLength is not long size || size is < 1 or > MaxTogetherPiece)
        {
            await Fail(ctx, StatusCodes.Status400BadRequest, "Niepoprawny kawałek nut.");
            return;
        }
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var presence = await PresenceAsync(ctx, db, connection, id, CredentialsOf(ctx));
        if (presence is null || presence.Session.Kind != Together || presence.Session.State == "closed" || !JoinOpen(presence.Session, DateTimeOffset.UtcNow)) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiej sesji nie ma."); return; }
        if (!presence.Host) { await Fail(ctx, StatusCodes.Status403Forbidden, "Tutaj pisze tylko prowadzący."); return; }

        var root = togetherRoot!;
        var path = TogetherPiecePath(root, id, fileId, n);
        var (bytes, pieces) = TogetherHolds(root, id, path);
        if (!TogetherFits(bytes, pieces, size)) { await Fail(ctx, StatusCodes.Status413PayloadTooLarge, "Nuty jednego linku mogą mieć najwyżej 100 MB."); return; }
        if (!Library.DiskRoom(config, size)) { await Library.FailDiskFull(ctx); return; }

        Directory.CreateDirectory(TogetherFolder(root, id));
        /* First whole, then under its name: a piece that came halfway never counts as there. */
        var temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            await Library.CopyBodyAsync(ctx, temp, size);
            File.Move(temp, path, overwrite: true);
        }
        catch
        {
            try { File.Delete(temp); } catch (IOException) { }
            throw;
        }
        await ctx.Response.WriteAsJsonAsync(new { piece = n, size });
    }

    private static async Task GetTogetherPieceAsync(HttpContext ctx, Db db, Guid id, Guid fileId, int n)
    {
        await using var connection = await db.OpenAsync(ctx.RequestAborted);
        var cred = CredentialsOf(ctx);
        var presence = StillIn(await LiveRoom.PresenceAsync(ctx, db, connection, id, cred), cred);
        if (presence is null || presence.Session.Kind != Together) { await Fail(ctx, StatusCodes.Status404NotFound, "Takiej sesji nie ma."); return; }
        if (await TogetherRoomAsync(connection, presence, LiveRoom.ParticipantOf(ctx), ctx.RequestAborted) is { } full) { await Fail(ctx, full.Status, full.Message); return; }
        var path = TogetherPiecePath(togetherRoot!, id, fileId, n);
        if (n < 0 || !File.Exists(path)) { await Fail(ctx, StatusCodes.Status404NotFound, "Tej strony nut nie ma."); return; }
        /* When the link ends, nothing of it may still lie in the browser. */
        ctx.Response.Headers.CacheControl = "no-store";
        ctx.Response.Headers.XContentTypeOptions = "nosniff";
        await TypedResults.PhysicalFile(Path.GetFullPath(path), "application/octet-stream").ExecuteAsync(ctx);
    }

    /// <summary>Folders whose session is gone (older than ten minutes: one that is being filled right now is left alone).</summary>
    internal static async Task<int> SweepTogetherFilesAsync(SqlConnection connection, string? root, CancellationToken ct)
    {
        if (root is null || !Directory.Exists(root)) return 0;
        var gone = 0;
        foreach (var folder in new DirectoryInfo(root).EnumerateDirectories())
        {
            if (!Guid.TryParseExact(folder.Name, "N", out var id) || folder.CreationTimeUtc > DateTime.UtcNow.AddMinutes(-10)) continue;
            if (await SessionAsync(connection, id, ct) is not null) continue;
            DropTogetherFiles(root, id);
            gone++;
        }
        return gone;
    }
}
