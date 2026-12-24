using Microsoft.Data.SqlClient;

namespace Api;

/// <summary>
/// PEOPLE-AND-GROUPS.md §10.1 BB3 — die Frage, die das Personenfenster an Rozmowy stellt (<see cref="Where"/>): liest
/// dieses Konto die Rozmowa an jenem Bereich? Dieselbe Prüfung wie <see cref="ReadableAsync"/> (R3), ohne eine
/// Antwort zu schreiben.
/// </summary>
public static partial class Chat
{
    internal static async Task<bool> ReadsAsync(
        SqlConnection connection, IReadOnlyList<Guid> mine, Guid areaId, CancellationToken ct) =>
        (await HoldingAsync(connection, mine, areaId, Readers, ct)).Count > 0;
}
