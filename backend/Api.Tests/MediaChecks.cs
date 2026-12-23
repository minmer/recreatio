using Api;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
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
        static IConfiguration Config(params (string Key, string? Value)[] pairs) =>
            new ConfigurationBuilder().AddInMemoryCollection(pairs.Select(p => new KeyValuePair<string, string?>(p.Key, p.Value))).Build();

        /* 2026-12-23 — die Quote aus der Konfiguration (Library.Quota.cs): Standard 10 GB, eigene Zahl, ungültig = Standard. */
        check(Library.LibraryQuota(Config()) == 10 * gb, "quota: default 10 GB without a setting");
        check(Library.LibraryQuota(Config(("Cogita:LibraryQuotaGb", "25"))) == 25 * gb, "quota: a custom value (25 GB)");
        check(Library.LibraryQuota(Config(("Cogita:LibraryQuotaGb", "2.5"))) == (long)(2.5 * gb), "quota: a decimal value in invariant culture");
        check(new[] { "", "abc", "-3", "0", "NaN", "Infinity", "1e9", "10,5" }.All(bad => Library.LibraryQuota(Config(("Cogita:LibraryQuotaGb", bad))) == 10 * gb),
            "quota: an invalid value (empty, text, negative, zero, NaN, huge, comma) means the default");
        var quota = Library.LibraryQuota(Config());
        check(Library.QuotaFits(quota - 100, 100, quota) && !Library.QuotaFits(quota - 99, 100, quota), "quota: exactly up to the configured limit");
        check(Library.MediaFits(0, 300L * 1024 * 1024, quota), "quota: 300 MB into an empty library");
        check(Library.MediaFits(quota - 100, 100, quota) && !Library.MediaFits(quota - 99, 100, quota), "quota: a medium exactly up to the limit");
        check(Library.MediaFits(3 * gb, 400L * 1024 * 1024, quota) && !Library.MediaFits(3 * gb, 400L * 1024 * 1024, 2 * gb), "quota: past the old 2 GB only with the new limit");
        check(!Library.MediaFits(0, Library.MaxMediaSealed + 1, quota), "quota: one medium at most 500 MB sealed");
        check(!Library.MediaFits(0, 0, quota), "quota: an empty medium is refused");

        /* -- Den Datenträger schützen ----------------------------------------------------------------------------------------- */
        check(Library.KeepFree(Config()) == 5 * gb && Library.KeepFree(Config(("Cogita:KeepFreeGb", "12"))) == 12 * gb, "disk: keep 5 GB free by default, or the setting");
        check(Library.KeepFree(Config(("Cogita:KeepFreeGb", "0"))) == 0 && Library.KeepFree(Config(("Cogita:KeepFreeGb", "-1"))) == 5 * gb, "disk: 0 allowed, an invalid value means the default");
        check(Library.DiskFits(6 * gb, gb, 5 * gb) && !Library.DiskFits(6 * gb, gb + 1, 5 * gb), "disk: exactly the kept space stays free");
        check(Library.DiskFits(null, 100 * gb, 5 * gb), "disk: an unmeasurable drive does not refuse");
        const long mb = 1024L * 1024;
        check(Library.PartNeeds(96 * mb, 4 * mb) == 104 * mb, "disk: a piece counts itself and the joined file beside the pieces");
        check(!Library.DiskFits(5 * gb + 100 * mb, Library.PartNeeds(96 * mb, 4 * mb), 5 * gb) && Library.DiskFits(5 * gb + 104 * mb, Library.PartNeeds(96 * mb, 4 * mb), 5 * gb),
            "disk: the last piece of a 100 MB recording is refused when the join would cut into the kept space");
        check(Library.FreeBytes(Path.GetTempPath()) is > 0, "disk: the free space of a real drive is measured");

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
