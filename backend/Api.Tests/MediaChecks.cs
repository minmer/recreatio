using Api;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;

/// <summary>
/// 2026-12-11 — MEDIEN IN STÜCKEN (Library.Media.cs, documentation/cogita-layers/DESIGN.md §5): Stücke annehmen, zusammensetzen,
/// Quote, Lesen in Bereichen. Ohne Datenbank — nur Dateien in einem eigenen Ordner.
/// </summary>
internal static class MediaChecks
{
    public static async Task RunAsync(Action<bool, string> check)
    {
        /* -- Gestalt eines Stücks ------------------------------------------------------------------------------------------- */
        check(Library.MediaPartShape(0, "application/octet-stream", 100), "media part: head accepted");
        check(Library.MediaPartShape(125, "application/octet-stream", 4L * 1024 * 1024 + 48), "media part: a 4 MiB piece accepted");
        check(!Library.MediaPartShape(-1, "application/octet-stream", 100) && !Library.MediaPartShape(Library.MaxMediaParts, "application/octet-stream", 100), "media part: number in range");
        check(!Library.MediaPartShape(1, "text/plain", 100) && !Library.MediaPartShape(1, null, 100), "media part: only octet-stream");
        check(!Library.MediaPartShape(1, "application/octet-stream", 0) && !Library.MediaPartShape(1, "application/octet-stream", null)
            && !Library.MediaPartShape(1, "application/octet-stream", Library.MaxMediaPart + 1), "media part: length from 1 to the part limit");
        check(Library.MaxMedia == 500L * 1024 * 1024 && Library.MaxMediaParts * 4L * 1024 * 1024 >= Library.MaxMedia, "media: 500 MB fit into the part count");

        /* -- Das Kennzeichen am Anfang -------------------------------------------------------------------------------------- */
        check(Library.LooksPieced(new byte[] { 0x52, 0x43, 0x50, 0x32, 0, 0, 0, 80, 1, 2 }), "pieced head: RCP2 and a head length");
        check(!Library.LooksPieced(new byte[] { 0x52, 0x43, 0x01, 0x01, 0, 0, 0, 80 }), "pieced head: a one-envelope file is not pieced");
        check(!Library.LooksPieced(new byte[] { 0x52, 0x43, 0x50, 0x32, 0, 1, 0, 0 }), "pieced head: head over 64 KB refused");
        check(!Library.LooksPieced(new byte[] { 0x52, 0x43, 0x50, 0x32, 0, 0, 0, 0 }), "pieced head: empty head refused");
        check(!Library.LooksPieced(new byte[] { 0x52, 0x43, 0x50 }), "pieced head: too short");

        /* -- Quote ---------------------------------------------------------------------------------------------------------- */
        const long gb = 1024L * 1024 * 1024;
        check(Library.MediaFits(0, 300L * 1024 * 1024), "quota: 300 MB into an empty library");
        check(Library.MediaFits(2 * gb - 100, 100) && !Library.MediaFits(2 * gb - 99, 100), "quota: exactly up to 2 GB");
        check(!Library.MediaFits(0, Library.MaxMediaSealed + 1), "quota: one medium at most 500 MB sealed");
        check(!Library.MediaFits(0, 0), "quota: an empty medium is refused");

        /* -- Stücke ablegen, Lücken finden, zusammensetzen, aufräumen ---------------------------------------------------------- */
        var folder = Path.Combine(Path.GetTempPath(), "rc-media-checks-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(folder);
        try
        {
            var fileId = Guid.NewGuid();
            var other = Guid.NewGuid();
            var parts = new[] { Bytes(0, 40), Bytes(40, 100), Bytes(140, 60) };
            await File.WriteAllBytesAsync(Library.MediaPartPath(folder, fileId, 0), parts[0]);
            await File.WriteAllBytesAsync(Library.MediaPartPath(folder, fileId, 2), parts[2]);
            await File.WriteAllBytesAsync(Library.MediaPartPath(folder, other, 0), Bytes(0, 7));
            var (size1, missing1) = Library.MediaPartsOf(folder, fileId, 3);
            check(missing1.SequenceEqual([1]) && size1 == 100, "parts: the missing piece is named");
            check(Library.OtherMediaParts(folder, fileId, Library.MediaPartPath(folder, fileId, 2)) == 40, "parts: other parts of the same file only");

            await File.WriteAllBytesAsync(Library.MediaPartPath(folder, fileId, 1), parts[1]);
            var (size, missing) = Library.MediaPartsOf(folder, fileId, 3);
            check(missing.Count == 0 && size == 200, "parts: all there");
            var target = Path.Combine(folder, fileId.ToString("N") + ".sealed");
            await Library.JoinMediaPartsAsync(folder, fileId, 3, target, size, CancellationToken.None);
            check((await File.ReadAllBytesAsync(target)).SequenceEqual(Bytes(0, 200)), "join: parts in their order");
            check(!File.Exists(target + ".joining"), "join: no temporary file left");

            var wrong = false;
            try { await Library.JoinMediaPartsAsync(folder, fileId, 3, Path.Combine(folder, "x.sealed"), size + 1, CancellationToken.None); }
            catch (IOException) { wrong = true; }
            check(wrong && !File.Exists(Path.Combine(folder, "x.sealed")), "join: a size mismatch leaves nothing behind");

            var exists = false;
            try { await Library.JoinMediaPartsAsync(folder, fileId, 3, target, size, CancellationToken.None); }
            catch (IOException) { exists = true; }
            check(exists, "join: an existing file is never overwritten");

            File.SetLastWriteTimeUtc(Library.MediaPartPath(folder, other, 0), DateTime.UtcNow.AddDays(-2));
            Library.DropMediaParts(folder, null, TimeSpan.FromHours(24));
            check(!File.Exists(Library.MediaPartPath(folder, other, 0)) && File.Exists(Library.MediaPartPath(folder, fileId, 0)), "cleanup: only stale parts go");
            Library.DropMediaParts(folder, fileId, null);
            check(Library.MediaPartsOf(folder, fileId, 3).Missing.Count == 3 && File.Exists(target), "cleanup: a finished file drops its parts, keeps the file");

            /* -- Lesen in Bereichen ------------------------------------------------------------------------------------------- */
            var services = new ServiceCollection().AddLogging().BuildServiceProvider();
            var ranged = await Send(services, target, "bytes=10-19");
            check(ranged.Status == 206 && ranged.Body.SequenceEqual(Bytes(10, 10)), "range: only the asked bytes");
            check(ranged.Headers["Content-Range"] == "bytes 10-19/200" && ranged.Headers["Accept-Ranges"] == "bytes", "range: content-range and accept-ranges");
            check(ranged.Headers["X-Epoch"] == "3", "range: the epoch travels with every part");
            var tail = await Send(services, target, "bytes=190-");
            check(tail.Status == 206 && tail.Body.SequenceEqual(Bytes(190, 10)), "range: open-ended to the end");
            var whole = await Send(services, target, null);
            check(whole.Status == 200 && whole.Body.Length == 200 && whole.Headers["Accept-Ranges"] == "bytes", "range: without a range the whole file");
            var outside = await Send(services, target, "bytes=500-600");
            check(outside.Status == 416, "range: beyond the end is refused");
        }
        finally
        {
            try { Directory.Delete(folder, recursive: true); } catch (IOException) { }
        }
    }

    private static byte[] Bytes(int from, int count) => Enumerable.Range(from, count).Select(i => (byte)(i % 251)).ToArray();

    private static async Task<(int Status, byte[] Body, Dictionary<string, string> Headers)> Send(IServiceProvider services, string path, string? range)
    {
        var ctx = new DefaultHttpContext { RequestServices = services };
        ctx.Request.Method = "GET";
        if (range is not null) ctx.Request.Headers.Range = range;
        var body = new MemoryStream();
        ctx.Response.Body = body;
        await Library.SendSealedFileAsync(ctx, path, 3);
        return (ctx.Response.StatusCode, body.ToArray(), ctx.Response.Headers.ToDictionary(h => h.Key, h => h.Value.ToString()));
    }
}
