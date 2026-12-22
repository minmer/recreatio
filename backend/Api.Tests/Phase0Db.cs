/// <summary>
/// 2026-12-23 — PHASE 0 (documentation/PEOPLE-AND-GROUPS.md §12.2): die gemeinsame Wache der Prüfungen mit Datenbank.
/// Sie laufen nur, wenn <c>PHASE0_DB</c> eine eigene LocalDB nennt — nie die Produktion; jede andere Zeichenfolge wird
/// abgelehnt. Ohne sie laufen nur die Prüfungen ohne Datenbank.
/// </summary>
internal static class Phase0Db
{
    public static string? Connection(string who)
    {
        var connection = Environment.GetEnvironmentVariable("PHASE0_DB");
        if (string.IsNullOrWhiteSpace(connection)) { Console.WriteLine($"{who}: PHASE0_DB not set — database checks skipped."); return null; }
        if (!connection.Contains("(localdb)", StringComparison.OrdinalIgnoreCase))
            throw new InvalidOperationException("PHASE0_DB must name a LocalDB — never the production database.");
        return connection;
    }
}
