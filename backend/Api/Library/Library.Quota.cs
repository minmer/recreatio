using System.Globalization;

namespace Api;

/// <summary>
/// 2026-12-23 — WIE VIEL EINE BIBLIOTHEK HALTEN DARF, und wie viel der Datenträger noch hergeben muss.
///
/// <para>
/// <b>Quote</b>: <c>Cogita:LibraryQuotaGb</c> (Standard 10; fehlt die Zahl oder taugt sie nicht, gilt der Standard) — für jede
/// Bibliothek dieselbe, an EINER Stelle gerechnet (<see cref="LibraryQuota"/>) und von beiden Wegen hinauf (eine Hülle,
/// Stücke) und von <c>FilesAsync</c> benutzt. Gezählt wird, was <c>app.library_file</c> nennt (Summe als <c>bigint</c>).
/// </para>
///
/// <para>
/// <b>Datenträger</b>: <c>Cogita:KeepFreeGb</c> (Standard 5) bleiben auf dem Laufwerk des Dateiordners frei. Beim
/// Zusammensetzen liegen die Stücke und die fertige Datei zugleich dort — beide zählen.
/// Lässt sich der freie Platz nicht messen, wird nicht deswegen abgelehnt.
/// </para>
/// </summary>
public static partial class Library
{
    internal const long Gb = 1024L * 1024 * 1024;
    internal const double DefaultQuotaGb = 10;
    internal const double DefaultKeepFreeGb = 5;

    /// <summary>Eine Zahl in GB aus der Konfiguration — <paramref name="fallback"/>, wenn sie fehlt oder nicht taugt.</summary>
    internal static long GbSetting(IConfiguration config, string key, double fallback, bool zeroAllowed)
    {
        var said = config[key];
        if (said is not null
            && double.TryParse(said.Trim(), NumberStyles.Float, CultureInfo.InvariantCulture, out var gb)
            && double.IsFinite(gb) && (gb > 0 || (zeroAllowed && gb == 0)) && gb <= 1_000_000)
            return (long)Math.Round(gb * Gb);
        return (long)Math.Round(fallback * Gb);
    }

    /// <summary>Die Quote je Bibliothek in Bytes.</summary>
    internal static long LibraryQuota(IConfiguration config) => GbSetting(config, "Cogita:LibraryQuotaGb", DefaultQuotaGb, zeroAllowed: false);

    /// <summary>So viel bleibt auf dem Laufwerk des Dateiordners mindestens frei.</summary>
    internal static long KeepFree(IConfiguration config) => GbSetting(config, "Cogita:KeepFreeGb", DefaultKeepFreeGb, zeroAllowed: true);

    /// <summary>Passt eine Datei noch in die Bibliothek? Genau bis zur Quote.</summary>
    internal static bool QuotaFits(long used, long size, long quota) => size >= 0 && used + size <= quota;

    /// <summary>Bleibt genug frei, wenn noch <paramref name="needed"/> Bytes dazukommen? Unbekannt (<c>null</c>): ja.</summary>
    internal static bool DiskFits(long? free, long needed, long keepFree) => free is not long f || f - needed >= keepFree;

    /// <summary>
    /// Was ein Stück auf dem Datenträger noch braucht: das Stück selbst, und beim Zusammensetzen die fertige Datei aus allen
    /// Stücken (die schon da sind und diesem) — die Stücke liegen bis dahin daneben.
    /// </summary>
    internal static long PartNeeds(long otherParts, long part) => part + otherParts + part;

    /// <summary>Freier Platz auf dem Laufwerk eines Ordners — <c>null</c>, wenn er sich nicht messen lässt.</summary>
    internal static long? FreeBytes(string folder)
    {
        try
        {
            var root = Path.GetPathRoot(Path.GetFullPath(folder));
            if (string.IsNullOrEmpty(root)) return null;
            return new DriveInfo(root).AvailableFreeSpace;
        }
        catch (IOException) { return null; }
        catch (UnauthorizedAccessException) { return null; }
        catch (ArgumentException) { return null; }
    }

    /// <summary>Bleibt auf dem Laufwerk der Dateien genug frei für <paramref name="needed"/> Bytes mehr?</summary>
    internal static bool DiskRoom(IConfiguration config, long needed) => DiskFits(FreeBytes(FileRoot(config)), needed, KeepFree(config));

    private static string GbText(long bytes) => (bytes / (double)Gb).ToString("0.#", CultureInfo.InvariantCulture);

    /// <summary>Die Bibliothek ist voll — mit der wirklichen Grenze (der Browser sagt es in seiner Sprache, <c>code</c>).</summary>
    private static Task FailLibraryFull(HttpContext ctx, long quota, long used)
    {
        ctx.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        return ctx.Response.WriteAsJsonAsync(new
        {
            error = $"Biblioteka może mieć najwyżej {GbText(quota)} GB plików; zajęte {GbText(used)} GB.",
            code = "libraryFull",
            quota,
            used
        });
    }

    /// <summary>Der Datenträger des Dienstes ist voll — nicht dasselbe wie eine volle Bibliothek.</summary>
    internal static Task FailDiskFull(HttpContext ctx)
    {
        ctx.Response.StatusCode = StatusCodes.Status507InsufficientStorage;
        return ctx.Response.WriteAsJsonAsync(new
        {
            error = "Na dysku serwera brakuje miejsca na ten plik.",
            code = "diskFull"
        });
    }
}
