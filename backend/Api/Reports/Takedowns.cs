using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// 0130 — WAS GESPERRT IST. Die Stellen, die ausliefern, fragen hier — eine gesperrte Sache
/// geht an niemanden hinaus, auch nicht an den, der sie geschrieben hat. Gesperrt wird nur
/// auf eine Meldung hin, durch den Betreiber (<see cref="Reports"/>).
/// <para>
/// 0169 — a page in the bin (<see cref="PageBin"/>) goes out just as little: for the kind <c>page</c> both questions here say yes to it as
/// well. Only the answer to the reader differs, see <see cref="ReportedPage"/>.
/// </para>
/// </summary>
internal static class Takedowns
{
    internal const string Placeholder = "Treść zablokowana po zgłoszeniu.";

    /// <summary>Die gesperrten oder gelöschten unter diesen Kennungen einer Art (ganze Sachen, ohne Zeitpunkt).</summary>
    internal static async Task<HashSet<Guid>> BlockedAsync(
        SqlConnection connection, string kind, IReadOnlyCollection<Guid> ids, CancellationToken ct)
    {
        var found = new HashSet<Guid>();
        if (ids.Count == 0) return found;

        foreach (var chunk in ids.Distinct().Chunk(500))
        {
            var names = string.Join(", ", chunk.Select((_, i) => $"@i{i}"));
            await using var cmd = new SqlCommand(
                $"SELECT item_id FROM app.takedown WHERE item_kind = @kind AND item_at IS NULL AND item_id IN ({names})"
                + (kind == "page" ? $" UNION SELECT s.id FROM app.slug s WHERE s.id IN ({names}) AND {PageBin.Out("s.id")};" : ";"), connection);
            cmd.Parameters.AddWithValue("@kind", kind);
            for (var i = 0; i < chunk.Length; i++) cmd.Parameters.AddWithValue($"@i{i}", chunk[i]);
            await using var reader = await cmd.ExecuteReaderAsync(ct);
            while (await reader.ReadAsync(ct)) found.Add(reader.GetGuid(0));
        }
        return found;
    }

    internal static async Task<bool> IsBlockedAsync(SqlConnection connection, string kind, Guid id, CancellationToken ct) =>
        (await BlockedAsync(connection, kind, [id], ct)).Count > 0;

    /// <summary>SQL: gibt es eine Sperre auf <paramref name="column"/> in dieser Art? (für Abfragen, die selbst filtern)</summary>
    internal static string Exists(string kind, string column) => kind == "page"
        ? $"({Reported(kind, column)} OR {PageBin.Out(column)})"
        : Reported(kind, column);

    private static string Reported(string kind, string column) =>
        $"EXISTS (SELECT 1 FROM app.takedown tdn WHERE tdn.item_kind = N'{kind}' AND tdn.item_at IS NULL AND tdn.item_id = {column})";

    /// <summary>SQL: the page is blocked after a report — not: it lies in the bin. The first says so (451), the second is an address without a page (404).</summary>
    internal static string ReportedPage(string column) => Reported("page", column);

    /// <summary>Is the page blocked after a report — whether it lies in the bin or not?</summary>
    internal static async Task<bool> IsReportedPageAsync(SqlConnection connection, Guid id, CancellationToken ct)
    {
        await using var cmd = new SqlCommand("SELECT TOP 1 1 FROM app.takedown WHERE item_kind = N'page' AND item_at IS NULL AND item_id = @id;", connection);
        cmd.Parameters.AddWithValue("@id", id);
        return await cmd.ExecuteScalarAsync(ct) is not null;
    }

    /// <summary>
    /// SQL: ist dieser Platz einer Seite (<paramref name="p"/> = Alias von <c>app.slug_part</c>) gesperrt? Er selbst,
    /// sein Baustein (gemeldet als Teil oder als Formular) — oder ein anderer Platz desselben Bausteins: derselbe
    /// Inhalt auf einer zweiten Seite ist derselbe Inhalt.
    /// </summary>
    internal static string PartBlocked(string p) => $"""
        EXISTS (SELECT 1 FROM app.takedown tp WHERE tp.item_at IS NULL
            AND ((tp.item_kind = N'part' AND (tp.item_id = {p}.id OR tp.item_id = {p}.module_id))
              OR (tp.item_kind = N'form' AND tp.item_id = {p}.module_id)
              OR (tp.item_kind = N'part' AND {p}.module_id IS NOT NULL
                  AND EXISTS (SELECT 1 FROM app.slug_part bp WHERE bp.id = tp.item_id AND bp.module_id = {p}.module_id))))
        """;

    internal static Task BlockedResponse(HttpContext ctx)
    {
        /* 451: Unavailable For Legal Reasons — die Sache gibt es, sie geht nach einer Meldung nicht hinaus. */
        ctx.Response.StatusCode = StatusCodes.Status451UnavailableForLegalReasons;
        ctx.Response.Headers.CacheControl = "no-store";
        return ctx.Response.WriteAsJsonAsync(new { error = Placeholder, verdict = "blocked" });
    }
}
